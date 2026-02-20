package com.example.dmv.model;

import jakarta.persistence.Entity;
import java.time.LocalDate;

@Entity
public class TravelSupportApplication extends ProgramApplication {
    private String schoolName;
    private LocalDate enrollmentDate;
    private String studentId;
    private String major;
    private Boolean fullTimeStudent;

    public String getSchoolName() {
        return schoolName;
    }

    public void setSchoolName(String schoolName) {
        this.schoolName = schoolName;
    }

    public LocalDate getEnrollmentDate() {
        return enrollmentDate;
    }

    public void setEnrollmentDate(LocalDate enrollmentDate) {
        this.enrollmentDate = enrollmentDate;
    }

    public String getStudentId() {
        return studentId;
    }

    public void setStudentId(String studentId) {
        this.studentId = studentId;
    }

    public String getMajor() {
        return major;
    }

    public void setMajor(String major) {
        this.major = major;
    }

    public boolean isFullTimeStudent() {
        return Boolean.TRUE.equals(fullTimeStudent);
    }

    public void setFullTimeStudent(Boolean fullTimeStudent) {
        this.fullTimeStudent = fullTimeStudent;
    }
}
