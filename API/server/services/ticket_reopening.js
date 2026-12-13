'use strict';

const { DateTime } = require('luxon');

const {
    calculateDeadline,
    calculateWorkingMilliseconds,
} = require('./sla');

function prepareReopening({
    ticket,
    policy,
    now = new Date(),
}) {
    const previousPause = Number(ticket.slaPausedMs ?? 0);

    if (
        !Number.isSafeInteger(previousPause) ||
        previousPause < 0
    ) {
        throw new Error('Pausa acumulada inválida.');
    }

    // Tickets creados sin configuración SLA.
    if (ticket.slaPolicyId === null) {
        return {
            pausedMs: previousPause,
            dueAt: null,
        };
    }

    if (!policy || policy.id !== ticket.slaPolicyId) {
        throw new Error('No se encontró la versión SLA original.');
    }

    const resolved = DateTime.fromISO(
        ticket.resolvedAt,
        { zone: 'UTC' }
    );

    const due = DateTime.fromISO(
        ticket.slaDueAt,
        { zone: 'UTC' }
    );

    if (!resolved.isValid || !due.isValid) {
        throw new Error('Fechas SLA inválidas.');
    }

    const pause = calculateWorkingMilliseconds({
        startedAt: ticket.resolvedAt,
        endedAt: now.toISOString(),
        policy,
    });

    const pausedMs = previousPause + pause;

    if (!Number.isSafeInteger(pausedMs)) {
        throw new Error('Tiempo de pausa acumulado inválido.');
    }

    // Un ticket que ya estaba vencido conserva su vencimiento.
    if (resolved >= due) {
        return {
            pausedMs,
            dueAt: due.toFormat('yyyy-MM-dd HH:mm:ss.SSS'),
        };
    }

    const newDeadline = calculateDeadline({
        startedAt: ticket.slaStartedAt,
        priority: ticket.technicalPriority,
        policy,
        pausedMs,
    });

    return {
        pausedMs,
        dueAt: DateTime
            .fromISO(newDeadline, { zone: 'UTC' })
            .toFormat('yyyy-MM-dd HH:mm:ss.SSS'),
    };
}

module.exports = {
    prepareReopening,
};