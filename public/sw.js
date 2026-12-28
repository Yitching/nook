// nook's service worker: makes the web app installable, lets it open without
// a connection, and shows reminder notifications.

const CACHE = 'nook-v3';
const SHELL = '/index.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Only nook's own files. Firebase and everything else go straight to the network.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  // Pages: always try the network for the latest version, fall back to the saved copy offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(SHELL, copy));
          return response;
        })
        .catch(() => caches.match(SHELL)),
    );
    return;
  }

  // Built files have a content hash in their name, so a saved copy never goes stale.
  // Icons don't: give a changed icon a new file name.
  if (url.pathname.startsWith('/_expo/') || url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            // A page in place of a file means the file is gone. Don't keep that.
            if (response.ok && !(response.headers.get('Content-Type') || '').includes('text/html')) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});

// Reminders arrive as Firebase Cloud Messaging "data" messages; this shows them.
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (e) {
    payload = { data: { title: 'nook', body: event.data ? event.data.text() : '' } };
  }
  const data = payload.data || payload.notification || payload;
  const title = data.title || 'nook';
  const shown = self.registration.showNotification(title, {
    body: data.body || '',
    icon: '/icons/roof-192.png',
    badge: '/icons/roof-badge-96.png',
    tag: data.tag || 'nook',
    // Alert again when a newer one replaces it.
    renotify: true,
    data: { url: data.url || '/' },
  });
  // Tell any open nook page, so the test button can say it got here.
  const tell = (ok) =>
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((pages) => pages.forEach((page) => page.postMessage({ type: 'nook-push', shown: ok })));
  event.waitUntil(shown.then(() => tell(true), (e) => tell(false).then(() => Promise.reject(e))));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const w of windows) {
        if (w.url.startsWith(self.location.origin) && 'focus' in w) {
          w.navigate(target);
          return w.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
