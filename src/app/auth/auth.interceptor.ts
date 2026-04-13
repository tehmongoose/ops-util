import { HttpInterceptorFn, HttpErrorResponse, HttpRequest, HttpHandlerFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError, switchMap, from } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  return next(attachAuth(req, authService)).pipe(
    catchError(error => {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        return from(authService.tryRefreshOrRedirect()).pipe(
          switchMap(refreshed => {
            if (!refreshed) {
              // Browser is navigating to PingOne — this observable will never be subscribed to
              return throwError(() => error);
            }
            // Retry the original request with the new token
            return next(attachAuth(req, authService));
          })
        );
      }
      return throwError(() => error);
    })
  );
};

function attachAuth(req: HttpRequest<unknown>, authService: AuthService): HttpRequest<unknown> {
  const token = authService.getToken();
  const store = authService.selectedStore();

  let updated = store
    ? req.clone({ params: req.params.set('store', store) })
    : req;

  if (token) {
    updated = updated.clone({
      setHeaders: { Authorization: `Bearer ${token}` }
    });
  }

  return updated;
}
