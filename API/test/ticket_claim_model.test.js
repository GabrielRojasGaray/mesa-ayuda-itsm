'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/config/database');
const ticketModel = require('../server/models/api_ticket');

test('confirma la toma cuando se actualiza un ticket', async (t) => {
  t.after(() => mock.restoreAll());

  const executeMock = mock.method(
    db,
    'execute',
    async () => [{
      affectedRows: 1,
    }]
  );

  const result = await ticketModel.claim({
    ticketId: 4,
    userId: 7,
    technicalPriority: 'Alta',
  });

  assert.equal(result, true);
  assert.equal(executeMock.mock.callCount(), 1);

  assert.deepEqual(
    executeMock.mock.calls[0].arguments[1],
    [7, 'Alta', 4]
  );
});

test('devuelve false cuando no se puede tomar el ticket', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(
    db,
    'execute',
    async () => [{
      affectedRows: 0,
    }]
  );

  const result = await ticketModel.claim({
    ticketId: 4,
    userId: 7,
    technicalPriority: 'Media',
  });

  assert.equal(result, false);
});

test('propaga errores de la actualización', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de actualización');

  mock.method(db, 'execute', async () => {
    throw expectedError;
  });

  await assert.rejects(
    () => ticketModel.claim({
      ticketId: 4,
      userId: 7,
      technicalPriority: 'Baja',
    }),
    error => error === expectedError
  );
});