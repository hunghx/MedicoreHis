package vn.medicore.his.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.medicore.his.entity.Permission;
import java.util.Optional;

public interface PermissionRepository extends JpaRepository<Permission, Long> {
    Optional<Permission> findByPermissionCode(String permissionCode);
}
