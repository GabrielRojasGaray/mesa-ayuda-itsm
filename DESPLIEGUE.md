# Instalación y operación de la Mesa de Ayuda TI

Para ejecutar la aplicación con Nginx, sigue la [instalación independiente](#instalación-independiente). Si vas a modificar el código, usa [desarrollo con Docker Watch](#desarrollo-con-docker-watch). Ambos entornos pueden funcionar al mismo tiempo.

## Requisitos

- Git y Docker con Compose 2.24.4 o posterior.
- En Windows, Docker Desktop en modo de contenedores Linux y Git para Windows con Git Bash.
- En Linux, Docker Engine, Bash y OpenSSL.
- Acceso al repositorio, a Docker Hub y al registro de npm.

Las imágenes incluyen Node.js y MySQL. Comprueba que Docker esté en ejecución y revisa la versión de Compose.

```shell
docker info --format '{{.ServerVersion}}'
docker compose version
```

Si aún no tienes una copia del proyecto, clona el repositorio.

```shell
git clone https://github.com/GabrielRojasGaray/mesa-ayuda-itsm.git
cd mesa-ayuda-itsm
```

Ejecuta los comandos desde la carpeta que contiene `compose.yaml`. En Windows puedes usar la terminal de PowerShell integrada en Visual Studio Code.

> **Si el equipo ya tiene una instalación**, comprueba los proyectos y volúmenes con `docker compose ls -a` y `docker volume ls`. Si existe un volumen de MySQL y falta el archivo de credenciales correspondiente, recupera el original antes de continuar. MySQL conserva las contraseñas con las que se inicializó el volumen.

## Instalación independiente

El proyecto Docker se llama `itsm-prod`. El primer arranque genera `.env.prod` con las credenciales de MySQL y la clave de firma de las sesiones. Guarda una copia cifrada fuera del repositorio. Las cuentas de acceso a la aplicación se crean después.

### Arranque en Windows

Desde PowerShell, comprueba que ambas rutas devuelvan `True`.

```powershell
Test-Path .\compose.prod.yaml
Test-Path .\scripts\deploy.sh
```

Este comando utiliza la ruta predeterminada de Git para Windows.

```powershell
& "C:\Program Files\Git\bin\bash.exe" ./scripts/deploy.sh
```

Si Git está instalado en otra carpeta, abre Git Bash en la raíz del proyecto y usa el comando de Linux.

### Arranque en Linux

```bash
bash scripts/deploy.sh
```

### Comprobar el arranque

El instalador muestra el estado de los contenedores al terminar. Puedes consultarlo de nuevo en cualquier momento.

```shell
docker compose -p itsm-prod --env-file .env.prod -f compose.yaml -f compose.prod.yaml ps -a
```

| Servicio | Estado esperado | Significado |
|---|---|---|
| `mysql` | `healthy` | MySQL acepta consultas. |
| `migrate` | `Exited (0)` | La revisión de las migraciones terminó correctamente. |
| `api` | `healthy` | Express responde a la comprobación de salud. |
| `appweb` | `healthy` | Nginx sirve la interfaz y se comunica con la API. |

En el equipo donde se ejecuta Docker, abre [la comprobación de salud](http://localhost:8180/health). Debe responder `{"status":"ok"}`. La [pantalla de acceso](http://localhost:8180/login) está en el mismo puerto.

Una base nueva ya contiene los catálogos y la política inicial de SLA. Para probar el sistema, continúa con [Cuentas de demostración](#cuentas-de-demostración).

### Acceso a un servidor remoto

La web escucha en `127.0.0.1:8180` del servidor. Para acceder desde otro equipo, abre un túnel SSH desde tu PC. Sustituye la ruta de la clave, el usuario y el servidor por los de tu instalación.

```shell
ssh -i "ruta-a-la-clave.pem" -N -L 8180:127.0.0.1:8180 usuario@servidor
```

Mantén la terminal abierta y entra en [localhost:8180/login](http://localhost:8180/login). Si el puerto 8180 ya está ocupado en tu PC, usa `-L 8181:127.0.0.1:8180` y abre [localhost:8181/login](http://localhost:8181/login).

En AWS EC2, limita el acceso SSH a las direcciones autorizadas. El túnel permite mantener cerrados al público los puertos de la web, la API y MySQL. Esta configuración no publica un sitio HTTPS.

## Desarrollo con Docker Watch

El proyecto Docker se llama `mesa-ayuda-itsm`. Usa el archivo `.env` de la raíz y almacena sus datos por separado de `itsm-prod`.

### Crear la configuración local

Si ya tienes un `.env` funcional, pasa a [Iniciar Watch](#iniciar-watch).

El archivo [`.env.example`](.env.example) incluye las opciones de correo y la dirección de la aplicación. Para el desarrollo, Compose configura Mailpit automáticamente. La base de datos y la API requieren además las cinco variables que genera el siguiente bloque.

Ejecuta el bloque completo en **Git Bash o Bash** para una instalación nueva. Se interrumpe si falta acceso a Docker o si detecta un volumen de desarrollo existente sin su archivo de credenciales.

```bash
(
    set -eu
    set -C
    umask 077
    if [ -e .env ]; then
        echo "Se conserva el archivo .env existente."
        exit 0
    fi
    volumes=$(docker volume ls --format '{{.Name}}')
    if printf '%s\n' "$volumes" | grep -Fxq mesa-ayuda-itsm_mysql_data; then
        echo "Recupera el archivo .env original de esta instalación."
        exit 1
    fi
    db_password=$(openssl rand -hex 32)
    root_password=$(openssl rand -hex 32)
    jwt_secret=$(openssl rand -hex 48)
    cat > .env <<ENV
MYSQL_DATABASE=mesa_ayuda
MYSQL_USER=itsm
MYSQL_PASSWORD=$db_password
MYSQL_ROOT_PASSWORD=$root_password
JWT_SECRET=$jwt_secret
ENV
)
```

### Iniciar Watch

Ejecuta el comando en PowerShell o Bash y deja la terminal abierta.

```shell
docker compose -p mesa-ayuda-itsm --env-file .env -f compose.yaml -f compose.dev.yaml up --build --watch
```

Cuando la [API de desarrollo](http://localhost:8010/health) responda, abre [localhost:8100/login](http://localhost:8100/login). Para crear cuentas o ejecutar pruebas, usa otra terminal en la raíz del proyecto.

## Cuentas de demostración

Utiliza el asistente solo con datos de prueba. Ejecuta **uno de los dos comandos** según el puerto en el que abriste la aplicación. Si accedes por un túnel SSH, ejecuta el comando de la instalación independiente en el servidor.

**Instalación independiente · puerto 8180**

```shell
docker compose -p itsm-prod --env-file .env.prod -f compose.yaml -f compose.prod.yaml exec api node scripts/create-test-user.js
```

**Desarrollo · puerto 8100**

```shell
docker compose -p mesa-ayuda-itsm --env-file .env -f compose.yaml -f compose.dev.yaml exec api node scripts/create-test-user.js
```

El asistente solicita una contraseña y su confirmación para cada cuenta nueva. La terminal oculta los caracteres. Usa contraseñas distintas de al menos 12 caracteres y hasta 72 bytes. Las cuentas existentes conservan su contraseña.

| Perfil | Correo |
|---|---|
| Solicitante de Transportes Santa María | `usuario.prueba@tsm.cl` |
| Solicitante de PetroAmerica | `usuario.prueba@petroamerica.cl` |
| Analista 1 | `analista1.prueba@tsm.cl` |
| Analista 2 | `analista2.prueba@tsm.cl` |
| Administrador | `administrador.prueba@tsm.cl` |

### Comprobar el primer ticket

1. Entra como solicitante de Transportes Santa María. Selecciona **Nueva solicitud**, completa los campos obligatorios y adjunta una imagen. Anota el código del ticket.
2. Cierra sesión y entra como analista. Busca el ticket entre los disponibles, selecciona la prioridad y tómalo. El estado debe cambiar a **En Proceso**.
3. Registra la solución. Vuelve a ingresar como solicitante, descarga el adjunto y confirma la solución. El ticket debe quedar **Cerrado**.

En desarrollo, busca el código del ticket en [Mailpit](http://localhost:8025). Los mensajes se capturan localmente y no llegan al buzón corporativo.

En la instalación independiente el envío está desactivado por defecto. Antes de habilitar SMTP revisa las notificaciones pendientes y configura `APP_URL` con la dirección que utilizarán los destinatarios.

## Operación y mantenimiento

### Detener y volver a iniciar

**Detener la instalación independiente**

```shell
docker compose -p itsm-prod --env-file .env.prod -f compose.yaml -f compose.prod.yaml stop
```

**Iniciar con las imágenes existentes**

```shell
docker compose -p itsm-prod --env-file .env.prod -f compose.yaml -f compose.prod.yaml up -d --no-build --wait --wait-timeout 300
```

**Detener el entorno de desarrollo**

Interrumpe Watch con Ctrl+C y ejecuta el siguiente comando.

```shell
docker compose -p mesa-ayuda-itsm --env-file .env -f compose.yaml -f compose.dev.yaml stop
```

### Actualizar la instalación independiente

1. Respalda la base de datos, los adjuntos y `.env.prod`. Conserva las credenciales fuera de Git.
2. Revisa `git status --short`. Si la copia de despliegue está limpia y sigue la rama `main`, actualízala con `git pull --ff-only origin main`.
3. Repite el arranque de [Windows](#arranque-en-windows) o [Linux](#arranque-en-linux). El instalador construye las imágenes con el código local y aplica las migraciones pendientes.
4. Comprueba el acceso con una cuenta existente y descarga un adjunto registrado antes de la actualización.

> **Protección de datos.** La base de datos y los archivos se almacenan en los volúmenes `itsm-prod_mysql_data` e `itsm-prod_ticket_attachments`. La opción `down -v` elimina los volúmenes del proyecto. Para trasladar una instalación a otro equipo necesitas respaldar ambos conjuntos de datos además de las credenciales.

## Solución de problemas

| Síntoma | Qué revisar |
|---|---|
| Bash indica `deploy.sh: No such file or directory` | En PowerShell ejecuta `Get-ChildItem -Path . -Filter deploy.sh -Recurse`. El instalador está en `scripts/deploy.sh` en la raíz. La carpeta `API/scripts/` contiene el asistente de usuarios y las migraciones. |
| Compose rechaza `!override` | Comprueba que Docker Compose sea 2.24.4 o posterior. |
| El asistente encuentra usuarios que no esperabas o faltan tickets | Revisa `docker compose ls -a`. El nombre tras `-p` y el puerto del navegador deben corresponder al mismo entorno. |
| Aparece `EAI_AGAIN` al compilar | Comprueba que Docker pueda resolver el nombre del registro de npm desde la red utilizada. |
| `migrate` termina con un código distinto de cero | Consulta los registros del entorno afectado antes de reintentar. Conserva los volúmenes y el archivo de credenciales. |

**Registros de la instalación independiente**

```shell
docker compose -p itsm-prod --env-file .env.prod -f compose.yaml -f compose.prod.yaml logs --tail 50 mysql migrate api appweb
```

**Registros de desarrollo**

```shell
docker compose -p mesa-ayuda-itsm --env-file .env -f compose.yaml -f compose.dev.yaml logs --tail 50 mysql migrate api appweb mailpit
```
