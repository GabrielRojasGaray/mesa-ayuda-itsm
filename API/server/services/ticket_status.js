'use strict';

const transitions = {
    'Abierto': ['En Proceso'],
    'En Proceso': ['Resuelto'],
    'Resuelto': ['Cerrado'],
    'Cerrado': [],
};

function validateTransition({
    ticket,
    user,
    newStatus,
    solution,
}) {

    if (!['analista', 'administrador'].includes(user.role)) {
        return {
            valid: false,
            status: 403,
            message: 'No tienes permiso para modificar este ticket.',
        };
    }

    if (ticket.assignedTo === null) {
        return {
            valid: false,
            status: 409,
            message: 'El ticket no tiene un responsable asignado.',
        };
    }

    if (
        user.role === 'analista' &&
        ticket.assignedTo !== user.id
    ) {
        return {
            valid: false,
            status: 403,
            message: 'Solo puedes modificar tus tickets asignados.',
        };
    }

    if (!transitions[ticket.status]?.includes(newStatus)) {
        return {
            valid: false,
            status: 409,
            message: 'El cambio de estado no está permitido.',
        };
    }

    if (
        newStatus === 'Cerrado' &&
        user.role !== 'administrador'
    ) {
        return {
            valid: false,
            status: 403,
            message: 'No tienes permiso para cerrar el ticket.',
        };
    }

    if (newStatus === 'Resuelto') {
        if (
            typeof solution !== 'string' ||
            solution.trim().length === 0 ||
            solution.trim().length > 5000
        ) {
            return {
                valid: false,
                status: 400,
                message: 'Ingresa una solución válida de hasta 5000 caracteres.',
            };
        }
    }

    return {
        valid: true,
    };
}

module.exports = {
    validateTransition,
};