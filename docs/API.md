# API REST de la Mesa de Ayuda TI

## Acceso

En la instalación independiente, la dirección base es `http://127.0.0.1:8180`. Para acceder mediante un túnel SSH que utilice el puerto local 8181, sustituya 8180 por 8181. Las rutas de las tablas incluyen el prefijo completo.

1. Compruebe el servicio con `GET /health`. La respuesta esperada es `200 OK` con `{"status":"ok"}`. Esta consulta comprueba que la API responde.
2. Envíe `POST /api/user/signin/` con `Content-Type: application/json` y el cuerpo `{"email":"usuario@example.test","password":"CLAVE_DE_PRUEBA"}`. Sustituya los valores de ejemplo por los de una cuenta habilitada.
3. Utilice el campo `token` de la respuesta HTTP 200 en la cabecera `Authorization: Bearer <token>` de las operaciones protegidas. Compruebe la sesión con `GET /api/user/signin/session/`. Evite guardar credenciales o tokens en el repositorio.

En las tablas, **Todos** comprende al solicitante, al analista y al administrador autenticados. El acceso a cada ticket depende también de los permisos sobre la solicitud. Sustituya `:id` por el identificador numérico del ticket o de la política, `:attachmentId` por el del archivo y `:date` por la fecha en formato `AAAA-MM-DD`.

## Sesión

Método | Ruta | Acceso | Operación
---|---|---|---
POST | `/api/user/signin/` | Público | Inicia sesión con `email` y `password`.
GET | `/api/user/signin/session/` | Todos | Consulta la identidad autenticada.

## Gestión de tickets

Método | Ruta | Acceso | Operación
---|---|---|---
GET | `/api/ticket/options/` | Solicitante | Consulta las áreas y categorías disponibles.
POST | `/api/ticket/` | Solicitante | Registra una solicitud con `areaId`, `categoryId`, `urgency` y `description`.
GET | `/api/ticket/requests/` | Solicitante | Lista las solicitudes propias. Admite el filtro `status`.
GET | `/api/ticket/requests/:id/` | Solicitante | Consulta el detalle de una solicitud propia.
GET | `/api/ticket/` | Analista y administrador | Consulta la bandeja según `filter`. El valor predeterminado es `unassigned`.
GET | `/api/ticket/assignees/` | Administrador | Lista los responsables disponibles.
PATCH | `/api/ticket/:id/claim/` | Analista y administrador | Toma el ticket e indica `technicalPriority`.
PATCH | `/api/ticket/:id/assignment/` | Administrador | Asigna o reasigna con `assignedTo` y `technicalPriority`.
PATCH | `/api/ticket/:id/status/` | Analista y administrador | Cambia el `status` y registra `solution` al resolver.
GET | `/api/ticket/:id/` | Analista y administrador | Consulta el detalle desde el equipo de TI.
PATCH | `/api/ticket/requests/:id/confirm/` | Solicitante | Confirma la solución con `resolvedAt`.
PATCH | `/api/ticket/requests/:id/reopen/` | Solicitante | Solicita otra revisión con `resolvedAt` y `reason`.
GET | `/api/ticket/:id/comments/` | Todos | Consulta la conversación visible para el perfil.
POST | `/api/ticket/:id/comments/` | Todos | Registra `message` y, opcionalmente, `visibility`. El valor predeterminado es `Publico`. Las notas de tipo `Interno` requieren autorización.
GET | `/api/ticket/:id/attachments/` | Todos | Lista los adjuntos accesibles.
GET | `/api/ticket/:id/attachments/:attachmentId/` | Todos | Recupera el contenido del archivo solicitado.

## Acuerdos de nivel de servicio

Método | Ruta | Acceso | Operación
---|---|---|---
GET | `/api/sla/policies/` | Administrador | Lista las versiones de la política.
POST | `/api/sla/policies/` | Administrador | Crea un borrador a partir de `sourceId` y `name`.
GET | `/api/sla/policies/:id/` | Administrador | Consulta una versión.
PUT | `/api/sla/policies/:id/targets/` | Administrador | Actualiza los plazos por prioridad en `targets`.
PUT | `/api/sla/policies/:id/schedule/` | Administrador | Actualiza la jornada semanal en `schedule`.
PUT | `/api/sla/policies/:id/exceptions/:date/` | Administrador | Guarda una excepción con `description`, `isWorkingDay` y, cuando corresponde, `opensAt` y `closesAt`.
DELETE | `/api/sla/policies/:id/exceptions/:date/` | Administrador | Elimina la excepción de la fecha indicada.
POST | `/api/sla/policies/:id/activate/` | Administrador | Activa la versión una vez revisado el calendario. Utiliza `calendarReviewed`.
PUT | `/api/sla/policies/:id/confirmation/` | Administrador | Actualiza el plazo de confirmación en `confirmationDays`.

## Indicadores de gestión

Método | Ruta | Acceso | Operación
---|---|---|---
GET | `/api/dashboard/` | Todos | Consulta los indicadores según el perfil y los filtros aplicados.
GET | `/api/dashboard/options/` | Todos | Consulta las opciones de filtrado disponibles.

## Ejemplo de registro y seguimiento

Los datos son ficticios. Consulte `GET /api/ticket/options/` y reemplace los identificadores por los que correspondan a la cuenta de prueba. Envíe el siguiente cuerpo JSON mediante `POST /api/ticket/`.

```json
{
  "areaId": 2,
  "categoryId": 1,
  "urgency": "Alta",
  "description": "El ERP presenta un error al enviar la orden de compra a aprobación."
}
```

Una solicitud creada devuelve HTTP 201. El identificador 5 es ilustrativo.

```json
{"successful": true, "ticket": {"id": 5, "status": "Abierto"}}
```

Para consultar la solicitud, utilice `GET /api/ticket/requests/5/`. Para incorporar antecedentes, envíe `POST /api/ticket/5/comments/` con el campo `message`. Si incluye archivos al crear la solicitud o el comentario, utilice `multipart/form-data` y repita el campo `attachments` por archivo. Se admiten hasta cinco archivos JPG, PNG, WEBP o PDF de hasta 5 MiB cada uno.

## Ejemplo de reapertura

Una vez resuelto el ticket, consulte el detalle y copie el valor de `resolvedAt` de la resolución vigente, conservando los seis decimales y la zona UTC. Si el problema persiste, envíe `PATCH /api/ticket/requests/5/reopen/` con el motivo de la nueva revisión. Sustituya la fecha de ejemplo por la obtenida del servidor.

```json
{
  "resolvedAt": "2026-12-21T00:01:00.000000Z",
  "reason": "La orden se guarda como borrador, pero el error persiste al enviarla a aprobación."
}
```

El ticket reabierto vuelve al estado En Proceso. El motivo queda registrado en el historial. Si la solución es satisfactoria, utilice en su lugar `PATCH /api/ticket/requests/5/confirm/` con el campo `resolvedAt` de la solución que desea confirmar.

## Respuestas frecuentes

Código | Interpretación y revisión
---|---
200 | Operación correcta. Revise el contenido de la respuesta.
201 | Recurso creado. En el registro del ticket, conserve el valor de `ticket.id`.
400 | Datos inválidos. Revise los campos, identificadores y formatos solicitados.
401 | Falló la autenticación. Revise las credenciales o la vigencia del token.
403 | El perfil carece de permiso para la operación.
404 | No se encontró el recurso solicitado.
409 | La operación entra en conflicto con el estado actual. Consulte nuevamente el detalle antes de continuar.
