package vn.medicore.his.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.medicore.his.entity.Encounter;
import java.time.LocalDate;
import java.util.List;

public interface EncounterRepository extends JpaRepository<Encounter, Long> {
    List<Encounter> findByVisitDateOrderByQueueNumberAsc(LocalDate visitDate);
    List<Encounter> findByPatientIdOrderByVisitDateDescQueueNumberDesc(Long patientId);
    List<Encounter> findByDoctorId(Long doctorId);
    boolean existsByPatientIdAndVisitDateAndStatusIn(Long patientId, LocalDate visitDate, List<String> statuses);
}
