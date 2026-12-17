# Respaldo de la Mesa de Ayuda en EC2

Para Ubuntu 24.04, usuario ubuntu y repositorio en /home/ubuntu/mesa-ayuda-itsm.
El servicio usa el proyecto itsm-prod. El servidor conserva la zona UTC.
El temporizador usa America/Santiago. Si el equipo está apagado, systemd
recupera una ejecución al arrancar. Para cumplir todos los días a las 03:00
la instancia debe permanecer operativa.

## Infraestructura

En la región de EC2, crea la pila itsm-respaldos en CloudFormation con
s3.yaml. Revisa los permisos IAM antes de aceptar. La pila crea un bucket
privado con SSE-S3 y TLS, un rol con permiso de escritura en itsm/ y un perfil
para EC2. No modifica la instancia. Asocia InstanceProfile en EC2, Acciones,
Seguridad, Modificar rol de IAM. Si ya existe un perfil, conserva el actual
y agrega a su rol la política UploadOnly limitada al ARN del bucket generado.
Evita usar claves estáticas. Requiere IMDSv2 y limita a un salto si la
configuración de los demás servicios lo permite.

El bloqueo GOVERNANCE protege cada versión durante 30 días salvo anulación
privilegiada. S3 programa la expiración a los 31 días y la de las versiones
anteriores después de un día como no actuales. La eliminación es asíncrona.
El bucket se conserva al borrar la pila y sigue generando costos. El bloqueo
de objetos no se puede desactivar en este bucket. La política TLS de la pila
se elimina al borrar la pila. Conserva la pila durante la operación.

## Preparación en Ubuntu

Desde el repositorio, comprueba que AWS CLI v2 esté instalada. En Ubuntu
24.04 con Snap puedes instalarla con sudo snap install aws-cli --classic.
Usa los valores Bucket y Region de Salidas de CloudFormation.

```bash
cd ~/mesa-ayuda-itsm
aws --version
aws sts get-caller-identity
read -rp "Bucket: " bucket
read -rp "Region: " region
printf 'ITSM_BUCKET=%s\nAWS_REGION=%s\n' "$bucket" "$region" | sudo tee /etc/itsm-backup.conf >/dev/null
sudo install -m 644 ops/backups/itsm-backup.{service,timer} /etc/systemd/system/
sudo systemd-analyze verify itsm-backup.service itsm-backup.timer
sudo systemctl daemon-reload
sudo systemctl start itsm-backup.service
sudo journalctl -u itsm-backup.service -n 25 --no-pager
```

Confirma OK, la cantidad de adjuntos y la existencia del objeto en S3.
Guarda la clave del objeto y su SHA256 en base64 fuera del servidor.
Activa después la programación.

```bash
sudo systemctl enable --now itsm-backup.timer
systemctl list-timers itsm-backup.timer
```

Comprueba el registro tras el primer disparo. El servicio reintenta tras
cinco minutos ante errores, con límite de cuatro arranques por hora.
Revisa journalctl y la existencia de un objeto diario. No incluye alertas
externas. Para suspender el horario usa sudo systemctl disable --now itsm-backup.timer.

## Comprobación de recuperación

En un equipo de pruebas con Bash, Docker y espacio suficiente, descarga el
objeto desde la consola S3 con una identidad autorizada para lectura. Guarda
el archivo como respaldo.tar en un directorio privado fuera del repositorio.
Usa la suma de la línea OK, únicamente el valor tras SHA256(base64)=.

```bash
bash ops/backups/verify.sh ~/respaldo.tar 'REEMPLAZAR_POR_SHA256_BASE64'
```

La prueba valida el archivo, importa el SQL en un MySQL 8.4 temporal sin
red, compara el inventario y tamaños de los adjuntos con la base restaurada
y elimina ese contenedor y sus volúmenes anónimos al terminar. Compara los
conteos con el momento del respaldo. No reemplaza producción ni promueve
la copia a un entorno operativo.

## Alcance

El paquete incluye el dump de la base de la aplicación y los archivos
referenciados. No incluye secretos, cuentas del servidor MySQL ni imágenes.
Guarda .env.prod por separado en un gestor de secretos. Evita ejecutar
migraciones durante la copia. Las tablas deben usar InnoDB. Se compara el
inventario antes y después de la copia para detectar altas o bajas concurrentes.
Se presupone que los adjuntos almacenados son inmutables. No hay instantánea
atómica entre MySQL y el disco. Reserva espacio temporal para dos copias
del paquete y margen adicional. El límite por paquete es inferior a 5 GB.
