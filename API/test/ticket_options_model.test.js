'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/config/database');
const optionsModel = require('../server/models/api_ticket_options');

test('devuelve null si no encuentra una empresa para el usuario', async (t) => {
  t.after(() => mock.restoreAll());

  const executeMock = mock.method(
    db,
    'execute',
    async () => [[]]
  );

  const result = await optionsModel.findForUser(7);

  assert.equal(result, null);
  assert.equal(executeMock.mock.callCount(), 1);
  assert.deepEqual(
    executeMock.mock.calls[0].arguments[1],
    [7]
  );
});

test('consulta las áreas con la empresa obtenida del usuario', async (t) => {
  t.after(() => mock.restoreAll());

  const company = {
    id: 2,
    code: 'PA',
    name: 'PetroAmerica',
  };

  const areas = [
    { id: 2, name: 'Administración y Finanzas' },
    { id: 5, name: 'Adquisición y Bodega' },
    { id: 3, name: 'HSEQ' },
    { id: 1, name: 'Operaciones y Logística' },
  ];

  const categories = [
    { id: 1, name: 'ERP' },
  ];

  const responses = [
    [[company]],
    [areas],
    [categories],
  ];

  const executeMock = mock.method(
    db,
    'execute',
    async () => {
      assert.ok(responses.length > 0, 'Consulta inesperada');
      return responses.shift();
    }
  );

  const result = await optionsModel.findForUser(7);

  assert.equal(executeMock.mock.callCount(), 3);

  assert.deepEqual(
    executeMock.mock.calls[0].arguments[1],
    [7]
  );

  assert.deepEqual(
    executeMock.mock.calls[1].arguments[1],
    [2]
  );

  assert.deepEqual(result, {
    company,
    areas,
    categories,
  });
});

test('devuelve catálogos vacíos sin inventar opciones', async (t) => {
  t.after(() => mock.restoreAll());

  const company = {
    id: 1,
    code: 'TSM',
    name: 'Transportes Santa María',
  };

  const responses = [
    [[company]],
    [[]],
    [[]],
  ];

  mock.method(db, 'execute', async () => {
    assert.ok(responses.length > 0, 'Consulta inesperada');
    return responses.shift();
  });

  const result = await optionsModel.findForUser(1);

  assert.deepEqual(result, {
    company,
    areas: [],
    categories: [],
  });
});

test('propaga errores de las consultas', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de MySQL');

  mock.method(db, 'execute', async () => {
    throw expectedError;
  });

  await assert.rejects(
    () => optionsModel.findForUser(7),
    error => error === expectedError
  );
});