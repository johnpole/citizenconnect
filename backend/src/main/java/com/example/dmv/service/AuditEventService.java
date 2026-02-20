package com.example.dmv.service;

import com.example.dmv.dto.AuditEvent;
import com.example.dmv.model.AuditLogEntry;
import com.example.dmv.repository.AuditLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class AuditEventService {
    private static final Logger log = LoggerFactory.getLogger(AuditEventService.class);
    private static final int MAX_LIMIT = 300;

    private final KafkaTemplate<String, Object> kafkaTemplate;
    private final AuditLogRepository auditLogRepository;

    @Value("${app.kafka.topic.audit-events:audit-events}")
    private String auditEventsTopic;

    public AuditEventService(KafkaTemplate<String, Object> kafkaTemplate, AuditLogRepository auditLogRepository) {
        this.kafkaTemplate = kafkaTemplate;
        this.auditLogRepository = auditLogRepository;
    }

    public void publish(AuditEvent payload) {
        AuditEvent event = normalize(payload);
        String key = safeTrim(event.getAccountNumber());
        if (key.isEmpty()) {
            key = safeTrim(event.getEventType());
        }
        if (key.isEmpty()) {
            key = "audit";
        }

        try {
            kafkaTemplate.send(auditEventsTopic, key, event).whenComplete((result, error) -> {
                if (error != null) {
                    log.warn("Audit Kafka publish failed for eventType {}: {}", event.getEventType(),
                            error.getMessage());
                    persistSafely(event);
                }
            });
        } catch (Exception ex) {
            log.warn("Audit Kafka publish threw exception for eventType {}: {}", event.getEventType(),
                    ex.getMessage());
            persistSafely(event);
        }
    }

    @KafkaListener(topics = "${app.kafka.topic.audit-events:audit-events}", groupId = "${spring.kafka.consumer.group-id}")
    public void consume(AuditEvent event) {
        if (event == null) {
            return;
        }
        persistSafely(normalize(event));
    }

    public List<AuditLogEntry> searchLogs(String accountNumber, int limit) {
        int safeLimit = Math.min(Math.max(limit, 1), MAX_LIMIT);
        String normalizedAccount = safeTrim(accountNumber);
        if (normalizedAccount.isEmpty()) {
            return auditLogRepository.findAllByOrderByOccurredAtDesc(PageRequest.of(0, safeLimit));
        }
        return auditLogRepository.findByAccountNumberContainingIgnoreCaseOrderByOccurredAtDesc(
                normalizedAccount,
                PageRequest.of(0, safeLimit));
    }

    private AuditEvent normalize(AuditEvent source) {
        AuditEvent event = new AuditEvent();
        event.setEventType(defaultValue(source.getEventType(), "UNKNOWN_EVENT"));
        event.setAccountNumber(safeTrim(source.getAccountNumber()));
        event.setApplicantName(safeTrim(source.getApplicantName()));
        event.setActor(defaultValue(source.getActor(), "System"));
        event.setActorRole(defaultValue(source.getActorRole(), "SYSTEM"));
        event.setProgramType(safeTrim(source.getProgramType()));
        event.setApplicationId(source.getApplicationId());
        event.setRoomId(safeTrim(source.getRoomId()));
        event.setStatus(safeTrim(source.getStatus()));
        event.setOutcome(safeTrim(source.getOutcome()));
        event.setDetails(safeTrim(source.getDetails()));
        event.setSource(defaultValue(source.getSource(), "UNKNOWN_SOURCE"));
        event.setOccurredAt(source.getOccurredAt() != null ? source.getOccurredAt() : LocalDateTime.now());
        return event;
    }

    private void persistSafely(AuditEvent event) {
        try {
            AuditLogEntry entry = new AuditLogEntry();
            entry.setEventType(event.getEventType());
            entry.setAccountNumber(event.getAccountNumber());
            entry.setApplicantName(event.getApplicantName());
            entry.setActor(event.getActor());
            entry.setActorRole(event.getActorRole());
            entry.setProgramType(event.getProgramType());
            entry.setApplicationId(event.getApplicationId());
            entry.setRoomId(event.getRoomId());
            entry.setStatus(event.getStatus());
            entry.setOutcome(event.getOutcome());
            entry.setDetails(event.getDetails());
            entry.setSource(event.getSource());
            entry.setOccurredAt(event.getOccurredAt());
            entry.setStoredAt(LocalDateTime.now());
            auditLogRepository.save(entry);
        } catch (Exception ex) {
            log.warn("Audit log persistence failed for eventType {}: {}", event.getEventType(), ex.getMessage());
        }
    }

    private String safeTrim(String value) {
        return value == null ? "" : value.trim();
    }

    private String defaultValue(String value, String fallback) {
        String trimmed = safeTrim(value);
        return trimmed.isEmpty() ? fallback : trimmed;
    }
}

