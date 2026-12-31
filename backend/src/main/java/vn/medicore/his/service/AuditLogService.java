package vn.medicore.his.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import vn.medicore.his.entity.AuditLog;
import vn.medicore.his.repository.AuditLogRepository;

@Service
public class AuditLogService {
    private final AuditLogRepository auditLogRepository;

    public AuditLogService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(Long actorId, String actorName, String roleCode, String actionType,
                       String entityName, String entityId, String summary, String ip, String result) {
        auditLogRepository.save(new AuditLog(
            actorId, actorName, roleCode, actionType, entityName, entityId, summary, ip, result
        ));
    }
}
