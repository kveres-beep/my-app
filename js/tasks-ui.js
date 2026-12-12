// Спільні компоненти задач: рядок, форма, дії, м'яке перенесення, розбиття на кроки.
import { h, icon, checkSvg, sheet, actionSheet, toast, field, segmented, confirmSheet, typewriter } from './ui.js';
import { state, save, get, today, completeTask, rescheduleTask, postponeTask, deleteTask, uid } from './store.js';
import { PRIORITIES, stepsOf, smallestStep, isVacation, firstNonVacationFrom, phaseFor } from './logic.js';
import { addDays, relLabel, fmtShort, nextWeekday, isISODate } from './dates.js';

/* ---------- Рядок задачі ---------- */
export function taskRow(task, { showStep = false, showDate = false, compact = false, typeKey = null, typeDelay = 0, dim = false } = {}) {
  const steps = stepsOf(state.tasks, task);
  const done = task.status === 'done';
  const goal = task.goalId ? get('goals', task.goalId) : null;
  const t = today();

  const meta = [];
  meta.push(h('span', null, h('i', { class: 'dot prio-dot' }), PRIORITIES[task.priority]?.short || ''));
  if (task.estimate) meta.push(h('span', null, icon('clock', 'xs'), `${task.estimate} хв`));
  if (showDate && task.plannedFor) meta.push(h('span', null, icon('calendar', 'xs'), relLabel(task.plannedFor, t)));
  if (task.dueDate) meta.push(h('span', { style: { color: task.dueDate < t && !done ? 'var(--clay)' : '' } }, icon('target', 'xs'), 'до ' + fmtShort(task.dueDate)));
  if (done && task.rating) meta.unshift(h('span', { class: 'rating', 'aria-label': `Оцінка ${task.rating} з 10` }, `${task.rating}/10`));
  if (task.status === 'postponed') meta.push(h('span', null, icon('pause', 'xs'), 'відкладено'));
  if (steps.length) meta.push(h('span', null, icon('split', 'xs'), `${steps.filter((s) => s.status === 'done').length}/${steps.length}`));
  if (goal && !compact) meta.push(h('span', null, icon('leaf', 'xs'), goal.title));

  const row = h('div', { class: `task prio-${task.priority} ${done ? 'done' : ''} ${dim ? 'dim' : ''}` },
    h('button', {
      class: 'check', role: 'checkbox', 'aria-checked': String(done), 'aria-label': done ? 'Позначити як невиконане' : 'Позначити виконаним',
      onclick: () => toggleDone(task),
    }, checkSvg()),
    h('div', { class: 'task-body', onclick: () => taskActions(task) },
      typeKey && !done ? typewriter(task.title, { key: typeKey, tag: 'div', cls: 'task-title', delay: typeDelay, speed: 28 }) : h('div', { class: 'task-title' }, task.title),
      h('div', { class: 'task-meta' }, meta),
      showStep && !done ? h('div', { class: 'task-step' }, icon('leaf', 'xs'), h('span', null, 'Найменший крок: ', smallestStep(state.tasks, task))) : null,
      steps.length && !compact ? h('div', { class: 'substeps', onclick: (e) => e.stopPropagation() },
        steps.map((s) => h('div', { class: `substep ${s.status === 'done' ? 'done' : ''}` },
          h('button', {
            class: 'check sm', role: 'checkbox', 'aria-checked': String(s.status === 'done'), 'aria-label': s.title,
            onclick: () => toggleStep(task, s),
          }, checkSvg()),
          h('span', null, s.title),
        ))) : null,
    ),
    h('button', { class: 'icon-btn', 'aria-label': 'Дії із задачею', onclick: () => taskActions(task) }, icon('more', 'sm')),
  );
  return row;
}

async function toggleDone(task) {
  const fresh = get('tasks', task.id) || task;
  const willBeDone = fresh.status !== 'done';
  await completeTask(fresh, willBeDone);
  if (!willBeDone) return;
  if (state.settings.rateTasks !== false) rateTask(get('tasks', task.id), { justDone: true });
  else toast(cheer(), { action: 'Скасувати', onAction: () => completeTask(get('tasks', task.id), false) });
}

/** Оцінка справи від 1 до 10 — як вона пройшла для тебе. */
export function rateTask(task, { justDone = false } = {}) {
  sheet(justDone ? cheer() : 'Оцінка справи', (close) => h('div', { class: 'stack' },
    h('p', { class: 'soft', style: { margin: 0 } }, `Як пройшла справа «${task.title}»? Оціни від 1 до 10 — це лише для тебе.`),
    h('div', { class: 'rate', role: 'group', 'aria-label': 'Оцінка від 1 до 10' },
      Array.from({ length: 10 }, (_, i) => i + 1).map((n) => h('button', {
        'aria-pressed': String(task.rating === n),
        onclick: async () => { await save('tasks', { ...get('tasks', task.id), rating: n }); close(); },
      }, String(n)))),
    h('div', { class: 'row' },
      h('button', { class: 'btn quiet grow', onclick: close }, justDone ? 'Без оцінки' : 'Закрити'),
      justDone ? h('button', { class: 'btn ghost', onclick: async () => { await completeTask(get('tasks', task.id), false); close(); } }, 'Скасувати виконання') : null),
  ));
}

async function toggleStep(parent, step) {
  const fresh = get('tasks', step.id);
  await completeTask(fresh, fresh.status !== 'done');
  const steps = stepsOf(state.tasks, parent);
  if (steps.length && steps.every((s) => s.status === 'done')) {
    toast('Усі кроки готові. Позначити задачу виконаною?', { action: 'Так', onAction: () => completeTask(get('tasks', parent.id), true) });
  }
}

const CHEERS = ['Зроблено. Це рахується.', 'Чудовий крок.', 'Готово — можна видихнути.', 'Ще один крок уперед.', 'Добре. Без поспіху далі.'];
function cheer() { return CHEERS[Math.floor(Math.random() * CHEERS.length)]; }

/* ---------- Дії із задачею ---------- */
export function taskActions(task) {
  const t = get('tasks', task.id) || task;
  const done = t.status === 'done';
  actionSheet(t.title, [
    !done && { icon: 'check', label: 'Виконано', onClick: () => toggleDone(t) },
    done && { icon: 'smile', label: t.rating ? `Оцінка: ${t.rating}/10 — змінити` : 'Оцінити від 1 до 10', onClick: () => rateTask(t) },
    done && { icon: 'arrow', label: 'Повернути в роботу', onClick: () => completeTask(t, false) },
    !done && { icon: 'heart', label: 'Не виходить…', hint: 'Знайдемо м\'який варіант', onClick: () => cantDo(t) },
    { icon: 'edit', label: 'Редагувати', onClick: () => editTask(t) },
    !done && { icon: 'calendar', label: 'Перенести', onClick: () => reschedule(t) },
    !done && { icon: 'split', label: 'Розбити на менші кроки', onClick: () => splitTask(t) },
    !done && t.status !== 'postponed' && { icon: 'pause', label: 'Відкласти без дати', onClick: () => postponeAndToast(t) },
    { icon: 'trash', label: 'Видалити', danger: true, onClick: () => confirmDelete(t) },
  ]);
}

async function postponeAndToast(t) {
  await postponeTask(t);
  toast('Відкладено. Задача чекатиме в розділі «Відкладені».');
}

async function confirmDelete(t) {
  const ok = await confirmSheet('Видалити задачу?', `«${t.title}» буде видалено разом із кроками.`, { ok: 'Видалити', danger: true });
  if (ok) { await deleteTask(t); toast('Задачу видалено.'); }
}

/* ---------- «Не виходить» — м'який сценарій ---------- */
export function cantDo(task) {
  sheet('Нічого страшного', (close) => {
    const go = (fn) => () => { close(); setTimeout(fn, 190); };
    const tomorrow = firstNonVacationFrom(state.phases, addDays(today(), 1));
    return h('div', { class: 'stack' },
      h('p', { class: 'soft' }, 'Невиконана задача — це не провал, а інформація. Що зараз допоможе найбільше?'),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'action', onclick: go(() => firstStepOnly(task)) }, icon('leaf', 'sm'),
          h('span', { class: 'grow' }, 'Зробити лише перший крок', h('small', null, '5 хвилин, і цього достатньо'))),
        h('button', { class: 'action', onclick: go(() => splitTask(task)) }, icon('split', 'sm'),
          h('span', { class: 'grow' }, 'Розбити на менші кроки', h('small', null, 'Коли задача здається завеликою'))),
        h('button', { class: 'action', onclick: go(async () => { await rescheduleTask(task, tomorrow); toast(`Перенесено на ${relLabel(tomorrow, today())}.`); }) }, icon('arrow', 'sm'),
          h('span', { class: 'grow' }, `Перенести на ${relLabel(tomorrow, today())}`)),
        h('button', { class: 'action', onclick: go(() => reschedule(task)) }, icon('calendar', 'sm'),
          h('span', { class: 'grow' }, 'Обрати інший день')),
        h('button', { class: 'action', onclick: go(() => postponeAndToast(task)) }, icon('pause', 'sm'),
          h('span', { class: 'grow' }, 'Відкласти без дати', h('small', null, 'Повернешся, коли буде ресурс'))),
      ),
    );
  });
}

function firstStepOnly(task) {
  sheet('Лише перший крок', (close) => {
    const input = h('input', { class: 'input', value: smallestStep(state.tasks, task), autofocus: true });
    return h('div', { class: 'stack' },
      h('p', { class: 'soft' }, 'Сформулюй крок, який займе до 5 хвилин. Він стане окремим пунктом цієї задачі на сьогодні.'),
      field('Перший крок', input),
      h('button', {
        class: 'btn block', onclick: async () => {
          const text = input.value.trim();
          if (!text) return;
          const steps = stepsOf(state.tasks, task);
          await save('tasks', {
            id: uid(), title: text, parentId: task.id, goalId: task.goalId, priority: task.priority, status: 'todo',
            plannedFor: today(), order: -1 - steps.length, createdAt: Date.now(),
          });
          await save('tasks', { ...get('tasks', task.id), plannedFor: today(), status: 'todo' });
          close();
          toast('Готово. Почни з цього кроку, коли захочеш.');
        },
      }, 'Зберегти крок'),
    );
  });
}

/* ---------- Розбиття на кроки ---------- */
export function splitTask(task) {
  sheet('Менші кроки', (close) => {
    const existing = stepsOf(state.tasks, task);
    const list = h('div', { class: 'stack-sm' });
    const addInput = (value = '') => {
      const inp = h('input', { class: 'input', value, placeholder: `Крок ${list.children.length + 1}` });
      list.append(inp);
      return inp;
    };
    const n = Math.max(3 - existing.length, 1);
    for (let i = 0; i < n; i++) addInput();
    return h('div', { class: 'stack' },
      h('p', { class: 'soft' }, `Розбий «${task.title}» на кроки по 5–20 хвилин. Перший має бути зовсім простим.`),
      existing.length ? h('div', { class: 'small muted' }, 'Вже є кроки: ', existing.map((s) => s.title).join(' · ')) : null,
      list,
      h('button', { class: 'btn ghost sm', onclick: () => addInput().focus() }, icon('plus', 'sm'), 'Ще крок'),
      h('button', {
        class: 'btn block', onclick: async () => {
          const titles = [...list.querySelectorAll('input')].map((i) => i.value.trim()).filter(Boolean);
          if (!titles.length) { close(); return; }
          let order = existing.length;
          for (const title of titles) {
            await save('tasks', {
              id: uid(), title, parentId: task.id, goalId: task.goalId, priority: task.priority, status: 'todo',
              plannedFor: task.plannedFor, order: order++, createdAt: Date.now(),
            });
          }
          if (task.status === 'postponed') await save('tasks', { ...get('tasks', task.id), status: 'todo' });
          close();
          toast(`Додано кроків: ${titles.length}.`);
        },
      }, 'Зберегти кроки'),
    );
  });
}

/* ---------- Перенесення ---------- */
export function reschedule(task, { title = 'Перенести на…' } = {}) {
  const t = today();
  sheet(title, (close) => {
    const pick = async (date) => {
      if (isVacation(state.phases, date)) {
        const after = firstNonVacationFrom(state.phases, date);
        const ok = await confirmSheet('Це дні відпустки',
          `Під час відпустки застосунок не ставить задач. Перенести на ${fmtShort(after)}?`, { ok: `Так, на ${fmtShort(after)}`, cancel: 'Залишити на відпустку' });
        date = ok ? after : date;
      }
      await rescheduleTask(get('tasks', task.id) || task, date);
      close();
      toast(`Заплановано: ${relLabel(date, t)}.`);
    };
    const dateInput = h('input', { type: 'date', class: 'input', value: addDays(t, 1), min: t });
    const opts = [
      { label: 'Сьогодні', date: t },
      { label: 'Завтра', date: addDays(t, 1) },
      { label: 'Післязавтра', date: addDays(t, 2) },
      { label: 'Наступного понеділка', date: nextWeekday(t, 1) },
    ];
    return h('div', { class: 'stack' },
      h('div', { class: 'sheet-actions' }, opts.map((o) => h('button', { class: 'action', onclick: () => pick(o.date) },
        icon('calendar', 'sm'), h('span', { class: 'grow' }, o.label, h('small', null, fmtShort(o.date) + (isVacation(state.phases, o.date) ? ' · відпустка' : '')))))),
      h('div', { class: 'row' }, h('div', { class: 'grow' }, dateInput),
        h('button', { class: 'btn', onclick: () => { if (isISODate(dateInput.value)) pick(dateInput.value); } }, 'Обрати')),
    );
  });
}

/* ---------- Форма задачі ---------- */
export function editTask(task = null, defaults = {}) {
  const t = today();
  const isNew = !task;
  const data = task ? { ...task } : {
    id: uid(), title: '', description: '', goalId: null, priority: 'growth', status: 'todo',
    plannedFor: t, dueDate: null, estimate: null, smallStep: '', reminderTime: null, parentId: null, ...defaults,
  };

  sheet(isNew ? 'Нова задача' : 'Редагувати задачу', (close) => {
    const title = h('input', { class: 'input', value: data.title, placeholder: 'Що хочеш зробити?', autofocus: isNew, maxlength: 200 });
    const desc = h('textarea', { class: 'textarea', value: data.description || '', placeholder: 'Деталі (необов\'язково)', rows: 2 });
    const goal = h('select', { class: 'select' },
      h('option', { value: '' }, 'Без цілі'),
      sortedGoals().map((g) => h('option', { value: g.id, selected: g.id === data.goalId }, g.title)),
    );
    let priority = data.priority;
    const prio = segmented(
      Object.entries(PRIORITIES).map(([value, p]) => ({ value, label: p.short })),
      priority, (v) => { priority = v; }, 'Пріоритет');

    const when = h('select', { class: 'select' },
      h('option', { value: 'today' }, 'Сьогодні'),
      h('option', { value: 'tomorrow' }, 'Завтра'),
      h('option', { value: 'date' }, 'Обрати дату'),
      h('option', { value: 'none' }, 'Без дати (резерв)'),
    );
    const whenDate = h('input', { type: 'date', class: 'input', value: data.plannedFor || addDays(t, 2) });
    const initialWhen = !data.plannedFor ? 'none' : data.plannedFor === t ? 'today' : data.plannedFor === addDays(t, 1) ? 'tomorrow' : 'date';
    when.value = initialWhen;
    const dateWrap = h('div', { class: initialWhen === 'date' ? '' : 'hidden' }, whenDate);
    when.addEventListener('change', () => dateWrap.classList.toggle('hidden', when.value !== 'date'));

    const due = h('input', { type: 'date', class: 'input', value: data.dueDate || '' });
    const est = h('select', { class: 'select' },
      h('option', { value: '' }, 'Не вказано'),
      [5, 10, 15, 20, 30, 45, 60, 90, 120].map((m) => h('option', { value: String(m), selected: Number(data.estimate) === m }, `${m} хв`)),
    );
    const step = h('input', { class: 'input', value: data.smallStep || '', placeholder: 'Напр.: відкрити файл і прочитати перший абзац' });
    const rem = h('input', { type: 'time', class: 'input', value: data.reminderTime || '' });

    const save_ = async () => {
      const titleV = title.value.trim();
      if (!titleV) { title.focus(); title.style.borderColor = 'var(--clay)'; return; }
      let plannedFor = null;
      if (when.value === 'today') plannedFor = t;
      else if (when.value === 'tomorrow') plannedFor = addDays(t, 1);
      else if (when.value === 'date' && isISODate(whenDate.value)) plannedFor = whenDate.value;
      const out = {
        ...data,
        title: titleV,
        description: desc.value.trim(),
        goalId: goal.value || null,
        priority,
        plannedFor,
        status: data.status === 'postponed' && plannedFor ? 'todo' : data.status,
        dueDate: isISODate(due.value) ? due.value : null,
        estimate: est.value ? Number(est.value) : null,
        smallStep: step.value.trim(),
        reminderTime: rem.value || null,
      };
      await save('tasks', out);
      // Підкроки слідують за датою батьківської задачі
      for (const s of stepsOf(state.tasks, out)) if (s.status !== 'done') await save('tasks', { ...s, plannedFor: out.plannedFor });
      close();
      if (plannedFor && isVacation(state.phases, plannedFor)) toast('Ця дата у відпустці — нагадувань не буде.');
      else toast(isNew ? 'Задачу додано.' : 'Збережено.');
    };

    return h('div', { class: 'stack' },
      field('Назва', title),
      field('Опис', desc),
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Пріоритет'), prio),
      field('Ціль', goal),
      h('div', { class: 'grid-2' }, field('Коли робити', when), field('Тривалість', est)),
      dateWrap,
      h('details', { class: 'fold' },
        h('summary', null, 'Більше параметрів', icon('chev', 'sm chev')),
        h('div', { class: 'stack' },
          field('Термін (дедлайн)', due, 'Необов\'язково. Для важливих задач з\'явиться м\'яке нагадування за 3 дні.'),
          field('Найменший перший крок', step, 'Показується, коли обрано «Мінімум енергії».'),
          field('Нагадування в день виконання', rem, 'Необов\'язково. Не спрацює в тихі години та вечірній час.'),
        ),
      ),
      h('button', { class: 'btn block', onclick: save_ }, isNew ? 'Додати' : 'Зберегти'),
      !isNew ? h('button', { class: 'btn block quiet', onclick: () => { close(); setTimeout(() => confirmDelete(data), 190); } }, 'Видалити') : null,
    );
  });
}

export function sortedGoals() {
  const t = today();
  const cur = phaseFor(state.phases, t)?.id;
  return state.goals.filter((g) => !g.archived).sort((a, b) => {
    const pa = a.phaseId === cur ? 0 : 1, pb = b.phaseId === cur ? 0 : 1;
    return pa - pb || (a.createdAt || 0) - (b.createdAt || 0);
  });
}
