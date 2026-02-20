package com.example.dmv.model;

import jakarta.persistence.Entity;

@Entity
public class TechSubsidyApplication extends ProgramApplication {

    private String githubUrl;
    private String techOccupation;

    public String getGithubUrl() {
        return githubUrl;
    }

    public void setGithubUrl(String githubUrl) {
        this.githubUrl = githubUrl;
    }

    public String getTechOccupation() {
        return techOccupation;
    }

    public void setTechOccupation(String techOccupation) {
        this.techOccupation = techOccupation;
    }
}
