'use strict';

const db = require('../config/database');

async function create({
    requesterId,
    areaId,
    categoryId,
    urgency,
    description,
}) {
    const [result] = await db.execute(
        `INSERT INTO tickets (
       company_id,
       area_id,
       requester_id,
       category_id,
       urgency,
       description
     )
     SELECT
       u.company_id,
       ca.area_id,
       u.id,
       c.id,
       ?,
       ?
     FROM users AS u
     INNER JOIN company_areas AS ca
       ON ca.company_id = u.company_id
       AND ca.area_id = ?
     INNER JOIN categories AS c
       ON c.id = ?
     WHERE u.id = ?
       AND u.is_active = TRUE`,
        [
            urgency,
            description,
            areaId,
            categoryId,
            requesterId,
        ]
    );
    if (result.affectedRows === 0) {
        return null;
    }
    return {
        id: result.insertId,
    };
}

async function claim({
  ticketId,
  userId,
  technicalPriority,
}) {
  const [result] = await db.execute(
    `UPDATE tickets AS t
     INNER JOIN users AS u
       ON u.id = ?
       AND u.is_active = TRUE
     INNER JOIN roles AS r
       ON r.id = u.role_id
       AND r.name IN ('analista', 'administrador')
     SET
       t.assigned_to = u.id,
       t.technical_priority = ?
     WHERE t.id = ?
       AND t.assigned_to IS NULL
       AND t.status = 'Abierto'`,
    [
      userId,
      technicalPriority,
      ticketId,
    ]
  );

  return result.affectedRows === 1;
}

async function assign({
  ticketId,
  assignedTo,
  technicalPriority,
}) {
  const [result] = await db.execute(
    `UPDATE tickets AS t
     INNER JOIN users AS u
       ON u.id = ?
       AND u.is_active = TRUE
     INNER JOIN roles AS r
       ON r.id = u.role_id
       AND r.name IN ('analista', 'administrador')
     SET
       t.assigned_to = u.id,
       t.technical_priority = ?
     WHERE t.id = ?
       AND t.status IN ('Abierto', 'En Proceso')`,
    [
      assignedTo,
      technicalPriority,
      ticketId,
    ]
  );

  return result.affectedRows === 1;
}

module.exports = {
    create,
    claim,
    assign,
};