/**
 * sw.js — De service worker: zorgt dat de app ook zonder internet opent,
 * en laat de dagelijkse melding zien (zie onderaan).
 *
 * Werkwijze: "eerst het netwerk, anders de opgeslagen versie".
 * - Met internet haalt de app altijd de nieuwste bestanden op (en bewaart
 *   die meteen). Na een push naar GitHub heb je de nieuwe versie dus vanzelf.
 * - Zonder internet krijg je de laatst opgeslagen versie.
 * - Verzoeken naar de GitHub API (je data) gaan hier niet doorheen;
 *   die regelt js/sync.js zelf.
 *
 * Voeg je een nieuw bestand toe aan de app? Zet het dan ook in APP_FILES,
 * zodat het meteen bij de eerste keer offline beschikbaar is.
 */

const CACHE_NAME = 'todo-v1';

const APP_FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'fonts/bricolage-grotesque.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'js/app.js',
  'js/badge.js',
  'js/dates.js',
  'js/github.js',
  'js/html.js',
  'js/icons.js',
  'js/merge.js',
  'js/notifications.js',
  'js/schedule.js',
  'js/store.js',
  'js/sync.js',
  'js/theme.js',
  'js/theme-init.js',
  'js/ui.js',
  'js/views/categories.js',
  'js/views/completion-sheet.js',
  'js/views/item-detail.js',
  'js/views/item-form.js',
  'js/views/overview.js',
  'js/views/settings.js',
];

// Bij installeren: alle bestanden alvast opslaan.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting()),
  );
});

// Bij activeren: oude opslag (van een vorige CACHE_NAME) opruimen.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Alleen de bestanden van de app zelf; al het andere (zoals GitHub) gewoon doorlaten.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(networkFirst(request));
});

const NETWORK_TIMEOUT_MS = 4000; // trage verbinding? Dan na 4 seconden de opgeslagen versie

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await withTimeout(fetch(request, { cache: 'no-cache' }), NETWORK_TIMEOUT_MS);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    // Onbekende pagina zonder internet: toon de app.
    if (request.mode === 'navigate') return cache.match('./');
    throw new Error('Offline en niet opgeslagen');
  }
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Te traag')), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

/* ------------------------------------------------------------------ */
/* Meldingen                                                          */
/* ------------------------------------------------------------------ */

/**
 * Er komt een pushmelding binnen (verstuurd door de GitHub Action in todo-data).
 * De inhoud is JSON: { title, body, badge, url }.
 */
self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = { body: event.data?.text() };
  }

  const tasks = [
    self.registration.showNotification(message.title || 'Todo', {
      body: message.body || '',
      icon: 'icons/icon-192.png',
      tag: 'daily-reminder', // een nieuwe melding vervangt die van gisteren
      data: { url: message.url || './' },
    }),
  ];

  // Getal op het app-icoon bijwerken.
  if (typeof message.badge === 'number' && 'setAppBadge' in self.navigator) {
    const badge = message.badge > 0 ? self.navigator.setAppBadge(message.badge) : self.navigator.clearAppBadge();
    tasks.push(badge.catch(() => {}));
  }

  event.waitUntil(Promise.all(tasks));
});

/** Tik op de melding: open de app (of breng hem naar voren). */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || './', self.registration.scope).href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = windows.find((client) => client.url.startsWith(self.registration.scope));
    if (open) return open.focus();
    return self.clients.openWindow(url);
  })());
});
