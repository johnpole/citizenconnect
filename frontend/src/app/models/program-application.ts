import { Applicant } from './applicant';

export interface ProgramApplication {
    id?: number;
    applicant?: Applicant;
    status?: string;
    submissionDate?: string;
    programType?: string;
    flagReason?: string;
}

export interface FoodAssistanceApplication extends ProgramApplication {
    householdSize: number;
    reportedMonthlyIncome: number; // Can override Applicant's income
    hadPriorBenefitDenial?: boolean;
    receivesOtherAidPrograms?: boolean;
    hasDependentChildren?: boolean;
}

export interface HealthCareApplication extends ProgramApplication {
    hasPreExistingConditions: boolean;
    employmentStatus: string;
    gender?: string;
    pregnant?: boolean;
    minorInHousehold?: boolean;
    hasDisability?: boolean;
    veteran?: boolean;
}

export interface TravelSupportApplication extends ProgramApplication {
    schoolName: string;
    enrollmentDate: string;
    studentId?: string;
    major?: string;
    fullTimeStudent?: boolean;
}

export interface LicenseApplication extends ProgramApplication {
    officialAge?: number;
    visionScore?: string;
    quizScore?: number;
    quizTotal?: number;
    gameScore?: number;
    gameDurationSeconds?: number;
    gamePassed?: boolean;
}

export interface TechSubsidyApplication extends ProgramApplication {
    githubUrl: string;
    techOccupation: string;
}
