// Головний екран «Сьогодні»: розділи Список · Розклад · Мотивація.
import { h, icon, checkSvg, ring, progressBar, toast, typewriter, tabs, sheet, field, confirmSheet } from '../ui.js';
import { state, today, getDay, updateDay, save, setMeta, emit, uid } from '../store.js';
import { phaseFor, phaseProgress, pastOpenTasks, sleepTarget, firstNonVacationFrom, byPriority, tasksForDay, reminderMinute, reminderText, matchesDay } from '../logic.js';
import { fmtLong, nowMin, inWindow, toMin, fromMin, relLabel, diffDays, fmtDayMonth, addDays } from '../dates.js';
import { taskRow, editTask, reschedule, splitTask, cantDo } from '../tasks-ui.js';

export const title = 'Сьогодні';

export function render(root) {
  const t = today();
  const phase = phaseFor(state.phases, t);
  const day = getDay(t);

  root.append(greeting(t, phase));

  if (phase?.kind === 'vacation') { root.append(vacationView(t, phase, day)); return; }

  const tab = state.ui.todayTab || 'list';
  const count = tasksForDay(state.tasks, t).length;
  root.append(tabs([
    { value: 'list', label: 'Список', count },
    { value: 'schedule', label: 'Розклад' },
    { value: 'motivation', label: 'Мотивація' },
  ], tab, (v) => { state.ui.todayTab = v; emit(); }));

  if (tab === 'schedule') return renderSchedule(root, t, day);
  if (tab === 'motivation') return renderMotivation(root, t);
  renderList(root, t, day);
}

/* ---------- Привітання ---------- */
function greeting(t, phase) {
  const hr = new Date().getHours();
  const name = state.settings.name ? `, ${state.settings.name}` : '';
  const hello = hr < 5 ? 'Тиха ніч' : hr < 12 ? 'Доброго ранку' : hr < 18 ? 'Добрий день' : 'Добрий вечір';
  const chips = [];
  if (phase) {
    const pr = phaseProgress(phase, t);
    const idx = [...state.phases].sort((a, b) => a.start.localeCompare(b.start)).findIndex((p) => p.id === phase.id) + 1;
    chips.push(h('span', { class: `tag ${phase.kind === 'vacation' ? 'sky' : 'accent'}` },
      icon(phase.kind === 'vacation' ? 'plane' : 'leaf', 'xs'), `Фаза ${idx} · день ${pr.day} з ${pr.total}`));
  }
  const sem = state.settings.semesterStart;
  if (sem && sem > t && diffDays(t, sem) <= 30) chips.push(h('span', { class: 'tag' }, icon('book', 'xs'), `Семестр через ${diffDays(t, sem)} дн.`));
  return h('div', { style: { marginBottom: '4px' } },
    typewriter(hello + name, { key: 'hello-' + t, tag: 'h2', cls: 'h-hero', speed: 45 }),
    h('div', { class: 'row wrap', style: { gap: '8px' } }, h('span', { class: 'muted small' }, cap(fmtLong(t))), chips),
  );
}

/* =========================================================
   СПИСОК — весь план на день одразу
   ========================================================= */
function renderList(root, t, day) {
  const s = state.settings;
  const now = nowMin();
  if (state.ui.nudges.length) root.append(nudges());
  if (s.evening.enabled && inWindow(now, s.evening.start, s.evening.end)) root.append(eveningCard(true));

  root.append(tasksCard(t, day));
  root.append(priorityCard(t, day));
  root.append(energyCard(t, day));

  const past = pastOpenTasks(state.tasks, t);
  if (past.length) root.append(pastCard(t, past));

  root.append(h('h3', { class: 'h-sec' }, 'Рутини'));
  root.append(routinesBlock(t, day, now));
  root.append(h('p', { class: 'footer-note' }, 'Тобі не потрібно встигнути все сьогодні.'));
}

function tasksCard(t, day) {
  const energy = day.energy || 'normal';
  const all = tasksForDay(state.tasks, t).sort(byPriority);
  const main = all.filter((x) => x.priority !== 'optional');
  const optional = all.filter((x) => x.priority === 'optional');
  const doneToday = state.tasks.filter((x) => !x.parentId && x.status === 'done' && x.completedOn === t)
    .sort((a, b) => (a.completedAt || 0) - (b.completedAt || 0));

  // Скільки задач у фокусі — залежить від енергії. Решта видно, але приглушено.
  const focusN = day.reduced ? 1 : energy === 'min' ? Math.max(1, Math.min(2, main.filter((x) => x.priority === 'important').length || 1)) : energy === 'high' ? 5 : 3;
  const focus = main.slice(0, focusN);
  const rest = main.slice(focusN);
  const light = day.reduced || energy === 'min';

  const total = all.length + doneToday.length;
  const card = h('section', { class: 'card' },
    h('div', { class: 'card-head' },
      h('h3', { class: 'h-card' }, 'Справи на сьогодні'),
      total ? h('span', { class: 'tag accent' }, `${doneToday.length} з ${total}`) : null),
    total ? h('div', { style: { marginBottom: '12px' } }, progressBar(doneToday.length / total)) : null,
  );

  if (!all.length && !doneToday.length) {
    card.append(h('div', { class: 'empty' }, icon('leaf'), 'Нічого не заплановано. Можна додати одну маленьку справу — або просто бути.'));
  }

  let n = 0;
  const row = (tk, opts = {}) => taskRow(tk, { typeKey: `task-${tk.id}-${t}`, typeDelay: 700 + (n++) * 550, ...opts });

  if (focus.length) {
    if (rest.length || optional.length) card.append(h('div', { class: 'sub-h', style: { marginTop: 0 } }, light ? 'Головне сьогодні' : 'У фокусі'));
    card.append(h('div', { class: 'tasks' }, focus.map((tk) => row(tk, { showStep: light }))));
  }
  if (rest.length) {
    card.append(h('div', { class: 'sub-h' }, light ? 'Можна відкласти без провини' : 'Також на сьогодні'));
    card.append(h('div', { class: 'tasks' }, rest.map((tk) => row(tk, { dim: light }))));
  }
  if (optional.length) {
    card.append(h('div', { class: 'sub-h' }, 'За бажанням'));
    card.append(h('div', { class: 'tasks' }, optional.map((tk) => row(tk, { dim: light }))));
  }
  if (doneToday.length) {
    card.append(h('div', { class: 'sub-h' }, 'Зроблено'));
    card.append(h('div', { class: 'tasks' }, doneToday.map((tk) => taskRow(tk))));
  }

  // Висока енергія — пропозиції з резерву
  if (energy === 'high' && !day.reduced) {
    const backlog = state.tasks.filter((x) => !x.parentId && x.status !== 'done' && !x.plannedFor).sort(byPriority).slice(0, 3);
    if (backlog.length) {
      card.append(h('div', { class: 'sub-h' }, 'З резерву, якщо захочеться'));
      card.append(h('div', null, backlog.map((b) => h('div', { class: 'list-row' },
        h('span', { class: 'grow small' }, b.title),
        h('button', { class: 'btn sm secondary', onclick: () => { save('tasks', { ...b, plannedFor: t, status: 'todo' }); toast('Додано на сьогодні.'); } }, 'Додати')))));
    }
  }

  const actions = h('div', { class: 'row wrap mt-4' });
  if (energy === 'min' && !day.reduced) {
    actions.append(h('p', { class: 'small soft', style: { margin: 0, flex: '1 1 100%' } }, 'Сьогодні не треба додавати нового. Найменшого кроку достатньо.'));
  } else {
    actions.append(h('button', { class: 'btn sm secondary', onclick: () => editTask(null, { plannedFor: t }) }, icon('plus', 'sm'), 'Справа'));
  }
  actions.append(h('div', { class: 'grow' }));
  actions.append(day.reduced
    ? h('button', { class: 'btn sm ghost', onclick: () => updateDay(t, { reduced: false }) }, 'Повернути план')
    : h('button', { class: 'btn sm quiet', onclick: () => { updateDay(t, { reduced: true }); toast('Добре. У фокусі лише одна справа.'); } }, icon('feather', 'sm'), 'Зменшити навантаження'));
  card.append(actions);
  return card;
}

function nudges() {
  return h('div', { style: { margin: '0 0 12px' } },
    state.ui.nudges.map((n) => h('div', { class: 'nudge' },
      icon('bell', 'sm'), h('p', null, n.text),
      h('button', {
        class: 'icon-btn', 'aria-label': 'Прибрати нагадування', style: { width: '32px', height: '32px', marginTop: '-4px' },
        onclick: () => { state.ui.nudges = state.ui.nudges.filter((x) => x.id !== n.id); emit(); },
      }, icon('x', 'xs')))));
}

function energyCard(t, day) {
  const opts = [['min', 1, 'Мінімум'], ['normal', 2, 'Звичайна'], ['high', 3, 'Багато']];
  const hint = {
    min: 'У фокусі лише найважливіше з найменшим кроком. Решту видно, але її можна відкласти.',
    normal: 'У фокусі 2–3 основні справи.',
    high: 'Можна взяти щось із резерву. Завтрашній день від цього не стане важчим.',
  };
  return h('section', { class: 'card' },
    h('div', { class: 'card-head', style: { marginBottom: '10px' } },
      h('h3', { class: 'h-card' }, 'Енергія'),
      day.reduced ? h('span', { class: 'tag clay' }, 'полегшений день') : null),
    h('div', { class: 'energy compact', role: 'group', 'aria-label': 'Рівень енергії' },
      opts.map(([key, lvl, label]) => h('button', { 'aria-pressed': String(day.energy === key), onclick: () => updateDay(t, { energy: key }) },
        h('span', { class: 'battery', 'data-l': String(lvl) }, h('i'), h('i'), h('i')), label))),
    day.energy ? h('p', { class: 'small soft mt-2', style: { marginBottom: 0 } }, hint[day.energy]) : null,
  );
}

function priorityCard(t, day) {
  return h('section', { class: 'card tint-accent' },
    h('div', { class: 'row', style: { marginBottom: '6px' } }, icon('target', 'sm'), h('span', { class: 'small', style: { fontWeight: 650 } }, 'Головне на сьогодні')),
    h('input', {
      class: 'inline-input', value: day.mainPriority || '', placeholder: 'Одна річ, яка зробить день добрим…',
      maxlength: 140, 'aria-label': 'Головний пріоритет дня', 'data-fid': 'priority',
      onchange: (e) => updateDay(t, { mainPriority: e.target.value.trim() }),
      onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); },
    }));
}

function pastCard(t, past) {
  return h('section', { class: 'card flat' },
    h('details', { class: 'fold', 'data-key': 'past' },
      h('summary', null, icon('clock', 'sm'), `З минулих днів: ${past.length}`, icon('chev', 'sm chev')),
      h('p', { class: 'small soft' }, 'Ці справи не переносяться самі. Обери для кожної, що з нею робити — або просто залиш.'),
      h('div', { class: 'stack-sm' }, past.slice(0, 8).map((tk) => h('div', { class: `card prio-${tk.priority}`, style: { padding: '12px' } },
        h('div', { class: 'row' }, h('i', { class: 'dot prio-dot' }), h('span', { class: 'grow', style: { fontWeight: 560 } }, tk.title),
          h('span', { class: 'xsmall muted' }, relLabel(tk.plannedFor, t))),
        h('div', { class: 'row wrap mt-2', style: { gap: '6px' } },
          h('button', { class: 'btn sm secondary', onclick: () => { save('tasks', { ...tk, plannedFor: t }); toast('На сьогодні.'); } }, 'Сьогодні'),
          h('button', { class: 'btn sm quiet', onclick: () => reschedule(tk) }, 'Інший день'),
          h('button', { class: 'btn sm quiet', onclick: () => splitTask(tk) }, 'Розбити'),
          h('button', { class: 'btn sm quiet', onclick: () => cantDo(tk) }, 'Ще…'))))),
      past.length > 8 ? h('p', { class: 'small muted mt-2' }, `І ще ${past.length - 8} — у розділі «Задачі».`) : null));
}

export function routinesBlock(t, day, now) {
  const wrap = h('div', { class: 'stack-sm' });
  const order = { morning: 0, day: 1, evening: 2 };
  const active = state.routines.filter((r) => r.active !== false).sort((a, b) => (order[a.part] ?? 3) - (order[b.part] ?? 3));
  if (!active.length) { wrap.append(h('div', { class: 'card empty' }, 'Рутин поки немає. Їх можна створити в налаштуваннях.')); return wrap; }
  const sleep = sleepTarget(state.settings.sleep, t);
  const wake = sleep ? toMin(sleep.wake) : toMin('09:00');
  const sinceWake = ((now - wake) + 1440) % 1440;
  const openPart = (sinceWake < 180 || sinceWake > 1440 - 360) ? 'morning' : (now >= toMin('19:00') || now < toMin('04:00')) ? 'evening' : 'day';

  for (const r of active) {
    const checks = new Set(day.routineChecks?.[r.id] || []);
    const doneN = r.steps.filter((st) => checks.has(st.id)).length;
    const pct = r.steps.length ? doneN / r.steps.length : 0;
    wrap.append(h('details', { class: 'card fold', open: r.part === openPart && pct < 1, 'data-key': 'routine-' + r.id },
      h('summary', { class: 'routine-head', style: { listStyle: 'none' } },
        ring(pct),
        h('div', { class: 'grow' }, h('div', { style: { fontWeight: 620 } }, r.name),
          h('div', { class: 'xsmall muted' }, pct >= 1 ? 'Готово — чудово' : `${doneN} з ${r.steps.length}`)),
        icon('chev', 'sm chev')),
      h('div', { class: 'routine-steps' }, r.steps.map((st) => {
        const on = checks.has(st.id);
        return h('button', {
          class: `routine-step ${on ? 'done' : ''}`, role: 'checkbox', 'aria-checked': String(on),
          onclick: () => {
            const next = new Set(checks);
            if (on) next.delete(st.id); else next.add(st.id);
            updateDay(t, { routineChecks: { ...(day.routineChecks || {}), [r.id]: [...next] } });
          },
        }, h('span', { class: 'check sm', 'aria-checked': String(on), style: { pointerEvents: 'none' } }, checkSvg()), h('span', null, st.text));
      }))));
  }
  wrap.append(h('p', { class: 'xsmall muted', style: { margin: '4px 4px 0' } }, 'Рутини — це опора, а не іспит. Неповна рутина теж рахується.'));
  return wrap;
}

function eveningCard(now) {
  const e = state.settings.evening;
  return h('section', { class: `card ${now ? 'tint-dusk' : 'flat'}`, style: { marginBottom: '12px' } },
    h('div', { class: 'evening-card' }, icon('heart'),
      h('div', { class: 'grow' },
        h('div', { style: { fontWeight: 620 } }, now ? e.label : `З ${e.start} — ${e.label.toLowerCase()}`),
        h('p', { class: 'small soft', style: { margin: '2px 0 0' } }, now
          ? 'Зараз нічого не потрібно встигати. Справи й нагадування зачекають до завтра.'
          : 'У цей час застосунок мовчить: без справ і нагадувань.'))));
}

/* =========================================================
   РОЗКЛАД — повний план дня з нагадуваннями
   ========================================================= */
function renderSchedule(root, t, day) {
  const s = state.settings;
  const sleep = sleepTarget(s.sleep, t);
  const now = nowMin();
  const start = toMin(s.dayStartsAt || '04:00');
  const rel = (m) => ((m - start) + 1440) % 1440;
  const shown = new Set((state.meta.shown || {})[t] || []);
  const silent = (m) => (s.quiet && inWindow(m, s.quiet.start, s.quiet.end)) ? 'тихі години'
    : (s.evening.enabled && inWindow(m, s.evening.start, s.evening.end)) ? 'вечір для близьких' : null;

  const items = [];
  if (sleep) items.push({ m: toMin(sleep.wake), kind: 'wake', title: 'Підйом', note: 'Орієнтир плавного зсуву сну' });
  const wake = sleep ? toMin(sleep.wake) : toMin('09:00');
  const routineAt = { morning: wake + 15, day: wake + 300, evening: s.evening.enabled ? toMin(s.evening.start) - 90 : toMin('20:30') };
  for (const r of state.routines.filter((x) => x.active !== false)) {
    const checks = new Set(day.routineChecks?.[r.id] || []);
    const d = r.steps.filter((st) => checks.has(st.id)).length;
    items.push({ m: routineAt[r.part] ?? wake + 120, kind: 'routine', title: r.name, note: `рутина · ${d} з ${r.steps.length}` });
  }
  for (const r of state.reminders.filter((x) => x.enabled && matchesDay(x, t))) {
    if (r.kind === 'sleep' && !sleep) continue;
    const m = ((reminderMinute(r, sleep) % 1440) + 1440) % 1440;
    const why = silent(m);
    items.push({ m, kind: 'reminder', title: reminderText(r, s.notify.tone, { sleep, priority: day.mainPriority ? `«${day.mainPriority}»` : '' }),
      note: why ? `нагадування · не спрацює (${why})` : shown.has(r.id) ? 'нагадування · показано' : 'нагадування', edit: r });
  }
  for (const tk of state.tasks.filter((x) => x.status === 'todo' && x.reminderTime && x.plannedFor === t)) {
    items.push({ m: toMin(tk.reminderTime), kind: 'reminder', title: tk.title, note: 'нагадування про справу' });
  }
  if (s.evening.enabled) items.push({ m: toMin(s.evening.start), kind: 'evening', title: s.evening.label, note: `до ${s.evening.end} · без справ і нагадувань` });
  if (sleep) items.push({ m: toMin(sleep.bed), kind: 'sleep', title: 'Сон', note: `${String(s.sleep.hours).replace('.', ',')} год до підйому` });
  // Сон завжди завершує день, навіть якщо орієнтир — після півночі
  const key = (x) => x.kind === 'sleep' ? 1e6 : rel(x.m);
  items.sort((a, b) => key(a) - key(b));

  const nowIdx = items.findIndex((x) => key(x) > rel(now));
  const list = h('div', { class: 'timeline-day' });
  items.forEach((it, i) => {
    if (i === nowIdx) list.append(h('div', { class: 'tl-item now' }, h('span', { class: 'tl-time', style: { color: 'var(--accent)' } }, fromMin(now)), h('span', { class: 'tl-dot' }), h('div', { class: 'tl-body' }, h('b', { style: { color: 'var(--accent)' } }, 'Зараз'))));
    list.append(h('div', {
      class: `tl-item kind-${it.kind} ${key(it) <= rel(now) ? 'past' : ''}`,
      onclick: it.edit ? () => { state.ui.settingsTab = 'reminders'; location.hash = '#settings'; } : null,
      style: it.edit ? { cursor: 'pointer' } : null,
    },
      h('span', { class: 'tl-time' }, fromMin(it.m)), h('span', { class: 'tl-dot' }),
      h('div', { class: 'tl-body' }, h('b', null, it.title), h('span', { class: 'xsmall muted' }, it.note))));
  });
  if (nowIdx === -1) list.append(h('div', { class: 'tl-item now' }, h('span', { class: 'tl-time', style: { color: 'var(--accent)' } }, fromMin(now)), h('span', { class: 'tl-dot' }), h('div', { class: 'tl-body' }, h('b', { style: { color: 'var(--accent)' } }, 'Зараз'))));

  root.append(h('section', { class: 'card' },
    h('div', { class: 'card-head' }, h('h3', { class: 'h-card' }, 'План дня'),
      h('button', { class: 'btn sm ghost', onclick: () => { state.ui.settingsTab = 'reminders'; location.hash = '#settings'; } }, icon('bell', 'sm'), 'Нагадування')),
    list,
    h('p', { class: 'xsmall muted', style: { margin: '4px 0 0' } }, `Не більше ${s.notify.maxPerDay} нагадувань на день. Час, прив'язаний до підйому, зсувається разом із режимом сну.`),
  ));

  if (sleep) root.append(sleepCard(t, day, sleep));
  if (s.evening.enabled && !inWindow(now, s.evening.start, s.evening.end)) root.append(h('div', { class: 'mt-4' }, eveningCard(false)));
}

function sleepCard(t, day, sleep) {
  const s = state.settings.sleep;
  let note;
  if (!sleep.started) note = `Плавний зсув почнеться ${fmtDayMonth(s.shiftStart)}.`;
  else if (sleep.done) note = 'Ціль режиму досягнуто. Тепер головне — стабільність.';
  else note = `Щодня приблизно на 10–15 хвилин раніше. До цілі ${s.targetWake} лишилось ≈ ${Math.round(sleep.remainingMin / 6) / 10} год.`;
  return h('section', { class: 'card tint-dusk mt-4' },
    h('div', { class: 'row' }, icon('moon', 'sm'), h('h3', { class: 'h-card grow' }, 'Орієнтир сну')),
    h('div', { class: 'sleep-times' },
      h('div', { class: 'sleep-time' }, h('span', { class: 'xsmall muted' }, 'Підйом сьогодні'), h('b', null, sleep.wake)),
      h('div', { class: 'sleep-time' }, h('span', { class: 'xsmall muted' }, 'Лягти спати'), h('b', null, sleep.bed))),
    progressBar(sleep.progress),
    h('p', { class: 'small soft mt-2' }, note, ' Якщо не вдалось — це нормально, просто продовжуй з наступного дня.'),
    h('div', { class: 'row mt-2' }, h('span', { class: 'small grow', style: { fontWeight: 600 } }, 'Фактичний підйом'),
      h('div', { style: { width: '130px' } }, h('input', { type: 'time', class: 'input', value: day.wakeActual || '', 'aria-label': 'Фактичний час підйому', onchange: (e) => updateDay(t, { wakeActual: e.target.value }) }))));
}

/* =========================================================
   МОТИВАЦІЯ
   ========================================================= */
const GENTLE = [
  'Маленький крок щодня — це теж рух уперед.',
  'Почати важливіше, ніж зробити ідеально.',
  'Відпочинок — частина плану, а не відступ від нього.',
  'Ти будуєш ритм, а не складаєш іспит.',
  'Кожна завершена справа — доказ, що ти можеш.',
  'Повільно — теж швидко, якщо стабільно.',
];

function renderMotivation(root, t) {
  const mine = state.meta.motivation || [];
  const pool = mine.length ? mine.map((m) => m.text) : GENTLE;
  const idx = Math.abs(diffDays('2026-01-01', t)) % pool.length;
  const quote = pool[idx];

  root.append(h('section', { class: 'card tint-accent' },
    h('div', { class: 'small', style: { fontWeight: 650 } }, mine.length ? 'Твоє «навіщо» на сьогодні' : 'Думка на сьогодні'),
    typewriter(quote, { key: 'quote-' + t + quote.length, tag: 'p', cls: 'quote', speed: 30, delay: 300 }),
  ));

  // Статистика тижня
  const week = Array.from({ length: 7 }, (_, i) => addDays(t, -i));
  const doneWeek = state.tasks.filter((x) => !x.parentId && x.status === 'done' && week.includes(x.completedOn));
  const rated = doneWeek.filter((x) => x.rating);
  const avg = rated.length ? (rated.reduce((a, x) => a + x.rating, 0) / rated.length) : null;
  const activeDays = new Set(doneWeek.map((x) => x.completedOn)).size;
  root.append(h('h3', { class: 'h-sec' }, 'Останні 7 днів'));
  root.append(h('div', { class: 'stats' },
    h('div', { class: 'stat' }, h('b', null, String(doneWeek.length)), h('span', null, 'справ зроблено')),
    h('div', { class: 'stat' }, h('b', null, avg ? avg.toFixed(1).replace('.', ',') : '—'), h('span', null, 'середня оцінка')),
    h('div', { class: 'stat' }, h('b', null, `${activeDays}/7`), h('span', null, 'днів з кроком'))));

  // Справи, що приносили найбільше
  const best = state.tasks.filter((x) => x.status === 'done' && x.rating >= 8).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0)).slice(0, 5);
  root.append(h('h3', { class: 'h-sec' }, 'Справи, що дали найбільше'));
  root.append(best.length
    ? h('section', { class: 'card' }, best.map((x) => h('div', { class: 'list-row' }, h('span', { class: 'rating' }, `${x.rating}/10`), h('span', { class: 'grow small' }, x.title), h('span', { class: 'xsmall muted' }, relLabel(x.completedOn, t)))))
    : h('div', { class: 'card empty' }, icon('smile'), 'Тут з\'являтимуться справи, які ти оціниш на 8–10.'));

  // Мої причини
  root.append(h('h3', { class: 'h-sec' }, 'Мої причини й нагадування собі', h('span', { class: 'grow' }),
    h('button', { class: 'btn sm ghost', onclick: () => editMotivation(null) }, icon('plus', 'sm'), 'Додати')));
  root.append(mine.length
    ? h('section', { class: 'card' }, mine.map((m) => h('div', { class: 'list-row clickable', onclick: () => editMotivation(m) }, h('span', { class: 'grow' }, m.text), icon('edit', 'sm'))))
    : h('div', { class: 'card empty' }, icon('heart'), 'Запиши, заради чого ти все це робиш: людей, мрії, відчуття. Вони показуватимуться тут по черзі.'));
}

function editMotivation(m) {
  sheet(m ? 'Редагувати' : 'Нова причина', (close) => {
    const input = h('textarea', { class: 'textarea', rows: 3, value: m?.text || '', placeholder: 'Напр.: Хочу почуватися бадьоро, коли прилечу до Парижа', autofocus: true });
    const list = () => [...(state.meta.motivation || [])];
    return h('div', { class: 'stack' }, field('Текст', input),
      h('button', { class: 'btn block', onclick: async () => {
        const text = input.value.trim(); if (!text) return;
        const arr = list();
        if (m) arr[arr.findIndex((x) => x.id === m.id)] = { ...m, text }; else arr.push({ id: uid(), text });
        await setMeta('motivation', arr); close(); emit();
      } }, 'Зберегти'),
      m ? h('button', { class: 'btn block quiet', onclick: async () => {
        if (!(await confirmSheet('Видалити?', '', { ok: 'Видалити', danger: true }))) return;
        await setMeta('motivation', list().filter((x) => x.id !== m.id)); close(); emit();
      } }, 'Видалити') : null);
  });
}

/* ---------- Відпустка ---------- */
function vacationView(t, phase, day) {
  const pr = phaseProgress(phase, t);
  const after = firstNonVacationFrom(state.phases, t);
  return h('div', null,
    h('section', { class: 'vacation-hero' },
      h('span', { class: 'tag sky' }, icon('plane', 'xs'), `День ${pr.day} з ${pr.total}`),
      h('h2', null, phase.title),
      h('p', { class: 'soft' }, 'Це час відпочинку. Жодних обов\'язкових справ, цілей чи нагадувань — лише ти, близька людина й місто.')),
    h('section', { class: 'card mt-4' },
      h('div', { class: 'row', style: { marginBottom: '8px' } }, icon('feather', 'sm'), h('h3', { class: 'h-card grow' }, 'Спогад дня')),
      h('textarea', { class: 'textarea', value: day.memory || '', rows: 4, 'data-fid': 'memory',
        placeholder: 'Що хочеться запам\'ятати з сьогодні? (необов\'язково)', onchange: (e) => updateDay(t, { memory: e.target.value }) }),
      h('p', { class: 'xsmall muted mt-2', style: { marginBottom: 0 } }, 'Спогади зберігаються лише на цьому пристрої.')),
    h('p', { class: 'footer-note' }, `Звичний ритм повернеться ${fmtDayMonth(after)}. А поки — відпочивай.`));
}

function cap(x) { return x ? x[0].toUpperCase() + x.slice(1) : x; }
