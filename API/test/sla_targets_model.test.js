'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/config/database');
const policyModel = require('../server/models/api_sla_policy');

function createTargets() {
  return [
    { priority: 'Crítica', targetMinutes: 120 },
    { priority: 'Alta', targetMinutes: 240 },
    { priority: 'Media', targetMinutes: 480 },
    { priority: 'Baja', targetMinutes: 720 },
  ];
}

function createConnection(policies) {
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
        return [createTargets()];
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

test('SLA: guarda plazos y auditoría dentro de una transacción', async (t) => {
  t.after(() => mock.restoreAll());

  const connection = createConnection([
    { id: 1, status: 'Borrador' },
  ]);

  mock.method(db, 'getConnection', async () => connection);

  const targets = createTargets();

  const result = await policyModel.updateTargets({
    policyId: 1,
    changedBy: 6,
    targets,
  });

  assert.equal(result, true);
  assert.equal(connection.started, true);
  assert.equal(connection.commits, 1);
  assert.equal(connection.rollbacks, 0);
  assert.equal(connection.releases, 1);

  assert.match(connection.calls[0].sql, /FOR UPDATE/);
  assert.deepEqual(connection.calls[0].parameters, [1]);

  const inserts = connection.calls.filter(call =>
    call.sql.includes('INSERT INTO sla_priority_targets')
  );

  assert.equal(inserts.length, 4);

  for (let index = 0; index < targets.length; index += 1) {
    assert.deepEqual(inserts[index].parameters, [
      1,
      targets[index].priority,
      targets[index].targetMinutes,
    ]);
  }

  const audit = connection.calls.find(call =>
    call.sql.includes('INSERT INTO sla_policy_changes')
  );

  assert.ok(audit);
  assert.deepEqual(audit.parameters.slice(0, 3), [1, 6, 'targets']);
  assert.deepEqual(JSON.parse(audit.parameters[3]), createTargets());
  assert.deepEqual(JSON.parse(audit.parameters[4]), targets);
});

test('SLA: no modifica versiones activas ni archivadas', async (t) => {
  t.after(() => mock.restoreAll());

  for (const status of ['Activa', 'Archivada']) {
    const connection = createConnection([{ id: 1, status }]);

    const connectionMock = mock.method(
      db,
      'getConnection',
      async () => connection
    );

    const result = await policyModel.updateTargets({
      policyId: 1,
      changedBy: 6,
      targets: createTargets(),
    });

    assert.equal(result, false);
    assert.equal(connection.calls.length, 1);
    assert.equal(connection.commits, 0);
    assert.equal(connection.rollbacks, 1);
    assert.equal(connection.releases, 1);

    connectionMock.mock.restore();
  }
});

test('SLA: no modifica una versión inexistente', async (t) => {
  t.after(() => mock.restoreAll());

  const connection = createConnection([]);

  mock.method(db, 'getConnection', async () => connection);

  const result = await policyModel.updateTargets({
    policyId: 999,
    changedBy: 6,
    targets: createTargets(),
  });

  assert.equal(result, false);
  assert.equal(connection.calls.length, 1);
  assert.equal(connection.commits, 0);
  assert.equal(connection.rollbacks, 1);
  assert.equal(connection.releases, 1);
});

test('SLA: solicita rollback si falla el registro de auditoría', async (t) => {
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
    () => policyModel.updateTargets({
      policyId: 1,
      changedBy: 6,
      targets: createTargets(),
    }),
    error => error === expectedError
  );

  assert.equal(connection.commits, 0);
  assert.equal(connection.rollbacks, 1);
  assert.equal(connection.releases, 1);
});
