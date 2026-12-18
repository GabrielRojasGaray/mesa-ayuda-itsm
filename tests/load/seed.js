'use strict';
const db = require('./server/config/database');
const { hashPassword } = require('./server/services/password');

async function seed() {
  const [[{ users }]] = await db.query('SELECT COUNT(*) AS users FROM users');
  if (process.env.DB_HOST !== 'db' || process.env.DB_USER !== 'fixture' || users !== 0) {
    throw new Error('Se requiere una base de prueba sin usuarios.');
  }
  const hash = await hashPassword('fixture-only.example.test');
  const rows = Array.from({ length: 50 }, (_, i) => [
    'Solicitante ' + (i + 1), 'load' + (i + 1) + '@example.test', hash,
  ]);
  for (const row of rows) {
    await db.execute(
      "INSERT INTO users(role_id, company_id, name, email, password_hash) SELECT id, 1, ?, ?, ? FROM roles WHERE name='usuario'",
      row
    );
  }
}
seed().catch(error => { console.error(error.message); process.exitCode = 1; })
  .finally(() => db.end());
