'use strict';

const { DateTime } = require('luxon');

const TIME_ZONE = 'America/Santiago';

const PRIORITIES = [
    'Crítica',
    'Alta',
    'Media',
    'Baja',
    'Sin evaluar',
];

// Validar los filtros según el perfil autenticado.
function parseFilters(query, role) {

    const fields = [
        'from',
        'to',
        'interval',
        'areaId',
        'categoryId',
        'priority',
    ];

    if (role !== 'usuario') {
        fields.push('companyId');
    }

    if (role === 'administrador') {
        fields.push('assignedTo');
    }

    for (const [key, value] of Object.entries(query)) {

        if (
            !fields.includes(key) ||
            typeof value !== 'string'
        ) {
            return null;
        }

        if (
            key === 'priority' &&
            !PRIORITIES.includes(value)
        ) {
            return null;
        }

        if (
            key === 'interval' &&
            !['day', 'month'].includes(value)
        ) {
            return null;
        }

        if (key === 'from' || key === 'to') {

            if (
                !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
                !DateTime.fromISO(value, {
                    zone: TIME_ZONE,
                }).isValid
            ) {
                return null;
            }
        }

        if (
            key.endsWith('Id') ||
            key === 'assignedTo'
        ) {

            if (
                key === 'assignedTo' &&
                value === '0'
            ) {
                continue;
            }

            if (
                !/^[1-9]\d{0,9}$/.test(value) ||
                Number(value) > 4294967295
            ) {
                return null;
            }
        }
    }

    if (
        query.from &&
        query.to &&
        query.from > query.to
    ) {
        return null;
    }

    return {
        interval: 'month',
        ...query,
    };
}

// Agrupar solicitudes según el indicador.
function group(rows, key) {

    const counts = new Map();

    for (const row of rows) {

        const name = row[key];

        counts.set(
            name,
            (counts.get(name) || 0) + 1
        );
    }

    return Array.from(
        counts,
        ([name, total]) => ({
            name,
            total,
        })
    ).sort((a, b) => b.total - a.total);
}

// Obtener la fecha local de Santiago.
function localDate(milliseconds) {

    return DateTime.fromMillis(
        milliseconds,
        {
            zone: TIME_ZONE,
        }
    );
}

// Calcular los indicadores del dashboard.
function calculateDashboard(
    rows,
    filters,
    role,
    now = Date.now()
) {

    const admin = role === 'administrador';

    const today = localDate(now).toISODate();

    const inside = day =>
        (!filters.from || day >= filters.from) &&
        (!filters.to || day <= filters.to);

    const periods = new Map();

    const tickets = [];

    for (const row of rows) {

        const created = localDate(
            row.createdAt
        ).toISODate();

        if (inside(created)) {
            tickets.push(row);
        }

        // Agrupar las fechas de creación, resolución y cierre.
        for (const key of [
            'created',
            'resolved',
            'closed',
        ]) {

            const milliseconds = row[key + 'At'];

            if (milliseconds === null) {
                continue;
            }

            const date = localDate(
                milliseconds
            ).toISODate();

            if (!inside(date)) {
                continue;
            }

            const period = filters.interval === 'day'
                ? date
                : date.slice(0, 7);

            if (!periods.has(period)) {

                periods.set(period, {
                    period,
                    created: 0,
                    resolved: 0,
                    closed: 0,
                });
            }

            periods.get(period)[key] += 1;
        }
    }

    // Identificar solicitudes pendientes.
    const active = tickets.filter(
        ticket => [
            'Abierto',
            'En Proceso',
        ].includes(ticket.status)
    );

    // Identificar solicitudes con resolución registrada.
    const done = tickets.filter(
        ticket =>
            ['Resuelto', 'Cerrado'].includes(ticket.status) &&
            ticket.resolvedAt !== null
    );

    // Calcular el cumplimiento del SLA.
    const evaluated = done.filter(
        ticket => ticket.slaDueAt !== null
    );

    const compliant = evaluated.filter(
        ticket => ticket.resolvedAt <= ticket.slaDueAt
    ).length;

    // Calcular el tiempo medio de resolución.
    const timed = done.filter(
        ticket => ticket.resolvedAt >= ticket.createdAt
    );

    const elapsed = timed.reduce(
        (sum, ticket) =>
            sum + (ticket.resolvedAt - ticket.createdAt),
        0
    );

    // Identificar solicitudes vencidas.
    const overdue = active.filter(
        ticket =>
            ticket.slaDueAt !== null &&
            ticket.slaDueAt < now
    );

    // Identificar solicitudes que vencen durante el día.
    const dueToday = active.filter(
        ticket =>
            ticket.slaDueAt !== null &&
            ticket.slaDueAt >= now &&
            localDate(ticket.slaDueAt).toISODate() === today
    );

    const count = status => tickets.filter(
        ticket => ticket.status === status
    ).length;

    // Preparar solicitudes que requieren atención.
    const attention = [
        ...overdue,
        ...dueToday,
    ]
        .sort((a, b) => a.slaDueAt - b.slaDueAt)
        .map(ticket => ({
            id: ticket.id,
            code: ticket.code,
            company: ticket.company,
            priority: ticket.priority,
            responsible: ticket.responsible,
            status: ticket.status,
            slaDueAt: new Date(
                ticket.slaDueAt
            ).toISOString(),
            alert: ticket.slaDueAt < now
                ? 'Vencido'
                : 'Vence hoy',
        }));

    // Obtener solicitudes pendientes de confirmación.
    const confirmations = role === 'usuario'
        ? tickets
            .filter(
                ticket => ticket.status === 'Resuelto'
            )
            .map(ticket => ({
                id: ticket.id,
                code: ticket.code,
                category: ticket.category,
                status: ticket.status,

                resolvedAt: ticket.resolvedAt !== null
                    ? new Date(
                        ticket.resolvedAt
                    ).toISOString()
                    : null,

                confirmationDueAt:
                    ticket.confirmationDueAt ?? null,
            }))
            .sort((a, b) => {

                if (!a.confirmationDueAt &&
                    !b.confirmationDueAt) {
                    return 0;
                }

                if (!a.confirmationDueAt) {
                    return 1;
                }

                if (!b.confirmationDueAt) {
                    return -1;
                }

                return a.confirmationDueAt.localeCompare(
                    b.confirmationDueAt
                );
            })
        : [];

    // Preparar indicadores consolidados.
    return {
        summary: {
            total: tickets.length,
            open: count('Abierto'),

            assignedOpen: tickets.filter(
                ticket =>
                    ticket.status === 'Abierto' &&
                    ticket.assignedTo !== null
            ).length,
            inProgress: count('En Proceso'),
            resolved: count('Resuelto'),
            closed: count('Cerrado'),
            pending: active.length,
            overdue: overdue.length,
            dueToday: dueToday.length,

            unassigned: tickets.filter(
                ticket =>
                    ticket.status === 'Abierto' &&
                    ticket.assignedTo === null
            ).length,

            reopenedTickets: tickets.filter(
                ticket => ticket.reopenCount > 0
            ).length,

            totalReopenings: tickets.reduce(
                (sum, ticket) =>
                    sum + ticket.reopenCount,
                0
            ),

            slaCompliance: evaluated.length
                ? Number(
                    (
                        100 * compliant /
                        evaluated.length
                    ).toFixed(2)
                )
                : null,

            mttrHours: timed.length
                ? Number(
                    (
                        elapsed /
                        timed.length /
                        3600000
                    ).toFixed(2)
                )
                : null,
        },

        sla: {
            evaluated: evaluated.length,
            compliant,
            breached: evaluated.length - compliant,

            withoutSla: tickets.filter(
                ticket => ticket.slaDueAt === null
            ).length,
        },

        resolutionCount: timed.length,

        companies: role === 'usuario'
            ? []
            : group(tickets, 'company'),

        categories: group(tickets, 'category'),

        priorities: PRIORITIES.map(name => ({
            name,

            total: active.filter(
                ticket => ticket.priority === name
            ).length,
        })),

        assignees: admin
            ? group(active, 'responsible')
            : [],

        evolution: Array.from(periods.values())
            .sort(
                (a, b) =>
                    a.period.localeCompare(b.period)
            ),

        attention,
        confirmations,
        interval: filters.interval,
        timeZone: TIME_ZONE,
        generatedAt: new Date(now).toISOString(),
    };
}

module.exports = {
    parseFilters,
    calculateDashboard,
};