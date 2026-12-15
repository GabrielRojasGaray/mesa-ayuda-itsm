'use strict';

const db = require('../config/database');
const notificationModel = require('./api_ticket_notification');
const policyModel = require('./api_sla_policy');

const {
    prepareReopening,
} = require('../services/ticket_reopening');

async function respond({ ticketId, requesterId, resolvedAt, action, reason, }) {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT
                id,
                status,
                assigned_to AS assignedTo,
                technical_priority AS technicalPriority,
                sla_policy_id AS slaPolicyId,
                sla_paused_ms AS slaPausedMs,

                DATE_FORMAT(
                    resolved_at,
                    '%Y-%m-%dT%H:%i:%s.%fZ'
                ) AS resolvedAt,

                DATE_FORMAT(
                    sla_started_at,
                    '%Y-%m-%dT%H:%i:%s.%fZ'
                ) AS slaStartedAt,

                DATE_FORMAT(
                    sla_due_at,
                    '%Y-%m-%dT%H:%i:%s.%fZ'
                ) AS slaDueAt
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

        const currentDate = new Date();

        const now = currentDate
            .toISOString()
            .slice(0, 23)
            .replace('T', ' ');

        let newStatus;
        let eventType;
        let observation;

        // Confirmación del solicitante.
        if (action === 'confirm') {
            newStatus = 'Cerrado';
            eventType = 'Confirmacion';
            observation = 'Solución confirmada por el solicitante.';

            await connection.execute(
                `UPDATE tickets
                SET status = 'Cerrado',
                    closed_at = ?,
                    closure_type = 'Solicitante',
                    confirmation_due_at = NULL
                WHERE id = ?`,
                [now, ticketId]
            );

        } else if (action === 'reopen') {

            // Reapertura de la solicitud.
            newStatus = 'En Proceso';
            eventType = 'Reapertura';
            observation = reason.trim();

            let policy = null;

            if (ticket.slaPolicyId !== null) {
                policy = await policyModel.findById(
                    ticket.slaPolicyId,
                    connection
                );
            }

            const sla = prepareReopening({
                ticket,
                policy,
                now: currentDate,
            });

            await connection.execute(
                `UPDATE tickets
                SET status = 'En Proceso',
                    solution = NULL,
                    resolved_at = NULL,
                    closed_at = NULL,
                    closure_type = NULL,
                    confirmation_due_at = NULL,
                    sla_paused_ms = ?,
                    sla_due_at = ?,
                    reopen_count = reopen_count + 1
                WHERE id = ?`,
                [
                    sla.pausedMs,
                    sla.dueAt,
                    ticketId,
                ]
            );

        } else {
            throw new Error('Acción de resolución inválida.');
        }

        // Registrar movimiento en el historial.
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
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                ticketId,
                requesterId,
                ticket.status,
                newStatus,
                eventType,
                observation,
                now,
            ]
        );

        // Notificar al responsable la respuesta del solicitante.
        await notificationModel.create(connection, {
            ticketId,
            recipientId: ticket.assignedTo,
            eventType,
            eventKey: `Estado:${statusChange.insertId}`,
            details: {
                reason: eventType === 'Reapertura'
                    ? observation
                    : null,
            },
        });

        await connection.commit();

        return {
            successful: true,
            ticket: {
                id: ticketId,
                previousStatus: ticket.status,
                status: newStatus,
                closureType:
                    action === 'confirm'
                        ? 'Solicitante'
                        : null,
            },
        };

    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

async function confirm(data) {
    return respond({
        ...data,
        action: 'confirm',
    });
}

async function reopen(data) {
    return respond({
        ...data,
        action: 'reopen',
    });
}

module.exports = {
    confirm,
    reopen,
};