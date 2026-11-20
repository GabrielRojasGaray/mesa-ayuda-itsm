'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/config/database');
const ticketModel = require('../server/models/api_ticket');

test('confirma la asignación y envía los parámetros al modelo', async (t) => {
  t.after(() => mock.restoreAll());

  const executeMock = mock.method(
    db,
    'execute',
    async () => [{ affectedRows: 1 }]
  );

  const result = await ticketModel.assign({
    ticketId: 2,
    assignedTo: 5,
    technicalPriority: 'Alta',
  });

  assert.equal(result, true);
  assert.equal(executeMock.mock.callCount(), 1);

  assert.deepEqual(
    executeMock.mock.calls[0].arguments[1],
    [5, 'Alta', 2]
  );
});

test('devuelve false cuando no se puede asignar el ticket', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(
    db,
    'execute',
    async () => [{ affectedRows: 0 }]
  );

  const result = await ticketModel.assign({
    ticketId: 2,
    assignedTo: 5,
    technicalPriority: 'Media',
  });

  assert.equal(result, false);
});

test('propaga errores de la asignación', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de asignación');

  mock.method(db, 'execute', async () => {
    throw expectedError;
  });

  await assert.rejects(
    () => ticketModel.assign({
      ticketId: 2,
      assignedTo: 5,
      technicalPriority: 'Baja',
    }),
    error => error === expectedError
  );
});