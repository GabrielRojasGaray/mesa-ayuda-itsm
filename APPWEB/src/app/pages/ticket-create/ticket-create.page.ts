import { Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import {
  TicketService,
  TicketOptionsResponse,
  TicketUrgency,
} from '../../services/ticket/ticket.service';
import { AuthService } from '../../services/auth/auth.service';

@Component({
  selector: 'app-ticket-create',
  standalone: false,
  templateUrl: './ticket-create.page.html',
  styleUrls: ['./ticket-create.page.scss'],
})
export class TicketCreatePage {
  options: TicketOptionsResponse | null = null;
  isLoading = false;
  isSubmitting = false;
  attachments: File[] = [];
  errorMessage = '';
  createdCode = '';
  ticket = {
    areaId: null as number | null,
    categoryId: null as number | null,
    urgency: null as TicketUrgency | null,
    description: '',
  };

  constructor(
    private ticketService: TicketService,
    private authService: AuthService,
    private router: Router
  ) { }

  ionViewWillEnter(): void {
    this.createdCode = '';
    this.attachments = [];
    this.loadOptions();
  }

  loadOptions(): void {
    if (this.isLoading) {
      return;
    }
    this.isLoading = true;
    this.errorMessage = '';
    this.options = null;
    this.ticketService
      .getOptions()
      .pipe(finalize(() => {
        this.isLoading = false;
      }))
      .subscribe({
        next: response => {
          if (!response.successful) {
            this.errorMessage = 'No se pudieron cargar las opciones.';
            return;
          }
          this.options = response;
        },
        error: error => this.handleError(error),
      });
  }

  submit(form: NgForm): void {
    if (this.isSubmitting || this.createdCode || !this.options) {
      return;
    }
    this.errorMessage = '';
    if (
      form.invalid ||
      !this.ticket.areaId ||
      !this.ticket.categoryId ||
      !this.ticket.urgency ||
      !this.ticket.description.trim()
    ) {
      form.control.markAllAsTouched();
      this.errorMessage = 'Completa todos los campos del formulario.';
      return;
    }
    this.isSubmitting = true;
    this.ticketService
      .create(
        {
          areaId: this.ticket.areaId,
          categoryId: this.ticket.categoryId,
          urgency: this.ticket.urgency,
          description: this.ticket.description.trim(),
        },
        this.attachments
      )
      .pipe(finalize(() => {
        this.isSubmitting = false;
      }))
      .subscribe({
        next: response => {
          if (
            !response.successful ||
            !Number.isSafeInteger(response.ticket?.id) ||
            response.ticket.id <= 0 ||
            response.ticket.status !== 'Abierto'
          ) {
            this.errorMessage =
              'No se pudo confirmar el registro. No vuelvas a enviar sin verificar.';
            return;
          }
          const id = String(response.ticket.id).padStart(4, '0');
          this.createdCode = `${this.options!.company.code}-${id}`;
          this.attachments = [];
          form.resetForm();
        },
        error: error => this.handleError(error),
      });
  }

  private handleError(error: unknown): void {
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
          'Tu usuario no está habilitado para registrar tickets.';
        return;
      }
      if (error.status === 400) {
        this.errorMessage =
          'Revisa los datos y que el área corresponda a tu empresa.';
        return;
      }
    }

    this.errorMessage =
      'No se pudo completar la operación. Si estabas enviando un ticket, verifica su registro antes de repetir.';
  }
}