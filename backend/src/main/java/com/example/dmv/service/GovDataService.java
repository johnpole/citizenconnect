package com.example.dmv.service;

import org.springframework.stereotype.Service;

@Service
public class GovDataService {

    public static class OfficialRecord {
        private int age;
        private String visionStatus;

        public OfficialRecord(int age, String visionStatus) {
            this.age = age;
            this.visionStatus = visionStatus;
        }

        public int getAge() {
            return age;
        }

        public String getVisionStatus() {
            return visionStatus;
        }
    }

    @org.springframework.cache.annotation.Cacheable("records")
    public OfficialRecord getRecordBySSN(String ssn) {
        if (ssn == null)
            return new OfficialRecord(0, "FAIL");

        if (ssn.endsWith("0000")) {
            return new OfficialRecord(25, "PASS");
        } else if (ssn.endsWith("9999")) {
            return new OfficialRecord(16, "PASS");
        }

        return new OfficialRecord(21, "PASS");
    }
}
