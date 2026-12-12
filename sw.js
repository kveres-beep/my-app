// Service worker «Ритму»: офлайн-кеш + фонова перевірка нагадувань (найкраща спроба).
// Реєструється як ES-модуль (Chrome 91+).
import { openDB, getAll, kvGet, kvSet } from './js/db.js';
import { remindersDue } from './js/logic.js';
import { logicalToday, nowMin, addDays } from './js/dates.js';

const VERSION = 'ritm-v1.4.0';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/ui.js', './js/db.js', './js/store.js', './js/seed.js', './js/logic.js', './js/dates.js',
  './js/tasks-ui.js', './js/notify.js', './js/backup.js',
  './js/views/today.js', './js/views/tasks.js', './js/views/plan.js', './js/views/ideas.js', './js/views/journal.js', './js/views/settings.js',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/badge-96.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Стратегія: спершу кеш, у фоні оновлюємо (stale-while-revalidate) — лише для свого origin.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const c = await caches.open(VERSION); c.put('./index.html', fresh.clone());
        return fresh;
      } catch {
        return (await caches.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req).then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    return cached || (await network) || Response.error();
  })());
});

/* ---------- Нагадування у фоні ---------- */
async function checkAndNotify() {
  const db = await openDB();
  const settings = await kvGet(db, 'settings');
  if (!settings?.notify?.system) return;
  if (self.Notification?.permission !== 'granted') return;

  // Якщо застосунок відкритий і видимий — він сам покаже нагадування
  const wins = await self.clients.matchAll({ type: 'window' });
  if (wins.some((w) => w.visibilityState === 'visible')) return;

  const [reminders, phases, tasks, days] = await Promise.all([getAll(db, 'reminders'), getAll(db, 'phases'), getAll(db, 'tasks'), getAll(db, 'days')]);
  const shown = (await kvGet(db, 'meta:shown')) || {};
  const date = logicalToday(settings.dayStartsAt);
  const day = days.find((d) => d.id === date) || {};
  // У фоні показуємо не більше одного сповіщення за раз, щоб не засипати повідомленнями
  const due = remindersDue({ reminders, settings, phases, tasks, shown, date, now: nowMin(), day }).slice(0, 1);
  for (const d of due) {
    shown[date] = [...new Set([...(shown[date] || []), d.id])];
    await self.registration.showNotification('Ритм', {
      body: d.text, tag: d.id, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png',
      silent: !!settings.notify.silent, vibrate: settings.notify.vibrate && !settings.notify.silent ? [80, 60, 80] : undefined,
      data: { hash: '#today' },
    });
  }
  // Прибираємо старі записи
  const keep = new Set(Array.from({ length: 10 }, (_, i) => addDays(date, -i)));
  for (const k of Object.keys(shown)) if (!keep.has(k)) delete shown[k];
  await kvSet(db, 'meta:shown', shown);
}

self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'ritm-reminders') event.waitUntil(checkAndNotify().catch(() => {}));
});

// Якщо колись буде push-сервер: він надсилає лише «пінг» без особистих даних,
// а текст нагадування формується локально з даних на пристрої.
self.addEventListener('push', (event) => {
  event.waitUntil(checkAndNotify().catch(() => {}));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const hash = event.notification.data?.hash || '#today';
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if ('focus' in w) { await w.focus(); w.postMessage({ type: 'navigate', hash }); return; }
    }
    await self.clients.openWindow('./' + hash);
  })());
});
