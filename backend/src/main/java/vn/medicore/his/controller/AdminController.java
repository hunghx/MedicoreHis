package vn.medicore.his.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import vn.medicore.his.entity.*;
import vn.medicore.his.repository.*;
import vn.medicore.his.service.AuditLogService;
import vn.medicore.his.service.RedisAuthCacheService;

import java.util.*;

@RestController
@RequestMapping("/api")
public class AdminController {
    private static final Set<String> PHI_CODES = Set.of(
        "EMR_PHI_READ", "EMR_PHI_WRITE", "EMR_LOCK_SIGNOFF",
        "EMR_ADDENDUM_CREATE", "EMR_UNLOCK", "PRESCRIPTION_READ", "PRESCRIPTION_WRITE"
    );

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final DepartmentRepository departmentRepository;
    private final AuditLogRepository auditLogRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditLogService auditLogService;
    private final RedisAuthCacheService redisCache;

    public AdminController(UserRepository userRepository, RoleRepository roleRepository,
                           PermissionRepository permissionRepository, DepartmentRepository departmentRepository,
                           AuditLogRepository auditLogRepository, PasswordEncoder passwordEncoder,
                           AuditLogService auditLogService, RedisAuthCacheService redisCache) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.departmentRepository = departmentRepository;
        this.auditLogRepository = auditLogRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditLogService = auditLogService;
        this.redisCache = redisCache;
    }

    public record CreateUserReq(String username, String password, String fullName, String email,
                                String phone, String roleCode, Long departmentId) {}
    public record UpdateUserStatusReq(boolean active) {}
    public record UpdateRolePermsReq(List<String> permissionCodes) {}

    @GetMapping("/admin/users")
    @PreAuthorize("hasAuthority('ADMIN_USER_MANAGE')")
    public List<Map<String, Object>> listUsers() {
        return userRepository.findAll().stream().map(u -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", u.getId());
            m.put("username", u.getUsername());
            m.put("fullName", u.getFullName());
            m.put("email", u.getEmail() == null ? "" : u.getEmail());
            m.put("phone", u.getPhone() == null ? "" : u.getPhone());
            m.put("roleCode", u.getRole().getRoleCode());
            m.put("roleName", u.getRole().getRoleName());
            m.put("department", u.getDepartment() == null ? "" : u.getDepartment().getDeptName());
            m.put("active", u.isActive());
            m.put("locked", u.isLocked());
            m.put("failedLoginAttempts", u.getFailedLoginAttempts());
            return m;
        }).toList();
    }

    @PostMapping("/admin/users")
    @PreAuthorize("hasAuthority('ADMIN_USER_MANAGE')")
    public ResponseEntity<?> createUser(@RequestBody CreateUserReq req, @AuthenticationPrincipal User actor, HttpServletRequest http) {
        if (req.username() == null || req.username().isBlank() || req.password() == null || req.password().length() < 6) {
            throw new IllegalArgumentException("Username bắt buộc và mật khẩu tối thiểu 6 ký tự.");
        }
        if (userRepository.existsByUsername(req.username().trim())) {
            throw new IllegalStateException("Username đã tồn tại trong hệ thống.");
        }
        Role role = roleRepository.findByRoleCode(req.roleCode())
            .orElseThrow(() -> new IllegalArgumentException("Vai trò không hợp lệ: " + req.roleCode()));

        User u = new User();
        u.setUsername(req.username().trim());
        u.setPasswordHash(passwordEncoder.encode(req.password()));
        u.setFullName(req.fullName());
        u.setEmail(req.email());
        u.setPhone(req.phone());
        u.setRole(role);
        if (req.departmentId() != null) {
            u.setDepartment(departmentRepository.findById(req.departmentId()).orElse(null));
        }
        userRepository.save(u);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(), "CREATE",
            "User", u.getUsername(), "Tạo tài khoản nhân viên mới (" + role.getRoleCode() + ")", http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("id", u.getId(), "username", u.getUsername()));
    }

    @PatchMapping("/admin/users/{id}/status")
    @PreAuthorize("hasAuthority('ADMIN_USER_MANAGE')")
    public ResponseEntity<?> toggleStatus(@PathVariable Long id, @RequestBody UpdateUserStatusReq req,
                                          @AuthenticationPrincipal User actor, HttpServletRequest http) {
        User u = userRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy user."));
        u.setActive(req.active());
        userRepository.save(u);
        int revoked = 0;
        if (!req.active()) {
            revoked = redisCache.revokeAllUserTokens(u.getUsername(), "ACCOUNT_DISABLED");
        }
        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(), "UPDATE",
            "User", u.getUsername(),
            (req.active() ? "Kích hoạt" : "Vô hiệu hóa (thu hồi " + revoked + " phiên)") + " tài khoản",
            http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("id", u.getId(), "active", u.isActive(), "revokedSessions", revoked));
    }

    @PostMapping("/admin/users/{id}/revoke-tokens")
    @PreAuthorize("hasAuthority('ADMIN_USER_MANAGE')")
    public ResponseEntity<?> revokeUserTokens(@PathVariable Long id, @AuthenticationPrincipal User actor, HttpServletRequest http) {
        User u = userRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy user."));
        int count = redisCache.revokeAllUserTokens(u.getUsername(), "ADMIN_FORCE_LOGOUT");
        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(), "LOGOUT",
            "User", u.getUsername(), "Admin thu hồi toàn bộ token (" + count + " phiên)", http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("username", u.getUsername(), "revokedRefreshTokens", count));
    }

    @GetMapping("/admin/tokens/stats")
    @PreAuthorize("hasAuthority('ADMIN_USER_MANAGE')")
    public ResponseEntity<Map<String, Object>> getTokenStats() {
        return ResponseEntity.ok(redisCache.getTokenStats());
    }

    @PostMapping("/admin/tokens/gc")
    @PreAuthorize("hasAuthority('ADMIN_USER_MANAGE')")
    public ResponseEntity<Map<String, Object>> triggerTokenGc(@AuthenticationPrincipal User actor, HttpServletRequest http) {
        Map<String, Object> result = redisCache.garbageCollectExpiredTokens();
        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(), "UPDATE",
            "RedisTokenGC", "SYSTEM",
            "Chạy thu gom token Redis: xóa " + result.get("removedStaleRefreshRefs") + " tham chiếu hết hạn",
            http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(result);
    }

    @PostMapping("/admin/users/{id}/unlock")
    @PreAuthorize("hasAuthority('ADMIN_USER_MANAGE')")
    public ResponseEntity<?> unlockUser(@PathVariable Long id, @AuthenticationPrincipal User actor, HttpServletRequest http) {
        User u = userRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy user."));
        u.setLocked(false);
        u.setFailedLoginAttempts(0);
        userRepository.save(u);
        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(), "UNLOCK",
            "User", u.getUsername(), "Admin mở khóa tài khoản bị lock do đăng nhập sai", http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("id", u.getId(), "locked", false));
    }

    @GetMapping("/admin/roles")
    @PreAuthorize("hasAuthority('ADMIN_RBAC_MANAGE')")
    public List<Map<String, Object>> listRoles() {
        return roleRepository.findAll().stream().map(r -> Map.<String, Object>of(
            "id", r.getId(),
            "roleCode", r.getRoleCode(),
            "roleName", r.getRoleName(),
            "description", r.getDescription() == null ? "" : r.getDescription(),
            "permissions", r.getPermissions().stream().map(Permission::getPermissionCode).sorted().toList()
        )).toList();
    }

    @GetMapping("/admin/permissions")
    @PreAuthorize("hasAuthority('ADMIN_RBAC_MANAGE')")
    public List<Permission> listPermissions() {
        return permissionRepository.findAll();
    }

    @PutMapping("/admin/roles/{roleId}/permissions")
    @PreAuthorize("hasAuthority('ADMIN_RBAC_MANAGE')")
    public ResponseEntity<?> updateRolePermissions(@PathVariable Long roleId, @RequestBody UpdateRolePermsReq req,
                                                   @AuthenticationPrincipal User actor, HttpServletRequest http) {
        Role role = roleRepository.findById(roleId).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy vai trò."));
        Set<Permission> next = new HashSet<>();
        for (String code : req.permissionCodes()) {
            // Hard Invariant guard (SRS-03)
            if (("AI_ASSISTANT".equals(role.getRoleCode()) || "RECEPTIONIST".equals(role.getRoleCode()))
                && PHI_CODES.contains(code)) {
                throw new SecurityException("Vi phạm Hard Invariant SRS-03: không thể cấp quyền PHI (" + code + ") cho " + role.getRoleCode());
            }
            permissionRepository.findByPermissionCode(code).ifPresent(next::add);
        }
        role.setPermissions(next);
        roleRepository.save(role);
        redisCache.evictRolePermissions(role.getRoleCode());

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(), "RBAC_CHANGE",
            "Role", role.getRoleCode(), "Cập nhật ma trận phân quyền (" + next.size() + " quyền)", http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("roleCode", role.getRoleCode(), "count", next.size()));
    }

    @GetMapping("/audit-logs")
    @PreAuthorize("hasAuthority('AUDIT_LOG_READ')")
    public List<AuditLog> listAuditLogs() {
        return auditLogRepository.findTop200ByOrderByCreatedAtDesc();
    }
}
