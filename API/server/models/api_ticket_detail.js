'use strict';

const db = require('../config/database');

async function findById(ticketId) {
  const [rows] = await db.execute(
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
       t.sla_policy_id AS slaPolicyId,
       t.sla_target_minutes AS slaTargetMinutes,
       DATE_FORMAT(
         t.sla_started_at, '%Y-%m-%dT%H:%i:%s.%fZ'
       ) AS slaStartedAt,
       DATE_FORMAT(
         t.sla_due_at, '%Y-%m-%dT%H:%i:%s.%fZ'
       ) AS slaDueAt,
       CASE
         WHEN t.sla_due_at IS NULL THEN 'Sin SLA'
         WHEN t.status IN ('Resuelto', 'Cerrado') THEN 'Finalizado'
         WHEN t.sla_due_at < UTC_TIMESTAMP(3) THEN 'Vencido'
         ELSE 'En plazo'
       END AS slaState
     FROM tickets AS t
     INNER JOIN companies AS c ON c.id = t.company_id
     INNER JOIN areas AS a ON a.id = t.area_id
     INNER JOIN categories AS cat ON cat.id = t.category_id
     INNER JOIN users AS requester ON requester.id = t.requester_id
     LEFT JOIN users AS responsible ON responsible.id = t.assigned_to
     WHERE t.id = ?`,
    [ticketId]
  );

  return rows[0] || null;
}

module.exports = {
  findById,
};