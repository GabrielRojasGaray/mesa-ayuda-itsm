'use strict';

const ticketModel = require('../models/api_ticket');

const allowedUrgencies = new Set([
  'Baja',
  'Media',
  'Alta',
]);

async function create(req, res, next) {
  const {
    areaId: rawAreaId,
    categoryId: rawCategoryId,
    urgency,
    description,
  } = req.body || {};

  const multipart =
    typeof req.is === 'function' &&
    req.is('multipart/form-data');

  const areaId =
    multipart &&
      typeof rawAreaId === 'string' &&
      /^[1-9]\d*$/.test(rawAreaId)
      ? Number(rawAreaId)
      : rawAreaId;

  const categoryId =
    multipart &&
      typeof rawCategoryId === 'string' &&
      /^[1-9]\d*$/.test(rawCategoryId)
      ? Number(rawCategoryId)
      : rawCategoryId;
  const validIds =
    Number.isSafeInteger(areaId) &&
    areaId > 0 &&
    Number.isSafeInteger(categoryId) &&
    categoryId > 0;
  const validDescription =
    typeof description === 'string' &&
    description.trim().length > 0 &&
    description.length <= 5000;
  if (
    !validIds ||
    !allowedUrgencies.has(urgency) ||
    !validDescription
  ) {
    return res.status(400).json({
      successful: false,
      message: 'Revisa el área, la categoría, la urgencia y la descripción.',
    });
  }
  try {
    const ticket = await ticketModel.create({
      requesterId: req.user.id,
      areaId,
      categoryId,
      urgency,
      description: description.trim(),
      ...(req.attachments?.length
        ? { attachments: req.attachments }
        : {}),
    });
    if (!ticket) {
      return res.status(400).json({
        successful: false,
        message: 'No se pudo registrar el ticket con los datos seleccionados.',
      });
    }
    return res.status(201).json({
      successful: true,
      ticket: {
        id: ticket.id,
        status: 'Abierto',
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  create,
};