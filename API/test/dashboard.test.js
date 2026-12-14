'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
    calculateDashboard,
    parseFilters,
} = require('../server/services/dashboard');

const HOUR = 3600000;

const START = Date.parse(
    '2026-12-14T12:00:00.000Z'
);

const NOW = Date.parse(
    '2026-12-14T16:00:00.000Z'
);

// Preparar solicitud de prueba.
function createTicket(data = {}) {

    return {
        id: 1,
        code: 'TSM-0001',
        company: 'Transportes Santa María',
        category: 'ERP',
        area: 'Administración',
        assignedTo: 5,
        responsible: 'Analista de prueba',
        priority: 'Media',
        status: 'Abierto',
        createdAt: START,
        resolvedAt: null,
        closedAt: null,
        slaDueAt: null,
        confirmationDueAt: null,
        reopenCount: 0,
        ...data,
    };
}

// Obtener indicadores con una fecha controlada.
function dashboard(
    tickets,
    filters = {},
    role = 'administrador'
) {

    return calculateDashboard(
        tickets,
        {
            interval: 'month',
            ...filters,
        },
        role,
        NOW
    );
}

// Validar dashboard sin solicitudes.
test('Devuelve indicadores vacíos cuando no existen tickets', () => {

    const result = dashboard([]);

    assert.equal(result.summary.total, 0);
    assert.equal(result.summary.pending, 0);
    assert.equal(result.summary.slaCompliance, null);
    assert.equal(result.summary.mttrHours, null);

    assert.deepEqual(result.companies, []);
    assert.deepEqual(result.categories, []);
    assert.deepEqual(result.attention, []);
    assert.deepEqual(result.evolution, []);
});

// Validar distribución por estado.
test('Contabiliza correctamente los estados de las solicitudes', () => {

    const result = dashboard([

        createTicket({
            status: 'Abierto',
        }),

        createTicket({
            status: 'En Proceso',
        }),

        createTicket({
            status: 'Resuelto',
            resolvedAt: START + HOUR,
        }),

        createTicket({
            status: 'Cerrado',
            resolvedAt: START + HOUR,
            closedAt: START + 2 * HOUR,
        }),
    ]);

    assert.equal(result.summary.total, 4);
    assert.equal(result.summary.open, 1);
    assert.equal(result.summary.inProgress, 1);
    assert.equal(result.summary.resolved, 1);
    assert.equal(result.summary.closed, 1);
    assert.equal(result.summary.pending, 2);
});

// Validar distribución por empresa.
test('Agrupa las solicitudes por empresa', () => {

    const result = dashboard([

        createTicket(),

        createTicket({
            company: 'PetroAmerica',
        }),

        createTicket(),
    ]);

    assert.equal(result.companies.length, 2);

    assert.deepEqual(result.companies[0], {
        name: 'Transportes Santa María',
        total: 2,
    });

    assert.deepEqual(result.companies[1], {
        name: 'PetroAmerica',
        total: 1,
    });
});

// Validar distribución por categoría.
test('Agrupa las solicitudes por categoría', () => {

    const result = dashboard([

        createTicket({
            category: 'ERP',
        }),

        createTicket({
            category: 'ERP',
        }),

        createTicket({
            category: 'Redes',
        }),
    ]);

    assert.equal(result.categories.length, 2);
    assert.equal(result.categories[0].name, 'ERP');
    assert.equal(result.categories[0].total, 2);
});

// Validar cumplimiento SLA.
test('Calcula el porcentaje de cumplimiento del SLA', () => {

    const result = dashboard([

        createTicket({
            status: 'Resuelto',
            resolvedAt: START + HOUR,
            slaDueAt: START + 2 * HOUR,
        }),

        createTicket({
            status: 'Cerrado',
            resolvedAt: START + 3 * HOUR,
            slaDueAt: START + 2 * HOUR,
        }),

        createTicket({
            status: 'Resuelto',
            resolvedAt: START + HOUR,
            slaDueAt: START + 4 * HOUR,
        }),
    ]);

    assert.equal(result.sla.evaluated, 3);
    assert.equal(result.sla.compliant, 2);
    assert.equal(result.sla.breached, 1);

    assert.equal(
        result.summary.slaCompliance,
        66.67
    );
});

// Validar resolución en el límite del SLA.
test('Considera cumplido el SLA al resolver exactamente al vencimiento', () => {

    const result = dashboard([

        createTicket({
            status: 'Resuelto',
            resolvedAt: START + 2 * HOUR,
            slaDueAt: START + 2 * HOUR,
        }),
    ]);

    assert.equal(result.sla.compliant, 1);
    assert.equal(result.sla.breached, 0);
    assert.equal(result.summary.slaCompliance, 100);
});

// Validar solicitudes sin SLA.
test('Excluye solicitudes sin SLA del porcentaje de cumplimiento', () => {

    const result = dashboard([

        createTicket({
            status: 'Resuelto',
            resolvedAt: START + HOUR,
            slaDueAt: null,
        }),
    ]);

    assert.equal(result.sla.withoutSla, 1);
    assert.equal(result.sla.evaluated, 0);
    assert.equal(result.summary.slaCompliance, null);
});

// Validar el tiempo medio de resolución.
test('Calcula el MTTR en horas naturales', () => {

    const result = dashboard([

        createTicket({
            status: 'Resuelto',
            resolvedAt: START + 2 * HOUR,
        }),

        createTicket({
            status: 'Cerrado',
            resolvedAt: START + 6 * HOUR,
        }),
    ]);

    assert.equal(result.resolutionCount, 2);
    assert.equal(result.summary.mttrHours, 4);
});

// Validar solicitudes pendientes.
test('Excluye solicitudes pendientes del cálculo del MTTR', () => {

    const result = dashboard([

        createTicket(),

        createTicket({
            status: 'En Proceso',
        }),

        createTicket({
            status: 'Resuelto',
            resolvedAt: START + 3 * HOUR,
        }),
    ]);

    assert.equal(result.resolutionCount, 1);
    assert.equal(result.summary.mttrHours, 3);
});

// Validar fechas de resolución inconsistentes.
test('Excluye tiempos negativos del cálculo del MTTR', () => {

    const result = dashboard([

        createTicket({
            status: 'Resuelto',
            resolvedAt: START - HOUR,
        }),
    ]);

    assert.equal(result.resolutionCount, 0);
    assert.equal(result.summary.mttrHours, null);
});

// Validar vencimientos pendientes.
test('Identifica solicitudes vencidas sin resolución', () => {

    const result = dashboard([

        createTicket({
            slaDueAt: NOW - HOUR,
        }),

        createTicket({
            status: 'En Proceso',
            slaDueAt: NOW - 2 * HOUR,
        }),
    ]);

    assert.equal(result.summary.overdue, 2);
    assert.equal(result.summary.dueToday, 0);
    assert.equal(result.attention.length, 2);

    assert.equal(
        result.attention[0].alert,
        'Vencido'
    );
});

// Validar vencimientos durante el día.
test('Identifica solicitudes que vencen hoy en Santiago', () => {

    const result = dashboard([

        createTicket({
            slaDueAt: NOW + HOUR,
        }),

        createTicket({
            slaDueAt: NOW + 24 * HOUR,
        }),
    ]);

    assert.equal(result.summary.dueToday, 1);
    assert.equal(result.summary.overdue, 0);

    assert.equal(
        result.attention[0].alert,
        'Vence hoy'
    );
});

// Validar cambio de fecha según la zona horaria.
test('Respeta el cambio de día en America/Santiago', () => {

    const now = Date.parse(
        '2026-12-15T02:00:00.000Z'
    );

    const result = calculateDashboard(
        [

            createTicket({
                slaDueAt: Date.parse(
                    '2026-12-15T02:30:00.000Z'
                ),
            }),

            createTicket({
                slaDueAt: Date.parse(
                    '2026-12-15T03:30:00.000Z'
                ),
            }),
        ],
        {
            interval: 'day',
        },
        'administrador',
        now
    );

    assert.equal(result.summary.dueToday, 1);
});

// Validar solicitudes finalizadas.
test('Excluye tickets finalizados de las alertas de vencimiento', () => {

    const result = dashboard([

        createTicket({
            status: 'Cerrado',
            resolvedAt: START + 3 * HOUR,
            slaDueAt: START + HOUR,
        }),
    ]);

    assert.equal(result.summary.overdue, 0);
    assert.equal(result.summary.dueToday, 0);
    assert.equal(result.attention.length, 0);
    assert.equal(result.sla.breached, 1);
});

// Validar orden de atención.
test('Ordena las solicitudes por fecha de vencimiento', () => {

    const result = dashboard([

        createTicket({
            id: 1,
            slaDueAt: NOW + HOUR,
        }),

        createTicket({
            id: 2,
            slaDueAt: NOW - HOUR,
        }),
    ]);

    assert.equal(result.attention[0].id, 2);
    assert.equal(result.attention[1].id, 1);
});

// Validar solicitudes sin responsable.
test('Contabiliza solicitudes pendientes sin asignar', () => {

    const result = dashboard([

        createTicket({
            assignedTo: null,
            responsible: 'Sin asignar',
        }),

        createTicket(),
    ]);

    assert.equal(result.summary.unassigned, 1);
});

// Validar carga de trabajo.
test('Considera únicamente solicitudes pendientes en la carga de trabajo', () => {

    const result = dashboard([

        createTicket(),

        createTicket({
            status: 'En Proceso',
        }),

        createTicket({
            status: 'Cerrado',
            resolvedAt: START + HOUR,
        }),
    ]);

    assert.equal(result.assignees.length, 1);
    assert.equal(result.assignees[0].total, 2);
});

// Validar distribución de prioridades.
test('Agrupa solicitudes pendientes por prioridad técnica', () => {

    const result = dashboard([

        createTicket({
            priority: 'Crítica',
        }),

        createTicket({
            priority: 'Sin evaluar',
        }),

        createTicket({
            status: 'Resuelto',
            priority: 'Crítica',
            resolvedAt: START + HOUR,
        }),
    ]);

    const critical = result.priorities.find(
        item => item.name === 'Crítica'
    );

    const pending = result.priorities.find(
        item => item.name === 'Sin evaluar'
    );

    assert.equal(critical.total, 1);
    assert.equal(pending.total, 1);
});

// Validar reaperturas.
test('Distingue tickets reabiertos de la cantidad de reaperturas', () => {

    const result = dashboard([

        createTicket({
            reopenCount: 2,
        }),

        createTicket({
            reopenCount: 1,
        }),

        createTicket(),
    ]);

    assert.equal(result.summary.reopenedTickets, 2);
    assert.equal(result.summary.totalReopenings, 3);
});

// Validar restricciones del solicitante.
test('Oculta comparaciones de empresas y responsables al solicitante', () => {

    const result = dashboard(
        [createTicket()],
        {},
        'usuario'
    );

    assert.deepEqual(result.companies, []);
    assert.deepEqual(result.assignees, []);
});

// Validar restricciones del analista.
test('Oculta la comparación de responsables al analista', () => {

    const result = dashboard(
        [createTicket()],
        {},
        'analista'
    );

    assert.deepEqual(result.assignees, []);
    assert.equal(result.companies.length, 1);
});

// Validar solicitudes pendientes de confirmación.
test('Muestra al solicitante sus resoluciones pendientes de confirmación', () => {

    const result = dashboard(
        [

            createTicket({
                status: 'Resuelto',
                resolvedAt: START + HOUR,
                confirmationDueAt:
                    '2026-12-16T21:00:00.000000Z',
            }),

            createTicket({
                status: 'Cerrado',
                resolvedAt: START + HOUR,
            }),
        ],
        {},
        'usuario'
    );

    assert.equal(result.confirmations.length, 1);

    assert.equal(
        result.confirmations[0].status,
        'Resuelto'
    );
});

// Validar restricciones de confirmaciones.
test('Excluye las confirmaciones personales del dashboard administrativo', () => {

    const result = dashboard([

        createTicket({
            status: 'Resuelto',
            resolvedAt: START + HOUR,
        }),
    ]);

    assert.deepEqual(result.confirmations, []);
});

// Validar orden de confirmaciones.
test('Prioriza las confirmaciones con vencimiento más próximo', () => {

    const result = dashboard(
        [

            createTicket({
                id: 1,
                status: 'Resuelto',
                resolvedAt: START + HOUR,
                confirmationDueAt: null,
            }),

            createTicket({
                id: 2,
                status: 'Resuelto',
                resolvedAt: START + HOUR,
                confirmationDueAt:
                    '2026-12-17T21:00:00.000000Z',
            }),

            createTicket({
                id: 3,
                status: 'Resuelto',
                resolvedAt: START + HOUR,
                confirmationDueAt:
                    '2026-12-16T21:00:00.000000Z',
            }),
        ],
        {},
        'usuario'
    );

    assert.deepEqual(
        result.confirmations.map(item => item.id),
        [3, 2, 1]
    );
});

// Validar evolución mensual.
test('Agrupa creaciones, resoluciones y cierres por mes', () => {

    const result = dashboard([

        createTicket({
            status: 'Cerrado',

            createdAt: Date.parse(
                '2026-11-20T12:00:00.000Z'
            ),

            resolvedAt: START + HOUR,
            closedAt: START + 2 * HOUR,
        }),
    ]);

    assert.equal(result.evolution.length, 2);

    assert.deepEqual(result.evolution[0], {
        period: '2026-11',
        created: 1,
        resolved: 0,
        closed: 0,
    });

    assert.deepEqual(result.evolution[1], {
        period: '2026-12',
        created: 0,
        resolved: 1,
        closed: 1,
    });
});

// Validar evolución diaria.
test('Agrupa solicitudes por fecha diaria', () => {

    const result = dashboard(
        [createTicket()],
        {
            interval: 'day',
        }
    );

    assert.equal(
        result.evolution[0].period,
        '2026-12-14'
    );
});

// Validar filtros por período.
test('Filtra indicadores por fecha de creación', () => {

    const result = dashboard(
        [

            createTicket(),

            createTicket({
                createdAt: Date.parse(
                    '2026-11-01T12:00:00.000Z'
                ),
            }),
        ],
        {
            from: '2026-12-01',
            to: '2026-12-31',
        }
    );

    assert.equal(result.summary.total, 1);
});

// Validar filtros administrativos.
test('Permite filtros de empresa y responsable al administrador', () => {

    const filters = parseFilters(
        {
            companyId: '1',
            assignedTo: '5',
        },
        'administrador'
    );

    assert.equal(filters.companyId, '1');
    assert.equal(filters.assignedTo, '5');
});

// Validar filtro sin asignar.
test('Permite consultar solicitudes sin asignar', () => {

    const filters = parseFilters(
        {
            assignedTo: '0',
        },
        'administrador'
    );

    assert.equal(filters.assignedTo, '0');
});

// Validar filtros rechazados.
for (const [name, query, role] of [

    [
        'empresa para el solicitante',
        { companyId: '1' },
        'usuario',
    ],

    [
        'responsable para el analista',
        { assignedTo: '5' },
        'analista',
    ],

    [
        'prioridad desconocida',
        { priority: 'Urgente' },
        'administrador',
    ],

    [
        'fecha inexistente',
        { from: '2026-02-30' },
        'administrador',
    ],

    [
        'período invertido',
        {
            from: '2026-12-31',
            to: '2026-12-01',
        },
        'administrador',
    ],

    [
        'intervalo desconocido',
        { interval: 'week' },
        'administrador',
    ],

    [
        'identificador negativo',
        { areaId: '-1' },
        'administrador',
    ],

    [
        'identificador fuera de rango',
        { categoryId: '4294967296' },
        'administrador',
    ],

    [
        'filtro desconocido',
        { requesterId: '3' },
        'usuario',
    ],

    [
        'parámetros repetidos',
        { areaId: ['1', '2'] },
        'administrador',
    ],

]) {

    test('Rechaza filtro de ' + name, () => {

        assert.equal(
            parseFilters(query, role),
            null
        );
    });
}

// Diferenciar solicitudes disponibles y abiertas asignadas.
test('Separa tickets disponibles de abiertos asignados', () => {

    const result = dashboard([

        createTicket({
            id: 1,
            assignedTo: null,
            responsible: 'Sin asignar',
        }),

        createTicket({
            id: 2,
            assignedTo: 5,
        }),

        createTicket({
            id: 3,
            assignedTo: 4,
        }),
    ]);

    assert.equal(result.summary.open, 3);
    assert.equal(result.summary.unassigned, 1);
    assert.equal(result.summary.assignedOpen, 2);
});

// Validar la toma directa de solicitudes.
test('La toma directa disminuye disponibles y aumenta tickets en proceso', () => {

    const before = dashboard([
        createTicket({
            assignedTo: null,
            responsible: 'Sin asignar',
        }),
    ]);

    const after = dashboard([
        createTicket({
            assignedTo: 5,
            status: 'En Proceso',
        }),
    ]);

    assert.equal(before.summary.unassigned, 1);
    assert.equal(before.summary.assignedOpen, 0);
    assert.equal(before.summary.inProgress, 0);

    assert.equal(after.summary.unassigned, 0);
    assert.equal(after.summary.assignedOpen, 0);
    assert.equal(after.summary.inProgress, 1);
});

// Validar la asignación administrativa.
test('La asignación administrativa mantiene pendiente el inicio de atención', () => {

    const result = dashboard([
        createTicket({
            assignedTo: 5,
            status: 'Abierto',
        }),
    ]);

    assert.equal(result.summary.unassigned, 0);
    assert.equal(result.summary.assignedOpen, 1);
    assert.equal(result.summary.inProgress, 0);
});

// Excluir solicitudes que ya finalizaron su atención.
test('Excluye tickets resueltos y cerrados de los indicadores de asignación', () => {

    const result = dashboard([

        createTicket({
            id: 1,
            status: 'Resuelto',
            resolvedAt: START + HOUR,
        }),

        createTicket({
            id: 2,
            status: 'Cerrado',
            resolvedAt: START + HOUR,
            closedAt: START + 2 * HOUR,
        }),
    ]);

    assert.equal(result.summary.unassigned, 0);
    assert.equal(result.summary.assignedOpen, 0);
});

// Validar la distribución de solicitudes abiertas.
test('La suma de disponibles y asignados coincide con el total de abiertos', () => {

    const result = dashboard([

        createTicket({
            id: 1,
            assignedTo: null,
        }),

        createTicket({
            id: 2,
            assignedTo: 5,
        }),

        createTicket({
            id: 3,
            status: 'En Proceso',
        }),

        createTicket({
            id: 4,
            status: 'Resuelto',
            resolvedAt: START + HOUR,
        }),
    ]);

    assert.equal(
        result.summary.unassigned +
        result.summary.assignedOpen,
        result.summary.open
    );
});