/* Réseau d'abord, cache en secours : l'appli reste à jour et s'ouvre hors ligne. */
const CACHE = 'entre-nous-v19';
const SHELL = ['./', 'index.html', 'css/style.css', 'config.js', 'js/questions.js', 'js/stories.js', 'js/cards.js', 'js/api.js', 'js/app.js', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    // « no-cache » : on redemande toujours au site s'il y a du nouveau, sans attendre la mémoire du navigateur.
    fetch(e.request.url, { cache: 'no-cache' }).then((res) => {
      const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});

/* Notifications discrètes : texte neutre choisi ici (jamais de prénom, de message ni de proposition), sans son ni vibration. */
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) {}
  const body = d.tag === 'message' ? 'Tu as un nouveau message' : 'Du nouveau vous attend';
  e.waitUntil(self.registration.showNotification('Entre nous', {
    body, tag: d.tag || 'entre-nous', silent: true, renotify: false, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png'
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./');
  }));
});
