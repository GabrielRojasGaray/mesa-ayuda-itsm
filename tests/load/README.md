# Prueba de carga de tickets

Desde la raíz del repositorio, con Docker Compose v2 o posterior, Bash, Git
y OpenSSL, ejecuta una de las siguientes opciones.

Linux

```bash
bash tests/load/run.sh
```

PowerShell con Git para Windows y Docker Desktop en modo Linux

```powershell
& "C:\Program Files\Git\bin\bash.exe" ./tests/load/run.sh
$LASTEXITCODE
```

El script crea un proyecto Docker independiente con un nombre aleatorio,
una red interna y MySQL 8.4. Aplica las migraciones y crea 50 solicitantes
ficticios. El contenedor de k6 usa el servicio api de esa red. No se publican
puertos. El script elimina los contenedores, la red y los volúmenes de ese
proyecto al terminar. El informe se guarda en el directorio personal como
itsm-load-<identificador>.log. Usa un equipo de pruebas y evita otras cargas.

Cada usuario inicia sesión durante la preparación. Los 50 usuarios virtuales
ejecutan en paralelo 20 ciclos de creación, consulta del detalle del ticket
creado y listado de sus solicitudes. Cada usuario espera un segundo entre
ciclos. El número de peticiones simultáneas varía durante la ejecución.

Para aprobar, el máximo de cada serie crear, detalle y listar debe ser
inferior a 500 ms. Cada serie incluye 1000 observaciones. El tiempo HTTP
incluye envío, espera y recepción. Excluye el establecimiento de la conexión.
La serie global también incluye los 50 inicios de sesión. Las tres series
individuales excluyen la autenticación. El script comprueba además las
respuestas, las iteraciones, el número de peticiones y los registros en MySQL.

Un código de salida distinto de cero requiere revisar el informe. Si falta
una serie o falla la preparación, la ejecución no permite acreditar el
rendimiento. Registra las versiones, los recursos del equipo y el resultado
de cada ejecución. Esta prueba mide la API en una red Docker interna y no
incluye el navegador, Nginx ni la latencia desde las sucursales.
