# Mesa de ayuda TI — base inicial

Prototipo académico para Transportes Santa María y PetroAmerica.
Esta carpeta es el único contenido propuesto para el futuro repositorio privado.
Proyecto ITSM permanece intacto y fuera de esta carpeta como referencia del trabajo previo.

## Alcance inicial

- API Express: GET /health en http://localhost:8010/health.
- Ionic/Angular: pantalla inicial en http://localhost:8100.
- Docker para ambas aplicaciones, sin base de datos todavía.
- Sin login, tickets, adjuntos, notificaciones ni conexión corporativa.


## Ejecución

Con Docker Desktop activo, desde esta carpeta:

    docker compose up --build

Detener con Ctrl+C y docker compose down. No hace falta un .env para esta base.

Sin Docker:
- API: entrar a API, ejecutar npm ci y npm start (Node 20 o superior).
- Web: entrar a APPWEB, ejecutar npm ci y npm start -- --port 8100.
  Usar Node 22.12 o superior compatible con Angular 20; Node 20.12 no cumple.

PORT se recibe del entorno. npm start en API no carga automáticamente un .env.
No se copian node_modules ni cachés: npm ci reconstruye las dependencias.
package.json y package-lock.json se conservan juntos, sin actualizar dependencias.
El identificador heredado cl.tsm.sgo se conserva en esos dos archivos de la web;
no configura una conexión a producción.

## Historial y siguientes avances
