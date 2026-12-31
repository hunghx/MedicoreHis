package vn.medicore.his.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.Cursor;
import org.springframework.data.redis.core.ScanOptions;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

@Service
public class RedisAuthCacheService {
    private static final String REFRESH_PREFIX = "medicore:refresh:";
    private static final String REFRESH_BLACKLIST_PREFIX = "medicore:blacklist:refresh:";
    private static final String ACCESS_BLACKLIST_PREFIX = "medicore:blacklist:access:";
    private static final String USER_REFRESH_SET_PREFIX = "medicore:user_refresh:";
    private static final String USER_REVOKED_AT_PREFIX = "medicore:user_revoked_at:";
    private static final String ROLE_PERMS_PREFIX = "medicore:role_perms:";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final StringRedisTemplate redis;
    private final Duration refreshTtl;
    private final Duration permsTtl = Duration.ofMinutes(30);

    public RedisAuthCacheService(
        StringRedisTemplate redis,
        @Value("${medicore.jwt.refresh-expiration-ms:604800000}") long refreshExpirationMs
    ) {
        this.redis = redis;
        this.refreshTtl = Duration.ofMillis(refreshExpirationMs);
    }

    // --- Access Token Blacklist (auto-GC by remaining JWT TTL) ---
    public void blacklistAccessToken(String jti, long remainingTtlMs, String reason) {
        if (jti == null || jti.isBlank() || remainingTtlMs <= 0) return;
        String value = (reason == null ? "LOGOUT" : reason) + "|" + Instant.now().toEpochMilli();
        redis.opsForValue().set(ACCESS_BLACKLIST_PREFIX + jti, value, Duration.ofMillis(remainingTtlMs));
    }

    public boolean isAccessTokenBlacklisted(String jti) {
        if (jti == null || jti.isBlank()) return false;
        return Boolean.TRUE.equals(redis.hasKey(ACCESS_BLACKLIST_PREFIX + jti));
    }

    // --- User-level cutoff (rejects any Access Token issued before this timestamp) ---
    public void markUserTokensRevokedNow(String username) {
        if (username == null || username.isBlank()) return;
        redis.opsForValue().set(
            USER_REVOKED_AT_PREFIX + username,
            String.valueOf(System.currentTimeMillis()),
            refreshTtl
        );
    }

    public boolean isTokenIssuedBeforeUserRevoke(String username, Date issuedAt) {
        if (username == null || issuedAt == null) return false;
        String raw = redis.opsForValue().get(USER_REVOKED_AT_PREFIX + username);
        if (raw == null || raw.isBlank()) return false;
        try {
            long revokedAtMs = Long.parseLong(raw);
            return issuedAt.getTime() < revokedAtMs;
        } catch (NumberFormatException ignored) {
            return false;
        }
    }

    // --- Refresh Token Store (hashed key + per-user index + blacklist) ---
    public String issueRefreshToken(String username) {
        byte[] bytes = new byte[48];
        RANDOM.nextBytes(bytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        String hash = sha256(rawToken);

        String activeKey = REFRESH_PREFIX + hash;
        String userSetKey = USER_REFRESH_SET_PREFIX + username;

        redis.opsForValue().set(activeKey, username, refreshTtl);
        redis.opsForSet().add(userSetKey, hash);
        redis.expire(userSetKey, refreshTtl.plusHours(1));
        return rawToken;
    }

    public String getUsernameByRefreshToken(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) return null;
        return redis.opsForValue().get(REFRESH_PREFIX + sha256(refreshToken));
    }

    /**
     * Checks if a refresh token is already in the blacklist.
     * Returns metadata string "<username>|<reason>|<timestamp>" if blacklisted, else null.
     */
    public String getBlacklistedRefreshInfo(String refreshToken) {
        if (refreshToken == null || refreshToken.isBlank()) return null;
        return redis.opsForValue().get(REFRESH_BLACKLIST_PREFIX + sha256(refreshToken));
    }

    /**
     * Removes refresh token from active store and moves its hash to the blacklist with TTL.
     */
    public void revokeRefreshToken(String refreshToken, String reason) {
        if (refreshToken == null || refreshToken.isBlank()) return;
        String hash = sha256(refreshToken);
        String activeKey = REFRESH_PREFIX + hash;

        String username = redis.opsForValue().get(activeKey);
        long ttlSeconds = Optional.ofNullable(redis.getExpire(activeKey)).orElse(-1L);
        Duration blacklistTtl = ttlSeconds > 0 ? Duration.ofSeconds(ttlSeconds) : refreshTtl;

        redis.delete(activeKey);
        if (username != null) {
            redis.opsForSet().remove(USER_REFRESH_SET_PREFIX + username, hash);
        }

        String meta = (username == null ? "UNKNOWN" : username)
            + "|" + (reason == null ? "LOGOUT" : reason)
            + "|" + Instant.now().toEpochMilli();
        redis.opsForValue().set(REFRESH_BLACKLIST_PREFIX + hash, meta, blacklistTtl);
    }

    /**
     * Force-revokes ALL active refresh tokens and invalidates all Access Tokens issued so far for a user.
     */
    public int revokeAllUserTokens(String username, String reason) {
        if (username == null || username.isBlank()) return 0;
        String userSetKey = USER_REFRESH_SET_PREFIX + username;
        Set<String> hashes = redis.opsForSet().members(userSetKey);
        int count = 0;
        if (hashes != null) {
            for (String hash : hashes) {
                String activeKey = REFRESH_PREFIX + hash;
                long ttlSeconds = Optional.ofNullable(redis.getExpire(activeKey)).orElse(-1L);
                Duration blacklistTtl = ttlSeconds > 0 ? Duration.ofSeconds(ttlSeconds) : refreshTtl;
                redis.delete(activeKey);
                String meta = username + "|" + (reason == null ? "REVOKE_ALL" : reason) + "|" + Instant.now().toEpochMilli();
                redis.opsForValue().set(REFRESH_BLACKLIST_PREFIX + hash, meta, blacklistTtl);
                count++;
            }
        }
        redis.delete(userSetKey);
        markUserTokensRevokedNow(username);
        return count;
    }

    // --- Redis Token Garbage Collection (runs every 5 minutes + callable by Admin) ---
    @Scheduled(fixedDelay = 300000, initialDelay = 60000)
    public Map<String, Object> garbageCollectExpiredTokens() {
        int removedStaleRefs = 0;
        int cleanedEmptySets = 0;

        Set<String> userSetKeys = scanKeys(USER_REFRESH_SET_PREFIX + "*");
        for (String userSetKey : userSetKeys) {
            Set<String> hashes = redis.opsForSet().members(userSetKey);
            if (hashes == null || hashes.isEmpty()) {
                redis.delete(userSetKey);
                cleanedEmptySets++;
                continue;
            }
            for (String hash : hashes) {
                if (!Boolean.TRUE.equals(redis.hasKey(REFRESH_PREFIX + hash))) {
                    redis.opsForSet().remove(userSetKey, hash);
                    removedStaleRefs++;
                }
            }
            Long remaining = redis.opsForSet().size(userSetKey);
            if (remaining == null || remaining == 0) {
                redis.delete(userSetKey);
                cleanedEmptySets++;
            }
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("executedAt", Instant.now().toString());
        result.put("removedStaleRefreshRefs", removedStaleRefs);
        result.put("cleanedEmptyUserSets", cleanedEmptySets);
        result.put("activeRefreshTokens", countKeys(REFRESH_PREFIX + "*"));
        result.put("blacklistedRefreshTokens", countKeys(REFRESH_BLACKLIST_PREFIX + "*"));
        result.put("blacklistedAccessTokens", countKeys(ACCESS_BLACKLIST_PREFIX + "*"));
        return result;
    }

    public Map<String, Object> getTokenStats() {
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("activeRefreshTokens", countKeys(REFRESH_PREFIX + "*"));
        stats.put("blacklistedRefreshTokens", countKeys(REFRESH_BLACKLIST_PREFIX + "*"));
        stats.put("blacklistedAccessTokens", countKeys(ACCESS_BLACKLIST_PREFIX + "*"));
        stats.put("activeUserSessionSets", countKeys(USER_REFRESH_SET_PREFIX + "*"));
        stats.put("revokedUserCutoffs", countKeys(USER_REVOKED_AT_PREFIX + "*"));
        return stats;
    }

    // --- RBAC Permissions Cache ---
    public List<String> getCachedRolePermissions(String roleCode) {
        String raw = redis.opsForValue().get(ROLE_PERMS_PREFIX + roleCode);
        if (raw == null || raw.isBlank()) return null;
        return List.of(raw.split(","));
    }

    public void cacheRolePermissions(String roleCode, List<String> permissions) {
        if (permissions == null || permissions.isEmpty()) {
            redis.delete(ROLE_PERMS_PREFIX + roleCode);
            return;
        }
        redis.opsForValue().set(ROLE_PERMS_PREFIX + roleCode, String.join(",", permissions), permsTtl);
    }

    public void evictRolePermissions(String roleCode) {
        redis.delete(ROLE_PERMS_PREFIX + roleCode);
    }

    // --- Helpers ---
    private String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }

    private Set<String> scanKeys(String pattern) {
        Set<String> keys = new HashSet<>();
        ScanOptions options = ScanOptions.scanOptions().match(pattern).count(200).build();
        try (Cursor<String> cursor = redis.scan(options)) {
            while (cursor.hasNext()) {
                keys.add(cursor.next());
            }
        }
        return keys;
    }

    private long countKeys(String pattern) {
        return scanKeys(pattern).size();
    }
}
