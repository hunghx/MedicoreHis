package vn.medicore.his.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.medicore.his.entity.Patient;
import java.util.Optional;

public interface PatientRepository extends JpaRepository<Patient, Long> {
    boolean existsByCccd(String cccd);
    boolean existsByBhytNumber(String bhytNumber);
    Optional<Patient> findByCccd(String cccd);
}
