'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/config/database');
const policyModel = require('../server/models/api_sla_policy');

function createSchedule() {
  return [
    { weekday: 1, opensAt: '08:30', closesAt: '18:00' },
    { weekday: 5, opensAt: '08:30', closesAt: '17:30' },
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
        return [createSchedule()];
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

test('SLA: guarda horario y auditoría en una transacción', async (t) => {
  t.after(() => mock.restoreAll());

  const connection = createConnection([
    { id: 1, status: 'Borrador' },
  ]);

  mock.method(db, 'getConnection', async () => connection);

  const schedule = createSchedule();

  const result = await policyModel.updateSchedule({
    policyId: 1,
    changedBy: 6,
    schedule,
  });

  assert.equal(result, true);
  assert.equal(connection.started, true);
  assert.equal(connection.commits, 1);
  assert.equal(connection.rollbacks, 0);
  assert.equal(connection.releases, 1);

  assert.match(connection.calls[0].sql, /FOR UPDATE/);
  assert.deepEqual(connection.calls[0].parameters, [1]);

  const deletion = connection.calls.find(call =>
    call.sql.includes('DELETE FROM sla_weekly_schedule')
  );

  assert.ok(deletion);
  assert.deepEqual(deletion.parameters, [1]);

  const inserts = connection.calls.filter(call =>
    call.sql.includes('INSERT INTO sla_weekly_schedule')
  );

  assert.equal(inserts.length, schedule.length);

  for (let index = 0; index < schedule.length; index += 1) {
    assert.deepEqual(inserts[index].parameters, [
      1,
      schedule[index].weekday,
      schedule[index].opensAt,
      schedule[index].closesAt,
    ]);
  }

  const audit = connection.calls.find(call =>
    call.sql.includes('INSERT INTO sla_policy_changes')
  );

  assert.ok(audit);
  assert.deepEqual(audit.parameters.slice(0, 3), [1, 6, 'schedule']);
  assert.deepEqual(JSON.parse(audit.parameters[3]), createSchedule());
  assert.deepEqual(JSON.parse(audit.parameters[4]), schedule);
});

test('SLA: rechaza editar horarios de versiones activas o archivadas', async (t) => {
  t.after(() => mock.restoreAll());

  for (const status of ['Activa', 'Archivada']) {
    const connection = createConnection([{ id: 1, status }]);

    const connectionMock = mock.method(
      db,
      'getConnection',
      async () => connection
    );

    const result = await policyModel.updateSchedule({
      policyId: 1,
      changedBy: 6,
      schedule: createSchedule(),
    });

    assert.equal(result, false);
    assert.equal(connection.calls.length, 1);
    assert.equal(connection.commits, 0);
    assert.equal(connection.rollbacks, 1);
    assert.equal(connection.releases, 1);

    connectionMock.mock.restore();
  }
});

test('SLA: rechaza editar el horario de una versión inexistente', async (t) => {
  t.after(() => mock.restoreAll());

  const connection = createConnection([]);

  mock.method(db, 'getConnection', async () => connection);

  const result = await policyModel.updateSchedule({
    policyId: 999,
    changedBy: 6,
    schedule: createSchedule(),
  });

  assert.equal(result, false);
  assert.equal(connection.calls.length, 1);
  assert.equal(connection.commits, 0);
  assert.equal(connection.rollbacks, 1);
  assert.equal(connection.releases, 1);
});

test('SLA: solicita rollback si falla una inserción del horario', async (t) => {
  t.after(() => mock.restoreAll());

  const connection = createConnection([
    { id: 1, status: 'Borrador' },
  ]);

  const originalExecute = connection.execute.bind(connection);
  const expectedError = new Error('Fallo simulado de inserción');

  connection.execute = async (sql, parameters) => {
    if (sql.includes('INSERT INTO sla_weekly_schedule')) {
      throw expectedError;
    }

    return originalExecute(sql, parameters);
  };

  mock.method(db, 'getConnection', async () => connection);

  await assert.rejects(
    () => policyModel.updateSchedule({
      policyId: 1,
      changedBy: 6,
      schedule: createSchedule(),
    }),
    error => error === expectedError
  );

  assert.equal(connection.commits, 0);
  assert.equal(connection.rollbacks, 1);
  assert.equal(connection.releases, 1);
});
