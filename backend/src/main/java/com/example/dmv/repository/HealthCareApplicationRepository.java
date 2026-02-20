package com.example.dmv.repository;

import com.example.dmv.model.HealthCareApplication;
import org.springframework.data.jpa.repository.JpaRepository;

public interface HealthCareApplicationRepository extends JpaRepository<HealthCareApplication, Long> {
}
