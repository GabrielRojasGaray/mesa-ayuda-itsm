'use strict';

const versionsModel = require('../models/api_sla_versions');

async function list(req, res, next) {
    try {
        const policies = await versionsModel.findAll();

        res.set('Cache-Control', 'no-store');

        return res.status(200).json({
            successful: true,
            policies,
        });
    } catch (error) {
        return next(error);
    }
}

async function createDraft(req, res, next) {
    const { sourceId, name } = req.body || {};

    if (
        !Number.isSafeInteger(sourceId) ||
        sourceId <= 0 ||
        typeof name !== 'string' ||
        name.trim().length === 0 ||
        name.length > 100
    ) {
        return res.status(400).json({
            successful: false,
            message: 'Selecciona una versión de origen e indica un nombre.',
        });
    }

    try {
        const policy = await versionsModel.createDraft({
            sourceId,
            name: name.trim(),
            createdBy: req.user.id,
        });

        if (!policy) {
            return res.status(404).json({
                successful: false,
                message: 'No se encontró la versión de origen.',
            });
        }

        return res.status(201).json({
            successful: true,
            policy,
        });
    } catch (error) {
        return next(error);
    }
}

module.exports = {
    list,
    createDraft,
};