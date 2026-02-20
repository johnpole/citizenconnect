package com.example.dmv.repository;

import com.example.dmv.model.Applicant;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ApplicantRepository extends JpaRepository<Applicant, Long> {
    Applicant findBySsn(String ssn);

    Applicant findByAccountNumber(String accountNumber);
}
