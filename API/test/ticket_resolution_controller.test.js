'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const resolutionModel =
    require('../server/models/api_ticket_resolution');

const {
    confirm,
    reopen,
} = require('../server/controllers/ticket_resolution_controller');

function createResponse() {
    return {
        statusCode: 200,
        body: undefined,

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(body) {
            this.body = body;
            return this;
        },
    };
}

function validRequest() {
    return {
        params: {
            id: '6',
        },
        user: {
            id: 2,
            role: 'usuario',
        },
        body: {
            resolvedAt: '2026-12-13T15:28:49.882000Z',
            reason: 'El problema persiste.',
        },
    };
}

test('permite confirmar una solución', async (t) => {

    const operation = t.mock.method(
        resolutionModel,
        'confirm',
        async () => ({
            successful: true,
            ticket: {
                id: 6,
                status: 'Cerrado',
            },
        })
    );

    const res = createResponse();

    await confirm(validRequest(), res, assert.fail);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.successful, true);
    assert.equal(res.body.ticket.status, 'Cerrado');
    assert.equal(operation.mock.callCount(), 1);

    assert.equal(
        operation.mock.calls[0].arguments[0].requesterId,
        2
    );
});

test('permite reabrir una solicitud con motivo', async (t) => {

    const operation = t.mock.method(
        resolutionModel,
        'reopen',
        async () => ({
            successful: true,
            ticket: {
                id: 6,
                status: 'En Proceso',
            },
        })
    );

    const res = createResponse();

    await reopen(validRequest(), res, assert.fail);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ticket.status, 'En Proceso');
    assert.equal(operation.mock.callCount(), 1);

    assert.deepEqual(
        operation.mock.calls[0].arguments[0],
        {
            ticketId: 6,
            requesterId: 2,
            resolvedAt: '2026-12-13T15:28:49.882000Z',
            reason: 'El problema persiste.',
        }
    );
});

test('rechaza una reapertura sin motivo válido', async (t) => {

    const operation = t.mock.method(
        resolutionModel,
        'reopen',
        async () => ({ successful: true })
    );

    for (const reason of [
        '',
        '   ',
        null,
        undefined,
        123,
        'a'.repeat(5001),
    ]) {
        const req = validRequest();
        req.body.reason = reason;

        const res = createResponse();

        await reopen(req, res, assert.fail);

        assert.equal(res.statusCode, 400);
        assert.equal(res.body.successful, false);
    }

    assert.equal(operation.mock.callCount(), 0);
});

test('rechaza una fecha de resolución inválida', async () => {

    const req = validRequest();
    req.body.resolvedAt = 'fecha-invalida';

    const res = createResponse();

    await confirm(req, res, assert.fail);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
});

test('rechaza una solicitud ajena', async (t) => {

    t.mock.method(
        resolutionModel,
        'reopen',
        async () => ({
            successful: false,
            status: 404,
            message: 'No se encontró la solicitud.',
        })
    );

    const res = createResponse();

    await reopen(validRequest(), res, assert.fail);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.successful, false);
});

test('rechaza una solicitud que ya fue procesada', async (t) => {

    t.mock.method(
        resolutionModel,
        'confirm',
        async () => ({
            successful: false,
            status: 409,
            message: 'La solicitud debe estar resuelta.',
        })
    );

    const res = createResponse();

    await confirm(validRequest(), res, assert.fail);

    assert.equal(res.statusCode, 409);
    assert.equal(res.body.successful, false);
});