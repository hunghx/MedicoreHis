package vn.medicore.his.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

@Entity
@Table(name = "encounters")
public class Encounter {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "encounter_code", nullable = false, unique = true, length = 32)
    private String encounterCode;

    @Column(name = "queue_number", nullable = false)
    private int queueNumber;

    @Column(name = "patient_id", nullable = false)
    private Long patientId;

    @Column(name = "doctor_id", nullable = false)
    private Long doctorId;

    @Column(name = "room_id", nullable = false)
    private Long roomId;

    @Column(name = "visit_date", nullable = false)
    private LocalDate visitDate;

    @Column(name = "check_in_time", nullable = false)
    private LocalTime checkInTime;

    @Column(length = 255)
    private String reason;

    @Column(nullable = false, length = 20)
    private String status = "WAITING";

    @Column(name = "vital_bp", length = 32)
    private String vitalBp;

    @Column(name = "vital_temp", length = 16)
    private String vitalTemp;

    @Column(name = "vital_hr", length = 16)
    private String vitalHr;

    @Column(name = "is_locked", nullable = false)
    private boolean locked = false;

    @Column(name = "locked_at")
    private LocalDateTime lockedAt;

    @Column(name = "locked_by")
    private Long lockedBy;

    @Column(name = "unlock_reason", length = 255)
    private String unlockReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public String getEncounterCode() { return encounterCode; }
    public void setEncounterCode(String encounterCode) { this.encounterCode = encounterCode; }
    public int getQueueNumber() { return queueNumber; }
    public void setQueueNumber(int queueNumber) { this.queueNumber = queueNumber; }
    public Long getPatientId() { return patientId; }
    public void setPatientId(Long patientId) { this.patientId = patientId; }
    public Long getDoctorId() { return doctorId; }
    public void setDoctorId(Long doctorId) { this.doctorId = doctorId; }
    public Long getRoomId() { return roomId; }
    public void setRoomId(Long roomId) { this.roomId = roomId; }
    public LocalDate getVisitDate() { return visitDate; }
    public void setVisitDate(LocalDate visitDate) { this.visitDate = visitDate; }
    public LocalTime getCheckInTime() { return checkInTime; }
    public void setCheckInTime(LocalTime checkInTime) { this.checkInTime = checkInTime; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getVitalBp() { return vitalBp; }
    public void setVitalBp(String vitalBp) { this.vitalBp = vitalBp; }
    public String getVitalTemp() { return vitalTemp; }
    public void setVitalTemp(String vitalTemp) { this.vitalTemp = vitalTemp; }
    public String getVitalHr() { return vitalHr; }
    public void setVitalHr(String vitalHr) { this.vitalHr = vitalHr; }
    public boolean isLocked() { return locked; }
    public void setLocked(boolean locked) { this.locked = locked; }
    public LocalDateTime getLockedAt() { return lockedAt; }
    public void setLockedAt(LocalDateTime lockedAt) { this.lockedAt = lockedAt; }
    public Long getLockedBy() { return lockedBy; }
    public void setLockedBy(Long lockedBy) { this.lockedBy = lockedBy; }
    public String getUnlockReason() { return unlockReason; }
    public void setUnlockReason(String unlockReason) { this.unlockReason = unlockReason; }
    public Instant getCreatedAt() { return createdAt; }
}
