'use strict';

const resolutionModel = require('../models/api_ticket_resolution');

async function respond(req, res, next, action) {
    const rawId = req.params.id;
    const ticketId = Number(rawId);

    if (
        typeof rawId !== 'string' ||
        !/^[1-9]\d*$/.test(rawId) ||
        !Number.isSafeInteger(ticketId) ||
        ticketId > 4294967295
    ) {
        return res.status(400).json({
            successful: false,
            message: 'Identificador de solicitud inválido.',
        });
    }

    const { resolvedAt } = req.body ?? {};

    if (
        typeof resolvedAt !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(resolvedAt) ||
        Number.isNaN(Date.parse(resolvedAt))
    ) {
        return res.status(400).json({
            successful: false,
            message: 'Fecha de resolución inválida.',
        });
    }
    const { reason } = req.body ?? {};

    if (
        action === 'reopen' &&
        (
            typeof reason !== 'string' ||
            reason.trim().length === 0 ||
            reason.trim().length > 5000
        )
    ) {
        return res.status(400).json({
            successful: false,
            message: 'Ingresa un motivo de reapertura de hasta 5000 caracteres.',
        });
    }

    try {
        const operation = action === 'confirm'
            ? resolutionModel.confirm
            : resolutionModel.reopen;

        const result = await operation({
            ticketId,
            requesterId: req.user.id,
            resolvedAt,
            reason: action === 'reopen'
                ? reason.trim()
                : undefined,
        });

        if (!result.successful) {
            return res.status(result.status).json({
                successful: false,
                message: result.message,
            });
        }

        return res.status(200).json({
            successful: true,
            message: action === 'confirm'
                ? 'Solución confirmada correctamente.'
                : 'La solicitud fue reabierta correctamente.',
            ticket: result.ticket,
        });

    } catch (error) {
        return next(error);
    }
}

async function confirm(req, res, next) {
    return respond(req, res, next, 'confirm');
}

async function reopen(req, res, next) {
    return respond(req, res, next, 'reopen');
}

module.exports = {
    confirm,
    reopen,
};