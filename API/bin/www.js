const http = require('http');
const app = require('../app');
// Se conserva el puerto local de la API original.
const port = parseInt(process.env.PORT, 10) || 8010;
app.set('port', port);
const server = http.createServer(app);
// Escuchar en todas las interfaces del contenedor.
server.listen(port, '0.0.0.0');