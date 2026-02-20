package com.example.dmv.service;

import com.example.dmv.model.Applicant;
import com.example.dmv.model.ApplicationStatus;
import com.example.dmv.model.LicenseApplication;
import com.example.dmv.repository.ApplicantRepository;
import com.example.dmv.repository.LicenseApplicationRepository;
import org.kie.api.runtime.KieContainer;
import org.kie.api.runtime.KieSession;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class LicenseService {

    private final LicenseApplicationRepository repository;
    private final ApplicantRepository applicantRepository;
    private final GovDataService govDataService;
    private final KieContainer kieContainer;
    private final ProgramEventPublisher programEventPublisher;

    public LicenseService(LicenseApplicationRepository repository, ApplicantRepository applicantRepository,
            GovDataService govDataService,
            KieContainer kieContainer,
            ProgramEventPublisher programEventPublisher) {
        this.repository = repository;
        this.applicantRepository = applicantRepository;
        this.govDataService = govDataService;
        this.kieContainer = kieContainer;
        this.programEventPublisher = programEventPublisher;
    }

    public LicenseApplication processApplication(LicenseApplication application) {
        // Ensure applicant is saved if new (or rely on Cascade)
        Applicant inputApplicant = application.getApplicant();
        if (inputApplicant != null && inputApplicant.getId() == null) {
            Applicant existing = applicantRepository.findBySsn(inputApplicant.getSsn());
            if (existing != null) {
                application.setApplicant(existing);
            } else {
                applicantRepository.save(inputApplicant);
            }
        }

        // 1. Fetch official records from "Mainframe" using Applicant SSN
        String ssn = application.getApplicant().getSsn();
        GovDataService.OfficialRecord record = govDataService.getRecordBySSN(ssn);

        application.setOfficialAge(record.getAge());
        application.setVisionScore(record.getVisionStatus());
        application.setStatus(ApplicationStatus.PENDING);
        application.setSubmissionDate(java.time.LocalDateTime.now());
        application.setProgramType("LICENSE");

        // 2. Execute Rules Engine (Drools)
        KieSession kieSession = kieContainer.newKieSession();
        kieSession.insert(application);
        // We might need to insert Applicant too if rules depend on it directly
        // But LicenseApplication has helper methods now.
        kieSession.fireAllRules();
        kieSession.dispose();

        // 3. Persist to H2
        LicenseApplication saved = repository.save(application);
        programEventPublisher.publishApplicationSubmitted(saved, "LICENSE_API");
        return saved;
    }

    public List<LicenseApplication> getAllFlagged() {
        return repository.findByStatus(ApplicationStatus.PENDING_REVIEW);
    }

    public LicenseApplication getById(Long id) {
        return repository.findById(id).orElseThrow(() -> new RuntimeException("Application not found"));
    }

    public List<LicenseApplication> getAllApplications() {
        return repository.findAll();
    }
}
