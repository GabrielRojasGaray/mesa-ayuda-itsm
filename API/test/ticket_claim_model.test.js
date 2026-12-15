'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const notificationModel = require('../server/models/api_ticket_notification');

const db = require('../server/config/database');
const policyModel = require('../server/models/api_sla_policy');
const ticketModel = require('../server/models/api_ticket');

test('toma el ticket y guarda SLA y auditoría juntos', async (t) => {
  t.after(() => mock.restoreAll());

  const calls = [];
  let committed = false;
  let released = false;

  const connection = {
    async beginTransaction() { },

    async execute(sql, parameters) {
      calls.push({ sql, parameters });

      if (sql.includes('FROM sla_configuration')) {
        return [[{ activePolicyId: 3 }]];
      }

      if (sql.includes('FROM tickets')) {
        return [[{
          id: 4,
          assignedTo: null,
          requesterId: 2,
          technicalPriority: null,
          status: 'Abierto',
          slaPolicyId: null,
          slaStartedAt: null,
          slaTargetMinutes: null,
          slaDueAt: null,
        }]];
      }

      if (sql.includes('FROM users')) {
        return [[{ id: 7 }]];
      }

      if (sql.includes('INSERT INTO ticket_status_changes')) {
        return [{ affectedRows: 1, insertId: 25 }];
      }

      return [{ affectedRows: 1 }];
    },

    async commit() {
      committed = true;
    },

    async rollback() {
      assert.fail('No debía solicitar rollback');
    },

    release() {
      released = true;
    },
  };

  mock.method(db, 'getConnection', async () => connection);

  mock.method(policyModel, 'findById', async () => ({
    id: 3,
    status: 'Activa',
    timezone: 'America/Santiago',
    schedule: [
      { weekday: 1, opensAt: '08:30', closesAt: '18:00' },
      { weekday: 2, opensAt: '08:30', closesAt: '18:00' },
      { weekday: 3, opensAt: '08:30', closesAt: '18:00' },
      { weekday: 4, opensAt: '08:30', closesAt: '18:00' },
      { weekday: 5, opensAt: '08:30', closesAt: '17:30' },
    ],
    exceptions: [],
    targets: [
      { priority: 'Crítica', targetMinutes: 120 },
      { priority: 'Alta', targetMinutes: 240 },
      { priority: 'Media', targetMinutes: 480 },
      { priority: 'Baja', targetMinutes: 720 },
    ],
  }));

  const notification = mock.method(
    notificationModel,
    'create',
    async () => true
  );

  const result = await ticketModel.claim({
    ticketId: 4,
    userId: 7,
    technicalPriority: 'Alta',
  });

  assert.equal(result, true);
  assert.equal(committed, true);
  assert.equal(released, true);

  const update = calls.find(call =>
    call.sql.includes('UPDATE tickets')
  );

  assert.ok(update);
  assert.deepEqual(update.parameters.slice(0, 3), [7, 'Alta', 3]);
  assert.equal(update.parameters[4], 240);

  const audit = calls.find(call =>
    call.sql.includes('INSERT INTO ticket_assignment_changes')
  );

  assert.ok(audit);
  assert.deepEqual(audit.parameters.slice(0, 2), [4, 7]);

  // Comprobar el inicio automático de la atención.
  assert.equal(update.parameters[6], 'En Proceso');

  const statusAudit = calls.find(call =>
    call.sql.includes('INSERT INTO ticket_status_changes')
  );

  assert.ok(statusAudit);

  assert.deepEqual(statusAudit.parameters, [
    4,
    7,
    'Abierto',
    'En Proceso',
    'Inicio',
    null,
  ]);
  assert.equal(notification.mock.callCount(), 1);

  assert.equal(
    notification.mock.calls[0].arguments[0],
    connection
  );

  assert.deepEqual(notification.mock.calls[0].arguments[1], {
    ticketId: 4,
    recipientId: 2,
    eventType: 'Inicio',
    eventKey: 'Estado:25',
  });

});



test('no permite tomar un ticket que ya tiene responsable', async (t) => {
  t.after(() => mock.restoreAll());

  let rolledBack = false;
  let released = false;

  mock.method(db, 'getConnection', async () => ({
    async beginTransaction() { },

    async execute(sql) {
      if (sql.includes('FROM sla_configuration')) {
        return [[{ activePolicyId: 3 }]];
      }

      return [[{
        id: 4,
        assignedTo: 8,
        status: 'Abierto',
      }]];
    },

    async commit() {
      assert.fail('No debía confirmar');
    },

    async rollback() {
      rolledBack = true;
    },

    release() {
      released = true;
    },
  }));

  const result = await ticketModel.claim({
    ticketId: 4,
    userId: 7,
    technicalPriority: 'Alta',
  });

  assert.equal(result, false);
  assert.equal(rolledBack, true);
  assert.equal(released, true);
});