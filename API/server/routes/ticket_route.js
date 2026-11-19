'use strict';

const ticketCtrl = require('../controllers/ticket_controller');
const optionsCtrl = require('../controllers/ticket_options_controller');
const md_auth = require('../authenticated/authenticated');
const { allowRoles } = require('../authenticated/authorized');

module.exports = (app) => {
  app.get('/api/ticket/options/', md_auth.auth, allowRoles('usuario'), optionsCtrl.getOptions);

  app.post('/api/ticket/', md_auth.auth, allowRoles('usuario'), ticketCtrl.create);
};