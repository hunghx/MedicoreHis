package vn.medicore.his.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.medicore.his.entity.Appointment;
import vn.medicore.his.entity.DoctorLeaveRequest;
import vn.medicore.his.entity.DoctorSchedule;
import vn.medicore.his.entity.User;
import vn.medicore.his.repository.AppointmentRepository;
import vn.medicore.his.repository.DoctorLeaveRequestRepository;
import vn.medicore.his.repository.DoctorScheduleRepository;
import vn.medicore.his.service.AuditLogService;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/appointments")
public class AppointmentController {
    private final AppointmentRepository appointmentRepository;
    private final DoctorScheduleRepository scheduleRepository;
    private final DoctorLeaveRequestRepository leaveRepository;
    private final AuditLogService auditLogService;

    public AppointmentController(AppointmentRepository appointmentRepository,
                                 DoctorScheduleRepository scheduleRepository,
                                 DoctorLeaveRequestRepository leaveRepository,
                                 AuditLogService auditLogService) {
        this.appointmentRepository = appointmentRepository;
        this.scheduleRepository = scheduleRepository;
        this.leaveRepository = leaveRepository;
        this.auditLogService = auditLogService;
    }

    public record CreateAppointmentReq(Long patientId, Long doctorId, Long departmentId,
                                       LocalDate appointmentDate, String timeSlot, String reason) {}
    public record UpdateStatusReq(String status, String cancelReason) {}

    /**
     * Strict RBAC + Row-Level Doctor Scope:
     * - DOCTOR can ONLY read appointments belonging to their own user ID.
     * - Requesting another doctorId returns 403 Forbidden and writes ACCESS_DENIED audit log.
     */
    @GetMapping
    @PreAuthorize("hasAuthority('APPOINTMENT_READ')")
    public List<Appointment> listAppointments(
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @RequestParam(required = false) Long doctorId,
        @AuthenticationPrincipal User currentUser,
        HttpServletRequest http
    ) {
        String roleCode = currentUser.getRole().getRoleCode();
        if ("DOCTOR".equals(roleCode)) {
            if (doctorId != null && !doctorId.equals(currentUser.getId())) {
                auditLogService.record(currentUser.getId(), currentUser.getFullName(), roleCode,
                    "ACCESS_DENIED", "Appointment", "doctorId=" + doctorId,
                    "Chặn bác sĩ xem lịch hẹn của bác sĩ khác (id=" + doctorId + ")",
                    http.getRemoteAddr(), "DENIED");
                throw new SecurityException("Bác sĩ chỉ được xem lịch khám của chính mình.");
            }
            return appointmentRepository.findByAppointmentDateAndDoctorId(date, currentUser.getId());
        }

        if (doctorId != null) {
            return appointmentRepository.findByAppointmentDateAndDoctorId(date, doctorId);
        }
        return appointmentRepository.findByAppointmentDate(date);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('APPOINTMENT_CREATE')")
    public ResponseEntity<?> createAppointment(@RequestBody CreateAppointmentReq req,
                                               @AuthenticationPrincipal User actor,
                                               HttpServletRequest http) {
        boolean isAfternoon = req.timeSlot() != null && req.timeSlot().compareTo("13:00") >= 0;

        // 1. Check weekly schedule shift
        int dow = req.appointmentDate().getDayOfWeek().getValue(); // 1=Mon..7=Sun
        DoctorSchedule sched = scheduleRepository.findByDoctorIdAndDayOfWeek(req.doctorId(), dow).orElse(null);
        if (sched != null) {
            if ("OFF".equals(sched.getShiftType())
                || ("MORNING".equals(sched.getShiftType()) && isAfternoon)
                || ("AFTERNOON".equals(sched.getShiftType()) && !isAfternoon)) {
                throw new IllegalStateException("Bác sĩ không có lịch trực vào khung giờ này.");
            }
        }

        // 2. Check APPROVED leave requests
        List<DoctorLeaveRequest> leaves = leaveRepository.findByDoctorIdAndLeaveDateAndStatus(
            req.doctorId(), req.appointmentDate(), "APPROVED"
        );
        boolean onLeave = leaves.stream().anyMatch(l ->
            "FULL_DAY".equals(l.getShiftType())
                || ("MORNING".equals(l.getShiftType()) && !isAfternoon)
                || ("AFTERNOON".equals(l.getShiftType()) && isAfternoon)
        );
        if (onLeave) {
            throw new IllegalStateException("Bác sĩ đã được duyệt nghỉ vào ngày/ca này.");
        }

        boolean conflict = appointmentRepository.existsByDoctorIdAndAppointmentDateAndTimeSlotAndStatusNot(
            req.doctorId(), req.appointmentDate(), req.timeSlot(), "CANCELLED"
        );
        if (conflict) {
            throw new IllegalStateException("Khung giờ " + req.timeSlot() + " của bác sĩ đã có lịch hẹn khác.");
        }
        Appointment a = new Appointment();
        a.setPatientId(req.patientId());
        a.setDoctorId(req.doctorId());
        a.setDepartmentId(req.departmentId());
        a.setAppointmentDate(req.appointmentDate());
        a.setTimeSlot(req.timeSlot());
        a.setReason(req.reason());
        a.setStatus("CONFIRMED");
        a.setCreatedBy(actor.getId());
        appointmentRepository.save(a);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "CREATE", "Appointment", String.valueOf(a.getId()),
            "Tạo lịch hẹn ngày " + req.appointmentDate() + " lúc " + req.timeSlot(),
            http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(a);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAuthority('APPOINTMENT_UPDATE')")
    public ResponseEntity<?> updateStatus(@PathVariable Long id, @RequestBody UpdateStatusReq req,
                                          @AuthenticationPrincipal User actor, HttpServletRequest http) {
        Appointment a = appointmentRepository.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy lịch hẹn."));
        a.setStatus(req.status());
        if ("CANCELLED".equals(req.status())) {
            a.setCancelReason(req.cancelReason());
        }
        appointmentRepository.save(a);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "UPDATE", "Appointment", String.valueOf(a.getId()),
            "Cập nhật trạng thái lịch hẹn → " + req.status(),
            http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("id", a.getId(), "status", a.getStatus()));
    }
}
