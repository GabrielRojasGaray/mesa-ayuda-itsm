'use strict';

const db = require('../config/database');
const notificationModel = require('./api_ticket_notification');
const attachmentModel = require('./api_ticket_attachment');

const {
    removeAttachments,
} = require('../services/attachment');

function canAccess(ticket, user) {
    if (user.role === 'administrador') {
        return true;
    }

    if (user.role === 'analista') {
        return ticket.assignedTo === user.id;
    }

    if (user.role === 'usuario') {
        return ticket.requesterId === user.id;
    }

    return false;
}

async function findByTicket({ ticketId, user }) {

    const [rows] = await db.execute(
        `SELECT
            t.id AS ticketId,
            t.status,
            t.requester_id AS requesterId,
            t.assigned_to AS assignedTo,

            CAST(c.id AS CHAR) AS commentId,
            c.visibility,
            c.message,

            CASE
                WHEN ? = 'usuario'
                     AND c.author_id <> t.requester_id
                    THEN 'Equipo TI'
                ELSE author.name
            END AS authorName,

            CASE
                WHEN c.author_id = ? THEN 1
                ELSE 0
            END AS isOwn,

            DATE_FORMAT(
                c.created_at,
                '%Y-%m-%dT%H:%i:%s.%fZ'
            ) AS createdAt

         FROM tickets AS t

         LEFT JOIN ticket_comments AS c
            ON c.ticket_id = t.id
            AND (
                ? IN ('analista', 'administrador')
                OR c.visibility = 'Publico'
            )

         LEFT JOIN users AS author
            ON author.id = c.author_id

         WHERE t.id = ?
           AND (
               ? = 'administrador'
               OR (? = 'analista' AND t.assigned_to = ?)
               OR (? = 'usuario' AND t.requester_id = ?)
           )

         ORDER BY c.created_at DESC, c.id DESC`,
        [
            user.role,
            user.id,
            user.role,
            ticketId,
            user.role,
            user.role,
            user.id,
            user.role,
            user.id,
        ]
    );

    if (rows.length === 0) {
        return null;
    }

    const ticket = rows[0];

    const comments = rows
        .filter(row => row.commentId !== null)
        .map(row => ({
            id: row.commentId,
            authorName: row.authorName,
            visibility: row.visibility,
            message: row.message,
            isOwn: Boolean(row.isOwn),
            createdAt: row.createdAt,
        }));

    return {
        canComment: ['Abierto', 'En Proceso'].includes(
            ticket.status
        ),

        canCreateInternal:
            ['analista', 'administrador'].includes(user.role) &&
            ['Abierto', 'En Proceso'].includes(ticket.status),

        comments,
    };
}

async function create({
    ticketId,
    user,
    visibility,
    message,
    attachments = [],
}) {
    const connection = await db.getConnection();

    let savedAttachments = [];
    let committing = false;

    try {
        await connection.beginTransaction();

        // Bloqueamos el ticket durante la publicación.
        const [rows] = await connection.execute(
            `SELECT
                id,
                status,
                requester_id AS requesterId,
                assigned_to AS assignedTo
             FROM tickets
             WHERE id = ?
             FOR UPDATE`,
            [ticketId]
        );

        if (
            rows.length === 0 ||
            !canAccess(rows[0], user)
        ) {
            await connection.rollback();

            return {
                successful: false,
                status: 404,
                message: 'No se encontró la solicitud.',
            };
        }

        const ticket = rows[0];

        // Validamos el estado actual del ticket.
        if (!['Abierto', 'En Proceso'].includes(ticket.status)) {
            await connection.rollback();

            return {
                successful: false,
                status: 409,
                message: 'La solicitud no permite nuevos comentarios.',
            };
        }

        if (
            visibility === 'Interno' &&
            !['analista', 'administrador'].includes(user.role)
        ) {
            await connection.rollback();

            return {
                successful: false,
                status: 403,
                message: 'No tienes permiso para registrar notas internas.',
            };
        }

        // Registrar el comentario.
        const [result] = await connection.execute(
            `INSERT INTO ticket_comments (
                ticket_id,
                author_id,
                visibility,
                message,
                created_at
            )
            VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3))`,
            [
                ticketId,
                user.id,
                visibility,
                message,
            ]
        );

        // Registrar los archivos asociados al comentario.
        if (attachments.length > 0) {
            savedAttachments = await attachmentModel.create({
                connection,
                ticketId,
                commentId: result.insertId,
                uploadedBy: user.id,
                attachments,
            });
        }

        // Notificar los comentarios públicos.
        if (visibility === 'Publico') {

            const recipientId = user.role === 'usuario'
                ? ticket.assignedTo
                : ticket.requesterId;

            if (recipientId && recipientId !== user.id) {

                await notificationModel.create(connection, {
                    ticketId,
                    recipientId,
                    eventType: 'Comentario',
                    eventKey: `Comentario:${result.insertId}`,
                    details: {
                        comment: message,
                    },
                });
            }
        }

        committing = true;

        await connection.commit();

        return {
            successful: true,
            comment: {
                id: String(result.insertId),
                ticketId,
                visibility,
            },
        };
    } catch (error) {
        await connection.rollback();

        if (!committing && savedAttachments.length > 0) {
            await removeAttachments(savedAttachments);
        }

        throw error;

    } finally {
        connection.release();
    }
}

module.exports = {
    findByTicket,
    create,
};