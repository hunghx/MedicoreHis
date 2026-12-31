package vn.medicore.his.config;

import io.jsonwebtoken.Claims;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import vn.medicore.his.entity.User;
import vn.medicore.his.repository.UserRepository;
import vn.medicore.his.service.RedisAuthCacheService;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {
    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final RedisAuthCacheService redisCache;

    public JwtAuthenticationFilter(JwtService jwtService, UserRepository userRepository, RedisAuthCacheService redisCache) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.redisCache = redisCache;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
        throws ServletException, IOException {
        String auth = request.getHeader("Authorization");
        if (auth != null && auth.startsWith("Bearer ")) {
            String token = auth.substring(7).trim();
            try {
                Claims claims = jwtService.parseClaims(token);
                String jti = claims.getId();
                String username = claims.getSubject();

                // Reject immediately if Access Token was blacklisted or issued before user-level revoke cutoff
                if (redisCache.isAccessTokenBlacklisted(jti)
                    || redisCache.isTokenIssuedBeforeUserRevoke(username, claims.getIssuedAt())) {
                    SecurityContextHolder.clearContext();
                    filterChain.doFilter(request, response);
                    return;
                }

                User user = userRepository.findByUsername(username).orElse(null);
                if (user != null && user.isActive() && !user.isLocked()) {
                    List<SimpleGrantedAuthority> authorities = new ArrayList<>();
                    authorities.add(new SimpleGrantedAuthority("ROLE_" + user.getRole().getRoleCode()));
                    user.getRole().getPermissions().forEach(p ->
                        authorities.add(new SimpleGrantedAuthority(p.getPermissionCode()))
                    );
                    UsernamePasswordAuthenticationToken authentication =
                        new UsernamePasswordAuthenticationToken(user, null, authorities);
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                }
            } catch (Exception ignored) {
                SecurityContextHolder.clearContext();
            }
        }
        filterChain.doFilter(request, response);
    }
}
