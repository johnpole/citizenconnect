package com.example.dmv.controller;

import com.example.dmv.model.AuditLogEntry;
import com.example.dmv.service.AuditEventService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/audit")
@CrossOrigin(origins = "http://localhost:4200")
@Tag(name = "Audit Logs", description = "Worker audit search and activity tracking")
public class AuditController {

    private final AuditEventService auditEventService;

    public AuditController(AuditEventService auditEventService) {
        this.auditEventService = auditEventService;
    }

    @GetMapping("/logs")
    @Operation(summary = "Search audit logs by account number")
    public ResponseEntity<List<AuditLogEntry>> getAuditLogs(
            @RequestParam(required = false) String accountNumber,
            @RequestParam(defaultValue = "100") int limit) {
        return ResponseEntity.ok(auditEventService.searchLogs(accountNumber, limit));
    }
}

