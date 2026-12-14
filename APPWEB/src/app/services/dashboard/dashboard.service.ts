import { Injectable } from '@angular/core';

import {
    HttpClient,
    HttpHeaders,
    HttpParams,
} from '@angular/common/http';

import { Observable } from 'rxjs';

import {
    AuthService,
    UserRole,
} from '../auth/auth.service';

/* Filtros del dashboard */

export type DashboardInterval = 'day' | 'month';

export type DashboardPriority =
    | 'Crítica'
    | 'Alta'
    | 'Media'
    | 'Baja'
    | 'Sin evaluar';

export interface DashboardFilters {
    from?: string;
    to?: string;
    interval?: DashboardInterval;
    companyId?: number;
    areaId?: number;
    categoryId?: number;
    assignedTo?: number;
    priority?: DashboardPriority;
}

/* Indicadores generales */

export interface DashboardSummary {
    total: number;
    open: number;
    assignedOpen: number;
    inProgress: number;
    resolved: number;
    closed: number;
    pending: number;
    overdue: number;
    dueToday: number;
    unassigned: number;
    reopenedTickets: number;
    totalReopenings: number;
    slaCompliance: number | null;
    mttrHours: number | null;
}

/* Indicadores de cumplimiento SLA */

export interface DashboardSla {
    evaluated: number;
    compliant: number;
    breached: number;
    withoutSla: number;
}

/* Agrupaciones para gráficos */

export interface DashboardGroup {
    name: string;
    total: number;
}

/* Evolución histórica */

export interface DashboardEvolution {
    period: string;
    created: number;
    resolved: number;
    closed: number;
}

/* Solicitudes que requieren atención */

export interface DashboardAttention {
    id: number;
    code: string;
    company: string;
    priority: DashboardPriority;
    responsible: string;
    status: 'Abierto' | 'En Proceso';
    slaDueAt: string;
    alert: 'Vencido' | 'Vence hoy';
}
/* Solicitudes pendientes de confirmación */

export interface DashboardConfirmation {
    id: number;
    code: string;
    category: string;
    status: 'Resuelto';
    resolvedAt: string | null;
    confirmationDueAt: string | null;
}
/* Información consolidada del dashboard */

export interface DashboardData {
    summary: DashboardSummary;
    sla: DashboardSla;
    resolutionCount: number;
    companies: DashboardGroup[];
    categories: DashboardGroup[];
    priorities: DashboardGroup[];
    assignees: DashboardGroup[];
    evolution: DashboardEvolution[];
    attention: DashboardAttention[];
    confirmations: DashboardConfirmation[];
    availableTickets?: number;
    interval: DashboardInterval;
    timeZone: string;
    generatedAt: string;
}

/* Opciones de filtrado */

export interface DashboardOption {
    id: number;
    name: string;
}

export interface DashboardArea extends DashboardOption {
    companyId: number;
}

export interface DashboardOptions {
    companies: DashboardOption[];
    areas: DashboardArea[];
    categories: DashboardOption[];
    assignees: DashboardOption[];
}

/* Respuestas de la API */

export interface DashboardResponse {
    successful: boolean;
    role: UserRole;
    dashboard: DashboardData;
}

export interface DashboardOptionsResponse {
    successful: boolean;
    options: DashboardOptions;
}

@Injectable({
    providedIn: 'root',
})
export class DashboardService {

    constructor(
        private http: HttpClient,
        private authService: AuthService
    ) { }

    /* Obtener indicadores del dashboard */

    getDashboard(
        filters: DashboardFilters = {}
    ): Observable<DashboardResponse> {

        let params = new HttpParams();

        for (const [key, value] of Object.entries(filters)) {

            if (
                value !== undefined &&
                value !== null &&
                value !== ''
            ) {
                params = params.set(
                    key,
                    String(value)
                );
            }
        }

        return this.http.get<DashboardResponse>(
            '/api/dashboard/',
            {
                headers: this.authorizationHeaders(),
                params,
            }
        );
    }

    /* Obtener opciones de filtrado */

    getOptions(): Observable<DashboardOptionsResponse> {

        return this.http.get<DashboardOptionsResponse>(
            '/api/dashboard/options/',
            {
                headers: this.authorizationHeaders(),
            }
        );
    }

    /* Preparar encabezados de autorización */

    private authorizationHeaders(): HttpHeaders {

        const token = this.authService.getToken();

        return new HttpHeaders(
            token
                ? { Authorization: `Bearer ${token}` }
                : {}
        );
    }
}