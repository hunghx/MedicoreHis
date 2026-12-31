package vn.medicore.his.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.medicore.his.entity.DoctorLeaveRequest;
import vn.medicore.his.entity.DoctorSchedule;
import vn.medicore.his.entity.User;
import vn.medicore.his.repository.DoctorLeaveRequestRepository;
import vn.medicore.his.repository.DoctorScheduleRepository;
import vn.medicore.his.service.AuditLogService;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class ScheduleController {
    private final DoctorScheduleRepository scheduleRepo;
    private final DoctorLeaveRequestRepository leaveRepo;
    private final AuditLogService auditLogService;

    public ScheduleController(DoctorScheduleRepository scheduleRepo,
                              DoctorLeaveRequestRepository leaveRepo,
                              AuditLogService auditLogService) {
        this.scheduleRepo = scheduleRepo;
        this.leaveRepo = leaveRepo;
        this.auditLogService = auditLogService;
    }

    public record UpsertScheduleReq(Long doctorId, int dayOfWeek, String shiftType, Long roomId) {}
    public record CreateLeaveReq(Long doctorId, LocalDate leaveDate, String shiftType, String leaveType, String reason) {}
    public record LeaveDecisionReq(String status, String reviewNote) {}

    @GetMapping("/schedules")
    @PreAuthorize("hasAuthority('APPOINTMENT_READ')")
    public List<DoctorSchedule> listSchedules(@RequestParam(required = false) Long doctorId,
                                              @AuthenticationPrincipal User actor) {
        if ("DOCTOR".equals(actor.getRole().getRoleCode())) {
            return scheduleRepo.findByDoctorIdOrderByDayOfWeekAsc(actor.getId());
        }
        if (doctorId != null) {
            return scheduleRepo.findByDoctorIdOrderByDayOfWeekAsc(doctorId);
        }
        return scheduleRepo.findAll();
    }

    @PutMapping("/schedules")
    @PreAuthorize("hasRole('MANAGER')")
    public ResponseEntity<?> upsertSchedule(@RequestBody UpsertScheduleReq req,
                                            @AuthenticationPrincipal User actor,
                                            HttpServletRequest http) {
        if (req.dayOfWeek() < 1 || req.dayOfWeek() > 7) {
            throw new IllegalArgumentException("Thứ trong tuần phải từ 1 (Thứ 2) đến 7 (Chủ Nhật).");
        }
        DoctorSchedule s = scheduleRepo.findByDoctorIdAndDayOfWeek(req.doctorId(), req.dayOfWeek())
            .orElseGet(() -> {
                DoctorSchedule n = new DoctorSchedule();
                n.setDoctorId(req.doctorId());
                n.setDayOfWeek(req.dayOfWeek());
                return n;
            });
        s.setShiftType(req.shiftType());
        s.setRoomId(req.roomId());
        switch (req.shiftType()) {
            case "MORNING" -> { s.setStartTime(LocalTime.of(8, 0)); s.setEndTime(LocalTime.of(12, 0)); }
            case "AFTERNOON" -> { s.setStartTime(LocalTime.of(13, 30)); s.setEndTime(LocalTime.of(16, 30)); }
            case "FULL_DAY" -> { s.setStartTime(LocalTime.of(8, 0)); s.setEndTime(LocalTime.of(16, 30)); }
            default -> { s.setStartTime(null); s.setEndTime(null); }
        }
        scheduleRepo.save(s);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "UPDATE", "DoctorSchedule", req.doctorId() + "-D" + req.dayOfWeek(),
            "Cập nhật ca trực bác sĩ → " + req.shiftType(), http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(s);
    }

    @GetMapping("/leaves")
    @PreAuthorize("hasAuthority('APPOINTMENT_READ')")
    public List<DoctorLeaveRequest> listLeaves(@RequestParam(required = false) Long doctorId,
                                               @AuthenticationPrincipal User actor) {
        if ("DOCTOR".equals(actor.getRole().getRoleCode())) {
            return leaveRepo.findByDoctorIdOrderByLeaveDateDesc(actor.getId());
        }
        if (doctorId != null) {
            return leaveRepo.findByDoctorIdOrderByLeaveDateDesc(doctorId);
        }
        return leaveRepo.findAllByOrderByLeaveDateDesc();
    }

    @PostMapping("/leaves")
    @PreAuthorize("hasAnyRole('DOCTOR','MANAGER')")
    public ResponseEntity<?> createLeave(@RequestBody CreateLeaveReq req,
                                         @AuthenticationPrincipal User actor,
                                         HttpServletRequest http) {
        if (req.leaveDate() == null || req.reason() == null || req.reason().isBlank()) {
            throw new IllegalArgumentException("Vui lòng nhập đầy đủ ngày nghỉ và lý do.");
        }
        Long targetDoctorId = "DOCTOR".equals(actor.getRole().getRoleCode()) ? actor.getId() : req.doctorId();
        DoctorLeaveRequest l = new DoctorLeaveRequest();
        l.setDoctorId(targetDoctorId);
        l.setLeaveDate(req.leaveDate());
        l.setShiftType(req.shiftType() == null ? "FULL_DAY" : req.shiftType());
        l.setLeaveType(req.leaveType() == null ? "ANNUAL" : req.leaveType());
        l.setReason(req.reason().trim());
        l.setStatus("PENDING");
        leaveRepo.save(l);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "CREATE", "DoctorLeave", String.valueOf(l.getId()),
            "Gửi đơn xin nghỉ ngày " + req.leaveDate() + " (" + l.getShiftType() + ")",
            http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(l);
    }

    @PatchMapping("/leaves/{id}/decision")
    @PreAuthorize("hasRole('MANAGER')")
    public ResponseEntity<?> decideLeave(@PathVariable Long id,
                                         @RequestBody LeaveDecisionReq req,
                                         @AuthenticationPrincipal User actor,
                                         HttpServletRequest http) {
        DoctorLeaveRequest l = leaveRepo.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn nghỉ."));
        if (!"APPROVED".equals(req.status()) && !"REJECTED".equals(req.status())) {
            throw new IllegalArgumentException("Trạng thái duyệt không hợp lệ.");
        }
        l.setStatus(req.status());
        l.setReviewedBy(actor.getId());
        l.setReviewNote(req.reviewNote());
        leaveRepo.save(l);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "UPDATE", "DoctorLeave", String.valueOf(l.getId()),
            ("APPROVED".equals(req.status()) ? "Duyệt" : "Từ chối") + " đơn nghỉ ngày " + l.getLeaveDate(),
            http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(l);
    }

    @PatchMapping("/leaves/{id}/cancel")
    @PreAuthorize("hasAnyRole('DOCTOR','MANAGER')")
    public ResponseEntity<?> cancelLeave(@PathVariable Long id,
                                         @AuthenticationPrincipal User actor,
                                         HttpServletRequest http) {
        DoctorLeaveRequest l = leaveRepo.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn nghỉ."));
        if ("DOCTOR".equals(actor.getRole().getRoleCode()) && !l.getDoctorId().equals(actor.getId())) {
            throw new SecurityException("Bạn chỉ được hủy đơn nghỉ của chính mình.");
        }
        if (!"PENDING".equals(l.getStatus())) {
            throw new IllegalStateException("Chỉ được hủy đơn đang ở trạng thái chờ duyệt.");
        }
        l.setStatus("CANCELLED");
        leaveRepo.save(l);
        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "UPDATE", "DoctorLeave", String.valueOf(l.getId()), "Hủy đơn xin nghỉ", http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("id", l.getId(), "status", "CANCELLED"));
    }
}
