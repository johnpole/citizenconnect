export interface Applicant {
    id?: number;
    accountNumber?: string;
    firstName: string;
    lastName: string;
    dob: string; // ISO format YYYY-MM-DD
    address: string; // Street address
    state?: string;
    zipCode?: string;
    country?: string;
    ssn: string;
    monthlyIncome: number;
    isStudent?: boolean;
    student?: boolean;
}
