package com.example.dmv.controller;

import com.example.dmv.dto.AuditEvent;
import com.example.dmv.model.*;
import com.example.dmv.repository.ApplicantRepository;
import com.example.dmv.repository.ProgramApplicationRepository;
import com.example.dmv.service.AuditEventService;
import com.example.dmv.service.ProgramEventPublisher;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.kie.api.runtime.KieContainer;
import org.kie.api.runtime.KieSession;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/programs")
@CrossOrigin(origins = "http://localhost:4200")
@Tag(name = "Benefit Programs", description = "Endpoints for Food, Health, and Travel support")
public class ProgramController {

    private final ProgramApplicationRepository repository;
    private final ApplicantRepository applicantRepository;
    private final KieContainer kieContainer;
    private final com.example.dmv.service.PdfService pdfService;
    private final ProgramEventPublisher programEventPublisher;
    private final AuditEventService auditEventService;

    public ProgramController(ProgramApplicationRepository repository, ApplicantRepository applicantRepository,
            KieContainer kieContainer, com.example.dmv.service.PdfService pdfService,
            ProgramEventPublisher programEventPublisher, AuditEventService auditEventService) {
        this.repository = repository;
        this.applicantRepository = applicantRepository;
        this.kieContainer = kieContainer;
        this.pdfService = pdfService;
        this.programEventPublisher = programEventPublisher;
        this.auditEventService = auditEventService;
    }

    @PostMapping("/food/apply")
    @Operation(summary = "Apply for Food Assistance")
    public ResponseEntity<FoodAssistanceApplication> applyFood(@RequestBody FoodAssistanceApplication app) {
        return ResponseEntity.ok((FoodAssistanceApplication) processApplication(app));
    }

    @PostMapping("/health/apply")
    @Operation(summary = "Apply for Health Care")
    public ResponseEntity<HealthCareApplication> applyHealth(@RequestBody HealthCareApplication app) {
        return ResponseEntity.ok((HealthCareApplication) processApplication(app));
    }

    @PostMapping("/travel/apply")
    @Operation(summary = "Apply for Travel Support")
    public ResponseEntity<TravelSupportApplication> applyTravel(@RequestBody TravelSupportApplication app) {
        return ResponseEntity.ok((TravelSupportApplication) processApplication(app));
    }

    @PostMapping("/tech-subsidy/apply")
    @Operation(summary = "Apply for Empire State Tech Subsidy")
    public ResponseEntity<TechSubsidyApplication> applyTechSubsidy(@RequestBody TechSubsidyApplication app) {
        return ResponseEntity.ok((TechSubsidyApplication) processApplication(app));
    }

    @GetMapping("/applicant/{applicantId}")
    @Operation(summary = "Get all applications for an applicant")
    public ResponseEntity<List<ProgramApplication>> getApplications(@PathVariable Long applicantId) {
        return ResponseEntity.ok(repository.findByApplicantId(applicantId));
    }

    @GetMapping("/all")
    @Operation(summary = "Get all program applications for workers")
    public ResponseEntity<List<ProgramApplication>> getAllApplications() {
        return ResponseEntity.ok(repository.findAll());
    }

    @PostMapping("/{id}/approve")
    @Operation(summary = "Worker manual approval")
    public ResponseEntity<ProgramApplication> approveApplication(@PathVariable Long id) {
        ProgramApplication app = repository.findById(id)
                .orElseThrow(() -> new RuntimeException("Application not found"));
        app.setStatus(ApplicationStatus.APPROVED);
        app.setFlagReason("Manually approved by Worker");
        ProgramApplication saved = repository.save(app);
        programEventPublisher.publishManualDecision(saved, "APPLICATION_APPROVED_MANUAL", "WORKER_PORTAL");
        auditEventService.publish(buildAuditEvent(saved, "APPLICATION_APPROVED_MANUAL", "Supervisor Worker", "WORKER",
                saved.getFlagReason(), "WORKER_PORTAL"));
        return ResponseEntity.ok(saved);
    }

    @PostMapping("/{id}/reject")
    @Operation(summary = "Worker manual rejection")
    public ResponseEntity<ProgramApplication> rejectApplication(@PathVariable Long id, @RequestParam String reason) {
        ProgramApplication app = repository.findById(id)
                .orElseThrow(() -> new RuntimeException("Application not found"));
        app.setStatus(ApplicationStatus.REJECTED_UNDERAGE); // Repurposing or adding REJECTED
        app.setFlagReason("Manually rejected: " + reason);
        ProgramApplication saved = repository.save(app);
        programEventPublisher.publishManualDecision(saved, "APPLICATION_REJECTED_MANUAL", "WORKER_PORTAL");
        auditEventService.publish(buildAuditEvent(saved, "APPLICATION_REJECTED_MANUAL", "Supervisor Worker", "WORKER",
                saved.getFlagReason(), "WORKER_PORTAL"));
        return ResponseEntity.ok(saved);
    }

    @GetMapping("/{id}/notice")
    @Operation(summary = "Download Program Notice PDF")
    public ResponseEntity<byte[]> getNotice(@PathVariable Long id) {
        ProgramApplication app = repository.findById(id)
                .orElseThrow(() -> new RuntimeException("Application not found"));

        byte[] pdf = pdfService.generateDecisionNotice(app);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=notice_" + id + ".pdf")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }

    private ProgramApplication processApplication(ProgramApplication app) {
        // Link applicant (frontend should send applicant object with ID)
        if (app.getApplicant() != null && app.getApplicant().getId() != null) {
            Applicant existing = applicantRepository.findById(app.getApplicant().getId()).orElse(null);
            if (existing != null) {
                app.setApplicant(existing);
            }
        }

        app.setSubmissionDate(LocalDateTime.now());
        app.setStatus(ApplicationStatus.PENDING); // Drools will update this
        app.setProgramType(app.getClass().getSimpleName().replace("Application", "").toUpperCase());

        // Run Rules
        KieSession kieSession = kieContainer.newKieSession();
        kieSession.insert(app);
        kieSession.fireAllRules();
        kieSession.dispose();

        ProgramApplication saved = repository.save(app);
        programEventPublisher.publishApplicationSubmitted(saved, "PROGRAM_API");
        auditEventService.publish(buildAuditEvent(saved, "APPLICATION_SUBMITTED", "Applicant", "CLIENT",
                saved.getFlagReason(), "PROGRAM_API"));
        return saved;
    }

    private AuditEvent buildAuditEvent(ProgramApplication app,
            String eventType,
            String actor,
            String actorRole,
            String details,
            String source) {
        AuditEvent event = new AuditEvent();
        event.setEventType(eventType);
        event.setActor(actor);
        event.setActorRole(actorRole);
        event.setSource(source);
        event.setDetails(details);
        event.setOccurredAt(LocalDateTime.now());
        event.setApplicationId(app.getId());
        event.setProgramType(app.getProgramType());
        event.setStatus(app.getStatus() != null ? app.getStatus().name() : "UNKNOWN");
        event.setOutcome(app.getStatus() != null ? app.getStatus().name() : "UNKNOWN");

        Applicant applicant = app.getApplicant();
        if (applicant != null) {
            event.setAccountNumber(applicant.getAccountNumber());
            String fullName = ((applicant.getFirstName() == null ? "" : applicant.getFirstName()) + " "
                    + (applicant.getLastName() == null ? "" : applicant.getLastName())).trim();
            event.setApplicantName(fullName);
        }
        return event;
    }
}
