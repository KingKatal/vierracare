import assert from 'node:assert/strict';
import test from 'node:test';

process.env.SITE_URL = 'https://vierracare.ca';
process.env.TELEGRAM_BOT_TOKEN = 'test-bot-token';
process.env.TELEGRAM_CHAT_ID = '123456';

const { notify } = await import('../server/mailer.js?telegram-test');

test('Telegram alerts link to the protected inbox without care details', async t => {
  const originalFetch = globalThis.fetch;
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200, json: async () => ({ ok: true }) };
  };
  t.after(() => { globalThis.fetch = originalFetch; });

  await notify({
    id: 42,
    type: 'care_request',
    name: 'Private Person',
    phone: '+14035550123',
    email: 'private@example.ca',
    payload: { notes: 'Private care details' }
  });

  assert.equal(request.url, 'https://api.telegram.org/bottest-bot-token/sendMessage');
  const message = JSON.parse(request.options.body).text;
  assert.match(message, /New care request received/);
  assert.match(message, /https:\/\/vierracare\.ca\/admin#inquiry-42/);
  assert.doesNotMatch(message, /Private Person|14035550123|private@example\.ca|Private care details/);
});
