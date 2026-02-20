import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface LicenseApplication {
    id?: number;
    ssn: string;
    applicantName: string;
    claimedAge: number;
    officialAge?: number;
    visionScore?: string;
    status?: string;
}

@Injectable({
    providedIn: 'root'
})
export class LicenseService {
    private apiUrl = 'http://localhost:8080/api/license';

    constructor(private http: HttpClient) { }

    apply(application: LicenseApplication): Observable<LicenseApplication> {
        return this.http.post<LicenseApplication>(`${this.apiUrl}/apply`, application);
    }

    getFlagged(): Observable<LicenseApplication[]> {
        return this.http.get<LicenseApplication[]>(`${this.apiUrl}/flagged`);
    }

    getAll(): Observable<LicenseApplication[]> {
        return this.http.get<LicenseApplication[]>(`${this.apiUrl}/all`);
    }

    downloadNotice(id: number): void {
        window.open(`${this.apiUrl}/${id}/notice`, '_blank');
    }
}
