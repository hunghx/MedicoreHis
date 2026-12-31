package vn.medicore.his.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "patient_allergies")
public class PatientAllergy {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "patient_id", nullable = false)
    private Long patientId;

    @Column(nullable = false, length = 120)
    private String allergen;

    @Column(nullable = false, length = 20)
    private String severity = "MODERATE";

    @Column(length = 255)
    private String notes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public Long getPatientId() { return patientId; }
    public String getAllergen() { return allergen; }
    public String getSeverity() { return severity; }
    public String getNotes() { return notes; }
}
