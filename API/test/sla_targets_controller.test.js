'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const policyModel = require('../server/models/api_sla_policy');
const {
  updateTargets,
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
      targets: [
        { priority: 'Crítica', targetMinutes: 120 },
        { priority: 'Alta', targetMinutes: 240 },
        { priority: 'Media', targetMinutes: 480 },
        { priority: 'Baja', targetMinutes: 720 },
      ],
    },
  };
}

test('SLA: rechaza plazos incompletos, duplicados o inválidos', async (t) => {
  t.after(() => mock.restoreAll());

  const updateMock = mock.method(
    policyModel,
    'updateTargets',
    async () => true
  );

  const invalidRequests = [];

  const invalidId = validRequest();
  invalidId.params.id = 'abc';
  invalidRequests.push(invalidId);

  const missing = validRequest();
  missing.body.targets.pop();
  invalidRequests.push(missing);

  const duplicated = validRequest();
  duplicated.body.targets[0].priority = 'Alta';
  invalidRequests.push(duplicated);

  for (const value of [0, -1, 1.5, '120', 4294967296]) {
    const req = validRequest();
    req.body.targets[0].targetMinutes = value;
    invalidRequests.push(req);
  }

  const nullTarget = validRequest();
  nullTarget.body.targets[0] = null;
  invalidRequests.push(nullTarget);

  for (const req of invalidRequests) {
    const res = createResponse();

    await updateTargets(req, res, assert.fail);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
  }

  assert.equal(updateMock.mock.callCount(), 0);
});

test('SLA: actualiza usando la identidad del administrador autenticado', async (t) => {
  t.after(() => mock.restoreAll());

  const updateMock = mock.method(
    policyModel,
    'updateTargets',
    async () => true
  );

  const req = validRequest();
  req.body.changedBy = 999;
  req.body.targets[0].extra = 'ignorar';

  const res = createResponse();

  await updateTargets(req, res, assert.fail);

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.successful, true);
  assert.equal(updateMock.mock.callCount(), 1);

  assert.deepEqual(
    updateMock.mock.calls[0].arguments[0],
    {
      policyId: 1,
      changedBy: 6,
      targets: [
        { priority: 'Crítica', targetMinutes: 120 },
        { priority: 'Alta', targetMinutes: 240 },
        { priority: 'Media', targetMinutes: 480 },
        { priority: 'Baja', targetMinutes: 720 },
      ],
    }
  );
});

test('SLA: responde 409 si el modelo no permite editar la versión', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(policyModel, 'updateTargets', async () => false);

  const res = createResponse();

  await updateTargets(validRequest(), res, assert.fail);

  assert.equal(res.statusCode, 409);
  assert.equal(res.body.successful, false);
});

test('SLA: delega errores de actualización sin responder', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de actualización');

  mock.method(policyModel, 'updateTargets', async () => {
    throw expectedError;
  });

  const res = createResponse();
  let receivedError;
  let nextCalls = 0;

  await updateTargets(validRequest(), res, error => {
    receivedError = error;
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.equal(receivedError, expectedError);
  assert.equal(res.body, undefined);
});