import {
    Component,
    Input,
    OnDestroy,
    OnInit,
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { HttpErrorResponse } from '@angular/common/http';

import {
    IonicModule,
    ModalController,
} from '@ionic/angular';

import {
    Subject,
    Subscription,
    finalize,
    interval,
    takeUntil,
} from 'rxjs';

import {
    AuthService,
    UserRole,
} from '../../services/auth/auth.service';

import {
    DashboardService,
    DashboardData,
    DashboardFilters,
    DashboardOptions,
    DashboardArea,
    DashboardInterval,
    DashboardPriority,
} from '../../services/dashboard/dashboard.service';

import {
    TicketService,
    TicketListItem,
} from '../../services/ticket/ticket.service';

import {
    DashboardCardComponent,
    DashboardCardColor,
} from '../dashboard-card/dashboard-card.component';

import {
    DashboardChartComponent,
    DashboardChartSeries,
} from '../dashboard-chart/dashboard-chart.component';

import {
    TicketDetailModule,
} from '../../pages/ticket-list/ticket-detail/ticket-detail.module';

import {
    TicketDetailComponent,
} from '../../pages/ticket-list/ticket-detail/ticket-detail.component';

import { SlaDatePipe } from '../../pipes/sla-date.pipe';

type DashboardIndicator =
    | 'overdue'
    | 'dueToday'
    | 'unassigned'
    | 'assignedOpen'
    | 'open'
    | 'inProgress'
    | 'resolved'
    | 'closed';

interface IndicatorCard {
    key: DashboardIndicator;
    title: string;
    color: DashboardCardColor;
    warning: boolean;
}

interface DashboardTableRow {
    id: number;
    code: string;
    company: string;
    priority: string;
    responsible: string;
    status: string;
    slaDueAt: string | null;
    alert?: string;
}

interface ActiveDashboardFilter {
    key: keyof DashboardFilters | 'period';
    label: string;
    value: string;
}

@Component({
    selector: 'app-dashboard',
    templateUrl: './dashboard.component.html',
    styleUrls: ['./dashboard.component.scss'],
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        IonicModule,
        DashboardCardComponent,
        DashboardChartComponent,
        TicketDetailModule,
        SlaDatePipe,
    ],
})
export class DashboardComponent
    implements OnInit, OnDestroy {

    @Input() role!: UserRole;


    appliedPeriod = 'all';

    readonly statusLabels = [
        'Abiertos',
        'En proceso',
        'Resueltos',
        'Cerrados',
    ];

    readonly statusColors = [
        '#176da1',
        '#e5b63c',
        '#7453b8',
        '#269568',
    ];

    statusValues: number[] = [];

    dashboard: DashboardData | null = null;

    options: DashboardOptions = {
        companies: [],
        areas: [],
        categories: [],
        assignees: [],
    };

    filters: DashboardFilters = {
        interval: 'month',
    };

    appliedFilters: DashboardFilters = {
        interval: 'month',
    };

    period = 'all';

    showFilters = false;

    isLoading = false;
    isRefreshing = false;
    isLoadingOptions = false;
    isLoadingTickets = false;
    isDetailOpen = false;

    errorMessage = '';
    filterError = '';
    optionsError = '';
    ticketsError = '';

    selectedIndicator: DashboardIndicator | null = null;

    selectedTickets: DashboardTableRow[] = [];

    readonly priorities: DashboardPriority[] = [
        'Crítica',
        'Alta',
        'Media',
        'Baja',
        'Sin evaluar',
    ];

    readonly cards: IndicatorCard[] = [
        {
            key: 'overdue',
            title: 'Tickets vencidos',
            color: 'red',
            warning: true,
        },
        {
            key: 'dueToday',
            title: 'Vencen hoy',
            color: 'orange',
            warning: true,
        },
        {
            key: 'unassigned',
            title: 'Tickets disponibles',
            color: 'gray',
            warning: false,
        },
        {
            key: 'assignedOpen',
            title: 'Abiertos asignados',
            color: 'blue',
            warning: false,
        },
        {
            key: 'open',
            title: 'Tickets abiertos',
            color: 'blue',
            warning: false,
        },
        {
            key: 'inProgress',
            title: 'En proceso',
            color: 'yellow',
            warning: false,
        },
        {
            key: 'resolved',
            title: 'Pendientes de confirmación',
            color: 'purple',
            warning: false,
        },
        {
            key: 'closed',
            title: 'Tickets cerrados',
            color: 'green',
            warning: false,
        },
    ];

    /* Obtener indicadores según el perfil del usuario */

    get visibleCards(): IndicatorCard[] {

        return this.cards.filter(card => {

            if (this.role === 'usuario') {

                return card.key !== 'unassigned' &&
                    card.key !== 'assignedOpen';
            }

            return card.key !== 'open';
        });
    }

    /* Obtener el valor correspondiente a cada indicador */

    getIndicatorValue(
        key: DashboardIndicator
    ): number | null {

        if (!this.dashboard) {
            return null;
        }

        if (
            key === 'unassigned' &&
            this.role === 'analista'
        ) {
            return this.dashboard.availableTickets ?? null;
        }

        return this.dashboard.summary[key];
    }

    readonly companyColors = [
        '#176da1',
        '#7453b8',
    ];

    readonly slaColors = [
        '#269568',
        '#d94b60',
    ];

    readonly priorityColors = [
        '#d94b60',
        '#e58a32',
        '#e5b63c',
        '#269568',
        '#98aabd',
    ];

    readonly categoryColors = [
        '#176da1',
    ];

    readonly assigneeColors = [
        '#7453b8',
    ];

    readonly slaLabels = [
        'Cumplido',
        'Incumplido',
    ];

    companyLabels: string[] = [];
    companyValues: number[] = [];

    categoryLabels: string[] = [];
    categoryValues: number[] = [];

    priorityLabels: string[] = [];
    priorityValues: number[] = [];

    assigneeLabels: string[] = [];
    assigneeValues: number[] = [];

    slaValues: number[] = [];

    evolutionLabels: string[] = [];
    evolutionSeries: DashboardChartSeries[] = [];

    private destroyed$ = new Subject<void>();

    private dashboardRequest?: Subscription;
    private ticketsRequest?: Subscription;

    constructor(
        private dashboardService: DashboardService,
        private ticketService: TicketService,
        private authService: AuthService,
        private modalController: ModalController,
        private router: Router
    ) { }

    ngOnInit(): void {

        this.loadOptions();

        this.loadDashboard();

        interval(60000)
            .pipe(takeUntil(this.destroyed$))
            .subscribe(() => {

                if (
                    !document.hidden &&
                    !this.isDetailOpen &&
                    !this.isRefreshing &&
                    !this.isLoading &&
                    !this.isLoadingTickets
                ) {
                    this.loadDashboard(true);
                }
            });
    }

    ngOnDestroy(): void {

        this.destroyed$.next();
        this.destroyed$.complete();

        this.dashboardRequest?.unsubscribe();
        this.ticketsRequest?.unsubscribe();
    }

    /* Obtener título según el perfil */

    get dashboardTitle(): string {

        switch (this.role) {

            case 'administrador':
                return 'Dashboard de gestión';

            case 'analista':
                return 'Mi panel de atención';

            default:
                return 'Mi panel de solicitudes';
        }
    }

    /* Obtener áreas disponibles para la empresa */

    get availableAreas(): DashboardArea[] {

        const areas = this.filters.companyId
            ? this.options.areas.filter(
                area =>
                    area.companyId === this.filters.companyId
            )
            : this.options.areas;

        return Array.from(
            new Map(
                areas.map(area => [area.id, area])
            ).values()
        );
    }

    /* Obtener el título del listado seleccionado */

    get tableTitle(): string {

        if (!this.selectedIndicator) {
            return 'Solicitudes que requieren atención';
        }

        return this.cards.find(
            card => card.key === this.selectedIndicator
        )?.title ?? 'Solicitudes';
    }

    /* Obtener solicitudes disponibles para la tabla */

    get tableRows(): DashboardTableRow[] {

        if (this.selectedIndicator) {
            return this.selectedTickets;
        }

        return this.dashboard?.attention ?? [];
    }

    /* Formatear indicadores numéricos */

    formatNumber(value: number | null): string {

        if (value === null) {
            return 'Sin datos';
        }

        return new Intl.NumberFormat('es-CL', {
            maximumFractionDigits: 2,
        }).format(value);
    }

    /* Obtener porcentaje de cumplimiento */

    get slaPercentage(): string {

        const value = this.dashboard?.summary.slaCompliance;

        if (value === undefined || value === null) {
            return 'Sin datos';
        }

        return `${this.formatNumber(value)} %`;
    }

    /* Convertir el tiempo promedio a días y horas */

    get mttrEquivalent(): string {

        const hours = this.dashboard?.summary.mttrHours;

        if (hours === null || hours === undefined) {
            return '';
        }

        const totalMinutes = Math.round(hours * 60);

        const days = Math.floor(totalMinutes / 1440);

        const remainingHours = Math.floor(
            (totalMinutes % 1440) / 60
        );

        const minutes = totalMinutes % 60;

        const parts: string[] = [];

        if (days > 0) {
            parts.push(
                `${days} ${days === 1 ? 'día' : 'días'}`
            );
        }

        if (remainingHours > 0) {
            parts.push(
                `${remainingHours} ${remainingHours === 1 ? 'hora' : 'horas'}`
            );
        }

        if (days === 0 && minutes > 0) {
            parts.push(
                `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`
            );
        }

        if (parts.length === 0) {
            return 'Menos de un minuto';
        }

        return `≈ ${parts.join(' y ')}`;
    }

    /* Obtener opciones de filtrado */

    loadOptions(): void {

        this.isLoadingOptions = true;
        this.optionsError = '';

        this.dashboardService.getOptions()
            .pipe(
                takeUntil(this.destroyed$),
                finalize(() => {
                    this.isLoadingOptions = false;
                })
            )
            .subscribe({

                next: response => {

                    if (!response.successful) {
                        this.optionsError =
                            'No se pudieron obtener los filtros.';
                        return;
                    }

                    this.options = response.options;
                },

                error: error => {

                    if (this.handleUnauthorized(error)) {
                        return;
                    }

                    this.optionsError =
                        'No se pudieron cargar los filtros.';
                },
            });
    }

    /* Obtener indicadores del dashboard */

    loadDashboard(silent = false): void {

        this.dashboardRequest?.unsubscribe();

        this.isLoading = !silent && !this.dashboard;

        this.isRefreshing = true;

        this.errorMessage = '';

        this.dashboardRequest = this.dashboardService
            .getDashboard(this.appliedFilters)
            .pipe(
                takeUntil(this.destroyed$),
                finalize(() => {
                    this.isLoading = false;
                    this.isRefreshing = false;
                })
            )
            .subscribe({

                next: response => {

                    if (
                        !response.successful ||
                        response.role !== this.role
                    ) {
                        this.errorMessage =
                            'No se pudieron obtener los indicadores.';
                        return;
                    }

                    this.dashboard = response.dashboard;


                    this.prepareCharts();

                    if (this.selectedIndicator) {
                        this.loadSelectedTickets();
                    }
                },

                error: error => {

                    if (this.handleUnauthorized(error)) {
                        return;
                    }

                    this.errorMessage =
                        'No se pudo actualizar el dashboard.';
                },
            });
    }

    /* Preparar información para los gráficos */

    private prepareCharts(): void {

        if (!this.dashboard) {
            return;
        }

        const data = this.dashboard;
        this.statusValues = [
            data.summary.open,
            data.summary.inProgress,
            data.summary.resolved,
            data.summary.closed,
        ];

        this.companyLabels = data.companies.map(
            item => item.name
        );

        this.companyValues = data.companies.map(
            item => item.total
        );

        this.categoryLabels = data.categories.map(
            item => item.name
        );

        this.categoryValues = data.categories.map(
            item => item.total
        );

        this.priorityLabels = data.priorities.map(
            item => item.name
        );

        this.priorityValues = data.priorities.map(
            item => item.total
        );

        this.assigneeLabels = data.assignees.map(
            item => item.name
        );

        this.assigneeValues = data.assignees.map(
            item => item.total
        );

        this.slaValues = [
            data.sla.compliant,
            data.sla.breached,
        ];

        this.evolutionLabels = data.evolution.map(
            item => this.formatPeriod(item.period)
        );

        this.evolutionSeries = [
            {
                label: 'Creados',
                color: '#176da1',
                data: data.evolution.map(
                    item => item.created
                ),
            },
            {
                label: 'Resueltos',
                color: '#269568',
                data: data.evolution.map(
                    item => item.resolved
                ),
            },
            {
                label: 'Cerrados',
                color: '#7453b8',
                data: data.evolution.map(
                    item => item.closed
                ),
            },
        ];
    }

    /* Formatear períodos del gráfico histórico */

    private formatPeriod(value: string): string {

        const parts = value.split('-');

        if (parts.length === 3) {
            return `${parts[2]}-${parts[1]}-${parts[0]}`;
        }

        const date = new Date(
            Number(parts[0]),
            Number(parts[1]) - 1,
            1
        );

        return new Intl.DateTimeFormat('es-CL', {
            month: 'short',
            year: 'numeric',
        }).format(date);
    }

    /* Cambiar agrupación histórica */

    changeInterval(value: DashboardInterval): void {

        if (
            this.appliedFilters.interval === value ||
            this.isRefreshing
        ) {
            return;
        }

        this.filters.interval = value;

        this.appliedFilters = {
            ...this.appliedFilters,
            interval: value,
        };

        this.loadDashboard();
    }

    /* Obtener la fecha actual de Santiago */

    private getToday(): string {

        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'America/Santiago',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).formatToParts(new Date());

        const value = (type: string) =>
            parts.find(part => part.type === type)?.value;

        return `${value('year')}-${value('month')}-${value('day')}`;
    }

    /* Cambiar período de consulta */

    changePeriod(): void {

        this.filterError = '';

        if (this.period === 'custom') {
            return;
        }

        if (this.period === 'all') {
            delete this.filters.from;
            delete this.filters.to;
            return;
        }

        const today = this.getToday();

        const date = new Date(`${today}T00:00:00Z`);

        const days = this.period === '7'
            ? 6
            : this.period === '30'
                ? 29
                : 0;

        date.setUTCDate(
            date.getUTCDate() - days
        );

        this.filters.from = date.toISOString().slice(0, 10);
        this.filters.to = today;
    }

    /* Actualizar áreas al cambiar la empresa */

    changeCompany(): void {
        delete this.filters.areaId;
    }

    /* Obtener filtros aplicados al dashboard */

    get activeFilters(): ActiveDashboardFilter[] {

        const active: ActiveDashboardFilter[] = [];

        const filters = this.appliedFilters;

        if (filters.from && filters.to) {

            const from = filters.from
                .split('-')
                .reverse()
                .join('-');

            const to = filters.to
                .split('-')
                .reverse()
                .join('-');

            const periods: Record<string, string> = {
                today: 'Hoy',
                '7': 'Últimos 7 días',
                '30': 'Últimos 30 días',
            };

            active.push({
                key: 'period',
                label: 'Período',
                value: periods[this.appliedPeriod] ??
                    `${from} al ${to}`,
            });
        }

        if (filters.companyId !== undefined) {

            const company = this.options.companies.find(
                item => item.id === filters.companyId
            );

            active.push({
                key: 'companyId',
                label: 'Empresa',
                value: company?.name ??
                    String(filters.companyId),
            });
        }

        if (filters.areaId !== undefined) {

            const area = this.options.areas.find(
                item =>
                    item.id === filters.areaId &&
                    (
                        filters.companyId === undefined ||
                        item.companyId === filters.companyId
                    )
            );

            active.push({
                key: 'areaId',
                label: 'Área',
                value: area?.name ??
                    String(filters.areaId),
            });
        }

        if (filters.categoryId !== undefined) {

            const category = this.options.categories.find(
                item => item.id === filters.categoryId
            );

            active.push({
                key: 'categoryId',
                label: 'Categoría',
                value: category?.name ??
                    String(filters.categoryId),
            });
        }

        if (filters.assignedTo !== undefined) {

            const responsible = this.options.assignees.find(
                item => item.id === filters.assignedTo
            );

            active.push({
                key: 'assignedTo',
                label: 'Responsable',
                value: filters.assignedTo === 0
                    ? 'Sin asignar'
                    : responsible?.name ??
                    String(filters.assignedTo),
            });
        }

        if (filters.priority) {

            active.push({
                key: 'priority',
                label: 'Prioridad',
                value: filters.priority,
            });
        }

        return active;
    }

    /* Eliminar un filtro aplicado */

    removeFilter(
        key: ActiveDashboardFilter['key']
    ): void {

        const updated = {
            ...this.appliedFilters,
        };

        if (key === 'period') {

            delete updated.from;
            delete updated.to;

            this.appliedPeriod = 'all';

        } else {

            delete updated[key];
        }

        this.appliedFilters = updated;

        this.filters = {
            ...updated,
        };

        this.period = this.appliedPeriod;

        this.filterError = '';

        this.clearSelection();

        this.dashboard = null;

        this.loadDashboard();
    }

    /* Identificar etiquetas de filtros */

    trackFilter(
        index: number,
        filter: ActiveDashboardFilter
    ): string {
        return filter.key;
    }

    /* Aplicar filtros seleccionados */

    applyFilters(): void {

        this.filterError = '';

        if (this.period !== 'custom') {
            this.changePeriod();
        }

        if (
            this.period === 'custom' &&
            (!this.filters.from || !this.filters.to)
        ) {
            this.filterError =
                'Selecciona una fecha de inicio y término.';
            return;
        }

        if (
            this.filters.from &&
            this.filters.to &&
            this.filters.from > this.filters.to
        ) {
            this.filterError =
                'La fecha de inicio no puede superar la fecha de término.';
            return;
        }

        this.appliedPeriod = this.period;

        this.appliedFilters = {
            ...this.filters,
        };

        this.clearSelection();

        this.showFilters = false;

        this.dashboard = null;

        this.loadDashboard();
    }

    /* Limpiar filtros del dashboard */

    clearFilters(): void {

        this.period = 'all';

        this.filters = {
            interval: 'month',
        };

        this.applyFilters();
    }

    /* Seleccionar tarjeta de indicador */

    selectIndicator(key: DashboardIndicator): void {

        if (this.selectedIndicator === key) {
            this.clearSelection();
            return;
        }

        this.selectedIndicator = key;

        this.loadSelectedTickets();

        setTimeout(() => {

            document
                .getElementById('dashboard-ticket-table')
                ?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start',
                });

        }, 100);
    }

    /* Limpiar indicador seleccionado */

    clearSelection(): void {

        this.ticketsRequest?.unsubscribe();

        this.selectedIndicator = null;
        this.selectedTickets = [];
        this.ticketsError = '';
        this.isLoadingTickets = false;
    }

    /* Consultar solicitudes del indicador seleccionado */

    private loadSelectedTickets(): void {

        this.ticketsRequest?.unsubscribe();

        this.selectedTickets = [];
        this.ticketsError = '';

        const indicator = this.selectedIndicator;

        if (!this.dashboard || !indicator) {
            return;
        }

        if (
            indicator === 'overdue' ||
            indicator === 'dueToday'
        ) {

            const alert = indicator === 'overdue'
                ? 'Vencido'
                : 'Vence hoy';

            this.selectedTickets =
                this.dashboard.attention.filter(
                    ticket => ticket.alert === alert
                );

            return;
        }

        const statuses = {
            unassigned: 'Abierto',
            assignedOpen: 'Abierto',
            open: 'Abierto',
            inProgress: 'En Proceso',
            resolved: 'Resuelto',
            closed: 'Cerrado',
        };

        const request = this.role === 'usuario'
            ? this.ticketService.getMyRequests()
            : this.ticketService.list(
                indicator === 'unassigned'
                    ? 'unassigned'
                    : this.role === 'administrador'
                        ? 'all'
                        : 'mine'
            );

        this.isLoadingTickets = true;

        this.ticketsRequest = request
            .pipe(
                takeUntil(this.destroyed$),
                finalize(() => {
                    this.isLoadingTickets = false;
                })
            )
            .subscribe({

                next: response => {

                    if (!response.successful) {
                        this.ticketsError =
                            'No se pudieron obtener las solicitudes.';
                        return;
                    }

                    this.selectedTickets = response.tickets
                        .filter(ticket => {

                            if (ticket.status !== statuses[indicator]) {
                                return false;
                            }

                            if (indicator === 'unassigned') {

                                if (ticket.assignedTo !== null) {
                                    return false;
                                }

                                if (this.role === 'analista') {
                                    return true;
                                }
                            }

                            if (
                                indicator === 'assignedOpen' &&
                                ticket.assignedTo === null
                            ) {
                                return false;
                            }

                            return this.matchesFilters(ticket);
                        })
                        .map(ticket => ({
                            id: ticket.id,
                            code: ticket.code,
                            company: ticket.company,
                            priority: ticket.technicalPriority ?? 'Sin evaluar',
                            responsible: ticket.assignedName ?? 'Sin asignar',
                            status: ticket.status,
                            slaDueAt: ticket.slaDueAt,
                        }));
                },

                error: error => {

                    if (this.handleUnauthorized(error)) {
                        return;
                    }

                    this.ticketsError =
                        'No se pudo cargar el listado de solicitudes.';
                },
            });
    }

    /* Aplicar filtros al listado de solicitudes */

    private matchesFilters(ticket: TicketListItem): boolean {

        const filters = this.appliedFilters;

        if (filters.companyId !== undefined) {

            const company = this.options.companies.find(
                item => item.id === filters.companyId
            );

            if (!company || ticket.company !== company.name) {
                return false;
            }
        }

        if (filters.areaId !== undefined) {

            const area = this.options.areas.find(
                item => item.id === filters.areaId
            );

            if (!area || ticket.area !== area.name) {
                return false;
            }
        }

        if (filters.categoryId !== undefined) {

            const category = this.options.categories.find(
                item => item.id === filters.categoryId
            );

            if (!category || ticket.category !== category.name) {
                return false;
            }
        }

        if (filters.assignedTo !== undefined) {

            const assignedTo = ticket.assignedTo ?? 0;

            if (assignedTo !== filters.assignedTo) {
                return false;
            }
        }

        if (
            filters.priority &&
            (ticket.technicalPriority ?? 'Sin evaluar') !== filters.priority
        ) {
            return false;
        }

        if (filters.from || filters.to) {

            const date = new Date(ticket.createdAt);

            if (Number.isNaN(date.getTime())) {
                return false;
            }

            const parts = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'America/Santiago',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
            }).formatToParts(date);

            const value = (type: string) =>
                parts.find(part => part.type === type)?.value;

            const createdAt =
                `${value('year')}-${value('month')}-${value('day')}`;

            if (filters.from && createdAt < filters.from) {
                return false;
            }

            if (filters.to && createdAt > filters.to) {
                return false;
            }
        }

        return true;
    }

    /* Abrir detalle de la solicitud */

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

            this.loadDashboard(true);

        } catch {

            this.errorMessage =
                'No se pudo abrir el detalle del ticket.';

        } finally {

            this.isDetailOpen = false;
        }
    }

    /* Controlar sesiones vencidas */

    private handleUnauthorized(error: unknown): boolean {

        if (
            error instanceof HttpErrorResponse &&
            error.status === 401
        ) {

            this.authService.signOut();

            void this.router.navigateByUrl('/login', {
                replaceUrl: true,
            });

            return true;
        }

        return false;
    }
}