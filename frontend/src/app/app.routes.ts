import { Routes } from '@angular/router';
import { ClientPortalComponent } from './components/client-portal.component';
import { WorkerPortalComponent } from './components/worker-portal.component';
import { LoginComponent } from './components/login.component';
import { authGuard } from './auth.guard';

export const routes: Routes = [
    { path: 'client/login', component: LoginComponent, data: { portal: 'client' } },
    { path: 'client/dashboard/program/:program', component: ClientPortalComponent, canActivate: [authGuard] },
    { path: 'client/dashboard', component: ClientPortalComponent, canActivate: [authGuard] },
    { path: 'worker/login', component: LoginComponent, data: { portal: 'worker' } },
    { path: 'worker/dashboard', component: WorkerPortalComponent, canActivate: [authGuard] },

    { path: 'client', redirectTo: 'client/login', pathMatch: 'full' },
    { path: 'worker', redirectTo: 'worker/login', pathMatch: 'full' },
    { path: '', redirectTo: 'client/login', pathMatch: 'full' },
    { path: '**', redirectTo: 'client/login' }
];
