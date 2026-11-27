import { Pipe, PipeTransform } from '@angular/core';

@Pipe({
  name: 'slaDate',
  standalone: true,
})
export class SlaDatePipe implements PipeTransform {
  private readonly formatter = new Intl.DateTimeFormat('es-CL', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  transform(value: string | null | undefined): string {
    if (!value) {
      return 'Sin SLA';
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? 'Fecha no disponible'
      : this.formatter.format(date);
  }
}