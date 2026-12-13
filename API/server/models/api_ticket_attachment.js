'use strict';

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

module.exports = {
    create,
};