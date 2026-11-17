# Mesa de ayuda TI — base inicial

Prototipo académico para Transportes Santa María y PetroAmerica.
Esta carpeta es el único contenido propuesto para el futuro repositorio privado.
Proyecto ITSM permanece intacto y fuera de esta carpeta como referencia del trabajo previo.

## Alcance inicial

- API Express: GET /health en http://localhost:8010/health.
- Ionic/Angular: pantalla inicial en http://localhost:8100.
- Docker para ambas aplicaciones, sin base de datos todavía.
- Sin login, tickets, adjuntos, notificaciones ni conexión corporativa.

Conservamos CommonJS, app.js, bin/www.js y server/routes en la API;
Angular con NgModule, páginas y carga diferida en la web.
Servicios e interfaces se añadirán al implementar funcionalidades.
No se copian módulos operacionales ni datos corporativos.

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

Carga inicial del proyecto en Git local. Sin conexión GitHub/Cloud.
Commit inicial: chore: carga inicial del proyecto ITSM

Después, implementar y probar en pasos pequeños:
1. MySQL y esquema mínimo de usuarios/roles.
2. Login API y pruebas unitarias.
3. Login web, sesión y pruebas.
4. Tickets y siguientes requisitos de EA2.

Esta base no acredita el 30–40% funcional de EA2.
Se conserva la configuración de pruebas; todavía no hay casos ni cobertura.
Validación inicial: sintaxis de la API y configuración Compose revisadas; el usuario confirmó la compilación y ejecución de la web y la respuesta de /health con Docker.