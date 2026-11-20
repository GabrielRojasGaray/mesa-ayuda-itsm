'use strict';

const ticketDetailModel = require('../models/api_ticket_detail');

async function getDetail(req, res, next) {
  const rawId = req.params.id;
  const ticketId = Number(rawId);

  if (
    typeof rawId !== 'string' ||
    !/^[1-9]\d*$/.test(rawId) ||
    !Number.isSafeInteger(ticketId)
  ) {
    return res.status(400).json({
      successful: false,
      message: 'El identificador del ticket no es válido.',
    });
  }

  try {
    const ticket = await ticketDetailModel.findById(ticketId);

    if (!ticket) {
      return res.status(404).json({
        successful: false,
        message: 'No se encontró el ticket.',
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
  getDetail,
};