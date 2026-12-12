// Експорт / імпорт JSON із базовою валідацією.
import { COLLECTIONS } from './db.js';
import { isISODate } from './dates.js';

export function downloadJSON(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const isStr = (x) => typeof x === 'string';
const PRIOS = new Set(['important', 'growth', 'optional']);
const STATUSES = new Set(['todo', 'done', 'postponed']);

const RULES = {
  phases: (x) => isStr(x.title) && isISODate(x.start) && isISODate(x.end),
  goals: (x) => isStr(x.title),
  categories: (x) => isStr(x.name),
  tasks: (x) => isStr(x.title) && (!x.priority || PRIOS.has(x.priority)) && (!x.status || STATUSES.has(x.status)),
  routines: (x) => isStr(x.name) && Array.isArray(x.steps),
  days: (x) => isISODate(x.id),
  ideas: (x) => isStr(x.text),
  journal: (x) => isISODate(x.date),
  reminders: (x) => isStr(x.text) || isObj(x.variants),
};

/**
 * Перевіряє файл резервної копії. Повертає { ok, data, report, error }.
 * Некоректні записи відкидаються, а не ламають імпорт.
 */
export function validateBackup(raw) {
  let obj;
  try { obj = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return { ok: false, error: 'Файл не є коректним JSON.' }; }
  if (!isObj(obj)) return { ok: false, error: 'Неочікуваний формат файлу.' };
  if (obj.app !== 'ritm') return { ok: false, error: 'Це не резервна копія застосунку «Ритм».' };
  if (typeof obj.version !== 'number' || obj.version > 1) return { ok: false, error: `Непідтримувана версія копії (${obj.version}). Онови застосунок.` };
  if (!isObj(obj.settings)) return { ok: false, error: 'У копії немає налаштувань.' };

  const data = { settings: obj.settings, meta: isObj(obj.meta) ? obj.meta : {} };
  const report = [];
  let dropped = 0;
  for (const c of COLLECTIONS) {
    const arr = Array.isArray(obj[c]) ? obj[c] : [];
    const good = arr.filter((x) => isObj(x) && isStr(x.id) && x.id.length < 200 && RULES[c](x));
    dropped += arr.length - good.length;
    data[c] = good;
    report.push([c, good.length]);
  }
  return { ok: true, data, report, dropped, exportedAt: obj.exportedAt };
}

export const LABELS = {
  phases: 'Фази', goals: 'Цілі', categories: 'Категорії', tasks: 'Задачі', routines: 'Рутини',
  days: 'Дні', ideas: 'Ідеї', journal: 'Записи щоденника', reminders: 'Нагадування',
};
