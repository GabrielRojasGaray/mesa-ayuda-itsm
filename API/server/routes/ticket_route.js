'use strict';

const ticketCtrl = require('../controllers/ticket_controller');
const optionsCtrl = require('../controllers/ticket_options_controller');
const claimCtrl = require('../controllers/ticket_claim_controller');
const assignmentCtrl = require('../controllers/ticket_assignment_controller');
const listCtrl = require('../controllers/ticket_list_controller');
const detailCtrl = require('../controllers/ticket_detail_controller');
const assigneesCtrl = require('../controllers/ticket_assignees_controller');
const statusCtrl = require('../controllers/ticket_status_controller');
const requestCtrl = require('../controllers/ticket_request_controller');
const resolutionCtrl = require('../controllers/ticket_resolution_controller');
const commentCtrl = require('../controllers/ticket_comment_controller');
const attachmentCtrl = require('../controllers/ticket_attachment_controller');


const md_auth = require('../authenticated/authenticated');
const { allowRoles } = require('../authenticated/authorized');
const { uploadAttachments } = require('../middlewares/attachment_upload');
const { validateUploadedFiles } = require('../middlewares/attachment_validation');

module.exports = (app) => {
  app.get('/api/ticket/options/', md_auth.auth, allowRoles('usuario'), optionsCtrl.getOptions);
  app.post('/api/ticket/', md_auth.auth, allowRoles('usuario'), uploadAttachments, validateUploadedFiles, ticketCtrl.create);
  app.get('/api/ticket/requests/', md_auth.auth, allowRoles('usuario'), requestCtrl.list);
  app.get('/api/ticket/requests/:id/', md_auth.auth, allowRoles('usuario'), requestCtrl.getDetail);
  app.get('/api/ticket/', md_auth.auth, allowRoles('analista', 'administrador'), listCtrl.list);
  app.get('/api/ticket/assignees/', md_auth.auth, allowRoles('administrador'), assigneesCtrl.list);
  app.patch('/api/ticket/:id/claim/', md_auth.auth, allowRoles('analista', 'administrador'), claimCtrl.claim);
  app.patch('/api/ticket/:id/assignment/', md_auth.auth, allowRoles('administrador'), assignmentCtrl.assign);
  app.patch('/api/ticket/:id/status/', md_auth.auth, allowRoles('analista', 'administrador'), statusCtrl.changeStatus);
  app.get('/api/ticket/:id/', md_auth.auth, allowRoles('analista', 'administrador'), detailCtrl.getDetail);
  app.patch('/api/ticket/requests/:id/confirm/', md_auth.auth, allowRoles('usuario'), resolutionCtrl.confirm);
  app.patch('/api/ticket/requests/:id/reopen/', md_auth.auth, allowRoles('usuario'), resolutionCtrl.reopen);
  app.get('/api/ticket/:id/comments/', md_auth.auth, allowRoles('usuario', 'analista', 'administrador'), commentCtrl.list);
  app.post('/api/ticket/:id/comments/', md_auth.auth, allowRoles('usuario', 'analista', 'administrador'), uploadAttachments, validateUploadedFiles, commentCtrl.create);
  app.get('/api/ticket/:id/attachments/', md_auth.auth, allowRoles('usuario', 'analista', 'administrador'), attachmentCtrl.list);
  app.get('/api/ticket/:id/attachments/:attachmentId/', md_auth.auth, allowRoles('usuario', 'analista', 'administrador'), attachmentCtrl.download);

};