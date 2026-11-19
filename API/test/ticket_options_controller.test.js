'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const optionsModel = require('../server/models/api_ticket_options');
const {
  getOptions,
} = require('../server/controllers/ticket_options_controller');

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

test('obtiene opciones usando únicamente la identidad autenticada', async (t) => {
  t.after(() => mock.restoreAll());

  const options = {
    company: {
      id: 1,
      code: 'TSM',
      name: 'Transportes Santa María',
    },
    areas: [
      { id: 1, name: 'Operaciones y Logística' },
    ],
    categories: [
      { id: 1, name: 'ERP' },
    ],
  };

  const findMock = mock.method(
    optionsModel,
    'findForUser',
    async () => options
  );

  const req = {
    user: { id: 7, role: 'usuario' },
    query: {
      userId: 999,
      companyId: 999,
    },
  };

  const res = createResponse();

  await getOptions(req, res, assert.fail);

  assert.equal(findMock.mock.callCount(), 1);
  assert.deepEqual(findMock.mock.calls[0].arguments, [7]);

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');

  assert.deepEqual(res.body, {
    successful: true,
    ...options,
    urgencies: ['Baja', 'Media', 'Alta'],
  });
});

test('responde 403 si el usuario no tiene opciones disponibles', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(optionsModel, 'findForUser', async () => null);

  const req = {
    user: { id: 7, role: 'usuario' },
  };

  const res = createResponse();

  await getOptions(req, res, assert.fail);

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.successful, false);
});

test('delega errores internos sin responder desde el controlador', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de consulta');

  mock.method(optionsModel, 'findForUser', async () => {
    throw expectedError;
  });

  const req = {
    user: { id: 7, role: 'usuario' },
  };

  const res = createResponse();
  let receivedError;
  let nextCalls = 0;

  await getOptions(req, res, error => {
    receivedError = error;
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.equal(receivedError, expectedError);
  assert.equal(res.body, undefined);
});