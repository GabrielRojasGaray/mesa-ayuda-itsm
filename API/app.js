'use strict';
const express = require('express');
const healthRoutes = require('./server/routes/health');
const app = express();
app.use(express.json({ limit: '5mb' }));
app.use('/health', healthRoutes);
require('./server/routes/user_route')(app);
require('./server/routes/ticket_route')(app);
require('./server/routes/sla_route')(app);
require('./server/routes/dashboard_route')(app);
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.publicMessage || 'Error interno del servidor' });
});
module.exports = app;