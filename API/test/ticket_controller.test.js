'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const ticketModel = require('../server/models/api_ticket');
const ticketController = require('../server/controllers/ticket_controller');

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
    user: {
      id: 1,
      role: 'usuario',
    },
    body: {
      areaId: 1,
      categoryId: 1,
      urgency: 'Alta',
      description: 'El ERP no permite guardar una operación.',
    },
  };
}

test('rechaza datos de ticket incompletos sin consultar el modelo', async (t) => {
  t.after(() => mock.restoreAll());

  const createMock = mock.method(
    ticketModel,
    'create',
    async () => ({ id: 10 })
  );

  const req = validRequest();
  req.body = {};

  const res = createResponse();

  await ticketController.create(req, res, assert.fail);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.successful, false);
  assert.equal(createMock.mock.callCount(), 0);
});

test('rechaza valores inválidos en los campos del ticket', async (t) => {
  t.after(() => mock.restoreAll());

  const createMock = mock.method(
    ticketModel,
    'create',
    async () => ({ id: 10 })
  );

  const invalidFields = [
    { areaId: 0 },
    { areaId: '1' },
    { categoryId: -1 },
    { categoryId: 1.5 },
    { urgency: 'Crítica' },
    { description: '   ' },
    { description: 123 },
    { description: 'a'.repeat(5001) },
  ];

  for (const fields of invalidFields) {
    const req = validRequest();
    Object.assign(req.body, fields);

    const res = createResponse();

    await ticketController.create(req, res, assert.fail);

    assert.equal(
      res.statusCode,
      400,
      `Debía rechazar: ${JSON.stringify(fields)}`
    );
    assert.equal(res.body.successful, false);
  }

  assert.equal(createMock.mock.callCount(), 0);
});

test('rechaza una combinación que el modelo no puede insertar', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(ticketModel, 'create', async () => null);

  const res = createResponse();

  await ticketController.create(validRequest(), res, assert.fail);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.successful, false);
});

test('crea el ticket usando la identidad autenticada', async (t) => {
  t.after(() => mock.restoreAll());

  const createMock = mock.method(
    ticketModel,
    'create',
    async () => ({ id: 10 })
  );

  const req = validRequest();

  req.body.description = '  Necesito soporte para el ERP.  ';

  // Estos campos enviados por el cliente deben ignorarse.
  req.body.requesterId = 999;
  req.body.companyId = 999;
  req.body.status = 'Cerrado';

  const res = createResponse();

  await ticketController.create(req, res, assert.fail);

  assert.equal(createMock.mock.callCount(), 1);

  assert.deepEqual(
    createMock.mock.calls[0].arguments[0],
    {
      requesterId: 1,
      areaId: 1,
      categoryId: 1,
      urgency: 'Alta',
      description: 'Necesito soporte para el ERP.',
    }
  );

  assert.equal(res.statusCode, 201);

  assert.deepEqual(res.body, {
    successful: true,
    ticket: {
      id: 10,
      status: 'Abierto',
    },
  });
});

test('delega los errores internos sin responder desde el controlador', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de inserción');

  mock.method(ticketModel, 'create', async () => {
    throw expectedError;
  });

  const res = createResponse();
  let receivedError;
  let nextCalls = 0;

  await ticketController.create(validRequest(), res, error => {
    receivedError = error;
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.equal(receivedError, expectedError);
  assert.equal(res.body, undefined);
});