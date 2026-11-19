'use strict';

const db = require('../config/database');

async function findByEmail(email) {
  const [rows] = await db.execute(
    `SELECT
       u.id,
       u.name,
       u.email,
       u.password_hash,
       u.is_active,
       u.company_id,
       r.name AS role
     FROM users AS u
     INNER JOIN roles AS r ON r.id = u.role_id
     WHERE u.email = ?
     LIMIT 1`,
    [email]
  );

  return rows[0] || null;
}

module.exports = {
  findByEmail,
};