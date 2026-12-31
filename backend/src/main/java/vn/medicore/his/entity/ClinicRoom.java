package vn.medicore.his.entity;

import jakarta.persistence.*;

@Entity
@Table(name = "clinic_rooms")
public class ClinicRoom {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "room_code", nullable = false, unique = true, length = 20)
    private String roomCode;

    @Column(name = "room_name", nullable = false, length = 120)
    private String roomName;

    @Column(name = "department_id", nullable = false)
    private Long departmentId;

    @Column(name = "doctor_id")
    private Long doctorId;

    @Column(nullable = false, length = 20)
    private String status = "ACTIVE";

    @Column(name = "max_capacity_per_shift", nullable = false)
    private int maxCapacityPerShift = 20;

    public Long getId() { return id; }
    public String getRoomCode() { return roomCode; }
    public String getRoomName() { return roomName; }
    public Long getDepartmentId() { return departmentId; }
    public Long getDoctorId() { return doctorId; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public int getMaxCapacityPerShift() { return maxCapacityPerShift; }
}
