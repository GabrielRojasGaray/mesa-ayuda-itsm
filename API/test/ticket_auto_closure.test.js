'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const autoClosureModel =
    require('../server/models/api_ticket_auto_closure');

const {
    processExpiredTickets,
} = require('../server/services/ticket_auto_closure');

test('procesa las solicitudes vencidas', async (t) => {

    t.mock.method(
        autoClosureModel,
        'findExpiredTickets',
        async () => [
            { id: 2 },
            { id: 4 },
        ]
    );

    const closeMock = t.mock.method(
        autoClosureModel,
        'closeExpired',
        async () => true
    );

    const result = await processExpiredTickets();

    assert.equal(result, 2);
    assert.equal(closeMock.mock.callCount(), 2);

    assert.equal(
        closeMock.mock.calls[0].arguments[0],
        2
    );

    assert.equal(
        closeMock.mock.calls[1].arguments[0],
        4
    );
});

test('no realiza cierres cuando no hay solicitudes vencidas', async (t) => {

    t.mock.method(
        autoClosureModel,
        'findExpiredTickets',
        async () => []
    );

    const closeMock = t.mock.method(
        autoClosureModel,
        'closeExpired',
        async () => true
    );

    const result = await processExpiredTickets();

    assert.equal(result, 0);
    assert.equal(closeMock.mock.callCount(), 0);
});

test('omite solicitudes que dejaron de estar disponibles', async (t) => {

    t.mock.method(
        autoClosureModel,
        'findExpiredTickets',
        async () => [
            { id: 2 },
            { id: 4 },
        ]
    );

    t.mock.method(
        autoClosureModel,
        'closeExpired',
        async id => id === 4
    );

    const result = await processExpiredTickets();

    assert.equal(result, 1);
});

test('evita ejecuciones simultáneas del servicio', async (t) => {

    const findMock = t.mock.method(
        autoClosureModel,
        'findExpiredTickets',
        async () => [{ id: 2 }]
    );

    t.mock.method(
        autoClosureModel,
        'closeExpired',
        async () => true
    );

    const results = await Promise.all([
        processExpiredTickets(),
        processExpiredTickets(),
    ]);

    assert.deepEqual(results, [1, 0]);
    assert.equal(findMock.mock.callCount(), 1);
});

test('continúa procesando después de un error individual', async (t) => {

    t.mock.method(console, 'error', () => {});

    t.mock.method(
        autoClosureModel,
        'findExpiredTickets',
        async () => [
            { id: 2 },
            { id: 4 },
        ]
    );

    t.mock.method(
        autoClosureModel,
        'closeExpired',
        async id => {
            if (id === 2) {
                throw new Error('Error simulado');
            }

            return true;
        }
    );

    const result = await processExpiredTickets();

    assert.equal(result, 1);
});

test('permite ejecutar nuevamente el servicio después de un error', async (t) => {

    let attempts = 0;

    t.mock.method(
        autoClosureModel,
        'findExpiredTickets',
        async () => {
            attempts += 1;

            if (attempts === 1) {
                throw new Error('Error de conexión simulado');
            }

            return [];
        }
    );

    await assert.rejects(
        processExpiredTickets(),
        /Error de conexión simulado/
    );

    const result = await processExpiredTickets();

    assert.equal(result, 0);
    assert.equal(attempts, 2);
});