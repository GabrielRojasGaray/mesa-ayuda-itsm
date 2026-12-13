'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const express = require('express');

const db = require('../server/config/database');

const controller =
    require('../server/controllers/ticket_attachment_controller');

// Preparar archivo de prueba.
const bytes = Buffer.from('evidencia de prueba');

const file = {
    ticketId: 3,
    attachmentId: '4',
    commentId: '6',
    originalName: 'Revisión.pdf',
    storageName: '11111111-2222-4333-8444-555555555555.pdf',
    mimeType: 'application/pdf',
    sizeBytes: bytes.length,
    createdAt: '2026-12-13T20:56:27.244000Z',
};

// Preparar entorno temporal de pruebas.
async function request(t, route, rows, save = false) {

    const previous = process.env.UPLOAD_DIR;

    const dir = await fs.mkdtemp(
        path.join(os.tmpdir(), 'itsm-read-')
    );

    process.env.UPLOAD_DIR = dir;

    t.after(async () => {

        if (previous === undefined) {
            delete process.env.UPLOAD_DIR;
        } else {
            process.env.UPLOAD_DIR = previous;
        }

        await fs.rm(
            dir,
            {
                recursive: true,
                force: true,
            }
        );
    });

    if (save) {
        await fs.writeFile(
            path.join(dir, file.storageName),
            bytes
        );
    }

    // Simular los resultados de la consulta.
    const query = t.mock.method(
        db,
        'execute',
        async () => {

            if (rows instanceof Error) {
                throw rows;
            }

            return [rows];
        }
    );

    const app = express();

    // Simular un analista autenticado.
    app.use((req, res, next) => {

        req.user = {
            id: 5,
            role: 'analista',
        };

        next();
    });

    app.get(
        '/:id/attachments/',
        controller.list
    );

    app.get(
        '/:id/attachments/:attachmentId/',
        controller.download
    );

    // Controlar errores durante las pruebas.
    app.use((error, req, res, next) => {

        res.status(500).json({
            handled: true,
        });
    });

    const server = app.listen(0, '127.0.0.1');

    t.after(() => new Promise(
        resolve => server.close(resolve)
    ));

    await once(server, 'listening');

    const res = await fetch(
        'http://127.0.0.1:' +
        server.address().port +
        route
    );

    return {
        res,
        query,
    };
}

const list = '/3/attachments/';
const download = list + '4/';

// Validar consulta de archivos adjuntos.
test('Lista los adjuntos sin exponer el nombre físico', async t => {

    const { res } = await request(
        t,
        list,
        [file]
    );

    assert.equal(res.status, 200);

    assert.equal(
        res.headers.get('cache-control'),
        'no-store'
    );

    const {
        storageName,
        attachmentId,
        ...fields
    } = file;

    assert.deepEqual(
        await res.json(),
        {
            successful: true,
            attachments: [
                {
                    id: attachmentId,
                    ...fields,
                },
            ],
        }
    );
});

// Validar solicitudes sin archivos visibles.
test('Devuelve una lista vacía si no hay adjuntos visibles', async t => {

    const { res } = await request(
        t,
        list,
        [
            {
                attachmentId: null,
            },
        ]
    );

    assert.equal(res.status, 200);

    assert.deepEqual(
        (await res.json()).attachments,
        []
    );
});

// Validar identificadores incorrectos.
for (const [name, route] of [

    [
        'ticket inválido',
        '/0/attachments/',
    ],

    [
        'ticket fuera de rango',
        '/4294967296/attachments/',
    ],

    [
        'adjunto inválido',
        list + 'abc/',
    ],

    [
        'adjunto fuera de rango',
        list + '18446744073709551616/',
    ],

]) {

    test('Rechaza sin consultar MySQL: ' + name, async t => {

        const { res, query } = await request(
            t,
            route,
            []
        );

        assert.equal(res.status, 400);

        assert.equal(
            query.mock.callCount(),
            0
        );
    });
}

// Validar archivos y solicitudes no disponibles.
for (const [name, route, rows] of [

    [
        'ticket no visible',
        list,
        [],
    ],

    [
        'descarga sin acceso al ticket',
        download,
        [],
    ],

    [
        'adjunto sin coincidencia visible',
        download,
        [{ attachmentId: null }],
    ],

    [
        'archivo ausente en disco',
        download,
        [file],
    ],

]) {

    test('Devuelve 404: ' + name, async t => {

        const { res } = await request(
            t,
            route,
            rows
        );

        assert.equal(res.status, 404);

        assert.equal(
            res.headers.has('content-disposition'),
            false
        );

        assert.equal(
            (await res.json()).successful,
            false
        );
    });
}

// Validar descarga e integridad del archivo.
test('Descarga el contenido y conserva los encabezados de privacidad', async t => {

    const { res, query } = await request(
        t,
        download,
        [file],
        true
    );

    assert.equal(res.status, 200);

    assert.deepEqual(
        query.mock.calls[0].arguments[1],
        [
            '4',
            '4',
            'analista',
            3,
            'analista',
            'analista',
            5,
            'analista',
            5,
        ]
    );

    assert.equal(
        res.headers.get('content-type'),
        'application/pdf'
    );

    assert.equal(
        res.headers.get('x-content-type-options'),
        'nosniff'
    );

    assert.match(
        res.headers.get('cache-control'),
        /no-store/
    );

    assert.match(
        res.headers.get('content-disposition'),
        /Revisión\.pdf/
    );

    assert.deepEqual(
        Buffer.from(await res.arrayBuffer()),
        bytes
    );
});

// Validar errores de base de datos.
for (const route of [list, download]) {

    test('Propaga errores de consulta en ' + route, async t => {

        const { res } = await request(
            t,
            route,
            new Error('Fallo simulado')
        );

        assert.equal(res.status, 500);

        assert.deepEqual(
            await res.json(),
            {
                handled: true,
            }
        );
    });
}