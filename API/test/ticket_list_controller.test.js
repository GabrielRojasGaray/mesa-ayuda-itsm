'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const ticketListModel = require('../server/models/api_ticket_list');
const { list } = require('../server/controllers/ticket_list_controller');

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

function createRequest(role = 'analista') {
  return {
    user: {
      id: 4,
      role,
    },
    query: {},
  };
}

test('consulta tickets sin asignar cuando no se indica filtro', async (t) => {
  t.after(() => mock.restoreAll());

  const tickets = [
    {
      id: 3,
      code: 'PA-0003',
      assignedTo: null,
      status: 'Abierto',
    },
  ];

  const findMock = mock.method(
    ticketListModel,
    'findAll',
    async () => tickets
  );

  const res = createResponse();

  await list(createRequest(), res, assert.fail);

  assert.equal(findMock.mock.callCount(), 1);

  assert.deepEqual(
    findMock.mock.calls[0].arguments[0],
    {
      filter: 'unassigned',
      userId: 4,
    }
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');

  assert.deepEqual(res.body, {
    successful: true,
    tickets,
  });
});

test('consulta mis tickets usando únicamente la identidad autenticada', async (t) => {
  t.after(() => mock.restoreAll());

  const findMock = mock.method(
    ticketListModel,
    'findAll',
    async () => []
  );

  const req = createRequest();

  req.query = {
    filter: 'mine',
    userId: '999',
  };

  const res = createResponse();

  await list(req, res, assert.fail);

  assert.equal(res.statusCode, 200);

  assert.deepEqual(
    findMock.mock.calls[0].arguments[0],
    {
      filter: 'mine',
      userId: 4,
    }
  );
});

test('permite al administrador consultar todos los tickets', async (t) => {
  t.after(() => mock.restoreAll());

  const findMock = mock.method(
    ticketListModel,
    'findAll',
    async () => []
  );

  const req = createRequest('administrador');
  req.query.filter = 'all';

  const res = createResponse();

  await list(req, res, assert.fail);

  assert.equal(res.statusCode, 200);

  assert.deepEqual(
    findMock.mock.calls[0].arguments[0],
    {
      filter: 'all',
      userId: 4,
    }
  );
});

test('impide al analista consultar todos los tickets', async (t) => {
  t.after(() => mock.restoreAll());

  const findMock = mock.method(
    ticketListModel,
    'findAll',
    async () => []
  );

  const req = createRequest();
  req.query.filter = 'all';

  const res = createResponse();

  await list(req, res, assert.fail);

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.successful, false);
  assert.equal(findMock.mock.callCount(), 0);
});

test('rechaza filtros desconocidos o con formato inválido', async (t) => {
  t.after(() => mock.restoreAll());

  const findMock = mock.method(
    ticketListModel,
    'findAll',
    async () => []
  );

  const invalidFilters = [
    'unknown',
    '',
    ['mine', 'all'],
    { value: 'all' },
  ];

  for (const filter of invalidFilters) {
    const req = createRequest();
    req.query.filter = filter;

    const res = createResponse();

    await list(req, res, assert.fail);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
  }

  assert.equal(findMock.mock.callCount(), 0);
});

test('devuelve una lista vacía cuando no hay tickets', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(ticketListModel, 'findAll', async () => []);

  const res = createResponse();

  await list(createRequest(), res, assert.fail);

  assert.equal(res.statusCode, 200);

  assert.deepEqual(res.body, {
    successful: true,
    tickets: [],
  });
});

test('delega errores internos sin responder desde el controlador', async (t) => {
  t.after(() => mock.restoreAll());

  const expectedError = new Error('Fallo simulado de consulta');

  mock.method(ticketListModel, 'findAll', async () => {
    throw expectedError;
  });

  const res = createResponse();
  let receivedError;
  let nextCalls = 0;

  await list(createRequest(), res, error => {
    receivedError = error;
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.equal(receivedError, expectedError);
  assert.equal(res.body, undefined);
});