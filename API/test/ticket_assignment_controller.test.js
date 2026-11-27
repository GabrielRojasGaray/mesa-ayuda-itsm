'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const ticketModel = require('../server/models/api_ticket');
const {
  assign,
} = require('../server/controllers/ticket_assignment_controller');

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
    params: { id: '2' },
    user: { id: 6, role: 'administrador' },
    body: {
      assignedTo: 5,
      technicalPriority: 'Alta',
    },
  };
}

test('rechaza identificadores y prioridades inválidos', async (t) => {
  t.after(() => mock.restoreAll());

  const assignMock = mock.method(
    ticketModel,
    'assign',
    async () => true
  );

  const invalidCases = [
    { id: '0' },
    { id: 'abc' },
    { id: '1.5' },
    { id: '9007199254740992' },
    { assignedTo: 0 },
    { assignedTo: -1 },
    { assignedTo: '5' },
    { assignedTo: 1.5 },
    { technicalPriority: 'Urgente' },
    { technicalPriority: null },
  ];

  for (const fields of invalidCases) {
    const req = validRequest();

    if (Object.hasOwn(fields, 'id')) {
      req.params.id = fields.id;
    }

    if (Object.hasOwn(fields, 'assignedTo')) {
      req.body.assignedTo = fields.assignedTo;
    }

    if (Object.hasOwn(fields, 'technicalPriority')) {
      req.body.technicalPriority = fields.technicalPriority;
    }

    const res = createResponse();

    await assign(req, res, assert.fail);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
  }

  assert.equal(assignMock.mock.callCount(), 0);
});

test('asigna el responsable solicitado por el administrador', async (t) => {
  t.after(() => mock.restoreAll());

  const assignMock = mock.method(
    ticketModel,
    'assign',
    async () => true
  );

  const res = createResponse();

  await assign(validRequest(), res, assert.fail);

  assert.equal(assignMock.mock.callCount(), 1);

  assert.deepEqual(
    assignMock.mock.calls[0].arguments[0],
    {
      ticketId: 2,
      assignedTo: 5,
      changedBy: 6,
      technicalPriority: 'Alta',
    }
  );

  assert.equal(res.statusCode, 200);

  assert.deepEqual(res.body, {
    successful: true,
    ticket: {
      id: 2,
      assignedTo: 5,
      technicalPriority: 'Alta',
    },
  });
});

test('permite que el administrador se elija como responsable', async (t) => {
  t.after(() => mock.restoreAll());

  const assignMock = mock.method(
    ticketModel,
    'assign',
    async () => true
  );

  const req = validRequest();
  req.body.assignedTo = req.user.id;

  const res = createResponse();

  await assign(req, res, assert.fail);

  assert.equal(res.statusCode, 200);
  assert.equal(
    assignMock.mock.calls[0].arguments[0].assignedTo,
    req.user.id
  );
});

test('responde 409 cuando el modelo rechaza la asignación', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(ticketModel, 'assign', async () => false);

  const res = createResponse();

  await assign(validRequest(), res, assert.fail);

  assert.equal(res.statusCode, 409);
  assert.equal(res.body.successful, false);
});

test('delega los errores internos sin responder', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de actualización');

  mock.method(ticketModel, 'assign', async () => {
    throw expectedError;
  });

  const res = createResponse();
  let receivedError;
  let nextCalls = 0;

  await assign(validRequest(), res, error => {
    receivedError = error;
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.equal(receivedError, expectedError);
  assert.equal(res.body, undefined);
});