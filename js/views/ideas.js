// Екран «Ідеї»: швидкий запис, статуси, перетворення в маленьку задачу.
import { h, icon, sheet, field, segmented, toast, confirmSheet, actionSheet, tabs } from '../ui.js';
import { state, today, save, remove, emit, uid } from '../store.js';
import { isVacation } from '../logic.js';
import { fmtShort } from '../dates.js';
import { editTask } from '../tasks-ui.js';

export const title = 'Ідеї';

const STATUS = {
  spark: { label: 'Іскра', cls: 'clay' },
  growing: { label: 'Розвиваю', cls: 'accent' },
  done: { label: 'Втілено', cls: 'dusk' },
  rest: { label: 'Відпочиває', cls: '' },
};

export function render(root) {
  const t = today();
  const f = state.ui.ideaFilter || 'all';
  const counts = (k) => state.ideas.filter((i) => k === 'all' || i.status === k).length;
  root.append(tabs([['all', 'Усі'], ...Object.entries(STATUS).map(([k, v]) => [k, v.label])].map(([k, label]) => ({ value: k, label, count: counts(k) })),
    f, (v) => { state.ui.ideaFilter = v; emit(); }, 'Статус ідей'));
  const input = h('textarea', { class: 'textarea', rows: 3, placeholder: 'Запиши думку, поки вона свіжа…', 'aria-label': 'Нова ідея' });
  const add = async () => {
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    await save('ideas', { id: uid(), text, note: '', status: 'spark', createdOn: t });
    toast('Ідею збережено.');
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) add(); });

  root.append(h('section', { class: 'card', style: { marginBottom: '12px' } },
    input,
    h('div', { class: 'row mt-2' },
      h('span', { class: 'xsmall muted grow' }, 'Ідеї не мають дедлайнів. Їм можна просто бути.'),
      h('button', { class: 'btn sm', onclick: add }, icon('plus', 'sm'), 'Зберегти')),
  ));

  const list = state.ideas.filter((i) => f === 'all' || i.status === f).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  if (!list.length) {
    root.append(h('div', { class: 'card empty' }, icon('bulb'), f === 'all' ? 'Тут з\'являтимуться твої ідеї.' : 'У цьому статусі поки нічого.'));
    return;
  }
  const wrap = h('div', { class: 'stack-sm' });
  for (const idea of list) {
    const st = STATUS[idea.status] || STATUS.spark;
    wrap.append(h('section', { class: 'card idea' },
      h('div', { class: 'row', style: { marginBottom: '6px' } },
        h('span', { class: `tag ${st.cls}` }, st.label),
        h('span', { class: 'xsmall muted grow' }, idea.createdOn ? fmtShort(idea.createdOn) : ''),
        h('button', { class: 'icon-btn', 'aria-label': 'Дії з ідеєю', style: { width: '36px', height: '36px' }, onclick: () => ideaActions(idea) }, icon('more', 'sm'))),
      h('div', { class: 'idea-text' }, idea.text),
      idea.note ? h('p', { class: 'small soft mt-2', style: { whiteSpace: 'pre-wrap', marginBottom: 0 } }, idea.note) : null,
      idea.status !== 'done' && !isVacation(state.phases, t) ? h('button', {
        class: 'btn sm quiet mt-2', onclick: () => fifteen(idea),
      }, icon('clock', 'sm'), '15 хвилин над ідеєю') : null,
    ));
  }
  root.append(wrap);
}

function fifteen(idea) {
  const creative = state.goals.find((g) => g.categoryId === 'c-creative' && !g.archived);
  editTask(null, {
    title: `15 хвилин: ${idea.text.split('\n')[0].slice(0, 80)}`,
    priority: 'optional', estimate: 15, goalId: creative?.id || null, plannedFor: today(),
    smallStep: 'Відкрити нотатки й записати 3 думки про ідею',
  });
  if (idea.status === 'spark') save('ideas', { ...idea, status: 'growing' });
}

function ideaActions(idea) {
  actionSheet('Ідея', [
    { icon: 'edit', label: 'Редагувати', onClick: () => editIdea(idea) },
    ...Object.entries(STATUS).filter(([k]) => k !== idea.status).map(([k, v]) => ({ icon: 'arrow', label: `Статус: ${v.label}`, onClick: () => save('ideas', { ...idea, status: k }) })),
    { icon: 'trash', label: 'Видалити', danger: true, onClick: async () => { if (await confirmSheet('Видалити ідею?', '', { ok: 'Видалити', danger: true })) remove('ideas', idea.id); } },
  ]);
}

function editIdea(idea) {
  sheet('Ідея', (close) => {
    const text = h('textarea', { class: 'textarea', value: idea.text, rows: 4 });
    const note = h('textarea', { class: 'textarea', value: idea.note || '', rows: 4, placeholder: 'Розвиток думки, посилання, наступні кроки…' });
    let status = idea.status;
    return h('div', { class: 'stack' },
      field('Ідея', text),
      field('Нотатки', note),
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Статус'),
        segmented(Object.entries(STATUS).map(([value, v]) => ({ value, label: v.label })), status, (v) => { status = v; })),
      h('button', {
        class: 'btn block', onclick: async () => {
          if (!text.value.trim()) return;
          await save('ideas', { ...idea, text: text.value.trim(), note: note.value.trim(), status });
          close();
        },
      }, 'Зберегти'));
  });
}
