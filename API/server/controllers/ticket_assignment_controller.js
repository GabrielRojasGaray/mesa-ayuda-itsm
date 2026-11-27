'use strict';

const ticketModel = require('../models/api_ticket');

const allowedPriorities = new Set([
    'Baja',
    'Media',
    'Alta',
    'Crítica',
]);

async function assign(req, res, next) {
    const rawId = req.params.id;
    const ticketId = Number(rawId);

    const {
        assignedTo,
        technicalPriority,
    } = req.body || {};

    const validTicketId =
        typeof rawId === 'string' &&
        /^[1-9]\d*$/.test(rawId) &&
        Number.isSafeInteger(ticketId);

    const validAssignedTo =
        Number.isSafeInteger(assignedTo) &&
        assignedTo > 0;

    if (
        !validTicketId ||
        !validAssignedTo ||
        !allowedPriorities.has(technicalPriority)
    ) {
        return res.status(400).json({
            successful: false,
            message: 'Revisa el ticket, el responsable y la prioridad técnica.',
        });
    }

    try {
        const assigned = await ticketModel.assign({
            ticketId,
            assignedTo,
            changedBy: req.user.id,
            technicalPriority,
        });

        if (!assigned) {
            return res.status(409).json({
                successful: false,
                message: 'No se pudo asignar el ticket. Revisa su estado y el responsable.',
            });
        }

        return res.status(200).json({
            successful: true,
            ticket: {
                id: ticketId,
                assignedTo,
                technicalPriority,
            },
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    assign,
};