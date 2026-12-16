const CACHE_VERSION = 'v12';
const SHELL_CACHE = `karya-shell-${CACHE_VERSION}`;
const ASSET_CACHE = `karya-assets-${CACHE_VERSION}`;
const SHELL_FILES = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/icon-512.png'];
// Not versioned: holds the API address the page hands over, which a renewed push subscription is reported to.
const CONFIG_CACHE = 'karya-config';
const API_URL_KEY = '/__karya/api-url';
const KEEP_CACHES = [SHELL_CACHE, ASSET_CACHE, CONFIG_CACHE];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_FILES)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !KEEP_CACHES.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isHttpUrl = (value) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data?.type === 'API_URL' && isHttpUrl(event.data.url)) {
    event.waitUntil(caches.open(CONFIG_CACHE).then((cache) => cache.put(API_URL_KEY, new Response(event.data.url))));
  }
});

const NEVER_CACHE = /^\/(api|socket\.io|uploads)(\/|$)/;

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || NEVER_CACHE.test(url.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Cache.put() throws on a 206 (a Range request, e.g. from a prefetch or a resumed load) — only full responses are cacheable.
          if (response.status === 200) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || Response.error())),
    );
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            // response.ok is true for a 206 too, but Cache.put() rejects any non-200 status.
            if (response.status === 200) {
              const copy = response.clone();
              caches.open(ASSET_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.status === 200) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached || Response.error());
      return cached || network;
    }),
  );
});

const SNOOZE_ACTIONS = {
  snooze10: { choice: '10m', title: 'Snooze 10 min', again: 'in 10 minutes' },
  snooze30: { choice: '30m', title: 'Snooze 30 min', again: 'in 30 minutes' },
  snooze2h: { choice: '2h', title: 'Snooze 2 h', again: 'in 2 hours' },
  snoozeTomorrow: { choice: 'tomorrow', title: 'Until tomorrow', again: 'tomorrow' },
};

// Browsers cap a notification at 2 action buttons total, and "Open" always takes one, so an alarm gets room for
// only its single most useful snooze choice: 10 min before a daily checklist closes, 2 h on a due day. Passing a
// 3rd action isn't just ignored on every browser - some drop the whole notification rather than trim it.
const snoozeActionsFor = (choices) => {
  const wanted = Array.isArray(choices) && choices.length ? choices : ['10m', '30m'];
  return Object.entries(SNOOZE_ACTIONS)
    .filter(([, a]) => wanted.includes(a.choice))
    .sort(([, a], [, b]) => wanted.indexOf(a.choice) - wanted.indexOf(b.choice))
    .slice(0, 1)
    .map(([action, a]) => ({ action, title: a.title }));
};

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  const title = data.title || 'KaryaOS';
  const badge = typeof data.badge === 'number' ? data.badge : 0;
  const alarm = !!data.alarm;
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, {
        body: data.body || '',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: data.tag || undefined,
        renotify: !!data.tag,
        vibrate: alarm ? [600, 250, 600, 250, 600, 250, 600] : [200, 100, 200],
        silent: false,
        requireInteraction: alarm || !!data.urgent,
        timestamp: Date.now(),
        actions: alarm && data.snoozeToken ? [{ action: 'open', title: 'Open' }, ...snoozeActionsFor(data.snoozeChoices)] : [{ action: 'open', title: 'Open' }],
        data: { url: data.url || '/', apiUrl: data.apiUrl, snoozeToken: data.snoozeToken },
      }),
      self.navigator && self.navigator.setAppBadge ? (badge > 0 ? self.navigator.setAppBadge(badge) : self.navigator.clearAppBadge()).catch(() => undefined) : Promise.resolve(),
    ]),
  );
});


self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};

  const snooze = SNOOZE_ACTIONS[event.action];
  if (snooze && data.apiUrl && data.snoozeToken) {
    event.waitUntil(
      fetch(`${data.apiUrl}/checklist-alarms/snooze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: data.snoozeToken, choice: snooze.choice }),
      })
        .then((res) => {
          if (!res.ok) throw new Error('snooze failed');
          return self.registration.showNotification('Snoozed', { body: `We'll remind you again ${snooze.again}.`, icon: '/icon-192.png', tag: event.notification.tag });
        })
        .catch(() => self.registration.showNotification("Couldn't snooze", { body: 'Open the app to snooze it there instead.', icon: '/icon-192.png' })),
    );
    return;
  }

  const target = new URL(data.url || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          client.postMessage({ type: 'OPEN_URL', url: target });
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});

const storedApiUrl = () =>
  caches.open(CONFIG_CACHE).then((cache) => cache.match(API_URL_KEY)).then((res) => (res ? res.text() : null));

// The browser renewed this device's push address. The server only knows the old one, so tell it, or alerts stop
// until the app is next opened.
const renewSubscription = async (oldSub, newSub) => {
  const apiUrl = await storedApiUrl();
  if (!apiUrl || !oldSub) return;
  const fresh = newSub || (await self.registration.pushManager.subscribe(oldSub.options));
  await fetch(`${apiUrl}/notifications/push/renew`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ oldEndpoint: oldSub.endpoint, subscription: fresh.toJSON() }),
  });
};

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(renewSubscription(event.oldSubscription, event.newSubscription).catch(() => undefined));
});
