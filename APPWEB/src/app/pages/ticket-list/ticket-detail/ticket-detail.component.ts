import {
  Component,
  Input,
  OnDestroy,
  OnInit,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ModalController } from '@ionic/angular';
import { Observable, Subject, finalize, takeUntil } from 'rxjs';

import {
  ClaimTicketResponse,
  TechnicalPriority,
  TicketAssignee,
  TicketDetail,
  TicketService,
} from '../../../services/ticket/ticket.service';
import { AuthService } from '../../../services/auth/auth.service';

@Component({
  selector: 'app-ticket-detail',
  standalone: false,
  templateUrl: './ticket-detail.component.html',
  styleUrls: ['./ticket-detail.component.scss'],
})
export class TicketDetailComponent implements OnInit, OnDestroy {
  @Input() ticketId!: number;

  ticket: TicketDetail | null = null;
  assignees: TicketAssignee[] = [];

  selectedPriority: TechnicalPriority | null = null;
  selectedAssignee: number | null = null;

  readonly priorities: TechnicalPriority[] = [
    'Baja',
    'Media',
    'Alta',
    'Crítica',
  ];

  isLoading = false;
  isLoadingAssignees = false;
  isClaiming = false;

  errorMessage = '';
  assigneesError = '';
  successMessage = '';

  private destroyed$ = new Subject<void>();

  constructor(
    private ticketService: TicketService,
    private authService: AuthService,
    private modalController: ModalController
  ) {}

  ngOnInit(): void {
    this.loadDetail();

    if (this.isAdministrator) {
      this.loadAssignees();
    }
  }

  ngOnDestroy(): void {
    this.destroyed$.next();
    this.destroyed$.complete();
  }

  get isAdministrator(): boolean {
    return this.authService.getUser()?.role === 'administrador';
  }

  get canClaim(): boolean {
    return (
      this.authService.getUser()?.role === 'analista' &&
      this.ticket?.status === 'Abierto' &&
      this.ticket.assignedTo === null
    );
  }

  get canAssign(): boolean {
    return (
      this.isAdministrator &&
      !!this.ticket &&
      ['Abierto', 'En Proceso'].includes(this.ticket.status)
    );
  }

  loadDetail(): void {
    if (this.isLoading || this.isClaiming) {
      return;
    }

    this.isLoading = true;
    this.ticket = null;
    this.selectedPriority = null;
    this.selectedAssignee = null;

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
          this.selectedPriority = response.ticket.technicalPriority;
          this.selectedAssignee = response.ticket.assignedTo;
        },
        error: (error: unknown) => {
          if (this.handleUnauthorized(error)) {
            return;
          }

          this.errorMessage =
            error instanceof HttpErrorResponse && error.status === 404
              ? 'El ticket no está disponible.'
              : 'No se pudo cargar el detalle.';
        },
      });
  }

  retryDetail(): void {
    this.errorMessage = '';
    this.successMessage = '';
    this.loadDetail();
  }

  loadAssignees(): void {
    if (!this.isAdministrator || this.isLoadingAssignees) {
      return;
    }

    this.isLoadingAssignees = true;
    this.assigneesError = '';
    this.assignees = [];

    this.ticketService
      .getAssignees()
      .pipe(
        takeUntil(this.destroyed$),
        finalize(() => {
          this.isLoadingAssignees = false;
        })
      )
      .subscribe({
        next: response => {
          if (!response.successful) {
            this.assigneesError = 'No se pudieron cargar los responsables.';
            return;
          }

          this.assignees = response.assignees;
        },
        error: (error: unknown) => {
          if (!this.handleUnauthorized(error)) {
            this.assigneesError = 'No se pudieron cargar los responsables.';
          }
        },
      });
  }

  claimTicket(): void {
    if (
      !this.canClaim ||
      !this.selectedPriority ||
      this.isClaiming ||
      this.isLoading
    ) {
      return;
    }

    this.saveAssignment(
      this.ticketService.claim(this.ticketId, this.selectedPriority),
      'El ticket quedó asignado a ti.'
    );
  }

  assignTicket(): void {
    if (
      !this.canAssign ||
      !this.selectedPriority ||
      !this.selectedAssignee ||
      this.isClaiming ||
      this.isLoading ||
      this.isLoadingAssignees ||
      !this.assignees.some(person => person.id === this.selectedAssignee)
    ) {
      return;
    }

    this.saveAssignment(
      this.ticketService.assign(
        this.ticketId,
        this.selectedAssignee,
        this.selectedPriority
      ),
      'Responsable y prioridad actualizados.'
    );
  }

  private saveAssignment(
    request: Observable<ClaimTicketResponse>,
    successMessage: string
  ): void {
    this.isClaiming = true;
    this.errorMessage = '';
    this.successMessage = '';

    request
      .pipe(
        takeUntil(this.destroyed$),
        finalize(() => {
          this.isClaiming = false;
        })
      )
      .subscribe({
        next: response => {
          this.isClaiming = false;
          this.loadDetail();

          if (response.successful) {
            this.successMessage = successMessage;
          } else {
            this.errorMessage =
              'No se pudo confirmar la asignación. Revisa los datos.';
          }
        },
        error: (error: unknown) => {
          this.isClaiming = false;

          if (this.handleUnauthorized(error)) {
            return;
          }

          this.loadDetail();

          if (error instanceof HttpErrorResponse) {
            if (error.status === 409) {
              this.errorMessage =
                'No se pudo asignar. Se actualizaron los datos; revisa el estado y el responsable.';
              return;
            }

            if (error.status === 403) {
              this.errorMessage =
                'No tienes permiso para realizar esta asignación.';
              return;
            }

            if (error.status === 400) {
              this.errorMessage = 'Revisa el responsable y la prioridad.';
              return;
            }
          }

          this.errorMessage =
            'No se pudo confirmar la operación. Revisa el responsable antes de repetir.';
        },
      });
  }

  private handleUnauthorized(error: unknown): boolean {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      void this.modalController.dismiss(null, 'unauthorized');
      return true;
    }

    return false;
  }

  close(): void {
    if (!this.isClaiming) {
      void this.modalController.dismiss();
    }
  }
}