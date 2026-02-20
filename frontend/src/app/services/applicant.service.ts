import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Applicant } from '../models/applicant';

@Injectable({
    providedIn: 'root'
})
export class ApplicantService {
    private apiUrl = 'http://localhost:8080/api/applicants';

    constructor(private http: HttpClient) { }

    register(applicant: Applicant): Observable<Applicant> {
        return this.http.post<Applicant>(`${this.apiUrl}/register`, applicant);
    }

    updateApplicant(id: number, applicant: Applicant): Observable<Applicant> {
        return this.http.put<Applicant>(`${this.apiUrl}/${id}`, applicant);
    }

    getApplicant(id: number): Observable<Applicant> {
        return this.http.get<Applicant>(`${this.apiUrl}/${id}`);
    }
}
