'use strict';

const ticketListModel = require('../models/api_ticket_list');

const allowedFilters = new Set([
  'unassigned',
  'mine',
  'all',
]);

async function list(req, res, next) {
  const filter = req.query.filter ?? 'unassigned';

  if (!allowedFilters.has(filter)) {
    return res.status(400).json({
      successful: false,
      message: 'Selecciona un filtro válido.',
    });
  }

  if (filter === 'all' && req.user.role !== 'administrador') {
    return res.status(403).json({
      successful: false,
      message: 'No tienes permiso para consultar todos los tickets.',
    });
  }

  try {
    const tickets = await ticketListModel.findAll({
      filter,
      userId: req.user.id,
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

module.exports = {
  list,
};
