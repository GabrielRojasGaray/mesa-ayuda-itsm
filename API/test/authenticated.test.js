'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const nJwt = require('njwt');

process.env.JWT_SECRET ||= 'clave-exclusiva-para-pruebas-unitarias-2026';

const { createToken } = require('../server/services/jwt');
const { auth } = require('../server/authenticated/authenticated');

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

function expectUnauthorized(authorization) {
  const req = {
    headers: {},
  };

  if (authorization !== undefined) {
    req.headers.authorization = authorization;
  }

  const res = createResponse();
  let nextCalled = false;

  auth(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 401);
  assert.equal(res.headers['WWW-Authenticate'], 'Bearer');
  assert.equal(res.body.successful, false);
  assert.equal(nextCalled, false);
  assert.equal(req.user, undefined);
}

test('rechaza una petición sin token', () => {
  expectUnauthorized(undefined);
});

test('rechaza una cabecera sin el esquema Bearer', () => {
  const token = createToken({
    id: 1,
    role: 'usuario',
  });

  expectUnauthorized(token);
});

test('rechaza un token malformado', () => {
  expectUnauthorized('Bearer token-invalido');
});

test('rechaza un token firmado con otra clave', () => {
  const token = nJwt.create(
    { sub: '1', role: 'usuario' },
    'otra-clave-exclusiva-para-pruebas-2026',
    'HS256'
  );

  token.setExpiration(Date.now() + 60_000);

  expectUnauthorized(`Bearer ${token.compact()}`);
});

test('rechaza un token vencido', () => {
  const token = nJwt.create(
    { sub: '1', role: 'usuario' },
    process.env.JWT_SECRET,
    'HS256'
  );

  token.setExpiration(Date.now() - 60_000);

  expectUnauthorized(`Bearer ${token.compact()}`);
});

test('rechaza un token con rol desconocido', () => {
  const token = createToken({
    id: 1,
    role: 'desconocido',
  });

  expectUnauthorized(`Bearer ${token}`);
});

test('acepta un token válido y establece la identidad', () => {
  const token = createToken({
    id: 1,
    role: 'usuario',
  });

  const req = {
    headers: {
      authorization: `Bearer ${token}`,
    },
  };

  const res = createResponse();
  let nextCalls = 0;

  auth(req, res, () => {
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.deepEqual(req.user, {
    id: 1,
    role: 'usuario',
  });
  assert.equal(res.body, undefined);
});