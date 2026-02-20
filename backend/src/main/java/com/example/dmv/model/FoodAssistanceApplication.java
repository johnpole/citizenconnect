package com.example.dmv.model;

import jakarta.persistence.Entity;

@Entity
public class FoodAssistanceApplication extends ProgramApplication {
    private Integer householdSize;
    private Double reportedMonthlyIncome;
    private Boolean hadPriorBenefitDenial;
    private Boolean receivesOtherAidPrograms;
    private Boolean hasDependentChildren;

    public int getHouseholdSize() {
        return householdSize != null ? householdSize : 0;
    }

    public void setHouseholdSize(Integer householdSize) {
        this.householdSize = householdSize;
    }

    public Double getReportedMonthlyIncome() {
        return reportedMonthlyIncome;
    }

    public void setReportedMonthlyIncome(Double reportedMonthlyIncome) {
        this.reportedMonthlyIncome = reportedMonthlyIncome;
    }

    public boolean isHadPriorBenefitDenial() {
        return Boolean.TRUE.equals(hadPriorBenefitDenial);
    }

    public void setHadPriorBenefitDenial(Boolean hadPriorBenefitDenial) {
        this.hadPriorBenefitDenial = hadPriorBenefitDenial;
    }

    public boolean isReceivesOtherAidPrograms() {
        return Boolean.TRUE.equals(receivesOtherAidPrograms);
    }

    public void setReceivesOtherAidPrograms(Boolean receivesOtherAidPrograms) {
        this.receivesOtherAidPrograms = receivesOtherAidPrograms;
    }

    public boolean isHasDependentChildren() {
        return Boolean.TRUE.equals(hasDependentChildren);
    }

    public void setHasDependentChildren(Boolean hasDependentChildren) {
        this.hasDependentChildren = hasDependentChildren;
    }
}
