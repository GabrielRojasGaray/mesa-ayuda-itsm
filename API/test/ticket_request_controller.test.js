'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const requestModel = require('../server/models/api_ticket_request');

const {
  list,
  getDetail,
} = require('../server/controllers/ticket_request_controller');

function createRequest() {

  return {
    user: {
      id: 2,
      role: 'usuario',
    },
    query: {},
    params: {
      id: '5',
    },
  };
}

function createResponse() {

  return {

    statusCode: 200,
    body: undefined,

    set() {
      return this;
    },

    status(code) {
      this.statusCode = code;
      return this;
    },

    json(body) {
      this.body = body;
      return this;
    },
  };
}

test('consulta solicitudes usando la identidad autenticada', async (t) => {

  const model = t.mock.method(
    requestModel,
    'findAllByRequester',
    async () => []
  );

  const req = createRequest();
  const res = createResponse();

  req.query.requesterId = 99;

  await list(req, res, assert.fail);

  assert.equal(res.statusCode, 200);

  assert.deepEqual(
    model.mock.calls[0].arguments[0],
    {
      requesterId: 2,
      status: null,
    }
  );

  assert.deepEqual(res.body.tickets, []);
});

test('permite filtrar solicitudes por estado', async (t) => {

  const model = t.mock.method(
    requestModel,
    'findAllByRequester',
    async () => []
  );

  const req = createRequest();
  const res = createResponse();

  req.query.status = 'En Proceso';

  await list(req, res, assert.fail);

  assert.equal(res.statusCode, 200);

  assert.deepEqual(
    model.mock.calls[0].arguments[0],
    {
      requesterId: 2,
      status: 'En Proceso',
    }
  );
});

test('rechaza filtros de estado inválidos', async (t) => {

  const model = t.mock.method(
    requestModel,
    'findAllByRequester',
    async () => []
  );

  const invalidStatuses = [
    'Cancelado',
    'Urgente',
    '',
    ['Abierto'],
    null,
  ];

  for (const status of invalidStatuses) {

    const req = createRequest();
    const res = createResponse();

    req.query.status = status;

    await list(req, res, assert.fail);

    assert.equal(res.statusCode, 400);
  }

  assert.equal(model.mock.callCount(), 0);
});

test('consulta el detalle usando solicitante y ticket', async (t) => {

  const model = t.mock.method(
    requestModel,
    'findByRequesterAndId',
    async () => ({
      id: 5,
      status: 'Resuelto',
      history: [],
    })
  );

  const req = createRequest();
  const res = createResponse();

  await getDetail(req, res, assert.fail);

  assert.equal(res.statusCode, 200);

  assert.deepEqual(
    model.mock.calls[0].arguments[0],
    {
      requesterId: 2,
      ticketId: 5,
    }
  );

  assert.equal(res.body.ticket.id, 5);
});

test('responde 404 cuando la solicitud no está disponible', async (t) => {

  t.mock.method(
    requestModel,
    'findByRequesterAndId',
    async () => null
  );

  const res = createResponse();

  await getDetail(
    createRequest(),
    res,
    assert.fail
  );

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.successful, false);
});

test('rechaza identificadores inválidos', async (t) => {

  const model = t.mock.method(
    requestModel,
    'findByRequesterAndId',
    async () => null
  );

  const invalidIds = [
    '0',
    '-1',
    'abc',
    '1.5',
    '4294967296',
  ];

  for (const id of invalidIds) {

    const req = createRequest();
    const res = createResponse();

    req.params.id = id;

    await getDetail(req, res, assert.fail);

    assert.equal(res.statusCode, 400);
  }

  assert.equal(model.mock.callCount(), 0);
});

test('delega los errores internos al middleware', async (t) => {

  const expectedError = new Error('Fallo simulado');

  t.mock.method(
    requestModel,
    'findAllByRequester',
    async () => {
      throw expectedError;
    }
  );

  const res = createResponse();

  let receivedError;

  await list(
    createRequest(),
    res,
    error => {
      receivedError = error;
    }
  );

  assert.equal(receivedError, expectedError);
  assert.equal(res.body, undefined);
});