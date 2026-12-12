import { Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { ModalController } from '@ionic/angular';
import { TicketDetailComponent } from './ticket-detail/ticket-detail.component';


import { AuthService } from '../../services/auth/auth.service';
import {
  TicketFilter,
  TicketListItem,
  TicketService,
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
  viewMode: 'cards' | 'list' =
    typeof window !== 'undefined' && window.matchMedia('(max-width: 600px)').matches
      ? 'cards'
      : 'list';
  isDetailOpen = false;

  isLoading = false;
  errorMessage = '';
  isAdministrator = false;

  constructor(
    private ticketService: TicketService,
    private authService: AuthService,
    private router: Router,
    private modalController: ModalController
  ) { }

  ionViewWillEnter(): void {
    const user = this.authService.getUser();

    if (
      !user ||
      !['analista', 'administrador'].includes(user.role)
    ) {
      void this.router.navigateByUrl('/home', {
        replaceUrl: true,
      });
      return;
    }

    this.isAdministrator = user.role === 'administrador';

    if (!this.isAdministrator && this.filter === 'all') {
      this.filter = 'unassigned';
    }

    this.loadTickets();
  }

  changeView(value: unknown): void {
    if (value === 'cards' || value === 'list') {
      this.viewMode = value;
    }
  }

  changeFilter(value: unknown): void {
    if (this.isLoading) {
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

  loadTickets(): void {
    if (this.isLoading) {
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.tickets = [];

    this.ticketService
      .list(this.filter)
      .pipe(finalize(() => {
        this.isLoading = false;
      }))
      .subscribe({
        next: response => {
          if (!response.successful) {
            this.errorMessage = 'No se pudo cargar la bandeja.';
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

async openDetail(ticketId: number): Promise<void> {
  if (this.isDetailOpen) {
    return;
  }

  this.isDetailOpen = true;

  try {
    const modal = await this.modalController.create({
      component: TicketDetailComponent,
      componentProps: { ticketId },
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
    this.errorMessage = 'No se pudo abrir el detalle del ticket.';
  } finally {
    this.isDetailOpen = false;
  }
}

  trackTicket(
    _index: number,
    ticket: TicketListItem
  ): number {
    return ticket.id;
  }
}
