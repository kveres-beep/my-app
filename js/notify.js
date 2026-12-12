// Системні сповіщення Android через Notification API + service worker.
// ВАЖЛИВО: локальний код не може гарантувати доставку, коли застосунок закрито.
// Деталі й варіант із push-сервером — у README.md.

export function supported() {
  return 'Notification' in self && 'serviceWorker' in navigator;
}

export function permission() {
  return 'Notification' in self ? Notification.permission : 'unsupported';
}

export async function requestPermission() {
  if (!('Notification' in self)) return 'unsupported';
  return Notification.requestPermission();
}

export function notificationOptions(body, { tag, settings } = {}) {
  const n = settings?.notify || {};
  return {
    body,
    tag: tag || 'ritm',
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-96.png',
    silent: !!n.silent,
    vibrate: n.vibrate && !n.silent ? [80, 60, 80] : undefined,
    renotify: false,
    data: { hash: '#today' },
  };
}

export async function showSystemNotification(body, opts = {}) {
  if (permission() !== 'granted') return false;
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg) return false;
  await reg.showNotification('Ритм', notificationOptions(body, opts));
  return true;
}

/**
 * Periodic Background Sync — працює лише в Chrome на Android для встановленого PWA.
 * Браузер сам вирішує, як часто запускати (зазвичай не частіше ніж раз на кілька годин,
 * залежно від того, як часто ви відкриваєте застосунок). Це «найкраща спроба», не розклад.
 */
export async function registerPeriodicSync(reg) {
  reg = reg || await navigator.serviceWorker?.getRegistration();
  if (!reg || !('periodicSync' in reg)) return 'unsupported';
  try {
    const st = await navigator.permissions.query({ name: 'periodic-background-sync' });
    if (st.state !== 'granted') return 'denied';
    await reg.periodicSync.register('ritm-reminders', { minInterval: 60 * 60 * 1000 });
    return 'registered';
  } catch {
    return 'error';
  }
}

export async function unregisterPeriodicSync() {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg && 'periodicSync' in reg) { try { await reg.periodicSync.unregister('ritm-reminders'); } catch { /* ignore */ } }
}
