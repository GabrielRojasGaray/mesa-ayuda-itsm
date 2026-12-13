'use strict';

const attachmentModel =
    require('../models/api_ticket_attachment');

const {
    getStoragePath,
} = require('../services/attachment');

function getTicketId(rawId) {
    const ticketId = Number(rawId);

    if (
        typeof rawId !== 'string' ||
        !/^[1-9]\d*$/.test(rawId) ||
        !Number.isSafeInteger(ticketId) ||
        ticketId > 4294967295
    ) {
        return null;
    }

    return ticketId;
}

function validAttachmentId(value) {
    return (
        typeof value === 'string' &&
        /^[1-9]\d{0,19}$/.test(value) &&
        BigInt(value) <= 18446744073709551615n
    );
}

async function list(req, res, next) {

    const ticketId = getTicketId(req.params.id);

    if (ticketId === null) {
        return res.status(400).json({
            successful: false,
            message: 'Identificador de solicitud inválido.',
        });
    }

    try {
        const attachments =
            await attachmentModel.findByTicket({
                ticketId,
                user: req.user,
            });

        if (attachments === null) {
            return res.status(404).json({
                successful: false,
                message: 'No se encontró la solicitud.',
            });
        }

        res.set('Cache-Control', 'no-store');

        return res.status(200).json({
            successful: true,
            attachments,
        });

    } catch (error) {
        return next(error);
    }
}

async function download(req, res, next) {

    const ticketId = getTicketId(req.params.id);
    const attachmentId = req.params.attachmentId;

    if (
        ticketId === null ||
        !validAttachmentId(attachmentId)
    ) {
        return res.status(400).json({
            successful: false,
            message: 'Identificador de archivo o solicitud inválido.',
        });
    }

    try {
        const attachment = await attachmentModel.findById({
            ticketId,
            attachmentId,
            user: req.user,
        });

        if (!attachment) {
            return res.status(404).json({
                successful: false,
                message: 'No se encontró el archivo solicitado.',
            });
        }

        const filePath = getStoragePath(
            attachment.storageName
        );

        res.set({
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
            'Content-Type': attachment.mimeType,
        });

        return res.download(
            filePath,
            attachment.originalName,
            error => {

                if (!error) {
                    return;
                }

                if (res.headersSent) {
                    return next(error);
                }

                if (
                    error.code === 'ENOENT' ||
                    error.status === 404
                ) {
                    res.removeHeader('Content-Disposition');
                    res.removeHeader('Content-Type');

                    return res.status(404).json({
                        successful: false,
                        message: 'El archivo no está disponible.',
                    });
                }

                return next(error);
            }
        );

    } catch (error) {
        return next(error);
    }
}

module.exports = {
    list,
    download,
};