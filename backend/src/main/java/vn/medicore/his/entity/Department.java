package vn.medicore.his.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "departments")
public class Department {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "dept_code", nullable = false, unique = true, length = 32)
    private String deptCode;

    @Column(name = "dept_name", nullable = false, length = 120)
    private String deptName;

    @Column(length = 255)
    private String description;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    public Long getId() { return id; }
    public String getDeptCode() { return deptCode; }
    public String getDeptName() { return deptName; }
    public String getDescription() { return description; }
    public boolean isActive() { return active; }
}
