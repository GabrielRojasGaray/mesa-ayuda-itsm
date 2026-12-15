'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/config/database');
const model = require('../server/models/api_ticket_notification');

const event = {
    ticketId: 14,
    recipientId: 7,
    eventType: 'Creacion',
    eventKey: 'Creacion:14',
    details: { description: 'Informe desactualizado.' },
};

function prepareConnection(t, rows) {
    const connection = {
        beginTransaction: t.mock.fn(async () => {}),
        commit: t.mock.fn(async () => {}),
        rollback: t.mock.fn(async () => {}),
        release: t.mock.fn(() => {}),
        execute: t.mock.fn(async sql => {
            if (sql.trim().startsWith('SELECT')) {
                return [rows];
            }

            return [{ affectedRows: 1 }];
        }),
    };

    t.mock.method(db, 'getConnection', async () => connection);

    return connection;
}

test('omite el registro cuando falta el destinatario', async (t) => {
    const connection = prepareConnection(t, []);

    assert.equal(await model.create(connection, {
        ...event,
        recipientId: null,
    }), false);

    assert.equal(connection.execute.mock.callCount(), 0);
});

test('limita el registro a solicitantes y responsables activos', async (t) => {
    const connection = prepareConnection(t, []);

    assert.equal(await model.create(connection, event), false);
    assert.equal(connection.execute.mock.callCount(), 1);

    const [sql, values] = connection.execute.mock.calls[0].arguments;

    assert.match(sql, /u\.is_active = TRUE/);
    assert.ok(sql.includes('u.id IN (t.requester_id, t.assigned_to)'));
    assert.deepEqual(values, [7, 14]);
});

test('registra el evento en la transacción del ticket y conserva los duplicados sin cambios', async (t) => {
    const connection = prepareConnection(t, [{
        ticketCode: 'TSM-0014',
        recipientId: 7,
        recipientName: 'María Pérez',
        recipientEmail: 'maria@example.test',
        category: 'Power BI',
        company: 'TSM',
        status: 'Abierto',
    }]);

    assert.equal(await model.create(connection, event), true);
    assert.equal(connection.execute.mock.callCount(), 2);
    assert.equal(connection.commit.mock.callCount(), 0);
    assert.equal(connection.release.mock.callCount(), 0);

    const [sql, values] = connection.execute.mock.calls[1].arguments;

    assert.match(sql, /INSERT INTO ticket_notifications/);
    assert.match(sql, /ON DUPLICATE KEY UPDATE\s+id = id/);
    assert.deepEqual(values.slice(0, 6), [
        14, 7, 'maria@example.test', 'Creacion',
        'Creacion:14', '[TSM-0014] Solicitud registrada',
    ]);

    const payload = JSON.parse(values[6]);

    assert.equal(payload.recipientName, 'María Pérez');
    assert.equal(payload.description, event.details.description);
    assert.equal(payload.solution, null);
    assert.equal(payload.comment, null);
    assert.equal(payload.reason, null);
});

test('libera la conexión cuando la cola está vacía', async (t) => {
    const connection = prepareConnection(t, []);

    assert.equal(await model.claimNext(), null);
    assert.equal(connection.execute.mock.callCount(), 1);
    assert.equal(connection.commit.mock.callCount(), 1);
    assert.equal(connection.release.mock.callCount(), 1);
});

test('reserva una notificación disponible e incrementa sus intentos', async (t) => {
    const row = { id: '20', attempts: 1, maxAttempts: 3 };
    const connection = prepareConnection(t, [row]);
    const result = await model.claimNext();

    assert.equal(connection.beginTransaction.mock.callCount(), 1);
    assert.equal(connection.commit.mock.callCount(), 1);
    assert.equal(connection.rollback.mock.callCount(), 0);
    assert.equal(connection.release.mock.callCount(), 1);

    const [select, update] = connection.execute.mock.calls;

    assert.match(select.arguments[0], /status = 'Pendiente'/);
    assert.match(select.arguments[0], /attempts < max_attempts/);
    assert.match(select.arguments[0], /next_attempt_at <= UTC_TIMESTAMP/);
    assert.match(select.arguments[0], /FOR UPDATE SKIP LOCKED/);
    assert.match(update.arguments[0], /status = 'Procesando'/);
    assert.ok(update.arguments[0].includes('attempts = attempts + 1'));
    assert.equal(result.id, '20');
    assert.equal(result.attempts, 2);
    assert.ok(result.token);
    assert.deepEqual(update.arguments[1], [result.token, '20']);
});

test('revierte la reserva cuando falla la actualización', async (t) => {
    const connection = prepareConnection(t, []);

    connection.execute.mock.mockImplementation(async sql => {
        if (sql.includes('SELECT')) {
            return [[{ id: '20', attempts: 0 }]];
        }

        throw new Error('Error al reservar');
    });

    await assert.rejects(model.claimNext(), /Error al reservar/);
    assert.equal(connection.commit.mock.callCount(), 0);
    assert.equal(connection.rollback.mock.callCount(), 1);
    assert.equal(connection.release.mock.callCount(), 1);
});

test('prepara la recuperación de reservas vencidas según los intentos disponibles', async (t) => {
    const execute = t.mock.method(db, 'execute', async () => [{}]);

    await model.recoverPending();

    const [sql] = execute.mock.calls[0].arguments;

    assert.match(sql, /WHERE status = 'Procesando'/);
    assert.match(sql, /processing_at <\s+UTC_TIMESTAMP\(3\) - INTERVAL 5 MINUTE/);
    assert.match(sql, /attempts >= max_attempts\s+THEN 'Fallida'\s+ELSE 'Pendiente'/);
    assert.match(sql, /processing_token = NULL/);
    assert.match(sql, /processing_at = NULL/);
});

test('rechaza la confirmación y el fallo si la reserva dejó de ser válida', async (t) => {
    const execute = t.mock.method(db, 'execute', async () => [{ affectedRows: 0 }]);
    const item = { id: '20', token: 'anterior', attempts: 1, maxAttempts: 3 };

    assert.equal(await model.markSent(item, 'correo-20'), false);
    assert.equal(await model.markFailed(item, 'Error SMTP'), false);

    for (const call of execute.mock.calls) {
        const [sql, values] = call.arguments;

        assert.match(sql, /AND status = 'Procesando'/);
        assert.ok(sql.includes('AND processing_token = ?'));
        assert.deepEqual(values.slice(-2), ['20', 'anterior']);
    }
});

test('respeta el límite configurado de intentos y acota el mensaje de error', async (t) => {
    const execute = t.mock.method(db, 'execute', async () => [{ affectedRows: 1 }]);
    const item = { id: '20', token: 'actual', attempts: 2, maxAttempts: 2 };

    assert.equal(await model.markFailed(item, 'x'.repeat(700)), true);

    const [, values] = execute.mock.calls[0].arguments;

    assert.equal(values[0], 'Fallida');
    assert.equal(values[1].length, 500);
});
