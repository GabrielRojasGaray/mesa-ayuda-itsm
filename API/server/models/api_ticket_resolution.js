'use strict';

const db = require('../config/database');

async function confirm({
    ticketId,
    requesterId,
    resolvedAt,
}) {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT
                id,
                status,
                DATE_FORMAT(
                    resolved_at,
                    '%Y-%m-%dT%H:%i:%s.%fZ'
                ) AS resolvedAt
             FROM tickets
             WHERE id = ?
               AND requester_id = ?
             FOR UPDATE`,
            [ticketId, requesterId]
        );

        if (rows.length === 0) {
            await connection.rollback();

            return {
                successful: false,
                status: 404,
                message: 'No se encontró la solicitud.',
            };
        }

        const ticket = rows[0];

        if (ticket.status !== 'Resuelto') {
            await connection.rollback();

            return {
                successful: false,
                status: 409,
                message: 'La solicitud debe estar resuelta.',
            };
        }

        if (ticket.resolvedAt !== resolvedAt) {
            await connection.rollback();

            return {
                successful: false,
                status: 409,
                message: 'La solución ha cambiado. Actualiza la solicitud.',
            };
        }

        const now = new Date()
            .toISOString()
            .slice(0, 23)
            .replace('T', ' ');

        await connection.execute(
            `UPDATE tickets
             SET status = 'Cerrado',
                 closed_at = ?,
                 closure_type = 'Solicitante',
                 confirmation_due_at = NULL
             WHERE id = ?`,
            [now, ticketId]
        );

        await connection.execute(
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
                ?, ?,
                'Resuelto',
                'Cerrado',
                'Confirmacion',
                ?,
                ?
            )`,
            [
                ticketId,
                requesterId,
                'Solución confirmada por el solicitante.',
                now,
            ]
        );

        await connection.commit();

        return {
            successful: true,
            ticket: {
                id: ticketId,
                previousStatus: 'Resuelto',
                status: 'Cerrado',
                closureType: 'Solicitante',
            },
        };

    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = {
    confirm,
};