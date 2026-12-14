'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const ticketModel = require('../server/models/api_ticket');
const {
  claim,
} = require('../server/controllers/ticket_claim_controller');

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,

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

function validRequest() {
  return {
    params: { id: '4' },
    user: { id: 7, role: 'analista' },
    body: { technicalPriority: 'Alta' },
  };
}

test('rechaza identificadores y prioridades inválidos', async (t) => {
  t.after(() => mock.restoreAll());

  const claimMock = mock.method(
    ticketModel,
    'claim',
    async () => true
  );

  const invalidCases = [
    { id: '0', priority: 'Alta' },
    { id: '-1', priority: 'Alta' },
    { id: '1.5', priority: 'Alta' },
    { id: 'abc', priority: 'Alta' },
    { id: '9007199254740992', priority: 'Alta' },
    { id: '4', priority: 'Urgente' },
    { id: '4', priority: undefined },
  ];

  for (const item of invalidCases) {
    const req = validRequest();
    req.params.id = item.id;
    req.body.technicalPriority = item.priority;

    const res = createResponse();

    await claim(req, res, assert.fail);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
  }

  assert.equal(claimMock.mock.callCount(), 0);
});

test('toma el ticket únicamente para el usuario autenticado', async (t) => {
  t.after(() => mock.restoreAll());

  const claimMock = mock.method(
    ticketModel,
    'claim',
    async () => true
  );

  const req = validRequest();
  req.body.assignedTo = 999;

  const res = createResponse();

  await claim(req, res, assert.fail);

  assert.equal(claimMock.mock.callCount(), 1);

  assert.deepEqual(
    claimMock.mock.calls[0].arguments[0],
    {
      ticketId: 4,
      userId: 7,
      technicalPriority: 'Alta',
    }
  );

  assert.equal(res.statusCode, 200);

  assert.deepEqual(res.body, {
    successful: true,
    ticket: {
      id: 4,
      assignedTo: 7,
      technicalPriority: 'Alta',
      status: 'En Proceso',
    },
  });
});

test('responde 409 cuando el modelo no realiza la asignación', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(ticketModel, 'claim', async () => false);

  const res = createResponse();

  await claim(validRequest(), res, assert.fail);

  assert.equal(res.statusCode, 409);
  assert.equal(res.body.successful, false);
});

test('delega errores internos sin responder desde el controlador', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de asignación');

  mock.method(ticketModel, 'claim', async () => {
    throw expectedError;
  });

  const res = createResponse();
  let receivedError;
  let nextCalls = 0;

  await claim(validRequest(), res, error => {
    receivedError = error;
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.equal(receivedError, expectedError);
  assert.equal(res.body, undefined);
});