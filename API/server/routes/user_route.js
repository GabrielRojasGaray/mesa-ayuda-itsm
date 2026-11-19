'use strict';

const userCtrl = require('../controllers/user_controller');
const md_auth = require('../authenticated/authenticated');

module.exports = (app) => {
    app.post('/api/user/signin/', userCtrl.signin);
    app.get('/api/user/signin/session/', md_auth.auth, userCtrl.validateUserSession);
};