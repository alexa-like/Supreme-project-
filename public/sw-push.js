self.addEventListener('push', function (event) {
  if (!event.data) return;
  var payload = {};
  try {
    payload = event.data.json();
  } catch (err) {
    payload = { title: 'Supreme Talented Spiritual Home', body: event.data.text() };
  }
  var title = payload.title || 'Supreme Talented Spiritual Home';
  var options = {
    body: payload.body || 'You have an update on your herbal order.',
    icon: payload.icon || '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    data: { url: payload.url || '/#track-order' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var targetUrl = (event.notification.data && event.notification.data.url) || '/#track-order';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
