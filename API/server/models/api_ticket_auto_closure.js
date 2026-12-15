'use strict';

const db = require('../config/database');
const notificationModel = require('./api_ticket_notification');

async function findExpiredTickets() {

    const [rows] = await db.execute(
        `SELECT id
         FROM tickets
         WHERE status = 'Resuelto'
           AND confirmation_due_at IS NOT NULL
           AND confirmation_due_at <= UTC_TIMESTAMP(3)
         ORDER BY confirmation_due_at, id
         LIMIT 100`
    );

    return rows;
}

async function closeExpired(ticketId) {

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        // Bloqueamos el ticket y verificamos su vencimiento.
        const [rows] = await connection.execute(
            `SELECT
                id,
                requester_id AS requesterId
             FROM tickets
             WHERE id = ?
               AND status = 'Resuelto'
               AND confirmation_due_at IS NOT NULL
               AND confirmation_due_at <= UTC_TIMESTAMP(3)
             FOR UPDATE`,
            [ticketId]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return false;
        }

        const [dates] = await connection.execute(
            `SELECT DATE_FORMAT(
                UTC_TIMESTAMP(3),
                '%Y-%m-%d %H:%i:%s.%f'
            ) AS currentDate`
        );

        const now = dates[0].currentDate;

        // Cerrar la solicitud por vencimiento del plazo.
        await connection.execute(
            `UPDATE tickets
             SET status = 'Cerrado',
                 closed_at = ?,
                 closure_type = 'Automatico',
                 confirmation_due_at = NULL
             WHERE id = ?`,
            [now, ticketId]
        );

        // Registrar el cierre automático en el historial.
        const [statusChange] = await connection.execute(
            `INSERT INTO ticket_status_changes (
                ticket_id,
                changed_by,
                previous_status,
                new_status,
                event_type,
                observation,
                created_at
            )
            VALUES (
                ?,
                NULL,
                'Resuelto',
                'Cerrado',
                'Cierre automatico',
                ?,
                ?
            )`,
            [
                ticketId,
                'Solicitud cerrada automáticamente por vencimiento del plazo de confirmación.',
                now,
            ]
        );

        // Notificar al solicitante el cierre automático.
        await notificationModel.create(connection, {
            ticketId,
            recipientId: rows[0].requesterId,
            eventType: 'Cierre automatico',
            eventKey: `Estado:${statusChange.insertId}`,
        });

        await connection.commit();

        return true;

    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = {
    findExpiredTickets,
    closeExpired,
};