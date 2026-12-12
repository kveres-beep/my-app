// Екран «План»: фази, цілі, категорії.
import { h, icon, sheet, field, segmented, progressBar, toast, confirmSheet, tabs } from '../ui.js';
import { state, today, save, remove, saveSettings, emit, uid, get } from '../store.js';
import { sortPhases, phaseProgress, goalProgress } from '../logic.js';
import { fmtShort, fmtDayMonth, diffDays, isISODate, addDays } from '../dates.js';
import { editTask, taskRow } from '../tasks-ui.js';

export const title = 'План і цілі';

export function render(root) {
  const t = today();
  const phases = sortPhases(state.phases);
  const tab = state.ui.planTab || 'phases';
  const cur = phases.find((p) => p.start <= t && t <= p.end);
  root.append(tabs([
    { value: 'phases', label: 'Фази', count: phases.length },
    { value: 'goals', label: 'Цілі', count: state.goals.filter((g) => !g.archived).length },
  ], tab, (v) => { state.ui.planTab = v; emit(); }, 'Розділи плану'));
  if (tab === 'goals') return renderGoals(root, t, phases);
  if (cur) root.append(h('p', { class: 'small soft', style: { margin: '0 0 8px' } }, `Зараз: ${cur.title}. Натисни на фазу, щоб змінити дати чи пріоритети.`));

  root.append(h('h3', { class: 'h-sec', style: { marginTop: '4px' } }, 'Фази', h('span', { class: 'grow' }),
    h('button', { class: 'btn sm ghost', onclick: () => editPhase(null) }, icon('plus', 'sm'), 'Фаза')));

  const tl = h('div', { class: 'timeline' });
  phases.forEach((p, i) => {
    const cur = p.start <= t && t <= p.end;
    const past = p.end < t;
    const pr = phaseProgress(p, t);
    const len = diffDays(p.start, p.end) + 1;
    tl.append(h('section', {
      class: `card phase ${cur ? 'current' : ''} ${past ? 'past' : ''} ${p.kind === 'vacation' ? 'vacation' : ''}`,
      onclick: () => editPhase(p), tabindex: 0, role: 'button', 'aria-label': `Редагувати фазу ${p.title}`,
      onkeydown: (e) => { if (e.key === 'Enter') editPhase(p); },
    },
      h('div', { class: 'row' },
        h('span', { class: `tag ${p.kind === 'vacation' ? 'sky' : cur ? 'accent' : ''}` }, icon(p.kind === 'vacation' ? 'plane' : 'leaf', 'xs'), `Фаза ${i + 1}`),
        h('span', { class: 'xsmall muted grow' }, `${fmtShort(p.start)} – ${fmtShort(p.end)} · ${len} дн.`),
        cur ? h('span', { class: 'xsmall', style: { fontWeight: 650, color: 'var(--accent-strong)' } }, 'зараз') : null,
      ),
      h('h3', { class: 'h-card', style: { marginTop: '8px' } }, p.title),
      p.focus ? h('p', { class: 'small soft', style: { margin: '4px 0 0' } }, p.focus) : null,
      cur ? h('div', { class: 'mt-2' }, progressBar(pr.pct), h('div', { class: 'xsmall muted', style: { marginTop: '4px' } }, `День ${pr.day} з ${pr.total}`)) : null,
      p.priorities?.length && !past ? h('ul', null, p.priorities.map((x) => h('li', null, x))) : null,
    ));
  });

  const sem = state.settings.semesterStart;
  tl.append(h('div', { class: 'milestone', onclick: editSemester, role: 'button', tabindex: 0 },
    icon('book'),
    h('div', { class: 'grow' },
      h('div', { style: { fontWeight: 620 } }, 'Початок семестру'),
      h('div', { class: 'small muted' }, sem ? fmtDayMonth(sem) + (sem > t ? ` · через ${diffDays(t, sem)} дн.` : '') : 'Не вказано')),
    icon('edit', 'sm')));
  root.append(tl);
}

function renderGoals(root, t, phases) {
  root.append(h('h3', { class: 'h-sec', style: { marginTop: '4px' } }, 'Цілі', h('span', { class: 'grow' }),
    h('button', { class: 'btn sm ghost', onclick: manageCategories }, 'Категорії'),
    h('button', { class: 'btn sm ghost', onclick: () => editGoal(null) }, icon('plus', 'sm'), 'Ціль')));

  const cat = state.ui.goalCat || 'all';
  root.append(h('div', { class: 'chips', style: { marginBottom: '12px' } },
    h('button', { class: 'chip', 'aria-pressed': String(cat === 'all'), onclick: () => { state.ui.goalCat = 'all'; emit(); } }, 'Усі'),
    state.categories.map((c) => h('button', {
      class: 'chip', 'aria-pressed': String(cat === c.id), onclick: () => { state.ui.goalCat = c.id; emit(); },
    }, h('i', { class: 'dot', style: { background: c.color } }), c.name)),
    h('button', { class: 'chip', 'aria-pressed': String(cat === 'archived'), onclick: () => { state.ui.goalCat = 'archived'; emit(); } }, 'Архів'),
  ));

  let goals = state.goals.filter((g) => (cat === 'archived' ? g.archived : !g.archived));
  if (cat !== 'all' && cat !== 'archived') goals = goals.filter((g) => g.categoryId === cat);
  const phaseIdx = new Map(phases.map((p, i) => [p.id, i]));
  goals.sort((a, b) => (phaseIdx.get(a.phaseId) ?? 99) - (phaseIdx.get(b.phaseId) ?? 99) || (a.createdAt || 0) - (b.createdAt || 0));

  if (!goals.length) root.append(h('div', { class: 'card empty' }, icon('target'), 'Тут поки немає цілей.'));
  const list = h('div', { class: 'stack-sm' });
  for (const g of goals) {
    const c = get('categories', g.categoryId);
    const ph = get('phases', g.phaseId);
    const pr = goalProgress(state.tasks, g.id);
    list.append(h('section', { class: 'card goal', onclick: () => goalDetail(g), role: 'button', tabindex: 0 },
      h('div', { class: 'row' },
        h('i', { class: 'dot', style: { background: c?.color || 'var(--line-2)' } }),
        h('span', { class: 'grow', style: { fontWeight: 600 } }, g.title)),
      h('div', { class: 'task-meta' },
        c ? h('span', null, c.name) : null,
        ph ? h('span', null, '· ' + ph.title) : null,
        pr.total ? h('span', { style: { marginLeft: 'auto' } }, `${pr.done}/${pr.total}`) : h('span', { style: { marginLeft: 'auto' } }, 'без задач')),
      pr.total ? h('div', { class: 'goal-bar' }, progressBar(pr.pct)) : null,
    ));
  }
  root.append(list);
}

/* ---------- Фаза ---------- */
function editPhase(p) {
  const isNew = !p;
  const t = today();
  const last = sortPhases(state.phases).at(-1);
  const data = p ? { ...p } : {
    id: uid(), title: '', kind: 'normal', start: last ? addDays(last.end, 1) : t, end: addDays(last ? addDays(last.end, 1) : t, 13), focus: '', priorities: [],
  };
  sheet(isNew ? 'Нова фаза' : 'Фаза', (close) => {
    const title = h('input', { class: 'input', value: data.title, placeholder: 'Назва фази', autofocus: isNew });
    const start = h('input', { type: 'date', class: 'input', value: data.start });
    const end = h('input', { type: 'date', class: 'input', value: data.end });
    let kind = data.kind;
    const kindSel = segmented([{ value: 'normal', label: 'Звичайна' }, { value: 'vacation', label: 'Відпочинок' }], kind, (v) => { kind = v; });
    const focus = h('textarea', { class: 'textarea', value: data.focus || '', rows: 2, placeholder: 'Про що ця фаза?' });
    const pri = h('textarea', { class: 'textarea', value: (data.priorities || []).join('\n'), rows: 5, placeholder: 'Один пріоритет на рядок' });
    const err = h('p', { class: 'small', style: { color: 'var(--danger)', margin: 0 } });
    return h('div', { class: 'stack' },
      field('Назва', title),
      h('div', { class: 'grid-2' }, field('Початок', start), field('Кінець', end)),
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Тип'), kindSel,
        h('div', { class: 'hint' }, 'У фазі відпочинку застосунок не показує задач, цілей і нагадувань.')),
      field('Фокус', focus),
      field('Головні пріоритети', pri),
      err,
      h('button', {
        class: 'btn block', onclick: async () => {
          if (!title.value.trim()) { err.textContent = 'Вкажи назву.'; return; }
          if (!isISODate(start.value) || !isISODate(end.value) || end.value < start.value) { err.textContent = 'Перевір дати: кінець не може бути раніше за початок.'; return; }
          const overlap = state.phases.find((x) => x.id !== data.id && !(end.value < x.start || start.value > x.end));
          await save('phases', {
            ...data, title: title.value.trim(), start: start.value, end: end.value, kind,
            focus: focus.value.trim(), priorities: pri.value.split('\n').map((x) => x.trim()).filter(Boolean),
          });
          close();
          toast(overlap ? `Збережено. Увага: дати перетинаються з фазою «${overlap.title}».` : 'Фазу збережено.');
        },
      }, 'Зберегти'),
      !isNew ? h('button', {
        class: 'btn block quiet', onclick: async () => {
          const ok = await confirmSheet('Видалити фазу?', 'Цілі цієї фази залишаться, але без прив\'язки до неї.', { ok: 'Видалити', danger: true });
          if (!ok) return;
          await remove('phases', data.id);
          for (const g of state.goals.filter((g) => g.phaseId === data.id)) await save('goals', { ...g, phaseId: null });
          close();
        },
      }, 'Видалити фазу') : null,
    );
  });
}

function editSemester() {
  sheet('Початок семестру', (close) => {
    const d = h('input', { type: 'date', class: 'input', value: state.settings.semesterStart || '' });
    return h('div', { class: 'stack' }, field('Дата', d),
      h('button', { class: 'btn block', onclick: async () => { await saveSettings({ semesterStart: isISODate(d.value) ? d.value : null }); close(); } }, 'Зберегти'));
  });
}

/* ---------- Цілі ---------- */
function goalDetail(g) {
  const tasks = state.tasks.filter((t) => t.goalId === g.id && !t.parentId);
  const open = tasks.filter((t) => t.status !== 'done');
  const done = tasks.filter((t) => t.status === 'done');
  sheet(g.title, (close) => h('div', { class: 'stack' },
    g.description ? h('p', { class: 'soft' }, g.description) : null,
    h('div', { class: 'row' },
      h('button', { class: 'btn sm', onclick: () => { close(); setTimeout(() => editTask(null, { goalId: g.id }), 190); } }, icon('plus', 'sm'), 'Задача'),
      h('button', { class: 'btn sm secondary', onclick: () => { close(); setTimeout(() => editGoal(g), 190); } }, icon('edit', 'sm'), 'Редагувати'),
    ),
    open.length ? h('div', { class: 'card' }, h('div', { class: 'tasks' }, open.map((t) => taskRow(t, { showDate: true, compact: true })))) : h('p', { class: 'small muted' }, 'Відкритих задач немає.'),
    done.length ? h('p', { class: 'small muted' }, `Виконано: ${done.length}`) : null,
  ));
}

function editGoal(g) {
  const isNew = !g;
  const data = g ? { ...g } : { id: uid(), title: '', description: '', categoryId: state.categories[0]?.id || null, phaseId: null, archived: false };
  sheet(isNew ? 'Нова ціль' : 'Ціль', (close) => {
    const title = h('input', { class: 'input', value: data.title, placeholder: 'Чого хочеш досягти?', autofocus: isNew });
    const desc = h('textarea', { class: 'textarea', value: data.description || '', rows: 2, placeholder: 'Чому це важливо? (необов\'язково)' });
    const cat = h('select', { class: 'select' }, h('option', { value: '' }, 'Без категорії'),
      state.categories.map((c) => h('option', { value: c.id, selected: c.id === data.categoryId }, c.name)));
    const ph = h('select', { class: 'select' }, h('option', { value: '' }, 'Без фази'),
      sortPhases(state.phases).map((p) => h('option', { value: p.id, selected: p.id === data.phaseId }, p.title)));
    return h('div', { class: 'stack' },
      field('Назва', title), field('Опис', desc),
      h('div', { class: 'grid-2' }, field('Категорія', cat), field('Фаза', ph)),
      h('button', {
        class: 'btn block', onclick: async () => {
          if (!title.value.trim()) { title.focus(); return; }
          await save('goals', { ...data, title: title.value.trim(), description: desc.value.trim(), categoryId: cat.value || null, phaseId: ph.value || null });
          close(); toast('Ціль збережено.');
        },
      }, 'Зберегти'),
      !isNew ? h('button', {
        class: 'btn block quiet', onclick: async () => { await save('goals', { ...data, archived: !data.archived }); close(); toast(data.archived ? 'Повернено з архіву.' : 'Ціль в архіві.'); },
      }, data.archived ? 'Повернути з архіву' : 'В архів') : null,
      !isNew ? h('button', {
        class: 'btn block quiet', style: { color: 'var(--danger)' }, onclick: async () => {
          const ok = await confirmSheet('Видалити ціль?', 'Задачі залишаться, але без прив\'язки до цілі.', { ok: 'Видалити', danger: true });
          if (!ok) return;
          await remove('goals', data.id);
          for (const t of state.tasks.filter((t) => t.goalId === data.id)) await save('tasks', { ...t, goalId: null });
          close();
        },
      }, 'Видалити') : null,
    );
  });
}

/* ---------- Категорії ---------- */
const PALETTE = ['#4F7360', '#C07A57', '#B89A4E', '#6E6AA6', '#5D8BA8', '#B5677D', '#8A8F98', '#7A9A5B'];
function manageCategories() {
  sheet('Категорії', (close, body) => {
    const draw = () => {
      body.replaceChildren(h('div', { class: 'stack' },
        h('div', { class: 'card', style: { padding: '4px 12px' } }, state.categories.map((c) => {
          const name = h('input', { class: 'inline-input', value: c.name, style: { fontSize: '1rem' }, onchange: (e) => save('categories', { ...c, name: e.target.value.trim() || c.name }) });
          const color = h('input', { type: 'color', value: c.color, style: { width: '36px', height: '36px', border: 0, background: 'none', padding: 0 }, onchange: (e) => save('categories', { ...c, color: e.target.value }) });
          return h('div', { class: 'list-row' }, color, h('div', { class: 'grow' }, name),
            h('button', {
              class: 'icon-btn', 'aria-label': 'Видалити категорію', onclick: async () => {
                const used = state.goals.filter((g) => g.categoryId === c.id).length;
                const ok = await confirmSheet('Видалити категорію?', used ? `Цілей у ній: ${used}. Вони залишаться без категорії.` : '', { ok: 'Видалити', danger: true });
                if (!ok) return;
                await remove('categories', c.id);
                for (const g of state.goals.filter((g) => g.categoryId === c.id)) await save('goals', { ...g, categoryId: null });
                draw();
              },
            }, icon('trash', 'sm')));
        })),
        h('button', {
          class: 'btn block secondary', onclick: async () => {
            await save('categories', { id: uid(), name: 'Нова категорія', color: PALETTE[state.categories.length % PALETTE.length] });
            draw();
          },
        }, icon('plus', 'sm'), 'Додати категорію'),
        h('button', { class: 'btn block', onclick: close }, 'Готово'),
      ));
    };
    draw();
  });
}
