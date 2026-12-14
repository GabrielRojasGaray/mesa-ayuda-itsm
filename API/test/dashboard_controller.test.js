'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const dashboardModel = require('../server/models/api_dashboard');

const dashboardController = require(
    '../server/controllers/dashboard_controller'
);

// Simular la respuesta del servidor.
function createResponse() {

    return {
        statusCode: null,
        body: null,
        headers: {},

        set(name, value) {
            this.headers[name] = value;
            return this;
        },

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(body) {
            this.body = body;
            return this;
        },
    };
}

// Propagar errores inesperados durante las pruebas.
function next(error) {
    throw error;
}

test('Entrega los indicadores del administrador', async t => {

    t.mock.method(
        dashboardModel,
        'findTickets',
        async () => []
    );

    const req = {
        user: {
            id: 1,
            role: 'administrador',
        },
        query: {},
    };

    const res = createResponse();

    await dashboardController.getDashboard(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.successful, true);
    assert.equal(res.body.role, 'administrador');
    assert.equal(res.body.dashboard.summary.total, 0);

    assert.equal(
        res.headers['Cache-Control'],
        'private, no-store'
    );
});

test('Entrega los indicadores personales del solicitante', async t => {

    const mock = t.mock.method(
        dashboardModel,
        'findTickets',
        async () => []
    );

    const req = {
        user: {
            id: 3,
            role: 'usuario',
        },
        query: {},
    };

    const res = createResponse();

    await dashboardController.getDashboard(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.role, 'usuario');

    assert.deepEqual(
        mock.mock.calls[0].arguments[0].user,
        req.user
    );
});

test('Incluye solicitudes disponibles para el analista', async t => {

    t.mock.method(
        dashboardModel,
        'findTickets',
        async () => []
    );

    const mock = t.mock.method(
        dashboardModel,
        'countAvailableTickets',
        async () => 4
    );

    const req = {
        user: {
            id: 5,
            role: 'analista',
        },
        query: {},
    };

    const res = createResponse();

    await dashboardController.getDashboard(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.dashboard.availableTickets, 4);
    assert.equal(mock.mock.callCount(), 1);
});

test('Evita consultar solicitudes disponibles para el usuario final', async t => {

    t.mock.method(
        dashboardModel,
        'findTickets',
        async () => []
    );

    const mock = t.mock.method(
        dashboardModel,
        'countAvailableTickets',
        async () => 10
    );

    const req = {
        user: {
            id: 3,
            role: 'usuario',
        },
        query: {},
    };

    const res = createResponse();

    await dashboardController.getDashboard(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(mock.mock.callCount(), 0);
});

test('Aplica los filtros recibidos por el controlador', async t => {

    const mock = t.mock.method(
        dashboardModel,
        'findTickets',
        async () => []
    );

    const req = {
        user: {
            id: 1,
            role: 'administrador',
        },
        query: {
            companyId: '2',
            priority: 'Alta',
        },
    };

    const res = createResponse();

    await dashboardController.getDashboard(req, res, next);

    const { filters } = mock.mock.calls[0].arguments[0];

    assert.equal(res.statusCode, 200);
    assert.equal(Number(filters.companyId), 2);
    assert.equal(filters.priority, 'Alta');
});

test('Rechaza filtros inválidos antes de consultar solicitudes', async t => {

    const mock = t.mock.method(
        dashboardModel,
        'findTickets',
        async () => []
    );

    const req = {
        user: {
            id: 1,
            role: 'administrador',
        },
        query: {
            priority: 'Desconocida',
        },
    };

    const res = createResponse();

    await dashboardController.getDashboard(req, res, next);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
    assert.equal(mock.mock.callCount(), 0);
});

test('Rechaza filtros de empresa enviados por el solicitante', async t => {

    const mock = t.mock.method(
        dashboardModel,
        'findTickets',
        async () => []
    );

    const req = {
        user: {
            id: 3,
            role: 'usuario',
        },
        query: {
            companyId: '2',
        },
    };

    const res = createResponse();

    await dashboardController.getDashboard(req, res, next);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.successful, false);
    assert.equal(mock.mock.callCount(), 0);
});

test('Propaga errores al obtener los indicadores', async t => {

    const error = new Error('Error de consulta');

    t.mock.method(
        dashboardModel,
        'findTickets',
        async () => {
            throw error;
        }
    );

    const req = {
        user: {
            id: 1,
            role: 'administrador',
        },
        query: {},
    };

    const res = createResponse();

    let receivedError;

    await dashboardController.getDashboard(
        req,
        res,
        received => {
            receivedError = received;
        }
    );

    assert.equal(receivedError, error);
    assert.equal(res.body, null);
});

test('Entrega las opciones de filtrado del usuario autenticado', async t => {

    const options = {
        companies: [],
        areas: [],
        categories: [
            {
                id: 1,
                name: 'ERP',
            },
        ],
        assignees: [],
    };

    const mock = t.mock.method(
        dashboardModel,
        'getOptions',
        async () => options
    );

    const req = {
        user: {
            id: 3,
            role: 'usuario',
        },
    };

    const res = createResponse();

    await dashboardController.getDashboardOptions(req, res, next);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.successful, true);
    assert.deepEqual(res.body.options, options);

    assert.deepEqual(
        mock.mock.calls[0].arguments[0],
        req.user
    );

    assert.equal(
        res.headers['Cache-Control'],
        'private, no-store'
    );
});

test('Propaga errores al obtener las opciones de filtrado', async t => {

    const error = new Error('Error de opciones');

    t.mock.method(
        dashboardModel,
        'getOptions',
        async () => {
            throw error;
        }
    );

    const req = {
        user: {
            id: 1,
            role: 'administrador',
        },
    };

    const res = createResponse();

    let receivedError;

    await dashboardController.getDashboardOptions(
        req,
        res,
        received => {
            receivedError = received;
        }
    );

    assert.equal(receivedError, error);
    assert.equal(res.body, null);
});