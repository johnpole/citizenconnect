package com.example.dmv.model;

public enum ApplicationStatus {
    PENDING,
    APPROVED,
    REJECTED, // Legacy compatibility for older rows
    REJECTED_UNDERAGE,
    FLAGGED_FRAUD, // Legacy compatibility for older rows
    PENDING_REVIEW, // Preferred review status
    UNDER_REVIEW,
    ADDITIONAL_INFO_REQUIRED,
    UNKNOWN // Fallback when legacy DB values cannot be mapped exactly
}
