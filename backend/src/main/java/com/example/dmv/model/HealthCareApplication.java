package com.example.dmv.model;

import jakarta.persistence.Entity;

@Entity
public class HealthCareApplication extends ProgramApplication {
    private Boolean hasPreExistingConditions;
    private String employmentStatus; // EMPLOYED, UNEMPLOYED, RETIRED
    private String gender;
    private Boolean pregnant;
    private Boolean minorInHousehold;
    private Boolean hasDisability;
    private Boolean veteran;

    public boolean isHasPreExistingConditions() {
        return Boolean.TRUE.equals(hasPreExistingConditions);
    }

    public void setHasPreExistingConditions(Boolean hasPreExistingConditions) {
        this.hasPreExistingConditions = hasPreExistingConditions;
    }

    public String getEmploymentStatus() {
        return employmentStatus;
    }

    public void setEmploymentStatus(String employmentStatus) {
        this.employmentStatus = employmentStatus;
    }

    public String getGender() {
        return gender;
    }

    public void setGender(String gender) {
        this.gender = gender;
    }

    public boolean isPregnant() {
        return Boolean.TRUE.equals(pregnant);
    }

    public void setPregnant(Boolean pregnant) {
        this.pregnant = pregnant;
    }

    public boolean isMinorInHousehold() {
        return Boolean.TRUE.equals(minorInHousehold);
    }

    public void setMinorInHousehold(Boolean minorInHousehold) {
        this.minorInHousehold = minorInHousehold;
    }

    public boolean isHasDisability() {
        return Boolean.TRUE.equals(hasDisability);
    }

    public void setHasDisability(Boolean hasDisability) {
        this.hasDisability = hasDisability;
    }

    public boolean isVeteran() {
        return Boolean.TRUE.equals(veteran);
    }

    public void setVeteran(Boolean veteran) {
        this.veteran = veteran;
    }
}
