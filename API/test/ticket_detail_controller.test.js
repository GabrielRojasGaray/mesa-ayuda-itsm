'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const ticketDetailModel = require('../server/models/api_ticket_detail');
const {
  getDetail,
} = require('../server/controllers/ticket_detail_controller');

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

test('rechaza identificadores inválidos sin consultar el modelo', async (t) => {
  t.after(() => mock.restoreAll());

  const findMock = mock.method(
    ticketDetailModel,
    'findById',
    async () => null
  );

  for (const id of ['0', '-1', '1.5', 'abc', '9007199254740992']) {
    const res = createResponse();

    await getDetail({ params: { id } }, res, assert.fail);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
  }

  assert.equal(findMock.mock.callCount(), 0);
});

test('responde 404 cuando el ticket no existe', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(ticketDetailModel, 'findById', async () => null);

  const res = createResponse();

  await getDetail(
    { params: { id: '999' } },
    res,
    assert.fail
  );

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.successful, false);
});

test('devuelve el detalle del ticket encontrado', async (t) => {
  t.after(() => mock.restoreAll());

  const ticket = {
    id: 2,
    code: 'TSM-0002',
    description: 'Problema ficticio del ERP.',
    assignedTo: 6,
    status: 'Abierto',
  };

  const findMock = mock.method(
    ticketDetailModel,
    'findById',
    async () => ticket
  );

  const res = createResponse();

  await getDetail(
    { params: { id: '2' } },
    res,
    assert.fail
  );

  assert.equal(findMock.mock.callCount(), 1);
  assert.deepEqual(findMock.mock.calls[0].arguments, [2]);

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.deepEqual(res.body, {
    successful: true,
    ticket,
  });
});

test('delega los errores internos sin responder', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de consulta');

  mock.method(ticketDetailModel, 'findById', async () => {
    throw expectedError;
  });

  const res = createResponse();
  let receivedError;
  let nextCalls = 0;

  await getDetail(
    { params: { id: '2' } },
    res,
    error => {
      receivedError = error;
      nextCalls += 1;
    }
  );

  assert.equal(nextCalls, 1);
  assert.equal(receivedError, expectedError);
  assert.equal(res.body, undefined);
});