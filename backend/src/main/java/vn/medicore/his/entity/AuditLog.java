package vn.medicore.his.entity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "audit_logs")
public class AuditLog {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "actor_id")
    private Long actorId;

    @Column(name = "actor_name", nullable = false, length = 120)
    private String actorName;

    @Column(name = "role_code", nullable = false, length = 32)
    private String roleCode;

    @Column(name = "action_type", nullable = false, length = 32)
    private String actionType;

    @Column(name = "entity_name", nullable = false, length = 64)
    private String entityName;

    @Column(name = "entity_id", nullable = false, length = 64)
    private String entityId;

    @Column(name = "summary", nullable = false, length = 500)
    private String summary;

    @Column(name = "ip_address", length = 45)
    private String ipAddress;

    @Column(name = "result", nullable = false, length = 16)
    private String result = "SUCCESS";

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    public AuditLog() {}

    public AuditLog(Long actorId, String actorName, String roleCode, String actionType,
                    String entityName, String entityId, String summary, String ipAddress, String result) {
        this.actorId = actorId;
        this.actorName = actorName;
        this.roleCode = roleCode;
        this.actionType = actionType;
        this.entityName = entityName;
        this.entityId = entityId;
        this.summary = summary;
        this.ipAddress = ipAddress;
        this.result = result;
    }

    public Long getId() { return id; }
    public Long getActorId() { return actorId; }
    public String getActorName() { return actorName; }
    public String getRoleCode() { return roleCode; }
    public String getActionType() { return actionType; }
    public String getEntityName() { return entityName; }
    public String getEntityId() { return entityId; }
    public String getSummary() { return summary; }
    public String getIpAddress() { return ipAddress; }
    public String getResult() { return result; }
    public Instant getCreatedAt() { return createdAt; }
}
