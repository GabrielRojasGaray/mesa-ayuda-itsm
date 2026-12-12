'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  validateTransition,
} = require('../server/services/ticket_status');

function createData() {
  return {
    ticket: {
      status: 'Abierto',
      assignedTo: 4,
    },
    user: {
      id: 4,
      role: 'analista',
    },
    newStatus: 'En Proceso',
    solution: null,
  };
}

test('permite iniciar un ticket asignado al analista', () => {
  const data = createData();

  const result = validateTransition(data);

  assert.equal(result.valid, true);
});

test('rechaza modificar un ticket de otro analista', () => {
  const data = createData();

  data.user.id = 5;

  const result = validateTransition(data);

  assert.equal(result.valid, false);
  assert.equal(result.status, 403);
});

test('rechaza modificar tickets sin responsable', () => {
  const data = createData();

  data.ticket.assignedTo = null;

  const result = validateTransition(data);

  assert.equal(result.status, 409);
});

test('impide saltar directamente de Abierto a Resuelto', () => {
  const data = createData();

  data.newStatus = 'Resuelto';
  data.solution = 'Solución registrada';

  const result = validateTransition(data);

  assert.equal(result.status, 409);
});

test('exige una solución válida para resolver', () => {
  const data = createData();

  data.ticket.status = 'En Proceso';
  data.newStatus = 'Resuelto';

  const invalidSolutions = [
    null,
    undefined,
    '',
    '   ',
    123,
    'a'.repeat(5001),
  ];

  for (const solution of invalidSolutions) {
    data.solution = solution;

    const result = validateTransition(data);

    assert.equal(result.status, 400);
  }
});

test('permite resolver con una solución válida', () => {
  const data = createData();

  data.ticket.status = 'En Proceso';
  data.newStatus = 'Resuelto';
  data.solution = 'Se restableció el acceso al ERP.';

  const result = validateTransition(data);

  assert.equal(result.valid, true);
});

test('impide al analista cerrar un ticket', () => {
  const data = createData();

  data.ticket.status = 'Resuelto';
  data.newStatus = 'Cerrado';

  const result = validateTransition(data);

  assert.equal(result.status, 403);
});

test('permite al administrador cerrar un ticket resuelto', () => {
  const data = createData();

  data.user = {
    id: 6,
    role: 'administrador',
  };

  data.ticket.status = 'Resuelto';
  data.newStatus = 'Cerrado';

  const result = validateTransition(data);

  assert.equal(result.valid, true);
});

test('impide modificar un ticket cerrado', () => {
  const data = createData();

  data.ticket.status = 'Cerrado';

  const result = validateTransition(data);

  assert.equal(result.status, 409);
});

test('rechaza cambios realizados por un solicitante', () => {
  const data = createData();

  data.user.role = 'usuario';

  const result = validateTransition(data);

  assert.equal(result.status, 403);
});