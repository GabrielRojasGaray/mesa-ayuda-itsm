'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/config/database');
const ticketModel = require('../server/models/api_ticket');

test('devuelve el identificador del ticket insertado', async (t) => {
  t.after(() => mock.restoreAll());

  const executeMock = mock.method(
    db,
    'execute',
    async () => [{
      affectedRows: 1,
      insertId: 12,
    }]
  );

  const result = await ticketModel.create({
    requesterId: 1,
    areaId: 2,
    categoryId: 3,
    urgency: 'Alta',
    description: 'El ERP no permite guardar una operación.',
  });

  assert.deepEqual(result, { id: 12 });
  assert.equal(executeMock.mock.callCount(), 1);

  const parameters = executeMock.mock.calls[0].arguments[1];

  assert.deepEqual(parameters, [
    'Alta',
    'El ERP no permite guardar una operación.',
    2,
    3,
    1,
  ]);
});

test('devuelve null cuando no se inserta un ticket', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(
    db,
    'execute',
    async () => [{
      affectedRows: 0,
      insertId: 0,
    }]
  );

  const result = await ticketModel.create({
    requesterId: 1,
    areaId: 2,
    categoryId: 3,
    urgency: 'Media',
    description: 'Solicitud de soporte.',
  });

  assert.equal(result, null);
});

test('propaga los errores de la base de datos', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de MySQL');

  mock.method(db, 'execute', async () => {
    throw expectedError;
  });

  await assert.rejects(
    () => ticketModel.create({
      requesterId: 1,
      areaId: 2,
      categoryId: 3,
      urgency: 'Baja',
      description: 'Solicitud de soporte.',
    }),
    error => error === expectedError
  );
});