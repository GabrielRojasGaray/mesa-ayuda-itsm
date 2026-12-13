'use strict';

const policyCtrl = require('../controllers/sla_policy_controller');
const versionsCtrl = require('../controllers/sla_versions_controller');
const activationCtrl = require('../controllers/sla_activation_controller');

const md_auth = require('../authenticated/authenticated');
const { allowRoles } = require('../authenticated/authorized');

module.exports = (app) => {
  app.get('/api/sla/policies/', md_auth.auth, allowRoles('administrador'), versionsCtrl.list);
  app.post('/api/sla/policies/', md_auth.auth, allowRoles('administrador'), versionsCtrl.createDraft);
  app.get('/api/sla/policies/:id/', md_auth.auth, allowRoles('administrador'), policyCtrl.getDetail);
  app.put('/api/sla/policies/:id/targets/', md_auth.auth, allowRoles('administrador'), policyCtrl.updateTargets);
  app.put('/api/sla/policies/:id/schedule/', md_auth.auth, allowRoles('administrador'), policyCtrl.updateSchedule);
  app.put('/api/sla/policies/:id/exceptions/:date/', md_auth.auth, allowRoles('administrador'), policyCtrl.saveException);
  app.delete('/api/sla/policies/:id/exceptions/:date/', md_auth.auth, allowRoles('administrador'), policyCtrl.deleteException);
  app.post('/api/sla/policies/:id/activate/', md_auth.auth, allowRoles('administrador'), activationCtrl.activate);
  app.put('/api/sla/policies/:id/confirmation/', md_auth.auth, allowRoles('administrador'), policyCtrl.updateConfirmationDays);
};