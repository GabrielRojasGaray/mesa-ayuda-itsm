import { Injectable } from '@angular/core';
import {
  HttpClient,
  HttpHeaders,
} from '@angular/common/http';
import { Observable } from 'rxjs';

import { AuthService } from '../auth/auth.service';

export type TicketUrgency = 'Baja' | 'Media' | 'Alta';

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

export type TicketFilter = 'unassigned' | 'mine' | 'all';

export type TechnicalPriority = 'Baja' | 'Media' | 'Alta' | 'Crítica';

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
  status: 'Abierto' | 'En Proceso' | 'Resuelto' | 'Cerrado';
  createdAt: string;
}

export interface TicketListResponse {
  successful: boolean;
  tickets: TicketListItem[];
}

export interface TicketDetail extends TicketListItem {
  requesterName: string;
  requesterEmail: string;
  description: string;
}

export interface TicketDetailResponse {
  successful: boolean;
  ticket: TicketDetail;
}

@Injectable({
  providedIn: 'root',
})
export class TicketService {
  constructor(
    private http: HttpClient,
    private authService: AuthService
  ) {}
  getOptions(): Observable<TicketOptionsResponse> {
    return this.http.get<TicketOptionsResponse>(
      '/api/ticket/options/',
      {
        headers: this.authorizationHeaders(),
      }
    );
  }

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

  list(filter: TicketFilter): Observable<TicketListResponse> {
  return this.http.get<TicketListResponse>(
    '/api/ticket/',
    {
      params: { filter },
      headers: this.authorizationHeaders(),
    }
  );
}

getDetail(ticketId: number): Observable<TicketDetailResponse> {
  return this.http.get<TicketDetailResponse>(
    `/api/ticket/${ticketId}/`,
    {
      headers: this.authorizationHeaders(),
    }
  );
}

  private authorizationHeaders(): HttpHeaders {
    const token = this.authService.getToken();
    return new HttpHeaders(
      token
        ? { Authorization: `Bearer ${token}` }
        : {}
    );
  }
}