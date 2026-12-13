'use strict';

const { DateTime } = require('luxon');
const { calculateDeadline } = require('./sla');

function toDatabaseUtc(isoDate) {
  const date = DateTime.fromISO(isoDate, {
    setZone: true,
  }).toUTC();

  if (!date.isValid) {
    throw new Error('Fecha SLA inválida.');
  }

  return date.toFormat('yyyy-MM-dd HH:mm:ss.SSS');
}

function fromDatabaseUtc(value) {
  const date = typeof value === 'string'
    ? DateTime.fromSQL(value, { zone: 'UTC' })
    : null;

  if (!date?.isValid) {
    throw new Error('Fecha almacenada del SLA inválida.');
  }

  return date.toISO();
}

function prepareSla({
  ticket,
  policy,
  technicalPriority,
  now = new Date(),
}) {
  const hasSla = ticket.slaPolicyId !== null;

  if (hasSla && ticket.technicalPriority === technicalPriority) {
    return {
      policyId: ticket.slaPolicyId,
      startedAt: ticket.slaStartedAt,
      targetMinutes: ticket.slaTargetMinutes,
      dueAt: ticket.slaDueAt,
    };
  }

  if (
    !policy ||
    (hasSla && policy.id !== ticket.slaPolicyId) ||
    (!hasSla && policy.status !== 'Activa')
  ) {
    throw new Error('No se encontró una configuración SLA válida.');
  }

  const target = policy.targets.find(
    entry => entry.priority === technicalPriority
  );

  if (!target) {
    throw new Error('La prioridad no tiene un plazo configurado.');
  }

  const startedAt = hasSla
    ? fromDatabaseUtc(ticket.slaStartedAt)
    : now.toISOString();

  const dueAt = calculateDeadline({
    startedAt,
    priority: technicalPriority,
    policy,
    pausedMs: Number(ticket.slaPausedMs ?? 0),
  });

  return {
    policyId: policy.id,
    startedAt: toDatabaseUtc(startedAt),
    targetMinutes: target.targetMinutes,
    dueAt: toDatabaseUtc(dueAt),
  };
}

module.exports = {
  prepareSla,
};