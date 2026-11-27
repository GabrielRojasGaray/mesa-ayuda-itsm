'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const policyModel = require('../server/models/api_sla_policy');
const {
  getDetail,
} = require('../server/controllers/sla_policy_controller');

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

test('SLA: rechaza identificadores inválidos sin consultar', async (t) => {
  t.after(() => mock.restoreAll());

  const findMock = mock.method(
    policyModel,
    'findById',
    async () => null
  );

  for (const id of ['0', '-1', 'abc', '1.5', '9007199254740992']) {
    const res = createResponse();

    await getDetail({ params: { id } }, res, assert.fail);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
  }

  assert.equal(findMock.mock.callCount(), 0);
});

test('SLA: responde 404 si la configuración no existe', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(policyModel, 'findById', async () => null);

  const res = createResponse();

  await getDetail(
    { params: { id: '999' } },
    res,
    assert.fail
  );

  assert.equal(res.statusCode, 404);
  assert.equal(res.body.successful, false);
});

test('SLA: devuelve la configuración encontrada', async (t) => {
  t.after(() => mock.restoreAll());

  const policy = {
    id: 1,
    name: 'Calendario de prueba',
    timezone: 'America/Santiago',
    status: 'Borrador',
    schedule: [],
    exceptions: [],
    targets: [],
  };

  const findMock = mock.method(
    policyModel,
    'findById',
    async () => policy
  );

  const res = createResponse();

  await getDetail(
    { params: { id: '1' } },
    res,
    assert.fail
  );

  assert.equal(findMock.mock.callCount(), 1);
  assert.deepEqual(findMock.mock.calls[0].arguments, [1]);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');

  assert.deepEqual(res.body, {
    successful: true,
    policy,
  });
});

test('SLA: delega errores internos sin responder', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de consulta');

  mock.method(policyModel, 'findById', async () => {
    throw expectedError;
  });

  const res = createResponse();
  let receivedError;
  let nextCalls = 0;

  await getDetail(
    { params: { id: '1' } },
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