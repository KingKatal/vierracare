import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const webpush = require('web-push');
const publicKey = process.env.WEB_PUSH_PUBLIC_KEY || '';
const privateKey = process.env.WEB_PUSH_PRIVATE_KEY || '';

if (Boolean(publicKey) !== Boolean(privateKey)) {
  throw new Error('WEB_PUSH_PUBLIC_KEY and WEB_PUSH_PRIVATE_KEY must be configured together.');
}

if (publicKey) {
  webpush.setVapidDetails(
    process.env.WEB_PUSH_CONTACT || 'mailto:info@vierracare.ca',
    publicKey,
    privateKey
  );
}

export const configured = Boolean(publicKey);
export { publicKey };

export async function sendNotifications(subscriptions, payload, removeSubscription) {
  if (!configured) return;

  await Promise.all(subscriptions.map(async subscription => {
    try {
      await webpush.sendNotification(subscription, JSON.stringify(payload));
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        await removeSubscription(subscription.endpoint);
        return;
      }
      console.error('[push] notification failed:', error.message);
    }
  }));
}
