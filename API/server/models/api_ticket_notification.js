'use strict';

const { randomUUID } = require('node:crypto');

const db = require('../config/database');

const {
    getSubject,
} = require('../services/mail_template');

// Registrar una notificación dentro de la transacción del ticket.
async function create(connection, {
    ticketId,
    recipientId,
    eventType,
    eventKey,
    details = {},
}) {

    if (!recipientId) {
        return false;
    }

    const [rows] = await connection.execute(
        `SELECT
            t.id,

            CONCAT(
                c.code,
                '-',
                CASE
                    WHEN t.id < 10000
                    THEN LPAD(t.id, 4, '0')
                    ELSE CAST(t.id AS CHAR)
                END
            ) AS ticketCode,

            c.name AS company,
            cat.name AS category,
            t.status,
            t.technical_priority AS priority,

            u.id AS recipientId,
            u.name AS recipientName,
            u.email AS recipientEmail,

            DATE_FORMAT(
                t.confirmation_due_at,
                '%Y-%m-%dT%H:%i:%s.%fZ'
            ) AS confirmationDueAt

         FROM tickets AS t

         INNER JOIN companies AS c
            ON c.id = t.company_id

         INNER JOIN categories AS cat
            ON cat.id = t.category_id

         INNER JOIN users AS u
            ON u.id = ?
           AND u.is_active = TRUE

         WHERE t.id = ?
           AND u.id IN (t.requester_id, t.assigned_to)`,
        [recipientId, ticketId]
    );

    const ticket = rows[0];

    if (!ticket) {
        return false;
    }

    const payload = {
        ticketCode: ticket.ticketCode,
        recipientName: ticket.recipientName,
        company: ticket.company,
        category: ticket.category,
        status: ticket.status,
        priority: ticket.priority,
        confirmationDueAt: ticket.confirmationDueAt,
        solution: details.solution ?? null,
        description: details.description ?? null,
        comment: details.comment ?? null,
        reason: details.reason ?? null,
    };

    const subject = getSubject(
        eventType,
        ticket.ticketCode
    );

    await connection.execute(
        `INSERT INTO ticket_notifications (
            ticket_id,
            recipient_id,
            recipient_email,
            event_type,
            event_key,
            subject,
            payload,
            next_attempt_at,
            created_at
        )
        VALUES (
            ?, ?, ?, ?, ?, ?, ?,
            UTC_TIMESTAMP(3),
            UTC_TIMESTAMP(3)
        )
        ON DUPLICATE KEY UPDATE
            id = id`,
        [
            ticketId,
            ticket.recipientId,
            ticket.recipientEmail,
            eventType,
            eventKey,
            subject,
            JSON.stringify(payload),
        ]
    );

    return true;
}

// Recuperar notificaciones interrumpidas durante el procesamiento.
async function recoverPending() {

    await db.execute(
        `UPDATE ticket_notifications
         SET status = CASE
                WHEN attempts >= max_attempts
                THEN 'Fallida'
                ELSE 'Pendiente'
             END,
             processing_at = NULL,
             processing_token = NULL,
             next_attempt_at = UTC_TIMESTAMP(3),
             last_error = 'Procesamiento interrumpido.'
         WHERE status = 'Procesando'
           AND processing_at <
               UTC_TIMESTAMP(3) - INTERVAL 5 MINUTE`
    );
}

// Reservar la siguiente notificación pendiente.
async function claimNext() {

    const connection = await db.getConnection();

    try {

        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT
                CAST(id AS CHAR) AS id,
                ticket_id AS ticketId,
                recipient_email AS recipientEmail,
                event_type AS eventType,
                subject,
                payload,
                attempts,
                max_attempts AS maxAttempts

             FROM ticket_notifications

             WHERE status = 'Pendiente'
               AND attempts < max_attempts
               AND next_attempt_at <= UTC_TIMESTAMP(3)

             ORDER BY next_attempt_at, id

             LIMIT 1

             FOR UPDATE SKIP LOCKED`
        );

        const notification = rows[0];

        if (!notification) {

            await connection.commit();

            return null;
        }

        const token = randomUUID();

        await connection.execute(
            `UPDATE ticket_notifications
             SET status = 'Procesando',
                 processing_at = UTC_TIMESTAMP(3),
                 processing_token = ?,
                 attempts = attempts + 1
             WHERE id = ?`,
            [token, notification.id]
        );

        await connection.commit();

        return {
            ...notification,
            attempts: notification.attempts + 1,
            token,
        };

    } catch (error) {

        await connection.rollback();

        throw error;

    } finally {

        connection.release();
    }
}

// Registrar el envío aceptado por el servidor SMTP.
async function markSent(notification, messageId) {

    const [result] = await db.execute(
        `UPDATE ticket_notifications
         SET status = 'Enviada',
             sent_at = UTC_TIMESTAMP(3),
             processing_at = NULL,
             processing_token = NULL,
             message_id = ?,
             last_error = NULL
         WHERE id = ?
           AND status = 'Procesando'
           AND processing_token = ?`,
        [
            messageId ?? null,
            notification.id,
            notification.token,
        ]
    );

    return result.affectedRows === 1;
}

// Registrar un error y programar el siguiente intento.
async function markFailed(notification, errorMessage) {

    const exhausted =
        notification.attempts >= notification.maxAttempts;

    const status = exhausted
        ? 'Fallida'
        : 'Pendiente';

    const delay = notification.attempts === 1
        ? 60
        : 300;

    const [result] = await db.execute(
        `UPDATE ticket_notifications
         SET status = ?,
             processing_at = NULL,
             processing_token = NULL,
             last_error = ?,
             next_attempt_at = DATE_ADD(
                 UTC_TIMESTAMP(3),
                 INTERVAL ? SECOND
             )
         WHERE id = ?
           AND status = 'Procesando'
           AND processing_token = ?`,
        [
            status,
            String(errorMessage).slice(0, 500),
            delay,
            notification.id,
            notification.token,
        ]
    );

    return result.affectedRows === 1;
}

module.exports = {
    create,
    recoverPending,
    claimNext,
    markSent,
    markFailed,
};