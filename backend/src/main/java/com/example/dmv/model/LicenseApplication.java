package com.example.dmv.model;

import jakarta.persistence.Entity;

@Entity
public class LicenseApplication extends ProgramApplication {

    private Integer officialAge;
    private String visionScore;
    private Integer quizScore;
    private Integer quizTotal;
    private Integer gameScore;
    private Integer gameDurationSeconds;
    private Boolean gamePassed;

    public int getOfficialAge() {
        return officialAge != null ? officialAge : 0;
    }

    public void setOfficialAge(Integer officialAge) {
        this.officialAge = officialAge;
    }

    public String getVisionScore() {
        return visionScore;
    }

    public void setVisionScore(String visionScore) {
        this.visionScore = visionScore;
    }

    public int getQuizScore() {
        return quizScore != null ? quizScore : 0;
    }

    public void setQuizScore(Integer quizScore) {
        this.quizScore = quizScore;
    }

    public int getQuizTotal() {
        return quizTotal != null ? quizTotal : 0;
    }

    public void setQuizTotal(Integer quizTotal) {
        this.quizTotal = quizTotal;
    }

    public int getGameScore() {
        return gameScore != null ? gameScore : 0;
    }

    public void setGameScore(Integer gameScore) {
        this.gameScore = gameScore;
    }

    public int getGameDurationSeconds() {
        return gameDurationSeconds != null ? gameDurationSeconds : 0;
    }

    public void setGameDurationSeconds(Integer gameDurationSeconds) {
        this.gameDurationSeconds = gameDurationSeconds;
    }

    public boolean isGamePassed() {
        return Boolean.TRUE.equals(gamePassed);
    }

    public void setGamePassed(Boolean gamePassed) {
        this.gamePassed = gamePassed;
    }

    // Helper for Drools
    public int getAge() {
        if (getApplicant() != null && getApplicant().getDob() != null) {
            return java.time.Period.between(getApplicant().getDob(), java.time.LocalDate.now()).getYears();
        }
        return 0;
    }

    public String getSsn() {
        return getApplicant() != null ? getApplicant().getSsn() : null;
    }

    public String getApplicantName() {
        return getApplicant() != null ? (getApplicant().getFirstName() + " " + getApplicant().getLastName()).trim()
                : null;
    }
}
