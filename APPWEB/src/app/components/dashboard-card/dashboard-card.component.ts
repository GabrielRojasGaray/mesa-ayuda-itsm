import {
    Component,
    EventEmitter,
    Input,
    Output,
} from '@angular/core';

import { CommonModule } from '@angular/common';

export type DashboardCardColor =
    | 'red'
    | 'orange'
    | 'blue'
    | 'yellow'
    | 'purple'
    | 'green'
    | 'gray';

@Component({
    selector: 'app-dashboard-card',
    templateUrl: './dashboard-card.component.html',
    styleUrls: ['./dashboard-card.component.scss'],
    standalone: true,
    imports: [
        CommonModule,
    ],
})
export class DashboardCardComponent {

    @Input() title = '';

    @Input() value: number | null = null;

    @Input() color: DashboardCardColor = 'blue';

    @Input() warning = false;

    @Input() selected = false;

    @Input() interactive = true;

    @Input() loading = false;

    @Input() description = '';

    @Output() cardSelected = new EventEmitter<void>();

    /* Seleccionar indicador */

    selectCard(): void {

        if (!this.interactive || this.loading) {
            return;
        }

        this.cardSelected.emit();
    }

    /* Formatear cantidad de solicitudes */

    get formattedValue(): string {

        if (this.value === null) {
            return '—';
        }

        return new Intl.NumberFormat('es-CL')
            .format(this.value);
    }

    /* Determinar si corresponde mostrar una advertencia */

    get showWarning(): boolean {

        return (
            this.warning &&
            this.value !== null &&
            this.value > 0
        );
    }
}