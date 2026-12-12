'use strict';

const statusModel = require('../models/api_ticket_status');

async function changeStatus(req, res, next) {

    try {
        const ticketId = Number(req.params.id);

        const {
            status,
            solution,
        } = req.body || {};

        if (
            !/^[1-9]\d*$/.test(req.params.id) ||
            !Number.isSafeInteger(ticketId) ||
            ticketId > 4294967295
        ) {
            return res.status(400).json({
                successful: false,
                message: 'Identificador de ticket inválido.',
            });
        }

        const validStatuses = [
            'En Proceso',
            'Resuelto',
            'Cerrado',
        ];

        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                successful: false,
                message: 'Estado de ticket inválido.',
            });
        }

        const result = await statusModel.changeStatus({
            ticketId,
            user: req.user,
            newStatus: status,
            solution,
        });

        if (!result.successful) {
            return res.status(result.status).json({
                successful: false,
                message: result.message,
            });
        }

        return res.status(200).json({
            successful: true,
            ticket: result.ticket,
        });

    } catch (error) {
        return next(error);
    }
}

module.exports = {
    changeStatus,
};