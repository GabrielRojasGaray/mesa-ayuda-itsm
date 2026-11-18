'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  hashPassword,
  verifyPassword,
} = require('../server/services/password');

test('genera hashes distintos para la misma contraseña', async () => {
  const password = 'ClaveFicticia-SoloPrueba-2026';

  const firstHash = await hashPassword(password);
  const secondHash = await hashPassword(password);

  assert.notEqual(firstHash, password);
  assert.notEqual(secondHash, password);
  assert.notEqual(firstHash, secondHash);

  assert.equal(await verifyPassword(password, firstHash), true);
  assert.equal(await verifyPassword(password, secondHash), true);
});

test('rechaza una contraseña incorrecta', async () => {
  const hash = await hashPassword('ClaveFicticia-SoloPrueba-2026');

  const result = await verifyPassword('ClaveIncorrecta', hash);

  assert.equal(result, false);
});