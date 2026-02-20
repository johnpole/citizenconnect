package com.example.dmv.service;

import com.example.dmv.model.ApplicationStatus;
import com.example.dmv.model.LicenseApplication;
import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.pdf.PdfWriter;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;

@Service
public class PdfService {

    public byte[] generateDecisionNotice(com.example.dmv.model.ProgramApplication application) {
        if (application instanceof LicenseApplication) {
            return generateLicenseNotice((LicenseApplication) application);
        }
        return generateGenericNotice(application);
    }

    private byte[] generateLicenseNotice(LicenseApplication application) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document document = new Document(PageSize.A4);

        try {
            PdfWriter.getInstance(document, out);
            document.open();

            Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 24);
            Paragraph title = new Paragraph("Notice of Decision - Driver's License", titleFont);
            title.setAlignment(Element.ALIGN_CENTER);
            title.setSpacingAfter(20);
            document.add(title);

            addCommondetails(document, application);

            Font contentFont = FontFactory.getFont(FontFactory.HELVETICA, 12);
            document.add(new Paragraph("\nSummary of records:", contentFont));
            document.add(new Paragraph("- Claimed Age: " + application.getAge(), contentFont));
            document.add(new Paragraph("- Official Age (Mainframe): " + application.getOfficialAge(), contentFont));
            document.add(new Paragraph("- Vision Result: " + application.getVisionScore(), contentFont));

            addDecision(document, application);

            document.close();
        } catch (Exception e) {
            e.printStackTrace();
        }
        return out.toByteArray();
    }

    private byte[] generateGenericNotice(com.example.dmv.model.ProgramApplication application) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document document = new Document(PageSize.A4);

        try {
            PdfWriter.getInstance(document, out);
            document.open();

            Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 24);
            String progName = application.getClass().getSimpleName().replace("Application", "");
            Paragraph title = new Paragraph("Notice of Decision - " + progName, titleFont);
            title.setAlignment(Element.ALIGN_CENTER);
            title.setSpacingAfter(20);
            document.add(title);

            addCommondetails(document, application);
            addDecision(document, application);

            document.close();
        } catch (Exception e) {
            e.printStackTrace();
        }
        return out.toByteArray();
    }

    private void addCommondetails(Document document, com.example.dmv.model.ProgramApplication application)
            throws DocumentException {
        Font contentFont = FontFactory.getFont(FontFactory.HELVETICA, 12);
        String name = application.getApplicant() != null
                ? application.getApplicant().getFirstName() + " " + application.getApplicant().getLastName()
                : "Unknown";
        String ssn = application.getApplicant() != null ? application.getApplicant().getSsn() : "Unknown";

        document.add(new Paragraph("Applicant Name: " + name, contentFont));
        document.add(new Paragraph("SSN (Last 4): ***-**-" + (ssn.length() > 4 ? ssn.substring(ssn.length() - 4) : ssn),
                contentFont));
        document.add(new Paragraph("Status: " + application.getStatus(), contentFont));
        document.add(new Paragraph("Submission Date: " + application.getSubmissionDate(), contentFont));
    }

    private void addDecision(Document document, com.example.dmv.model.ProgramApplication application)
            throws DocumentException {
        Font contentFont = FontFactory.getFont(FontFactory.HELVETICA, 12);
        Font subHeadingFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 12);
        Font footerFont = FontFactory.getFont(FontFactory.HELVETICA_OBLIQUE, 10, new Color(71, 85, 105));
        ApplicationStatus status = application.getStatus();
        String statusText = status != null ? status.name() : "UNKNOWN";
        String ruleReason = normalizeRuleReason(application.getFlagReason(), status);

        document.add(new Paragraph("\nDecision Logic Result: " + statusText, contentFont));
        document.add(new Paragraph("Rule Outcome Summary:", subHeadingFont));
        document.add(new Paragraph("- Triggered Outcome: " + statusText, contentFont));
        document.add(new Paragraph("- Rule Reason: " + ruleReason, contentFont));

        if (status == ApplicationStatus.APPROVED) {
            document.add(new Paragraph("\nCongratulations! Your application has been approved.", contentFont));
        } else if (status == ApplicationStatus.PENDING
                || status == ApplicationStatus.PENDING_REVIEW
                || status == ApplicationStatus.UNDER_REVIEW
                || status == ApplicationStatus.ADDITIONAL_INFO_REQUIRED
                || status == ApplicationStatus.UNKNOWN) {
            document.add(new Paragraph(
                    "\nYour application is currently under review. A worker may contact you for additional information.",
                    contentFont));
        } else {
            document.add(new Paragraph(
                    "\nYour application is not approved at this time based on program rules. Please review the reason above and reapply if eligible.",
                    contentFont));
        }

        document.add(new Paragraph("\nMade with love for CitizenConnect", footerFont));
    }

    private String normalizeRuleReason(String flagReason, ApplicationStatus status) {
        String normalizedFlagReason = flagReason == null ? "" : flagReason.trim();
        if (!normalizedFlagReason.isEmpty()) {
            return normalizedFlagReason;
        }

        if (status == null) {
            return "No explicit rule reason was recorded.";
        }

        if (status == ApplicationStatus.APPROVED) {
            return "Eligibility rules matched the approval criteria.";
        }

        if (status == ApplicationStatus.PENDING
                || status == ApplicationStatus.PENDING_REVIEW
                || status == ApplicationStatus.UNDER_REVIEW
                || status == ApplicationStatus.ADDITIONAL_INFO_REQUIRED
                || status == ApplicationStatus.UNKNOWN) {
            return "A manual review rule was triggered for worker verification.";
        }

        return "Eligibility rule criteria were not met for approval.";
    }
}
