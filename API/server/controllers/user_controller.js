'use strict';

const userModel = require('../models/api_user');
const passwordService = require('../services/password');
const jwtService = require('../services/jwt');

async function signin(req, res, next) {
    const { email, password } = req.body || {};
    const emailIsValid =
        typeof email === 'string' &&
        email.trim().length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    const passwordIsValid =
        typeof password === 'string' &&
        password.length > 0 &&
        Buffer.byteLength(password, 'utf8') <= 72;
    if (!emailIsValid || !passwordIsValid) {
        return res.status(400).json({
            successful: false,
            message: 'Datos de inicio de sesión inválidos.',
        });
    }
    try {
        const user = await userModel.findByEmail(email.trim());
        if (!user || !user.is_active) {
            return res.status(401).json({
                successful: false,
                message: 'Correo o contraseña incorrectos.',
            });
        }
        const matches = await passwordService.verifyPassword(
            password,
            user.password_hash
        );
        if (!matches) {
            return res.status(401).json({
                successful: false,
                message: 'Correo o contraseña incorrectos.',
            });
        }
        const token = jwtService.createToken(user);
        res.set('Cache-Control', 'no-store');
        return res.status(200).json({
            successful: true,
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
            },
        });
    } catch (error) {
        return next(error);
    }
}

function validateUserSession(req, res) {
  res.set('Cache-Control', 'no-store');
  return res.status(200).json({
    successful: true,
    user: req.user,
  });
}

module.exports = {
    signin,
    validateUserSession,
};