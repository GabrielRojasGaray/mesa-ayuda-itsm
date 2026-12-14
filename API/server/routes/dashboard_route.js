'use strict';

const dashboardCtrl = require('../controllers/dashboard_controller');

const md_auth = require('../authenticated/authenticated');
const { allowRoles } = require('../authenticated/authorized');

module.exports = (app) => {
    app.get('/api/dashboard/', md_auth.auth, allowRoles('usuario', 'analista', 'administrador'), dashboardCtrl.getDashboard);
    app.get('/api/dashboard/options/', md_auth.auth, allowRoles('usuario', 'analista', 'administrador'), dashboardCtrl.getDashboardOptions);
};