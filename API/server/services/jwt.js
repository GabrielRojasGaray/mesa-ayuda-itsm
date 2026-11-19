'use strict';

const nJwt = require('njwt');

const secret = process.env.JWT_SECRET;

if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
  throw new Error('JWT_SECRET debe contener al menos 32 bytes.');
}

function createToken(user) {
  const claims = {
    sub: String(user.id),
    role: user.role,
  };

  const token = nJwt.create(claims, secret, 'HS256');
  token.setExpiration(Date.now() + 60 * 60 * 1000);
  return token.compact();
}
function verifyToken(token) {
  return nJwt.verify(token, secret, 'HS256').body;
}

module.exports = {
  createToken,
  verifyToken,
};