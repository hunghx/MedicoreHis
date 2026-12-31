package vn.medicore.his.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "permissions")
public class Permission {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "permission_code", nullable = false, unique = true, length = 64)
    private String permissionCode;

    @Column(name = "module_name", nullable = false, length = 64)
    private String moduleName;

    @Column(nullable = false, length = 255)
    private String description;

    @Column(name = "is_phi_sensitive", nullable = false)
    private boolean phiSensitive;

    public Long getId() { return id; }
    public String getPermissionCode() { return permissionCode; }
    public String getModuleName() { return moduleName; }
    public String getDescription() { return description; }
    public boolean isPhiSensitive() { return phiSensitive; }
}
