package vn.medicore.his.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.medicore.his.entity.EncounterAddendum;
import java.util.List;

public interface EncounterAddendumRepository extends JpaRepository<EncounterAddendum, Long> {
    List<EncounterAddendum> findByEncounterIdOrderByCreatedAtAsc(Long encounterId);
}
