const http = require('http');
const app = require('../app');
const autoClosure = require('../server/services/ticket_auto_closure');
const ticketNotification = require('../server/services/ticket_notification');
// Se conserva el puerto local de la API original.
const port = parseInt(process.env.PORT, 10) || 8010;
app.set('port', port);
const server = http.createServer(app);
// Escuchar en todas las interfaces del contenedor.
server.listen(port, '0.0.0.0', () => {
    autoClosure.start();
    ticketNotification.start();
});

server.on('close', () => {
    autoClosure.stop();
    ticketNotification.stop();
});