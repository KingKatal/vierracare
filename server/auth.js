// Signed-cookie admin session. Set ADMIN_PASSWORD and SESSION_SECRET in the
// GoDaddy application environment.
import crypto from 'node:crypto';

const SECRET = process.env.SESSION_SECRET || '';
if (!process.env.SESSION_SECRET) {
  console.warn('[auth] SESSION_SECRET is not set — admin sessions are disabled.');
}

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
if (!ADMIN_PASSWORD) {
  console.warn('[auth] ADMIN_PASSWORD is not set — admin sign-in is disabled.');
}
const ADMIN_USER = process.env.ADMIN_USER || 'admin';

const eq = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');

const COOKIE = 'vierra_admin';
const TTL = 1000 * 60 * 60 * 8; // 8 hours

export function check(user, pass) {
  if (!ADMIN_PASSWORD || !SECRET) return false;
  return eq(user, ADMIN_USER) & eq(pass, ADMIN_PASSWORD) ? true : false;
}

// Returns a Set-Cookie header value for a fresh session.
export function issue() {
  if (!SECRET || !ADMIN_PASSWORD) throw new Error('Admin authentication is not configured.');
  const body = Buffer.from(JSON.stringify({ u: ADMIN_USER, exp: Date.now() + TTL })).toString('base64url');
  return `${COOKIE}=${body}.${sign(body)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${TTL / 1000}; Secure`;
}
export function clear() {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0; Secure`;
}

export function valid(req) {
  const headers = req.headers;
  const cookie = typeof headers?.get === 'function' ? headers.get('cookie') : headers?.cookie;
  const raw = (cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='));
  if (!raw) return false;
  const [body, sig] = raw.slice(COOKIE.length + 1).split('.');
  if (!body || !sig || !eq(sig, sign(body))) return false;
  try {
    const session = JSON.parse(Buffer.from(body, 'base64url').toString());
    return session.u === ADMIN_USER && session.exp > Date.now();
  } catch {
    return false;
  }
}
