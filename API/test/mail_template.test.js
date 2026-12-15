'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

const {
    buildNotification,
    getSubject,
} = require('../server/services/mail_template');

const ticket = {
    ticketCode: 'TSM-0013',
    recipientName: 'María Pérez',
    company: 'Transportes Santa María',
    category: 'Redes',
    status: 'Resuelto',
    priority: 'Alta',
};

beforeEach(t => {
    const previous = process.env.APP_URL;
    process.env.APP_URL = 'https://mesa.example.test/';

    t.after(() => {
        if (previous === undefined) {
            delete process.env.APP_URL;
        } else {
            process.env.APP_URL = previous;
        }
    });
});

const events = [
    ['Creacion', 'Solicitud registrada'],
    ['Asignacion', 'Nueva solicitud asignada'],
    ['Inicio', 'Atención iniciada'],
    ['Comentario', 'Nuevo comentario'],
    ['Resolucion', 'Solicitud resuelta'],
    ['Reapertura', 'Solicitud reabierta'],
    ['Confirmacion', 'Solución confirmada'],
    ['Cierre automatico', 'Cierre automático de solicitud'],
    ['Cierre administrativo', 'Solicitud cerrada'],
];

for (const [event, title] of events) {
    test(`genera el asunto y el contenido de ${event}`, () => {
        const result = buildNotification(event, ticket);

        assert.equal(getSubject(event, ticket.ticketCode), `[TSM-0013] ${title}`);
        assert.equal(result.title, title);
        assert.ok(result.html.includes(title));

        for (const body of [result.html, result.text]) {
            assert.ok(body.includes(ticket.ticketCode));
            assert.ok(body.includes(ticket.recipientName));
            assert.ok(body.includes(ticket.company));
            assert.doesNotMatch(body, /undefined|null/);
        }
    });
}

test('escapa el comentario y los datos del destinatario en HTML', () => {
    const { html, text } = buildNotification('Comentario', {
        ...ticket,
        recipientName: 'Ana & Luis',
        comment: '<b>Revisión</b>',
    });

    assert.match(html, /Ana &amp; Luis/);
    assert.ok(html.includes('&lt;b&gt;Revisión&lt;/b&gt;'));
    assert.ok(!html.includes('<b>Revisión</b>'));
    assert.ok(text.includes('<b>Revisión</b>'));
});

test('muestra el plazo de resolución en horario de Santiago', () => {
    const { html, text } = buildNotification('Resolucion', {
        ...ticket,
        solution: 'Conexión restablecida.',
        confirmationDueAt: '2026-12-16T21:00:00.000Z',
    });

    for (const body of [html, text]) {
        assert.match(body, /Conexión restablecida/);
        assert.match(body, /16[-/]12[-/]2026.*18:00/);
        assert.match(body, /hora de Santiago/);
    }
});

test('omite el plazo cuando la fecha es inválida o el evento es otro', () => {
    for (const [event, date] of [
        ['Resolucion', 'inválida'],
        ['Resolucion', null],
        ['Inicio', '2026-12-16T21:00:00Z'],
    ]) {
        const result = buildNotification(event, {
            ...ticket,
            confirmationDueAt: date,
        });

        assert.doesNotMatch(result.html, /Pendiente de tu confirmación|Invalid Date/);
        assert.doesNotMatch(result.text, /Plazo de confirmación|Invalid Date/);
    }
});

test('conserva el enlace configurado en ambas versiones del correo', () => {
    process.env.APP_URL = 'https://mesa.example.test/inicio?a=1&b=2';
    const { html, text } = buildNotification('Inicio', ticket);

    assert.ok(html.includes('href="https://mesa.example.test/inicio?a=1&amp;b=2"'));
    assert.ok(text.includes(process.env.APP_URL));
});

test('rechaza enlaces con protocolos distintos de HTTP y HTTPS', () => {
    process.env.APP_URL = 'ftp://mesa.example.test/';

    assert.throws(
        () => buildNotification('Inicio', ticket),
        /Dirección de aplicación inválida/
    );
});

test('rechaza eventos desconocidos al generar el asunto y el cuerpo', () => {
    for (const event of ['Otro', 'constructor']) {
        assert.throws(() => getSubject(event, ticket.ticketCode), /desconocido/);
        assert.throws(() => buildNotification(event, ticket), /desconocido/);
    }
});
