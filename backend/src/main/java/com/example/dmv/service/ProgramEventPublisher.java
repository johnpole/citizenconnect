package com.example.dmv.service;

import com.example.dmv.dto.ProgramEvent;
import com.example.dmv.model.Applicant;
import com.example.dmv.model.ProgramApplication;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

@Service
public class ProgramEventPublisher {
    private static final Logger log = LoggerFactory.getLogger(ProgramEventPublisher.class);

    private final KafkaTemplate<String, Object> kafkaTemplate;

    @Value("${app.kafka.topic.program-events:program-events}")
    private String programEventsTopic;

    @Value("${app.kafka.topic.manual-review-events:manual-review-events}")
    private String manualReviewTopic;

    public ProgramEventPublisher(KafkaTemplate<String, Object> kafkaTemplate) {
        this.kafkaTemplate = kafkaTemplate;
    }

    public void publishApplicationSubmitted(ProgramApplication application, String source) {
        ProgramEvent event = buildEvent("APPLICATION_SUBMITTED", application, source);
        publish(programEventsTopic, keyFor(application), event);
    }

    public void publishManualDecision(ProgramApplication application, String decisionType, String source) {
        ProgramEvent event = buildEvent(decisionType, application, source);
        String key = keyFor(application);
        publish(manualReviewTopic, key, event);
        publish(programEventsTopic, key, event);
    }

    private ProgramEvent buildEvent(String eventType, ProgramApplication application, String source) {
        ProgramEvent event = new ProgramEvent();
        event.setEventType(eventType);
        event.setApplicationId(application.getId());
        event.setProgramType(application.getProgramType());
        event.setStatus(application.getStatus() != null ? application.getStatus().name() : "UNKNOWN");
        event.setReason(application.getFlagReason());
        event.setSource(source);
        event.setOccurredAt(LocalDateTime.now());

        Applicant applicant = application.getApplicant();
        if (applicant != null) {
            event.setApplicantId(applicant.getId());
            event.setAccountNumber(applicant.getAccountNumber());
            String firstName = applicant.getFirstName() != null ? applicant.getFirstName() : "";
            String lastName = applicant.getLastName() != null ? applicant.getLastName() : "";
            String fullName = (firstName + " " + lastName).trim();
            event.setApplicantName(fullName.isEmpty() ? null : fullName);
        }

        return event;
    }

    private String keyFor(ProgramApplication application) {
        if (application.getApplicant() != null && application.getApplicant().getAccountNumber() != null) {
            return application.getApplicant().getAccountNumber();
        }
        return application.getProgramType() != null ? application.getProgramType() : "unknown";
    }

    private void publish(String topic, String key, ProgramEvent event) {
        try {
            kafkaTemplate.send(topic, key, event).whenComplete((result, error) -> {
                if (error != null) {
                    log.warn("Kafka publish failed for topic {} and eventType {}: {}", topic, event.getEventType(),
                            error.getMessage());
                }
            });
        } catch (Exception ex) {
            log.warn("Kafka publish threw exception for topic {} and eventType {}: {}", topic, event.getEventType(),
                    ex.getMessage());
        }
    }
}
