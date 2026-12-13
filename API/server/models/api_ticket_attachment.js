'use strict';
const db = require('../config/database');
const {
    saveAttachments,
    removeAttachments,
} = require('../services/attachment');

async function create({
    connection,
    ticketId,
    commentId = null,
    uploadedBy,
    attachments = [],
}) {

    if (attachments.length === 0) {
        return [];
    }

    const saved = await saveAttachments(attachments);

    try {
        // Registrar los metadatos de cada archivo.
        for (const file of saved) {
            await connection.execute(
                `INSERT INTO ticket_attachments (
                    ticket_id,
                    comment_id,
                    uploaded_by,
                    original_name,
                    storage_name,
                    mime_type,
                    size_bytes,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3))`,
                [
                    ticketId,
                    commentId,
                    uploadedBy,
                    file.originalName,
                    file.storageName,
                    file.mimeType,
                    file.sizeBytes,
                ]
            );
        }

        return saved;

    } catch (error) {
        // Eliminar los archivos si falla el registro.
        await removeAttachments(saved);
        throw error;
    }
}

async function findAccessible({
    ticketId,
    user,
    attachmentId = null,
}) {

    const [rows] = await db.execute(
        `SELECT
            t.id AS ticketId,

            CAST(a.id AS CHAR) AS attachmentId,
            CAST(a.comment_id AS CHAR) AS commentId,

            a.original_name AS originalName,
            a.storage_name AS storageName,
            a.mime_type AS mimeType,
            a.size_bytes AS sizeBytes,

            DATE_FORMAT(
                a.created_at,
                '%Y-%m-%dT%H:%i:%s.%fZ'
            ) AS createdAt

         FROM tickets AS t

         LEFT JOIN ticket_attachments AS a
            ON a.ticket_id = t.id

            AND (
                ? IS NULL
                OR a.id = ?
            )

            AND (
                ? IN ('analista', 'administrador')

                OR a.comment_id IS NULL

                OR EXISTS (
                    SELECT 1
                    FROM ticket_comments AS c
                    WHERE c.id = a.comment_id
                      AND c.ticket_id = t.id
                      AND c.visibility = 'Publico'
                )
            )

         WHERE t.id = ?

           AND (
               ? = 'administrador'

               OR (
                   ? = 'analista'
                   AND t.assigned_to = ?
               )

               OR (
                   ? = 'usuario'
                   AND t.requester_id = ?
               )
           )

         ORDER BY a.created_at ASC, a.id ASC`,
        [
            attachmentId,
            attachmentId,
            user.role,
            ticketId,
            user.role,
            user.role,
            user.id,
            user.role,
            user.id,
        ]
    );

    return rows;
}

async function findByTicket({ ticketId, user }) {

    const rows = await findAccessible({
        ticketId,
        user,
    });

    if (rows.length === 0) {
        return null;
    }

    return rows
        .filter(row => row.attachmentId !== null)
        .map(row => ({
            id: row.attachmentId,
            ticketId: row.ticketId,
            commentId: row.commentId,
            originalName: row.originalName,
            mimeType: row.mimeType,
            sizeBytes: row.sizeBytes,
            createdAt: row.createdAt,
        }));
}

async function findById({
    ticketId,
    attachmentId,
    user,
}) {

    const rows = await findAccessible({
        ticketId,
        attachmentId,
        user,
    });

    if (
        rows.length === 0 ||
        rows[0].attachmentId === null
    ) {
        return null;
    }

    const file = rows[0];

    return {
        id: file.attachmentId,
        originalName: file.originalName,
        storageName: file.storageName,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
    };
}

module.exports = {
    create,
    findByTicket,
    findById,
};