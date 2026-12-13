'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const {
    MAX_FILE_SIZE,
    MAX_FILES,
} = require('../middlewares/attachment_upload');

const allowedTypes = {
    'image/jpeg': {
        extension: 'jpg',
        accepted: ['.jpg', '.jpeg'],
    },
    'image/png': {
        extension: 'png',
        accepted: ['.png'],
    },
    'image/webp': {
        extension: 'webp',
        accepted: ['.webp'],
    },
    'application/pdf': {
        extension: 'pdf',
        accepted: ['.pdf'],
    },
};

function validationError(message) {
    const error = new Error(message);
    error.status = 400;
    return error;
}

function getUploadDirectory() {
    const directory = process.env.UPLOAD_DIR;

    if (!directory || !path.isAbsolute(directory)) {
        throw new Error(
            'El directorio de archivos no está configurado.'
        );
    }

    return directory;
}

function validateOriginalName(name) {

    if (
        typeof name !== 'string' ||
        name.trim().length === 0 ||
        name.length > 255 ||
        /[\\/\x00-\x1F\x7F]/.test(name)
    ) {
        throw validationError(
            'El nombre del archivo no es válido.'
        );
    }

    return name.trim();
}

async function validateFile(file) {

    if (
        !file ||
        !Buffer.isBuffer(file.buffer) ||
        file.buffer.length === 0
    ) {
        throw validationError(
            'No se permiten archivos vacíos.'
        );
    }

    if (file.buffer.length > MAX_FILE_SIZE) {
        throw validationError(
            'El archivo supera el máximo permitido de 5 MB.'
        );
    }

    const originalName = validateOriginalName(
        file.originalname
    );

    // Verificar el formato mediante la firma del archivo.
    const { fileTypeFromBuffer } = await import('file-type');

    let detected;

    try {
        detected = await fileTypeFromBuffer(file.buffer);
    } catch {
        throw validationError(
            'No se pudo reconocer el formato del archivo.'
        );
    }

    if (
        !detected ||
        !Object.hasOwn(allowedTypes, detected.mime)
    ) {
        throw validationError(
            'Solo se permiten archivos JPG, PNG, WEBP y PDF.'
        );
    }

    const type = allowedTypes[detected.mime];

    const extension = path.extname(
        originalName
    ).toLowerCase();

    if (!type.accepted.includes(extension)) {
        throw validationError(
            'La extensión no coincide con el contenido del archivo.'
        );
    }

    return {
        originalName,
        storageName: `${randomUUID()}.${type.extension}`,
        mimeType: detected.mime,
        sizeBytes: file.buffer.length,
        buffer: file.buffer,
    };
}

async function validateAttachments(files = []) {

    if (!Array.isArray(files)) {
        throw validationError(
            'La lista de archivos no es válida.'
        );
    }

    if (files.length > MAX_FILES) {
        throw validationError(
            'Se permiten hasta 5 archivos adjuntos.'
        );
    }

    const attachments = [];

    for (const file of files) {
        const attachment = await validateFile(file);

        attachments.push(attachment);
    }

    return attachments;
}

function getStoragePath(storageName) {

    if (
        typeof storageName !== 'string' ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|png|webp|pdf)$/i.test(storageName)
    ) {
        throw new Error(
            'El identificador del archivo no es válido.'
        );
    }

    return path.join(
        getUploadDirectory(),
        storageName
    );
}

async function removeAttachments(attachments = []) {

    for (const attachment of attachments) {
        try {
            await fs.unlink(
                getStoragePath(attachment.storageName)
            );

        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error(
                    'Error al eliminar archivo adjunto:',
                    error.code
                );
            }
        }
    }
}

async function saveAttachments(attachments = []) {

    const saved = [];

    try {
        for (const attachment of attachments) {

            const filePath = getStoragePath(
                attachment.storageName
            );

            await fs.writeFile(
                filePath,
                attachment.buffer,
                {
                    flag: 'wx',
                    mode: 0o600,
                }
            );

            saved.push({
                originalName: attachment.originalName,
                storageName: attachment.storageName,
                mimeType: attachment.mimeType,
                sizeBytes: attachment.sizeBytes,
            });
        }

        return saved;

    } catch (error) {
        await removeAttachments(saved);
        throw error;
    }
}

module.exports = {
    validateAttachments,
    saveAttachments,
    removeAttachments,
    getStoragePath,
};