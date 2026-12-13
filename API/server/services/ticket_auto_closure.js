'use strict';

const autoClosureModel =
    require('../models/api_ticket_auto_closure');

const INTERVAL_MS = 5 * 60 * 1000;

let isRunning = false;
let timer = null;

async function processExpiredTickets() {

    if (isRunning) {
        return 0;
    }

    isRunning = true;

    let closed = 0;

    try {
        const tickets =
            await autoClosureModel.findExpiredTickets();

        for (const ticket of tickets) {
            try {
                const result =
                    await autoClosureModel.closeExpired(ticket.id);

                if (result) {
                    closed += 1;
                }

            } catch (error) {
                console.error(
                    `Error al cerrar el ticket ${ticket.id}:`,
                    error.message
                );
            }
        }

        return closed;

    } finally {
        isRunning = false;
    }
}

async function execute() {
    try {
        const closed = await processExpiredTickets();

        if (closed > 0) {
            console.log(
                `Cierre automático: ${closed} solicitudes cerradas.`
            );
        }

    } catch (error) {
        console.error(
            'Error en el proceso de cierre automático:',
            error.message
        );
    }
}

function start() {

    if (timer !== null) {
        return;
    }

    // Revisar solicitudes pendientes al iniciar la API.
    void execute();

    timer = setInterval(() => {
        void execute();
    }, INTERVAL_MS);

    timer.unref();
}

function stop() {

    if (timer !== null) {
        clearInterval(timer);
        timer = null;
    }
}

module.exports = {
    processExpiredTickets,
    start,
    stop,
};