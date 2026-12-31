package vn.medicore.his.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import vn.medicore.his.entity.Appointment;

import java.time.LocalDate;
import java.util.List;

public interface AppointmentRepository extends JpaRepository<Appointment, Long> {
    List<Appointment> findByAppointmentDate(LocalDate date);
    List<Appointment> findByAppointmentDateAndDoctorId(LocalDate date, Long doctorId);
    boolean existsByDoctorIdAndAppointmentDateAndTimeSlotAndStatusNot(
        Long doctorId, LocalDate appointmentDate, String timeSlot, String status
    );
}
