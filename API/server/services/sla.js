'use strict';

const { DateTime, IANAZone } = require('luxon');

function parseTime(value) {
    if (typeof value !== 'string' || !/^\d{2}:\d{2}$/.test(value)) {
        throw new Error('Horario SLA inválido.');
    }
    const [hour, minute] = value.split(':').map(Number);
    if (hour > 23 || minute > 59) {
        throw new Error('Horario SLA inválido.');
    }

    return { hour, minute };
}

function validateHours(entry) {
    parseTime(entry.opensAt);
    parseTime(entry.closesAt);
    if (entry.opensAt >= entry.closesAt) {
        throw new Error('El cierre debe ser posterior a la apertura.');
    }
}

function validatePolicy(policy) {
    if (
        !policy ||
        !IANAZone.isValidZone(policy.timezone) ||
        !Array.isArray(policy.schedule) ||
        !Array.isArray(policy.exceptions) ||
        !Array.isArray(policy.targets)
    ) {
        throw new Error('Configuración SLA inválida.');
    }
    const weekdays = new Set();
    for (const entry of policy.schedule) {
        if (
            !Number.isInteger(entry.weekday) ||
            entry.weekday < 1 ||
            entry.weekday > 7 ||
            weekdays.has(entry.weekday)
        ) {
            throw new Error('Día semanal SLA inválido o duplicado.');
        }
        weekdays.add(entry.weekday);
        validateHours(entry);
    }
    const dates = new Set();
    for (const entry of policy.exceptions) {
        const date = typeof entry.date === 'string'
            ? DateTime.fromISO(entry.date, { zone: policy.timezone })
            : null;

        if (
            !date?.isValid ||
            date.toISODate() !== entry.date ||
            dates.has(entry.date) ||
            typeof entry.isWorkingDay !== 'boolean'
        ) {
            throw new Error('Excepción SLA inválida o duplicada.');
        }

        dates.add(entry.date);

        if (entry.isWorkingDay) {
            validateHours(entry);
        } else if (entry.opensAt !== null || entry.closesAt !== null) {
            throw new Error('Un día no laborable no debe tener horario.');
        }
    }

    const priorities = new Set();

    for (const target of policy.targets) {
        if (
            !['Baja', 'Media', 'Alta', 'Crítica'].includes(target.priority) ||
            priorities.has(target.priority) ||
            !Number.isSafeInteger(target.targetMinutes) ||
            target.targetMinutes <= 0
        ) {
            throw new Error('Plazo SLA inválido o duplicado.');
        }

        priorities.add(target.priority);
    }

    if (priorities.size !== 4) {
        throw new Error('Debes configurar las cuatro prioridades.');
    }
}

function calculateDeadline({ startedAt, priority, policy, pausedMs = 0, }) {
    validatePolicy(policy);

    // El instante debe incluir Z o un desplazamiento horario.
    if (
        typeof startedAt !== 'string' ||
        !/(Z|[+-]\d{2}:\d{2})$/i.test(startedAt)
    ) {
        throw new Error('La fecha inicial debe incluir zona horaria.');
    }

    let cursor = DateTime.fromISO(startedAt, {
        zone: policy.timezone,
    });

    if (!cursor.isValid) {
        throw new Error('Fecha inicial inválida.');
    }

    const target = policy.targets.find(
        item => item.priority === priority
    );

    if (!target) {
        throw new Error('Prioridad SLA no configurada.');
    }

    if (!Number.isSafeInteger(pausedMs) || pausedMs < 0) {
        throw new Error('Tiempo de pausa SLA inválido.');
    }

    let remaining = target.targetMinutes + pausedMs / 60000;

    // Límite defensivo para evitar un bucle sin fin.
    for (let day = 0; day < 3660; day += 1) {
        const exception = policy.exceptions.find(
            item => item.date === cursor.toISODate()
        );

        const schedule = exception
            ? (exception.isWorkingDay ? exception : null)
            : policy.schedule.find(
                item => item.weekday === cursor.weekday
            );

        if (schedule) {
            const opens = cursor.startOf('day').set(
                parseTime(schedule.opensAt)
            );

            const closes = cursor.startOf('day').set(
                parseTime(schedule.closesAt)
            );

            if (!opens.isValid || !closes.isValid || closes <= opens) {
                throw new Error('No se pudo interpretar la jornada SLA.');
            }

            if (cursor < opens) {
                cursor = opens;
            }

            if (cursor < closes) {
                const available = closes.diff(cursor, 'minutes').minutes;

                if (remaining <= available) {
                    return cursor
                        .plus({ minutes: remaining })
                        .toUTC()
                        .toISO();
                }

                remaining -= available;
            }
        }

        cursor = cursor.plus({ days: 1 }).startOf('day');
    }

    throw new Error('No se encontró un vencimiento dentro de diez años.');
}

function calculateWorkingMilliseconds({
    startedAt,
    endedAt,
    policy,
}) {
    validatePolicy(policy);

    let cursor = DateTime.fromISO(startedAt, {
        zone: policy.timezone,
    });

    const end = DateTime.fromISO(endedAt, {
        zone: policy.timezone,
    });

    if (
        !cursor.isValid ||
        !end.isValid ||
        end < cursor
    ) {
        throw new Error('Intervalo de pausa SLA inválido.');
    }

    let total = 0;

    for (
        let day = 0;
        day < 3660 && cursor < end;
        day += 1
    ) {
        const exception = policy.exceptions.find(
            item => item.date === cursor.toISODate()
        );

        const schedule = exception
            ? (exception.isWorkingDay ? exception : null)
            : policy.schedule.find(
                item => item.weekday === cursor.weekday
            );

        if (schedule) {
            const opens = cursor.startOf('day').set(
                parseTime(schedule.opensAt)
            );

            const closes = cursor.startOf('day').set(
                parseTime(schedule.closesAt)
            );

            if (
                !opens.isValid ||
                !closes.isValid ||
                closes <= opens
            ) {
                throw new Error('Jornada SLA inválida.');
            }

            const from = Math.max(
                cursor.toMillis(),
                opens.toMillis()
            );

            const to = Math.min(
                end.toMillis(),
                closes.toMillis()
            );

            if (to > from) {
                total += to - from;
            }
        }

        cursor = cursor.plus({ days: 1 }).startOf('day');
    }

    if (cursor < end) {
        throw new Error('El intervalo SLA supera diez años.');
    }

    return total;
}

function calculateConfirmationDueAt({ resolvedAt, policy }) {
    validatePolicy(policy);

    let remaining = policy.confirmationDays;

    if (
        !Number.isInteger(remaining) ||
        remaining < 1 ||
        remaining > 30
    ) {
        throw new Error('Plazo de confirmación inválido.');
    }

    let day = DateTime.fromJSDate(resolvedAt, {
        zone: policy.timezone,
    });

    if (!day.isValid) {
        throw new Error('Fecha de resolución inválida.');
    }

    // Contamos jornadas completas desde el día siguiente.
    for (let i = 0; i < 3660; i += 1) {
        day = day.plus({ days: 1 }).startOf('day');

        const exception = policy.exceptions.find(
            item => item.date === day.toISODate()
        );

        const schedule = exception
            ? (exception.isWorkingDay ? exception : null)
            : policy.schedule.find(
                item => item.weekday === day.weekday
            );

        if (!schedule) {
            continue;
        }

        remaining -= 1;

        if (remaining === 0) {
            const close = day.set(
                parseTime(schedule.closesAt)
            );

            if (!close.isValid) {
                throw new Error('Hora de cierre inválida.');
            }

            return close
                .toUTC()
                .toFormat('yyyy-MM-dd HH:mm:ss.SSS');
        }
    }

    throw new Error(
        'No se encontró una jornada de cierre disponible.'
    );
}



module.exports = {
    calculateDeadline,
    calculateWorkingMilliseconds,
    calculateConfirmationDueAt,
};