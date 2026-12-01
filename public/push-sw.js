/* Background Web Push & Notification Click Handler for SB Salon PWA */
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let payload = {
    title: 'Salon Alert',
    body: 'Aapke salon queue me naya update aaya hai.',
    tag: 'sb-salon-alert',
    url: '/',
    icon: '/app-icon.png',
  };
  try {
    const parsed = event.data.json();
    payload = { ...payload, ...parsed };
  } catch {
    try {
      payload.body = event.data.text() || payload.body;
    } catch {
      // Fallback to default message
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'Salon Alert', {
      body: payload.body,
      icon: payload.icon || '/app-icon.png',
      badge: '/pwa-192x192.png',
      tag: payload.tag || 'sb-salon-alert',
      renotify: true,
      requireInteraction: true,
      vibrate: [260, 120, 260, 120, 320],
      data: { url: payload.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          try {
            const clientUrl = new URL(client.url);
            const destUrl = new URL(targetUrl, self.location.origin);
            if (clientUrl.origin === destUrl.origin) {
              if (destUrl.search && clientUrl.search !== destUrl.search && 'navigate' in client) {
                return client.navigate(destUrl.href).then((c) => (c ? c.focus() : undefined));
              }
              return client.focus();
            }
          } catch {
            return client.focus();
          }
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
