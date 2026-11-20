'use strict';

const readline = require('node:readline/promises');
const { Writable } = require('node:stream');

const db = require('../server/config/database');
const { hashPassword } = require('../server/services/password');

const testUsers = [
  {
    name: 'Usuario de prueba TSM',
    email: 'usuario.prueba@tsm.cl',
    role: 'usuario',
  },
  {
    name: 'Usuario de prueba PetroAmerica',
    email: 'usuario.prueba@petroamerica.cl',
    role: 'usuario',
  },
  {
    name: 'Analista de prueba 1',
    email: 'analista1.prueba@tsm.cl',
    role: 'analista',
  },
  {
    name: 'Analista de prueba 2',
    email: 'analista2.prueba@tsm.cl',
    role: 'analista',
  },
  {
    name: 'Administrador de prueba',
    email: 'administrador.prueba@tsm.cl',
    role: 'administrador',
  },
];

let hidden = false;

const output = new Writable({
  write(chunk, encoding, callback) {
    if (!hidden) {
      process.stdout.write(chunk, encoding);
    }

    callback();
  },
});

const terminal = readline.createInterface({
  input: process.stdin,
  output,
  terminal: true,
});

async function askPassword(message) {
  process.stdout.write(message);
  hidden = true;

  try {
    return await terminal.question('');
  } finally {
    hidden = false;
    process.stdout.write('\n');
  }
}

async function createTestUser(testUser) {
  const [existingUsers] = await db.execute(
    'SELECT id FROM users WHERE email = ?',
    [testUser.email]
  );

  if (existingUsers.length > 0) {
    console.log(`${testUser.email}: ya existe. No se modificó.`);
    return;
  }

  const [roles] = await db.execute(
    'SELECT id FROM roles WHERE name = ?',
    [testUser.role]
  );

  if (roles.length !== 1) {
    throw new Error(`No se encontró el rol ${testUser.role}.`);
  }

  const domain = testUser.email.split('@')[1];

  const [companies] = await db.execute(
    'SELECT id, code FROM companies WHERE email_domain = ?',
    [domain]
  );

  if (companies.length !== 1) {
    throw new Error(`No se encontró empresa para el dominio ${domain}.`);
  }

  console.log(`\nCreando: ${testUser.email}`);
  console.log(`Empresa: ${companies[0].code}`);

  const password = await askPassword('Contraseña de prueba: ');

  if (
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error(
      'Usa al menos 12 caracteres y un máximo de 72 bytes.'
    );
  }

  const confirmation = await askPassword('Repite la contraseña: ');

  if (password !== confirmation) {
    throw new Error('Las contraseñas no coinciden.');
  }

  const passwordHash = await hashPassword(password);

  await db.execute(
    `INSERT INTO users
       (role_id, company_id, name, email, password_hash)
     VALUES (?, ?, ?, ?, ?)`,
    [
      roles[0].id,
      companies[0].id,
      testUser.name,
      testUser.email,
      passwordHash,
    ]
  );

  console.log('Usuario creado correctamente.');
}

async function main() {
  try {
    for (const testUser of testUsers) {
      await createTestUser(testUser);
    }

    console.log('\nProceso finalizado.');
  } catch (error) {
    console.error(
      'No se pudo completar la creación:',
      error.code || error.message
    );
    process.exitCode = 1;
  } finally {
    terminal.close();
    await db.end();
  }
}

main();