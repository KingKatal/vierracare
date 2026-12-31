import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';
import { handleApiRequest } from '../server/api.js';
import { poolConfig } from '../server/store.js';

function request({ method = 'POST', url, body, headers = {}, ip = '127.0.0.1' }) {
  const req = Readable.from(body === undefined ? [] : [JSON.stringify(body)]);
  req.method = method;
  req.url = url;
  req.headers = { host: 'vierracare.ca', ...headers };
  req.socket = { remoteAddress: ip };
  return req;
}

function response() {
  return {
    headers: {},
    writeHead(status, headers = {}) {
      this.status = status;
      Object.assign(this.headers, headers);
    },
    end(body = '') {
      this.body = body;
    }
  };
}

function dependencies() {
  const calls = {
    added: [], notified: [], updates: [], removals: [],
    pushSubscriptions: [], removedPushSubscriptions: []
  };
  return {
    calls,
    store: {
      async add(row) {
        calls.added.push(row);
        return 42;
      },
      async stats() {
        return { total: 0, new: 0, care_request: 0, contact: 0, application: 0 };
      },
      async list() {
        return [];
      },
      async update(id, data) {
        calls.updates.push({ id, data });
      },
      async remove(id) {
        calls.removals.push(id);
      },
      async addPushSubscription(subscription) {
        calls.pushSubscriptions.push(subscription);
      },
      async removePushSubscription(endpoint) {
        calls.removedPushSubscriptions.push(endpoint);
      }
    },
    auth: {
      check: (username, password) => username === 'admin' && password === 'secret',
      issue: () => 'session=valid; HttpOnly; Secure',
      clear: () => 'session=; Max-Age=0',
      valid: req => req.headers.cookie === 'session=valid'
    },
    async notify(row) {
      calls.notified.push(row);
    }
  };
}

async function callApi(options, deps = dependencies()) {
  const res = response();
  const handled = await handleApiRequest(request(options), res, deps);
  assert.equal(handled, true);
  return { res, deps, body: res.body ? JSON.parse(res.body) : undefined };
}

test('all three forms validate and save submissions', async () => {
  const cases = [
    {
      url: '/api/contact',
      body: { name: 'A User', email: 'person@example.ca', subject: 'Help', message: 'Please call.' },
      type: 'contact'
    },
    {
      url: '/api/care-request',
      body: { name: 'A User', phone: '+14038779886', consent: '1', services: ['Companionship'] },
      type: 'care_request'
    },
    {
      url: '/api/apply',
      body: { name: 'A User', email: 'person@example.ca', role: 'Registered Nurse (RN)', consent: '1' },
      type: 'application'
    }
  ];

  for (const [index, item] of cases.entries()) {
    const result = await callApi({
      method: 'POST',
      url: item.url,
      body: item.body,
      ip: `192.0.2.${index + 1}`
    });
    assert.equal(result.res.status, 200);
    assert.equal(result.body.id, 42);
    assert.equal(result.deps.calls.added[0].type, item.type);
    assert.equal(result.deps.calls.notified.length, 1);
  }
});

test('care and career submissions require consent and applications require an allowed role', async () => {
  const care = await callApi({
    url: '/api/care-request',
    body: { name: 'A User', email: 'person@example.ca' }
  });
  assert.equal(care.res.status, 400);
  assert.match(care.body.error, /tick the box/);

  const noConsent = await callApi({
    url: '/api/apply',
    body: { name: 'A User', email: 'person@example.ca', role: 'Nurse' }
  });
  assert.equal(noConsent.res.status, 400);

  const invalidRole = await callApi({
    url: '/api/apply',
    body: { name: 'A User', email: 'person@example.ca', role: 'Nurse', consent: true }
  });
  assert.equal(invalidRole.res.status, 400);
  assert.match(invalidRole.body.error, /choose the role/);
});

test('honeypot submissions do not touch storage or email', async () => {
  const result = await callApi({
    url: '/api/contact',
    body: { website: 'bot filled this' }
  });
  assert.equal(result.res.status, 200);
  assert.deepEqual(result.body, { ok: true });
  assert.equal(result.deps.calls.added.length, 0);
  assert.equal(result.deps.calls.notified.length, 0);
});

test('rejects invalid origin and invalid JSON', async () => {
  const forbidden = await callApi({
    url: '/api/contact',
    body: {},
    headers: { origin: 'https://other.example' }
  });
  assert.equal(forbidden.res.status, 403);

  const malformedReq = Readable.from(['{bad']);
  Object.assign(malformedReq, {
    method: 'POST',
    url: '/api/contact',
    headers: { host: 'vierracare.ca' },
    socket: { remoteAddress: '192.0.2.9' }
  });
  const malformedRes = response();
  await handleApiRequest(malformedReq, malformedRes, dependencies());
  assert.equal(malformedRes.status, 400);
});

test('caps JSON request size and rate limits form submissions', async () => {
  const large = await callApi({
    url: '/api/contact',
    body: { name: 'A User', email: 'person@example.ca', message: 'x'.repeat(31_000) },
    ip: '192.0.2.30'
  });
  assert.equal(large.res.status, 413);

  const ip = '192.0.2.31';
  for (let attempt = 0; attempt < 5; attempt++) {
    const accepted = await callApi({
      url: '/api/contact',
      body: { name: 'A User', email: 'person@example.ca' },
      ip
    });
    assert.equal(accepted.res.status, 200);
  }
  const limited = await callApi({
    url: '/api/contact',
    body: { name: 'A User', email: 'person@example.ca' },
    ip
  });
  assert.equal(limited.res.status, 429);
});

test('admin endpoints authenticate and update inquiries', async () => {
  const deps = dependencies();
  const login = await callApi({
    url: '/api/admin/login',
    body: { username: 'admin', password: 'secret' },
    ip: '192.0.2.20'
  }, deps);
  assert.equal(login.res.status, 200);
  assert.match(login.res.headers['Set-Cookie'], /HttpOnly/);

  const unauthorized = await callApi({
    method: 'GET',
    url: '/api/admin/inquiries'
  }, deps);
  assert.equal(unauthorized.res.status, 401);

  const update = await callApi({
    method: 'PATCH',
    url: '/api/admin/inquiries/19',
    body: { status: 'done', notes: 'Contacted' },
    headers: { cookie: 'session=valid' }
  }, deps);
  assert.equal(update.res.status, 200);
  assert.deepEqual(deps.calls.updates, [{ id: 19, data: { status: 'done', notes: 'Contacted' } }]);

  const remove = await callApi({
    method: 'DELETE',
    url: '/api/admin/inquiries/19',
    headers: { cookie: 'session=valid' }
  }, deps);
  assert.equal(remove.res.status, 200);
  assert.deepEqual(deps.calls.removals, [19]);
});

test('admin inbox requires a session and CSV export neutralizes formulas', async () => {
  const deps = dependencies();
  deps.store.list = async () => [{
    id: 1,
    type: 'contact',
    status: 'new',
    name: '=2+2',
    email: 'person@example.ca',
    phone: '',
    payload: { message: 'hello' },
    notes: '',
    created_at: '2026-12-29T00:00:00.000Z'
  }];
  const beforeLogin = await callApi({
    method: 'GET',
    url: '/api/admin/inquiries'
  }, deps);
  assert.equal(beforeLogin.res.status, 401);

  const csv = await handleCsv(deps);
  assert.equal(csv.status, 200);
  assert.match(csv.body, /"'=2\+2"/);
  assert.match(csv.headers['Content-Type'], /text\/csv/);
});

test('browser push settings and subscriptions require an admin session', async () => {
  const deps = dependencies();
  deps.push = { configured: true, publicKey: 'public-vapid-key' };

  const unauthenticated = await callApi({
    method: 'GET',
    url: '/api/admin/push/config'
  }, deps);
  assert.equal(unauthenticated.res.status, 401);

  const config = await callApi({
    method: 'GET',
    url: '/api/admin/push/config',
    headers: { cookie: 'session=valid' }
  }, deps);
  assert.equal(config.res.status, 200);
  assert.deepEqual(config.body, { enabled: true, publicKey: 'public-vapid-key' });

  const subscription = {
    endpoint: 'https://push.example.com/send/endpoint',
    keys: { p256dh: 'public-key_123', auth: 'auth-key_123' }
  };
  const saved = await callApi({
    url: '/api/admin/push/subscriptions',
    body: subscription,
    headers: { cookie: 'session=valid' }
  }, deps);
  assert.equal(saved.res.status, 200);
  assert.deepEqual(deps.calls.pushSubscriptions, [subscription]);

  const invalid = await callApi({
    url: '/api/admin/push/subscriptions',
    body: { ...subscription, endpoint: 'http://127.0.0.1/private' },
    headers: { cookie: 'session=valid' }
  }, deps);
  assert.equal(invalid.res.status, 400);
});

async function handleCsv(deps) {
  const res = response();
  await handleApiRequest(request({
    method: 'GET',
    url: '/api/admin/export.csv',
    headers: { cookie: 'session=valid' }
  }), res, deps);
  return { status: res.status, headers: res.headers, body: res.body };
}

test('database connections use certificate-validated TLS by default', () => {
  const config = poolConfig({
    DB_HOST: 'mysql.example',
    DB_NAME: 'vierra',
    DB_USER: 'vierra_app',
    DB_PASSWORD: 'test-password'
  });
  assert.equal(config.ssl.rejectUnauthorized, true);
  assert.equal(config.port, 3306);

  const withCa = poolConfig({
    DB_HOST: 'mysql.example',
    DB_NAME: 'vierra',
    DB_USER: 'vierra_app',
    DB_PASSWORD: 'test-password',
    DB_SSL_CA: 'test-ca'
  });
  assert.equal(withCa.ssl.ca, 'test-ca');
});
