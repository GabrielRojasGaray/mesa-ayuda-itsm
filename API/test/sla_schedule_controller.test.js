'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const policyModel = require('../server/models/api_sla_policy');
const {
  updateSchedule,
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
    params: { id: '1' },
    user: { id: 6, role: 'administrador' },
    body: {
      schedule: [
        { weekday: 5, opensAt: '08:30', closesAt: '17:30' },
        { weekday: 1, opensAt: '08:30', closesAt: '18:00' },
      ],
    },
  };
}

test('SLA: rechaza días y horarios inválidos sin consultar el modelo', async (t) => {
  t.after(() => mock.restoreAll());

  const updateMock = mock.method(
    policyModel,
    'updateSchedule',
    async () => true
  );

  const invalidSchedules = [
    null,
    [],
    [null],
    [{ weekday: 0, opensAt: '08:30', closesAt: '18:00' }],
    [{ weekday: 8, opensAt: '08:30', closesAt: '18:00' }],
    [{ weekday: '1', opensAt: '08:30', closesAt: '18:00' }],
    [{ weekday: 1, opensAt: '8:30', closesAt: '18:00' }],
    [{ weekday: 1, opensAt: '08:60', closesAt: '18:00' }],
    [{ weekday: 1, opensAt: '08:30', closesAt: '24:00' }],
    [{ weekday: 1, opensAt: '18:00', closesAt: '08:30' }],
    [{ weekday: 1, opensAt: '08:30', closesAt: '08:30' }],
    [
      { weekday: 1, opensAt: '08:30', closesAt: '18:00' },
      { weekday: 1, opensAt: '09:00', closesAt: '17:00' },
    ],
  ];

  for (const schedule of invalidSchedules) {
    const req = validRequest();
    req.body.schedule = schedule;

    const res = createResponse();

    await updateSchedule(req, res, assert.fail);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
  }

  const invalidId = validRequest();
  invalidId.params.id = 'abc';

  const res = createResponse();

  await updateSchedule(invalidId, res, assert.fail);

  assert.equal(res.statusCode, 400);
  assert.equal(updateMock.mock.callCount(), 0);
});

test('SLA: guarda el horario ordenado con la identidad autenticada', async (t) => {
  t.after(() => mock.restoreAll());

  const updateMock = mock.method(
    policyModel,
    'updateSchedule',
    async () => true
  );

  const req = validRequest();
  req.body.changedBy = 999;
  req.body.schedule[0].extra = 'ignorar';

  const res = createResponse();

  await updateSchedule(req, res, assert.fail);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.successful, true);
  assert.equal(updateMock.mock.callCount(), 1);

  assert.deepEqual(
    updateMock.mock.calls[0].arguments[0],
    {
      policyId: 1,
      changedBy: 6,
      schedule: [
        { weekday: 1, opensAt: '08:30', closesAt: '18:00' },
        { weekday: 5, opensAt: '08:30', closesAt: '17:30' },
      ],
    }
  );
});

test('SLA: responde 409 cuando no se permite editar el horario', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(policyModel, 'updateSchedule', async () => false);

  const res = createResponse();

  await updateSchedule(validRequest(), res, assert.fail);

  assert.equal(res.statusCode, 409);
  assert.equal(res.body.successful, false);
});

test('SLA: delega errores al guardar el horario', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de horario');

  mock.method(policyModel, 'updateSchedule', async () => {
    throw expectedError;
  });

  const res = createResponse();
  let receivedError;
  let nextCalls = 0;

  await updateSchedule(validRequest(), res, error => {
    receivedError = error;
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.equal(receivedError, expectedError);
  assert.equal(res.body, undefined);
});