'use strict';
const { DateTime } = require('luxon');
const policyModel = require('../models/api_sla_policy');

async function getDetail(req, res, next) {
  const rawId = req.params.id;
  const policyId = Number(rawId);

  if (
    typeof rawId !== 'string' ||
    !/^[1-9]\d*$/.test(rawId) ||
    !Number.isSafeInteger(policyId)
  ) {
    return res.status(400).json({
      successful: false,
      message: 'El identificador de configuración no es válido.',
    });
  }

  try {
    const policy = await policyModel.findById(policyId);

    if (!policy) {
      return res.status(404).json({
        successful: false,
        message: 'No se encontró la configuración SLA.',
      });
    }

    res.set('Cache-Control', 'no-store');

    return res.status(200).json({
      successful: true,
      policy,
    });
  } catch (error) {
    return next(error);
  }
}
async function updateTargets(req, res, next) {
  const rawId = req.params.id;
  const policyId = Number(rawId);
  const { targets } = req.body || {};

  const priorities = ['Baja', 'Media', 'Alta', 'Crítica'];

  const validId =
    typeof rawId === 'string' &&
    /^[1-9]\d*$/.test(rawId) &&
    Number.isSafeInteger(policyId);

  const validTargets =
    Array.isArray(targets) &&
    targets.length === 4 &&
    targets.every(target =>
      target !== null &&
      typeof target === 'object' &&
      priorities.includes(target.priority) &&
      Number.isSafeInteger(target.targetMinutes) &&
      target.targetMinutes > 0 &&
      target.targetMinutes <= 4294967295
    ) &&
    new Set(targets.map(target => target.priority)).size === 4;

  if (!validId || !validTargets) {
    return res.status(400).json({
      successful: false,
      message: 'Indica las cuatro prioridades con minutos enteros positivos.',
    });
  }

  const cleanTargets = targets.map(target => ({
    priority: target.priority,
    targetMinutes: target.targetMinutes,
  }));

  try {
    const updated = await policyModel.updateTargets({
      policyId,
      changedBy: req.user.id,
      targets: cleanTargets,
    });

    if (!updated) {
      return res.status(409).json({
        successful: false,
        message: 'La configuración no existe o ya no está en borrador.',
      });
    }

    return res.status(200).json({
      successful: true,
      message: 'Plazos del borrador actualizados.',
    });
  } catch (error) {
    return next(error);
  }
}

async function updateSchedule(req, res, next) {
  const rawId = req.params.id;
  const policyId = Number(rawId);
  const { schedule } = req.body || {};

  const validId =
    typeof rawId === 'string' &&
    /^[1-9]\d*$/.test(rawId) &&
    Number.isSafeInteger(policyId);

  const validTime = value =>
    typeof value === 'string' &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

  const validSchedule =
    Array.isArray(schedule) &&
    schedule.length >= 1 &&
    schedule.length <= 7 &&
    schedule.every(entry =>
      entry !== null &&
      typeof entry === 'object' &&
      Number.isInteger(entry.weekday) &&
      entry.weekday >= 1 &&
      entry.weekday <= 7 &&
      validTime(entry.opensAt) &&
      validTime(entry.closesAt) &&
      entry.opensAt < entry.closesAt
    ) &&
    new Set(schedule.map(entry => entry.weekday)).size === schedule.length;

  if (!validId || !validSchedule) {
    return res.status(400).json({
      successful: false,
      message: 'Indica días únicos y horarios válidos dentro del mismo día.',
    });
  }

  const cleanSchedule = schedule
    .map(entry => ({
      weekday: entry.weekday,
      opensAt: entry.opensAt,
      closesAt: entry.closesAt,
    }))
    .sort((a, b) => a.weekday - b.weekday);

  try {
    const updated = await policyModel.updateSchedule({
      policyId,
      changedBy: req.user.id,
      schedule: cleanSchedule,
    });

    if (!updated) {
      return res.status(409).json({
        successful: false,
        message: 'La configuración no existe o ya no está en borrador.',
      });
    }

    return res.status(200).json({
      successful: true,
      message: 'Horario del borrador actualizado.',
    });
  } catch (error) {
    return next(error);
  }
}

async function saveException(req, res, next) {
  const rawId = req.params.id;
  const policyId = Number(rawId);
  const date = req.params.date;

  const {
    description,
    isWorkingDay,
    opensAt,
    closesAt,
  } = req.body || {};

  const validId =
    typeof rawId === 'string' &&
    /^[1-9]\d*$/.test(rawId) &&
    Number.isSafeInteger(policyId);

  const parsedDate =
    typeof date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? DateTime.fromISO(date, { zone: 'UTC' })
      : null;

  const validDate =
    parsedDate?.isValid &&
    parsedDate.toISODate() === date &&
    parsedDate.year >= 1000 &&
    parsedDate.year <= 9999;

  const validTime = value =>
    typeof value === 'string' &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

  const validHours =
    isWorkingDay === true
      ? (
        validTime(opensAt) &&
        validTime(closesAt) &&
        opensAt < closesAt
      )
      : (
        isWorkingDay === false &&
        opensAt === null &&
        closesAt === null
      );

  if (
    !validId ||
    !validDate ||
    typeof description !== 'string' ||
    description.trim().length === 0 ||
    description.length > 200 ||
    !validHours
  ) {
    return res.status(400).json({
      successful: false,
      message: 'Revisa la fecha, la descripción y el horario de la excepción.',
    });
  }

  try {
    const saved = await policyModel.saveException({
      policyId,
      changedBy: req.user.id,
      exception: {
        date,
        description: description.trim(),
        isWorkingDay,
        opensAt,
        closesAt,
      },
    });

    if (!saved) {
      return res.status(409).json({
        successful: false,
        message: 'La configuración no existe o ya no está en borrador.',
      });
    }

    return res.status(200).json({
      successful: true,
      message: 'Excepción del borrador guardada.',
    });
  } catch (error) {
    return next(error);
  }
}

async function deleteException(req, res, next) {
  const rawId = req.params.id;
  const policyId = Number(rawId);
  const date = req.params.date;

  const validId =
    typeof rawId === 'string' &&
    /^[1-9]\d*$/.test(rawId) &&
    Number.isSafeInteger(policyId);

  const parsedDate =
    typeof date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? DateTime.fromISO(date, { zone: 'UTC' })
      : null;

  const validDate =
    parsedDate?.isValid &&
    parsedDate.toISODate() === date &&
    parsedDate.year >= 1000 &&
    parsedDate.year <= 9999;

  if (!validId || !validDate) {
    return res.status(400).json({
      successful: false,
      message: 'Revisa la configuración y la fecha.',
    });
  }

  try {
    const result = await policyModel.deleteException({
      policyId,
      changedBy: req.user.id,
      date,
    });

    if (result === 'conflict') {
      return res.status(409).json({
        successful: false,
        message: 'La configuración no existe o ya no está en borrador.',
      });
    }

    if (result === 'notFound') {
      return res.status(404).json({
        successful: false,
        message: 'No existe una excepción para esa fecha.',
      });
    }

    return res.status(200).json({
      successful: true,
      message: 'Excepción eliminada. Se aplicará el horario semanal.',
    });
  } catch (error) {
    return next(error);
  }
}

async function updateConfirmationDays(req, res, next) {
  const rawId = req.params.id;
  const policyId = Number(rawId);

  if (
    typeof rawId !== 'string' ||
    !/^[1-9]\d*$/.test(rawId) ||
    !Number.isSafeInteger(policyId) ||
    policyId > 4294967295
  ) {
    return res.status(400).json({
      successful: false,
      message: 'El identificador de configuración no es válido.',
    });
  }

  const { confirmationDays } = req.body ?? {};

  if (
    !Number.isInteger(confirmationDays) ||
    confirmationDays < 1 ||
    confirmationDays > 30
  ) {
    return res.status(400).json({
      successful: false,
      message: 'El plazo debe ser de 1 a 30 días laborales.',
    });
  }

  try {
    const result = await policyModel.updateConfirmationDays({
      policyId,
      changedBy: req.user.id,
      confirmationDays,
    });

    if (result === 'not_found') {
      return res.status(404).json({
        successful: false,
        message: 'No se encontró la configuración SLA.',
      });
    }

    if (result === 'not_editable') {
      return res.status(409).json({
        successful: false,
        message: 'Solo se pueden modificar los borradores.',
      });
    }

    return res.status(200).json({
      successful: true,
      message: result === 'unchanged'
        ? 'El plazo ya estaba configurado.'
        : 'Plazo de confirmación actualizado correctamente.',
    });

  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getDetail,
  updateTargets,
  updateSchedule,
  saveException,
  deleteException,
  updateConfirmationDays,
};