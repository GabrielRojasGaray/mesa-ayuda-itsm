'use strict';

const db = require('../config/database');

async function findActive() {
  const [rows] = await db.execute(
    `SELECT
       u.id,
       u.name,
       r.name AS role
     FROM users AS u
     INNER JOIN roles AS r ON r.id = u.role_id
     WHERE u.is_active = TRUE
       AND r.name IN ('analista', 'administrador')
     ORDER BY u.name, u.id`
  );

  return rows;
}

module.exports = {
  findActive,
};