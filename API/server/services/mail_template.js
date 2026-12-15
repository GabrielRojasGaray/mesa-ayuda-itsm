'use strict';

// Definir los títulos de las notificaciones.
const eventTitles = {
    Creacion: 'Solicitud registrada',
    Asignacion: 'Nueva solicitud asignada',
    Inicio: 'Atención iniciada',
    Comentario: 'Nuevo comentario',
    Resolucion: 'Solicitud resuelta',
    Reapertura: 'Solicitud reabierta',
    Confirmacion: 'Solución confirmada',
    'Cierre automatico': 'Cierre automático de solicitud',
    'Cierre administrativo': 'Solicitud cerrada',
};

// Definir los mensajes de las notificaciones.
const eventMessages = {
    Creacion:
        'Tu solicitud fue registrada correctamente y se encuentra pendiente de atención.',

    Asignacion:
        'Se te ha asignado una nueva solicitud para su atención.',

    Inicio:
        'El equipo de TI ha iniciado la atención de tu solicitud.',

    Comentario:
        'Se ha registrado un nuevo comentario en la solicitud.',

    Resolucion:
        'El equipo de TI ha registrado una solución para tu solicitud.',

    Reapertura:
        'El solicitante ha informado que el problema persiste y requiere una nueva revisión.',

    Confirmacion:
        'El solicitante ha confirmado la solución y la solicitud ha sido cerrada.',

    'Cierre automatico':
        'La solicitud se cerró automáticamente al finalizar el plazo de confirmación.',

    'Cierre administrativo':
        'La solicitud ha sido cerrada por el administrador.',
};

// Escapar el contenido dinámico de los correos.
function escapeHtml(value) {

    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Formatear fechas según la zona horaria de Santiago.
function formatDate(value) {

    if (!value) {
        return '';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return '';
    }

    return new Intl.DateTimeFormat('es-CL', {
        timeZone: 'America/Santiago',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).format(date);
}

// Obtener el título correspondiente al evento.
function getTitle(eventType) {

    if (!Object.hasOwn(eventTitles, eventType)) {
        throw new Error('Evento de notificación desconocido.');
    }

    return eventTitles[eventType];
}

// Construir el asunto del correo.
function getSubject(eventType, ticketCode) {

    return `[${ticketCode}] ${getTitle(eventType)}`;
}

// Construir una fila de información de la solicitud.
function informationRow(label, value) {

    if (value === null || value === undefined || value === '') {
        return '';
    }

    return `
        <tr>
            <td style="padding:10px;
                       border-bottom:1px solid #e2e8f0;
                       color:#64748b;
                       width:40%;">
                ${escapeHtml(label)}
            </td>

            <td style="padding:10px;
                       border-bottom:1px solid #e2e8f0;
                       color:#263b52;
                       font-weight:bold;">
                ${escapeHtml(value)}
            </td>
        </tr>
    `;
}

// Construir el contenido de la notificación.
function buildNotification(eventType, payload) {

    const title = getTitle(eventType);
    const message = eventMessages[eventType];

    const applicationUrl = new URL(
        process.env.APP_URL || 'http://localhost:8100'
    );

    if (!['http:', 'https:'].includes(applicationUrl.protocol)) {
        throw new Error('Dirección de aplicación inválida.');
    }

    const detail = payload.solution ||
        payload.comment ||
        payload.reason ||
        payload.description ||
        '';

    const detailTitle = payload.solution
        ? 'Solución registrada'
        : payload.comment
            ? 'Comentario'
            : payload.reason
                ? 'Motivo de reapertura'
                : 'Descripción';

    const confirmationDate = eventType === 'Resolucion'
        ? formatDate(payload.confirmationDueAt)
        : '';

    const detailBlock = detail
        ? `
            <div style="margin:24px 0;
                        padding:18px;
                        background:#f4f8fc;
                        border-left:4px solid #176da1;
                        border-radius:6px;">

                <strong style="color:#176da1;">
                    ${escapeHtml(detailTitle)}
                </strong>

                <p style="margin:12px 0 0;
                          line-height:1.6;
                          overflow-wrap:anywhere;">
                    ${escapeHtml(detail).replace(/\r?\n/g, '<br>')}
                </p>

            </div>
        `
        : '';

    const confirmationBlock = confirmationDate
        ? `
            <div style="margin:24px 0;
                        padding:18px;
                        background:#fff8e8;
                        border-left:4px solid #e9a017;
                        border-radius:6px;
                        color:#805300;">

                <strong>Pendiente de tu confirmación</strong>

                <p style="margin:10px 0 0;line-height:1.6;">
                    Puedes confirmar la solución o solicitar una
                    nueva revisión antes del
                    <strong>${escapeHtml(confirmationDate)}</strong>,
                    hora de Santiago. Al vencer el plazo, la
                    solicitud se cerrará automáticamente.
                </p>

            </div>
        `
        : '';

    const html = `
        <!DOCTYPE html>
        <html lang="es">

        <head>
            <meta charset="UTF-8">
            <meta name="viewport"
                  content="width=device-width, initial-scale=1.0">
            <title>${escapeHtml(title)}</title>
        </head>

        <body style="margin:0;
                     background:#f1f5f9;
                     font-family:Arial,Helvetica,sans-serif;
                     color:#334155;">

            <table role="presentation"
                   width="100%"
                   cellpadding="0"
                   cellspacing="0">

                <tr>
                    <td align="center" style="padding:24px 12px;">

                        <table role="presentation"
                               width="100%"
                               cellpadding="0"
                               cellspacing="0"
                               style="max-width:620px;
                                      background:#ffffff;
                                      border:1px solid #dce5ef;
                                      border-radius:12px;">

                            <tr>
                                <td style="background:#176da1;
                                           padding:24px;
                                           color:#ffffff;
                                           border-radius:12px 12px 0 0;">

                                    <div style="font-size:23px;
                                                font-weight:bold;">
                                        Mesa de Ayuda TI
                                    </div>

                                    <div style="margin-top:6px;
                                                font-size:13px;">
                                        TSM · PetroAmerica
                                    </div>

                                </td>
                            </tr>

                            <tr>
                                <td style="padding:28px;">

                                    <h2 style="margin:0 0 20px;
                                               color:#176da1;">
                                        ${escapeHtml(title)}
                                    </h2>

                                    <p>
                                        Hola,
                                        <strong>
                                            ${escapeHtml(payload.recipientName)}
                                        </strong>
                                    </p>

                                    <p style="line-height:1.6;">
                                        ${escapeHtml(message)}
                                    </p>

                                    <table width="100%"
                                           cellpadding="0"
                                           cellspacing="0"
                                           style="font-size:14px;
                                                  margin-top:20px;">

                                        ${informationRow('Ticket', payload.ticketCode)}
                                        ${informationRow('Empresa', payload.company)}
                                        ${informationRow('Categoría', payload.category)}
                                        ${informationRow('Estado', payload.status)}
                                        ${informationRow('Prioridad', payload.priority)}

                                    </table>

                                    ${detailBlock}

                                    ${confirmationBlock}

                                    <div style="margin:30px 0;
                                                text-align:center;">

                                        <a href="${escapeHtml(applicationUrl.href)}"
                                           style="background:#176da1;
                                                  color:#ffffff;
                                                  text-decoration:none;
                                                  padding:14px 24px;
                                                  border-radius:7px;
                                                  font-weight:bold;
                                                  display:inline-block;">
                                            Acceder a Mesa de Ayuda
                                        </a>

                                    </div>

                                </td>
                            </tr>

                            <tr>
                                <td style="padding:20px;
                                           background:#f8fafc;
                                           text-align:center;
                                           color:#64748b;
                                           font-size:12px;
                                           line-height:1.6;">

                                    Transportes Santa María y PetroAmerica

                                    <br>

                                    Este mensaje ha sido generado
                                    automáticamente por la Mesa de Ayuda TI.

                                </td>
                            </tr>

                        </table>

                    </td>
                </tr>

            </table>

        </body>

        </html>
    `;

    const text = [
        title,
        '',
        `Hola, ${payload.recipientName}`,
        message,
        '',
        `Ticket: ${payload.ticketCode}`,
        `Empresa: ${payload.company}`,
        `Categoría: ${payload.category}`,
        `Estado: ${payload.status}`,
        detail ? `${detailTitle}: ${detail}` : '',
        confirmationDate
            ? `Plazo de confirmación: ${confirmationDate}, hora de Santiago.`
            : '',
        '',
        `Acceder a Mesa de Ayuda: ${applicationUrl.href}`,
    ].join('\n');

    return {
        title,
        html,
        text,
    };
}

module.exports = {
    getTitle,
    getSubject,
    buildNotification,
};