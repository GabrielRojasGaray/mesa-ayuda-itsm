'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  calculateDeadline,
  calculateConfirmationDueAt,
} = require('../server/services/sla');

const {
  prepareReopening,
} = require('../server/services/ticket_reopening');

function createPolicy() {
  return {
    timezone: 'America/Santiago',
    schedule: [
      { weekday: 1, opensAt: '08:30', closesAt: '18:00' },
      { weekday: 2, opensAt: '08:30', closesAt: '18:00' },
      { weekday: 3, opensAt: '08:30', closesAt: '18:00' },
      { weekday: 4, opensAt: '08:30', closesAt: '18:00' },
      { weekday: 5, opensAt: '08:30', closesAt: '17:30' },
    ],
    exceptions: [],
    targets: [
      { priority: 'Crítica', targetMinutes: 120 },
      { priority: 'Alta', targetMinutes: 240 },
      { priority: 'Media', targetMinutes: 480 },
      { priority: 'Baja', targetMinutes: 720 },
    ],
  };
}

function assertDeadline(startedAt, expected, policy = createPolicy()) {
  const result = calculateDeadline({
    startedAt,
    priority: 'Crítica',
    policy,
  });

  assert.equal(
    Date.parse(result),
    Date.parse(expected),
    `Vencimiento obtenido: ${result}`
  );
}

test('SLA: suma dos horas dentro de una jornada', () => {
  // Lunes 09:00 -> lunes 11:00.
  assertDeadline(
    '2026-11-23T09:00:00-03:00',
    '2026-11-23T11:00:00-03:00'
  );
});

test('SLA: antes de abrir comienza a contar a las 08:30', () => {
  // Lunes 07:00 -> lunes 10:30.
  assertDeadline(
    '2026-11-23T07:00:00-03:00',
    '2026-11-23T10:30:00-03:00'
  );
});

test('SLA: después del cierre comienza en la siguiente jornada', () => {
  // Lunes 19:00 -> martes 10:30.
  assertDeadline(
    '2026-11-23T19:00:00-03:00',
    '2026-11-24T10:30:00-03:00'
  );
});

test('SLA: respeta el cierre del viernes y omite el fin de semana', () => {
  // Viernes 17:00: consume 30 minutos.
  // Los 90 minutos restantes terminan el lunes a las 10:00.
  assertDeadline(
    '2026-11-27T17:00:00-03:00',
    '2026-11-30T10:00:00-03:00'
  );
});

test('SLA: permite vencer exactamente al cierre del viernes', () => {
  assertDeadline(
    '2026-11-27T15:30:00-03:00',
    '2026-11-27T17:30:00-03:00'
  );
});

test('SLA: omite una fecha configurada como no laborable', () => {
  const policy = createPolicy();

  // Excepción ficticia, no representa un feriado oficial.
  policy.exceptions.push({
    date: '2026-11-24',
    description: 'Día no laborable de prueba',
    isWorkingDay: false,
    opensAt: null,
    closesAt: null,
  });

  // Lunes 17:00: consume una hora.
  // Omite el martes y termina el miércoles a las 09:30.
  assertDeadline(
    '2026-11-23T17:00:00-03:00',
    '2026-11-25T09:30:00-03:00',
    policy
  );
});

test('SLA: una jornada especial permite trabajar un sábado', () => {
  const policy = createPolicy();

  policy.exceptions.push({
    date: '2026-11-28',
    description: 'Jornada especial de prueba',
    isWorkingDay: true,
    opensAt: '09:00',
    closesAt: '12:00',
  });

  // Consume 30 minutos el viernes y 90 minutos el sábado.
  assertDeadline(
    '2026-11-27T17:00:00-03:00',
    '2026-11-28T10:30:00-03:00',
    policy
  );
});

test('SLA: conserva el horario local al cruzar el cambio de hora', () => {
  // Santiago cambia de UTC-4 a UTC-3 durante este fin de semana.
  // Viernes: una hora; lunes: una hora.
  assertDeadline(
    '2026-09-04T16:30:00-04:00',
    '2026-09-07T09:30:00-03:00'
  );
});

test('SLA: rechaza fechas inválidas o sin zona horaria', () => {
  for (const startedAt of [
    '2026-11-23T09:00:00',
    'fecha-invalida',
    '2026-02-30T09:00:00-03:00',
  ]) {
    assert.throws(() => calculateDeadline({
      startedAt,
      priority: 'Crítica',
      policy: createPolicy(),
    }));
  }
});

test('SLA: rechaza configuraciones inválidas', () => {
  const invalidPolicies = [];

  const invalidZone = createPolicy();
  invalidZone.timezone = 'Zona/Inexistente';
  invalidPolicies.push(invalidZone);

  const invalidHours = createPolicy();
  invalidHours.schedule[0].closesAt = '08:00';
  invalidPolicies.push(invalidHours);

  const duplicatedDay = createPolicy();
  duplicatedDay.schedule.push({ ...duplicatedDay.schedule[0] });
  invalidPolicies.push(duplicatedDay);

  const invalidTarget = createPolicy();
  invalidTarget.targets[0].targetMinutes = 0;
  invalidPolicies.push(invalidTarget);

  const missingPriority = createPolicy();
  missingPriority.targets.pop();
  invalidPolicies.push(missingPriority);

  for (const policy of invalidPolicies) {
    assert.throws(() => calculateDeadline({
      startedAt: '2026-11-23T09:00:00-03:00',
      priority: 'Crítica',
      policy,
    }));
  }
});

test('SLA: prioridad Alta acumula cuatro horas laborales', () => {
  const result = calculateDeadline({
    startedAt: '2026-11-23T16:00:00-03:00',
    priority: 'Alta',
    policy: createPolicy(),
  });

  // Dos horas el lunes y dos el martes.
  assert.equal(
    Date.parse(result),
    Date.parse('2026-11-24T10:30:00-03:00')
  );
});

test('SLA: prioridad Media acumula ocho horas laborales', () => {
  const result = calculateDeadline({
    startedAt: '2026-11-27T14:30:00-03:00',
    priority: 'Media',
    policy: createPolicy(),
  });

  // Tres horas el viernes y cinco el lunes.
  assert.equal(
    Date.parse(result),
    Date.parse('2026-11-30T13:30:00-03:00')
  );
});

test('SLA: prioridad Baja acumula doce horas laborales', () => {
  const result = calculateDeadline({
    startedAt: '2026-11-23T08:30:00-03:00',
    priority: 'Baja',
    policy: createPolicy(),
  });

  // Nueve horas y media el lunes y dos horas y media el martes.
  assert.equal(
    Date.parse(result),
    Date.parse('2026-11-24T11:00:00-03:00')
  );
});

test('calcula dos jornadas completas de confirmación', () => {
  const policy = createPolicy();
  policy.confirmationDays = 2;

  const result = calculateConfirmationDueAt({
    resolvedAt: new Date('2026-12-14T15:00:00Z'),
    policy,
  });

  assert.equal(result, '2026-12-16 21:00:00.000');
});

test('respeta el horario de cierre del viernes', () => {
  const policy = createPolicy();
  policy.confirmationDays = 2;

  const result = calculateConfirmationDueAt({
    resolvedAt: new Date('2026-12-09T15:00:00Z'),
    policy,
  });

  assert.equal(result, '2026-12-11 20:30:00.000');
});

test('excluye el fin de semana del plazo de confirmación', () => {
  const policy = createPolicy();
  policy.confirmationDays = 2;

  const result = calculateConfirmationDueAt({
    resolvedAt: new Date('2026-12-11T15:00:00Z'),
    policy,
  });

  assert.equal(result, '2026-12-15 21:00:00.000');
});

test('excluye feriados del plazo de confirmación', () => {
  const policy = createPolicy();
  policy.confirmationDays = 2;

  policy.exceptions.push({
    date: '2026-12-14',
    isWorkingDay: false,
    opensAt: null,
    closesAt: null,
  });

  const result = calculateConfirmationDueAt({
    resolvedAt: new Date('2026-12-11T15:00:00Z'),
    policy,
  });

  assert.equal(result, '2026-12-16 21:00:00.000');
});

test('respeta un plazo personalizado de tres días', () => {
  const policy = createPolicy();
  policy.confirmationDays = 3;

  const result = calculateConfirmationDueAt({
    resolvedAt: new Date('2026-12-13T15:00:00Z'),
    policy,
  });

  assert.equal(result, '2026-12-16 21:00:00.000');
});

test('rechaza plazos de confirmación inválidos', () => {
  for (const days of [0, -1, 31, 1.5, null, '2']) {
    const policy = createPolicy();
    policy.confirmationDays = days;

    assert.throws(() => {
      calculateConfirmationDueAt({
        resolvedAt: new Date('2026-12-13T15:00:00Z'),
        policy,
      });
    }, /Plazo de confirmación inválido/);
  }
});

function createResolvedTicket() {
  return {
    slaPolicyId: 1,
    technicalPriority: 'Alta',
    slaPausedMs: 0,
    slaStartedAt: '2026-12-07T12:00:00.000Z',
    resolvedAt: '2026-12-07T14:00:00.000Z',
    slaDueAt: '2026-12-07T16:00:00.000Z',
  };
}

test('descuenta la espera laboral del solicitante', () => {
  const policy = createPolicy();
  policy.id = 1;

  const result = prepareReopening({
    ticket: createResolvedTicket(),
    policy,
    now: new Date('2026-12-08T13:00:00.000Z'),
  });

  assert.equal(result.pausedMs, 30600000);
  assert.equal(result.dueAt, '2026-12-08 15:00:00.000');
});

test('conserva el vencimiento de un SLA incumplido', () => {
  const policy = createPolicy();
  policy.id = 1;

  const ticket = createResolvedTicket();
  ticket.resolvedAt = '2026-12-07T17:00:00.000Z';

  const result = prepareReopening({
    ticket,
    policy,
    now: new Date('2026-12-08T13:00:00.000Z'),
  });

  assert.equal(result.dueAt, '2026-12-07 16:00:00.000');
});

test('permite reabrir solicitudes sin SLA', () => {
  const ticket = createResolvedTicket();

  ticket.slaPolicyId = null;
  ticket.slaStartedAt = null;
  ticket.slaDueAt = null;

  const result = prepareReopening({
    ticket,
    policy: null,
  });

  assert.equal(result.pausedMs, 0);
  assert.equal(result.dueAt, null);
});

test('excluye feriados durante la pausa del SLA', () => {
  const policy = createPolicy();
  policy.id = 1;

  policy.exceptions.push({
    date: '2026-12-08',
    isWorkingDay: false,
    opensAt: null,
    closesAt: null,
  });

  const result = prepareReopening({
    ticket: createResolvedTicket(),
    policy,
    now: new Date('2026-12-09T13:00:00.000Z'),
  });

  assert.equal(result.pausedMs, 30600000);
  assert.equal(result.dueAt, '2026-12-09 15:00:00.000');
});