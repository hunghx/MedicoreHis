package vn.medicore.his.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import vn.medicore.his.entity.*;
import vn.medicore.his.repository.*;
import vn.medicore.his.service.AuditLogService;

import java.time.LocalDateTime;
import java.util.*;

@RestController
@RequestMapping("/api/encounters/{encounterId}")
public class EmrController {
    private final EncounterRepository encounterRepo;
    private final DiagnosisRepository diagnosisRepo;
    private final MedicineRepository medicineRepo;
    private final PatientAllergyRepository allergyRepo;
    private final PrescriptionRepository prescriptionRepo;
    private final PrescriptionDetailRepository rxDetailRepo;
    private final EncounterAddendumRepository addendumRepo;
    private final AuditLogService auditLogService;

    public EmrController(EncounterRepository encounterRepo,
                         DiagnosisRepository diagnosisRepo,
                         MedicineRepository medicineRepo,
                         PatientAllergyRepository allergyRepo,
                         PrescriptionRepository prescriptionRepo,
                         PrescriptionDetailRepository rxDetailRepo,
                         EncounterAddendumRepository addendumRepo,
                         AuditLogService auditLogService) {
        this.encounterRepo = encounterRepo;
        this.diagnosisRepo = diagnosisRepo;
        this.medicineRepo = medicineRepo;
        this.allergyRepo = allergyRepo;
        this.prescriptionRepo = prescriptionRepo;
        this.rxDetailRepo = rxDetailRepo;
        this.addendumRepo = addendumRepo;
        this.auditLogService = auditLogService;
    }

    public record VitalsReq(String bp, String temp, String hr) {}
    public record DiagnosisReq(String icd10Code, String diseaseName, String diagnosisType, String notes) {}
    public record AddRxItemReq(Long medicineId, int quantity, String dosage, String usageInstruction, boolean confirmDuplicate) {}
    public record AddendumReq(String note) {}
    public record UnlockReq(String reason) {}

    private Encounter requireEncounter(Long encounterId) {
        return encounterRepo.findById(encounterId)
            .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy lượt khám #" + encounterId));
    }

    private void ensureDoctorAssigned(Encounter enc, User actor, HttpServletRequest http) {
        if ("DOCTOR".equals(actor.getRole().getRoleCode()) && !enc.getDoctorId().equals(actor.getId())) {
            auditLogService.record(actor.getId(), actor.getFullName(), "DOCTOR", "ACCESS_DENIED",
                "Encounter", enc.getEncounterCode(), "Chặn bác sĩ truy cập bệnh án của bác sĩ khác",
                http.getRemoteAddr(), "DENIED");
            throw new SecurityException("Bác sĩ chỉ được truy cập hồ sơ bệnh nhân được phân công.");
        }
    }

    private void ensureNotLocked(Encounter enc) {
        if (enc.isLocked()) {
            throw new IllegalStateException("Bệnh án đã khóa. Vui lòng thêm ghi chú bổ sung hoặc nhờ Quản lý mở khóa.");
        }
    }

    @GetMapping("/emr")
    @PreAuthorize("hasAuthority('EMR_PHI_READ')")
    public Map<String, Object> getEmr(@PathVariable Long encounterId,
                                      @AuthenticationPrincipal User actor,
                                      HttpServletRequest http) {
        Encounter enc = requireEncounter(encounterId);
        ensureDoctorAssigned(enc, actor, http);

        Prescription rx = prescriptionRepo.findFirstByEncounterIdOrderByIdDesc(encounterId).orElse(null);
        List<PrescriptionDetail> rxItems = rx != null ? rxDetailRepo.findByPrescriptionId(rx.getId()) : List.of();

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "READ", "EncounterPHI", enc.getEncounterCode(),
            "Xem chi tiết bệnh án & đơn thuốc", http.getRemoteAddr(), "SUCCESS");

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("encounter", enc);
        res.put("allergies", allergyRepo.findByPatientId(enc.getPatientId()));
        res.put("diagnoses", diagnosisRepo.findByEncounterId(encounterId));
        res.put("prescription", rx);
        res.put("prescriptionDetails", rxItems);
        res.put("addendums", addendumRepo.findByEncounterIdOrderByCreatedAtAsc(encounterId));
        return res;
    }

    @PostMapping("/start")
    @PreAuthorize("hasAuthority('EMR_PHI_WRITE') and hasRole('DOCTOR')")
    public ResponseEntity<?> startExam(@PathVariable Long encounterId,
                                       @AuthenticationPrincipal User actor,
                                       HttpServletRequest http) {
        Encounter enc = requireEncounter(encounterId);
        ensureDoctorAssigned(enc, actor, http);
        ensureNotLocked(enc);
        enc.setStatus("IN_PROGRESS");
        encounterRepo.save(enc);
        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "UPDATE", "Encounter", enc.getEncounterCode(), "Bắt đầu khám bệnh", http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("status", enc.getStatus()));
    }

    @PutMapping("/vitals")
    @PreAuthorize("hasAuthority('EMR_PHI_WRITE')")
    public ResponseEntity<?> updateVitals(@PathVariable Long encounterId,
                                          @RequestBody VitalsReq req,
                                          @AuthenticationPrincipal User actor,
                                          HttpServletRequest http) {
        Encounter enc = requireEncounter(encounterId);
        ensureDoctorAssigned(enc, actor, http);
        ensureNotLocked(enc);
        enc.setVitalBp(req.bp());
        enc.setVitalTemp(req.temp());
        enc.setVitalHr(req.hr());
        encounterRepo.save(enc);
        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "UPDATE", "VitalSigns", enc.getEncounterCode(),
            "Cập nhật sinh hiệu: " + req.bp() + " / " + req.temp() + " / " + req.hr(),
            http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("status", "UPDATED"));
    }

    @PostMapping("/diagnoses")
    @PreAuthorize("hasAuthority('EMR_PHI_WRITE') and hasRole('DOCTOR')")
    public ResponseEntity<?> addDiagnosis(@PathVariable Long encounterId,
                                          @RequestBody DiagnosisReq req,
                                          @AuthenticationPrincipal User actor,
                                          HttpServletRequest http) {
        Encounter enc = requireEncounter(encounterId);
        ensureDoctorAssigned(enc, actor, http);
        ensureNotLocked(enc);
        if (diagnosisRepo.existsByEncounterIdAndIcd10Code(encounterId, req.icd10Code())) {
            throw new IllegalStateException("Mã ICD-10 " + req.icd10Code() + " đã có trong lượt khám.");
        }
        Diagnosis dx = new Diagnosis();
        dx.setEncounterId(encounterId);
        dx.setIcd10Code(req.icd10Code());
        dx.setDiseaseName(req.diseaseName());
        dx.setDiagnosisType(req.diagnosisType() == null ? "PRIMARY" : req.diagnosisType());
        dx.setNotes(req.notes());
        diagnosisRepo.save(dx);

        if ("WAITING".equals(enc.getStatus())) {
            enc.setStatus("IN_PROGRESS");
            encounterRepo.save(enc);
        }
        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "CREATE", "Diagnosis", enc.getEncounterCode(),
            "Thêm chẩn đoán " + req.icd10Code() + " — " + req.diseaseName(), http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(dx);
    }

    @DeleteMapping("/diagnoses/{icd10}")
    @PreAuthorize("hasAuthority('EMR_PHI_WRITE') and hasRole('DOCTOR')")
    public ResponseEntity<?> removeDiagnosis(@PathVariable Long encounterId,
                                             @PathVariable String icd10,
                                             @AuthenticationPrincipal User actor,
                                             HttpServletRequest http) {
        Encounter enc = requireEncounter(encounterId);
        ensureDoctorAssigned(enc, actor, http);
        ensureNotLocked(enc);
        Diagnosis dx = diagnosisRepo.findByEncounterIdAndIcd10Code(encounterId, icd10)
            .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy mã chẩn đoán."));
        diagnosisRepo.delete(dx);
        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "UPDATE", "Diagnosis", enc.getEncounterCode(),
            "Gỡ mã chẩn đoán " + icd10 + " khi bệnh án đang mở", http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("removed", icd10));
    }

    @PostMapping("/prescriptions/items")
    @PreAuthorize("hasAuthority('PRESCRIPTION_WRITE')")
    @Transactional
    public ResponseEntity<?> addPrescriptionItem(@PathVariable Long encounterId,
                                                 @RequestBody AddRxItemReq req,
                                                 @AuthenticationPrincipal User actor,
                                                 HttpServletRequest http) {
        Encounter enc = requireEncounter(encounterId);
        ensureDoctorAssigned(enc, actor, http);
        ensureNotLocked(enc);

        if (req.quantity() <= 0) {
            throw new IllegalArgumentException("Số lượng thuốc phải lớn hơn 0.");
        }
        Medicine med = medicineRepo.findById(req.medicineId())
            .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy thuốc."));
        if (req.quantity() > med.getStockQuantity()) {
            throw new IllegalStateException("Không đủ tồn kho: " + med.getMedicineName() + " còn " + med.getStockQuantity());
        }

        // 1. Allergy safety check (hard block)
        boolean allergic = allergyRepo.findByPatientId(enc.getPatientId()).stream()
            .anyMatch(a -> a.getAllergen().equalsIgnoreCase(med.getActiveIngredient()));
        if (allergic) {
            throw new IllegalStateException("Cảnh báo dị ứng: Bệnh nhân dị ứng với hoạt chất " + med.getActiveIngredient());
        }

        Prescription rx = prescriptionRepo.findFirstByEncounterIdOrderByIdDesc(encounterId).orElseGet(() -> {
            Prescription created = new Prescription();
            created.setPrescriptionCode("RX-" + System.currentTimeMillis());
            created.setEncounterId(encounterId);
            created.setDoctorId(actor.getId());
            created.setStatus("DRAFT");
            return prescriptionRepo.save(created);
        });

        // 2. Duplicate active ingredient check (warning unless confirmed)
        boolean dupActive = rxDetailRepo.findByPrescriptionId(rx.getId()).stream()
            .map(d -> medicineRepo.findById(d.getMedicineId()).orElse(null))
            .filter(Objects::nonNull)
            .anyMatch(existing -> existing.getActiveIngredient().equalsIgnoreCase(med.getActiveIngredient()));
        if (dupActive && !req.confirmDuplicate()) {
            throw new IllegalStateException("DUPLICATE_ACTIVE_INGREDIENT:" + med.getActiveIngredient());
        }

        PrescriptionDetail item = new PrescriptionDetail();
        item.setPrescriptionId(rx.getId());
        item.setMedicineId(med.getId());
        item.setQuantity(req.quantity());
        item.setDosage(req.dosage() == null ? "Theo chỉ định" : req.dosage());
        item.setUsageInstruction(req.usageInstruction());
        rxDetailRepo.save(item);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "CREATE", "Prescription", enc.getEncounterCode(),
            "Kê thuốc: " + med.getMedicineName() + " (SL: " + req.quantity() + ")", http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(item);
    }

    @DeleteMapping("/prescriptions/items/{itemId}")
    @PreAuthorize("hasAuthority('PRESCRIPTION_WRITE')")
    public ResponseEntity<?> removeRxItem(@PathVariable Long encounterId,
                                          @PathVariable Long itemId,
                                          @AuthenticationPrincipal User actor,
                                          HttpServletRequest http) {
        Encounter enc = requireEncounter(encounterId);
        ensureDoctorAssigned(enc, actor, http);
        ensureNotLocked(enc);
        rxDetailRepo.deleteById(itemId);
        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "UPDATE", "Prescription", enc.getEncounterCode(),
            "Gỡ dòng thuốc #" + itemId + " khi đơn đang mở", http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("removed", itemId));
    }

    @PostMapping("/lock")
    @PreAuthorize("hasAuthority('EMR_LOCK_SIGNOFF')")
    @Transactional
    public ResponseEntity<?> lockEncounter(@PathVariable Long encounterId,
                                           @AuthenticationPrincipal User actor,
                                           HttpServletRequest http) {
        Encounter enc = requireEncounter(encounterId);
        ensureDoctorAssigned(enc, actor, http);
        enc.setStatus("COMPLETED");
        enc.setLocked(true);
        enc.setLockedAt(LocalDateTime.now());
        enc.setLockedBy(actor.getId());
        encounterRepo.save(enc);

        prescriptionRepo.findFirstByEncounterIdOrderByIdDesc(encounterId).ifPresent(rx -> {
            rx.setStatus("FINALIZED");
            prescriptionRepo.save(rx);
        });

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "LOCK", "Encounter", enc.getEncounterCode(),
            "Khóa bệnh án & chốt đơn thuốc", http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("locked", true, "status", "COMPLETED"));
    }

    @PostMapping("/addendums")
    @PreAuthorize("hasAuthority('EMR_ADDENDUM_CREATE')")
    public ResponseEntity<?> addAddendum(@PathVariable Long encounterId,
                                         @RequestBody AddendumReq req,
                                         @AuthenticationPrincipal User actor,
                                         HttpServletRequest http) {
        Encounter enc = requireEncounter(encounterId);
        ensureDoctorAssigned(enc, actor, http);
        if (req.note() == null || req.note().isBlank()) {
            throw new IllegalArgumentException("Nội dung ghi chú bổ sung không được để trống.");
        }
        EncounterAddendum add = new EncounterAddendum();
        add.setEncounterId(encounterId);
        add.setAuthorId(actor.getId());
        add.setNote(req.note().trim());
        addendumRepo.save(add);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "ADDENDUM", "Encounter", enc.getEncounterCode(),
            "Thêm ghi chú bổ sung (Addendum)", http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(add);
    }

    @PostMapping("/unlock")
    @PreAuthorize("hasAuthority('EMR_UNLOCK')")
    public ResponseEntity<?> unlockEncounter(@PathVariable Long encounterId,
                                             @RequestBody UnlockReq req,
                                             @AuthenticationPrincipal User actor,
                                             HttpServletRequest http) {
        Encounter enc = requireEncounter(encounterId);
        if (req.reason() == null || req.reason().isBlank()) {
            throw new IllegalArgumentException("Bắt buộc nhập lý do mở khóa bệnh án.");
        }
        enc.setLocked(false);
        enc.setStatus("IN_PROGRESS");
        enc.setUnlockReason(req.reason().trim());
        encounterRepo.save(enc);

        auditLogService.record(actor.getId(), actor.getFullName(), actor.getRole().getRoleCode(),
            "UNLOCK", "Encounter", enc.getEncounterCode(),
            "Mở khóa bệnh án ngoại lệ. Lý do: " + req.reason().trim(), http.getRemoteAddr(), "SUCCESS");
        return ResponseEntity.ok(Map.of("locked", false, "status", "IN_PROGRESS"));
    }
}
