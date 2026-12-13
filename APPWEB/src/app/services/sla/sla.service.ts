import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { TechnicalPriority } from '../ticket/ticket.service';

export interface SlaTarget {
    priority: TechnicalPriority;
    targetMinutes: number;
}

export interface SlaSchedule {
    weekday: number;
    opensAt: string;
    closesAt: string;
}

export interface SlaException {
    date: string;
    description: string;
    isWorkingDay: boolean;
    opensAt: string | null;
    closesAt: string | null;
}

export interface SlaPolicySummary {
    id: number;
    name: string;
    timezone: string;
    status: 'Borrador' | 'Activa' | 'Archivada';
    createdAt: string;
    confirmationDays: number;
}

export interface SlaPolicy {
    id: number;
    name: string;
    timezone: string;
    status: 'Borrador' | 'Activa' | 'Archivada';
    targets: SlaTarget[];
    schedule: SlaSchedule[];
    exceptions: SlaException[];
    confirmationDays: number;
}

export interface SlaSaveResponse {
    successful: boolean;
    message: string;
}

@Injectable({
    providedIn: 'root',
})
export class SlaService {
    constructor(
        private http: HttpClient,
        private authService: AuthService
    ) { }

    listPolicies(): Observable<{
        successful: boolean;
        policies: SlaPolicySummary[];
    }> {
        return this.http.get<{
            successful: boolean;
            policies: SlaPolicySummary[];
        }>(
            '/api/sla/policies/',
            { headers: this.headers() }
        );
    }

    createDraft(
        sourceId: number,
        name: string
    ): Observable<{
        successful: boolean;
        policy: { id: number };
    }> {
        return this.http.post<{
            successful: boolean;
            policy: { id: number };
        }>(
            '/api/sla/policies/',
            { sourceId, name },
            { headers: this.headers() }
        );
    }

    getPolicy(id: number): Observable<{
        successful: boolean;
        policy: SlaPolicy;
    }> {
        return this.http.get<{
            successful: boolean;
            policy: SlaPolicy;
        }>(
            `/api/sla/policies/${id}/`,
            { headers: this.headers() }
        );
    }
    updateConfirmationDays(
        id: number,
        confirmationDays: number
    ): Observable<SlaSaveResponse> {
        return this.http.put<SlaSaveResponse>(
            `/api/sla/policies/${id}/confirmation/`,
            { confirmationDays },
            { headers: this.headers() }
        );
    }

    updateTargets(
        id: number,
        targets: SlaTarget[]
    ): Observable<SlaSaveResponse> {
        return this.http.put<SlaSaveResponse>(
            `/api/sla/policies/${id}/targets/`,
            { targets },
            { headers: this.headers() }
        );
    }

    updateSchedule(
        id: number,
        schedule: SlaSchedule[]
    ): Observable<SlaSaveResponse> {
        return this.http.put<SlaSaveResponse>(
            `/api/sla/policies/${id}/schedule/`,
            { schedule },
            { headers: this.headers() }
        );
    }

    saveException(
        id: number,
        exception: SlaException
    ): Observable<SlaSaveResponse> {
        return this.http.put<SlaSaveResponse>(
            `/api/sla/policies/${id}/exceptions/${exception.date}/`,
            {
                description: exception.description,
                isWorkingDay: exception.isWorkingDay,
                opensAt: exception.opensAt,
                closesAt: exception.closesAt,
            },
            { headers: this.headers() }
        );
    }

    deleteException(
        id: number,
        date: string
    ): Observable<SlaSaveResponse> {
        return this.http.delete<SlaSaveResponse>(
            `/api/sla/policies/${id}/exceptions/${date}/`,
            { headers: this.headers() }
        );
    }

    activatePolicy(id: number): Observable<SlaSaveResponse> {
        return this.http.post<SlaSaveResponse>(
            `/api/sla/policies/${id}/activate/`,
            { calendarReviewed: true },
            { headers: this.headers() }
        );
    }

    private headers(): HttpHeaders {
        const token = this.authService.getToken();

        return new HttpHeaders(
            token ? { Authorization: `Bearer ${token}` } : {}
        );
    }
}