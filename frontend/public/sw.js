const CACHE_NAME = 'pray-team-static-v2.1.2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((clients) => {
        for (const client of clients) {
          client.postMessage({ type: 'SW_UPDATED', cache: CACHE_NAME });
        }
      })
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // NEVER cache private API calls or Google Apps Script endpoints
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function parsePushEventData(event) {
  let raw = {};
  try {
    if (event.data) {
      raw = event.data.json();
    }
  } catch {
    try {
      const txt = event.data ? event.data.text() : '';
      raw = txt ? JSON.parse(txt) : { data: { body: txt } };
    } catch {
      raw = {};
    }
  }
  const d = raw && typeof raw.data === 'object' ? raw.data : raw || {};
  const n = raw && typeof raw.notification === 'object' ? raw.notification : {};
  return {
    outboxId: String(d.outboxId || ''),
    notifId: String(d.notifId || ''),
    type: String(d.type || ''),
    title: String(d.title || n.title || 'Pray For Our Team'),
    body: String(d.body || n.body || 'Bạn có cập nhật mới trong Core Team.'),
    deepLinkUrl: String(d.deepLinkUrl || (raw && raw.fcmOptions && raw.fcmOptions.link) || './'),
    postId: String(d.postId || ''),
    commentId: String(d.commentId || ''),
    encouragementId: String(d.encouragementId || ''),
    focus: String(d.focus || ''),
    collapseTag: String(d.collapseTag || ''),
    createdAt: String(d.createdAt || ''),
  };
}

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      const data = parsePushEventData(event);
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const visibleClients = clientList.filter(
        (c) => c.visibilityState === 'visible' && c.focused
      );

      if (visibleClients.length > 0) {
        clientList.forEach((client) => {
          try {
            client.postMessage({
              type: 'FCM_PUSH_FOREGROUND',
              payload: data,
            });
          } catch {}
        });
        return;
      }

      const tag = data.collapseTag || data.notifId || 'pray-team-notif';
      const iconUrl = new URL('./icon-192.png', self.registration.scope).href;
      await self.registration.showNotification(data.title, {
        body: data.body,
        icon: iconUrl,
        badge: iconUrl,
        tag,
        renotify: Boolean(data.collapseTag),
        data,
      });

      try {
        if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
          await self.navigator.setAppBadge();
        }
      } catch {}
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const targetUrl = new URL(data.deepLinkUrl || './', self.registration.scope).href;

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      const scopeRoot = self.registration.scope;
      const appClient =
        clientList.find((c) => c.url && c.url.startsWith(scopeRoot) && c.focused) ||
        clientList.find((c) => c.url && c.url.startsWith(scopeRoot));

      if (appClient) {
        try {
          if (typeof appClient.focus === 'function') await appClient.focus();
        } catch {}
        try {
          appClient.postMessage({
            type: 'NOTIFICATION_DEEP_LINK',
            payload: data,
          });
          return;
        } catch {}
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      clientList.forEach((client) => {
        try {
          client.postMessage({ type: 'PUSH_SUBSCRIPTION_CHANGED' });
        } catch {}
      });
    })()
  );
});
