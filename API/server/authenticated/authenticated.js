'use strict';

const jwtService = require('../services/jwt');
const allowedRoles = new Set([
  'usuario',
  'analista',
  'administrador',
]);

function auth(req, res, next) {
  const authorization = req.headers.authorization;
  if (typeof authorization !== 'string') {
    return unauthorized(res);
  }
  const match = /^Bearer ([^\s]+)$/i.exec(authorization);
  if (!match) {
    return unauthorized(res);
  }
  let payload;
  try {
    payload = jwtService.verifyToken(match[1]);
  } catch {
    return unauthorized(res);
  }
  if (
    !payload ||
    typeof payload.sub !== 'string' ||
    !/^[1-9]\d*$/.test(payload.sub) ||
    !Number.isSafeInteger(Number(payload.sub)) ||
    !allowedRoles.has(payload.role) ||
    !Number.isFinite(payload.exp) ||
    payload.exp <= Math.floor(Date.now() / 1000)
  ) {
    return unauthorized(res);
  }
  req.user = {
    id: Number(payload.sub),
    role: payload.role,
  };
  return next();
}

function unauthorized(res) {
  res.set('WWW-Authenticate', 'Bearer');
  return res.status(401).json({
    successful: false,
    message: 'Sesión ausente, inválida o vencida.',
  });
}

module.exports = {
  auth,
};