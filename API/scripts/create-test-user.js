'use strict';

const readline = require('node:readline/promises');
const { Writable } = require('node:stream');

const db = require('../server/config/database');
const { hashPassword } = require('../server/services/password');

const testUser = {
  name: 'Usuario de prueba',
  email: 'usuario@example.com',
  role: 'usuario',
  companyCode: 'TSM',
};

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

async function main() {
  try {
    const [existingUsers] = await db.execute(
      'SELECT id FROM users WHERE email = ?',
      [testUser.email]
    );

    if (existingUsers.length > 0) {
      console.log('El usuario de prueba ya existe. No se modificó.');
      return;
    }

    const [roles] = await db.execute(
      'SELECT id FROM roles WHERE name = ?',
      [testUser.role]
    );

    if (roles.length !== 1) {
      throw new Error('No se encontró el rol usuario.');
    }

    const [companies] = await db.execute(
      'SELECT id FROM companies WHERE code = ?',
      [testUser.companyCode]
    );

    if (companies.length !== 1) {
      throw new Error('No se encontró la empresa TSM.');
    }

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

    console.log('Usuario de prueba creado correctamente.');
    console.log(`Correo: ${testUser.email}`);
    console.log(`Rol: ${testUser.role}`);
    console.log(`Empresa: ${testUser.companyCode}`);
  } catch (error) {
    console.error(
      'No se pudo crear el usuario:',
      error.code || error.message
    );
    process.exitCode = 1;
  } finally {
    terminal.close();
    await db.end();
  }
}

main();