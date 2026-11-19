'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');

// Solo se usa si el proceso de pruebas no tiene una clave configurada.
process.env.JWT_SECRET ||= 'clave-exclusiva-para-pruebas-unitarias-2026';

const userModel = require('../server/models/api_user');
const passwordService = require('../server/services/password');
const jwtService = require('../server/services/jwt');
const { signin } = require('../server/controllers/user_controller');

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: undefined,

    status(code) {
      this.statusCode = code;
      return this;
    },

    set(name, value) {
      this.headers[name] = value;
      return this;
    },

    json(body) {
      this.body = body;
      return this;
    },
  };
}

function validRequest() {
  return {
    body: {
      email: 'usuario@example.com',
      password: 'ClaveFicticia-SoloPrueba',
    },
  };
}

test('rechaza campos ausentes con 400', async () => {
  const res = createResponse();

  await signin({ body: {} }, res, assert.fail);

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.successful, false);
});

test('rechaza un usuario inexistente con 401', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(userModel, 'findByEmail', async () => null);

  const res = createResponse();

  await signin(validRequest(), res, assert.fail);

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.successful, false);
});

test('rechaza una contraseña incorrecta con 401', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(userModel, 'findByEmail', async () => ({
    id: 1,
    is_active: 1,
    password_hash: 'hash-ficticio',
  }));

  mock.method(passwordService, 'verifyPassword', async () => false);

  const res = createResponse();

  await signin(validRequest(), res, assert.fail);

  assert.equal(res.statusCode, 401);
  assert.equal(res.body.successful, false);
});

test('devuelve token y datos públicos con credenciales válidas', async (t) => {
  t.after(() => mock.restoreAll());

  mock.method(userModel, 'findByEmail', async () => ({
    id: 1,
    name: 'Usuario de prueba',
    email: 'usuario@example.com',
    role: 'usuario',
    is_active: 1,
    password_hash: 'hash-ficticio',
  }));

  mock.method(passwordService, 'verifyPassword', async () => true);
  mock.method(jwtService, 'createToken', () => 'token-ficticio');

  const res = createResponse();

  await signin(validRequest(), res, assert.fail);

  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');

  assert.deepEqual(res.body, {
    successful: true,
    token: 'token-ficticio',
    user: {
      id: 1,
      name: 'Usuario de prueba',
      email: 'usuario@example.com',
      role: 'usuario',
    },
  });
});