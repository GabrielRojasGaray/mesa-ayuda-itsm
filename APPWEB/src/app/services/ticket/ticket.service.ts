import { Injectable } from '@angular/core';
import {
  HttpClient,
  HttpHeaders,
} from '@angular/common/http';

import { Observable } from 'rxjs';

import { AuthService } from '../auth/auth.service';

/* ==========================================
   TIPOS
========================================== */

export type TicketUrgency =
  'Baja' | 'Media' | 'Alta';

export type TechnicalPriority =
  'Baja' | 'Media' | 'Alta' | 'Crítica';

export type TicketFilter =
  'unassigned' | 'mine' | 'all';

export type TicketStatus =
  'Abierto' | 'En Proceso' | 'Resuelto' | 'Cerrado';

export type TicketSlaState =
  'Sin SLA' | 'En plazo' | 'Vencido' | 'Finalizado';

export type TicketSlaResult =
  'Sin SLA' | 'Pendiente' | 'Cumplido' | 'Incumplido';

/* ==========================================
   CATÁLOGOS
========================================== */

export interface TicketCompany {
  id: number;
  code: string;
  name: string;
}

export interface TicketOption {
  id: number;
  name: string;
}

export interface TicketOptionsResponse {
  successful: boolean;
  company: TicketCompany;
  areas: TicketOption[];
  categories: TicketOption[];
  urgencies: TicketUrgency[];
}

/* ==========================================
   CREACIÓN DE TICKETS
========================================== */

export interface CreateTicketRequest {
  areaId: number;
  categoryId: number;
  urgency: TicketUrgency;
  description: string;
}

export interface CreateTicketResponse {
  successful: boolean;
  ticket: {
    id: number;
    status: 'Abierto';
  };
}

/* ==========================================
   BANDEJA DE TICKETS
========================================== */

export interface TicketListItem {
  id: number;
  code: string;
  company: string;
  area: string;
  category: string;
  urgency: TicketUrgency;

  technicalPriority: TechnicalPriority | null;

  assignedTo: number | null;
  assignedName: string | null;

  status: TicketStatus;
  createdAt: string;

  slaPolicyId: number | null;
  slaTargetMinutes: number | null;
  slaStartedAt: string | null;
  slaDueAt: string | null;
  slaState: TicketSlaState;
}

export interface TicketListResponse {
  successful: boolean;
  tickets: TicketListItem[];
}

/* ==========================================
   HISTORIAL
========================================== */

export interface TicketHistoryItem {
  eventType: 'creation' | 'assignment' | 'status';

  eventId: number;
  changedBy: string;

  previousStatus: TicketStatus | null;
  newStatus: TicketStatus | null;

  previousAssignedName: string | null;
  newAssignedName: string | null;

  previousPriority: TechnicalPriority | null;
  newPriority: TechnicalPriority | null;

  observation: string | null;
  createdAt: string;
}

/* ==========================================
   DETALLE DEL TICKET
========================================== */

export interface TicketDetail extends TicketListItem {
  requesterName: string;
  requesterEmail: string;

  description: string;

  solution: string | null;
  resolvedAt: string | null;
  closedAt: string | null;

  slaResult: TicketSlaResult;

  history: TicketHistoryItem[];
}

export interface TicketDetailResponse {
  successful: boolean;
  ticket: TicketDetail;
}

/* ==========================================
   ASIGNACIÓN
========================================== */

export interface ClaimTicketResponse {
  successful: boolean;

  ticket: {
    id: number;
    assignedTo: number;
    technicalPriority: TechnicalPriority;
  };
}

export interface TicketAssignee {
  id: number;
  name: string;
  role: 'analista' | 'administrador';
}

export interface TicketAssigneesResponse {
  successful: boolean;
  assignees: TicketAssignee[];
}

/* ==========================================
   CAMBIO DE ESTADO
========================================== */

export interface ChangeTicketStatusResponse {
  successful: boolean;

  ticket: {
    id: number;
    previousStatus: TicketStatus;
    status: TicketStatus;
  };
}

/* ==========================================
   SERVICIO
========================================== */

@Injectable({
  providedIn: 'root',
})
export class TicketService {

  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) { }

  /* Obtener opciones del formulario */

  getOptions(): Observable<TicketOptionsResponse> {
    return this.http.get<TicketOptionsResponse>(
      '/api/ticket/options/',
      {
        headers: this.authorizationHeaders(),
      }
    );
  }

  /* Crear ticket */

  create(
    ticket: CreateTicketRequest
  ): Observable<CreateTicketResponse> {

    return this.http.post<CreateTicketResponse>(
      '/api/ticket/',
      {
        areaId: ticket.areaId,
        categoryId: ticket.categoryId,
        urgency: ticket.urgency,
        description: ticket.description,
      },
      {
        headers: this.authorizationHeaders(),
      }
    );
  }

  /* Consultar bandeja */

  list(
    filter: TicketFilter
  ): Observable<TicketListResponse> {

    return this.http.get<TicketListResponse>(
      '/api/ticket/',
      {
        params: { filter },
        headers: this.authorizationHeaders(),
      }
    );
  }

  /* Consultar detalle e historial */

  getDetail(
    ticketId: number
  ): Observable<TicketDetailResponse> {

    return this.http.get<TicketDetailResponse>(
      `/api/ticket/${ticketId}/`,
      {
        headers: this.authorizationHeaders(),
      }
    );
  }

  /* Tomar ticket */

  claim(
    ticketId: number,
    technicalPriority: TechnicalPriority
  ): Observable<ClaimTicketResponse> {

    return this.http.patch<ClaimTicketResponse>(
      `/api/ticket/${ticketId}/claim/`,
      {
        technicalPriority,
      },
      {
        headers: this.authorizationHeaders(),
      }
    );
  }

  /* Obtener responsables disponibles */

  getAssignees(): Observable<TicketAssigneesResponse> {

    return this.http.get<TicketAssigneesResponse>(
      '/api/ticket/assignees/',
      {
        headers: this.authorizationHeaders(),
      }
    );
  }

  /* Asignar o reasignar ticket */

  assign(
    ticketId: number,
    assignedTo: number,
    technicalPriority: TechnicalPriority
  ): Observable<ClaimTicketResponse> {

    return this.http.patch<ClaimTicketResponse>(
      `/api/ticket/${ticketId}/assignment/`,
      {
        assignedTo,
        technicalPriority,
      },
      {
        headers: this.authorizationHeaders(),
      }
    );
  }

  /* Cambiar estado del ticket */

  changeStatus(
    ticketId: number,
    status: Exclude<TicketStatus, 'Abierto'>,
    solution?: string
  ): Observable<ChangeTicketStatusResponse> {

    return this.http.patch<ChangeTicketStatusResponse>(
      `/api/ticket/${ticketId}/status/`,
      {
        status,
        solution,
      },
      {
        headers: this.authorizationHeaders(),
      }
    );
  }

  /* Cabecera de autenticación */

  private authorizationHeaders(): HttpHeaders {

    const token = this.authService.getToken();

    return new HttpHeaders(
      token
        ? { Authorization: `Bearer ${token}` }
        : {}
    );
  }
}