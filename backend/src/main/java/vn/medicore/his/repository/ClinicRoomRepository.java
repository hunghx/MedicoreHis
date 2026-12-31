package vn.medicore.his.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.medicore.his.entity.ClinicRoom;
import java.util.Optional;

public interface ClinicRoomRepository extends JpaRepository<ClinicRoom, Long> {
    Optional<ClinicRoom> findFirstByDoctorId(Long doctorId);
}
