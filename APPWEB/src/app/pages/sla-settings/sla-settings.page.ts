import { Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { Observable, finalize } from 'rxjs';

import { AuthService } from '../../services/auth/auth.service';
import {
  SlaException,
  SlaPolicy,
  SlaPolicySummary,
  SlaSaveResponse,
  SlaService,
} from '../../services/sla/sla.service';
import { TechnicalPriority } from '../../services/ticket/ticket.service';

@Component({
  selector: 'app-sla-settings',
  standalone: false,
  templateUrl: './sla-settings.page.html',
  styleUrls: ['./sla-settings.page.scss'],
})
export class SlaSettingsPage {
  policies: SlaPolicySummary[] = [];
  selectedPolicyId: number | null = null;
  policy: SlaPolicy | null = null;
  draftName = '';
  confirmationDays: number | null = null;

  targets: {
    priority: TechnicalPriority;
    hours: number | null;
  }[] = [];

  weekdays = [
    { weekday: 1, name: 'Lunes', enabled: false, opensAt: '08:30', closesAt: '18:00' },
    { weekday: 2, name: 'Martes', enabled: false, opensAt: '08:30', closesAt: '18:00' },
    { weekday: 3, name: 'Miércoles', enabled: false, opensAt: '08:30', closesAt: '18:00' },
    { weekday: 4, name: 'Jueves', enabled: false, opensAt: '08:30', closesAt: '18:00' },
    { weekday: 5, name: 'Viernes', enabled: false, opensAt: '08:30', closesAt: '17:30' },
    { weekday: 6, name: 'Sábado', enabled: false, opensAt: '08:30', closesAt: '18:00' },
    { weekday: 7, name: 'Domingo', enabled: false, opensAt: '08:30', closesAt: '18:00' },
  ];

  exceptionForm = this.emptyException();

  isEditingException = false;
  isLoading = false;
  isSaving = false;
  isConfirming = false;
  isDateModalOpen = false;
  calendarInitialDate = '';

  errorMessage = '';
  successMessage = '';

  calendarReviewed = false;

  constructor(
    private slaService: SlaService,
    private authService: AuthService,
    private router: Router,
    private alertController: AlertController
  ) { }

  get isBusy(): boolean {
    return this.isLoading || this.isSaving || this.isConfirming;
  }

  get canEdit(): boolean {
    return this.policy?.status === 'Borrador' && !this.isBusy;
  }

  async activatePolicy(): Promise<void> {
    if (!this.canEdit || !this.policy || !this.calendarReviewed) {
      return;
    }

    const policyId = this.policy.id;

    this.isConfirming = true;
    this.clearMessages();

    try {
      const alert = await this.alertController.create({
        header: 'Activar versión SLA',
        message:
          'Se activarán los datos guardados de esta versión. ' +
          'La versión activa anterior quedará archivada. ' +
          'Para realizar cambios posteriores deberás crear otro borrador.',
        buttons: [
          { text: 'Cancelar', role: 'cancel' },
          { text: 'Activar', role: 'confirm' },
        ],
      });

      await alert.present();

      const result = await alert.onDidDismiss();

      this.isConfirming = false;

      if (
        result.role !== 'confirm' ||
        !this.canEdit ||
        this.policy?.id !== policyId ||
        !this.calendarReviewed
      ) {
        return;
      }

      this.isSaving = true;

      this.slaService.activatePolicy(policyId)
        .pipe(finalize(() => {
          this.isSaving = false;
        }))
        .subscribe({
          next: response => {
            if (!response.successful) {
              this.errorMessage =
                'No se pudo confirmar la activación. Recarga las versiones.';
              return;
            }

            this.isSaving = false;
            this.loadVersions(policyId);
          },
          error: error => this.handleError(error),
        });
    } catch {
      this.errorMessage = 'No se pudo abrir la confirmación.';
    } finally {
      this.isConfirming = false;
    }
  }

  ionViewWillEnter(): void {
    if (this.authService.getUser()?.role !== 'administrador') {
      void this.router.navigateByUrl('/home', {
        replaceUrl: true,
      });
      return;
    }

    this.loadVersions();
  }

  loadVersions(preferredId = this.selectedPolicyId): void {
    if (this.isBusy) {
      return;
    }

    this.isLoading = true;
    this.clearMessages();
    this.policy = null;

    this.slaService.listPolicies()
      .pipe(finalize(() => {
        this.isLoading = false;
      }))
      .subscribe({
        next: response => {
          if (!response.successful) {
            this.errorMessage = 'No se pudieron cargar las versiones.';
            return;
          }

          this.policies = response.policies;

          this.selectedPolicyId = this.policies.some(
            item => item.id === preferredId
          )
            ? preferredId
            : this.policies[0]?.id ?? null;

          this.isLoading = false;

          if (this.selectedPolicyId !== null) {
            this.loadPolicy();
          }
        },
        error: error => this.handleError(error),
      });
  }

  selectPolicy(value: unknown): void {
    if (
      this.isBusy ||
      typeof value !== 'number' ||
      !this.policies.some(item => item.id === value)
    ) {
      return;
    }

    this.selectedPolicyId = value;
    this.loadPolicy();
  }

  loadPolicy(): void {
    if (this.isBusy || this.selectedPolicyId === null) {
      return;
    }

    this.isLoading = true;
    this.clearMessages();
    this.policy = null;
    this.draftName = '';
    this.calendarReviewed = false;



    this.slaService.getPolicy(this.selectedPolicyId)
      .pipe(finalize(() => {
        this.isLoading = false;
      }))
      .subscribe({
        next: response => {
          if (!response.successful) {
            this.errorMessage = 'No se pudo cargar la configuración.';
            return;
          }

          this.policy = response.policy;
          this.confirmationDays = response.policy.confirmationDays;
          this.sortExceptions();

          this.targets = response.policy.targets.map(target => ({
            priority: target.priority,
            hours: target.targetMinutes / 60,
          }));

          for (const day of this.weekdays) {
            const saved = response.policy.schedule.find(
              entry => entry.weekday === day.weekday
            );

            day.enabled = !!saved;

            if (saved) {
              day.opensAt = saved.opensAt;
              day.closesAt = saved.closesAt;
            }
          }

          this.resetException();
        },
        error: error => this.handleError(error),
      });
  }

  createDraft(): void {
    if (this.isBusy || !this.policy) {
      return;
    }

    this.clearMessages();

    const name = this.draftName.trim();

    if (!name || name.length > 100) {
      this.errorMessage = 'Ingresa un nombre de hasta 100 caracteres.';
      return;
    }

    this.isSaving = true;

    this.slaService.createDraft(this.policy.id, name)
      .pipe(finalize(() => {
        this.isSaving = false;
      }))
      .subscribe({
        next: response => {
          if (!response.successful || !response.policy?.id) {
            this.errorMessage =
              'No se pudo confirmar la creación. Recarga las versiones antes de repetir.';
            return;
          }

          this.isSaving = false;
          this.loadVersions(response.policy.id);
        },
        error: error => this.handleError(error),
      });
  }

  saveConfirmationDays(): void {
    if (!this.canEdit || !this.policy) {
      return;
    }

    this.clearMessages();

    const days = this.confirmationDays;

    if (
      typeof days !== 'number' ||
      !Number.isInteger(days) ||
      days < 1 ||
      days > 30
    ) {
      this.errorMessage =
        'Ingresa un plazo de 1 a 30 días laborales.';
      return;
    }

    this.save(
      this.slaService.updateConfirmationDays(
        this.policy.id,
        days
      ),
      'Plazo de confirmación guardado.',
      () => {
        this.policy!.confirmationDays = days;
      }
    );
  }

  saveTargets(): void {
    if (!this.canEdit || !this.policy) {
      return;
    }

    this.clearMessages();

    const valid = this.targets.length === 4 &&
      this.targets.every(target => {
        if (
          typeof target.hours !== 'number' ||
          !Number.isFinite(target.hours) ||
          target.hours <= 0
        ) {
          return false;
        }

        const minutes = target.hours * 60;

        return (
          Math.abs(minutes - Math.round(minutes)) < 0.000001 &&
          minutes <= 4294967295
        );
      });

    if (!valid) {
      this.errorMessage =
        'Indica un plazo positivo para cada prioridad, con precisión de minutos.';
      return;
    }

    const targets = this.targets.map(target => ({
      priority: target.priority,
      targetMinutes: Math.round(target.hours! * 60),
    }));

    this.save(
      this.slaService.updateTargets(this.policy.id, targets),
      'Plazos del borrador guardados.',
      () => {
        this.policy!.targets = targets;
      }
    );
  }

  saveSchedule(): void {
    if (!this.canEdit || !this.policy) {
      return;
    }

    this.clearMessages();

    const schedule = this.weekdays
      .filter(day => day.enabled)
      .map(day => ({
        weekday: day.weekday,
        opensAt: day.opensAt,
        closesAt: day.closesAt,
      }));

    if (
      schedule.length === 0 ||
      schedule.some(day =>
        !this.validTime(day.opensAt) ||
        !this.validTime(day.closesAt) ||
        day.opensAt >= day.closesAt
      )
    ) {
      this.errorMessage =
        'Habilita al menos un día y revisa que la salida sea posterior a la entrada.';
      return;
    }

    this.save(
      this.slaService.updateSchedule(this.policy.id, schedule),
      'Horario del borrador guardado.',
      () => {
        this.policy!.schedule = schedule;
      }
    );
  }

  openDateModal(): void {
    if (!this.canEdit || this.isEditingException) {
      return;
    }

    this.calendarInitialDate = this.exceptionForm.date;
    this.isDateModalOpen = true;
  }

  selectExceptionDate(
    value: string | string[] | null | undefined
  ): void {
    if (!this.canEdit || this.isEditingException) {
      return;
    }

    if (typeof value === 'string') {
      const date = value.slice(0, 10);

      if (this.validDate(date)) {
        this.exceptionForm.date = date;
      }
    }
  }

  saveException(): void {
    if (!this.canEdit || !this.policy) {
      return;
    }

    this.clearMessages();

    const form = this.exceptionForm;
    const description = form.description.trim();

    if (
      !this.validDate(form.date) ||
      !description ||
      form.description.length > 200
    ) {
      this.errorMessage = 'Ingresa una fecha válida y una descripción.';
      return;
    }

    if (
      form.isWorkingDay &&
      (
        !this.validTime(form.opensAt) ||
        !this.validTime(form.closesAt) ||
        form.opensAt >= form.closesAt
      )
    ) {
      this.errorMessage = 'Revisa el horario de la jornada especial.';
      return;
    }

    if (
      !this.isEditingException &&
      this.policy.exceptions.some(entry => entry.date === form.date)
    ) {
      this.errorMessage =
        'Esa fecha ya está registrada. Usa su botón Editar.';
      return;
    }

    const exception: SlaException = {
      date: form.date,
      description,
      isWorkingDay: form.isWorkingDay,
      opensAt: form.isWorkingDay ? form.opensAt : null,
      closesAt: form.isWorkingDay ? form.closesAt : null,
    };

    this.save(
      this.slaService.saveException(this.policy.id, exception),
      'Excepción del borrador guardada.',
      () => {
        this.policy!.exceptions = [
          ...this.policy!.exceptions.filter(
            entry => entry.date !== exception.date
          ),
          exception,
        ];

        this.sortExceptions();
        this.resetException();
      }
    );
  }

  editException(exception: SlaException): void {
    if (!this.canEdit) {
      return;
    }

    this.clearMessages();
    this.isEditingException = true;

    this.exceptionForm = {
      date: exception.date,
      description: exception.description,
      isWorkingDay: exception.isWorkingDay,
      opensAt: exception.opensAt ?? '08:30',
      closesAt: exception.closesAt ?? '18:00',
    };
  }

  resetException(): void {
    this.exceptionForm = this.emptyException();
    this.isEditingException = false;
  }

  async deleteException(exception: SlaException): Promise<void> {
    if (!this.canEdit || !this.policy) {
      return;
    }

    this.isConfirming = true;

    try {
      const alert = await this.alertController.create({
        header: 'Eliminar excepción',
        message:
          'Se aplicará nuevamente el horario semanal para esa fecha.',
        buttons: [
          { text: 'Cancelar', role: 'cancel' },
          { text: 'Eliminar', role: 'confirm' },
        ],
      });

      await alert.present();
      const result = await alert.onDidDismiss();

      this.isConfirming = false;

      if (result.role !== 'confirm' || !this.canEdit || !this.policy) {
        return;
      }

      const date = exception.date;

      this.save(
        this.slaService.deleteException(this.policy.id, date),
        'Excepción eliminada. Se aplicará el horario semanal.',
        () => {
          this.policy!.exceptions = this.policy!.exceptions.filter(
            entry => entry.date !== date
          );

          if (this.exceptionForm.date === date) {
            this.resetException();
          }
        }
      );
    } catch {
      this.errorMessage = 'No se pudo abrir la confirmación.';
    } finally {
      this.isConfirming = false;
    }
  }

  private save(
    request: Observable<SlaSaveResponse>,
    message: string,
    onSaved: () => void
  ): void {
    this.isSaving = true;
    this.clearMessages();

    request
      .pipe(finalize(() => {
        this.isSaving = false;
      }))
      .subscribe({
        next: response => {
          if (!response.successful) {
            this.errorMessage = 'No se pudo confirmar el guardado.';
            return;
          }

          onSaved();
          this.successMessage = message;
        },
        error: error => this.handleError(error),
      });
  }

  private emptyException() {
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: 'America/Santiago',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());

    const part = (type: string) =>
      parts.find(item => item.type === type)!.value;

    return {
      date: `${part('year')}-${part('month')}-${part('day')}`,
      description: '',
      isWorkingDay: false,
      opensAt: '08:30',
      closesAt: '18:00',
    };
  }

  private validTime(value: string): boolean {
    return (
      typeof value === 'string' &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
    );
  }

  private validDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }

    const year = Number(value.slice(0, 4));

    if (year < 1000 || year > 9999) {
      return false;
    }

    const date = new Date(`${value}T00:00:00Z`);

    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }

  private sortExceptions(): void {
    this.policy?.exceptions.sort(
      (a, b) => a.date.localeCompare(b.date)
    );
  }

  private clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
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
          'Solo el administrador puede configurar el SLA.';
        return;
      }

      if (error.status === 409) {
        this.errorMessage =
          'La versión ya no permite cambios. Vuelve a cargarla.';
        return;
      }

      if (error.status === 404) {
        this.errorMessage =
          'No se encontró el registro. Recarga las versiones.';
        return;
      }

      if (error.status === 400) {
        this.errorMessage = 'Revisa los valores ingresados.';
        return;
      }
    }

    this.errorMessage =
      'No se pudo confirmar la operación. Recarga para comprobar los datos antes de repetir.';
  }
}