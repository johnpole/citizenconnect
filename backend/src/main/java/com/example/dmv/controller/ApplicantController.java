package com.example.dmv.controller;

import com.example.dmv.dto.AuditEvent;
import com.example.dmv.model.Applicant;
import com.example.dmv.repository.ApplicantRepository;
import com.example.dmv.service.AuditEventService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/applicants")
@CrossOrigin(origins = "http://localhost:4200")
@Tag(name = "Applicant Profiles", description = "Endpoints for creating and retrieving applicant profiles")
public class ApplicantController {
    private static final Pattern SSN_PATTERN = Pattern.compile("^\\d{3}-\\d{2}-\\d{4}$");
    private static final Pattern ZIP_PATTERN = Pattern.compile("^\\d{5}(?:-\\d{4})?$");

    private final ApplicantRepository repository;
    private final AuditEventService auditEventService;

    public ApplicantController(ApplicantRepository repository, AuditEventService auditEventService) {
        this.repository = repository;
        this.auditEventService = auditEventService;
    }

    @PostMapping("/register")
    @Operation(summary = "Register a new Applicant Profile")
    public ResponseEntity<Applicant> register(@RequestBody Applicant applicant) {
        try {
            if (!isValidApplicant(applicant)) {
                return ResponseEntity.badRequest().build();
            }

            // Generate Account Number if missing
            if (applicant.getAccountNumber() == null) {
                applicant.setAccountNumber(
                        "ACC-" + java.util.UUID.randomUUID().toString().substring(0, 8).toUpperCase());
            }

            Applicant saved = repository.save(applicant);
            auditEventService.publish(buildAuditEvent(
                    "APPLICANT_PROFILE_CREATED",
                    saved,
                    "Applicant profile created",
                    "APPLICANT_API"));
            return ResponseEntity.ok(saved);
        } catch (Exception e) {
            e.printStackTrace(); // Log to console
            throw new RuntimeException("Registration failed", e);
        }
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get Applicant Profile by ID")
    public ResponseEntity<Applicant> getApplicant(@PathVariable Long id) {
        return ResponseEntity.of(repository.findById(id));
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update Applicant Profile by ID")
    public ResponseEntity<Applicant> updateApplicant(@PathVariable Long id, @RequestBody Applicant payload) {
        if (!isValidApplicant(payload)) {
            return ResponseEntity.badRequest().build();
        }

        Applicant existing = repository.findById(id).orElse(null);
        if (existing == null) {
            return ResponseEntity.notFound().build();
        }

        existing.setFirstName(payload.getFirstName());
        existing.setLastName(payload.getLastName());
        existing.setDob(payload.getDob());
        existing.setAddress(payload.getAddress());
        existing.setState(payload.getState());
        existing.setZipCode(payload.getZipCode());
        existing.setCountry(payload.getCountry());
        existing.setSsn(payload.getSsn());
        existing.setMonthlyIncome(payload.getMonthlyIncome());
        existing.setStudent(payload.isStudent());

        Applicant saved = repository.save(existing);
        auditEventService.publish(buildAuditEvent(
                "APPLICANT_PROFILE_UPDATED",
                saved,
                "Applicant profile updated",
                "APPLICANT_API"));
        return ResponseEntity.ok(saved);
    }

    private boolean isValidApplicant(Applicant applicant) {
        if (applicant == null) {
            return false;
        }

        if (isBlank(applicant.getFirstName()) || isBlank(applicant.getLastName())) {
            return false;
        }

        if (isBlank(applicant.getAddress()) || isBlank(applicant.getState()) || isBlank(applicant.getCountry())) {
            return false;
        }

        if (isBlank(applicant.getSsn()) || !SSN_PATTERN.matcher(applicant.getSsn()).matches()) {
            return false;
        }

        if (isBlank(applicant.getZipCode()) || !ZIP_PATTERN.matcher(applicant.getZipCode()).matches()) {
            return false;
        }

        if (applicant.getDob() == null) {
            return false;
        }

        LocalDate today = LocalDate.now();
        if (applicant.getDob().isAfter(today) || applicant.getDob().isBefore(today.minusYears(120))) {
            return false;
        }

        return applicant.getMonthlyIncome() != null && applicant.getMonthlyIncome() >= 0;
    }

    private boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }

    private AuditEvent buildAuditEvent(String eventType, Applicant applicant, String details, String source) {
        AuditEvent event = new AuditEvent();
        event.setEventType(eventType);
        event.setAccountNumber(applicant.getAccountNumber());
        String fullName = ((applicant.getFirstName() == null ? "" : applicant.getFirstName()) + " "
                + (applicant.getLastName() == null ? "" : applicant.getLastName())).trim();
        event.setApplicantName(fullName);
        event.setActor("Applicant");
        event.setActorRole("CLIENT");
        event.setDetails(details);
        event.setOutcome("SUCCESS");
        event.setSource(source);
        return event;
    }
}
