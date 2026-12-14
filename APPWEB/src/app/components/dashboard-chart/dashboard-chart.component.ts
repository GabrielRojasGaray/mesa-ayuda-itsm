import {
    AfterViewInit,
    Component,
    ElementRef,
    Input,
    OnChanges,
    OnDestroy,
    ViewChild,
} from '@angular/core';

import { CommonModule } from '@angular/common';

import Chart from 'chart.js/auto';
import type { Plugin } from 'chart.js';

export type DashboardChartType =
    | 'doughnut'
    | 'bar'
    | 'line';

export interface DashboardChartSeries {
    label: string;
    data: number[];
    color: string;
}

@Component({
    selector: 'app-dashboard-chart',
    templateUrl: './dashboard-chart.component.html',
    styleUrls: ['./dashboard-chart.component.scss'],
    standalone: true,
    imports: [
        CommonModule,
    ],
})
export class DashboardChartComponent
    implements AfterViewInit, OnChanges, OnDestroy {

    @ViewChild('canvas')
    canvas!: ElementRef<HTMLCanvasElement>;

    @Input() title = '';

    @Input() subtitle = '';

    @Input() type: DashboardChartType = 'doughnut';

    @Input() labels: string[] = [];

    @Input() values: number[] = [];

    @Input() series: DashboardChartSeries[] = [];

    @Input() colors: string[] = [];

    @Input() centerValue = '';

    @Input() centerLabel = '';

    @Input() loading = false;

    @Input() emptyMessage = 'Sin datos para mostrar.';

    @Input() height = 280;

    private chart?: Chart;

    private viewReady = false;

    private readonly defaultColors = [
        '#176da1',
        '#7251b5',
        '#e58a32',
        '#269568',
        '#dc5264',
        '#5898d0',
        '#e4b23c',
        '#8195ae',
    ];

    ngAfterViewInit(): void {

        this.viewReady = true;

        this.renderChart();
    }

    ngOnChanges(): void {

        if (this.viewReady) {
            this.renderChart();
        }
    }

    ngOnDestroy(): void {
        this.destroyChart();
    }

    /* Determinar si existen datos disponibles */

    get hasData(): boolean {

        if (this.type === 'line') {

            return (
                this.labels.length > 0 &&
                this.series.some(
                    item => item.data.some(value => value > 0)
                )
            );
        }

        return (
            this.labels.length > 0 &&
            this.values.some(value => value > 0)
        );
    }

    /* Obtener colores disponibles */

    private getColors(): string[] {

        const palette = this.colors.length > 0
            ? this.colors
            : this.defaultColors;

        return this.labels.map(
            (_, index) => palette[index % palette.length]
        );
    }

    /* Obtener la duración de las animaciones */

    private getAnimationDuration(): number {

        if (
            typeof window !== 'undefined' &&
            window.matchMedia(
                '(prefers-reduced-motion: reduce)'
            ).matches
        ) {
            return 0;
        }

        return 350;
    }

    /* Destruir la instancia anterior */

    private destroyChart(): void {

        this.chart?.destroy();

        this.chart = undefined;
    }

    /* Generar el gráfico correspondiente */

    private renderChart(): void {

        this.destroyChart();

        if (
            !this.canvas ||
            this.loading ||
            !this.hasData
        ) {
            return;
        }

        switch (this.type) {

            case 'doughnut':
                this.createDoughnut();
                break;

            case 'bar':
                this.createBar();
                break;

            case 'line':
                this.createLine();
                break;
        }
    }

    /* Generar gráfico de dona */

    private createDoughnut(): void {

        const total = this.values.reduce(
            (sum, value) => sum + value,
            0
        );

        this.chart = new Chart(
            this.canvas.nativeElement,
            {
                type: 'doughnut',

                data: {
                    labels: this.labels,

                    datasets: [
                        {
                            data: this.values,
                            backgroundColor: this.getColors(),
                            borderColor: '#ffffff',
                            borderWidth: 3,
                            hoverOffset: 6,
                        },
                    ],
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false,

                    cutout: '68%',

                    animation: {
                        duration: this.getAnimationDuration(),
                    },

                    layout: {
                        padding: 8,
                    },

                    plugins: {

                        legend: {
                            display: false,
                        },

                        tooltip: {
                            backgroundColor: '#233b55',
                            padding: 12,
                            cornerRadius: 8,

                            callbacks: {
                                label: context => {

                                    const value = Number(context.raw);

                                    const percentage = total > 0
                                        ? (value / total) * 100
                                        : 0;

                                    return (
                                        `${context.label}: ${value} ` +
                                        `(${percentage.toFixed(1)} %)`
                                    );
                                },
                            },
                        },
                    },
                },
            }
        );
    }


    /* Mostrar cantidades en las barras horizontales */

    private readonly barValuePlugin: Plugin<'bar'> = {

        id: 'barValueLabels',

        afterDatasetsDraw: chart => {

            const { ctx } = chart;

            ctx.save();

            ctx.font = '600 12px Arial, sans-serif';
            ctx.fillStyle = '#344c67';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';

            chart.data.datasets.forEach(
                (dataset, datasetIndex) => {

                    const metadata = chart.getDatasetMeta(
                        datasetIndex
                    );

                    if (metadata.hidden) {
                        return;
                    }

                    metadata.data.forEach((bar, index) => {

                        const value = dataset.data[index];

                        if (typeof value !== 'number') {
                            return;
                        }

                        const label = new Intl.NumberFormat(
                            'es-CL'
                        ).format(value);

                        const textWidth = ctx.measureText(
                            label
                        ).width;

                        const x = Math.min(
                            bar.x + 9,
                            chart.width - textWidth - 4
                        );

                        ctx.fillText(label, x, bar.y);
                    });
                }
            );

            ctx.restore();
        },
    };
    /* Generar gráfico de barras horizontales */

    private createBar(): void {

        this.chart = new Chart(
            this.canvas.nativeElement,
            {
                type: 'bar',
                plugins: [
                    this.barValuePlugin,
                ],

                data: {
                    labels: this.labels,

                    datasets: [
                        {
                            label: 'Tickets',
                            data: this.values,
                            backgroundColor: this.getColors(),
                            borderRadius: 6,
                            borderSkipped: false,
                            maxBarThickness: 24,
                        },
                    ],
                },

                options: {
                    responsive: true,
                    maintainAspectRatio: false,

                    indexAxis: 'y',
                    layout: {
                        padding: {
                            right: 48,
                        },
                    },

                    animation: {
                        duration: this.getAnimationDuration(),
                    },

                    plugins: {

                        legend: {
                            display: false,
                        },

                        tooltip: {
                            backgroundColor: '#233b55',
                            padding: 12,
                            cornerRadius: 8,

                            callbacks: {
                                label: context =>
                                    `Tickets: ${context.raw}`,
                            },
                        },
                    },

                    scales: {

                        x: {
                            beginAtZero: true,

                            ticks: {
                                precision: 0,
                                color: '#788ba3',
                            },

                            grid: {
                                color: '#edf1f6',
                            },

                            border: {
                                display: false,
                            },
                        },

                        y: {

                            ticks: {
                                color: '#344c67',

                                font: {
                                    size: 12,
                                    weight: 500,
                                },
                            },

                            grid: {
                                display: false,
                            },

                            border: {
                                display: false,
                            },
                        },
                    },
                },
            }
        );
    }

    /* Generar gráfico de evolución histórica */

    private createLine(): void {

        this.chart = new Chart(
            this.canvas.nativeElement,
            {
                type: 'line',

                data: {
                    labels: this.labels,

                    datasets: this.series.map(item => ({
                        label: item.label,
                        data: item.data,

                        borderColor: item.color,
                        backgroundColor: item.color,

                        borderWidth: 2.5,

                        pointRadius: 4,
                        pointHoverRadius: 6,
                        pointBackgroundColor: '#ffffff',
                        pointBorderColor: item.color,
                        pointBorderWidth: 2,

                        tension: 0.25,
                        fill: false,
                    })),
                },

                options: {

                    responsive: true,
                    maintainAspectRatio: false,

                    animation: {
                        duration: this.getAnimationDuration(),
                    },

                    interaction: {
                        mode: 'index',
                        intersect: false,
                    },

                    plugins: {

                        legend: {

                            display: true,
                            position: 'bottom',

                            labels: {
                                color: '#344c67',
                                padding: 20,
                                usePointStyle: true,
                                pointStyle: 'circle',

                                font: {
                                    size: 12,
                                },
                            },
                        },

                        tooltip: {
                            backgroundColor: '#233b55',
                            padding: 12,
                            cornerRadius: 8,
                        },
                    },

                    scales: {

                        x: {

                            ticks: {
                                color: '#788ba3',
                                maxRotation: 45,
                                autoSkip: true,
                            },

                            grid: {
                                display: false,
                            },

                            border: {
                                display: false,
                            },
                        },

                        y: {

                            beginAtZero: true,

                            ticks: {
                                precision: 0,
                                color: '#788ba3',
                            },

                            grid: {
                                color: '#edf1f6',
                            },

                            border: {
                                display: false,
                            },
                        },
                    },
                },
            }
        );
    }

    /* Obtener el color de la leyenda */

    legendColor(index: number): string {

        const palette = this.colors.length > 0
            ? this.colors
            : this.defaultColors;

        return palette[index % palette.length];
    }

    /* Controlar la visibilidad de una categoría */

    toggleCategory(index: number): void {

        if (!this.chart || this.type !== 'doughnut') {
            return;
        }

        this.chart.toggleDataVisibility(index);

        this.chart.update();
    }

    /* Consultar la visibilidad de una categoría */

    isCategoryVisible(index: number): boolean {

        return this.chart?.getDataVisibility(index) ?? true;
    }
}