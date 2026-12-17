import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { I18n } from './i18n';
import { isNativeMobile } from './native-bridge';

const API_URL_KEY = 'samaritan.apiUrl';

function readInitialBaseUrl(): string {
  try {
    const saved = localStorage.getItem(API_URL_KEY)?.trim();
    if (saved) return saved.replace(/\/+$/, '');
  } catch {}
  if (isNativeMobile()) {
    // When running in Capacitor Live URL mode (server.url = https://yoursite.runasp.net),
    // the WebView is already on the live origin, so same-origin /api and /hubs work automatically.
    const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    if (host !== 'localhost' && host !== '127.0.0.1') {
      return '';
    }
    return 'http://10.0.2.2:5090';
  }
  return '';
}

@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  readonly isNative = isNativeMobile();
  readonly baseUrl = signal<string>(readInitialBaseUrl());

  setBaseUrl(url: string): void {
    const normalized = url.trim().replace(/\/+$/, '');
    this.baseUrl.set(normalized);
    try {
      if (normalized) localStorage.setItem(API_URL_KEY, normalized);
      else localStorage.removeItem(API_URL_KEY);
    } catch {}
  }

  url(path: string): string {
    const clean = path.replace(/^\/+/, '');
    const base = this.baseUrl();
    return base ? `${base}/api/${clean}` : `/api/${clean}`;
  }

  wsHubUrl(hubPath: string): string {
    const clean = hubPath.replace(/^\/+/, '');
    const base = this.baseUrl() || window.location.origin;
    const wsBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${wsBase}/hubs/${clean}`;
  }

  get<T>(path: string): Promise<T> { return firstValueFrom(this.http.get<T>(this.url(path))); }
  getBlob(path: string): Promise<Blob> { return firstValueFrom(this.http.get(this.url(path), { responseType: 'blob' })); }
  post<T = void>(path: string, body: unknown = {}): Promise<T> { return firstValueFrom(this.http.post<T>(this.url(path), body)); }
  put(path: string, body: unknown = {}): Promise<void> { return firstValueFrom(this.http.put<void>(this.url(path), body)); }
}

export function errorMessage(error: unknown, i18n?: I18n): string {
  const t = (key: string, fallback: string) => (i18n ? i18n.t(key) : fallback);
  if (!(error instanceof HttpErrorResponse)) return error instanceof Error ? error.message : t('error.generic', 'Something went wrong. Please try again.');
  if (error.status === 0 || error.status === 502 || error.status === 504) return t('error.unreachable', 'Cannot reach the Samaritan API. Check that the API is running, then try again.');
  if (error.status === 401) return t('error.unauthorized', 'Your session has expired. Please sign in again.');
  if (error.status === 403) return t('error.forbidden', 'Your account does not have permission to perform this action.');
  const body = error.error;
  if (body && typeof body === 'object') {
    const errors = body.errors ?? body;
    const messages = Object.values(errors).filter((value): value is string[] => Array.isArray(value)).flat();
    if (messages.length) return messages.join(' ');
  }
  return error.status >= 500
    ? t('error.server', 'The server could not complete the request. Please try again later.')
    : t('error.save', 'The request could not be saved. Check the details and try again.');
}
