self.addEventListener('push', event => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = {};
  }

  const url = typeof message.url === 'string' ? message.url : '/admin';
  event.waitUntil(self.registration.showNotification(message.title || 'New Vierra Care inbox item', {
    body: message.body || 'A new item is waiting in the inbox.',
    icon: '/img/favicon.png',
    badge: '/img/favicon.png',
    tag: typeof message.tag === 'string' ? message.tag : 'vierra-inbox',
    data: { url }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    let target;
    try {
      target = new URL(event.notification.data?.url || '/admin', self.location.origin);
    } catch {
      target = new URL('/admin', self.location.origin);
    }
    if (target.origin !== self.location.origin) target = new URL('/admin', self.location.origin);

    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      const current = new URL(client.url);
      if (current.origin !== self.location.origin) continue;
      if (['/admin', '/admin.html'].includes(current.pathname)) {
        client.postMessage({ type: 'open-inbox', url: target.href });
        return client.focus();
      }
      const focused = await client.navigate(target.href);
      if (focused) return focused.focus();
      return client.focus();
    }
    return self.clients.openWindow(target.href);
  })());
});
