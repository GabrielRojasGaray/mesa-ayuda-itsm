'use strict';

const nodemailer = require('nodemailer');

let transporter = null;

// Comprobar si el servicio de correo está habilitado.
function isEnabled() {

    return process.env.MAIL_ENABLED === 'true';
}

// Obtener la configuración del servidor de correo.
function getTransporter() {

    if (!isEnabled()) {
        throw new Error('El servicio de correo está deshabilitado.');
    }

    if (transporter) {
        return transporter;
    }

    const host = process.env.SMTP_HOST;
    const port = Number(process.env.SMTP_PORT);
    const user = process.env.SMTP_USER;
    const password = process.env.SMTP_PASSWORD;

    if (
        !host ||
        !Number.isInteger(port) ||
        port < 1 ||
        port > 65535 ||
        !process.env.SMTP_FROM
    ) {
        throw new Error('Configuración SMTP incompleta.');
    }

    if (Boolean(user) !== Boolean(password)) {
        throw new Error('Credenciales SMTP incompletas.');
    }

    const secure = process.env.SMTP_SECURE === 'true';
    const requireTLS = process.env.SMTP_REQUIRE_TLS !== 'false';

    if (!secure && !requireTLS && host !== 'mailpit') {
        throw new Error('El servidor SMTP requiere una conexión segura.');
    }

    const options = {
        host,
        port,
        secure,
        requireTLS,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 30000,
        disableFileAccess: true,
        disableUrlAccess: true,
    };

    if (user && password) {

        options.auth = {
            user,
            pass: password,
        };
    }

    transporter = nodemailer.createTransport(options);

    return transporter;
}

// Verificar la conexión con el servidor SMTP.
async function verifyConnection() {

    return getTransporter().verify();
}

// Enviar un correo electrónico.
async function sendEmailSimple(
    to,
    cc,
    subject,
    title,
    html,
    text = ''
) {

    if (!to || !subject || !html) {
        throw new Error('Información de correo incompleta.');
    }

    const result = await getTransporter().sendMail({
        from: {
            name: 'Mesa de Ayuda TI',
            address: process.env.SMTP_FROM,
        },
        to,
        cc: cc || undefined,
        subject,
        text: text || title,
        html,
    });

    if (!result.accepted?.length || result.rejected?.length) {
        throw new Error('El servidor SMTP rechazó uno o más destinatarios.');
    }

    return {
        successful: true,
        messageId: result.messageId,
    };
}

module.exports = {
    isEnabled,
    verifyConnection,
    sendEmailSimple,
};