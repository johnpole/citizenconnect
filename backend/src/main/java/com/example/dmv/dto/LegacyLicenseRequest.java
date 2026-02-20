package com.example.dmv.dto;

public class LegacyLicenseRequest {
    private String ssn;
    private String applicantName;
    private int claimedAge;
    private int quizScore;
    private int quizTotal;
    private int gameScore;
    private int gameDurationSeconds;
    private boolean gamePassed;

    public String getSsn() {
        return ssn;
    }

    public void setSsn(String ssn) {
        this.ssn = ssn;
    }

    public String getApplicantName() {
        return applicantName;
    }

    public void setApplicantName(String applicantName) {
        this.applicantName = applicantName;
    }

    public int getClaimedAge() {
        return claimedAge;
    }

    public void setClaimedAge(int claimedAge) {
        this.claimedAge = claimedAge;
    }

    public int getQuizScore() {
        return quizScore;
    }

    public void setQuizScore(int quizScore) {
        this.quizScore = quizScore;
    }

    public int getQuizTotal() {
        return quizTotal;
    }

    public void setQuizTotal(int quizTotal) {
        this.quizTotal = quizTotal;
    }

    public int getGameScore() {
        return gameScore;
    }

    public void setGameScore(int gameScore) {
        this.gameScore = gameScore;
    }

    public int getGameDurationSeconds() {
        return gameDurationSeconds;
    }

    public void setGameDurationSeconds(int gameDurationSeconds) {
        this.gameDurationSeconds = gameDurationSeconds;
    }

    public boolean isGamePassed() {
        return gamePassed;
    }

    public void setGamePassed(boolean gamePassed) {
        this.gamePassed = gamePassed;
    }
}
