// Робота з датами. Усі дати зберігаються як рядки 'YYYY-MM-DD' у локальному часі.
// Цей модуль не залежить від DOM, тож його використовує і service worker.

export const pad = (n) => String(n).padStart(2, '0');

export function iso(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISO(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function isISODate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseISO(s));
}

export function addDays(s, n) {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return iso(d);
}

/** Кількість днів від a до b (b − a). */
export function diffDays(a, b) {
  const ms = parseISO(b) - parseISO(a);
  return Math.round(ms / 86400000);
}

export function weekday(s) { return parseISO(s).getDay(); } // 0 = неділя

/** 'HH:MM' → хвилини від півночі */
export function toMin(t) {
  if (typeof t !== 'string' || !t.includes(':')) return 0;
  const [h, m] = t.split(':').map(Number);
  return ((h || 0) * 60 + (m || 0));
}

/** хвилини → 'HH:MM' (з обгортанням через північ) */
export function fromMin(m) {
  const x = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`;
}

export function nowMin(d = new Date()) { return d.getHours() * 60 + d.getMinutes(); }

/** Чи потрапляє хвилина m у вікно [start, end), враховуючи перехід через північ. */
export function inWindow(m, start, end) {
  const s = toMin(start), e = toMin(end);
  if (s === e) return false;
  return s < e ? (m >= s && m < e) : (m >= s || m < e);
}

/**
 * «Логічний» сьогоднішній день: якщо зараз раніше за dayStartsAt (наприклад 04:00),
 * вважаємо, що ще триває вчорашній день. Це важливо при пізньому режимі сну.
 */
export function logicalToday(dayStartsAt = '04:00', now = new Date()) {
  const d = new Date(now);
  if (nowMin(d) < toMin(dayStartsAt)) d.setDate(d.getDate() - 1);
  return iso(d);
}

const LOCALE = 'uk-UA';

export function fmtLong(s) {
  return parseISO(s).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function fmtShort(s) {
  return parseISO(s).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
}

export function fmtDayMonth(s) {
  return parseISO(s).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
}

/** Людяний підпис дати відносно сьогодні. */
export function relLabel(s, today) {
  const d = diffDays(today, s);
  if (d === 0) return 'сьогодні';
  if (d === 1) return 'завтра';
  if (d === -1) return 'вчора';
  if (d > 1 && d < 7) return parseISO(s).toLocaleDateString(LOCALE, { weekday: 'long' });
  return fmtShort(s);
}

export function nextWeekday(from, targetDow) {
  let d = addDays(from, 1);
  while (weekday(d) !== targetDow) d = addDays(d, 1);
  return d;
}
