'use strict';

const activationModel = require('../models/api_sla_activation');

async function activate(req, res, next) {
    const rawId = req.params.id;
    const policyId = Number(rawId);

    if (
        typeof rawId !== 'string' ||
        !/^[1-9]\d*$/.test(rawId) ||
        !Number.isSafeInteger(policyId) ||
        req.body?.calendarReviewed !== true
    ) {
        return res.status(400).json({
            successful: false,
            message: 'Selecciona una versión y confirma la revisión del calendario.',
        });
    }

    try {
        const result = await activationModel.activate({
            policyId,
            changedBy: req.user.id,
        });

        if (result === 'conflict') {
            return res.status(409).json({
                successful: false,
                message: 'La versión no existe o ya no está en borrador.',
            });
        }

        if (result === 'invalid') {
            return res.status(400).json({
                successful: false,
                message: 'Revisa los horarios, excepciones y plazos de la versión.',
            });
        }

        return res.status(200).json({
            successful: true,
            message: 'Versión SLA activada.',
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    activate,
};