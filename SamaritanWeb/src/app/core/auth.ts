import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { Api } from './api';
import { I18n } from './i18n';

interface Identity { id?: string; name: string; roles: string[]; expires: number; }
const KEY = 'samaritan.session';

function readStoredToken(): string | null {
  try {
    return localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function readIdentity(token: string | null): Identity | null {
  try {
    if (!token) return null;
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')), c => c.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return null;
    const roles = payload.role ?? payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'] ?? [];
    return {
      id: payload.nameid ?? payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'],
      name: payload.unique_name ?? payload.name ?? payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] ?? 'Volunteer',
      roles: Array.isArray(roles) ? roles : [roles],
      expires: payload.exp * 1000,
    };
  } catch { return null; }
}

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly i18n = inject(I18n);
  readonly token = signal<string | null>(readStoredToken());
  readonly identity = computed(() => readIdentity(this.token()));
  readonly isAdmin = computed(() => this.identity()?.roles.includes('Administrator') ?? false);
  readonly isLeader = computed(() => this.isAdmin() || (this.identity()?.roles.includes('SubLeader') ?? false));

  async login(userName: string, password: string): Promise<void> {
    const result = await this.api.post<{ token: string }>('Account/login', { userName, password });
    if (!readIdentity(result.token)) throw new Error(this.i18n.t('error.invalidSession'));
    try {
      localStorage.setItem(KEY, result.token);
      sessionStorage.removeItem(KEY);
    } catch {}
    this.token.set(result.token);
  }

  logout(): void {
    try {
      localStorage.removeItem(KEY);
      sessionStorage.removeItem(KEY);
    } catch {}
    this.token.set(null);
    void this.router.navigate(['/login']);
  }
}

export const authGuard: CanActivateFn = () => readIdentity(inject(Auth).token()) ? true : inject(Router).createUrlTree(['/login']);
export const adminGuard: CanActivateFn = () => inject(Auth).isAdmin() ? true : inject(Router).createUrlTree(['/']);

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(Auth);
  const apiRequest = request.url.startsWith('/api/') || request.url.includes('/api/');
  const login = request.url.endsWith('/api/Account/login');
  const token = auth.token();
  return next(apiRequest && !login && token ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request).pipe(
    catchError(error => {
      if (apiRequest && !login && error.status === 401) auth.logout();
      return throwError(() => error);
    })
  );
};
