'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/config/database');
const ticketModel = require('../server/models/api_ticket');

const notificationModel = require('../server/models/api_ticket_notification');

function prepareConnection(t) {
  const connection = {
    beginTransaction: t.mock.fn(async () => { }),
    execute: (...args) => db.execute(...args),
    commit: t.mock.fn(async () => { }),
    rollback: t.mock.fn(async () => { }),
    release: t.mock.fn(() => { }),
  };

  t.mock.method(db, 'getConnection', async () => connection);

  const notification = t.mock.method(
    notificationModel,
    'create',
    async () => true
  );

  return {
    connection,
    notification,
  };
}

test('devuelve el identificador del ticket insertado', async (t) => {
  t.after(() => mock.restoreAll());
  const { connection, notification } = prepareConnection(t);

  const executeMock = mock.method(
    db,
    'execute',
    async () => [{
      affectedRows: 1,
      insertId: 12,
    }]
  );

  const result = await ticketModel.create({
    requesterId: 1,
    areaId: 2,
    categoryId: 3,
    urgency: 'Alta',
    description: 'El ERP no permite guardar una operación.',
  });

  assert.deepEqual(result, { id: 12 });
  assert.equal(executeMock.mock.callCount(), 1);

  const parameters = executeMock.mock.calls[0].arguments[1];

  assert.deepEqual(parameters, [
    'Alta',
    'El ERP no permite guardar una operación.',
    2,
    3,
    1,
  ]);

  assert.equal(connection.commit.mock.callCount(), 1);
  assert.equal(connection.rollback.mock.callCount(), 0);
  assert.equal(connection.release.mock.callCount(), 1);
  assert.equal(notification.mock.callCount(), 1);

  assert.equal(
    notification.mock.calls[0].arguments[0],
    connection
  );

  assert.deepEqual(notification.mock.calls[0].arguments[1], {
    ticketId: 12,
    recipientId: 1,
    eventType: 'Creacion',
    eventKey: 'Creacion:12',
    details: {
      description: 'El ERP no permite guardar una operación.',
    },
  });
});



test('devuelve null cuando no se inserta un ticket', async (t) => {
  t.after(() => mock.restoreAll());
  const { connection, notification } = prepareConnection(t);

  mock.method(
    db,
    'execute',
    async () => [{
      affectedRows: 0,
      insertId: 0,
    }]
  );

  const result = await ticketModel.create({
    requesterId: 1,
    areaId: 2,
    categoryId: 3,
    urgency: 'Media',
    description: 'Solicitud de soporte.',
  });

  assert.equal(result, null);


  assert.equal(connection.commit.mock.callCount(), 0);
  assert.equal(connection.rollback.mock.callCount(), 1);
  assert.equal(connection.release.mock.callCount(), 1);
  assert.equal(notification.mock.callCount(), 0);
});


test('propaga los errores de la base de datos', async (t) => {
  t.after(() => mock.restoreAll());
  const { connection, notification } = prepareConnection(t);

  const expectedError = new Error('Fallo simulado de MySQL');

  mock.method(db, 'execute', async () => {
    throw expectedError;
  });

  await assert.rejects(
    () => ticketModel.create({
      requesterId: 1,
      areaId: 2,
      categoryId: 3,
      urgency: 'Baja',
      description: 'Solicitud de soporte.',
    }),
    error => error === expectedError
  );


  assert.equal(connection.commit.mock.callCount(), 0);
  assert.equal(connection.rollback.mock.callCount(), 1);
  assert.equal(connection.release.mock.callCount(), 1);
  assert.equal(notification.mock.callCount(), 0);

});

test('revierte la creación si falla el registro de la notificación', async (t) => {
  t.after(() => mock.restoreAll());

  const { connection, notification } = prepareConnection(t);

  mock.method(db, 'execute', async () => [{
    affectedRows: 1,
    insertId: 12,
  }]);

  notification.mock.mockImplementation(async () => {
    throw new Error('Fallo simulado de notificación');
  });

  await assert.rejects(
    () => ticketModel.create({
      requesterId: 1,
      areaId: 2,
      categoryId: 3,
      urgency: 'Alta',
      description: 'Solicitud de soporte.',
    }),
    /Fallo simulado de notificación/
  );

  assert.equal(connection.commit.mock.callCount(), 0);
  assert.equal(connection.rollback.mock.callCount(), 1);
  assert.equal(connection.release.mock.callCount(), 1);
});