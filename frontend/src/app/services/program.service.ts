import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ProgramApplication, FoodAssistanceApplication, HealthCareApplication, TravelSupportApplication, TechSubsidyApplication } from '../models/program-application';

export interface AuditLogEntry {
    id?: string;
    eventType?: string;
    accountNumber?: string;
    applicantName?: string;
    actor?: string;
    actorRole?: string;
    programType?: string;
    applicationId?: number;
    roomId?: string;
    status?: string;
    outcome?: string;
    details?: string;
    source?: string;
    occurredAt?: string;
    storedAt?: string;
}

@Injectable({
    providedIn: 'root'
})
export class ProgramService {
    private apiUrl = 'http://localhost:8080/api/programs';
    private licenseUrl = 'http://localhost:8080/api/license';
    private rulesUrl = 'http://localhost:8080/api/rules';
    private auditUrl = 'http://localhost:8080/api/audit';

    constructor(private http: HttpClient) { }

    applyFood(app: FoodAssistanceApplication): Observable<FoodAssistanceApplication> {
        return this.http.post<FoodAssistanceApplication>(`${this.apiUrl}/food/apply`, app);
    }

    applyHealth(app: HealthCareApplication): Observable<HealthCareApplication> {
        return this.http.post<HealthCareApplication>(`${this.apiUrl}/health/apply`, app);
    }

    applyTravel(app: TravelSupportApplication): Observable<TravelSupportApplication> {
        return this.http.post<TravelSupportApplication>(`${this.apiUrl}/travel/apply`, app);
    }

    applyTechSubsidy(app: TechSubsidyApplication): Observable<TechSubsidyApplication> {
        return this.http.post<TechSubsidyApplication>(`${this.apiUrl}/tech-subsidy/apply`, app);
    }

    applyLicense(request: any): Observable<any> {
        return this.http.post<any>(`${this.licenseUrl}/apply`, request);
    }

    getApplications(applicantId: number): Observable<ProgramApplication[]> {
        return this.http.get<ProgramApplication[]>(`${this.apiUrl}/applicant/${applicantId}`);
    }

    getAllApplications(): Observable<ProgramApplication[]> {
        return this.http.get<ProgramApplication[]>(`${this.apiUrl}/all`);
    }

    downloadNotice(id: number): Observable<Blob> {
        return this.http.get(`${this.apiUrl}/${id}/notice`, { responseType: 'blob' });
    }

    approveApplication(id: number): Observable<ProgramApplication> {
        return this.http.post<ProgramApplication>(`${this.apiUrl}/${id}/approve`, {});
    }

    rejectApplication(id: number, reason: string): Observable<ProgramApplication> {
        return this.http.post<ProgramApplication>(`${this.apiUrl}/${id}/reject?reason=${reason}`, {});
    }

    getApplicationsGraphQL(): Observable<any> {
        const query = `
          query {
            allApplications {
              id
              status
              programType
              flagReason
              applicant {
                firstName
                lastName
              }
            }
          }
        `;
        return this.http.post<any>('http://localhost:8080/graphql', { query });
    }

    getRulesFlow(): Observable<any> {
        return this.http.get<any>(`${this.rulesUrl}/flow`);
    }

    getRuleFiles(): Observable<any[]> {
        return this.http.get<any[]>(`${this.rulesUrl}/files`);
    }

    getAuditLogs(accountNumber?: string, limit = 100): Observable<AuditLogEntry[]> {
        let params = new HttpParams().set('limit', String(limit));
        const normalizedAccount = (accountNumber || '').trim();
        if (normalizedAccount) {
            params = params.set('accountNumber', normalizedAccount);
        }
        return this.http.get<AuditLogEntry[]>(`${this.auditUrl}/logs`, { params });
    }
}
