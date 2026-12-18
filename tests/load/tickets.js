import http from 'k6/http';
import { check, fail, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const users = 50;
const cycles = 20;
const api = 'http://api:8010/api';
const json = { 'Content-Type': 'application/json' };
const times = {
  crear: new Trend('crear', true),
  detalle: new Trend('detalle', true),
  listar: new Trend('listar', true),
};

export const options = {
  setupTimeout: '5m',
  scenarios: {
    tickets: {
      executor: 'per-vu-iterations', vus: users, iterations: cycles, maxDuration: '5m',
    },
  },
  summaryTrendStats: ['count', 'avg', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    crear: ['max<500'], detalle: ['max<500'], listar: ['max<500'],
    checks: ['rate==1'], http_req_failed: ['rate==0'],
    iterations: ['count==' + users * cycles],
    'http_reqs{scenario:tickets}': ['count==' + users * cycles * 3],
  },
};

// El inicio de sesión se mide fuera del flujo de lectura y escritura.
export function setup() {
  const tokens = [];
  for (let i = 1; i <= users; i++) {
    const r = http.post(api + '/user/signin/', JSON.stringify({
      email: 'load' + i + '@example.test', password: 'fixture-only.example.test',
    }), { headers: json, timeout: '10s' });
    if (r.status !== 200 || !r.json('token')) {
      throw new Error('Falló la sesión de prueba ' + i + ' (HTTP ' + r.status + ')');
    }
    tokens.push(r.json('token'));
  }
  return tokens;
}

function validate(op, r, status, valid) {
  times[op].add(r.timings.duration);
  let body;
  try { body = r.json(); } catch (_) { body = null; }
  if (!check(body, {
    [op]: b => r.status === status && !!b && b.successful === true && valid(b),
  })) fail(op + ' falló (HTTP ' + r.status + ')');
  return body;
}

export default function (tokens) {
  const params = {
    headers: { ...json, Authorization: 'Bearer ' + tokens[__VU - 1] },
    timeout: '10s',
  };
  const description = 'Prueba ERP ' + __VU + '-' + __ITER;
  const created = http.post(api + '/ticket/', JSON.stringify({
    areaId: 1, categoryId: 1, urgency: 'Media', description,
  }), params);
  const id = validate('crear', created, 201,
    b => b.ticket && b.ticket.id > 0 && b.ticket.status === 'Abierto').ticket.id;
  const url = api + '/ticket/requests/';
  const detail = http.get(url + id + '/', { ...params, tags: { name: 'detalle' } });
  validate('detalle', detail, 200,
    b => b.ticket && b.ticket.id === id && b.ticket.description === description);
  validate('listar', http.get(url, params), 200,
    b => Array.isArray(b.tickets) && b.tickets.some(t => t.id === id));
  sleep(1);
}
