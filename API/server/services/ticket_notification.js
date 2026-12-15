'use strict';

const notificationModel = require(
    '../models/api_ticket_notification'
);

const mail = require('./mail');

const {
    buildNotification,
} = require('./mail_template');

const INTERVAL_MS = 15000;
const BATCH_SIZE = 10;

let timer = null;
let processing = false;

// Obtener una descripción controlada del error de envío.
function getErrorMessage(error) {

    const messages = {
        EAUTH: 'Error de autenticación SMTP.',
        ECONNECTION: 'No se pudo conectar al servidor SMTP.',
        ECONNREFUSED: 'El servidor SMTP rechazó la conexión.',
        ETIMEDOUT: 'Tiempo de espera SMTP agotado.',
        EDNS: 'No se pudo resolver el servidor SMTP.',
        EENVELOPE: 'Destinatario rechazado por el servidor SMTP.',
        EMESSAGE: 'Mensaje rechazado por el servidor SMTP.',
        ESOCKET: 'Error de comunicación con el servidor SMTP.',
    };

    return Object.hasOwn(messages, error?.code)
        ? messages[error.code]
        : 'No se pudo completar el envío de la notificación.';
}

// Procesar una notificación reservada.
async function processNotification(notification) {

    let result;

    try {

        const payload = typeof notification.payload === 'string'
            ? JSON.parse(notification.payload)
            : notification.payload;

        const content = buildNotification(
            notification.eventType,
            payload
        );

        result = await mail.sendEmailSimple(
            notification.recipientEmail,
            '',
            notification.subject,
            content.title,
            content.html,
            content.text
        );

    } catch (error) {

        const errorMessage = getErrorMessage(error);

        const updated = await notificationModel.markFailed(
            notification,
            errorMessage
        );

        if (!updated) {
            throw new Error(
                'No se pudo registrar el error de la notificación.'
            );
        }

        console.error(
            `Notificación ${notification.id}: ${errorMessage}`
        );

        return false;
    }

    const updated = await notificationModel.markSent(
        notification,
        result.messageId
    );

    if (!updated) {
        throw new Error(
            'No se pudo confirmar el registro del envío SMTP.'
        );
    }

    console.log(
        `Notificación ${notification.id} enviada correctamente.`
    );

    return true;
}

// Procesar las notificaciones pendientes.
async function processPending() {

    if (processing || !mail.isEnabled()) {
        return;
    }

    processing = true;

    try {

        await notificationModel.recoverPending();

        for (let i = 0; i < BATCH_SIZE; i++) {

            const notification =
                await notificationModel.claimNext();

            if (!notification) {
                break;
            }

            await processNotification(notification);
        }

    } finally {

        processing = false;
    }
}

// Ejecutar el procesamiento automático.
function run() {

    processPending().catch(error => {

        console.error(
            'Error al procesar las notificaciones:',
            error.code || 'Error interno.'
        );
    });
}

// Iniciar el servicio de notificaciones.
function start() {

    if (timer || !mail.isEnabled()) {
        return;
    }

    console.log('Servicio de notificaciones iniciado.');

    run();

    timer = setInterval(run, INTERVAL_MS);

    timer.unref();
}

// Detener el servicio de notificaciones.
function stop() {

    if (!timer) {
        return;
    }

    clearInterval(timer);

    timer = null;
}

module.exports = {
    start,
    stop,
    processPending,
    processNotification,
};