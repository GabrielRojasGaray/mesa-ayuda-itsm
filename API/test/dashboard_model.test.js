'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const db = require('../server/config/database');
const dashboardModel = require('../server/models/api_dashboard');

// Simular la ejecución de consultas a la base de datos.
function mockDatabase(t, rows = []) {

    return t.mock.method(
        db,
        'execute',
        async () => [rows]
    );
}

// Obtener la consulta y los parámetros utilizados.
function getQuery(mock) {

    const [sql, params] = mock.mock.calls[0].arguments;

    return {
        sql: sql.replace(/\s+/g, ' ').trim(),
        params,
    };
}

test('Permite al administrador consultar todas las solicitudes', async t => {

    const mock = mockDatabase(t);

    await dashboardModel.findTickets({
        user: {
            id: 1,
            role: 'administrador',
        },
        filters: {},
    });

    const { sql, params } = getQuery(mock);

    assert.match(sql, /WHERE 1 = 1/);
    assert.deepEqual(params, []);
});

test('Limita las solicitudes al analista responsable', async t => {

    const mock = mockDatabase(t);

    await dashboardModel.findTickets({
        user: {
            id: 5,
            role: 'analista',
        },
        filters: {},
    });

    const { sql, params } = getQuery(mock);

    assert.match(sql, /WHERE t\.assigned_to = \?/);
    assert.deepEqual(params, [5]);
});

test('Limita las solicitudes al usuario solicitante', async t => {

    const mock = mockDatabase(t);

    await dashboardModel.findTickets({
        user: {
            id: 3,
            role: 'usuario',
        },
        filters: {},
    });

    const { sql, params } = getQuery(mock);

    assert.match(sql, /WHERE t\.requester_id = \?/);
    assert.deepEqual(params, [3]);
});

test('Rechaza perfiles desconocidos antes de consultar la base de datos', async t => {

    const mock = mockDatabase(t);

    await assert.rejects(
        dashboardModel.findTickets({
            user: {
                id: 9,
                role: 'desconocido',
            },
            filters: {},
        }),
        /no tiene acceso/
    );

    assert.equal(mock.mock.callCount(), 0);
});

test('Aplica los filtros seleccionados mediante parámetros', async t => {

    const mock = mockDatabase(t);

    await dashboardModel.findTickets({
        user: {
            id: 1,
            role: 'administrador',
        },
        filters: {
            companyId: '2',
            areaId: '3',
            categoryId: '4',
            assignedTo: '5',
            priority: 'Alta',
        },
    });

    const { sql, params } = getQuery(mock);

    assert.match(sql, /t\.company_id = \?/);
    assert.match(sql, /t\.area_id = \?/);
    assert.match(sql, /t\.category_id = \?/);
    assert.match(sql, /t\.assigned_to = \?/);
    assert.match(sql, /t\.technical_priority = \?/);

    assert.deepEqual(params, [2, 3, 4, 5, 'Alta']);
});

test('Permite consultar solicitudes sin responsable', async t => {

    const mock = mockDatabase(t);

    await dashboardModel.findTickets({
        user: {
            id: 1,
            role: 'administrador',
        },
        filters: {
            assignedTo: '0',
        },
    });

    const { sql, params } = getQuery(mock);

    assert.match(sql, /t\.assigned_to IS NULL/);
    assert.deepEqual(params, []);
});

test('Permite consultar solicitudes sin prioridad técnica', async t => {

    const mock = mockDatabase(t);

    await dashboardModel.findTickets({
        user: {
            id: 1,
            role: 'administrador',
        },
        filters: {
            priority: 'Sin evaluar',
        },
    });

    const { sql, params } = getQuery(mock);

    assert.match(sql, /t\.technical_priority IS NULL/);
    assert.deepEqual(params, []);
});

test('Mantiene las restricciones del analista al aplicar filtros', async t => {

    const mock = mockDatabase(t);

    await dashboardModel.findTickets({
        user: {
            id: 5,
            role: 'analista',
        },
        filters: {
            companyId: '2',
            priority: 'Media',
        },
    });

    const { sql, params } = getQuery(mock);

    assert.match(sql, /WHERE t\.assigned_to = \?/);
    assert.match(sql, /AND t\.company_id = \?/);

    assert.deepEqual(params, [5, 2, 'Media']);
});

test('Convierte las fechas y reaperturas a valores numéricos', async t => {

    mockDatabase(t, [
        {
            id: 1,
            createdAt: '1000',
            resolvedAt: '2000',
            closedAt: '3000',
            slaDueAt: '4000',
            reopenCount: '2',
        },
    ]);

    const [ticket] = await dashboardModel.findTickets({
        user: {
            id: 1,
            role: 'administrador',
        },
        filters: {},
    });

    assert.equal(ticket.createdAt, 1000);
    assert.equal(ticket.resolvedAt, 2000);
    assert.equal(ticket.closedAt, 3000);
    assert.equal(ticket.slaDueAt, 4000);
    assert.equal(ticket.reopenCount, 2);
});

test('Conserva las fechas pendientes como valores nulos', async t => {

    mockDatabase(t, [
        {
            id: 2,
            createdAt: '1000',
            resolvedAt: null,
            closedAt: null,
            slaDueAt: null,
            reopenCount: '0',
        },
    ]);

    const [ticket] = await dashboardModel.findTickets({
        user: {
            id: 1,
            role: 'administrador',
        },
        filters: {},
    });

    assert.equal(ticket.resolvedAt, null);
    assert.equal(ticket.closedAt, null);
    assert.equal(ticket.slaDueAt, null);
    assert.equal(ticket.reopenCount, 0);
});

// Preparar registros para las opciones de filtrado.
function getOptionRows() {

    return [
        {
            companyId: 1,
            companyName: 'Transportes Santa María',
            areaId: 1,
            areaName: 'Administración',
            categoryId: 1,
            categoryName: 'ERP',
            assignedTo: 5,
            assignedName: 'Analista 2',
        },
        {
            companyId: 2,
            companyName: 'PetroAmerica',
            areaId: 1,
            areaName: 'Administración',
            categoryId: 2,
            categoryName: 'Redes',
            assignedTo: 4,
            assignedName: 'Analista 1',
        },
        {
            companyId: 1,
            companyName: 'Transportes Santa María',
            areaId: 1,
            areaName: 'Administración',
            categoryId: 1,
            categoryName: 'ERP',
            assignedTo: null,
            assignedName: null,
        },
    ];
}

test('Elimina opciones duplicadas y ordena los resultados', async t => {

    mockDatabase(t, getOptionRows());

    const options = await dashboardModel.getOptions({
        id: 1,
        role: 'administrador',
    });

    assert.equal(options.companies.length, 2);
    assert.equal(options.categories.length, 2);
    assert.equal(options.assignees.length, 2);

    assert.equal(options.companies[0].name, 'PetroAmerica');
    assert.equal(options.categories[0].name, 'ERP');
    assert.equal(options.assignees[0].name, 'Analista 1');
});

test('Distingue áreas compartidas entre empresas', async t => {

    mockDatabase(t, getOptionRows());

    const options = await dashboardModel.getOptions({
        id: 1,
        role: 'administrador',
    });

    assert.equal(options.areas.length, 2);

    assert.deepEqual(
        options.areas.map(area => area.companyId).sort(),
        [1, 2]
    );
});

test('Oculta empresas y responsables al solicitante', async t => {

    const mock = mockDatabase(t, [getOptionRows()[0]]);

    const options = await dashboardModel.getOptions({
        id: 3,
        role: 'usuario',
    });

    const { sql, params } = getQuery(mock);

    assert.match(sql, /WHERE t\.requester_id = \?/);
    assert.deepEqual(params, [3]);

    assert.deepEqual(options.companies, []);
    assert.deepEqual(options.assignees, []);
    assert.equal(options.categories.length, 1);
});

test('Oculta el filtro de responsables al analista', async t => {

    const mock = mockDatabase(t, [getOptionRows()[0]]);

    const options = await dashboardModel.getOptions({
        id: 5,
        role: 'analista',
    });

    const { sql, params } = getQuery(mock);

    assert.match(sql, /WHERE t\.assigned_to = \?/);
    assert.deepEqual(params, [5]);

    assert.equal(options.companies.length, 1);
    assert.deepEqual(options.assignees, []);
});

test('Devuelve opciones vacías cuando no existen solicitudes', async t => {

    mockDatabase(t);

    const options = await dashboardModel.getOptions({
        id: 1,
        role: 'administrador',
    });

    assert.deepEqual(options, {
        companies: [],
        areas: [],
        categories: [],
        assignees: [],
    });
});

test('Cuenta únicamente solicitudes abiertas sin responsable', async t => {

    const mock = mockDatabase(t, [
        {
            total: '7',
        },
    ]);

    const total = await dashboardModel.countAvailableTickets();

    const { sql } = getQuery(mock);

    assert.match(sql, /assigned_to IS NULL/);
    assert.match(sql, /status = 'Abierto'/);

    assert.equal(total, 7);
});

test('Devuelve cero cuando no existen solicitudes disponibles', async t => {

    mockDatabase(t, [
        {
            total: '0',
        },
    ]);

    const total = await dashboardModel.countAvailableTickets();

    assert.equal(total, 0);
});