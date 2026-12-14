import {
  Component,
  Input,
  OnDestroy,
  OnInit,
} from '@angular/core';

import { HttpErrorResponse } from '@angular/common/http';

import {
  AlertController,
  ModalController,
} from '@ionic/angular';

import {
  Observable,
  Subject,
  Subscription,
  finalize,
  interval,
  takeUntil,
} from 'rxjs';

import {
  TechnicalPriority,
  TicketAssignee,
  TicketAttachment,
  TicketComment,
  CommentVisibility,
  TicketDetail,
  TicketHistoryItem,
  TicketService,
  TicketStatus,
} from '../../../services/ticket/ticket.service';

import {
  AuthService,
} from '../../../services/auth/auth.service';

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
  selectedTab: 'detail' | 'management' | 'comments' | 'history' = 'detail';
  selectedPriority: TechnicalPriority | null = null;
  selectedAssignee: number | null = null;
  solution = '';

  readonly priorities: TechnicalPriority[] = [
    'Baja',
    'Media',
    'Alta',
    'Crítica',
  ];

  isLoading = false;
  isLoadingAssignees = false;
  isSaving = false;
  showReopenForm = false;
  reopenReason = '';
  comments: TicketComment[] = [];
  commentVisibility: CommentVisibility = 'Publico';
  commentDrafts: Record<CommentVisibility, string> = {
    Publico: '',
    Interno: '',
  };
  canComment = false;
  canCreateInternal = false;
  isLoadingComments = false;
  isSendingComment = false;
  commentsLoaded = false;
  commentsError = '';
  commentSuccess = '';
  private commentsTimer?: Subscription;
  private commentsRequest?: Subscription;
  ticketAttachments: TicketAttachment[] = [];

  commentAttachments: Record<string, TicketAttachment[]> = {};

  commentFiles: Record<CommentVisibility, File[]> = {
    Publico: [],
    Interno: [],
  };

  attachmentsError = '';

  private attachmentsRequest?: Subscription;
  errorMessage = '';
  assigneesError = '';
  successMessage = '';
  private destroyed$ = new Subject<void>();

  constructor(
    private ticketService: TicketService,
    private authService: AuthService,
    private modalController: ModalController,
    private alertController: AlertController
  ) { }

  ngOnInit(): void {
    this.loadDetail();
    if (this.isAdministrator) {
      this.loadAssignees();
    }
  }

  ngOnDestroy(): void {
    this.stopCommentsRefresh();
    this.clearAttachments();
    this.destroyed$.next();
    this.destroyed$.complete();
  }
  /* ==========================================
     PERMISOS
  ========================================== */

  get isAdministrator(): boolean {
    return this.authService.getUser()?.role === 'administrador';
  }

  get isResponsible(): boolean {
    const user = this.authService.getUser();
    return (
      !!user &&
      user.role === 'analista' &&
      !!this.ticket &&
      this.ticket.assignedTo === user.id
    );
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

  get canStart(): boolean {
    return (
      !!this.ticket &&
      this.ticket.status === 'Abierto' &&
      this.ticket.assignedTo !== null &&
      (this.isResponsible || this.isAdministrator)
    );
  }

  get canResolve(): boolean {
    return (
      !!this.ticket &&
      this.ticket.status === 'En Proceso' &&
      this.ticket.assignedTo !== null &&
      (this.isResponsible || this.isAdministrator)
    );
  }

  get canCloseTicket(): boolean {
    return (
      this.isAdministrator &&
      this.ticket?.status === 'Resuelto'
    );
  }

  get hasAssignmentChanges(): boolean {
    return !!this.ticket && (
      this.selectedAssignee !== this.ticket.assignedTo ||
      this.selectedPriority !== this.ticket.technicalPriority
    );
  }

  get isRequester(): boolean {
    return this.authService.getUser()?.role === 'usuario';
  }

  get canViewComments(): boolean {
    return (
      !!this.ticket &&
      (
        this.isRequester ||
        this.isAdministrator ||
        this.isResponsible
      )
    );
  }

  get canRespondResolution(): boolean {
    return (
      this.isRequester &&
      this.ticket?.status === 'Resuelto' &&
      !!this.ticket.resolvedAt
    );
  }

  /* ==========================================
     DETALLE
  ========================================== */

  loadDetail(): void {
    if (this.isLoading || this.isSaving) {
      return;
    }

    this.isLoading = true;
    this.ticket = null;
    this.attachmentsRequest?.unsubscribe();
    this.ticketAttachments = [];
    this.commentAttachments = {};
    this.attachmentsError = '';


    this.ticketService.getDetail(this.ticketId)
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
          this.loadAttachments();
        },

        error: (error: unknown) => {
          if (this.handleUnauthorized(error)) {
            return;
          }
          this.errorMessage =
            error instanceof HttpErrorResponse &&
              error.status === 404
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

  /* ==========================================
     RESPONSABLES
  ========================================== */

  loadAssignees(): void {
    if (!this.isAdministrator || this.isLoadingAssignees) {
      return;
    }
    this.isLoadingAssignees = true;
    this.assigneesError = '';
    this.assignees = [];
    this.ticketService.getAssignees()
      .pipe(
        takeUntil(this.destroyed$),
        finalize(() => {
          this.isLoadingAssignees = false;
        })
      )
      .subscribe({
        next: response => {
          if (!response.successful) {
            this.assigneesError =
              'No se pudieron cargar los responsables.';
            return;
          }
          this.assignees = response.assignees;
        },
        error: (error: unknown) => {
          if (!this.handleUnauthorized(error)) {
            this.assigneesError =
              'No se pudieron cargar los responsables.';
          }
        },
      });
  }

  /* ==========================================
     TOMAR Y ASIGNAR
  ========================================== */

  claimTicket(): void {
    if (!this.canClaim || !this.selectedPriority) {
      return;
    }

    this.saveOperation(
      this.ticketService.claim(
        this.ticketId,
        this.selectedPriority
      ),
      'Ticket asignado correctamente. La atención ha comenzado.'
    );
  }

  assignTicket(): void {
    if (
      !this.canAssign ||
      !this.selectedPriority ||
      !this.selectedAssignee ||
      !this.hasAssignmentChanges ||
      this.isLoadingAssignees ||
      !this.assignees.some(
        person => person.id === this.selectedAssignee
      )
    ) {
      return;
    }

    this.saveOperation(
      this.ticketService.assign(
        this.ticketId,
        this.selectedAssignee,
        this.selectedPriority
      ),
      'Responsable y prioridad actualizados.'
    );
  }

  /* ==========================================
     ESTADOS
  ========================================== */

  startTicket(): void {
    if (!this.canStart) {
      return;
    }
    this.updateStatus(
      'En Proceso',
      'Atención iniciada correctamente.'
    );
  }

  resolveTicket(): void {
    if (!this.canResolve) {
      return;
    }
    const solution = this.solution.trim();
    if (!solution || solution.length > 5000) {
      this.errorMessage =
        'Debes ingresar una solución válida.';
      return;
    }

    this.updateStatus(
      'Resuelto',
      'Ticket resuelto correctamente.',
      solution
    );
  }

  /* ==========================================
   CONFIRMACIÓN DEL SOLICITANTE
========================================== */

  async confirmResolution(): Promise<void> {

    if (
      !this.canRespondResolution ||
      this.isSaving ||
      this.isLoading ||
      !this.ticket?.resolvedAt
    ) {
      return;
    }

    const resolvedAt = this.ticket.resolvedAt;

    const alert = await this.alertController.create({
      header: 'Confirmar solución',

      message:
        '¿Confirmas que tu problema ha sido solucionado? ' +
        'La solicitud se cerrará definitivamente.',

      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel',
        },
        {
          text: 'Confirmar solución',
          role: 'confirm',
        },
      ],
    });

    await alert.present();

    const result = await alert.onDidDismiss();

    if (
      result.role !== 'confirm' ||
      !this.canRespondResolution ||
      this.ticket?.resolvedAt !== resolvedAt
    ) {
      return;
    }

    this.saveOperation(
      this.ticketService.confirmResolution(
        this.ticketId,
        resolvedAt
      ),
      'Solución confirmada. La solicitud ha sido cerrada.'
    );
  }

  /* ==========================================
     REAPERTURA DE SOLICITUD
  ========================================== */

  openReopenForm(): void {

    if (
      !this.canRespondResolution ||
      this.isSaving ||
      this.isLoading
    ) {
      return;
    }

    this.showReopenForm = true;
    this.reopenReason = '';
    this.errorMessage = '';
    this.successMessage = '';
  }

  cancelReopen(): void {

    if (this.isSaving) {
      return;
    }

    this.showReopenForm = false;
    this.reopenReason = '';
    this.errorMessage = '';
  }

  async reopenRequest(): Promise<void> {

    if (
      !this.canRespondResolution ||
      this.isSaving ||
      this.isLoading ||
      !this.ticket?.resolvedAt
    ) {
      return;
    }

    const reason = this.reopenReason.trim();

    if (!reason || reason.length > 5000) {
      this.errorMessage =
        'Ingresa un motivo válido de hasta 5000 caracteres.';
      return;
    }

    const resolvedAt = this.ticket.resolvedAt;

    const alert = await this.alertController.create({
      header: 'Solicitar nueva revisión',

      message:
        'La solicitud volverá al equipo TI para que ' +
        'revise nuevamente el problema informado.',

      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel',
        },
        {
          text: 'Solicitar revisión',
          role: 'confirm',
        },
      ],
    });

    await alert.present();

    const result = await alert.onDidDismiss();

    if (
      result.role !== 'confirm' ||
      !this.canRespondResolution ||
      this.ticket?.resolvedAt !== resolvedAt
    ) {
      return;
    }

    this.saveOperation(
      this.ticketService.reopenRequest(
        this.ticketId,
        resolvedAt,
        reason
      ),
      'Solicitud reabierta. El equipo TI revisará nuevamente tu problema.'
    );
  }

  async confirmCloseTicket(): Promise<void> {
    if (!this.canCloseTicket || this.isSaving) {
      return;
    }
    const alert = await this.alertController.create({
      header: 'Cerrar ticket',
      message:
        '¿Confirmas el cierre definitivo del ticket? ' +
        'Esta acción impedirá nuevas modificaciones.',
      buttons: [
        {
          text: 'Cancelar',
          role: 'cancel',
        },
        {
          text: 'Cerrar ticket',
          role: 'confirm',
        },
      ],
    });

    await alert.present();
    const result = await alert.onDidDismiss();
    if (result.role === 'confirm' && this.canCloseTicket) {
      this.updateStatus(
        'Cerrado',
        'Ticket cerrado correctamente.'
      );
    }
  }

  private updateStatus(
    status: Exclude<TicketStatus, 'Abierto'>,
    message: string,
    solution?: string
  ): void {
    this.saveOperation(
      this.ticketService.changeStatus(
        this.ticketId,
        status,
        solution
      ),
      message
    );
  }

  /* ==========================================
     GUARDAR OPERACIONES
  ========================================== */

  private saveOperation(
    request: Observable<{ successful: boolean }>,
    message: string
  ): void {
    if (this.isSaving || this.isLoading) {
      return;
    }
    this.isSaving = true;
    this.errorMessage = '';
    this.successMessage = '';
    request.pipe(
      takeUntil(this.destroyed$),
      finalize(() => {
        this.isSaving = false;
      })
    )
      .subscribe({
        next: response => {
          this.isSaving = false;
          if (response.successful) {
            this.successMessage = message;
            this.solution = '';
            this.reopenReason = '';
            this.showReopenForm = false;
            this.selectedTab = 'detail';
          }
          else {
            this.errorMessage =
              'No se pudo confirmar la operación.';
          }
          this.loadDetail();
        },
        error: (error: unknown) => {
          this.isSaving = false;
          if (this.handleUnauthorized(error)) {
            return;
          }
          if (error instanceof HttpErrorResponse) {
            if ([400, 403, 404, 409].includes(error.status)) {
              this.errorMessage =
                error.error?.message ||
                'No se pudo realizar la operación.';
              if (error.status !== 400) {
                this.loadDetail();
              }
              return;
            }
          }

          this.errorMessage =
            'No se pudo confirmar la operación. ' +
            'Revisa el estado actualizado antes de repetirla.';

          this.loadDetail();
        },
      });
  }

  /* ==========================================
   COMENTARIOS
========================================== */

  onTabChange(value: unknown): void {

    this.stopCommentsRefresh();

    if (value !== 'comments') {
      return;
    }

    if (!this.canViewComments) {
      this.selectedTab = 'detail';
      return;
    }

    this.commentSuccess = '';
    this.commentsLoaded = false;
    this.comments = [];
    this.canComment = false;
    this.canCreateInternal = false;

    this.loadComments();

    this.commentsTimer = interval(15000)
      .pipe(takeUntil(this.destroyed$))
      .subscribe(() => {
        if (
          this.selectedTab === 'comments' &&
          !this.isSendingComment &&
          !this.isLoadingComments
        ) {
          this.loadComments(true);
        }
      });
  }

  private stopCommentsRefresh(): void {
    this.commentsTimer?.unsubscribe();
    this.commentsRequest?.unsubscribe();

    this.commentsTimer = undefined;
    this.commentsRequest = undefined;
  }

  /* Obtener archivos adjuntos */

  private loadAttachments(): void {

    if (!this.canViewComments) {
      this.clearAttachments();
      return;
    }

    this.attachmentsRequest?.unsubscribe();

    this.attachmentsError = '';

    this.attachmentsRequest = this.ticketService
      .getAttachments(this.ticketId)
      .pipe(
        takeUntil(this.destroyed$)
      )
      .subscribe({
        next: response => {

          if (
            !response.successful ||
            !Array.isArray(response.attachments)
          ) {
            this.ticketAttachments = [];
            this.commentAttachments = {};

            this.attachmentsError =
              'No se pudieron obtener los archivos adjuntos.';
            return;
          }

          const ticketFiles: TicketAttachment[] = [];

          const commentFiles:
            Record<string, TicketAttachment[]> = {};

          for (const file of response.attachments) {

            if (file.commentId === null) {
              ticketFiles.push(file);
              continue;
            }

            if (!commentFiles[file.commentId]) {
              commentFiles[file.commentId] = [];
            }

            commentFiles[file.commentId].push(file);
          }

          this.ticketAttachments = ticketFiles;
          this.commentAttachments = commentFiles;
        },

        error: (error: unknown) => {

          this.ticketAttachments = [];
          this.commentAttachments = {};

          if (this.handleUnauthorized(error)) {
            return;
          }

          if (
            error instanceof HttpErrorResponse &&
            (error.status === 403 || error.status === 404)
          ) {
            this.clearAttachments();
            this.attachmentsError =
              'Los archivos no están disponibles.';
            return;
          }

          this.attachmentsError =
            'No se pudieron cargar los archivos adjuntos.';
        },
      });
  }

  /* Limpiar archivos adjuntos */

  private clearAttachments(): void {

    this.attachmentsRequest?.unsubscribe();

    this.attachmentsRequest = undefined;

    this.ticketAttachments = [];
    this.commentAttachments = {};

    this.commentFiles = {
      Publico: [],
      Interno: [],
    };

    this.attachmentsError = '';
  }

  loadComments(silent = false): void {

    if (
      !this.canViewComments ||
      this.isLoadingComments ||
      this.isSendingComment
    ) {
      return;
    }

    this.isLoadingComments = true;

    if (!silent) {
      this.commentsError = '';
    }

    this.commentsRequest = this.ticketService
      .getComments(this.ticketId)
      .pipe(
        takeUntil(this.destroyed$),
        finalize(() => {
          this.isLoadingComments = false;
        })
      )
      .subscribe({
        next: response => {

          if (!response.successful) {
            this.commentsError =
              'No se pudieron cargar los comentarios.';
            return;
          }

          this.comments = response.comments;
          this.canComment = response.canComment;
          this.canCreateInternal = response.canCreateInternal;
          this.commentsLoaded = true;
          this.commentsError = '';

          if (!this.canCreateInternal) {
            this.commentVisibility = 'Publico';
            this.commentFiles.Interno = [];
          }

          this.loadAttachments();
        },

        error: (error: unknown) => {
          this.handleCommentsError(error);
        },
      });
  }

  changeCommentVisibility(value: unknown): void {

    if (
      this.isSendingComment ||
      !this.canCreateInternal
    ) {
      return;
    }

    if (value !== 'Publico' && value !== 'Interno') {
      return;
    }

    this.commentVisibility = value;
    this.commentSuccess = '';
    this.commentsError = '';
  }

  sendComment(): void {

    if (
      !this.canComment ||
      this.isSendingComment ||
      this.isLoadingComments
    ) {
      return;
    }

    const visibility = this.commentVisibility;

    const message =
      this.commentDrafts[visibility].trim();

    if (!message || message.length > 5000) {
      this.commentsError =
        'Ingresa un comentario de hasta 5000 caracteres.';
      return;
    }

    if (
      visibility === 'Interno' &&
      !this.canCreateInternal
    ) {
      return;
    }

    this.isSendingComment = true;
    this.commentsError = '';
    this.commentSuccess = '';

    this.ticketService.createComment(
      this.ticketId,
      message,
      visibility,
      this.commentFiles[visibility]
    )
      .pipe(
        takeUntil(this.destroyed$),
        finalize(() => {
          this.isSendingComment = false;
        })
      )
      .subscribe({
        next: response => {

          this.isSendingComment = false;

          if (!response.successful) {
            this.commentsError =
              'No se pudo publicar el comentario.';
            return;
          }

          this.commentDrafts[visibility] = '';
          this.commentFiles[visibility] = [];
          this.commentSuccess = response.message;

          this.loadComments(true);
        },

        error: (error: unknown) => {
          this.isSendingComment = false;
          this.handleCommentsError(error);

          if (
            error instanceof HttpErrorResponse &&
            error.status === 409
          ) {
            this.loadComments(true);
          }
        },
      });
  }

  private handleCommentsError(error: unknown): void {

    if (this.handleUnauthorized(error)) {
      return;
    }

    if (error instanceof HttpErrorResponse) {

      if (error.status === 403 || error.status === 404) {
        this.comments = [];
        this.canComment = false;
        this.canCreateInternal = false;
        this.commentsLoaded = false;

        this.commentDrafts = {
          Publico: '',
          Interno: '',
        };
        this.clearAttachments();
        this.stopCommentsRefresh();

        this.commentsError =
          'No tienes acceso a esta conversación.';
        return;
      }

      if (error.status === 400 || error.status === 409) {
        this.commentsError =
          error.error?.message ||
          'No se pudo realizar la operación.';
        return;
      }
    }

    this.commentsError =
      'No se pudo actualizar la conversación. Inténtalo nuevamente.';
  }

  trackComment(
    _index: number,
    comment: TicketComment
  ): string {
    return comment.id;
  }

  /* ==========================================
     HISTORIAL
  ========================================== */

  getEventTitle(event: TicketHistoryItem): string {
    if (event.eventType === 'creation') {
      return 'Ticket creado';
    }
    if (event.eventType === 'assignment') {
      if (!event.previousAssignedName) {
        return 'Ticket asignado';
      }
      if (
        event.previousAssignedName !== event.newAssignedName &&
        event.previousPriority !== event.newPriority
      ) {
        return 'Reasignación y cambio de prioridad';
      }
      if (event.previousAssignedName !== event.newAssignedName) {
        return 'Ticket reasignado';
      }
      if (event.previousPriority !== event.newPriority) {
        return 'Prioridad técnica actualizada';
      }
      return 'Asignación actualizada';
    }

    switch (event.newStatus) {
      case 'En Proceso':
        return event.previousStatus === 'Resuelto'
          ? 'Solicitud reabierta'
          : 'Atención iniciada';

      case 'Resuelto':
        return 'Ticket resuelto';

      case 'Cerrado':
        return 'Ticket cerrado';

      default:
        return 'Estado actualizado';
    }
  }

  trackHistory(
    _index: number,
    event: TicketHistoryItem
  ): string {
    return `${event.eventType}-${event.eventId}`;
  }

  /* ==========================================
     SESIÓN Y MODAL
  ========================================== */

  private handleUnauthorized(error: unknown): boolean {
    if (
      error instanceof HttpErrorResponse &&
      error.status === 401
    ) {
      void this.modalController.dismiss(
        null,
        'unauthorized'
      );
      return true;
    }
    return false;
  }

  close(): void {
    if (!this.isSaving && !this.isSendingComment) {
      void this.modalController.dismiss();
    }
  }
}