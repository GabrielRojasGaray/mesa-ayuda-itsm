'use strict';

const resolutionModel = require('../models/api_ticket_resolution');

async function confirm(req, res, next) {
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

    try {
        const result = await resolutionModel.confirm({
            ticketId,
            requesterId: req.user.id,
            resolvedAt,
        });

        if (!result.successful) {
            return res.status(result.status).json({
                successful: false,
                message: result.message,
            });
        }

        return res.status(200).json({
            successful: true,
            message: 'Solución confirmada correctamente.',
            ticket: result.ticket,
        });

    } catch (error) {
        return next(error);
    }
}

module.exports = {
    confirm,
};