import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../environments/environment';

export interface LoginResult {
  accessToken: string;
  expiresAt: string;
  mustChangePassword: boolean;
  email: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly storageKey = 'successful.crm.session';
  private readonly session = signal<LoginResult | null>(this.readSession());
  readonly authenticated = signal(!!this.session());
  readonly mustChangePassword = signal(this.session()?.mustChangePassword ?? false);
  readonly email = signal(this.session()?.email ?? '');

  login(email: string, password: string): Observable<LoginResult> {
    return this.http.post<LoginResult>(`${environment.apiBaseUrl}/api/auth/login`, { email, password }).pipe(tap(result => this.save(result)));
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${environment.apiBaseUrl}/api/auth/change-password`, { currentPassword, newPassword }).pipe(
      tap(() => this.mustChangePassword.set(false))
    );
  }

  token(): string | null { return this.session()?.accessToken ?? null; }
  clear(): void {
    sessionStorage.removeItem(this.storageKey);
    this.session.set(null);
    this.authenticated.set(false);
    this.mustChangePassword.set(false);
    this.email.set('');
  }

  private save(result: LoginResult): void {
    sessionStorage.setItem(this.storageKey, JSON.stringify(result));
    this.session.set(result);
    this.authenticated.set(true);
    this.mustChangePassword.set(result.mustChangePassword);
    this.email.set(result.email);
  }

  private readSession(): LoginResult | null {
    try {
      const raw = sessionStorage.getItem(this.storageKey);
      const session = raw ? JSON.parse(raw) as LoginResult : null;
      if (!session || Date.parse(session.expiresAt) <= Date.now()) {
        sessionStorage.removeItem(this.storageKey);
        return null;
      }
      return session;
    } catch {
      sessionStorage.removeItem(this.storageKey);
      return null;
    }
  }
}
