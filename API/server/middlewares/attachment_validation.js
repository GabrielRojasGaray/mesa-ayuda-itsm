'use strict';

const {
    validateAttachments,
} = require('../services/attachment');

async function validateUploadedFiles(req, res, next) {

    try {
        req.attachments = await validateAttachments(
            req.files ?? []
        );

        return next();

    } catch (error) {
        if (error.status === 400) {
            return res.status(400).json({
                successful: false,
                message: error.message,
            });
        }

        return next(error);
    }
}

module.exports = {
    validateUploadedFiles,
};