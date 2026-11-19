'use strict';

const knownRoles = new Set([
  'usuario',
  'analista',
  'administrador',
]);

function allowRoles(...roles) {
  if (
    roles.length === 0 ||
    roles.some(role => !knownRoles.has(role))
  ) {
    throw new Error('Debes indicar roles válidos para autorizar la ruta.');
  }
  return function authorize(req, res, next) {
    if (!req.user) {
      res.set('WWW-Authenticate', 'Bearer');
      return res.status(401).json({
        successful: false,
        message: 'Debes iniciar sesión.',
      });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        successful: false,
        message: 'No tienes permiso para realizar esta operación.',
      });
    }
    return next();
  };
}

module.exports = {
  allowRoles,
};