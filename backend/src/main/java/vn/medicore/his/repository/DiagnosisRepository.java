package vn.medicore.his.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.medicore.his.entity.Diagnosis;
import java.util.List;
import java.util.Optional;

public interface DiagnosisRepository extends JpaRepository<Diagnosis, Long> {
    List<Diagnosis> findByEncounterId(Long encounterId);
    Optional<Diagnosis> findByEncounterIdAndIcd10Code(Long encounterId, String icd10Code);
    boolean existsByEncounterIdAndIcd10Code(Long encounterId, String icd10Code);
}
