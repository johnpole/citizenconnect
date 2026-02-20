package com.example.dmv.repository;

import com.example.dmv.model.AuditLogEntry;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;

public interface AuditLogRepository extends MongoRepository<AuditLogEntry, String> {
    List<AuditLogEntry> findByAccountNumberContainingIgnoreCaseOrderByOccurredAtDesc(String accountNumber,
            Pageable pageable);

    List<AuditLogEntry> findAllByOrderByOccurredAtDesc(Pageable pageable);
}

