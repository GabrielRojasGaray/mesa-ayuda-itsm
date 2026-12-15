'use strict';

const db = require('../config/database');
const notificationModel = require('./api_ticket_notification');

const policyModel = require('./api_sla_policy');

const {
    calculateConfirmationDueAt,
} = require('../services/sla');

const {
    validateTransition,
} = require('../services/ticket_status');



async function changeStatus({
    ticketId,
    user,
    newStatus,
    solution,
}) {

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        // Bloqueamos el registro durante la operación.
        const [rows] = await connection.execute(
            `SELECT
                id,
                status,
                requester_id AS requesterId,
                assigned_to AS assignedTo,
                sla_policy_id AS slaPolicyId
            FROM tickets
            WHERE id = ?
            FOR UPDATE`,
            [ticketId]
        );

        if (rows.length === 0) {
            await connection.rollback();

            return {
                successful: false,
                status: 404,
                message: 'El ticket no existe.',
            };
        }

        const ticket = rows[0];

        // Validamos permisos y transición.
        const validation = validateTransition({
            ticket,
            user,
            newStatus,
            solution,
        });

        if (!validation.valid) {
            await connection.rollback();

            return {
                successful: false,
                status: validation.status,
                message: validation.message,
            };
        }

        // Fecha UTC común para el cambio y su auditoría.
        const currentDate = new Date();

        const now = currentDate
            .toISOString()
            .slice(0, 23)
            .replace('T', ' ');

        const observation =
            newStatus === 'Resuelto'
                ? solution.trim()
                : null;

        // Iniciar atención.
        if (newStatus === 'En Proceso') {
            await connection.execute(
                `UPDATE tickets
         SET status = ?
         WHERE id = ?`,
                [newStatus, ticketId]
            );
        }

        // Resolver ticket.
        if (newStatus === 'Resuelto') {

            let policyId = ticket.slaPolicyId;

            if (policyId === null) {
                const [configuration] = await connection.execute(
                    `SELECT active_policy_id AS activePolicyId
                    FROM sla_configuration
                    WHERE id = 1`
                );

                policyId = configuration[0]?.activePolicyId;
            }

            let confirmationDueAt = null;

            if (policyId != null) {
                const policy = await policyModel.findById(
                    policyId,
                    connection
                );

                if (!policy) {
                    throw new Error(
                        'No se encontró la configuración SLA.'
                    );
                }

                confirmationDueAt = calculateConfirmationDueAt({
                    resolvedAt: currentDate,
                    policy,
                });
            }

            await connection.execute(
                `UPDATE tickets
                SET status = ?,
                    solution = ?,
                    resolved_at = ?,
                    confirmation_due_at = ?
                WHERE id = ?`,
                [
                    newStatus,
                    observation,
                    now,
                    confirmationDueAt,
                    ticketId,
                ]
            );
        }

        // Cerrar ticket.
        if (newStatus === 'Cerrado') {
            await connection.execute(
                `UPDATE tickets
                SET status = ?,
                    closed_at = ?,
                    closure_type = 'Administrador',
                    confirmation_due_at = NULL
                WHERE id = ?`,
                [
                    newStatus,
                    now,
                    ticketId,
                ]
            );
        }

        // Registrar historial de cambios.
        const eventTypes = {
            'En Proceso': 'Inicio',
            'Resuelto': 'Resolucion',
            'Cerrado': 'Cierre administrativo',
        };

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
                user.id,
                ticket.status,
                newStatus,
                eventTypes[newStatus],
                observation,
                now,
            ]
        );

        // Registrar la notificación del cambio de estado.
        await notificationModel.create(connection, {
            ticketId,
            recipientId: ticket.requesterId,
            eventType: eventTypes[newStatus],
            eventKey: `Estado:${statusChange.insertId}`,
            details: {
                solution: newStatus === 'Resuelto'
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
    changeStatus,
};