'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/config/database');
const policyModel = require('../server/models/api_sla_policy');

function createException() {
  return {
    date: '2026-12-15',
    description: 'Día no laborable de prueba',
    isWorkingDay: false,
    opensAt: null,
    closesAt: null,
  };
}

function createConnection(policies, previousRows = []) {
  return {
    calls: [],
    commits: 0,
    rollbacks: 0,
    releases: 0,
    started: false,

    async beginTransaction() {
      this.started = true;
    },

    async execute(sql, parameters) {
      this.calls.push({ sql, parameters });

      if (this.calls.length === 1) {
        return [policies];
      }

      if (this.calls.length === 2) {
        return [previousRows];
      }

      return [{ affectedRows: 1 }];
    },

    async commit() {
      this.commits += 1;
    },

    async rollback() {
      this.rollbacks += 1;
    },

    release() {
      this.releases += 1;
    },
  };
}

test('SLA: crea una excepción y registra su auditoría', async (t) => {
  t.after(() => mock.restoreAll());

  const connection = createConnection([
    { id: 1, status: 'Borrador' },
  ]);

  mock.method(db, 'getConnection', async () => connection);

  const exception = createException();

  const result = await policyModel.saveException({
    policyId: 1,
    changedBy: 6,
    exception,
  });

  assert.equal(result, true);
  assert.equal(connection.started, true);
  assert.equal(connection.commits, 1);
  assert.equal(connection.rollbacks, 0);
  assert.equal(connection.releases, 1);
  assert.match(connection.calls[0].sql, /FOR UPDATE/);

  const insertion = connection.calls.find(call =>
    call.sql.includes('INSERT INTO sla_date_exceptions')
  );

  assert.ok(insertion);

  assert.deepEqual(insertion.parameters, [
    1,
    exception.date,
    exception.description,
    false,
    null,
    null,
  ]);

  const audit = connection.calls.find(call =>
    call.sql.includes('INSERT INTO sla_policy_changes')
  );

  assert.ok(audit);
  assert.deepEqual(audit.parameters.slice(0, 3), [1, 6, 'exceptions']);
  assert.equal(JSON.parse(audit.parameters[3]), null);
  assert.deepEqual(JSON.parse(audit.parameters[4]), exception);
});

test('SLA: actualiza una excepción y conserva su valor anterior en auditoría', async (t) => {
  t.after(() => mock.restoreAll());

  const previous = {
    date: '2026-12-15',
    description: 'Horario anterior',
    isWorkingDay: 1,
    opensAt: '09:00',
    closesAt: '13:00',
  };

  const connection = createConnection(
    [{ id: 1, status: 'Borrador' }],
    [previous]
  );

  mock.method(db, 'getConnection', async () => connection);

  const exception = createException();

  const result = await policyModel.saveException({
    policyId: 1,
    changedBy: 6,
    exception,
  });

  assert.equal(result, true);

  const update = connection.calls.find(call =>
    call.sql.includes('UPDATE sla_date_exceptions')
  );

  assert.ok(update);

  assert.deepEqual(update.parameters, [
    exception.description,
    false,
    null,
    null,
    1,
    exception.date,
  ]);

  assert.equal(
    connection.calls.some(call =>
      call.sql.includes('INSERT INTO sla_date_exceptions')
    ),
    false
  );

  const audit = connection.calls.find(call =>
    call.sql.includes('INSERT INTO sla_policy_changes')
  );

  assert.ok(audit);

  assert.deepEqual(JSON.parse(audit.parameters[3]), {
    ...previous,
    isWorkingDay: true,
  });

  assert.deepEqual(JSON.parse(audit.parameters[4]), exception);
  assert.equal(connection.commits, 1);
  assert.equal(connection.releases, 1);
});

test('SLA: rechaza excepciones en versiones activas o archivadas', async (t) => {
  t.after(() => mock.restoreAll());

  for (const status of ['Activa', 'Archivada']) {
    const connection = createConnection([{ id: 1, status }]);

    const connectionMock = mock.method(
      db,
      'getConnection',
      async () => connection
    );

    const result = await policyModel.saveException({
      policyId: 1,
      changedBy: 6,
      exception: createException(),
    });

    assert.equal(result, false);
    assert.equal(connection.calls.length, 1);
    assert.equal(connection.commits, 0);
    assert.equal(connection.rollbacks, 1);
    assert.equal(connection.releases, 1);

    connectionMock.mock.restore();
  }
});

test('SLA: rechaza una excepción para una versión inexistente', async (t) => {
  t.after(() => mock.restoreAll());

  const connection = createConnection([]);

  mock.method(db, 'getConnection', async () => connection);

  const result = await policyModel.saveException({
    policyId: 999,
    changedBy: 6,
    exception: createException(),
  });

  assert.equal(result, false);
  assert.equal(connection.calls.length, 1);
  assert.equal(connection.commits, 0);
  assert.equal(connection.rollbacks, 1);
  assert.equal(connection.releases, 1);
});

test('SLA: solicita rollback si falla la auditoría de una excepción', async (t) => {
  t.after(() => mock.restoreAll());

  const connection = createConnection([
    { id: 1, status: 'Borrador' },
  ]);

  const originalExecute = connection.execute.bind(connection);
  const expectedError = new Error('Fallo simulado de auditoría');

  connection.execute = async (sql, parameters) => {
    if (sql.includes('INSERT INTO sla_policy_changes')) {
      throw expectedError;
    }

    return originalExecute(sql, parameters);
  };

  mock.method(db, 'getConnection', async () => connection);

  await assert.rejects(
    () => policyModel.saveException({
      policyId: 1,
      changedBy: 6,
      exception: createException(),
    }),
    error => error === expectedError
  );

  assert.equal(connection.commits, 0);
  assert.equal(connection.rollbacks, 1);
  assert.equal(connection.releases, 1);
});