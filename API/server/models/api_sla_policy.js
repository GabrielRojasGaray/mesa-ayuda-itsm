'use strict';

const db = require('../config/database');

async function findById(policyId, executor = db) {
  const [policies] = await executor.execute(
    `SELECT
      id,
      name,
      timezone,
      status,
      confirmation_days AS confirmationDays
    FROM sla_policies
    WHERE id = ?`,
    [policyId]
  );

  if (policies.length === 0) {
    return null;
  }

  const [schedule] = await executor.execute(
    `SELECT
       weekday,
       TIME_FORMAT(opens_at, '%H:%i') AS opensAt,
       TIME_FORMAT(closes_at, '%H:%i') AS closesAt
     FROM sla_weekly_schedule
     WHERE policy_id = ?
     ORDER BY weekday`,
    [policyId]
  );

  const [exceptions] = await executor.execute(
    `SELECT
       DATE_FORMAT(exception_date, '%Y-%m-%d') AS date,
       description,
       is_working_day AS isWorkingDay,
       TIME_FORMAT(opens_at, '%H:%i') AS opensAt,
       TIME_FORMAT(closes_at, '%H:%i') AS closesAt
     FROM sla_date_exceptions
     WHERE policy_id = ?
     ORDER BY exception_date`,
    [policyId]
  );

  const [targets] = await executor.execute(
    `SELECT
       priority,
       target_minutes AS targetMinutes
     FROM sla_priority_targets
     WHERE policy_id = ?
     ORDER BY target_minutes`,
    [policyId]
  );

  return {
    ...policies[0],
    schedule,
    exceptions: exceptions.map(exception => ({
      ...exception,
      isWorkingDay: Boolean(exception.isWorkingDay),
    })),
    targets,
  };
}

async function updateTargets({
  policyId,
  changedBy,
  targets,
}) {
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [policies] = await connection.execute(
      `SELECT id, status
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
      return false;
    }

    const [previousTargets] = await connection.execute(
      `SELECT
         priority,
         target_minutes AS targetMinutes
       FROM sla_priority_targets
       WHERE policy_id = ?
       ORDER BY priority`,
      [policyId]
    );

    await connection.execute(
      'DELETE FROM sla_priority_targets WHERE policy_id = ?',
      [policyId]
    );

    for (const target of targets) {
      await connection.execute(
        `INSERT INTO sla_priority_targets (
           policy_id,
           priority,
           target_minutes
         )
         VALUES (?, ?, ?)`,
        [
          policyId,
          target.priority,
          target.targetMinutes,
        ]
      );
    }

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
        changedBy,
        'targets',
        JSON.stringify(previousTargets),
        JSON.stringify(targets),
      ]
    );

    await connection.commit();

    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function updateSchedule({
  policyId,
  changedBy,
  schedule,
}) {
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [policies] = await connection.execute(
      `SELECT id, status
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
      return false;
    }

    const [previousSchedule] = await connection.execute(
      `SELECT
         weekday,
         TIME_FORMAT(opens_at, '%H:%i') AS opensAt,
         TIME_FORMAT(closes_at, '%H:%i') AS closesAt
       FROM sla_weekly_schedule
       WHERE policy_id = ?
       ORDER BY weekday`,
      [policyId]
    );

    await connection.execute(
      'DELETE FROM sla_weekly_schedule WHERE policy_id = ?',
      [policyId]
    );

    for (const entry of schedule) {
      await connection.execute(
        `INSERT INTO sla_weekly_schedule (
           policy_id,
           weekday,
           opens_at,
           closes_at
         )
         VALUES (?, ?, ?, ?)`,
        [
          policyId,
          entry.weekday,
          entry.opensAt,
          entry.closesAt,
        ]
      );
    }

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
        changedBy,
        'schedule',
        JSON.stringify(previousSchedule),
        JSON.stringify(schedule),
      ]
    );

    await connection.commit();

    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function saveException({
  policyId,
  changedBy,
  exception,
}) {
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [policies] = await connection.execute(
      `SELECT id, status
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
      return false;
    }

    const [previousRows] = await connection.execute(
      `SELECT
         DATE_FORMAT(exception_date, '%Y-%m-%d') AS date,
         description,
         is_working_day AS isWorkingDay,
         TIME_FORMAT(opens_at, '%H:%i') AS opensAt,
         TIME_FORMAT(closes_at, '%H:%i') AS closesAt
       FROM sla_date_exceptions
       WHERE policy_id = ?
         AND exception_date = ?`,
      [policyId, exception.date]
    );

    const previousException = previousRows.length === 0
      ? null
      : {
        ...previousRows[0],
        isWorkingDay: Boolean(previousRows[0].isWorkingDay),
      };

    if (previousException) {
      await connection.execute(
        `UPDATE sla_date_exceptions
         SET description = ?,
             is_working_day = ?,
             opens_at = ?,
             closes_at = ?
         WHERE policy_id = ?
           AND exception_date = ?`,
        [
          exception.description,
          exception.isWorkingDay,
          exception.opensAt,
          exception.closesAt,
          policyId,
          exception.date,
        ]
      );
    } else {
      await connection.execute(
        `INSERT INTO sla_date_exceptions (
           policy_id,
           exception_date,
           description,
           is_working_day,
           opens_at,
           closes_at
         )
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          policyId,
          exception.date,
          exception.description,
          exception.isWorkingDay,
          exception.opensAt,
          exception.closesAt,
        ]
      );
    }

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
        changedBy,
        'exceptions',
        JSON.stringify(previousException),
        JSON.stringify(exception),
      ]
    );

    await connection.commit();

    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function deleteException({
  policyId,
  changedBy,
  date,
}) {
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [policies] = await connection.execute(
      `SELECT id, status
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

    const [rows] = await connection.execute(
      `SELECT
         DATE_FORMAT(exception_date, '%Y-%m-%d') AS date,
         description,
         is_working_day AS isWorkingDay,
         TIME_FORMAT(opens_at, '%H:%i') AS opensAt,
         TIME_FORMAT(closes_at, '%H:%i') AS closesAt
       FROM sla_date_exceptions
       WHERE policy_id = ?
         AND exception_date = ?`,
      [policyId, date]
    );

    if (rows.length === 0) {
      await connection.rollback();
      return 'notFound';
    }

    const previousException = {
      ...rows[0],
      isWorkingDay: Boolean(rows[0].isWorkingDay),
    };

    await connection.execute(
      `DELETE FROM sla_date_exceptions
       WHERE policy_id = ?
         AND exception_date = ?`,
      [policyId, date]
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
        changedBy,
        'exceptions',
        JSON.stringify(previousException),
        JSON.stringify(null),
      ]
    );

    await connection.commit();

    return 'deleted';
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function updateConfirmationDays({
  policyId,
  changedBy,
  confirmationDays,
}) {
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [policies] = await connection.execute(
      `SELECT
         id,
         status,
         confirmation_days AS confirmationDays
       FROM sla_policies
       WHERE id = ?
       FOR UPDATE`,
      [policyId]
    );

    if (policies.length === 0) {
      await connection.rollback();
      return 'not_found';
    }

    const policy = policies[0];

    if (policy.status !== 'Borrador') {
      await connection.rollback();
      return 'not_editable';
    }

    if (policy.confirmationDays === confirmationDays) {
      await connection.commit();
      return 'unchanged';
    }

    await connection.execute(
      `UPDATE sla_policies
       SET confirmation_days = ?
       WHERE id = ?`,
      [confirmationDays, policyId]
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
        changedBy,
        'confirmation',
        JSON.stringify({
          confirmationDays: policy.confirmationDays,
        }),
        JSON.stringify({
          confirmationDays,
        }),
      ]
    );

    await connection.commit();

    return 'updated';

  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  findById,
  updateTargets,
  updateSchedule,
  saveException,
  deleteException,
  updateConfirmationDays,
};