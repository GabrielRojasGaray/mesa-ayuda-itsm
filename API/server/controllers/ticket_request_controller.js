'use strict';

const requestModel = require('../models/api_ticket_request');

const allowedStatuses = new Set([
  'Abierto',
  'En Proceso',
  'Resuelto',
  'Cerrado',
]);

/* ==========================================
   LISTAR MIS SOLICITUDES
========================================== */

async function list(req, res, next) {

  const status = req.query.status;

  if (
    status !== undefined &&
    !allowedStatuses.has(status)
  ) {
    return res.status(400).json({
      successful: false,
      message: 'Selecciona un estado válido.',
    });
  }

  try {

    const tickets = await requestModel.findAllByRequester({
      requesterId: req.user.id,
      status: status ?? null,
    });

    res.set('Cache-Control', 'no-store');

    return res.status(200).json({
      successful: true,
      tickets,
    });

  } catch (error) {
    return next(error);
  }
}

/* ==========================================
   DETALLE DE SOLICITUD PROPIA
========================================== */

async function getDetail(req, res, next) {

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

  try {

    const ticket =
      await requestModel.findByRequesterAndId({
        requesterId: req.user.id,
        ticketId,
      });

    if (!ticket) {
      return res.status(404).json({
        successful: false,
        message: 'No se encontró la solicitud.',
      });
    }

    res.set('Cache-Control', 'no-store');

    return res.status(200).json({
      successful: true,
      ticket,
    });

  } catch (error) {
    return next(error);
  }
}

module.exports = {
  list,
  getDetail,
};