import * as auth from './auth.js';
import { notify } from './mailer.js';
import { badRequest, clean, EMAIL, PHONE, readJson } from './validate.js';
import * as store from './store.js';
import * as pushNotifications from './push.js';
import { SECURITY_HEADERS } from './security.js';

const SERVICES = [
  'Nursing care (RN / LPN)', 'Personal care & daily living', 'Companionship',
  'Respite for family', 'Post-hospital transition', 'Private nursing support', 'Not sure yet'
];
const ROLES = [
  'Registered Nurse (RN)', 'Licensed Practical Nurse (LPN)', 'Health Care Aide (HCA)',
  'Personal support worker', 'Companion / caregiver', 'Other'
];
const TYPES = ['contact', 'care_request', 'application'];
const STATUSES = ['new', 'in_progress', 'done'];
const FORM_LIMIT = 5;
const FORM_WINDOW = 60_000;
const LOGIN_LIMIT = 5;
const LOGIN_WINDOW = 60_000;
const limits = new Map();

const forms = {
  '/api/contact': {
    type: 'contact',
    build: body => ({
      name: clean(body.name, 100),
      email: clean(body.email, 150),
      phone: clean(body.phone, 25),
      payload: {
        subject: clean(body.subject, 120),
        message: clean(body.message, 3000)
      }
    })
  },
  '/api/care-request': {
    type: 'care_request',
    build: body => {
      if (!body.consent) throw badRequest('Please tick the box so we can contact you about your request.');
      return {
        name: clean(body.name, 100),
        email: clean(body.email, 150),
        phone: clean(body.phone, 25),
        payload: {
          relationship: clean(body.relationship, 60),
          careFor: clean(body.careFor, 100),
          location: clean(body.location, 150),
          services: (Array.isArray(body.services) ? body.services : [])
            .map(service => clean(service, 60)).filter(service => SERVICES.includes(service)),
          schedule: clean(body.schedule, 60),
          startDate: clean(body.startDate, 40),
          contactPreference: clean(body.contactPreference, 30),
          notes: clean(body.notes, 3000)
        }
      };
    }
  },
  '/api/apply': {
    type: 'application',
    build: body => {
      if (!body.consent) throw badRequest('Please confirm that you agree to us storing your application.');
      const role = clean(body.role, 60);
      if (!ROLES.includes(role)) throw badRequest('Please choose the role you are applying for.');
      return {
        name: clean(body.name, 100),
        email: clean(body.email, 150),
        phone: clean(body.phone, 25),
        payload: {
          role,
          experience: clean(body.experience, 40),
          licence: clean(body.licence, 120),
          availability: clean(body.availability, 80),
          message: clean(body.message, 3000)
        }
      };
    }
  }
};

function json(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
    ...SECURITY_HEADERS,
    ...headers
  });
  res.end(JSON.stringify(body));
}

function rateLimited(req, key, max, windowMs) {
  const forwarded = req.headers['x-forwarded-for'];
  const forwardedIps = typeof forwarded === 'string' ? forwarded.split(',') : [];
  const ip = forwardedIps.length ? forwardedIps.at(-1).trim() :
    req.socket.remoteAddress || 'unknown';
  const id = `${key}:${ip}`;
  const now = Date.now();
  const previous = limits.get(id);
  if (!previous || now >= previous.until) {
    limits.set(id, { count: 1, until: now + windowMs });
    if (limits.size > 10_000) {
      for (const [entry, value] of limits) if (now >= value.until) limits.delete(entry);
    }
    return false;
  }
  previous.count += 1;
  return previous.count > max;
}

function allowedOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

async function submitForm(req, res, pathname, dependencies) {
  if (req.method !== 'POST') {
    json(res, 405, { error: 'Method not allowed.' }, { Allow: 'POST' });
    return;
  }
  if (rateLimited(req, 'form', FORM_LIMIT, FORM_WINDOW)) {
    json(res, 429, { error: 'Too many submissions. Please try again in a minute.' });
    return;
  }

  const body = await readJson(req);
  if (body.website) {
    json(res, 200, { ok: true });
    return;
  }
  const form = forms[pathname];
  const { name, email, phone, payload } = form.build(body);
  if (name.length < 2) throw badRequest('Please enter your name.');
  if (!email && !phone) throw badRequest('Please give us an email address or phone number.');
  if (email && !EMAIL.test(email)) throw badRequest('That email address doesn’t look right.');
  if (phone && !PHONE.test(phone)) throw badRequest('That phone number doesn’t look right.');

  const id = await dependencies.store.add({
    type: form.type,
    name,
    email,
    phone,
    payload,
    ip: req.socket.remoteAddress
  });
  await dependencies.notify({ id, type: form.type, name, email, phone, payload });
  json(res, 200, { ok: true, id });
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

async function adminRequest(req, res, url, dependencies) {
  const { auth: session, store: inquiries, push = pushNotifications } = dependencies;
  const { pathname, searchParams } = url;
  const route = pathname.replace(/^\/api\/admin/, '') || '/';
  if (route === '/logout' && req.method === 'POST') {
    json(res, 200, { ok: true }, { 'Set-Cookie': session.clear() });
    return;
  }
  if (route === '/me' && req.method === 'GET') {
    json(res, 200, { signedIn: session.valid(req) });
    return;
  }
  if (route === '/login' && req.method === 'POST') {
    if (rateLimited(req, 'login', LOGIN_LIMIT, LOGIN_WINDOW)) {
      json(res, 429, { error: 'Too many sign-in attempts. Please try again in a minute.' });
      return;
    }
    const body = await readJson(req);
    if (!session.check(clean(body.username, 60), clean(body.password, 200))) {
      json(res, 401, { error: 'Incorrect username or password.' });
      return;
    }
    json(res, 200, { ok: true }, { 'Set-Cookie': session.issue() });
    return;
  }
  if (!session.valid(req)) {
    json(res, 401, { error: 'Not signed in.' });
    return;
  }
  if (route === '/push/config' && req.method === 'GET') {
    json(res, 200, { enabled: push.configured, publicKey: push.publicKey || '' });
    return;
  }
  if (route === '/push/subscriptions' && req.method === 'POST') {
    if (!push.configured) {
      json(res, 503, { error: 'Browser alerts are not configured on this server.' });
      return;
    }
    const subscription = await readJson(req);
    let endpoint;
    try {
      endpoint = new URL(subscription.endpoint);
    } catch {
      throw badRequest('That browser subscription is not valid.');
    }
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password ||
        endpoint.href.length > 2048 ||
        !/^[A-Za-z0-9_-]+$/.test(subscription.keys?.p256dh || '') ||
        !/^[A-Za-z0-9_-]+$/.test(subscription.keys?.auth || '')) {
      throw badRequest('That browser subscription is not valid.');
    }
    await inquiries.addPushSubscription(subscription);
    json(res, 200, { ok: true });
    return;
  }
  if (route === '/push/subscriptions' && req.method === 'DELETE') {
    const body = await readJson(req);
    let endpoint;
    try {
      endpoint = new URL(body.endpoint);
    } catch {
      throw badRequest('That browser subscription is not valid.');
    }
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) {
      throw badRequest('That browser subscription is not valid.');
    }
    await inquiries.removePushSubscription(endpoint.href);
    json(res, 200, { ok: true });
    return;
  }
  if (route === '/inquiries' && req.method === 'GET') {
    const type = searchParams.get('type') || '';
    const status = searchParams.get('status') || '';
    const [stats, items] = await Promise.all([
      inquiries.stats(),
      inquiries.list({
        type: TYPES.includes(type) ? type : '',
        status: STATUSES.includes(status) ? status : '',
        q: clean(searchParams.get('q'), 80)
      })
    ]);
    json(res, 200, { stats, items });
    return;
  }
  if (route === '/export.csv' && req.method === 'GET') {
    const rows = await inquiries.list({ limit: 100_000 });
    const csv = ['id,received,type,status,name,email,phone,details,notes',
      ...rows.map(row => [
        row.id, row.created_at, row.type, row.status, row.name, row.email, row.phone,
        Object.entries(row.payload).map(([key, value]) =>
          `${key}: ${Array.isArray(value) ? value.join('; ') : value}`).join(' | '),
        row.notes
      ].map(csvCell).join(','))].join('\n');
    res.writeHead(200, {
      'Cache-Control': 'no-store',
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="vierra-inquiries.csv"',
      ...SECURITY_HEADERS
    });
    res.end(`\uFEFF${csv}`);
    return;
  }

  const match = route.match(/^\/inquiries\/(\d+)$/);
  if (match && req.method === 'PATCH') {
    const body = await readJson(req);
    const status = STATUSES.includes(body.status) ? body.status : undefined;
    const notes = typeof body.notes === 'string' ? body.notes : undefined;
    if (!status && notes === undefined) throw badRequest('Provide a valid status or notes value.');
    await inquiries.update(Number(match[1]), { status, notes });
    json(res, 200, { ok: true });
    return;
  }
  if (match && req.method === 'DELETE') {
    await inquiries.remove(Number(match[1]));
    json(res, 200, { ok: true });
    return;
  }
  json(res, 404, { error: 'Not found.' });
}

export async function handleApiRequest(req, res, dependencies = { store, auth, notify }) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) return false;
  if (!allowedOrigin(req)) {
    json(res, 403, { error: 'Request origin not allowed.' });
    return true;
  }
  try {
    if (forms[url.pathname]) {
      await submitForm(req, res, url.pathname, dependencies);
      return true;
    }
    if (url.pathname.startsWith('/api/admin/')) {
      await adminRequest(req, res, url, dependencies);
      return true;
    }
    json(res, 404, { error: 'Not found.' });
    return true;
  } catch (error) {
    const status = Number(error?.status);
    if (status >= 400 && status < 500) {
      json(res, status, { error: error.message });
      return true;
    }
    console.error('[api]', req.method, url.pathname, error);
    json(res, 500, { error: 'We could not complete your request. Please try again.' });
    return true;
  }
}
