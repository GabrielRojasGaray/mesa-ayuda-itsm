# Mesa de Ayuda TI

La Mesa de Ayuda TI centraliza las solicitudes de soporte de Transportes Santa María y PetroAmerica. Cada ticket reúne la descripción del problema, las evidencias, la conversación con el solicitante y el historial de atención.

## Instalación

La [guía de despliegue](DESPLIEGUE.md) explica cómo instalar la aplicación en Windows o Linux y crear las primeras cuentas.

| Entorno | Uso | Acceso local |
|---|---|---|
| [Instalación independiente](DESPLIEGUE.md#instalación-independiente) | Ejecutar la aplicación compilada con Nginx | [localhost:8180](http://localhost:8180/login) |
| [Desarrollo](DESPLIEGUE.md#desarrollo-con-docker-watch) | Modificar el código con Docker Watch y revisar los correos en Mailpit | [localhost:8100](http://localhost:8100/login) |

Cada entorno tiene su propia base de datos y su propio volumen de adjuntos. Si utilizas ambos, crea las cuentas en cada uno.

## Atención de solicitudes

El solicitante registra el problema, indica su urgencia y puede adjuntar imágenes o documentos PDF. Cuando un administrador asigna el ticket a un analista, el estado permanece **Abierto** hasta que comienza la atención. Si el analista toma un ticket disponible, pasa directamente a **En Proceso**.

Durante la atención, el solicitante y el equipo TI se comunican mediante comentarios públicos. Las notas internas y sus adjuntos solo están disponibles para el personal de TI autorizado.

Al registrar la solución, el analista deja el ticket **Resuelto**. El solicitante puede confirmar la solución o pedir una nueva revisión. Si vence el plazo de confirmación, el sistema cierra la solicitud automáticamente. El administrador también puede cerrar el caso.

## Seguimiento y niveles de servicio

La prioridad técnica y el calendario laboral determinan el plazo de resolución. El historial permite consultar quién cambió el estado, el responsable o la prioridad y cuándo lo hizo.

El panel muestra los indicadores disponibles para cada perfil. El administrador puede consultar el volumen de tickets por empresa, el cumplimiento de los acuerdos de nivel de servicio (SLA) y el tiempo medio de resolución (MTTR).

## Estructura del repositorio

- [APPWEB/](APPWEB/) contiene la interfaz desarrollada con Ionic y Angular.
- [API/server/](API/server/) contiene las rutas de Express, los controladores, los modelos de datos y los servicios de negocio.
- [database/](database/) contiene las migraciones SQL de MySQL. El servicio `migrate` las aplica antes de iniciar la API.
- [scripts/deploy.sh](scripts/deploy.sh) prepara la instalación independiente con Docker Compose.
- [API/test/](API/test/) contiene las pruebas automatizadas del backend.

## Pruebas del backend

Con el entorno de desarrollo en ejecución, abre otra terminal en la raíz del repositorio.

### Suite completa

```shell
docker compose -p mesa-ayuda-itsm --env-file .env -f compose.yaml -f compose.dev.yaml exec -T api node --test
```

### Cobertura de líneas

El informe considera los módulos de `API/server/` cargados durante las pruebas.

```shell
docker compose -p mesa-ayuda-itsm --env-file .env -f compose.yaml -f compose.dev.yaml exec -T api node --experimental-test-coverage --test --test-reporter=./scripts/server-coverage-reporter.js
```
