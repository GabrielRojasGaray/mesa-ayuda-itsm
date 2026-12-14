'use strict';

const dashboardModel = require('../models/api_dashboard');

const {
    parseFilters,
    calculateDashboard,
} = require('../services/dashboard');

// Obtener los indicadores del usuario autenticado.
async function getDashboard(req, res, next) {

    try {

        const filters = parseFilters(
            req.query,
            req.user.role
        );

        if (!filters) {

            return res.status(400).json({
                successful: false,
                message: 'Los filtros del dashboard no son válidos.',
            });
        }

        const tickets = await dashboardModel.findTickets({
            user: req.user,
            filters,
        });

        const dashboard = calculateDashboard(
            tickets,
            filters,
            req.user.role
        );
        // Consultar solicitudes disponibles para el analista.
        if (req.user.role === 'analista') {

            dashboard.availableTickets =
                await dashboardModel.countAvailableTickets();
        }

        res.set('Cache-Control', 'private, no-store');

        return res.status(200).json({
            successful: true,
            role: req.user.role,
            dashboard,
        });

    } catch (error) {
        return next(error);
    }
}

// Obtener las opciones de filtrado disponibles.
async function getDashboardOptions(req, res, next) {

    try {

        const options = await dashboardModel.getOptions(
            req.user
        );

        res.set('Cache-Control', 'private, no-store');

        return res.status(200).json({
            successful: true,
            options,
        });

    } catch (error) {
        return next(error);
    }
}

module.exports = {
    getDashboard,
    getDashboardOptions,
};