// Чиста логіка без DOM. Використовується застосунком і service worker.
import { diffDays, toMin, fromMin, inWindow, weekday, addDays } from './dates.js';

export const PRIORITIES = {
  important: { label: 'Важливе', short: 'Важливе', rank: 0 },
  growth: { label: 'Поступовий розвиток', short: 'Розвиток', rank: 1 },
  optional: { label: 'Необов\'язкове', short: 'За бажанням', rank: 2 },
};

export const ENERGY = {
  min: { label: 'Мінімум енергії', short: 'Мінімум', level: 1 },
  normal: { label: 'Звичайна енергія', short: 'Звичайна', level: 2 },
  high: { label: 'Багато енергії', short: 'Багато', level: 3 },
};

/* ---------- Фази ---------- */
export function sortPhases(phases) {
  return [...phases].sort((a, b) => a.start.localeCompare(b.start));
}

export function phaseFor(phases, date) {
  return sortPhases(phases).find((p) => p.start <= date && date <= p.end) || null;
}

export function isVacation(phases, date) {
  return phaseFor(phases, date)?.kind === 'vacation';
}

export function phaseProgress(phase, date) {
  const total = diffDays(phase.start, phase.end) + 1;
  const day = Math.min(total, Math.max(0, diffDays(phase.start, date) + 1));
  return { day, total, pct: day / total };
}

/** Найближчий день після дати, що не потрапляє у відпустку. */
export function firstNonVacationFrom(phases, date) {
  let d = date;
  for (let i = 0; i < 120 && isVacation(phases, d); i++) d = addDays(d, 1);
  return d;
}

/* ---------- Сон: поступовий зсув ---------- */
/**
 * Повертає орієнтир на день: час підйому й сну. Зсув відбувається плавно,
 * кроками по 15 хвилин, від currentWake до targetWake між shiftStart і shiftEnd.
 */
export function sleepTarget(sleep, date) {
  if (!sleep || !sleep.enabled) return null;
  const from = toMin(sleep.currentWake);
  let to = toMin(sleep.targetWake);
  const span = Math.max(1, diffDays(sleep.shiftStart, sleep.shiftEnd));
  const elapsed = diffDays(sleep.shiftStart, date);
  const p = Math.max(0, Math.min(1, elapsed / span));
  // Рухаємось до раннішого часу коротшим шляхом
  let delta = from - to;
  if (delta < 0) delta += 1440;
  if (delta > 720) delta -= 1440;
  const shifted = Math.round((delta * p) / 15) * 15;
  const wake = from - shifted;
  const bed = wake - Math.round((sleep.hours || 8) * 60);
  return {
    wake: fromMin(wake),
    bed: fromMin(bed),
    progress: p,
    done: p >= 1,
    started: elapsed >= 0,
    remainingMin: Math.max(0, Math.round(delta - shifted)),
  };
}

/* ---------- Задачі та енергія ---------- */
export function byPriority(a, b) {
  const r = (PRIORITIES[a.priority]?.rank ?? 9) - (PRIORITIES[b.priority]?.rank ?? 9);
  if (r) return r;
  const d = (a.dueDate || '9999').localeCompare(b.dueDate || '9999');
  if (d) return d;
  return (a.createdAt || 0) - (b.createdAt || 0);
}

export function isTop(t) { return !t.parentId; }

export function stepsOf(tasks, parent) {
  return tasks.filter((t) => t.parentId === parent.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

/** Задачі, заплановані саме на цей день (без автоматичного перенесення пропущених). */
export function tasksForDay(tasks, date) {
  return tasks.filter((t) => isTop(t) && t.status === 'todo' && t.plannedFor === date);
}

/** Пропущені задачі з минулих днів — їх НЕ переносимо автоматично, лише пропонуємо рішення. */
export function pastOpenTasks(tasks, date) {
  return tasks.filter((t) => isTop(t) && t.status === 'todo' && t.plannedFor && t.plannedFor < date).sort(byPriority);
}

/**
 * Формує план дня з урахуванням енергії.
 *  min    — лише важливе (до 2), з найменшим кроком; без заохочення додавати роботу
 *  normal — 2–3 основні задачі; необов'язкове окремо
 *  high   — основні + необов'язкові, пропозиції з резерву (але без перевантаження наступного дня)
 *  reduced — «зменшити навантаження»: лише одна задача
 */
export function shapeDay(tasks, date, energy, reduced) {
  const all = tasksForDay(tasks, date).sort(byPriority);
  const mainPool = all.filter((t) => t.priority !== 'optional');
  const optPool = all.filter((t) => t.priority === 'optional');
  let main, optional;

  if (reduced) {
    main = (mainPool.length ? mainPool : optPool).slice(0, 1);
    optional = [];
  } else if (energy === 'min') {
    const imp = mainPool.filter((t) => t.priority === 'important');
    main = (imp.length ? imp : mainPool).slice(0, imp.length ? 2 : 1);
    optional = [];
  } else if (energy === 'high') {
    main = mainPool.slice(0, 5);
    optional = optPool;
  } else {
    main = mainPool.slice(0, 3);
    optional = optPool;
  }
  const shown = new Set([...main, ...optional].map((t) => t.id));
  const hidden = all.filter((t) => !shown.has(t.id));
  const doneToday = tasks.filter((t) => isTop(t) && t.status === 'done' && t.completedOn === date);
  return { main, optional, hidden, doneToday, total: all.length };
}

/** Найменший крок для задачі: перший незавершений підкрок або поле smallStep. */
export function smallestStep(tasks, task) {
  const next = stepsOf(tasks, task).find((s) => s.status !== 'done');
  if (next) return next.title;
  if (task.smallStep) return task.smallStep;
  return 'Підготуй усе потрібне й попрацюй лише 5 хвилин. Цього достатньо.';
}

/* ---------- Нагадування ---------- */
export const TONES = {
  gentle: 'М\'який',
  neutral: 'Нейтральний',
  brief: 'Короткий',
};

export function reminderText(r, tone, ctx = {}) {
  let text = (r.variants && r.variants[tone]) || r.text || '';
  const sleep = ctx.sleep;
  text = text.replace('{bed}', sleep?.bed || '—').replace('{wake}', sleep?.wake || '—');
  if (ctx.priority) text = text.replace('{priority}', ctx.priority);
  else text = text.replace(/\s*\{priority\}/, '');
  return text;
}

/** Ефективний час нагадування в хвилинах (фіксований або від орієнтиру підйому). */
export function reminderMinute(r, sleep) {
  if (r.anchor === 'wake' && sleep) return toMin(sleep.wake) + (Number(r.offset) || 0);
  return toMin(r.time || '12:00');
}

export function matchesDay(r, date) {
  switch (r.freq) {
    case 'weekdays': { const d = weekday(date); return d >= 1 && d <= 5; }
    case 'weekly': return Array.isArray(r.days) && r.days.includes(weekday(date));
    case 'once': return r.date === date;
    case 'everyOther': return r.startDate ? (diffDays(r.startDate, date) % 2 === 0) : true;
    default: return true; // daily
  }
}

function blocked(min, settings) {
  if (settings.quiet && inWindow(min, settings.quiet.start, settings.quiet.end)) return 'quiet';
  if (settings.evening?.enabled && inWindow(min, settings.evening.start, settings.evening.end)) return 'evening';
  return null;
}

/**
 * Повертає нагадування, які вже настали сьогодні й ще не були показані.
 * Враховує: відпустку, тихі години, вечірній час для близьких, денний ліміт.
 */
export function remindersDue({ reminders, settings, phases, tasks = [], shown = {}, date, now, day = {} }) {
  if (!settings) return [];
  const n = settings.notify || {};
  if (n.respectVacation !== false && isVacation(phases, date)) return [];
  const nm = now;
  if (blocked(nm, settings)) return [];

  const shownToday = new Set(shown[date] || []);
  const cap = Math.max(0, Number(n.maxPerDay ?? 3));
  let budget = cap - shownToday.size;
  if (budget <= 0) return [];

  const sleep = sleepTarget(settings.sleep, date);
  const ctx = { sleep, priority: day.mainPriority ? `«${day.mainPriority}»` : '' };
  const due = [];

  for (const r of reminders) {
    if (!r.enabled || !matchesDay(r, date)) continue;
    if (shownToday.has(r.id)) continue;
    if (r.kind === 'sleep' && !sleep) continue;
    const m = reminderMinute(r, sleep);
    const mm = ((m % 1440) + 1440) % 1440;
    if (blocked(mm, settings)) continue;            // час нагадування в тиші — пропускаємо
    if (!timeReached(mm, nm, settings)) continue;
    due.push({ id: r.id, minute: mm, text: reminderText(r, n.tone || 'gentle', ctx) });
  }

  // Наближення важливого проєкту (автоматично, не частіше ніж раз на день для кожної задачі)
  if (n.deadlineAlerts !== false) {
    const dm = sleep ? toMin(sleep.wake) + 120 : toMin('12:00');
    const dmm = ((dm % 1440) + 1440) % 1440;
    if (!blocked(dmm, settings) && timeReached(dmm, nm, settings)) {
      const soon = tasks.filter((t) => !t.parentId && t.status === 'todo' && t.priority === 'important' && t.dueDate
        && diffDays(date, t.dueDate) >= 0 && diffDays(date, t.dueDate) <= 3);
      for (const t of soon.slice(0, 1)) {
        const id = 'deadline:' + t.id;
        if (shownToday.has(id)) continue;
        const d = diffDays(date, t.dueDate);
        const when = d === 0 ? 'сьогодні' : d === 1 ? 'завтра' : `через ${d} дні`;
        const tone = n.tone || 'gentle';
        const text = tone === 'brief' ? `Скоро: «${t.title}» (${when}).`
          : tone === 'neutral' ? `Наближається важлива задача «${t.title}» — термін ${when}.`
          : `Наближається «${t.title}» (${when}). Можна зробити один маленький крок — цього достатньо.`;
        due.push({ id, minute: dmm, text, taskId: t.id });
      }
    }
  }

  // Нагадування для конкретних задач
  for (const t of tasks) {
    if (t.status !== 'todo' || !t.reminderTime || t.plannedFor !== date) continue;
    const id = 'task:' + t.id;
    if (shownToday.has(id)) continue;
    const m = toMin(t.reminderTime);
    if (blocked(m, settings) || !timeReached(m, nm, settings)) continue;
    due.push({ id, minute: m, text: `Нагадування: «${t.title}»`, taskId: t.id });
  }

  due.sort((a, b) => a.minute - b.minute);
  return due.slice(0, Math.max(0, budget));
}

/** Чи настав час (з урахуванням того, що логічний день може тривати після півночі). */
function timeReached(m, now, settings) {
  const start = toMin(settings.dayStartsAt || '04:00');
  const rel = (x) => ((x - start) + 1440) % 1440;
  return rel(m) <= rel(now);
}

/* ---------- Цілі ---------- */
export function goalProgress(tasks, goalId) {
  const list = tasks.filter((t) => t.goalId === goalId && !t.parentId);
  const done = list.filter((t) => t.status === 'done').length;
  return { done, total: list.length, pct: list.length ? done / list.length : 0 };
}
