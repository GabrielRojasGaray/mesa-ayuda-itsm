'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const notificationModel = require('../server/models/api_ticket_notification');

const db = require('../server/config/database');
const ticketModel = require('../server/models/api_ticket');

function createConnection(failAudit = false) {
  return {
    calls: [],
    commits: 0,
    rollbacks: 0,
    releases: 0,

    async beginTransaction() { },

    async execute(sql, parameters) {
      this.calls.push({ sql, parameters });

      if (sql.includes('FROM sla_configuration')) {
        return [[{ activePolicyId: 9 }]];
      }

      if (sql.includes('FROM tickets')) {
        return [[{
          id: 2,
          assignedTo: 4,
          technicalPriority: 'Alta',
          status: 'Abierto',
          slaPolicyId: 3,
          slaStartedAt: '2026-11-26 12:00:00.000',
          slaTargetMinutes: 240,
          slaDueAt: '2026-11-26 16:00:00.000',
        }]];
      }

      if (sql.includes('FROM users')) {
        return [[{ id: 5 }]];
      }

      if (
        failAudit &&
        sql.includes('INSERT INTO ticket_assignment_changes')
      ) {
        throw new Error('Fallo simulado de auditoría');
      }
      if (sql.includes('INSERT INTO ticket_assignment_changes')) {
        return [{ affectedRows: 1, insertId: 15 }];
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

test('reasigna conservando el SLA original con igual prioridad', async (t) => {
  t.after(() => mock.restoreAll());

  const connection = createConnection();

  mock.method(db, 'getConnection', async () => connection);

  const notification = mock.method(
    notificationModel,
    'create',
    async () => true
  );

  const result = await ticketModel.assign({
    ticketId: 2,
    assignedTo: 5,
    changedBy: 6,
    technicalPriority: 'Alta',
  });

  assert.equal(result, true);
  assert.equal(connection.commits, 1);
  assert.equal(connection.rollbacks, 0);
  assert.equal(connection.releases, 1);

  const update = connection.calls.find(call =>
    call.sql.includes('UPDATE tickets')
  );

  assert.deepEqual(update.parameters, [
    5,
    'Alta',
    3,
    '2026-11-26 12:00:00.000',
    240,
    '2026-11-26 16:00:00.000',
    'Abierto',
    2,
  ]);

  const audit = connection.calls.find(call =>
    call.sql.includes('INSERT INTO ticket_assignment_changes')
  );

  assert.deepEqual(audit.parameters.slice(0, 2), [2, 6]);

  assert.equal(notification.mock.callCount(), 1);

  assert.equal(
    notification.mock.calls[0].arguments[0],
    connection
  );

  assert.deepEqual(notification.mock.calls[0].arguments[1], {
    ticketId: 2,
    recipientId: 5,
    eventType: 'Asignacion',
    eventKey: 'Asignacion:15',
  });
});

test('solicita rollback si falla la auditoría de asignación', async (t) => {
  t.after(() => mock.restoreAll());

  const connection = createConnection(true);

  mock.method(db, 'getConnection', async () => connection);

  await assert.rejects(
    () => ticketModel.assign({
      ticketId: 2,
      assignedTo: 5,
      changedBy: 6,
      technicalPriority: 'Alta',
    }),
    /Fallo simulado de auditoría/
  );

  assert.equal(connection.commits, 0);
  assert.equal(connection.rollbacks, 1);
  assert.equal(connection.releases, 1);
});