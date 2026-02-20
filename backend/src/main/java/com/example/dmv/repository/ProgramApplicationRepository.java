package com.example.dmv.repository;

import com.example.dmv.model.ProgramApplication;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ProgramApplicationRepository extends JpaRepository<ProgramApplication, Long> {
    List<ProgramApplication> findByApplicantId(Long applicantId);

    List<ProgramApplication> findByStatus(String status);
}
