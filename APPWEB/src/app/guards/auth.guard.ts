import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AuthService } from '../services/auth/auth.service';

export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const redirectToLogin = () => {
    authService.signOut();
    return router.createUrlTree(['/login']);
  };

  const user = authService.getUser();

  if (!authService.getToken() || !user) {
    return redirectToLogin();
  }

  return authService.validateSession().pipe(
    map(session => {
      if (
        session.successful === true &&
        session.user?.id === user.id &&
        session.user?.role === user.role
      ) {
        return true;
      }

      return redirectToLogin();
    }),
    catchError(() => of(redirectToLogin()))
  );
};