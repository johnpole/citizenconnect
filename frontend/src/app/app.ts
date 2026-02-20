import { Component, inject } from '@angular/core';
import { RouterOutlet, RouterLink, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, CommonModule],
  template: `
    <nav class="main-nav" *ngIf="showNav()" aria-label="Main navigation">
      <div class="nav-content">
        <div class="logo" aria-label="CitizenConnect home">Citizen<span>Connect</span></div>
        <div class="links" role="menubar">
          <span class="user-info" *ngIf="auth.userName" aria-live="polite">Welcome, {{ auth.userName }}</span>
          <button
            (click)="logout()"
            *ngIf="auth.isAuthenticated()"
            class="logout-btn"
            [attr.aria-label]="'Sign out ' + (auth.userName || '')">
            Logout
          </button>
        </div>
      </div>
    </nav>
    <router-outlet></router-outlet>
  `,
  styles: [`
    .main-nav {
      position: sticky;
      top: 0;
      z-index: 1100;
      background: #1a365d;
      color: white;
      padding: 15px 40px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.16);
    }
    .nav-content { display: flex; justify-content: space-between; align-items: center; max-width: 1200px; margin: 0 auto; }
    .logo { font-size: 20px; font-weight: 800; }
    .logo span { color: #63b3ed; }
    .links { display: flex; align-items: center; }
    .user-info { margin-right: 20px; font-size: 14px; opacity: 0.8; }
    .links a { color: #cbd5e0; text-decoration: none; margin-left: 20px; font-weight: 500; padding: 8px 12px; border-radius: 4px; transition: all 0.2s; }
    .links a:hover { color: white; background: rgba(255,255,255,0.1); }
    .links a.active { color: white; background: #3182ce; }
    .logout-btn { margin-left: 20px; background: transparent; border: 1px solid rgba(255,255,255,0.3); color: white; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 13px; }
    .logout-btn:hover { background: rgba(255,255,255,0.1); }
  `]
})
export class AppComponent {
  auth = inject(AuthService);
  private router = inject(Router);

  ngOnInit() {
    const workerLoginRoute = this.router.url.startsWith('/worker/login');
    if (!this.auth.isAuthenticated() && !workerLoginRoute) {
      this.auth.checkAuth().subscribe();
    }
  }

  showNav() {
    return this.auth.isAuthenticated();
  }

  logout() {
    const target = this.auth.role === 'REVIEWER' ? '/worker/login' : '/client/login';
    this.auth.logout().subscribe(() => {
      this.router.navigate([target]);
    });
  }
}
