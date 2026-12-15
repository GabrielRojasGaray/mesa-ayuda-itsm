'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');

const address = 'usuario@example.test';
const message = [address, '', 'Solicitud registrada', 'Mesa TI', '<p>Registro</p>'];

function prepare(t, settings = {}) {
    const config = {
        MAIL_ENABLED: 'true',
        SMTP_HOST: 'smtp.example.test',
        SMTP_PORT: '587',
        SMTP_FROM: 'mesa@example.test',
        SMTP_USER: undefined,
        SMTP_PASSWORD: undefined,
        SMTP_SECURE: undefined,
        SMTP_REQUIRE_TLS: undefined,
        ...settings,
    };

    // Aislar la configuración y el transporte de cada prueba.
    const path = require.resolve('../server/services/mail');
    const previous = require.cache[path];
    const original = process.env;

    t.after(() => {
        process.env = original;
        delete require.cache[path];

        if (previous) {
            require.cache[path] = previous;
        }
    });

    process.env = { ...original, ...config };

    for (const key of Object.keys(config)) {
        if (config[key] === undefined) {
            delete process.env[key];
        }
    }

    const verify = t.mock.fn(async () => true);
    const sendMail = t.mock.fn(async () => ({
        accepted: [address],
        rejected: [],
        messageId: 'correo-14',
    }));

    const create = t.mock.method(
        nodemailer,
        'createTransport',
        () => ({ verify, sendMail })
    );

    delete require.cache[path];
    const mail = require('../server/services/mail');

    return { mail, create, verify, sendMail };
}

test('impide verificar y enviar cuando el correo está deshabilitado', async (t) => {
    const { mail, create } = prepare(t, { MAIL_ENABLED: 'false' });

    assert.equal(mail.isEnabled(), false);
    await assert.rejects(mail.verifyConnection(), /deshabilitado/);
    await assert.rejects(mail.sendEmailSimple(...message), /deshabilitado/);
    assert.equal(create.mock.callCount(), 0);
});

const invalidSettings = [
    ['servidor vacío', { SMTP_HOST: '' }],
    ['remitente ausente', { SMTP_FROM: undefined }],
    ['puerto ausente', { SMTP_PORT: undefined }],
    ['puerto decimal', { SMTP_PORT: '587.5' }],
    ['puerto cero', { SMTP_PORT: '0' }],
    ['puerto fuera de rango', { SMTP_PORT: '65536' }],
];

for (const [name, settings] of invalidSettings) {
    test(`rechaza la configuración SMTP con ${name}`, async (t) => {
        const { mail, create } = prepare(t, settings);

        await assert.rejects(mail.verifyConnection(), /Configuración SMTP incompleta/);
        assert.equal(create.mock.callCount(), 0);
    });
}

for (const key of ['SMTP_USER', 'SMTP_PASSWORD']) {
    test(`rechaza las credenciales cuando solo se define ${key}`, async (t) => {
        const { mail, create } = prepare(t, { [key]: 'prueba' });

        await assert.rejects(mail.verifyConnection(), /Credenciales SMTP incompletas/);
        assert.equal(create.mock.callCount(), 0);
    });
}

test('rechaza el transporte sin cifrado fuera de Mailpit', async (t) => {
    const { mail, create } = prepare(t, { SMTP_REQUIRE_TLS: 'false' });

    await assert.rejects(mail.verifyConnection(), /conexión segura/);
    assert.equal(create.mock.callCount(), 0);
});

test('permite la configuración local de Mailpit sin autenticación', async (t) => {
    const { mail, create } = prepare(t, {
        SMTP_HOST: 'mailpit',
        SMTP_PORT: '1025',
        SMTP_REQUIRE_TLS: 'false',
    });

    assert.equal(await mail.verifyConnection(), true);

    const [options] = create.mock.calls[0].arguments;

    assert.equal(options.host, 'mailpit');
    assert.equal(options.port, 1025);
    assert.equal(options.secure, false);
    assert.equal(options.requireTLS, false);
    assert.equal(options.auth, undefined);
});

test('exige STARTTLS por defecto y restringe el acceso a archivos y enlaces', async (t) => {
    const { mail, create, verify } = prepare(t, {
        SMTP_USER: 'mesa@example.test',
        SMTP_PASSWORD: 'prueba',
    });

    assert.equal(mail.isEnabled(), true);
    assert.equal(await mail.verifyConnection(), true);
    assert.equal(verify.mock.callCount(), 1);

    assert.deepEqual(create.mock.calls[0].arguments[0], {
        host: 'smtp.example.test',
        port: 587,
        secure: false,
        requireTLS: true,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 30000,
        disableFileAccess: true,
        disableUrlAccess: true,
        auth: { user: 'mesa@example.test', pass: 'prueba' },
    });
});

test('permite TLS implícito en el puerto 465', async (t) => {
    const { mail, create } = prepare(t, {
        SMTP_PORT: '465',
        SMTP_SECURE: 'true',
        SMTP_REQUIRE_TLS: 'false',
    });

    await mail.verifyConnection();

    const [options] = create.mock.calls[0].arguments;

    assert.equal(options.port, 465);
    assert.equal(options.secure, true);
    assert.equal(options.requireTLS, false);
});

test('reutiliza el transporte y utiliza el título cuando falta el texto', async (t) => {
    const { mail, create, sendMail } = prepare(t);

    await mail.verifyConnection();

    const result = await mail.sendEmailSimple(...message);

    assert.equal(create.mock.callCount(), 1);
    assert.equal(sendMail.mock.callCount(), 1);
    assert.deepEqual(result, { successful: true, messageId: 'correo-14' });

    assert.deepEqual(sendMail.mock.calls[0].arguments[0], {
        from: { name: 'Mesa de Ayuda TI', address: 'mesa@example.test' },
        to: address,
        cc: undefined,
        subject: 'Solicitud registrada',
        text: 'Mesa TI',
        html: '<p>Registro</p>',
    });
});

test('conserva la copia y el texto alternativo indicados', async (t) => {
    const { mail, sendMail } = prepare(t);
    const args = [...message, 'Texto alternativo'];

    args[1] = 'copia@example.test';
    await mail.sendEmailSimple(...args);

    const [content] = sendMail.mock.calls[0].arguments;

    assert.equal(content.cc, args[1]);
    assert.equal(content.text, args[5]);
});

for (const [index, field] of [[0, 'destinatario'], [2, 'asunto'], [4, 'HTML']]) {
    test(`rechaza el correo sin ${field}`, async (t) => {
        const { mail, create } = prepare(t);
        const args = [...message];

        args[index] = '';

        await assert.rejects(mail.sendEmailSimple(...args), /Información de correo incompleta/);
        assert.equal(create.mock.callCount(), 0);
    });
}

const rejectedResults = [
    ['sin confirmación', {}],
    ['sin destinatarios aceptados', { accepted: [] }],
    ['con rechazo parcial', { accepted: [address], rejected: ['copia@example.test'] }],
];

for (const [name, result] of rejectedResults) {
    test(`detecta una respuesta SMTP ${name}`, async (t) => {
        const { mail, sendMail } = prepare(t);

        sendMail.mock.mockImplementation(async () => result);

        await assert.rejects(mail.sendEmailSimple(...message), /rechazó uno o más destinatarios/);
        assert.equal(sendMail.mock.callCount(), 1);
    });
}

test('propaga el error de autenticación durante la verificación', async (t) => {
    const { mail, verify } = prepare(t);

    verify.mock.mockImplementation(async () => {
        throw Object.assign(new Error('Autenticación fallida'), { code: 'EAUTH' });
    });

    await assert.rejects(mail.verifyConnection(), { code: 'EAUTH' });
});

test('conserva el error de tiempo de espera para el procesador de reintentos', async (t) => {
    const { mail, sendMail } = prepare(t);

    sendMail.mock.mockImplementation(async () => {
        throw Object.assign(new Error('Tiempo agotado'), { code: 'ETIMEDOUT' });
    });

    await assert.rejects(mail.sendEmailSimple(...message), { code: 'ETIMEDOUT' });
    assert.equal(sendMail.mock.callCount(), 1);
});
