package com.example.dmv.controller;

import com.example.dmv.model.LicenseApplication;
import com.example.dmv.service.LicenseService;
import com.example.dmv.service.PdfService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/license")
@CrossOrigin(origins = "http://localhost:4200")
@Tag(name = "DMV License Portal", description = "Endpoints for applicant submission and worker review")
public class LicenseController {

    private final LicenseService licenseService;
    private final PdfService pdfService;

    public LicenseController(LicenseService licenseService, PdfService pdfService) {
        this.licenseService = licenseService;
        this.pdfService = pdfService;
    }

    @PostMapping("/apply")
    @Operation(summary = "Submit a new license application (Applicant Portal)")
    public ResponseEntity<LicenseApplication> submitApplication(
            @RequestBody com.example.dmv.dto.LegacyLicenseRequest request) {
        com.example.dmv.model.Applicant applicant = new com.example.dmv.model.Applicant();
        applicant.setSsn(request.getSsn());

        String[] parts = request.getApplicantName() != null ? request.getApplicantName().split(" ", 2)
                : new String[] { "Unknown", "" };
        applicant.setFirstName(parts[0]);
        applicant.setLastName(parts.length > 1 ? parts[1] : "");

        // Approx DOB
        applicant.setDob(java.time.LocalDate.now().minusYears(request.getClaimedAge()));

        LicenseApplication application = new LicenseApplication();
        application.setApplicant(applicant);
        application.setQuizScore(request.getQuizScore());
        application.setQuizTotal(request.getQuizTotal());
        application.setGameScore(request.getGameScore());
        application.setGameDurationSeconds(request.getGameDurationSeconds());
        application.setGamePassed(request.isGamePassed());

        return ResponseEntity.ok(licenseService.processApplication(application));
    }

    @GetMapping("/flagged")
    @Operation(summary = "Get all applications flagged for fraud (Worker Portal)")
    public ResponseEntity<List<LicenseApplication>> getFlagged() {
        return ResponseEntity.ok(licenseService.getAllFlagged());
    }

    @GetMapping("/all")
    @Operation(summary = "Get all applications")
    public ResponseEntity<List<LicenseApplication>> getAll() {
        return ResponseEntity.ok(licenseService.getAllApplications());
    }

    @GetMapping("/{id}/notice")
    @Operation(summary = "Download official Notice of Decision PDF")
    public ResponseEntity<byte[]> getNotice(@PathVariable Long id) {
        LicenseApplication application = licenseService.getById(id);
        byte[] pdf = pdfService.generateDecisionNotice(application);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=notice_" + id + ".pdf")
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }
}
