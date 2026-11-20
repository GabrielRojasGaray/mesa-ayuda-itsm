import {
  Component,
  Input,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ModalController } from '@ionic/angular';
import { Subject, finalize, takeUntil } from 'rxjs';

import {
  TicketDetail,
  TicketService,
} from '../../../services/ticket/ticket.service';

@Component({
  selector: 'app-ticket-detail',
  standalone: false,
  templateUrl: './ticket-detail.component.html',
  styleUrls: ['./ticket-detail.component.scss'],
})
export class TicketDetailComponent implements OnInit, OnDestroy {
  @Input() ticketId!: number;

  ticket: TicketDetail | null = null;
  isLoading = false;
  errorMessage = '';

  private destroyed$ = new Subject<void>();

  constructor(
    private ticketService: TicketService,
    private modalController: ModalController
  ) {}

  ngOnInit(): void {
    this.loadDetail();
  }

  ngOnDestroy(): void {
    this.destroyed$.next();
    this.destroyed$.complete();
  }

  loadDetail(): void {
    if (this.isLoading) {
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';
    this.ticket = null;

    this.ticketService
      .getDetail(this.ticketId)
      .pipe(
        takeUntil(this.destroyed$),
        finalize(() => {
          this.isLoading = false;
        })
      )
      .subscribe({
        next: response => {
          if (!response.successful || !response.ticket) {
            this.errorMessage = 'No se pudo obtener el detalle.';
            return;
          }

          this.ticket = response.ticket;
        },
        error: (error: unknown) => {
          if (error instanceof HttpErrorResponse) {
            if (error.status === 401) {
              void this.modalController.dismiss(null, 'unauthorized');
              return;
            }

            if (error.status === 404) {
              this.errorMessage = 'El ticket no está disponible.';
              return;
            }

            if (error.status === 403) {
              this.errorMessage =
                'No tienes permiso para consultar este ticket.';
              return;
            }
          }

          this.errorMessage =
            'No se pudo cargar el detalle. Inténtalo nuevamente.';
        },
      });
  }

  close(): void {
    void this.modalController.dismiss();
  }
}