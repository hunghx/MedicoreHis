package vn.medicore.his.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.medicore.his.entity.Department;

public interface DepartmentRepository extends JpaRepository<Department, Long> {
}
