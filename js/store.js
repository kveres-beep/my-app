// Стан застосунку в пам'яті + синхронізація з IndexedDB.
import { openDB, put, del, kvSet, replaceAll, readEverything, COLLECTIONS } from './db.js';
import { logicalToday, addDays } from './dates.js';
import { defaultSettings, seedData, uid } from './seed.js';

export { uid };

export const state = {
  settings: null,
  meta: {},
  phases: [], goals: [], categories: [], tasks: [], routines: [], days: [], ideas: [], journal: [], reminders: [],
  ui: { nudges: [], taskFilter: 'today', ideaFilter: 'all', goalCat: 'all' },
};

let db = null;
const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
let emitQueued = false;
export function emit() {
  if (emitQueued) return;
  emitQueued = true;
  // setTimeout (а не microtask), щоб фокус встиг перейти на наступне поле перед перемальовуванням
  setTimeout(() => { emitQueued = false; listeners.forEach((fn) => fn()); }, 0);
}

export async function init() {
  db = await openDB();
  let data = await readEverything(db);
  if (!data.settings) {
    const t = logicalToday('04:00');
    data = { settings: defaultSettings(t), meta: {}, ...seedData(t) };
    await replaceAll(db, data);
  }
  load(data);
  // Попросити браузер зберігати дані надійно (не очищати автоматично)
  try { if (navigator.storage?.persist) state.meta.persisted = await navigator.storage.persist(); } catch { /* ignore */ }
  return state;
}

function load(data) {
  state.settings = { ...defaultSettings(logicalToday()), ...data.settings };
  // Глибоке злиття вкладених налаштувань, щоб нові поля з'являлися після оновлень
  const def = defaultSettings(logicalToday());
  for (const k of ['evening', 'quiet', 'sleep', 'notify', 'sections']) {
    state.settings[k] = { ...def[k], ...(data.settings?.[k] || {}) };
  }
  state.meta = data.meta || {};
  for (const c of COLLECTIONS) state[c] = Array.isArray(data[c]) ? data[c] : [];
}

export function today() {
  return logicalToday(state.settings?.dayStartsAt || '04:00');
}

/* ---------- CRUD ---------- */
export async function save(coll, obj) {
  if (!obj.id) obj.id = uid();
  obj.updatedAt = Date.now();
  if (!obj.createdAt) obj.createdAt = obj.updatedAt;
  const list = state[coll];
  const i = list.findIndex((x) => x.id === obj.id);
  if (i >= 0) list[i] = obj; else list.push(obj);
  emit();
  await put(db, coll, obj);
  return obj;
}

export async function remove(coll, id) {
  state[coll] = state[coll].filter((x) => x.id !== id);
  emit();
  await del(db, coll, id);
}

export function get(coll, id) { return state[coll].find((x) => x.id === id) || null; }

export async function saveSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  emit();
  await kvSet(db, 'settings', state.settings);
}

export async function saveSettingsPart(part, patch) {
  return saveSettings({ [part]: { ...state.settings[part], ...patch } });
}

export async function setMeta(key, value) {
  state.meta[key] = value;
  await kvSet(db, 'meta:' + key, value);
}

/* ---------- День ---------- */
export function getDay(date = today()) {
  return state.days.find((d) => d.id === date) || {
    id: date, energy: null, reduced: false, mainPriority: '', routineChecks: {}, wakeActual: '', memory: '',
  };
}

export async function updateDay(date, patch) {
  const day = { ...getDay(date), ...patch };
  return save('days', day);
}

/* ---------- Задачі: зручні операції ---------- */
export async function completeTask(task, done = true) {
  const t = { ...task, status: done ? 'done' : 'todo', completedOn: done ? today() : null, completedAt: done ? Date.now() : null };
  return save('tasks', t);
}

export async function rescheduleTask(task, date) {
  return save('tasks', { ...task, status: 'todo', plannedFor: date });
}

export async function postponeTask(task) {
  return save('tasks', { ...task, status: 'postponed', plannedFor: null });
}

export async function deleteTask(task) {
  // Видаляємо й підкроки
  const kids = state.tasks.filter((t) => t.parentId === task.id);
  for (const k of kids) await remove('tasks', k.id);
  await remove('tasks', task.id);
}

/* ---------- Журнал показаних нагадувань ---------- */
export async function markShown(date, id) {
  const shown = { ...(state.meta.shown || {}) };
  shown[date] = [...new Set([...(shown[date] || []), id])];
  // Зберігаємо лише останні 10 днів
  const keep = new Set(Array.from({ length: 10 }, (_, i) => addDays(date, -i)));
  for (const k of Object.keys(shown)) if (!keep.has(k)) delete shown[k];
  await setMeta('shown', shown);
}

/* ---------- Резервні копії ---------- */
export function snapshot() {
  const out = { app: 'ritm', version: 1, exportedAt: new Date().toISOString(), settings: state.settings, meta: { ...state.meta } };
  delete out.meta.persisted;
  for (const c of COLLECTIONS) out[c] = state[c];
  return out;
}

export async function replaceWith(data) {
  await replaceAll(db, data);
  load(data);
  emit();
}

export async function resetAll() {
  const t = today();
  const data = { settings: defaultSettings(t), meta: {}, ...seedData(t) };
  await replaceWith(data);
}

