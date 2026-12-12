// Екран «Задачі»: усі задачі з фільтрами.
import { h, icon, tabs } from '../ui.js';
import { state, today, emit } from '../store.js';
import { byPriority, PRIORITIES } from '../logic.js';
import { taskRow, editTask } from '../tasks-ui.js';
import { relLabel } from '../dates.js';

export const title = 'Задачі';

const FILTERS = [
  { id: 'today', label: 'Сьогодні' },
  { id: 'upcoming', label: 'Заплановані' },
  { id: 'backlog', label: 'Без дати' },
  { id: 'postponed', label: 'Відкладені' },
  { id: 'done', label: 'Виконані' },
];

function filtered(f, t) {
  const top = state.tasks.filter((x) => !x.parentId);
  switch (f) {
    case 'today': return top.filter((x) => x.status === 'todo' && x.plannedFor && x.plannedFor <= t);
    case 'upcoming': return top.filter((x) => x.status === 'todo' && x.plannedFor && x.plannedFor > t);
    case 'backlog': return top.filter((x) => x.status === 'todo' && !x.plannedFor);
    case 'postponed': return top.filter((x) => x.status === 'postponed');
    case 'done': return top.filter((x) => x.status === 'done').sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    default: return top;
  }
}

export function render(root) {
  const t = today();
  const f = state.ui.taskFilter || 'today';

  root.append(tabs(FILTERS.map((x) => ({ value: x.id, label: x.label, count: filtered(x.id, t).length })), f,
    (v) => { state.ui.taskFilter = v; emit(); }, 'Фільтр задач'));

  const list = filtered(f, t);

  if (!list.length) {
    const msg = {
      today: 'На сьогодні нічого. Це теж нормально.',
      upcoming: 'Немає запланованих задач.',
      backlog: 'Резерв порожній. Сюди можна складати задачі без дати.',
      postponed: 'Нічого не відкладено.',
      done: 'Виконані задачі з\'являться тут.',
    }[f];
    root.append(h('div', { class: 'card empty' }, icon('leaf'), msg));
  } else if (f === 'upcoming') {
    // Групуємо за днями
    const groups = new Map();
    for (const x of list.sort((a, b) => a.plannedFor.localeCompare(b.plannedFor) || byPriority(a, b))) {
      if (!groups.has(x.plannedFor)) groups.set(x.plannedFor, []);
      groups.get(x.plannedFor).push(x);
    }
    for (const [date, items] of groups) {
      root.append(h('h3', { class: 'h-sec' }, relLabel(date, t)));
      root.append(h('div', { class: 'card' }, h('div', { class: 'tasks' }, items.map((x) => taskRow(x)))));
    }
  } else if (f === 'done') {
    root.append(h('div', { class: 'card' }, h('div', { class: 'tasks' }, list.slice(0, 100).map((x) => taskRow(x, { showDate: false })))));
  } else {
    // Групуємо за пріоритетом
    for (const [key, p] of Object.entries(PRIORITIES)) {
      const items = list.filter((x) => x.priority === key).sort(byPriority);
      if (!items.length) continue;
      root.append(h('h3', { class: 'h-sec' }, h('i', { class: `dot prio-dot prio-${key}` }), p.label, h('span', { class: 'grow' }), h('span', null, String(items.length))));
      root.append(h('div', { class: 'card' }, h('div', { class: 'tasks' }, items.map((x) => taskRow(x, { showDate: f === 'today' })))));
    }
  }

  if (f === 'today') {
    root.append(h('p', { class: 'small muted center mt-4' }, 'Задачі з минулих днів показані тут, але самі на сьогодні не переносяться.'));
  }

  document.body.append(h('button', {
    class: 'fab', onclick: () => editTask(null, { plannedFor: f === 'backlog' ? null : t }),
  }, icon('plus'), 'Задача'));
}
