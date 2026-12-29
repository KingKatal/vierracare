import assert from 'node:assert/strict';
import test from 'node:test';

process.env.ADMIN_USER = 'admin';
process.env.ADMIN_PASSWORD = 'a-strong-test-password';
process.env.SESSION_SECRET = 'test-secret-with-more-than-thirty-two-bytes';

const auth = await import('../server/auth.js?test');

test('signed admin sessions validate and expire', () => {
  const cookie = auth.issue().split(';')[0];
  const req = { headers: { cookie } };
  assert.equal(auth.valid(req), true);
  assert.equal(auth.valid({ headers: { cookie: `${cookie}tampered` } }), false);
  assert.match(auth.clear(), /Max-Age=0/);
});

test('admin password validation is exact', () => {
  assert.equal(auth.check('admin', 'a-strong-test-password'), true);
  assert.equal(auth.check('admin', 'incorrect'), false);
  assert.equal(auth.check('other', 'a-strong-test-password'), false);
});
