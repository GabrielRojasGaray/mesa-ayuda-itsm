'use strict';

const assigneesModel = require('../models/api_ticket_assignees');

async function list(req, res, next) {
  try {
    const assignees = await assigneesModel.findActive();

    res.set('Cache-Control', 'no-store');

    return res.status(200).json({
      successful: true,
      assignees,
    });
  } catch (error) {
    return next(error);
  }
}



module.exports = {
  list,
};