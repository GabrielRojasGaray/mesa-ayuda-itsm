'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const notificationModel = require('../server/models/api_ticket_notification');

const db = require('../server/config/database');

const commentModel =
    require('../server/models/api_ticket_comment');

const {
    list,
    create,
} = require('../server/controllers/ticket_comment_controller');

function createResponse() {
    return {
        statusCode: 200,
        body: undefined,

        status(code) {
            this.statusCode = code;
            return this;
        },

        set() {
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
            id: '3',
        },

        user: {
            id: 2,
            role: 'usuario',
        },

        body: {
            message: 'El problema continúa.',
            visibility: 'Publico',
        },
    };
}

function createConnection(t, ticket) {
    const connection = {
        beginTransaction: t.mock.fn(async () => { }),
        commit: t.mock.fn(async () => { }),
        rollback: t.mock.fn(async () => { }),
        release: t.mock.fn(() => { }),

        execute: t.mock.fn(async sql => {
            if (sql.trim().startsWith('SELECT')) {
                return [ticket ? [ticket] : []];
            }

            return [{ insertId: 10 }];
        }),
    };

    t.mock.method(
        db,
        'getConnection',
        async () => connection
    );
    connection.notification = t.mock.method(
        notificationModel,
        'create',
        async () => true
    );

    return connection;
}

function openTicket() {
    return {
        id: 3,
        status: 'Abierto',
        requesterId: 2,
        assignedTo: 5,
    };
}

test('permite publicar un comentario público', async (t) => {
    const operation = t.mock.method(
        commentModel,
        'create',
        async () => ({
            successful: true,
            comment: {
                id: '10',
                ticketId: 3,
                visibility: 'Publico',
            },
        })
    );

    const req = validRequest();
    const res = createResponse();

    await create(req, res, assert.fail);

    assert.equal(res.statusCode, 201);
    assert.equal(res.body.successful, true);
    assert.equal(operation.mock.callCount(), 1);

    assert.deepEqual(
        operation.mock.calls[0].arguments[0],
        {
            ticketId: 3,
            user: req.user,
            visibility: 'Publico',
            message: 'El problema continúa.',
        }
    );
});

test('permite al analista registrar una nota interna', async (t) => {
    const operation = t.mock.method(
        commentModel,
        'create',
        async () => ({
            successful: true,
            comment: {
                id: '11',
                ticketId: 3,
                visibility: 'Interno',
            },
        })
    );

    const req = validRequest();

    req.user = {
        id: 5,
        role: 'analista',
    };

    req.body.visibility = 'Interno';

    const res = createResponse();

    await create(req, res, assert.fail);

    assert.equal(res.statusCode, 201);
    assert.equal(operation.mock.callCount(), 1);
    assert.equal(res.body.comment.visibility, 'Interno');
});

test('rechaza notas internas del solicitante', async (t) => {
    const operation = t.mock.method(
        commentModel,
        'create',
        async () => ({ successful: true })
    );

    const req = validRequest();
    req.body.visibility = 'Interno';

    const res = createResponse();

    await create(req, res, assert.fail);

    assert.equal(res.statusCode, 403);
    assert.equal(res.body.successful, false);
    assert.equal(operation.mock.callCount(), 0);
});

test('rechaza comentarios vacíos o demasiado extensos', async (t) => {
    const operation = t.mock.method(
        commentModel,
        'create',
        async () => ({ successful: true })
    );

    const invalidMessages = [
        '',
        '    ',
        null,
        undefined,
        123,
        'a'.repeat(5001),
    ];

    for (const message of invalidMessages) {
        const req = validRequest();
        req.body.message = message;

        const res = createResponse();

        await create(req, res, assert.fail);

        assert.equal(res.statusCode, 400);
        assert.equal(res.body.successful, false);
    }

    assert.equal(operation.mock.callCount(), 0);
});

test('rechaza una visibilidad desconocida', async () => {
    const req = validRequest();
    req.body.visibility = 'Privado';

    const res = createResponse();

    await create(req, res, assert.fail);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
});

test('rechaza identificadores de ticket inválidos', async () => {
    for (const id of ['0', '-1', 'abc', '1.5', '4294967296']) {
        const req = validRequest();
        req.params.id = id;

        const listResponse = createResponse();
        const createResponseTest = createResponse();

        await list(req, listResponse, assert.fail);
        await create(req, createResponseTest, assert.fail);

        assert.equal(listResponse.statusCode, 400);
        assert.equal(createResponseTest.statusCode, 400);
    }
});

test('devuelve 404 al consultar una conversación ajena', async (t) => {
    t.mock.method(
        commentModel,
        'findByTicket',
        async () => null
    );

    const res = createResponse();

    await list(validRequest(), res, assert.fail);

    assert.equal(res.statusCode, 404);
    assert.equal(res.body.successful, false);
});

test('devuelve una conversación disponible para el solicitante', async (t) => {
    t.mock.method(
        commentModel,
        'findByTicket',
        async () => ({
            canComment: true,
            canCreateInternal: false,
            comments: [
                {
                    id: '1',
                    visibility: 'Publico',
                    message: 'Comentario de prueba.',
                },
            ],
        })
    );

    const res = createResponse();

    await list(validRequest(), res, assert.fail);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.comments.length, 1);
    assert.equal(res.body.canComment, true);
    assert.equal(res.body.canCreateInternal, false);
});

test('registra el comentario del solicitante propietario', async (t) => {
    const connection = createConnection(t, openTicket());

    const result = await commentModel.create({
        ticketId: 3,
        user: { id: 2, role: 'usuario' },
        visibility: 'Publico',
        message: 'Comentario de prueba.',
    });

    assert.equal(result.successful, true);
    assert.equal(connection.commit.mock.callCount(), 1);
    assert.equal(connection.rollback.mock.callCount(), 0);
    assert.equal(connection.release.mock.callCount(), 1);

    assert.deepEqual(
        connection.execute.mock.calls[1].arguments[1],
        [3, 2, 'Publico', 'Comentario de prueba.']
    );

    assert.equal(connection.notification.mock.callCount(), 1);

    assert.deepEqual(
        connection.notification.mock.calls[0].arguments[1],
        {
            ticketId: 3,
            recipientId: 5,
            eventType: 'Comentario',
            eventKey: 'Comentario:10',
            details: {
                comment: 'Comentario de prueba.',
            },
        }
    );
});

test('rechaza publicaciones de solicitantes ajenos', async (t) => {
    const connection = createConnection(t, openTicket());

    const result = await commentModel.create({
        ticketId: 3,
        user: { id: 99, role: 'usuario' },
        visibility: 'Publico',
        message: 'Comentario de prueba.',
    });

    assert.equal(result.successful, false);
    assert.equal(result.status, 404);
    assert.equal(connection.rollback.mock.callCount(), 1);
    assert.equal(connection.commit.mock.callCount(), 0);
});

test('rechaza publicaciones de analistas no asignados', async (t) => {
    const connection = createConnection(t, openTicket());

    const result = await commentModel.create({
        ticketId: 3,
        user: { id: 4, role: 'analista' },
        visibility: 'Interno',
        message: 'Nota interna de prueba.',
    });

    assert.equal(result.successful, false);
    assert.equal(result.status, 404);
    assert.equal(connection.rollback.mock.callCount(), 1);
    assert.equal(connection.commit.mock.callCount(), 0);
});

test('permite al administrador registrar notas internas', async (t) => {
    const connection = createConnection(t, openTicket());

    const result = await commentModel.create({
        ticketId: 3,
        user: { id: 6, role: 'administrador' },
        visibility: 'Interno',
        message: 'Revisar con proveedor.',
    });

    assert.equal(result.successful, true);
    assert.equal(connection.commit.mock.callCount(), 1);
    assert.equal(connection.rollback.mock.callCount(), 0);
    assert.equal(connection.notification.mock.callCount(), 0);
});

test('rechaza comentarios en tickets resueltos', async (t) => {
    const ticket = openTicket();
    ticket.status = 'Resuelto';

    const connection = createConnection(t, ticket);

    const result = await commentModel.create({
        ticketId: 3,
        user: { id: 2, role: 'usuario' },
        visibility: 'Publico',
        message: 'Comentario de prueba.',
    });

    assert.equal(result.status, 409);
    assert.equal(connection.rollback.mock.callCount(), 1);
    assert.equal(connection.commit.mock.callCount(), 0);
});

test('rechaza comentarios en tickets cerrados', async (t) => {
    const ticket = openTicket();
    ticket.status = 'Cerrado';

    const connection = createConnection(t, ticket);

    const result = await commentModel.create({
        ticketId: 3,
        user: { id: 6, role: 'administrador' },
        visibility: 'Interno',
        message: 'Nota interna de prueba.',
    });

    assert.equal(result.status, 409);
    assert.equal(connection.rollback.mock.callCount(), 1);
    assert.equal(connection.commit.mock.callCount(), 0);
});

test('rechaza notas internas del solicitante desde el modelo', async (t) => {
    const connection = createConnection(t, openTicket());

    const result = await commentModel.create({
        ticketId: 3,
        user: { id: 2, role: 'usuario' },
        visibility: 'Interno',
        message: 'Nota interna de prueba.',
    });

    assert.equal(result.status, 403);
    assert.equal(connection.rollback.mock.callCount(), 1);
    assert.equal(connection.commit.mock.callCount(), 0);
});

test('revierte la transacción ante un error de base de datos', async (t) => {
    const connection = createConnection(t, openTicket());

    connection.execute.mock.mockImplementation(async () => {
        throw new Error('Error simulado de base de datos');
    });

    await assert.rejects(
        commentModel.create({
            ticketId: 3,
            user: { id: 2, role: 'usuario' },
            visibility: 'Publico',
            message: 'Comentario de prueba.',
        }),
        /Error simulado de base de datos/
    );

    assert.equal(connection.rollback.mock.callCount(), 1);
    assert.equal(connection.release.mock.callCount(), 1);
    assert.equal(connection.commit.mock.callCount(), 0);
});

test('notifica al solicitante un comentario público del analista', async (t) => {
    const connection = createConnection(t, openTicket());

    const result = await commentModel.create({
        ticketId: 3,
        user: { id: 5, role: 'analista' },
        visibility: 'Publico',
        message: 'Estamos revisando la solicitud.',
    });

    assert.equal(result.successful, true);
    assert.equal(connection.notification.mock.callCount(), 1);

    assert.deepEqual(
        connection.notification.mock.calls[0].arguments[1],
        {
            ticketId: 3,
            recipientId: 2,
            eventType: 'Comentario',
            eventKey: 'Comentario:10',
            details: {
                comment: 'Estamos revisando la solicitud.',
            },
        }
    );
});

test('omite la notificación de notas internas del analista', async (t) => {
    const connection = createConnection(t, openTicket());

    const result = await commentModel.create({
        ticketId: 3,
        user: { id: 5, role: 'analista' },
        visibility: 'Interno',
        message: 'Revisar antecedentes técnicos.',
    });

    assert.equal(result.successful, true);
    assert.equal(connection.notification.mock.callCount(), 0);
});

test('omite la notificación cuando el ticket no tiene responsable', async (t) => {
    const connection = createConnection(t, {
        ...openTicket(),
        assignedTo: null,
    });

    const result = await commentModel.create({
        ticketId: 3,
        user: { id: 2, role: 'usuario' },
        visibility: 'Publico',
        message: 'Agrego información adicional.',
    });

    assert.equal(result.successful, true);
    assert.equal(connection.notification.mock.callCount(), 0);
});