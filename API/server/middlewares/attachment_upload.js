'use strict';

const multer = require('multer');

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 5;

const upload = multer({
    storage: multer.memoryStorage(),
    defParamCharset: 'utf8',

    limits: {
        fileSize: MAX_FILE_SIZE,
        files: MAX_FILES,
        fields: 20,
        fieldSize: 64 * 1024,
        parts: 26,
    },
});

const receiveFiles = upload.array(
    'attachments',
    MAX_FILES
);

function uploadAttachments(req, res, next) {

    // Mantener compatibilidad con solicitudes sin archivos.
    if (!req.is('multipart/form-data')) {
        req.files = [];
        return next();
    }

    receiveFiles(req, res, error => {

        if (!error) {
            return next();
        }

        if (error instanceof multer.MulterError) {

            if (error.code === 'LIMIT_FILE_SIZE') {
                return res.status(413).json({
                    successful: false,
                    message: 'Cada archivo debe tener un tamaño máximo de 5 MB.',
                });
            }

            if (
                error.code === 'LIMIT_FILE_COUNT' ||
                error.code === 'LIMIT_UNEXPECTED_FILE'
            ) {
                return res.status(400).json({
                    successful: false,
                    message: 'Se permiten hasta 5 archivos en el campo attachments.',
                });
            }

            return res.status(400).json({
                successful: false,
                message: 'El formulario de archivos no es válido.',
            });
        }

        return res.status(400).json({
            successful: false,
            message: 'No se pudieron recibir los archivos adjuntos.',
        });
    });
}

module.exports = {
    uploadAttachments,
    MAX_FILE_SIZE,
    MAX_FILES,
};