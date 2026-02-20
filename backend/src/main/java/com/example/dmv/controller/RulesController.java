package com.example.dmv.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

@RestController
@RequestMapping("/api/rules")
@CrossOrigin(origins = "http://localhost:4200")
@Tag(name = "Rules", description = "Rule flow and DRL source metadata for back office explainability")
public class RulesController {

    private final PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();

    @GetMapping("/flow")
    @Operation(summary = "Get pictorial flow metadata for each program rule set")
    public RulesFlowResponse getRulesFlow() {
        EngineHook hook = new EngineHook(
                "ProgramController.processApplication() and LicenseService.processApplication()",
                "KieSession session = kieContainer.newKieSession(); session.insert(application); session.fireAllRules();",
                "Rules execute after request validation and applicant linking, before saving to DB.");

        return new RulesFlowResponse(hook, List.of(
                new ProgramFlow(
                        "LICENSE",
                        "license-rules.drl",
                        List.of(
                                new RuleStep("License - Flag identity mismatch",
                                        "submitted age != official age",
                                        "PENDING_REVIEW",
                                        "Worker must review identity mismatch."),
                                new RuleStep("License - Knowledge test below threshold",
                                        "quiz score < 67%",
                                        "PENDING_REVIEW",
                                        "Worker review required for low knowledge score."),
                                new RuleStep("License - Driving mini test failed",
                                        "mini game failed",
                                        "ADDITIONAL_INFO_REQUIRED",
                                        "Retest required before approval."),
                                new RuleStep("License - Underage",
                                        "official age < 18",
                                        "REJECTED_UNDERAGE",
                                        "Application rejected by age rule."),
                                new RuleStep("License - Approve",
                                        "all requirements pass",
                                        "APPROVED",
                                        "License application approved."))),
                new ProgramFlow(
                        "FOODASSISTANCE",
                        "food-rules.drl",
                        List.of(
                                new RuleStep("Food - Missing required data",
                                        "household size missing/invalid OR income missing",
                                        "ADDITIONAL_INFO_REQUIRED",
                                        "Ask for missing household or income details."),
                                new RuleStep("Food - Added by Antigravity - Prior denial plus other aid",
                                        "prior denial + other aid + income >= 3000",
                                        "PENDING_REVIEW",
                                        "[Added by Antigravity demo rule] Queue for manual worker review."),
                                new RuleStep("Food - Suspicious profile",
                                        "prior denial + high income >= 4500",
                                        "PENDING_REVIEW",
                                        "Worker review required."),
                                new RuleStep("Food - Eligible",
                                        "income within household threshold",
                                        "APPROVED",
                                        "Food assistance approved."),
                                new RuleStep("Food - Income too high",
                                        "income exceeds household threshold",
                                        "REJECTED_UNDERAGE",
                                        "Food assistance rejected."))),
                new ProgramFlow(
                        "HEALTHCARE",
                        "health-rules.drl",
                        List.of(
                                new RuleStep("Health - Conflicting pregnancy data",
                                        "pregnant selected + gender male",
                                        "PENDING_REVIEW",
                                        "Worker verification required."),
                                new RuleStep("Health - Eligible by priority condition",
                                        "meets priority criteria (income/risk/age/disability/veteran/minor)",
                                        "APPROVED",
                                        "Health care approved."),
                                new RuleStep("Health - Additional income verification",
                                        "income high + pre-existing conditions",
                                        "PENDING_REVIEW",
                                        "Manual review required."),
                                new RuleStep("Health - Ineligible fallback",
                                        "no other health rule matched",
                                        "REJECTED_UNDERAGE",
                                        "Health care rejected."))),
                new ProgramFlow(
                        "TRAVELSUPPORT",
                        "travel-rules.drl",
                        List.of(
                                new RuleStep("Travel - Missing enrollment evidence",
                                        "missing school/student id/enrollment date",
                                        "ADDITIONAL_INFO_REQUIRED",
                                        "Request enrollment proof."),
                                new RuleStep("Travel - Enrollment date out of range",
                                        "future date or older than 6 years",
                                        "PENDING_REVIEW",
                                        "Manual date review required."),
                                new RuleStep("Travel - Eligible",
                                        "student + full-time + age <= 30 + complete data",
                                        "APPROVED",
                                        "Student travel approved."),
                                new RuleStep("Travel - Ineligible fallback",
                                        "no other travel rule matched",
                                        "REJECTED_UNDERAGE",
                                        "Student travel rejected.")))));
    }

    @GetMapping("/files")
    @Operation(summary = "Get DRL file names and source content for demo and explainability")
    public List<RuleFileResponse> getRuleFiles() {
        try {
            Resource[] resources = resolver.getResources("classpath:rules/*.drl");
            Arrays.sort(resources, Comparator.comparing(resource -> {
                String fileName = resource.getFilename();
                return fileName == null ? "" : fileName;
            }));

            List<RuleFileResponse> files = new ArrayList<>();
            for (Resource resource : resources) {
                String fileName = resource.getFilename();
                if (fileName == null || !resource.exists()) {
                    continue;
                }

                String content = new String(resource.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
                files.add(new RuleFileResponse(fileName, content));
            }

            return files;
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to read DRL files from classpath", ex);
        }
    }

    public record RulesFlowResponse(EngineHook engineHook, List<ProgramFlow> flows) {
    }

    public record EngineHook(String entryPoint, String executionSnippet, String timing) {
    }

    public record ProgramFlow(String programType, String fileName, List<RuleStep> steps) {
    }

    public record RuleStep(String ruleName, String conditionSummary, String outcomeStatus, String outcomeSummary) {
    }

    public record RuleFileResponse(String fileName, String content) {
    }
}
