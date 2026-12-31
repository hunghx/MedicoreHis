package vn.medicore.his.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import vn.medicore.his.entity.*;
import vn.medicore.his.repository.*;
import vn.medicore.his.service.AuditLogService;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@RestController
@RequestMapping("/api")
public class ClinicController {
    private final ClinicRoomRepository roomRepo;
    private final EncounterRepository encounterRepo;
    private final DiagnosisRepository diagnosisRepo;
    private final PrescriptionRepository prescriptionRepo;
    private final PrescriptionDetailRepository rxDetailRepo;
    private final MedicineRepository medicineRepo;
    private final EncounterAddendumRepository addendumRepo;
    private final UserRepository userRepo;
    private final DepartmentRepository deptRepo;
    private final AuditLogService auditLogService;

    public ClinicController(ClinicRoomRepository roomRepo,
                            EncounterRepository encounterRepo,
                            DiagnosisRepository diagnosisRepo,
                            PrescriptionRepository prescriptionRepo,
                            PrescriptionDetailRepository rxDetailRepo,
                            MedicineRepository medicineRepo,
                            EncounterAddendumRepository addendumRepo,
                            UserRepository userRepo,
                            DepartmentRepository deptRepo,
                            AuditLogService auditLogService) {
        this.roomRepo = roomRepo;
        this.encounterRepo = encounterRepo;
        this.diagnosisRepo = diagnosisRepo;
        this.prescriptionRepo = prescriptionRepo;
        this.rxDetailRepo = rxDetailRepo;
        this.medicineRepo = medicineRepo;
        this.addendumRepo = addendumRepo;
        this.userRepo = userRepo;
        this.deptRepo = deptRepo;
        this.auditLogService = auditLogService;
    }

    public record UpdateRoomStatusReq(String status) {}
    public record CheckInReq(Long patientId, Long doctorId, String reason) {}
    public record UpdateEncStatusReq(String status) {}

    @GetMapping("/doctors")
    public List<Map<String, Object>> listDoctors() {
        List<ClinicRoom> rooms = roomRepo.findAll();
        return userRepo.findAll().stream()
            .filter(u -> "DOCTOR".equals(u.getRole().getRoleCode()) && u.isActive())
            .map(u -> {
                ClinicRoom room = rooms.stream().filter(r -> u.getId().equals(r.getDoctorId())).findFirst().orElse(null);
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", String.valueOf(u.getId()));
                m.put("name", u.getFullName());
                m.put("department", u.getDepartment() == null ? "Đa khoa" : u.getDepartment().getDeptName());
                m.put("roomId", room == null ? "" : String.valueOf(room.getId()));
                m.put("roomName", room == null ? "Chưa gán phòng" : room.getRoomCode() + " · " + room.getRoomName());
                m.put("specialty", u.getDepartment() == null ? "Đa khoa" : u.getDepartment().getDeptName());
                return m;
            }).toList();
    }

    @GetMapping("/rooms")
    @PreAuthorize("hasAnyAuthority('QUEUE_READ','APPOINTMENT_READ')")
    public List<Map<String, Object>> listRooms() {
        Map<Long, String> deptMap = new HashMap<>();
        deptRepo.findAll().forEach(d -> deptMap.put(d.getId(), d.getDeptName()));
        return roomRepo.findAll().stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", String.valueOf(r.getId()));
            m.put("code", r.getRoomCode());
            m.put("name", r.getRoomName());
            m.put("department", deptMap.getOrDefault(r.getDepartmentId(), ""));
            m.put("doctorId", r.getDoctorId() == null ? "" : String.valueOf(r.getDoctorId()));
            m.put("status", r.getStatus());
            m.put("maxCapacityPerShift", r.getMaxCapacityPerShift());
            return m;
        }).toList();
    }

    @PatchMapping("/rooms/{id}/status")
    @PreAuthorize("hasAuthority('QUEUE_UPDATE_STATUS')")
    public ResponseEntity<?> updateRoomStatus(@PathVariable Long id, @RequestBody UpdateRoomStatusReq req) {
        ClinicRoom r = roomRepo.findById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phòng khám."));
        r.setStatus(req.status());
        roomRepo.save(r);
        return ResponseEntity.ok(Map.of("id", r.getId(), "status", r.getStatus()));
    }

    @GetMapping("/encounters")
    @PreAuthorize("hasAnyAuthority('QUEUE_READ','EMR_PHI_READ','PRESCRIPTION_READ')")
    public List<Map<String, Object>> listEncounters(
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @AuthenticationPrincipal User actor
    ) {
        List<Encounter> list = date != null
            ? encounterRepo.findByVisitDateOrderByQueueNumberAsc(date)
            : encounterRepo.findAll();
        if ("DOCTOR".equals(actor.getRole().getRoleCode())) {
            list = list.stream().filter(e -> actor.getId().equals(e.getDoctorId())).toList();
        }
        boolean includePhi = actor.getRole().getPermissions().stream()
            .anyMatch(p -> "EMR_PHI_READ".equals(p.getPermissionCode()) || "PRESCRIPTION_READ".equals(p.getPermissionCode()));

        return list.stream().map(e -> toEncounterView(e, includePhi)).toList();
    }

    @PostMapping("/encounters/check-in")
    @PreAuthorize("hasAuthority('QUEUE_CHECKIN')")
    @Transactional
    public ResponseEntity<?> checkIn(@RequestBody CheckInReq req,
                                     @AuthenticationPrincipal User actor,
                                     HttpServletRequest http) {
        LocalDate today = LocalDate.now();
        boolean alreadyActive = encounterRepo.existsByPatientIdAndVisitDateAndStatusIn(
            req.patientId(), today, List.of("WAITING", "IN_PROGRESS")
        );
        if (alreadyActive) {
            throw new IllegalStateException("Bệnh nhân đang có lượt khám chưa hoàn tất hôm nay.");
        }
        ClinicRoom room = roomRepo.findFirstByDoctorId(req.doctorId())
            .orElseThrow(() -> new IllegalArgumentException("Bác sĩ chưa được gán phòng khám."));
        int maxQ = encounterRepo.findByVisitDateOrderByQueueNumberAsc(today).stream()
            .mapToInt(Encounter::getQueueNumber).max().orElse(0);
        int nextQ = maxQ + 1;

        Encounter enc = new Encounter();
        enc.setEncounterCode("ENC-" + today.format(DateTimeFormatter.BASIC_ISO_DATE) + "-" + String.format("%03d", nextQ));
        enc.setQueueNumber(nextQ);
        enc.setPatientId(req.patientId());
        enc.setDoctorId(req.doctorId());
        enc.setRoomId(room.getId());
        enc.setVisitDate(today);
        enc.setCheckInTime(LocalTime.now());
        enc.setReason(req.reason());
        enc.setStatus("WAITING");
        encounterRepo.save(enc);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "CREATE", "Encounter", enc.getEncounterCode(),
            "Check-in cấp số #" + String.format("%03d", nextQ) + " vào " + room.getRoomCode(),
            http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(toEncounterView(enc, false));
    }

    @PatchMapping("/encounters/{id}/status")
    @PreAuthorize("hasAuthority('QUEUE_UPDATE_STATUS')")
    public ResponseEntity<?> updateEncounterStatus(@PathVariable Long id,
                                                   @RequestBody UpdateEncStatusReq req,
                                                   @AuthenticationPrincipal User actor,
                                                   HttpServletRequest http) {
        Encounter enc = encounterRepo.findById(id)
            .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy lượt khám."));
        if ("CANCELLED".equals(req.status()) && !"WAITING".equals(enc.getStatus())) {
            throw new IllegalStateException("Chỉ được hủy lượt khám khi đang ở trạng thái chờ khám.");
        }
        enc.setStatus(req.status());
        if ("COMPLETED".equals(req.status())) {
            enc.setLocked(true);
            enc.setLockedAt(LocalDateTime.now());
            enc.setLockedBy(actor.getId());
        }
        encounterRepo.save(enc);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "COMPLETED".equals(req.status()) ? "LOCK" : "UPDATE",
            "Encounter", enc.getEncounterCode(),
            "Cập nhật trạng thái → " + req.status(),
            http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(toEncounterView(enc, false));
    }

    private Map<String, Object> toEncounterView(Encounter e, boolean includePhi) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", String.valueOf(e.getId()));
        m.put("encounterCode", e.getEncounterCode());
        m.put("queueNumber", e.getQueueNumber());
        m.put("patientId", String.valueOf(e.getPatientId()));
        m.put("doctorId", String.valueOf(e.getDoctorId()));
        m.put("roomId", String.valueOf(e.getRoomId()));
        m.put("checkInTime", e.getCheckInTime() == null ? "08:00" : e.getCheckInTime().toString().substring(0, 5));
        m.put("visitDate", e.getVisitDate().toString());
        m.put("reason", e.getReason() == null ? "" : e.getReason());
        m.put("status", e.getStatus());
        m.put("isLocked", e.isLocked());
        m.put("lockedAt", e.getLockedAt() == null ? null : e.getLockedAt().toString());
        m.put("lockedBy", e.getLockedBy() == null ? null : String.valueOf(e.getLockedBy()));
        if (e.getVitalBp() != null || e.getVitalTemp() != null || e.getVitalHr() != null) {
            m.put("vitalSigns", Map.of(
                "bp", e.getVitalBp() == null ? "—" : e.getVitalBp(),
                "temp", e.getVitalTemp() == null ? "—" : e.getVitalTemp(),
                "hr", e.getVitalHr() == null ? "—" : e.getVitalHr()
            ));
        }
        if (includePhi) {
            m.put("diagnoses", diagnosisRepo.findByEncounterId(e.getId()).stream().map(d -> Map.of(
                "icd10", d.getIcd10Code(),
                "name", d.getDiseaseName(),
                "type", d.getDiagnosisType()
            )).toList());
            Prescription rx = prescriptionRepo.findFirstByEncounterIdOrderByIdDesc(e.getId()).orElse(null);
            List<Map<String, Object>> rxList = new ArrayList<>();
            if (rx != null) {
                for (PrescriptionDetail d : rxDetailRepo.findByPrescriptionId(rx.getId())) {
                    Medicine med = medicineRepo.findById(d.getMedicineId()).orElse(null);
                    if (med != null) {
                        rxList.add(Map.of(
                            "id", String.valueOf(d.getId()),
                            "medicineName", med.getMedicineName(),
                            "activeIngredient", med.getActiveIngredient(),
                            "quantity", d.getQuantity() + " " + med.getUnit(),
                            "usage", d.getUsageInstruction()
                        ));
                    }
                }
            }
            m.put("prescriptions", rxList);
            m.put("addendums", addendumRepo.findByEncounterIdOrderByCreatedAtAsc(e.getId()).stream().map(a -> Map.of(
                "id", String.valueOf(a.getId()),
                "createdAt", a.getCreatedAt().toString(),
                "author", userRepo.findById(a.getAuthorId()).map(User::getFullName).orElse("Bác sĩ"),
                "note", a.getNote()
            )).toList());
        } else {
            m.put("diagnoses", List.of());
            m.put("prescriptions", List.of());
            m.put("addendums", List.of());
        }
        return m;
    }
}
