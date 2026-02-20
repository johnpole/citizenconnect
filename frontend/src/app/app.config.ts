import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { provideHttpClient, withInterceptors, HttpHandlerFn, HttpRequest } from '@angular/common/http';

import { routes } from './app.routes';

export function credentialsInterceptor(req: HttpRequest<unknown>, next: HttpHandlerFn) {
  const cloned = req.clone({
    withCredentials: true
  });
  return next(cloned);
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([credentialsInterceptor]))
  ]
};
