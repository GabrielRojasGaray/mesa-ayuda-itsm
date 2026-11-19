import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';

export type UserRole = 'usuario' | 'analista' | 'administrador';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginResponse {
  successful: boolean;
  token: string;
  user: AuthUser;
}

export interface SessionResponse {
  successful: boolean;
  user: {
    id: number;
    role: UserRole;
  };
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private token: string | null = null;
  private currentUser: AuthUser | null = null;
  constructor(private http: HttpClient) {}
  signIn(credentials: LoginCredentials): Observable<LoginResponse> {
    this.signOut();
    return this.http
      .post<LoginResponse>('/api/user/signin/', {
        email: credentials.email.trim(),
        password: credentials.password,
      })
      .pipe(
        tap(response => {
          if (
            response.successful !== true ||
            !response.token ||
            !response.user
          ) {
            throw new Error('La respuesta del login está incompleta.');
          }
          this.token = response.token;
          this.currentUser = response.user;
        })
      );
  }

  getToken(): string | null {
    return this.token;
  }

  getUser(): AuthUser | null {
    return this.currentUser
      ? { ...this.currentUser }
      : null;
  }

  validateSession(): Observable<SessionResponse> {
  return this.http.get<SessionResponse>(
    '/api/user/signin/session/',
    {
      headers: {
        Authorization: `Bearer ${this.token ?? ''}`,
      },
    }
  );
}

  signOut(): void {
    this.token = null;
    this.currentUser = null;
  }
}