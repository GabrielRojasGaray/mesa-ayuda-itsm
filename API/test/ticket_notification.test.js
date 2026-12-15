'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/config/database');
const model = require('../server/models/api_ticket_notification');
const mail = require('../server/services/mail');
const service = require('../server/services/ticket_notification');

function prepare(t) {
    const item = {
        id: 20,
        token: 'reserva-20',
        eventType: 'Creacion',
        recipientEmail: 'usuario@example.test',
        subject: '[TSM-0014] Solicitud registrada',
        attempts: 1,
        maxAttempts: 3,
        payload: {
            ticketCode: 'TSM-0014',
            recipientName: 'Usuario de prueba',
            company: 'TSM',
            category: 'Power BI',
            status: 'Abierto',
            description: 'Revisión <b>urgente</b>',
        },
    };

    const queue = [];

    t.mock.method(mail, 'isEnabled', () => true);
    t.mock.method(model, 'recoverPending', async () => {});
    t.mock.method(model, 'claimNext', async () => queue.shift());

    t.mock.method(mail, 'sendEmailSimple', async () => ({
        messageId: 'correo-20',
    }));

    t.mock.method(db, 'execute', async () => [{ affectedRows: 1 }]);

    return { item, queue };
}

test('envía el correo y confirma la reserva con su identificador SMTP', async (t) => {
    const { item } = prepare(t);

    item.payload = JSON.stringify(item.payload);

    assert.equal(await service.processNotification(item), true);
    assert.equal(mail.sendEmailSimple.mock.callCount(), 1);

    const [to, cc, subject, title, html, text] =
        mail.sendEmailSimple.mock.calls[0].arguments;

    assert.equal(to, item.recipientEmail);
    assert.equal(cc, '');
    assert.equal(subject, item.subject);
    assert.equal(title, 'Solicitud registrada');
    assert.match(html, /Revisión &lt;b&gt;urgente&lt;\/b&gt;/);
    assert.match(text, /Revisión <b>urgente<\/b>/);

    const [sql, values] = db.execute.mock.calls[0].arguments;

    assert.match(sql, /status = 'Enviada'/);
    assert.match(sql, /last_error = NULL/);
    assert.match(sql, /AND processing_token = \?/);

    assert.deepEqual(values, [
        'correo-20',
        item.id,
        item.token,
    ]);
});

for (const [attempt, status, delay] of [
    [1, 'Pendiente', 60],
    [2, 'Pendiente', 300],
    [3, 'Fallida', null],
]) {
    test(`registra el fallo SMTP del intento ${attempt} como ${status}`, async (t) => {
        const { item } = prepare(t);

        item.attempts = attempt;

        mail.sendEmailSimple.mock.mockImplementation(async () => {
            throw Object.assign(new Error('Detalle privado'), {
                code: 'ETIMEDOUT',
            });
        });

        assert.equal(await service.processNotification(item), false);
        assert.equal(db.execute.mock.callCount(), 1);

        const [sql, values] = db.execute.mock.calls[0].arguments;

        assert.match(sql, /AND processing_token = \?/);
        assert.equal(values[0], status);
        assert.equal(values[1], 'Tiempo de espera SMTP agotado.');

        if (delay !== null) {
            assert.match(sql, /INTERVAL \? SECOND/);
            assert.equal(values[2], delay);
        }

        assert.deepEqual(values.slice(-2), [
            item.id,
            item.token,
        ]);
    });
}

test('omite el procesamiento cuando el correo está deshabilitado', async (t) => {
    prepare(t);

    mail.isEnabled.mock.mockImplementation(() => false);

    await service.processPending();

    assert.equal(model.recoverPending.mock.callCount(), 0);
    assert.equal(model.claimNext.mock.callCount(), 0);
    assert.equal(mail.sendEmailSimple.mock.callCount(), 0);
});

test('evita procesar dos lotes simultáneos', async (t) => {
    const { item, queue } = prepare(t);

    queue.push(item);

    await Promise.all([
        service.processPending(),
        service.processPending(),
    ]);

    assert.equal(model.recoverPending.mock.callCount(), 1);
    assert.equal(mail.sendEmailSimple.mock.callCount(), 1);
});

test('continúa el lote después de un evento desconocido', async (t) => {
    const { item, queue } = prepare(t);

    queue.push(
        { ...item, id: 19, eventType: 'Desconocido' },
        item
    );

    await service.processPending();

    assert.equal(mail.sendEmailSimple.mock.callCount(), 1);
    assert.equal(db.execute.mock.callCount(), 2);

    assert.equal(
        db.execute.mock.calls[0].arguments[1][0],
        'Pendiente'
    );

    assert.match(
        db.execute.mock.calls[1].arguments[0],
        /status = 'Enviada'/
    );
});

test('detecta la pérdida de la reserva después del envío', async (t) => {
    const { item } = prepare(t);

    db.execute.mock.mockImplementation(async () => [
        { affectedRows: 0 },
    ]);

    await assert.rejects(
        service.processNotification(item),
        /No se pudo confirmar el registro del envío SMTP/
    );

    assert.equal(mail.sendEmailSimple.mock.callCount(), 1);
    assert.equal(db.execute.mock.callCount(), 1);
});