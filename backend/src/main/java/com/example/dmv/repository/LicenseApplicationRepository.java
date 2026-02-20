package com.example.dmv.repository;

import com.example.dmv.model.ApplicationStatus;
import com.example.dmv.model.LicenseApplication;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface LicenseApplicationRepository extends JpaRepository<LicenseApplication, Long> {
    List<LicenseApplication> findByStatus(ApplicationStatus status);
}
