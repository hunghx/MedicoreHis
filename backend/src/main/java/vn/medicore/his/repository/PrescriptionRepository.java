package vn.medicore.his.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.medicore.his.entity.Prescription;
import java.util.Optional;

public interface PrescriptionRepository extends JpaRepository<Prescription, Long> {
    Optional<Prescription> findFirstByEncounterIdOrderByIdDesc(Long encounterId);
}
