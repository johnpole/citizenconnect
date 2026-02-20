import { inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { AuthService } from './services/auth.service';
import { map } from 'rxjs';

export const authGuard: CanActivateFn = (route, state) => {
    const authService = inject(AuthService);
    const router = inject(Router);

    // If we already know the user is authenticated, check role
    if (authService.isAuthenticated()) {
        return checkRole(authService, state, router);
    }

    // Otherwise, check with backend
    return authService.checkAuth().pipe(
        map(isAuthenticated => {
            if (isAuthenticated) {
                return checkRole(authService, state, router);
            }

            // Redirect to login if not authenticated
            const portal = state.url.includes('worker') ? 'worker' : 'client';
            router.navigate([`/${portal}/login`]);
            return false;
        })
    );
};

function checkRole(authService: AuthService, state: any, router: Router): boolean {
    const isWorkerPath = state.url.includes('worker');
    const requiredRole = isWorkerPath ? 'REVIEWER' : 'APPLICANT';
    const hasRole = authService.role === requiredRole;
    if (!hasRole) {
        router.navigate([isWorkerPath ? '/worker/login' : '/client/login']);
        return false;
    }
    return true;
}
