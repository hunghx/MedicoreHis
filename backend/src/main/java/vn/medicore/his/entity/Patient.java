package vn.medicore.his.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "patients")
public class Patient {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "patient_code", nullable = false, unique = true, length = 32)
    private String patientCode;

    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Column(nullable = false)
    private LocalDate dob;

    @Column(nullable = false, length = 10)
    private String gender;

    @Column(nullable = false, unique = true, length = 20)
    private String cccd;

    @Column(nullable = false, length = 20)
    private String phone;

    @Column(length = 255)
    private String address;

    @Column(name = "emergency_contact", length = 160)
    private String emergencyContact;

    @Column(name = "bhyt_number", unique = true, length = 32)
    private String bhytNumber;

    @Column(name = "bhyt_valid_to")
    private LocalDate bhytValidTo;

    @Column(name = "bhyt_status", nullable = false, length = 16)
    private String bhytStatus = "SELF_PAY";

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public String getPatientCode() { return patientCode; }
    public void setPatientCode(String patientCode) { this.patientCode = patientCode; }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }
    public LocalDate getDob() { return dob; }
    public void setDob(LocalDate dob) { this.dob = dob; }
    public String getGender() { return gender; }
    public void setGender(String gender) { this.gender = gender; }
    public String getCccd() { return cccd; }
    public void setCccd(String cccd) { this.cccd = cccd; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getEmergencyContact() { return emergencyContact; }
    public void setEmergencyContact(String emergencyContact) { this.emergencyContact = emergencyContact; }
    public String getBhytNumber() { return bhytNumber; }
    public void setBhytNumber(String bhytNumber) { this.bhytNumber = bhytNumber; }
    public LocalDate getBhytValidTo() { return bhytValidTo; }
    public void setBhytValidTo(LocalDate bhytValidTo) { this.bhytValidTo = bhytValidTo; }
    public String getBhytStatus() { return bhytStatus; }
    public void setBhytStatus(String bhytStatus) { this.bhytStatus = bhytStatus; }
    public Instant getCreatedAt() { return createdAt; }
}
