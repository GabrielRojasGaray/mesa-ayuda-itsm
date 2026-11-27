'use strict';

const db = require('../config/database');
const { calculateDeadline } = require('../services/sla');

async function activate({ policyId, changedBy }) {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        // Serializa las activaciones.
        const [configuration] = await connection.execute(
            `SELECT active_policy_id AS activePolicyId
       FROM sla_configuration
       WHERE id = 1
       FOR UPDATE`
        );

        if (configuration.length !== 1) {
            throw new Error('No se encontró el registro de configuración SLA.');
        }

        const [policies] = await connection.execute(
            `SELECT id, name, timezone, status
       FROM sla_policies
       WHERE id = ?
       FOR UPDATE`,
            [policyId]
        );

        if (
            policies.length === 0 ||
            policies[0].status !== 'Borrador'
        ) {
            await connection.rollback();
            return 'conflict';
        }

        const [schedule] = await connection.execute(
            `SELECT
         weekday,
         TIME_FORMAT(opens_at, '%H:%i') AS opensAt,
         TIME_FORMAT(closes_at, '%H:%i') AS closesAt
       FROM sla_weekly_schedule
       WHERE policy_id = ?`,
            [policyId]
        );

        const [exceptionRows] = await connection.execute(
            `SELECT
         DATE_FORMAT(exception_date, '%Y-%m-%d') AS date,
         is_working_day AS isWorkingDay,
         TIME_FORMAT(opens_at, '%H:%i') AS opensAt,
         TIME_FORMAT(closes_at, '%H:%i') AS closesAt
       FROM sla_date_exceptions
       WHERE policy_id = ?`,
            [policyId]
        );

        const [targets] = await connection.execute(
            `SELECT
         priority,
         target_minutes AS targetMinutes
       FROM sla_priority_targets
       WHERE policy_id = ?`,
            [policyId]
        );

        const policy = {
            ...policies[0],
            schedule,
            exceptions: exceptionRows.map(entry => ({
                ...entry,
                isWorkingDay: Boolean(entry.isWorkingDay),
            })),
            targets,
        };

        // Comprueba estructura y posibilidad de calcular los cuatro plazos.
        try {
            if (schedule.length === 0) {
                throw new Error('No hay jornada semanal.');
            }

            const startedAt = new Date().toISOString();

            for (const priority of ['Baja', 'Media', 'Alta', 'Crítica']) {
                calculateDeadline({
                    startedAt,
                    priority,
                    policy,
                });
            }
        } catch {
            await connection.rollback();
            return 'invalid';
        }

        const previousId = configuration[0].activePolicyId;

        if (previousId !== null) {
            const [archived] = await connection.execute(
                `UPDATE sla_policies
         SET status = 'Archivada'
         WHERE id = ?
           AND status = 'Activa'`,
                [previousId]
            );

            if (archived.affectedRows !== 1) {
                throw new Error('La versión activa no coincide con la configuración.');
            }

            await connection.execute(
                `INSERT INTO sla_policy_changes (
           policy_id,
           changed_by,
           section,
           previous_values,
           new_values
         )
         VALUES (?, ?, 'status', ?, ?)`,
                [
                    previousId,
                    changedBy,
                    JSON.stringify({ status: 'Activa' }),
                    JSON.stringify({ status: 'Archivada', replacedBy: policyId }),
                ]
            );
        }

        await connection.execute(
            `UPDATE sla_policies
       SET status = 'Activa'
       WHERE id = ?`,
            [policyId]
        );

        await connection.execute(
            `UPDATE sla_configuration
       SET active_policy_id = ?
       WHERE id = 1`,
            [policyId]
        );

        await connection.execute(
            `INSERT INTO sla_policy_changes (
         policy_id,
         changed_by,
         section,
         previous_values,
         new_values
       )
       VALUES (?, ?, 'status', ?, ?)`,
            [
                policyId,
                changedBy,
                JSON.stringify({ status: 'Borrador' }),
                JSON.stringify({
                    status: 'Activa',
                    previousActivePolicyId: previousId,
                    calendarReviewed: true,
                }),
            ]
        );

        await connection.commit();

        return 'activated';
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = {
    activate,
};