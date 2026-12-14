'use strict';

const db = require('../config/database');

// Limitar las consultas según el usuario autenticado.
function getScope(user) {

    if (user.role === 'administrador') {

        return {
            condition: '1 = 1',
            params: [],
        };
    }

    if (user.role === 'analista') {

        return {
            condition: 't.assigned_to = ?',
            params: [user.id],
        };
    }

    if (user.role === 'usuario') {

        return {
            condition: 't.requester_id = ?',
            params: [user.id],
        };
    }

    throw new Error(
        'El perfil no tiene acceso al dashboard.'
    );
}

// Obtener solicitudes autorizadas con los filtros seleccionados.
async function findTickets({
    user,
    filters,
}) {

    const scope = getScope(user);

    const conditions = [
        scope.condition,
    ];

    const params = [
        ...scope.params,
    ];

    if (filters.companyId) {
        conditions.push('t.company_id = ?');
        params.push(Number(filters.companyId));
    }

    if (filters.areaId) {
        conditions.push('t.area_id = ?');
        params.push(Number(filters.areaId));
    }

    if (filters.categoryId) {
        conditions.push('t.category_id = ?');
        params.push(Number(filters.categoryId));
    }

    if (filters.assignedTo === '0') {

        conditions.push('t.assigned_to IS NULL');

    } else if (filters.assignedTo) {

        conditions.push('t.assigned_to = ?');
        params.push(Number(filters.assignedTo));
    }

    if (filters.priority === 'Sin evaluar') {

        conditions.push('t.technical_priority IS NULL');

    } else if (filters.priority) {

        conditions.push('t.technical_priority = ?');
        params.push(filters.priority);
    }

    const [rows] = await db.execute(
        `SELECT
            t.id,

            CONCAT(
                c.code,
                '-',
                CASE
                    WHEN t.id < 10000
                    THEN LPAD(t.id, 4, '0')
                    ELSE CAST(t.id AS CHAR)
                END
            ) AS code,

            c.name AS company,
            a.name AS area,
            cat.name AS category,

            t.status,
            t.assigned_to AS assignedTo,

            COALESCE(
                responsible.name,
                'Sin asignar'
            ) AS responsible,

            COALESCE(
                t.technical_priority,
                'Sin evaluar'
            ) AS priority,

            t.reopen_count AS reopenCount,
            DATE_FORMAT(
                t.confirmation_due_at,
                '%Y-%m-%dT%H:%i:%s.%fZ'
            ) AS confirmationDueAt,

            UNIX_TIMESTAMP(
                t.created_at
            ) * 1000 AS createdAt,

            TIMESTAMPDIFF(
                MICROSECOND,
                '1970-01-01 00:00:00',
                t.resolved_at
            ) DIV 1000 AS resolvedAt,

            TIMESTAMPDIFF(
                MICROSECOND,
                '1970-01-01 00:00:00',
                t.closed_at
            ) DIV 1000 AS closedAt,

            TIMESTAMPDIFF(
                MICROSECOND,
                '1970-01-01 00:00:00',
                t.sla_due_at
            ) DIV 1000 AS slaDueAt

         FROM tickets AS t

         INNER JOIN companies AS c
            ON c.id = t.company_id

         INNER JOIN areas AS a
            ON a.id = t.area_id

         INNER JOIN categories AS cat
            ON cat.id = t.category_id

         LEFT JOIN users AS responsible
            ON responsible.id = t.assigned_to

         WHERE ${conditions.join(' AND ')}

         ORDER BY t.id DESC`,
        params
    );

    return rows.map(row => ({
        ...row,

        createdAt: Number(row.createdAt),

        resolvedAt: row.resolvedAt === null
            ? null
            : Number(row.resolvedAt),

        closedAt: row.closedAt === null
            ? null
            : Number(row.closedAt),

        slaDueAt: row.slaDueAt === null
            ? null
            : Number(row.slaDueAt),

        reopenCount: Number(row.reopenCount),
    }));
}

// Obtener opciones disponibles para los filtros.
async function getOptions(user) {

    const scope = getScope(user);

    const [rows] = await db.execute(
        `SELECT DISTINCT
            c.id AS companyId,
            c.name AS companyName,

            a.id AS areaId,
            a.name AS areaName,

            cat.id AS categoryId,
            cat.name AS categoryName,

            responsible.id AS assignedTo,
            responsible.name AS assignedName

         FROM tickets AS t

         INNER JOIN companies AS c
            ON c.id = t.company_id

         INNER JOIN areas AS a
            ON a.id = t.area_id

         INNER JOIN categories AS cat
            ON cat.id = t.category_id

         LEFT JOIN users AS responsible
            ON responsible.id = t.assigned_to

         WHERE ${scope.condition}`,
        scope.params
    );

    const companies = new Map();
    const areas = new Map();
    const categories = new Map();
    const assignees = new Map();

    for (const row of rows) {

        if (user.role !== 'usuario') {

            companies.set(row.companyId, {
                id: row.companyId,
                name: row.companyName,
            });
        }

        const areaKey =
            `${row.companyId}-${row.areaId}`;

        areas.set(areaKey, {
            id: row.areaId,
            name: row.areaName,
            companyId: row.companyId,
        });

        categories.set(row.categoryId, {
            id: row.categoryId,
            name: row.categoryName,
        });

        if (
            user.role === 'administrador' &&
            row.assignedTo !== null
        ) {

            assignees.set(row.assignedTo, {
                id: row.assignedTo,
                name: row.assignedName,
            });
        }
    }

    const sort = values => Array.from(
        values.values()
    ).sort(
        (a, b) => a.name.localeCompare(b.name, 'es')
    );

    return {
        companies: sort(companies),
        areas: sort(areas),
        categories: sort(categories),
        assignees: sort(assignees),
    };
}
// Obtener la cantidad de solicitudes disponibles para tomar.
async function countAvailableTickets() {

    const [rows] = await db.execute(
        `SELECT
            COUNT(*) AS total
         FROM tickets
         WHERE assigned_to IS NULL
           AND status = 'Abierto'`
    );

    return Number(rows[0].total);
}

module.exports = {
    findTickets,
    getOptions,
    countAvailableTickets,
};