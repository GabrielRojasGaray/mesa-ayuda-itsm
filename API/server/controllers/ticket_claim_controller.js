'use strict';

const ticketModel = require('../models/api_ticket');

const allowedPriorities = new Set([
  'Baja',
  'Media',
  'Alta',
  'Crítica',
]);

async function claim(req, res, next) {
  const rawId = req.params.id;
  const ticketId = Number(rawId);
  const { technicalPriority } = req.body || {};

  if (
    typeof rawId !== 'string' ||
    !/^[1-9]\d*$/.test(rawId) ||
    !Number.isSafeInteger(ticketId) ||
    !allowedPriorities.has(technicalPriority)
  ) {
    return res.status(400).json({
      successful: false,
      message: 'Revisa el ticket y la prioridad técnica.',
    });
  }

  try {
    const claimed = await ticketModel.claim({
      ticketId,
      userId: req.user.id,
      technicalPriority,
    });

    if (!claimed) {
      return res.status(409).json({
        successful: false,
        message: 'No se pudo tomar el ticket. Actualiza la bandeja.',
      });
    }

    return res.status(200).json({
      successful: true,
      ticket: {
        id: ticketId,
        assignedTo: req.user.id,
        technicalPriority,
        status: 'En Proceso',
      },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  claim,
};