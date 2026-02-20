package com.example.dmv.model;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.util.Locale;

@Converter
public class ApplicationStatusConverter implements AttributeConverter<ApplicationStatus, String> {

    @Override
    public String convertToDatabaseColumn(ApplicationStatus attribute) {
        return attribute == null ? null : attribute.name();
    }

    @Override
    public ApplicationStatus convertToEntityAttribute(String dbData) {
        if (dbData == null || dbData.trim().isEmpty()) {
            return ApplicationStatus.PENDING;
        }

        String normalized = dbData.trim().toUpperCase(Locale.ROOT).replace(' ', '_');

        // Map legacy/free-form statuses into supported values.
        if ("FLAGGED".equals(normalized) || "FRAUD".equals(normalized)) {
            return ApplicationStatus.PENDING_REVIEW;
        }
        if ("DENIED".equals(normalized)) {
            return ApplicationStatus.REJECTED;
        }

        try {
            return ApplicationStatus.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            return ApplicationStatus.UNKNOWN;
        }
    }
}
