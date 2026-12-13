'use strict';

const db = require('../config/database');

async function findAll() {
    const [rows] = await db.execute(
        `SELECT
       id,
       name,
       timezone,
       status,
       confirmation_days AS confirmationDays,
       created_at AS createdAt
     FROM sla_policies
     ORDER BY id DESC`
    );

    return rows;
}

async function createDraft({ sourceId, name, createdBy }) {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [sources] = await connection.execute(
            `SELECT id, timezone, confirmation_days AS confirmationDays
            FROM sla_policies
            WHERE id = ?
            FOR UPDATE`,
            [sourceId]
        );

        if (sources.length === 0) {
            await connection.rollback();
            return null;
        }

        const [result] = await connection.execute(
            `INSERT INTO sla_policies (
                name,
                timezone,
                status,
                confirmation_days,
                created_by
            )
            VALUES (?, ?, 'Borrador', ?, ?)`,
            [
                name,
                sources[0].timezone,
                sources[0].confirmationDays,
                createdBy,
            ]
        );

        const policyId = result.insertId;

        await connection.execute(
            `INSERT INTO sla_weekly_schedule (
         policy_id,
         weekday,
         opens_at,
         closes_at
       )
       SELECT ?, weekday, opens_at, closes_at
       FROM sla_weekly_schedule
       WHERE policy_id = ?`,
            [policyId, sourceId]
        );

        await connection.execute(
            `INSERT INTO sla_priority_targets (
         policy_id,
         priority,
         target_minutes
       )
       SELECT ?, priority, target_minutes
       FROM sla_priority_targets
       WHERE policy_id = ?`,
            [policyId, sourceId]
        );

        await connection.execute(
            `INSERT INTO sla_date_exceptions (
         policy_id,
         exception_date,
         description,
         is_working_day,
         opens_at,
         closes_at
       )
       SELECT
         ?,
         exception_date,
         description,
         is_working_day,
         opens_at,
         closes_at
       FROM sla_date_exceptions
       WHERE policy_id = ?`,
            [policyId, sourceId]
        );

        await connection.execute(
            `INSERT INTO sla_policy_changes (
         policy_id,
         changed_by,
         section,
         previous_values,
         new_values
       )
       VALUES (?, ?, ?, ?, ?)`,
            [
                policyId,
                createdBy,
                'creation',
                JSON.stringify(null),
                JSON.stringify({
                    sourceId,
                    name,
                    status: 'Borrador',
                }),
            ]
        );

        await connection.commit();

        return { id: policyId };
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

module.exports = {
    findAll,
    createDraft,
};