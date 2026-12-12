// Екран «Щоденник»: коротка вечірня рефлексія, спогади відпустки, історія.
import { h, icon, sheet, field, toast, tabs } from '../ui.js';
import { state, today, save, remove, getDay, uid, emit } from '../store.js';
import { isVacation } from '../logic.js';
import { fmtLong, fmtShort, addDays } from '../dates.js';
import { confirmSheet } from '../ui.js';

export const title = 'Щоденник';

export const MOODS = [
  { v: 1, label: 'Важко' }, { v: 2, label: 'Так собі' }, { v: 3, label: 'Рівно' }, { v: 4, label: 'Добре' }, { v: 5, label: 'Тепло' },
];

function entryFor(date) {
  return state.journal.find((j) => j.date === date) || null;
}

export function render(root) {
  const t = today();
  const vac = isVacation(state.phases, t);
  const e = entryFor(t) || { id: uid(), date: t, mood: null, well: '', hard: '', tomorrow: '', note: '' };
  const day = getDay(t);
  const tab = state.ui.journalTab || 'entry';

  root.append(tabs([{ value: 'entry', label: 'Запис дня' }, { value: 'history', label: 'Історія днів' }], tab, (v) => { state.ui.journalTab = v; emit(); }, 'Розділи щоденника'));

  if (tab === 'history') { renderHistory(root, t); return; }

  root.append(h('p', { class: 'soft small', style: { margin: '12px 0' } },
    vac ? 'Під час відпустки — лише спогади, якщо хочеться.' : 'Кілька рядків наприкінці дня. Без оцінки дня — оцінюються лише справи.'));

  root.append(form(e, t, vac, day));
  root.append(strip(t));
  root.append(history(t));
}

function form(e, t, vac, day) {
  const persist = (patch) => save('journal', { ...e, ...entryFor(t), ...patch, date: t });
  const ta = (key, placeholder, rows = 2) => h('textarea', {
    class: 'textarea', rows, value: e[key] || '', placeholder, 'data-fid': 'j-' + key,
    onchange: (ev) => persist({ [key]: ev.target.value.trim() }),
  });

  if (vac) {
    return h('section', { class: 'card' },
      h('div', { class: 'row', style: { marginBottom: '10px' } }, icon('feather', 'sm'), h('h3', { class: 'h-card grow' }, cap(fmtLong(t)))),
      h('div', { class: 'stack' },
        field('Спогад дня', ta('note', 'Місце, смак, розмова, момент…', 5)),
      ));
  }

  const tomorrow = ta('tomorrow', 'Одна маленька річ для завтра (необов\'язково)', 1);
  return h('section', { class: 'card' },
    h('div', { class: 'row', style: { marginBottom: '10px' } }, icon('book', 'sm'),
      h('h3', { class: 'h-card grow' }, cap(fmtLong(t))),
      day.energy ? h('span', { class: 'tag' }, { min: 'мінімум енергії', normal: 'звичайна енергія', high: 'багато енергії' }[day.energy]) : null),
    h('div', { class: 'stack' },
      field('Що сьогодні було добрим?', ta('well', 'Навіть дрібниця рахується')),
      field('Що було складним?', ta('hard', 'Можна просто назвати')),
      field('На завтра', tomorrow),
      h('button', {
        class: 'btn sm secondary', style: { alignSelf: 'flex-start' }, onclick: async () => {
          const text = tomorrow.value.trim();
          if (!text) { tomorrow.focus(); return; }
          await persist({ tomorrow: text });
          await save('tasks', {
            id: uid(), title: text, description: '', goalId: null, priority: 'growth', status: 'todo',
            plannedFor: addDays(t, 1), dueDate: null, estimate: null, smallStep: '', reminderTime: null, parentId: null,
          });
          toast('Додано як задачу на завтра.');
        },
      }, icon('plus', 'sm'), 'Зробити задачею на завтра'),
      field('Вільні нотатки', ta('note', 'Усе інше…', 3)),
    ));
}

export function avgRating(date) {
  const r = state.tasks.filter((x) => x.status === 'done' && x.completedOn === date && x.rating).map((x) => x.rating);
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : null;
}

/** Середня оцінка справ за 14 днів */
function strip(t) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(t, i - 13));
  return h('section', { class: 'card mt-4' },
    h('div', { class: 'row', style: { marginBottom: '10px' } }, h('span', { class: 'small grow', style: { fontWeight: 620 } }, 'Оцінки справ за два тижні'),
      h('span', { class: 'xsmall muted' }, `${fmtShort(days[0])} – ${fmtShort(t)}`)),
    h('div', { class: 'strip', 'aria-hidden': 'true' }, days.map((d) => {
      const a = avgRating(d);
      return h('i', { class: a ? 'm' : '', style: { height: a ? `${a * 10}%` : '6%', background: a ? 'var(--accent)' : '', opacity: a ? 0.35 + a * 0.065 : 1 }, title: d });
    })),
    h('p', { class: 'xsmall muted mt-2', style: { marginBottom: 0 } }, 'Середня оцінка виконаних справ (1–10) за кожен день. Оцінюються справи, а не дні.'),
  );
}

function history(t) {
  const items = state.journal.filter((j) => j.date !== t && (j.mood || j.well || j.hard || j.note)).sort((a, b) => b.date.localeCompare(a.date));
  const memories = state.days.filter((d) => d.memory && d.id !== t && !items.some((j) => j.date === d.id));
  const all = [...items.map((j) => ({ date: j.date, j })), ...memories.map((d) => ({ date: d.id, memory: d.memory }))].sort((a, b) => b.date.localeCompare(a.date));
  const wrap = h('div', null, h('h3', { class: 'h-sec' }, 'Попередні записи'));
  if (!all.length) { wrap.append(h('div', { class: 'card empty' }, icon('feather'), 'Записи з\'являтимуться тут.')); return wrap; }
  const list = h('div', { class: 'stack-sm' });
  for (const it of all.slice(0, 60)) {
    const avg = avgRating(it.date);
    const preview = it.memory || [it.j.well, it.j.hard, it.j.note].filter(Boolean).join(' · ');
    list.append(h('section', { class: 'card entry', onclick: () => viewEntry(it), role: 'button', tabindex: 0 },
      h('div', { class: 'row' }, h('span', { class: 'grow', style: { fontWeight: 600 } }, cap(fmtLong(it.date))),
        avg ? h('span', { class: 'rating' }, avg.toFixed(1).replace('.', ',')) : null,
        isVacation(state.phases, it.date) ? h('span', { class: 'tag sky' }, icon('plane', 'xs')) : null),
      preview ? h('p', { class: 'small soft entry-preview', style: { margin: '6px 0 0' } }, preview) : null,
    ));
  }
  wrap.append(list);
  return wrap;
}

function viewEntry(it) {
  sheet(cap(fmtLong(it.date)), (close) => {
    const j = it.j;
    const block = (label, text) => text ? h('div', null, h('div', { class: 'label' }, label), h('p', { style: { whiteSpace: 'pre-wrap' } }, text)) : null;
    return h('div', { class: 'stack' },
      block('Добре', j?.well), block('Складно', j?.hard), block('На завтра', j?.tomorrow), block('Нотатки', j?.note),
      block('Спогад дня', it.memory),
      j ? h('button', {
        class: 'btn block quiet', onclick: async () => {
          if (await confirmSheet('Видалити запис?', '', { ok: 'Видалити', danger: true })) { await remove('journal', j.id); close(); }
        },
      }, 'Видалити запис') : null,
    );
  });
}

function cap(x) { return x ? x[0].toUpperCase() + x.slice(1) : x; }

/* ---------- Історія днів: що обиралось і що зроблено ---------- */
const ENERGY_LABEL = { min: 'мінімум енергії', normal: 'звичайна енергія', high: 'багато енергії' };

function dayInfo(date) {
  const d = state.days.find((x) => x.id === date) || null;
  const j = entryFor(date);
  const done = state.tasks.filter((x) => x.status === 'done' && x.completedOn === date && !x.parentId);
  let rDone = 0, rTotal = 0;
  const perRoutine = [];
  for (const r of state.routines) {
    const checks = new Set(d?.routineChecks?.[r.id] || []);
    const n = r.steps.filter((st) => checks.has(st.id)).length;
    rDone += n; rTotal += r.steps.length;
    if (n) perRoutine.push({ name: r.name, n, total: r.steps.length });
  }
  const has = !!(d && (d.energy || d.mainPriority || d.memory || d.wakeActual || rDone)) || !!j || done.length > 0;
  return { date, d, j, done, rDone, rTotal, perRoutine, has };
}

function renderHistory(root, t) {
  const dates = new Set([
    ...state.days.map((x) => x.id), ...state.journal.map((x) => x.date),
    ...state.tasks.filter((x) => x.completedOn).map((x) => x.completedOn),
  ]);
  const list = [...dates].filter((x) => x <= t).sort((a, b) => b.localeCompare(a)).map(dayInfo).filter((x) => x.has);

  root.append(h('p', { class: 'soft small', style: { margin: '12px 0' } }, 'Тут зберігається кожен день: обрана енергія, головне, виконані справи з оцінками й рутини. Застосунок пам\'ятає все сам.'));
  if (!list.length) { root.append(h('div', { class: 'card empty' }, icon('calendar'), 'Історія з\'явиться після першого дня.')); return; }

  const wrap = h('div', { class: 'stack-sm' });
  for (const it of list.slice(0, 90)) {
    const avg = avgRating(it.date);
    const ratio = it.rTotal ? it.rDone / it.rTotal : 0;
    wrap.append(h('section', { class: 'card hist-day', role: 'button', tabindex: 0, onclick: () => dayDetail(it) },
      h('div', { class: 'hist-row' },
        h('span', { class: 'grow', style: { fontWeight: 650 } }, it.date === t ? 'Сьогодні' : cap(fmtLong(it.date))),
        isVacation(state.phases, it.date) ? h('span', { class: 'tag sky' }, icon('plane', 'xs'), 'відпустка') : null),
      h('div', { class: 'hist-row xsmall muted', style: { marginTop: '4px' } },
        it.d?.energy ? h('span', null, ENERGY_LABEL[it.d.energy]) : null,
        it.d?.reduced ? h('span', null, '· полегшений день') : null,
        avg ? h('span', null, '· середня оцінка справ ' + avg.toFixed(1).replace('.', ',')) : null),
      it.d?.mainPriority ? h('p', { class: 'small', style: { margin: '8px 0 0' } }, h('span', { class: 'muted' }, 'Головне: '), it.d.mainPriority) : null,
      it.done.length ? h('ul', { class: 'hist-done' }, it.done.slice(0, 3).map((x) => h('li', null, x.title, x.rating ? h('span', { class: 'rating', style: { marginLeft: 'auto' } }, `${x.rating}`) : null)),
        it.done.length > 3 ? h('li', { style: { listStyle: 'none' } }, `і ще ${it.done.length - 3}`) : null) : null,
      it.rTotal ? h('div', { class: 'hist-row', style: { marginTop: '10px' } },
        h('span', { class: 'mini-bars', 'aria-hidden': 'true' }, Array.from({ length: 5 }, (_, i) => h('i', { class: ratio > i / 5 ? 'on' : '' }))),
        h('span', { class: 'xsmall muted' }, `рутини ${it.rDone}/${it.rTotal}`)) : null,
    ));
  }
  root.append(wrap);
}

function dayDetail(it) {
  sheet(cap(fmtLong(it.date)), () => {
    const row = (label, val) => val ? h('div', { class: 'list-row' }, h('span', { class: 'grow muted small' }, label), h('span', { class: 'small', style: { fontWeight: 600, textAlign: 'right' } }, val)) : null;
    const j = it.j;
    return h('div', { class: 'stack' },
      h('div', null,
        row('Енергія', it.d?.energy ? ENERGY_LABEL[it.d.energy] : null),
        row('Навантаження', it.d?.reduced ? 'зменшене' : null),
        row('Підйом', it.d?.wakeActual),
        row('Середня оцінка справ', avgRating(it.date) ? avgRating(it.date).toFixed(1).replace('.', ',') + ' з 10' : null)),
      it.d?.mainPriority ? h('div', null, h('div', { class: 'label' }, 'Головне на день'), h('p', null, it.d.mainPriority)) : null,
      it.done.length ? h('div', null, h('div', { class: 'label' }, `Виконано (${it.done.length})`), h('ul', { class: 'hist-done' }, it.done.map((x) => h('li', null, h('span', { class: 'grow' }, x.title), x.rating ? h('span', { class: 'rating' }, `${x.rating}/10`) : null)))) : null,
      it.perRoutine.length ? h('div', null, h('div', { class: 'label' }, 'Рутини'), it.perRoutine.map((r) => row(r.name, `${r.n} з ${r.total}`))) : null,
      j?.well ? h('div', null, h('div', { class: 'label' }, 'Добре'), h('p', null, j.well)) : null,
      j?.hard ? h('div', null, h('div', { class: 'label' }, 'Складно'), h('p', null, j.hard)) : null,
      j?.note || it.d?.memory ? h('div', null, h('div', { class: 'label' }, 'Нотатки й спогади'), h('p', { style: { whiteSpace: 'pre-wrap' } }, [j?.note, it.d?.memory].filter(Boolean).join('\n\n'))) : null,
    );
  });
}
