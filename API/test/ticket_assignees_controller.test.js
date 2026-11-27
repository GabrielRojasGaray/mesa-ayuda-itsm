'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const assigneesModel = require('../server/models/api_ticket_assignees');
const {
  list,
} = require('../server/controllers/ticket_assignees_controller');

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,

    status(code) {
      this.statusCode = code;
      return this;
    },

    set(name, value) {
      this.headers[name] = value;
      return this;
    },

    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('devuelve los responsables obtenidos del modelo', async (t) => {
  t.after(() => mock.restoreAll());

  const assignees = [
    { id: 4, name: 'Analista de prueba 1', role: 'analista' },
    { id: 6, name: 'Administrador de prueba', role: 'administrador' },
  ];

  const findMock = mock.method(
    assigneesModel,
    'findActive',
    async () => assignees
  );

  const res = createResponse();

  await list({}, res, assert.fail);

  assert.equal(findMock.mock.callCount(), 1);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');

  assert.deepEqual(res.body, {
    successful: true,
    assignees,
  });
});

test('devuelve una lista vacía si no hay responsables disponibles', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(assigneesModel, 'findActive', async () => []);

  const res = createResponse();

  await list({}, res, assert.fail);

  assert.deepEqual(res.body, {
    successful: true,
    assignees: [],
  });
});

test('delega errores internos sin responder desde el controlador', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de consulta');

  mock.method(assigneesModel, 'findActive', async () => {
    throw expectedError;
  });

  const res = createResponse();
  let receivedError;
  let nextCalls = 0;

  await list({}, res, error => {
    receivedError = error;
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.equal(receivedError, expectedError);
  assert.equal(res.body, undefined);
});