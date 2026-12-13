'use strict';

const commentModel = require('../models/api_ticket_comment');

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

async function list(req, res, next) {

    const ticketId = getTicketId(req.params.id);

    if (ticketId === null) {
        return res.status(400).json({
            successful: false,
            message: 'Identificador de solicitud inválido.',
        });
    }

    try {
        const result = await commentModel.findByTicket({
            ticketId,
            user: req.user,
        });

        if (!result) {
            return res.status(404).json({
                successful: false,
                message: 'No se encontró la solicitud.',
            });
        }

        res.set('Cache-Control', 'no-store');

        return res.status(200).json({
            successful: true,
            canComment: result.canComment,
            canCreateInternal: result.canCreateInternal,
            comments: result.comments,
        });

    } catch (error) {
        return next(error);
    }
}

async function create(req, res, next) {

    const ticketId = getTicketId(req.params.id);

    if (ticketId === null) {
        return res.status(400).json({
            successful: false,
            message: 'Identificador de solicitud inválido.',
        });
    }

    const {
        message,
        visibility = 'Publico',
    } = req.body ?? {};

    if (
        typeof message !== 'string' ||
        message.trim().length === 0 ||
        message.trim().length > 5000
    ) {
        return res.status(400).json({
            successful: false,
            message: 'Ingresa un comentario de hasta 5000 caracteres.',
        });
    }

    if (!['Publico', 'Interno'].includes(visibility)) {
        return res.status(400).json({
            successful: false,
            message: 'La visibilidad del comentario no es válida.',
        });
    }

    if (
        visibility === 'Interno' &&
        req.user.role === 'usuario'
    ) {
        return res.status(403).json({
            successful: false,
            message: 'No tienes permiso para registrar notas internas.',
        });
    }

    try {
        const result = await commentModel.create({
            ticketId,
            user: req.user,
            visibility,
            message: message.trim(),
            ...(req.attachments?.length
                ? { attachments: req.attachments }
                : {}),
        });

        if (!result.successful) {
            return res.status(result.status).json({
                successful: false,
                message: result.message,
            });
        }

        return res.status(201).json({
            successful: true,
            message: visibility === 'Interno'
                ? 'Nota interna registrada correctamente.'
                : 'Comentario publicado correctamente.',
            comment: result.comment,
        });

    } catch (error) {
        return next(error);
    }
}

module.exports = {
    list,
    create,
};