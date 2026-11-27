'use strict';

const db = require('../config/database');

async function findAll({ filter, userId }) {
  let condition;
  const parameters = [];

  switch (filter) {
    case 'unassigned':
      condition = "t.assigned_to IS NULL AND t.status = 'Abierto'";
      break;

    case 'mine':
      condition = 't.assigned_to = ?';
      parameters.push(userId);
      break;

    case 'all':
      condition = '1 = 1';
      break;

    default:
      throw new Error('Filtro de tickets no válido.');
  }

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
     LEFT JOIN users AS responsible ON responsible.id = t.assigned_to
     WHERE ${condition}
     ORDER BY
       CASE t.urgency
         WHEN 'Alta' THEN 1
         WHEN 'Media' THEN 2
         WHEN 'Baja' THEN 3
       END,
       t.created_at ASC,
       t.id ASC`,
    parameters
  );

  return rows;
}

module.exports = {
  findAll,
};