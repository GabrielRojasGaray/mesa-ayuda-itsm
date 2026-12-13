'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const express = require('express');

const {
    uploadAttachments,
} = require('../server/middlewares/attachment_upload');

const {
    validateUploadedFiles,
} = require('../server/middlewares/attachment_validation');

const {
    validateAttachments,
    getStoragePath,
} = require('../server/services/attachment');

const model = require('../server/models/api_ticket_attachment');

// Imagen PNG utilizada en las pruebas.
const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
    'base64'
);

function file(
    originalname = 'captura.png',
    buffer = png
) {
    return {
        originalname,
        buffer,
    };
}

// Validar solicitudes sin archivos.
test('Permite registrar una solicitud sin adjuntos', async () => {

    assert.deepEqual(
        await validateAttachments(),
        []
    );

    assert.deepEqual(
        await model.create({}),
        []
    );
});

// Validar la cantidad máxima de archivos.
test('Acepta cinco archivos con nombres físicos independientes', async () => {

    const files = await validateAttachments(
        Array.from(
            { length: 5 },
            () => file()
        )
    );

    assert.equal(
        new Set(
            files.map(item => item.storageName)
        ).size,
        5
    );
});

// Validar archivos rechazados.
for (const [name, files] of [

    [
        'un archivo vacío',
        [file('a.png', Buffer.alloc(0))],
    ],

    [
        'un archivo superior a 5 MB',
        [file('a.png', Buffer.alloc(5242881))],
    ],

    [
        'seis archivos',
        Array(6).fill(file()),
    ],

    [
        'texto renombrado como imagen',
        [file('a.png', Buffer.from('texto'))],
    ],

    [
        'una imagen con extensión PDF',
        [file('a.pdf')],
    ],

    [
        'un nombre con separadores',
        [file('carpeta/a.png')],
    ],

]) {

    test('Rechaza ' + name, async () => {

        await assert.rejects(
            validateAttachments(files),
            { status: 400 }
        );
    });
}

// Validar la codificación del nombre original.
test('Conserva tildes y ñ durante la carga multipart', async t => {

    const app = express();

    app.post(
        '/',
        uploadAttachments,
        validateUploadedFiles,
        (req, res) => {

            res.json(
                req.attachments.map(
                    item => item.originalName
                )
            );
        }
    );

    const server = app.listen(0, '127.0.0.1');

    t.after(() => new Promise(
        resolve => server.close(resolve)
    ));

    await once(server, 'listening');

    const name = 'Revisión técnica del año.png';

    const form = new FormData();

    form.append(
        'attachments',
        new Blob([png], { type: 'image/png' }),
        name
    );

    const response = await fetch(
        'http://127.0.0.1:' + server.address().port,
        {
            method: 'POST',
            body: form,
        }
    );

    assert.equal(response.status, 200);

    assert.deepEqual(
        await response.json(),
        [name]
    );
});

// Preparar almacenamiento temporal.
async function temporaryDirectory(t) {

    const previous = process.env.UPLOAD_DIR;

    const dir = await fs.mkdtemp(
        path.join(os.tmpdir(), 'itsm-test-')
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

    return dir;
}

// Validar archivos asociados a tickets y comentarios.
for (const commentId of [null, '6']) {

    const target = commentId === null
        ? 'ticket'
        : 'comentario';

    test('Guarda el archivo y vincula los metadatos al ' + target, async t => {

        const dir = await temporaryDirectory(t);

        const attachments = await validateAttachments([
            file(),
        ]);

        const calls = [];

        const connection = {

            async execute(sql, params) {
                calls.push(params);
            },
        };

        const [saved] = await model.create({
            connection,
            ticketId: 3,
            commentId,
            uploadedBy: 5,
            attachments,
        });

        assert.deepEqual(
            calls,
            [[
                3,
                commentId,
                5,
                'captura.png',
                saved.storageName,
                'image/png',
                png.length,
            ]]
        );

        const location = getStoragePath(
            saved.storageName
        );

        assert.equal(
            path.dirname(location),
            dir
        );

        assert.deepEqual(
            await fs.readFile(location),
            png
        );
    });
}

// Validar la eliminación de archivos ante errores.
test('Elimina los archivos si falla el registro en la base de datos', async t => {

    const dir = await temporaryDirectory(t);

    const attachments = await validateAttachments([
        file(),
        file(),
    ]);

    const connection = {

        async execute() {
            throw new Error('Fallo simulado');
        },
    };

    await assert.rejects(
        model.create({
            connection,
            ticketId: 3,
            uploadedBy: 5,
            attachments,
        }),
        /Fallo simulado/
    );

    assert.deepEqual(
        await fs.readdir(dir),
        []
    );
});