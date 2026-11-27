'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const policyModel = require('../server/models/api_sla_policy');
const {
  saveException,
} = require('../server/controllers/sla_policy_controller');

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
    params: {
      id: '1',
      date: '2026-12-15',
    },
    user: {
      id: 6,
      role: 'administrador',
    },
    body: {
      description: 'Día no laborable de prueba',
      isWorkingDay: false,
      opensAt: null,
      closesAt: null,
    },
  };
}

test('SLA: rechaza fechas, descripciones y horarios inválidos', async (t) => {
  t.after(() => mock.restoreAll());

  const saveMock = mock.method(
    policyModel,
    'saveException',
    async () => true
  );

  const invalidRequests = [];

  for (const date of [
    '2026-02-30',
    '2026-13-01',
    '2026-2-01',
    '2026-12-15T08:30:00Z',
    '0001-01-01',
    'texto',
  ]) {
    const req = validRequest();
    req.params.date = date;
    invalidRequests.push(req);
  }

  const invalidId = validRequest();
  invalidId.params.id = 'abc';
  invalidRequests.push(invalidId);

  const invalidBodies = [
    { description: '' },
    { description: '   ' },
    { description: 'a'.repeat(201) },
    { description: null },
    { isWorkingDay: 'false' },
    { opensAt: '08:30' },
    { closesAt: '18:00' },
    {
      isWorkingDay: true,
      opensAt: null,
      closesAt: null,
    },
    {
      isWorkingDay: true,
      opensAt: '8:30',
      closesAt: '18:00',
    },
    {
      isWorkingDay: true,
      opensAt: '08:30',
      closesAt: '24:00',
    },
    {
      isWorkingDay: true,
      opensAt: '18:00',
      closesAt: '08:30',
    },
    {
      isWorkingDay: true,
      opensAt: '08:30',
      closesAt: '08:30',
    },
  ];

  for (const fields of invalidBodies) {
    const req = validRequest();
    Object.assign(req.body, fields);
    invalidRequests.push(req);
  }

  for (const req of invalidRequests) {
    const res = createResponse();

    await saveException(req, res, assert.fail);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
  }

  assert.equal(saveMock.mock.callCount(), 0);
});

test('SLA: guarda un día no laborable con la identidad autenticada', async (t) => {
  t.after(() => mock.restoreAll());

  const saveMock = mock.method(
    policyModel,
    'saveException',
    async () => true
  );

  const req = validRequest();

  req.body.description = '  Día no laborable de prueba  ';
  req.body.changedBy = 999;

  const res = createResponse();

  await saveException(req, res, assert.fail);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.successful, true);
  assert.equal(saveMock.mock.callCount(), 1);

  assert.deepEqual(
    saveMock.mock.calls[0].arguments[0],
    {
      policyId: 1,
      changedBy: 6,
      exception: {
        date: '2026-12-15',
        description: 'Día no laborable de prueba',
        isWorkingDay: false,
        opensAt: null,
        closesAt: null,
      },
    }
  );
});

test('SLA: guarda una jornada especial con horario propio', async (t) => {
  t.after(() => mock.restoreAll());

  const saveMock = mock.method(
    policyModel,
    'saveException',
    async () => true
  );

  const req = validRequest();

  req.body = {
    description: 'Jornada especial de prueba',
    isWorkingDay: true,
    opensAt: '09:00',
    closesAt: '13:00',
  };

  const res = createResponse();

  await saveException(req, res, assert.fail);

  assert.equal(res.statusCode, 200);

  assert.deepEqual(
    saveMock.mock.calls[0].arguments[0].exception,
    {
      date: '2026-12-15',
      description: 'Jornada especial de prueba',
      isWorkingDay: true,
      opensAt: '09:00',
      closesAt: '13:00',
    }
  );
});

test('SLA: responde 409 cuando no se permite editar la versión', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(policyModel, 'saveException', async () => false);

  const res = createResponse();

  await saveException(validRequest(), res, assert.fail);

  assert.equal(res.statusCode, 409);
  assert.equal(res.body.successful, false);
});

test('SLA: delega errores al guardar una excepción', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de excepción');

  mock.method(policyModel, 'saveException', async () => {
    throw expectedError;
  });

  const res = createResponse();
  let receivedError;
  let nextCalls = 0;

  await saveException(validRequest(), res, error => {
    receivedError = error;
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.equal(receivedError, expectedError);
  assert.equal(res.body, undefined);
});