import { Injectable, signal, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap, catchError, of, map, Observable } from 'rxjs';

export type UserRole = 'APPLICANT' | 'REVIEWER' | null;

interface WorkerSupervisorAccount {
    username: string;
    password: string;
    displayName: string;
}

@Injectable({
    providedIn: 'root'
})
export class AuthService {
    private readonly storageKey = 'citizenconnect.auth.session';
    private readonly workerSupervisorAccounts: WorkerSupervisorAccount[] = [
        { username: 'supervisor1', password: 'super1234', displayName: 'Supervisor One' },
        { username: 'supervisor2', password: 'super5678', displayName: 'Supervisor Two' }
    ];
    private http = inject(HttpClient);
    private roleSignal = signal<UserRole>(null);
    private userNameSignal = signal<string | null>(null);
    private userEmailSignal = signal<string | null>(null);
    private userFirstNameSignal = signal<string | null>(null);
    private userLastNameSignal = signal<string | null>(null);

    constructor() {
        this.restoreSession();
    }

    get role() { return this.roleSignal(); }
    get userName() { return this.userNameSignal(); }
    get userEmail() { return this.userEmailSignal(); }
    get userFirstName() { return this.userFirstNameSignal(); }
    get userLastName() { return this.userLastNameSignal(); }
    get userIdentity() { return this.userEmailSignal() || this.userNameSignal(); }
    get workerAccountUsernames() { return this.workerSupervisorAccounts.map(account => account.username); }

    checkAuth() {
        return this.http.get<any>('/api/user/me').pipe(
            tap(user => {
                if (user && user.authenticated) {
                    this.roleSignal.set(user.role);
                    this.userNameSignal.set(user.name);
                    this.userEmailSignal.set(user.email);
                    const [firstNameFromFullName, ...restFromFullName] = (user.name || '').trim().split(/\s+/);
                    this.userFirstNameSignal.set(user.givenName || firstNameFromFullName || null);
                    this.userLastNameSignal.set(user.familyName || (restFromFullName.length ? restFromFullName.join(' ') : null));
                    this.persistSession();
                }
            }),
            map(user => !!(user && user.authenticated)),
            catchError(() => of(false))
        );
    }

    login(username: string, password: string, portal: 'client' | 'worker'): boolean {
        if (portal === 'client') {
            if (password === '1234') {
                this.roleSignal.set('APPLICANT');
                this.userNameSignal.set(username);
                this.userEmailSignal.set(null);
                const [firstName, ...rest] = username.trim().split(/\s+/);
                this.userFirstNameSignal.set(firstName || null);
                this.userLastNameSignal.set(rest.length ? rest.join(' ') : null);
                this.persistSession();
                return true;
            }
        } else if (portal === 'worker') {
            const normalizedUsername = this.normalizeUsername(username);
            const matchedAccount = this.workerSupervisorAccounts.find(account =>
                this.normalizeUsername(account.username) === normalizedUsername && account.password === password
            );

            if (matchedAccount) {
                this.roleSignal.set('REVIEWER');
                this.userNameSignal.set(matchedAccount.displayName);
                this.userEmailSignal.set(null);
                const [firstName, ...rest] = matchedAccount.displayName.trim().split(/\s+/);
                this.userFirstNameSignal.set(firstName || null);
                this.userLastNameSignal.set(rest.length ? rest.join(' ') : null);
                this.persistSession();
                return true;
            }
        }
        return false;
    }

    logout(): Observable<void> {
        return this.http.post('/api/auth/logout', {}).pipe(
            map(() => void 0),
            catchError(() => of(void 0)),
            tap(() => this.clearLocalSession())
        );
    }

    isAuthenticated(): boolean {
        return this.roleSignal() !== null;
    }

    clearLocalAuthOnly() {
        this.clearLocalSession();
    }

    private restoreSession() {
        const raw = localStorage.getItem(this.storageKey);
        if (!raw) return;

        try {
            const parsed = JSON.parse(raw) as {
                role?: UserRole;
                userName?: string | null;
                userEmail?: string | null;
                userFirstName?: string | null;
                userLastName?: string | null;
            };

            if (parsed.role === 'APPLICANT' || parsed.role === 'REVIEWER') {
                this.roleSignal.set(parsed.role);
                this.userNameSignal.set(parsed.userName ?? null);
                this.userEmailSignal.set(parsed.userEmail ?? null);
                this.userFirstNameSignal.set(parsed.userFirstName ?? null);
                this.userLastNameSignal.set(parsed.userLastName ?? null);
            }
        } catch {
            localStorage.removeItem(this.storageKey);
        }
    }

    private persistSession() {
        const role = this.roleSignal();
        if (!role) {
            localStorage.removeItem(this.storageKey);
            return;
        }

        localStorage.setItem(this.storageKey, JSON.stringify({
            role,
            userName: this.userNameSignal(),
            userEmail: this.userEmailSignal(),
            userFirstName: this.userFirstNameSignal(),
            userLastName: this.userLastNameSignal()
        }));
    }

    private clearLocalSession() {
        this.roleSignal.set(null);
        this.userNameSignal.set(null);
        this.userEmailSignal.set(null);
        this.userFirstNameSignal.set(null);
        this.userLastNameSignal.set(null);
        localStorage.removeItem(this.storageKey);
    }

    private normalizeUsername(username: string): string {
        return (username || '').trim().toLowerCase();
    }
}
