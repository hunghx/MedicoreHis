package vn.medicore.his.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import vn.medicore.his.config.JwtService;
import vn.medicore.his.entity.Permission;
import vn.medicore.his.entity.User;
import vn.medicore.his.repository.UserRepository;
import vn.medicore.his.service.AuditLogService;
import vn.medicore.his.service.RedisAuthCacheService;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private static final int MAX_FAILED_ATTEMPTS = 5;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuditLogService auditLogService;
    private final RedisAuthCacheService redisCache;

    public AuthController(UserRepository userRepository, PasswordEncoder passwordEncoder,
                          JwtService jwtService, AuditLogService auditLogService,
                          RedisAuthCacheService redisCache) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.auditLogService = auditLogService;
        this.redisCache = redisCache;
    }

    public record LoginRequest(String username, String password) {}
    public record RefreshRequest(String refreshToken) {}
    public record LogoutRequest(String refreshToken) {}

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest req, HttpServletRequest http) {
        String ip = http.getRemoteAddr();
        User user = userRepository.findByUsername(req.username() == null ? "" : req.username().trim()).orElse(null);

        if (user == null) {
            auditLogService.record(null, String.valueOf(req.username()), "UNKNOWN", "LOGIN",
                "Auth", String.valueOf(req.username()), "Đăng nhập thất bại: không tồn tại tài khoản", ip, "DENIED");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("error", "INVALID_CREDENTIALS", "message", "Tên đăng nhập hoặc mật khẩu không đúng."));
        }
        if (!user.isActive()) {
            auditLogService.record(user.getId(), user.getFullName(), user.getRole().getRoleCode(), "LOGIN",
                "User", user.getUsername(), "Từ chối đăng nhập: tài khoản đã bị vô hiệu hóa", ip, "DENIED");
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", "ACCOUNT_DISABLED", "message", "Tài khoản đã bị vô hiệu hóa. Liên hệ Admin."));
        }
        if (user.isLocked()) {
            auditLogService.record(user.getId(), user.getFullName(), user.getRole().getRoleCode(), "LOGIN",
                "User", user.getUsername(), "Từ chối đăng nhập: tài khoản đang bị khóa", ip, "DENIED");
            return ResponseEntity.status(423)
                .body(Map.of("error", "ACCOUNT_LOCKED", "message", "Tài khoản bị khóa do nhập sai mật khẩu quá 5 lần. Liên hệ Admin để mở khóa."));
        }
        if (!passwordEncoder.matches(req.password() == null ? "" : req.password(), user.getPasswordHash())) {
            int attempts = user.getFailedLoginAttempts() + 1;
            user.setFailedLoginAttempts(attempts);
            if (attempts >= MAX_FAILED_ATTEMPTS) {
                user.setLocked(true);
            }
            userRepository.save(user);
            auditLogService.record(user.getId(), user.getFullName(), user.getRole().getRoleCode(), "LOGIN",
                "User", user.getUsername(), "Sai mật khẩu lần " + attempts + (user.isLocked() ? " (đã khóa tài khoản)" : ""), ip, "DENIED");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of(
                    "error", user.isLocked() ? "ACCOUNT_LOCKED" : "INVALID_CREDENTIALS",
                    "message", user.isLocked()
                        ? "Nhập sai quá 5 lần — tài khoản đã bị khóa!"
                        : "Sai mật khẩu (lần " + attempts + "/" + MAX_FAILED_ATTEMPTS + ")."
                ));
        }

        user.setFailedLoginAttempts(0);
        user.setLastLoginAt(LocalDateTime.now());
        userRepository.save(user);

        List<String> perms = loadPermissionsWithCache(user);
        String accessToken = jwtService.generateToken(user.getUsername(), user.getRole().getRoleCode(), perms);
        String refreshToken = redisCache.issueRefreshToken(user.getUsername());

        auditLogService.record(user.getId(), user.getFullName(), user.getRole().getRoleCode(), "LOGIN",
            "User", user.getUsername(), "Đăng nhập thành công (cấp Access + Refresh Token)", ip, "SUCCESS");

        return ResponseEntity.ok(Map.of(
            "accessToken", accessToken,
            "refreshToken", refreshToken,
            "user", toUserView(user),
            "permissions", perms
        ));
    }

    @PostMapping("/refresh")
    public ResponseEntity<?> refresh(@RequestBody RefreshRequest req, HttpServletRequest http) {
        String oldRefresh = req.refreshToken();
        if (oldRefresh == null || oldRefresh.isBlank()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("error", "INVALID_REFRESH_TOKEN", "message", "Thiếu refresh token."));
        }

        // Reuse detection: check Redis refresh token blacklist first
        String blacklistedMeta = redisCache.getBlacklistedRefreshInfo(oldRefresh);
        if (blacklistedMeta != null) {
            String[] parts = blacklistedMeta.split("\\|");
            String suspectedUser = parts.length > 0 ? parts[0] : "UNKNOWN";
            String reason = parts.length > 1 ? parts[1] : "REVOKED";
            if (!"UNKNOWN".equals(suspectedUser)) {
                // Only force-revoke all sessions if a previously ROTATED token is reused (suspected theft)
                if ("ROTATED".equals(reason)) {
                    redisCache.revokeAllUserTokens(suspectedUser, "REUSE_DETECTED");
                }
                auditLogService.record(null, suspectedUser, "UNKNOWN", "ACCESS_DENIED",
                    "RefreshToken", suspectedUser,
                    "Từ chối refresh token đã nằm trong blacklist (" + reason + ")",
                    http.getRemoteAddr(), "DENIED");
            }
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("error", "TOKEN_REVOKED", "message", "Refresh token đã bị thu hồi. Vui lòng đăng nhập lại."));
        }

        String username = redisCache.getUsernameByRefreshToken(oldRefresh);
        if (username == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("error", "INVALID_REFRESH_TOKEN", "message", "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."));
        }

        User user = userRepository.findByUsername(username).orElse(null);
        if (user == null || !user.isActive() || user.isLocked()) {
            redisCache.revokeRefreshToken(oldRefresh, "ACCOUNT_UNAVAILABLE");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("error", "ACCOUNT_UNAVAILABLE", "message", "Tài khoản không khả dụng."));
        }

        // Refresh token rotation: move old refresh token to blacklist, issue new pair
        redisCache.revokeRefreshToken(oldRefresh, "ROTATED");
        List<String> perms = loadPermissionsWithCache(user);
        String newAccess = jwtService.generateToken(user.getUsername(), user.getRole().getRoleCode(), perms);
        String newRefresh = redisCache.issueRefreshToken(user.getUsername());

        auditLogService.record(user.getId(), user.getFullName(), user.getRole().getRoleCode(), "LOGIN",
            "RefreshToken", user.getUsername(), "Làm mới token (rotation + đưa token cũ vào blacklist)", http.getRemoteAddr(), "SUCCESS");

        return ResponseEntity.ok(Map.of(
            "accessToken", newAccess,
            "refreshToken", newRefresh,
            "user", toUserView(user),
            "permissions", perms
        ));
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@AuthenticationPrincipal User user) {
        List<String> perms = loadPermissionsWithCache(user);
        return ResponseEntity.ok(Map.of("user", toUserView(user), "permissions", perms));
    }

    @PostMapping("/logout")
    public ResponseEntity<?> logout(@RequestBody(required = false) LogoutRequest req,
                                    @AuthenticationPrincipal User user, HttpServletRequest http) {
        boolean accessBlacklisted = false;
        String authHeader = http.getHeader("Authorization");
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String rawAccess = authHeader.substring(7).trim();
            try {
                io.jsonwebtoken.Claims claims = jwtService.parseClaims(rawAccess);
                long remainingMs = jwtService.getRemainingTtlMillis(claims);
                if (remainingMs > 0) {
                    redisCache.blacklistAccessToken(claims.getId(), remainingMs, "LOGOUT");
                    accessBlacklisted = true;
                }
            } catch (Exception ignored) {
                // Token already expired or invalid; no need to blacklist
            }
        }

        boolean refreshBlacklisted = false;
        if (req != null && req.refreshToken() != null && !req.refreshToken().isBlank()) {
            redisCache.revokeRefreshToken(req.refreshToken(), "LOGOUT");
            refreshBlacklisted = true;
        }

        if (user != null) {
            auditLogService.record(user.getId(), user.getFullName(), user.getRole().getRoleCode(), "LOGOUT",
                "User", user.getUsername(),
                "Đăng xuất & đưa token vào Redis blacklist (access=" + accessBlacklisted + ", refresh=" + refreshBlacklisted + ")",
                http.getRemoteAddr(), "SUCCESS");
        }
        return ResponseEntity.ok(Map.of(
            "status", "OK",
            "accessTokenBlacklisted", accessBlacklisted,
            "refreshTokenBlacklisted", refreshBlacklisted
        ));
    }

    private List<String> loadPermissionsWithCache(User user) {
        String roleCode = user.getRole().getRoleCode();
        List<String> cached = redisCache.getCachedRolePermissions(roleCode);
        if (cached != null) return cached;
        List<String> perms = user.getRole().getPermissions().stream()
            .map(Permission::getPermissionCode).sorted().toList();
        redisCache.cacheRolePermissions(roleCode, perms);
        return perms;
    }

    private Map<String, Object> toUserView(User u) {
        return Map.of(
            "id", u.getId(),
            "username", u.getUsername(),
            "fullName", u.getFullName(),
            "email", u.getEmail() == null ? "" : u.getEmail(),
            "roleCode", u.getRole().getRoleCode(),
            "roleName", u.getRole().getRoleName(),
            "department", u.getDepartment() == null ? "" : u.getDepartment().getDeptName()
        );
    }
}
