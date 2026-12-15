'use strict';

const db = require('../config/database');
const policyModel = require('./api_sla_policy');
const { prepareSla } = require('../services/ticket_sla');
const attachmentModel = require('./api_ticket_attachment');
const notificationModel = require('./api_ticket_notification');

const {
  removeAttachments,
} = require('../services/attachment');

async function create({
  requesterId,
  areaId,
  categoryId,
  urgency,
  description,
  attachments = [],
}) {

  const hasAttachments = attachments.length > 0;

  const connection = await db.getConnection();

  let savedAttachments = [];
  let committing = false;

  try {
    await connection.beginTransaction();

    const [result] = await connection.execute(
      `INSERT INTO tickets (
         company_id,
         area_id,
         requester_id,
         category_id,
         urgency,
         description
       )
       SELECT
         u.company_id,
         ca.area_id,
         u.id,
         c.id,
         ?,
         ?
       FROM users AS u
       INNER JOIN company_areas AS ca
         ON ca.company_id = u.company_id
         AND ca.area_id = ?
       INNER JOIN categories AS c
         ON c.id = ?
       WHERE u.id = ?
         AND u.is_active = TRUE`,
      [
        urgency,
        description,
        areaId,
        categoryId,
        requesterId,
      ]
    );

    if (result.affectedRows === 0) {
      await connection.rollback();

      return null;
    }

    const ticketId = result.insertId;

    if (hasAttachments) {
      // Registrar las evidencias del ticket.
      savedAttachments = await attachmentModel.create({
        connection,
        ticketId,
        uploadedBy: requesterId,
        attachments,
      });
    }

    // Registrar la notificación de creación.
    await notificationModel.create(connection, {
      ticketId,
      recipientId: requesterId,
      eventType: 'Creacion',
      eventKey: `Creacion:${ticketId}`,
      details: {
        description,
      },
    });

    committing = true;

    await connection.commit();

    return {
      id: ticketId,
    };

  } catch (error) {
    await connection.rollback();

    if (!committing && savedAttachments.length > 0) {
      await removeAttachments(savedAttachments);
    }

    throw error;

  } finally {
    connection.release();
  }
}


async function claim({ ticketId, userId, technicalPriority }) {
  return saveAssignment({
    ticketId,
    assignedTo: userId,
    changedBy: userId,
    technicalPriority,
    claimOnly: true,
  });
}

async function assign({
  ticketId,
  assignedTo,
  changedBy,
  technicalPriority,
}) {
  return saveAssignment({
    ticketId,
    assignedTo,
    changedBy,
    technicalPriority,
    claimOnly: false,
  });
}

async function saveAssignment({
  ticketId,
  assignedTo,
  changedBy,
  technicalPriority,
  claimOnly,
}) {
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    // Evita que la versión activa cambie durante la asignación.
    const [configuration] = await connection.execute(
      `SELECT active_policy_id AS activePolicyId
       FROM sla_configuration
       WHERE id = 1
       FOR SHARE`
    );

    const [tickets] = await connection.execute(
      `SELECT
         id,
         assigned_to AS assignedTo,
         requester_id AS requesterId,
         technical_priority AS technicalPriority,
         status,
         sla_policy_id AS slaPolicyId,
         DATE_FORMAT(
           sla_started_at, '%Y-%m-%d %H:%i:%s.%f'
         ) AS slaStartedAt,
         sla_target_minutes AS slaTargetMinutes,
         sla_paused_ms AS slaPausedMs,
         DATE_FORMAT(
           sla_due_at, '%Y-%m-%d %H:%i:%s.%f'
         ) AS slaDueAt
       FROM tickets
       WHERE id = ?
       FOR UPDATE`,
      [ticketId]
    );

    const ticket = tickets[0];

    const allowed = ticket && (
      claimOnly
        ? ticket.assignedTo === null && ticket.status === 'Abierto'
        : ['Abierto', 'En Proceso'].includes(ticket.status)
    );

    if (!allowed) {
      await connection.rollback();
      return false;
    }

    const [users] = await connection.execute(
      `SELECT u.id
       FROM users AS u
       INNER JOIN roles AS r ON r.id = u.role_id
       WHERE u.id = ?
         AND u.is_active = TRUE
         AND r.name IN ('analista', 'administrador')
       FOR SHARE`,
      [assignedTo]
    );

    if (users.length === 0) {
      await connection.rollback();
      return false;
    }

    const hasSla = ticket.slaPolicyId !== null;

    const policyId = hasSla
      ? ticket.slaPolicyId
      : configuration[0]?.activePolicyId;

    if (!policyId) {
      const error = new Error('No hay una configuración SLA activa.');
      error.status = 409;
      error.publicMessage =
        'El administrador debe activar una configuración SLA antes de asignar.';
      throw error;
    }

    const needsCalculation =
      !hasSla || ticket.technicalPriority !== technicalPriority;

    const policy = needsCalculation
      ? await policyModel.findById(policyId, connection)
      : null;

    const sla = prepareSla({
      ticket,
      policy,
      technicalPriority,
    });

    const previousValues = {
      assignedTo: ticket.assignedTo,
      technicalPriority: ticket.technicalPriority,
      slaPolicyId: ticket.slaPolicyId,
      slaStartedAt: ticket.slaStartedAt,
      slaTargetMinutes: ticket.slaTargetMinutes,
      slaDueAt: ticket.slaDueAt,
    };

    const newValues = {
      assignedTo,
      technicalPriority,
      slaPolicyId: sla.policyId,
      slaStartedAt: sla.startedAt,
      slaTargetMinutes: sla.targetMinutes,
      slaDueAt: sla.dueAt,
    };

    // Iniciar la atención cuando el analista toma el ticket.
    const newStatus = claimOnly
      ? 'En Proceso'
      : ticket.status;

    await connection.execute(
      `UPDATE tickets
       SET assigned_to = ?,
           technical_priority = ?,
           sla_policy_id = ?,
           sla_started_at = ?,
           sla_target_minutes = ?,
           sla_due_at = ?,
           status = ?
       WHERE id = ?`,
      [
        assignedTo,
        technicalPriority,
        sla.policyId,
        sla.startedAt,
        sla.targetMinutes,
        sla.dueAt,
        newStatus,
        ticketId,
      ]
    );

    const [assignmentChange] = await connection.execute(
      `INSERT INTO ticket_assignment_changes (
         ticket_id,
         changed_by,
         previous_values,
         new_values
       )
       VALUES (?, ?, ?, ?)`,
      [
        ticketId,
        changedBy,
        JSON.stringify(previousValues),
        JSON.stringify(newValues),
      ]
    );

    // Registrar el inicio de atención por toma directa.
    if (claimOnly) {

      const [statusChange] = await connection.execute(
        `INSERT INTO ticket_status_changes (
           ticket_id,
           changed_by,
           previous_status,
           new_status,
           event_type,
           observation,
           created_at
         )
         VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3))`,
        [
          ticketId,
          changedBy,
          ticket.status,
          newStatus,
          'Inicio',
          null,
        ]
      );

      // Notificar al solicitante el inicio de atención.
      await notificationModel.create(connection, {
        ticketId,
        recipientId: ticket.requesterId,
        eventType: 'Inicio',
        eventKey: `Estado:${statusChange.insertId}`,
      });

    } else if (ticket.assignedTo !== assignedTo) {

      // Notificar al nuevo responsable de la solicitud.
      await notificationModel.create(connection, {
        ticketId,
        recipientId: assignedTo,
        eventType: 'Asignacion',
        eventKey: `Asignacion:${assignmentChange.insertId}`,
      });
    }

    await connection.commit();

    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  create,
  claim,
  assign,
};