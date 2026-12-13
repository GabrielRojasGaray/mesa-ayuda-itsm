'use strict';

const db = require('../config/database');

/* ==========================================
   CONSULTA BASE DEL SOLICITANTE
========================================== */

const baseQuery = `
  SELECT
      t.id,

      CONCAT(
        c.code,
        '-',
        CASE
          WHEN t.id < 10000 THEN LPAD(t.id, 4, '0')
          ELSE CAST(t.id AS CHAR)
        END
      ) AS code,

      c.name AS company,
      a.name AS area,
      cat.name AS category,

      requester.name AS requesterName,
      requester.email AS requesterEmail,

      t.urgency,
      t.technical_priority AS technicalPriority,

      t.assigned_to AS assignedTo,
      responsible.name AS assignedName,

      t.status,
      t.created_at AS createdAt,

      t.sla_target_minutes AS slaTargetMinutes,

      DATE_FORMAT(
        t.sla_started_at,
        '%Y-%m-%dT%H:%i:%s.%fZ'
      ) AS slaStartedAt,

      DATE_FORMAT(
        t.sla_due_at,
        '%Y-%m-%dT%H:%i:%s.%fZ'
      ) AS slaDueAt,

      CASE
        WHEN t.sla_due_at IS NULL
          THEN 'Sin SLA'

        WHEN t.status IN ('Resuelto', 'Cerrado')
          THEN 'Finalizado'

        WHEN t.sla_due_at < UTC_TIMESTAMP(3)
          THEN 'Vencido'

        ELSE 'En plazo'
      END AS slaState,

      CASE
        WHEN t.sla_due_at IS NULL
          THEN 'Sin SLA'

        WHEN t.resolved_at IS NULL
          THEN 'Pendiente'

        WHEN t.resolved_at <= t.sla_due_at
          THEN 'Cumplido'

        ELSE 'Incumplido'
      END AS slaResult

  FROM tickets AS t

  INNER JOIN companies AS c
      ON c.id = t.company_id

  INNER JOIN areas AS a
      ON a.id = t.area_id

  INNER JOIN categories AS cat
      ON cat.id = t.category_id

  INNER JOIN users AS requester
      ON requester.id = t.requester_id

  LEFT JOIN users AS responsible
      ON responsible.id = t.assigned_to
`;

/* ==========================================
   LISTAR MIS SOLICITUDES
========================================== */

async function findAllByRequester({
    requesterId,
    status,
}) {

    const parameters = [requesterId];

    let query = `
    ${baseQuery}

    WHERE t.requester_id = ?
  `;

    if (status) {
        query += ' AND t.status = ?';
        parameters.push(status);
    }

    query += `
    ORDER BY
      t.created_at DESC,
      t.id DESC
  `;

    const [rows] = await db.execute(
        query,
        parameters
    );

    return rows;
}

/* ==========================================
   DETALLE DE SOLICITUD PROPIA
========================================== */

async function findByRequesterAndId({
    requesterId,
    ticketId,
}) {

    const connection = await db.getConnection();

    try {

        await connection.query(
            'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'
        );

        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT
          requestData.*,

          ticket.description,
          ticket.solution,

          DATE_FORMAT(
            ticket.resolved_at,
            '%Y-%m-%dT%H:%i:%s.%fZ'
          ) AS resolvedAt,

          DATE_FORMAT(
                ticket.confirmation_due_at,
                '%Y-%m-%dT%H:%i:%s.%fZ'
            ) AS confirmationDueAt,

          DATE_FORMAT(
            ticket.closed_at,
            '%Y-%m-%dT%H:%i:%s.%fZ'
          ) AS closedAt

       FROM (
          ${baseQuery}

          WHERE t.id = ?
            AND t.requester_id = ?
       ) AS requestData

       INNER JOIN tickets AS ticket
          ON ticket.id = requestData.id`,

            [
                ticketId,
                requesterId,
            ]
        );

        if (rows.length === 0) {
            await connection.commit();
            return null;
        }

        const ticket = rows[0];

        ticket.history = await getPublicHistory(
            connection,
            ticketId,
            requesterId
        );

        await connection.commit();

        return ticket;

    } catch (error) {

        await connection.rollback();
        throw error;

    } finally {

        connection.release();

    }
}

/* ==========================================
   HISTORIAL VISIBLE PARA EL SOLICITANTE
========================================== */

async function getPublicHistory(
    connection,
    ticketId,
    requesterId
) {

    const [rows] = await connection.execute(
        `SELECT
        ch.id AS eventId,
        'status' AS eventType,

        CASE
            WHEN ch.event_type = 'Cierre automatico'
                THEN 'Sistema'
            WHEN ch.changed_by = t.requester_id
                THEN 'Solicitante'
            ELSE 'Equipo TI'
        END AS changedBy,

        ch.previous_status AS previousStatus,
        ch.new_status AS newStatus,

        CASE
            WHEN ch.event_type IN (
                'Resolucion',
                'Confirmacion',
                'Reapertura',
                'Cierre automatico'
            )
                THEN ch.observation
            ELSE NULL
        END AS observation,

        DATE_FORMAT(
          ch.created_at,
          '%Y-%m-%dT%H:%i:%s.%fZ'
        ) AS createdAt

     FROM ticket_status_changes AS ch

     INNER JOIN tickets AS t
        ON t.id = ch.ticket_id

     WHERE ch.ticket_id = ?
       AND t.requester_id = ?

     ORDER BY
        ch.created_at DESC,
        ch.id DESC`,

        [
            ticketId,
            requesterId,
        ]
    );

    return rows;
}

module.exports = {
    findAllByRequester,
    findByRequesterAndId,
};