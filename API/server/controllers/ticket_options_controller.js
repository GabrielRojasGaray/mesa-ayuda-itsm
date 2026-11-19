'use strict';

const optionsModel = require('../models/api_ticket_options');

async function getOptions(req, res, next) {
  try {
    const options = await optionsModel.findForUser(req.user.id);

    if (!options) {
      return res.status(403).json({
        successful: false,
        message: 'Tu usuario no está habilitado para registrar tickets.',
      });
    }

    res.set('Cache-Control', 'no-store');

    return res.status(200).json({
      successful: true,
      ...options,
      urgencies: ['Baja', 'Media', 'Alta'],
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getOptions,
};