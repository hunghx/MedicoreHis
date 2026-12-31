package vn.medicore.his.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.medicore.his.entity.DoctorLeaveRequest;
import java.time.LocalDate;
import java.util.List;

public interface DoctorLeaveRequestRepository extends JpaRepository<DoctorLeaveRequest, Long> {
    List<DoctorLeaveRequest> findByDoctorIdOrderByLeaveDateDesc(Long doctorId);
    List<DoctorLeaveRequest> findByDoctorIdAndLeaveDateAndStatus(Long doctorId, LocalDate leaveDate, String status);
    List<DoctorLeaveRequest> findAllByOrderByLeaveDateDesc();
}
