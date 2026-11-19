'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { allowRoles } = require('../server/authenticated/authorized');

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

test('rechaza configurar permisos sin roles', () => {
  assert.throws(
    () => allowRoles(),
    /roles válidos/
  );
});

test('rechaza configurar un rol desconocido', () => {
  assert.throws(
    () => allowRoles('superusuario'),
    /roles válidos/
  );
});

test('responde 401 cuando no hay identidad autenticada', () => {
  const res = createResponse();
  let nextCalled = false;

  allowRoles('administrador')({}, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 401);
  assert.equal(res.headers['WWW-Authenticate'], 'Bearer');
  assert.equal(res.body.successful, false);
  assert.equal(nextCalled, false);
});

test('responde 403 cuando el rol no tiene permiso', () => {
  const req = {
    user: { id: 1, role: 'usuario' },
  };

  const res = createResponse();
  let nextCalled = false;

  allowRoles('administrador')(req, res, () => {
    nextCalled = true;
  });

  assert.equal(res.statusCode, 403);
  assert.equal(res.body.successful, false);
  assert.equal(nextCalled, false);
});

test('permite continuar cuando el rol está autorizado', () => {
  const req = {
    user: { id: 1, role: 'administrador' },
  };

  const res = createResponse();
  let nextCalls = 0;

  allowRoles('administrador')(req, res, () => {
    nextCalls += 1;
  });

  assert.equal(nextCalls, 1);
  assert.equal(res.body, undefined);
});

test('permite cualquiera de los roles indicados', () => {
  for (const role of ['analista', 'administrador']) {
    const req = {
      user: { id: 1, role },
    };

    const res = createResponse();
    let nextCalls = 0;

    allowRoles('analista', 'administrador')(req, res, () => {
      nextCalls += 1;
    });

    assert.equal(nextCalls, 1);
    assert.equal(res.body, undefined);
  }
});