package vn.medicore.his.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.medicore.his.entity.*;
import vn.medicore.his.repository.*;
import vn.medicore.his.service.AuditLogService;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.*;

@RestController
@RequestMapping("/api/patients")
public class PatientController {
    private final PatientRepository patientRepo;
    private final PatientAllergyRepository allergyRepo;
    private final EncounterRepository encounterRepo;
    private final AppointmentRepository appointmentRepo;
    private final AuditLogService auditLogService;

    public PatientController(PatientRepository patientRepo,
                             PatientAllergyRepository allergyRepo,
                             EncounterRepository encounterRepo,
                             AppointmentRepository appointmentRepo,
                             AuditLogService auditLogService) {
        this.patientRepo = patientRepo;
        this.allergyRepo = allergyRepo;
        this.encounterRepo = encounterRepo;
        this.appointmentRepo = appointmentRepo;
        this.auditLogService = auditLogService;
    }

    public record CreatePatientReq(String fullName, LocalDate dob, String gender, String cccd,
                                   String phone, String address, String emergencyContact,
                                   String bhytNumber, LocalDate bhytValidTo) {}

    @GetMapping
    @PreAuthorize("hasAnyAuthority('PATIENT_PII_READ','EMR_PHI_READ','PRESCRIPTION_READ')")
    public List<Map<String, Object>> listPatients(@RequestParam(required = false) String q,
                                                  @AuthenticationPrincipal User actor) {
        String roleCode = actor.getRole().getRoleCode();
        List<Patient> source = patientRepo.findAll();

        // Row-level scope: DOCTOR only sees patients assigned to them
        if ("DOCTOR".equals(roleCode)) {
            Set<Long> assignedIds = new HashSet<>();
            encounterRepo.findByDoctorId(actor.getId()).forEach(e -> assignedIds.add(e.getPatientId()));
            appointmentRepo.findByAppointmentDateAndDoctorId(LocalDate.now(), actor.getId())
                .stream().filter(a -> !"CANCELLED".equals(a.getStatus()))
                .forEach(a -> assignedIds.add(a.getPatientId()));
            source = source.stream().filter(p -> assignedIds.contains(p.getId())).toList();
        }

        if (q != null && !q.isBlank()) {
            String lower = q.trim().toLowerCase();
            source = source.stream().filter(p ->
                p.getFullName().toLowerCase().contains(lower)
                    || p.getPatientCode().toLowerCase().contains(lower)
                    || p.getCccd().contains(lower)
                    || p.getPhone().contains(lower)
                    || (p.getBhytNumber() != null && p.getBhytNumber().toLowerCase().contains(lower))
            ).toList();
        }

        boolean mask = !("RECEPTIONIST".equals(roleCode) || "MANAGER".equals(roleCode));
        return source.stream()
            .sorted(Comparator.comparing(Patient::getId).reversed())
            .map(p -> toView(p, mask))
            .toList();
    }

    @PostMapping
    @PreAuthorize("hasAuthority('PATIENT_PII_CREATE')")
    public ResponseEntity<?> createPatient(@RequestBody CreatePatientReq req,
                                           @AuthenticationPrincipal User actor,
                                           HttpServletRequest http) {
        if (req.fullName() == null || req.fullName().isBlank() || req.cccd() == null || !req.cccd().matches("\\d{12}")) {
            throw new IllegalArgumentException("Vui lòng nhập họ tên và số CCCD đủ 12 chữ số.");
        }
        if (patientRepo.existsByCccd(req.cccd().trim())) {
            throw new IllegalStateException("Số CCCD đã tồn tại trong hệ thống. Vui lòng dùng lại hồ sơ cũ.");
        }
        String bhyt = (req.bhytNumber() == null || req.bhytNumber().isBlank()) ? null : req.bhytNumber().trim();
        if (bhyt != null && patientRepo.existsByBhytNumber(bhyt)) {
            throw new IllegalStateException("Số thẻ BHYT đã tồn tại trong hệ thống.");
        }

        String datePart = LocalDate.now().format(DateTimeFormatter.BASIC_ISO_DATE);
        long nextSeq = patientRepo.count() + 100;
        String patientCode = "BN-" + datePart + "-" + nextSeq;

        Patient p = new Patient();
        p.setPatientCode(patientCode);
        p.setFullName(req.fullName().trim());
        p.setDob(req.dob() == null ? LocalDate.of(1990, 1, 1) : req.dob());
        p.setGender("FEMALE".equalsIgnoreCase(req.gender()) || "Nữ".equals(req.gender()) ? "FEMALE" : "MALE");
        p.setCccd(req.cccd().trim());
        p.setPhone(req.phone() == null || req.phone().isBlank() ? "—" : req.phone().trim());
        p.setAddress(req.address());
        p.setEmergencyContact(req.emergencyContact());
        p.setBhytNumber(bhyt);
        p.setBhytValidTo(bhyt != null ? req.bhytValidTo() : null);
        if (bhyt == null) {
            p.setBhytStatus("SELF_PAY");
        } else if (req.bhytValidTo() != null && !req.bhytValidTo().isBefore(LocalDate.now())) {
            p.setBhytStatus("VALID");
        } else {
            p.setBhytStatus("EXPIRED");
        }
        patientRepo.save(p);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "CREATE", "Patient", p.getPatientCode(),
            "Tạo hồ sơ bệnh nhân mới: " + p.getFullName(), http.getRemoteAddr(), "SUCCESS");

        return ResponseEntity.ok(toView(p, false));
    }

    private Map<String, Object> toView(Patient p, boolean mask) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.getId());
        m.put("patientCode", p.getPatientCode());
        m.put("fullName", p.getFullName());
        m.put("dob", p.getDob().toString());
        m.put("gender", "FEMALE".equals(p.getGender()) ? "Nữ" : "Nam");
        m.put("cccd", mask && p.getCccd().length() > 5
            ? p.getCccd().charAt(0) + "*******" + p.getCccd().substring(p.getCccd().length() - 4)
            : p.getCccd());
        m.put("phone", p.getPhone());
        m.put("address", p.getAddress() == null ? "Chưa cập nhật" : p.getAddress());
        m.put("emergencyContact", p.getEmergencyContact() == null ? "Chưa cập nhật" : p.getEmergencyContact());
        String bhyt = p.getBhytNumber();
        m.put("bhytNumber", bhyt == null ? null
            : (mask && bhyt.length() > 8 ? bhyt.substring(0, 4) + "****" + bhyt.substring(bhyt.length() - 4) : bhyt));
        m.put("bhytValidTo", p.getBhytValidTo() == null ? null : p.getBhytValidTo().toString());
        m.put("bhytStatus", p.getBhytStatus());
        m.put("allergies", allergyRepo.findByPatientId(p.getId()).stream().map(PatientAllergy::getAllergen).toList());
        return m;
    }
}
