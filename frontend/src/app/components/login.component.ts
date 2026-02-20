import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { AuthService } from '../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-wrapper">
      <div class="login-card">
        <div class="header">
          <div class="logo">Citizen<span>Connect</span></div>
          <h2>{{ portal() === 'client' ? 'Applicant Login' : 'Internal Reviewer Access' }}</h2>
          <p class="worker-note" *ngIf="portal() === 'worker'">
            Worker access is restricted to supervisor accounts: {{ workerAccountHint }}
          </p>
        </div>
        
        <form (submit)="onSubmit($event)" novalidate [attr.aria-label]="portal() === 'client' ? 'Applicant sign in' : 'Worker sign in'">
          <div class="form-group">
            <label for="login-username">
              Username <span class="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              id="login-username"
              type="text"
              [(ngModel)]="username"
              name="username"
              [placeholder]="portal() === 'client' ? 'Enter your name' : 'Supervisor username'"
              required
              aria-required="true"
              autocomplete="username"
              [attr.aria-describedby]="error() ? 'login-error' : null"
              [attr.aria-invalid]="error() ? 'true' : null">
          </div>

          <div class="form-group">
            <label for="login-password">
              Password <span class="required-mark" aria-hidden="true">*</span>
            </label>
            <input
              id="login-password"
              type="password"
              [(ngModel)]="password"
              name="password"
              [placeholder]="portal() === 'client' ? 'Hint: 1234' : 'Supervisor password'"
              required
              aria-required="true"
              autocomplete="current-password"
              [attr.aria-describedby]="error() ? 'login-error' : null"
              [attr.aria-invalid]="error() ? 'true' : null">
          </div>

          <p *ngIf="error()" id="login-error" class="error-msg" role="alert" aria-live="assertive">
            {{
              portal() === 'client'
                ? 'Invalid credentials. Please check the hint.'
                : 'Invalid supervisor account or password.'
            }}
          </p>

          <button type="submit" class="login-btn" [attr.aria-busy]="false">Sign In to Dashboard</button>
          
          <div class="divider" *ngIf="portal() === 'client'">
            <span>OR</span>
          </div>
          
          <button type="button" *ngIf="portal() === 'client'" (click)="loginWithGoogle()" class="google-btn">
            <svg class="google-icon" viewBox="0 0 24 24" width="18" height="18">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Sign in with Google
          </button>
        </form>
      </div>
    </div>
  `,
  styles: [`
    .login-wrapper { height: 80vh; display: flex; align-items: center; justify-content: center; background: #f8fafc; }
    .login-card { background: white; padding: 40px; border-radius: 16px; box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04); width: 100%; max-width: 400px; }
    .header { text-align: center; margin-bottom: 30px; }
    .logo { font-size: 24px; font-weight: 800; color: #1a365d; margin-bottom: 8px; }
    .logo span { color: #3182ce; }
    h2 { font-size: 18px; color: #4a5568; margin: 0; }
    .worker-note { margin-top: 8px; font-size: 12px; color: #475569; }
    .form-group { margin-bottom: 20px; }
    label { display: block; margin-bottom: 8px; font-weight: 600; color: #4a5568; font-size: 14px; }
    input { width: 100%; padding: 12px; border: 1px solid #e2e8f0; border-radius: 8px; box-sizing: border-box; font-size: 16px; transition: border-color 0.2s; }
    input:focus { outline: none; border-color: #3182ce; ring: 2px solid #ebf8ff; }
    .login-btn { width: 100%; padding: 14px; background: #1a365d; color: white; border: none; border-radius: 8px; font-weight: 700; cursor: pointer; transition: transform 0.1s, background 0.2s; }
    .login-btn:hover { background: #2c5282; }
    .login-btn:active { transform: scale(0.98); }
    .error-msg { color: #e53e3e; font-size: 14px; text-align: center; margin-bottom: 16px; }
    
    .divider { margin: 24px 0; text-align: center; position: relative; }
    .divider::before { content: ''; position: absolute; top: 50%; left: 0; right: 0; height: 1px; background: #e2e8f0; }
    .divider span { position: relative; background: white; padding: 0 12px; color: #a0aec0; font-size: 14px; font-weight: 600; }
    
    .google-btn { 
      width: 100%; 
      padding: 12px; 
      background: white; 
      color: #3c4043; 
      border: 1px solid #dadce0; 
      border-radius: 8px; 
      font-weight: 600; 
      cursor: pointer; 
      transition: all 0.2s; 
      display: flex; 
      align-items: center; 
      justify-content: center; 
      gap: 12px;
      font-size: 15px;
    }
    .google-btn:hover { background: #f8f9fa; box-shadow: 0 1px 2px 0 rgba(60,64,67,.3), 0 1px 3px 1px rgba(60,64,67,.15); }
    .google-btn:active { transform: scale(0.98); }
    .google-icon { flex-shrink: 0; }
    .required-mark { color: #c53030; margin-left: 2px; font-weight: 700; }
    input[aria-invalid='true'] { border-color: #e53e3e; box-shadow: 0 0 0 3px rgba(229,62,62,0.15); }
  `]
})
export class LoginComponent implements OnInit {
  portal = signal<'client' | 'worker'>('client');
  username = '';
  password = '';
  error = signal(false);
  workerAccountHint = '';

  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  ngOnInit() {
    // Determine portal from route data
    const portalData = this.route.snapshot.data['portal'];
    if (portalData) {
      this.portal.set(portalData);
    }

    this.workerAccountHint = this.authService.workerAccountUsernames.join(', ');

    this.redirectIfAuthenticated();
  }

  onSubmit(event: Event) {
    event.preventDefault();
    if (this.authService.login(this.username, this.password, this.portal())) {
      this.error.set(false);
      this.router.navigate([`/${this.portal()}/dashboard`]);
    } else {
      this.error.set(true);
    }
  }

  loginWithGoogle() {
    if (this.portal() !== 'client') return;
    // Use direct backend auth endpoint for deterministic local OAuth callback flow.
    window.location.href = 'http://localhost:8080/oauth2/authorization/google';
  }

  private redirectIfAuthenticated() {
    const requestedPortal = this.portal();

    if (requestedPortal === 'worker') {
      if (this.authService.isAuthenticated()) {
        if (this.authService.role === 'REVIEWER') {
          this.router.navigate(['/worker/dashboard']);
        } else {
          this.authService.clearLocalAuthOnly();
        }
        return;
      }

      this.authService.checkAuth().subscribe(isAuthenticated => {
        if (!isAuthenticated) return;
        if (this.authService.role === 'REVIEWER') {
          this.router.navigate(['/worker/dashboard']);
        } else {
          // Keep user on worker login and allow only supervisor credentials.
          this.authService.clearLocalAuthOnly();
        }
      });
      return;
    }

    const navigateByRole = () => {
      if (this.authService.role === 'REVIEWER') {
        this.router.navigate(['/worker/dashboard']);
      } else {
        this.router.navigate(['/client/dashboard']);
      }
    };

    if (this.authService.isAuthenticated()) {
      navigateByRole();
      return;
    }

    this.authService.checkAuth().subscribe(isAuthenticated => {
      if (!isAuthenticated) return;
      navigateByRole();
    });
  }
}
