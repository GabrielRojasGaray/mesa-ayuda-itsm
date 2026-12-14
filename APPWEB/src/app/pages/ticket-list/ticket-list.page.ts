import { Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';

import { ModalController } from '@ionic/angular';

import {
  TicketDetailComponent,
} from './ticket-detail/ticket-detail.component';

import {
  AuthService,
} from '../../services/auth/auth.service';

import {
  TicketFilter,
  TicketListItem,
  TicketService,
  TicketStatus,
} from '../../services/ticket/ticket.service';

@Component({
  selector: 'app-ticket-list',
  standalone: false,
  templateUrl: './ticket-list.page.html',
  styleUrls: ['./ticket-list.page.scss'],
})
export class TicketListPage {

  tickets: TicketListItem[] = [];

  filter: TicketFilter = 'unassigned';

  requestStatus: TicketStatus | 'all' = 'all';

  readonly statuses: TicketStatus[] = [
    'Abierto',
    'En Proceso',
    'Resuelto',
    'Cerrado',
  ];

  viewMode: 'cards' | 'list' =
    typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 600px)').matches
      ? 'cards'
      : 'list';

  isDetailOpen = false;
  isLoading = false;

  isAdministrator = false;
  isRequester = false;

  errorMessage = '';

  constructor(
    private ticketService: TicketService,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private modalController: ModalController
  ) { }

  /* ==========================================
     INICIALIZACIÓN
  ========================================== */

  ionViewWillEnter(): void {

    const user = this.authService.getUser();

    if (
      !user ||
      !['usuario', 'analista', 'administrador']
        .includes(user.role)
    ) {

      this.tickets = [];

      void this.router.navigateByUrl('/login', {
        replaceUrl: true,
      });

      return;
    }

    this.isAdministrator =
      user.role === 'administrador';

    this.isRequester =
      user.role === 'usuario';

    if (!this.isAdministrator && this.filter === 'all') {
      this.filter = 'unassigned';
    }
    if (
      user.role === 'analista' &&
      this.route.snapshot.queryParamMap.get('filter') === 'unassigned'
    ) {
      this.filter = 'unassigned';
    }

    this.loadTickets();
  }

  /* ==========================================
     CAMBIAR VISTA
  ========================================== */

  changeView(value: unknown): void {

    if (value === 'cards' || value === 'list') {
      this.viewMode = value;
    }
  }

  /* ==========================================
     FILTROS DEL EQUIPO TI
  ========================================== */

  changeFilter(value: unknown): void {

    if (this.isLoading || this.isRequester) {
      return;
    }

    if (
      value !== 'unassigned' &&
      value !== 'mine' &&
      value !== 'all'
    ) {
      return;
    }

    if (value === 'all' && !this.isAdministrator) {
      return;
    }

    this.filter = value;

    this.loadTickets();
  }

  /* ==========================================
     FILTROS DEL SOLICITANTE
  ========================================== */

  changeRequestStatus(value: unknown): void {

    if (this.isLoading || !this.isRequester) {
      return;
    }

    if (value === 'all') {

      this.requestStatus = 'all';

    } else {

      const status = this.statuses.find(
        item => item === value
      );

      if (!status) {
        return;
      }

      this.requestStatus = status;
    }

    this.loadTickets();
  }

  /* ==========================================
     CONSULTAR TICKETS
  ========================================== */

  loadTickets(): void {

    if (this.isLoading) {
      return;
    }

    this.isLoading = true;

    this.errorMessage = '';
    this.tickets = [];

    const request = this.isRequester

      ? this.ticketService.getMyRequests(
        this.requestStatus === 'all'
          ? null
          : this.requestStatus
      )

      : this.ticketService.list(this.filter);

    request.pipe(

      finalize(() => {
        this.isLoading = false;
      })

    ).subscribe({

      next: response => {

        if (!response.successful) {
          this.errorMessage =
            'No se pudo cargar la bandeja.';
          return;
        }

        this.tickets = response.tickets;
      },

      error: (error: unknown) => {

        if (error instanceof HttpErrorResponse) {

          if (error.status === 401) {

            this.authService.signOut();

            void this.router.navigateByUrl('/login', {
              replaceUrl: true,
            });

            return;
          }

          if (error.status === 403) {

            this.errorMessage =
              'No tienes permiso para consultar esta bandeja.';

            return;
          }
        }

        this.errorMessage =
          'No se pudo cargar la bandeja. Inténtalo nuevamente.';
      },
    });
  }

  /* ==========================================
     MODAL DE DETALLE
  ========================================== */

  async openDetail(ticketId: number): Promise<void> {

    if (this.isDetailOpen) {
      return;
    }

    this.isDetailOpen = true;

    try {

      const modal = await this.modalController.create({

        component: TicketDetailComponent,

        componentProps: {
          ticketId,
        },

        cssClass: 'ticket-detail-modal',

        backdropDismiss: false,
      });

      await modal.present();

      const result = await modal.onDidDismiss();

      if (result.role === 'unauthorized') {

        this.authService.signOut();

        await this.router.navigateByUrl('/login', {
          replaceUrl: true,
        });

        return;
      }

      this.loadTickets();

    } catch {

      this.errorMessage =
        'No se pudo abrir el detalle del ticket.';

    } finally {

      this.isDetailOpen = false;

    }
  }

  /* ==========================================
     IDENTIFICACIÓN DE REGISTROS
  ========================================== */

  trackTicket(
    _index: number,
    ticket: TicketListItem
  ): number {

    return ticket.id;
  }
}