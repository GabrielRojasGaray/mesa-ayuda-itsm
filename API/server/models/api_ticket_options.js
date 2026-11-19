'use strict';

const db = require('../config/database');

async function findForUser(userId) {
  const [companies] = await db.execute(
    `SELECT
       c.id,
       c.code,
       c.name
     FROM users AS u
     INNER JOIN companies AS c ON c.id = u.company_id
     WHERE u.id = ?
       AND u.is_active = TRUE`,
    [userId]
  );

  if (companies.length === 0) {
    return null;
  }

  const company = companies[0];

  const [areas] = await db.execute(
    `SELECT a.id, a.name
     FROM areas AS a
     INNER JOIN company_areas AS ca ON ca.area_id = a.id
     WHERE ca.company_id = ?
     ORDER BY a.name`,
    [company.id]
  );

  const [categories] = await db.execute(
    `SELECT id, name
     FROM categories
     ORDER BY name`
  );

  return {
    company,
    areas,
    categories,
  };
}

module.exports = {
  findForUser,
};