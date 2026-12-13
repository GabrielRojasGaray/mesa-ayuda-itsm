'use strict';

const db = require('../config/database');

/* ==========================================
   OBTENER DETALLE DEL TICKET
========================================== */

async function findById(ticketId) {

  const connection = await db.getConnection();
  try {
    await connection.query(
      'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'
    );
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT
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

          t.description,
          t.urgency,

          t.technical_priority AS technicalPriority,

          t.assigned_to AS assignedTo,
          responsible.name AS assignedName,

          t.status,
          t.created_at AS createdAt,

          t.solution,

          DATE_FORMAT(
            t.resolved_at,
            '%Y-%m-%dT%H:%i:%s.%fZ'
          ) AS resolvedAt,

          DATE_FORMAT(
              t.confirmation_due_at,
              '%Y-%m-%dT%H:%i:%s.%fZ'
          ) AS confirmationDueAt,

          DATE_FORMAT(
            t.closed_at,
            '%Y-%m-%dT%H:%i:%s.%fZ'
          ) AS closedAt,

          t.sla_policy_id AS slaPolicyId,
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

       WHERE t.id = ?`,

      [ticketId]
    );
    if (rows.length === 0) {
      await connection.commit();
      return null;
    }
    const ticket = rows[0];
    ticket.history = await getHistory(
      connection,
      ticketId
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

async function getHistory(connection, ticketId) {
  const [rows] = await connection.execute(
    `SELECT
        events.eventType,
        events.eventId,
        events.changedBy,
        events.previousStatus,
        events.newStatus,
        events.previousAssignedName,
        events.newAssignedName,
        events.previousPriority,
        events.newPriority,
        events.observation,

        DATE_FORMAT(
          events.eventDate,
          '%Y-%m-%dT%H:%i:%s.%fZ'
        ) AS createdAt

     FROM (

        /* Creación del ticket */

        SELECT
            'creation' AS eventType,
            t.id AS eventId,
            u.name AS changedBy,

            NULL AS previousStatus,
            'Abierto' AS newStatus,

            NULL AS previousAssignedName,
            NULL AS newAssignedName,

            NULL AS previousPriority,
            NULL AS newPriority,

            NULL AS observation,

            TIMESTAMPADD(
              SECOND,
              UNIX_TIMESTAMP(t.created_at),
              CAST('1970-01-01 00:00:00' AS DATETIME)
            ) AS eventDate,

            1 AS eventOrder

        FROM tickets AS t

        INNER JOIN users AS u
            ON u.id = t.requester_id

        WHERE t.id = ?

        UNION ALL

        /* Cambios de responsable y prioridad */

        SELECT
            'assignment' AS eventType,
            ch.id AS eventId,
            actor.name AS changedBy,

            NULL AS previousStatus,
            NULL AS newStatus,

            previousUser.name AS previousAssignedName,
            newUser.name AS newAssignedName,

            NULLIF(
              JSON_UNQUOTE(
                JSON_EXTRACT(
                  ch.previous_values,
                  '$.technicalPriority'
                )
              ),
              'null'
            ) AS previousPriority,

            NULLIF(
              JSON_UNQUOTE(
                JSON_EXTRACT(
                  ch.new_values,
                  '$.technicalPriority'
                )
              ),
              'null'
            ) AS newPriority,

            NULL AS observation,

            TIMESTAMPADD(
              SECOND,
              UNIX_TIMESTAMP(ch.created_at),
              CAST('1970-01-01 00:00:00' AS DATETIME)
            ) AS eventDate,

            2 AS eventOrder

        FROM ticket_assignment_changes AS ch

        INNER JOIN users AS actor
            ON actor.id = ch.changed_by

        LEFT JOIN users AS previousUser
            ON previousUser.id = CAST(
              NULLIF(
                JSON_UNQUOTE(
                  JSON_EXTRACT(
                    ch.previous_values,
                    '$.assignedTo'
                  )
                ),
                'null'
              ) AS UNSIGNED
            )

        LEFT JOIN users AS newUser
            ON newUser.id = CAST(
              NULLIF(
                JSON_UNQUOTE(
                  JSON_EXTRACT(
                    ch.new_values,
                    '$.assignedTo'
                  )
                ),
                'null'
              ) AS UNSIGNED
            )

        WHERE ch.ticket_id = ?

        UNION ALL

        /* Cambios de estado */

        SELECT
            'status' AS eventType,
            ch.id AS eventId,
            COALESCE(actor.name, 'Sistema') AS changedBy,

            ch.previous_status AS previousStatus,
            ch.new_status AS newStatus,

            NULL AS previousAssignedName,
            NULL AS newAssignedName,

            NULL AS previousPriority,
            NULL AS newPriority,

            ch.observation,

            ch.created_at AS eventDate,

            3 AS eventOrder

        FROM ticket_status_changes AS ch

        LEFT JOIN users AS actor
            ON actor.id = ch.changed_by

        WHERE ch.ticket_id = ?

     ) AS events

     ORDER BY
        events.eventDate DESC,
        events.eventOrder DESC,
        events.eventId DESC`,
    [
      ticketId,
      ticketId,
      ticketId,
    ]
  );

  return rows;
}

module.exports = {
  findById,
};