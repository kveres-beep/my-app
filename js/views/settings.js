// Екран «Налаштування».
import { h, icon, sheet, field, segmented, switchRow, toast, confirmSheet, tabs } from '../ui.js';
import { state, saveSettings, saveSettingsPart, save, remove, uid, snapshot, replaceWith, resetAll, setMeta, today, emit } from '../store.js';
import { TONES, reminderText, sleepTarget, reminderMinute } from '../logic.js';
import { fromMin, isISODate, fmtShort } from '../dates.js';
import { supported, permission, requestPermission, showSystemNotification, registerPeriodicSync, unregisterPeriodicSync } from '../notify.js';
import { downloadJSON, validateBackup, LABELS } from '../backup.js';

export const title = 'Налаштування';

const card = (titleText, ...kids) => h('section', { class: 'card' },
  titleText ? h('h3', { class: 'h-card', style: { marginBottom: '10px' } }, titleText) : null, ...kids);

const timeInput = (value, onChange) => h('input', { type: 'time', class: 'input', value: value || '', onchange: (e) => e.target.value && onChange(e.target.value) });

export function render(root) {
  const s = state.settings;
  const tab = state.ui.settingsTab || 'general';
  root.append(tabs([
    { value: 'general', label: 'Загальне' },
    { value: 'sleep', label: 'Сон і вечір' },
    { value: 'reminders', label: 'Нагадування' },
    { value: 'routines', label: 'Рутини' },
    { value: 'data', label: 'Дані' },
  ], tab, (v) => { state.ui.settingsTab = v; emit(); }, 'Розділи налаштувань'));

  if (tab === 'general') {
  // Встановлення
  if (state.ui.installPrompt) {
    root.append(h('section', { class: 'card tint-accent' },
      h('div', { class: 'row' }, icon('download'), h('div', { class: 'grow' },
        h('div', { style: { fontWeight: 620 } }, 'Встановити «Ритм» на телефон'),
        h('div', { class: 'small soft' }, 'Іконка на головному екрані, робота без інтернету.')),
        h('button', { class: 'btn sm', onclick: async () => { const p = state.ui.installPrompt; state.ui.installPrompt = null; p.prompt(); await p.userChoice; } }, 'Встановити'))));
  }

  // Профіль і вигляд
  root.append(card('Ти й вигляд',
    h('div', { class: 'stack' },
      field('Як до тебе звертатися', h('input', { class: 'input', value: s.name || '', placeholder: 'Ім\'я (необов\'язково)', onchange: (e) => saveSettings({ name: e.target.value.trim() }) })),
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Кольори'), palettePicker(s)),
      switchRow('Скляний ефект', s.glass !== false, (v) => saveSettings({ glass: v }), 'Напівпрозорі поверхні й м\'які кольорові плями світла, як в iPhone.'),
      s.palette === 'martini'
        ? h('p', { class: 'hint', style: { margin: 0 } }, '«Мартіні» — завжди темна тема.')
        : h('div', { class: 'field' }, h('span', { class: 'label' }, 'Світла чи темна'),
          segmented([{ value: 'auto', label: 'Як у системі' }, { value: 'light', label: 'Світла' }, { value: 'dark', label: 'Темна' }], s.theme, (v) => saveSettings({ theme: v }))),
      field('Новий день починається о', timeInput(s.dayStartsAt, (v) => saveSettings({ dayStartsAt: v })),
        'Поки не настав цей час, застосунок вважає, що триває вчорашній день. Зручно при пізньому сні.'),
    )));

  // Розділи
  root.append(card('Розділи',
    switchRow('Ідеї', s.sections.ideas !== false, (v) => saveSettingsPart('sections', { ideas: v })),
    switchRow('Щоденник', s.sections.journal !== false, (v) => saveSettingsPart('sections', { journal: v })),
    h('p', { class: 'xsmall muted', style: { margin: '4px 0 0' } }, 'Вимкнений розділ лише ховається — дані залишаються.'),
  ));

    root.append(card('Справи', switchRow('Пропонувати оцінку 1–10 після виконання', s.rateTasks !== false, (v) => saveSettings({ rateTasks: v }), 'Оцінюється кожна справа, а не день.')));
  }
  if (tab === 'sleep') {
  // Сон
  const sl = s.sleep;
  const target = sleepTarget(sl, today());
  root.append(card('Плавний зсув сну',
    h('div', { class: 'stack' },
      switchRow('Показувати орієнтир сну', sl.enabled, (v) => saveSettingsPart('sleep', { enabled: v })),
      h('div', { class: 'grid-2' },
        field('Підйом зараз', timeInput(sl.currentWake, (v) => saveSettingsPart('sleep', { currentWake: v }))),
        field('Бажаний підйом', timeInput(sl.targetWake, (v) => saveSettingsPart('sleep', { targetWake: v })))),
      h('div', { class: 'grid-2' },
        field('Початок зсуву', h('input', { type: 'date', class: 'input', value: sl.shiftStart, onchange: (e) => isISODate(e.target.value) && saveSettingsPart('sleep', { shiftStart: e.target.value }) })),
        field('Ціль досягти до', h('input', { type: 'date', class: 'input', value: sl.shiftEnd, onchange: (e) => isISODate(e.target.value) && saveSettingsPart('sleep', { shiftEnd: e.target.value }) }))),
      field('Тривалість сну', h('select', { class: 'select', onchange: (e) => saveSettingsPart('sleep', { hours: Number(e.target.value) }) },
        [7, 7.5, 8, 8.5, 9, 9.5].map((x) => h('option', { value: String(x), selected: Number(sl.hours) === x }, `${String(x).replace('.', ',')} год`)))),
      target ? h('p', { class: 'small soft', style: { margin: 0 } }, `Сьогодні: підйом ≈ ${target.wake}, сон ≈ ${target.bed}.`) : null,
    )));

  // Вечір
  const ev = s.evening;
  root.append(card('Вечір для близьких',
    h('div', { class: 'stack' },
      h('p', { class: 'small soft', style: { margin: 0 } }, 'У цей час застосунок не показує задач і не надсилає нагадувань. Це не перешкода продуктивності — це важлива частина життя.'),
      switchRow('Захищати вечірній час', ev.enabled, (v) => saveSettingsPart('evening', { enabled: v })),
      h('div', { class: 'grid-2' },
        field('З', timeInput(ev.start, (v) => saveSettingsPart('evening', { start: v }))),
        field('До', timeInput(ev.end, (v) => saveSettingsPart('evening', { end: v })))),
      field('Підпис', h('input', { class: 'input', value: ev.label, onchange: (e) => saveSettingsPart('evening', { label: e.target.value.trim() || 'Час для близьких' }) })),
    )));

  }
  if (tab === 'reminders') root.append(remindersCard());
  if (tab === 'routines') root.append(routinesCard());
  if (tab === 'data') root.append(dataCard());

  root.append(h('p', { class: 'xsmall muted center mt-4' }, 'Ритм · версія 1.0 · усі дані зберігаються лише на цьому пристрої. Без аналітики й відстеження.'));
}

/* ---------- Нагадування ---------- */
function remindersCard() {
  const s = state.settings;
  const n = s.notify;
  const perm = permission();
  const sleep = sleepTarget(s.sleep, today());

  const sysToggle = switchRow('Системні сповіщення Android', n.system && perm === 'granted', async (v) => {
    if (!v) { await saveSettingsPart('notify', { system: false }); unregisterPeriodicSync(); return; }
    if (!supported()) { toast('Цей браузер не підтримує сповіщення.'); return saveSettingsPart('notify', { system: false }); }
    const p = await requestPermission();
    if (p !== 'granted') { toast('Дозвіл не надано. Його можна змінити в налаштуваннях сайту в Chrome.'); return saveSettingsPart('notify', { system: false }); }
    await saveSettingsPart('notify', { system: true });
    const ps = await registerPeriodicSync();
    toast(ps === 'registered' ? 'Сповіщення ввімкнено. Фонова перевірка зареєстрована.' : 'Сповіщення ввімкнено.');
  }, perm === 'denied' ? 'Дозвіл заблоковано в браузері — увімкни його в налаштуваннях сайту.' : 'Працюють надійно, поки застосунок відкритий або нещодавно використовувався.');

  const list = h('div', null, state.reminders.map((r) => {
    const m = reminderMinute(r, sleep);
    const when = r.anchor === 'wake' ? `${fromMin(m)} (підйом + ${fmtOffset(r.offset)})` : r.time;
    const freq = { daily: 'щодня', weekdays: 'у будні', weekly: 'щотижня', once: r.date ? fmtShort(r.date) : 'одноразово', everyOther: 'через день' }[r.freq] || 'щодня';
    const input = h('input', { type: 'checkbox', role: 'switch', checked: r.enabled, 'aria-label': 'Увімкнено', onchange: (e) => save('reminders', { ...r, enabled: e.target.checked }) });
    return h('div', { class: 'list-row' },
      h('div', { class: 'grow', style: { cursor: 'pointer' }, onclick: () => editReminder(r) },
        h('div', { class: 'small', style: { fontWeight: 560, opacity: r.enabled ? 1 : 0.55 } }, reminderText(r, n.tone, { sleep, priority: '' })),
        h('div', { class: 'xsmall muted' }, `${when} · ${freq}`)),
      h('label', { class: 'switch', style: { minHeight: 'auto' } }, input));
  }));

  return card('Нагадування',
    h('div', { class: 'stack' },
      h('p', { class: 'small soft', style: { margin: 0 } }, 'Нагадування з\'являються на екрані «Сьогодні» та, якщо дозволено, як сповіщення Android. Вони мовчать у тихі години, увечері для близьких і під час відпустки.'),
      sysToggle,
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Тон формулювань'),
        segmented(Object.entries(TONES).map(([value, label]) => ({ value, label })), n.tone, (v) => saveSettingsPart('notify', { tone: v }))),
      field('Не більше нагадувань на день', h('select', { class: 'select', onchange: (e) => saveSettingsPart('notify', { maxPerDay: Number(e.target.value) }) },
        [1, 2, 3, 4, 5, 6].map((x) => h('option', { value: String(x), selected: n.maxPerDay === x }, String(x))))),
      h('div', { class: 'grid-2' },
        field('Тихі години з', timeInput(s.quiet.start, (v) => saveSettingsPart('quiet', { start: v }))),
        field('до', timeInput(s.quiet.end, (v) => saveSettingsPart('quiet', { end: v })))),
      switchRow('Без звуку', n.silent, (v) => saveSettingsPart('notify', { silent: v })),
      switchRow('Вібрація', n.vibrate, (v) => saveSettingsPart('notify', { vibrate: v })),
      switchRow('Мовчати під час відпустки', n.respectVacation !== false, (v) => saveSettingsPart('notify', { respectVacation: v })),
      switchRow('Попереджати про важливі дедлайни', n.deadlineAlerts !== false, (v) => saveSettingsPart('notify', { deadlineAlerts: v }), 'За 3 дні до терміну, не частіше одного разу на день.'),
      h('div', null, h('div', { class: 'label', style: { marginBottom: '4px' } }, 'Мої нагадування'), list),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn sm secondary', onclick: () => editReminder(null) }, icon('plus', 'sm'), 'Нагадування'),
        h('button', {
          class: 'btn sm quiet', onclick: async () => {
            if (permission() !== 'granted') {
              const p = await requestPermission();
              if (p !== 'granted') { toast('Без дозволу системні сповіщення недоступні.'); return; }
            }
            const ok = await showSystemNotification(reminderText(state.reminders[0] || { text: 'Тестове нагадування' }, n.tone, { sleep, priority: '' }), { tag: 'test', settings: s });
            toast(ok ? 'Тестове сповіщення надіслано.' : 'Не вдалося: service worker ще не готовий. Спробуй через хвилину.');
          },
        }, icon('bell', 'sm'), 'Тест'),
        h('button', { class: 'btn sm ghost', onclick: limitsInfo }, icon('info', 'sm'), 'Обмеження'),
      ),
    ));
}

function fmtOffset(m) {
  m = Number(m) || 0;
  const hh = Math.floor(m / 60), mm = m % 60;
  return hh ? (mm ? `${hh} год ${mm} хв` : `${hh} год`) : `${mm} хв`;
}

function limitsInfo() {
  sheet('Як працюють сповіщення', () => h('div', { class: 'stack small' },
    h('p', null, h('b', null, 'Поки застосунок відкритий або згорнутий нещодавно'), ' — нагадування перевіряються щохвилини й показуються надійно.'),
    h('p', null, h('b', null, 'Коли застосунок закрито'), ' — веб-застосунок не може сам «прокинутися» в точний час. Chrome на Android інколи запускає фонову перевірку (Periodic Background Sync) для встановленого PWA, але робить це рідко (раз на кілька годин або рідше) і на свій розсуд. Тому це «найкраща спроба», а не розклад.'),
    h('p', null, h('b', null, 'Для гарантованої доставки'), ' потрібен невеликий push-сервер (Web Push), який надсилатиме сповіщення в потрібний час. У README описано мінімальний варіант. Зараз застосунок навмисно працює без сервера, щоб дані не залишали пристрій.'),
    h('p', null, h('b', null, 'Звук'), ': браузер не дозволяє PWA обирати власний звук сповіщення. Можна лише ввімкнути режим без звуку або вібрацію. Звук сповіщень Chrome налаштовується в Android: Налаштування → Програми → Chrome → Сповіщення.'),
    h('p', null, h('b', null, 'Samsung'), ': щоб Android не обмежував фонову роботу, у Налаштуваннях → Акумулятор → Обмеження фонового використання додай Chrome до «Ніколи не присипляти».'),
    h('p', { class: 'muted' }, 'Стан фонової перевірки: ', 'periodicSync' in (ServiceWorkerRegistration.prototype) ? 'підтримується цим браузером' : 'не підтримується цим браузером', '.'),
  ));
}

function editReminder(r) {
  const isNew = !r;
  const data = r ? { ...r } : { id: uid(), kind: 'custom', text: '', variants: null, enabled: true, freq: 'daily', anchor: 'clock', time: '12:00', offset: 60, days: [1, 3, 5] };
  const tone = state.settings.notify.tone;
  sheet(isNew ? 'Нове нагадування' : 'Нагадування', (close) => {
    const text = h('textarea', { class: 'textarea', rows: 2, value: data.variants ? data.variants[tone] : data.text, placeholder: 'Напр.: Час попити води й потягнутися' });
    let anchor = data.anchor || 'clock';
    const time = h('input', { type: 'time', class: 'input', value: data.time || '12:00' });
    const offset = h('select', { class: 'select' }, [15, 30, 60, 90, 120, 180, 240, 300, 360, 480, 600].map((m) => h('option', { value: String(m), selected: Number(data.offset) === m }, '+ ' + fmtOffset(m))));
    const timeWrap = h('div', { class: anchor === 'clock' ? '' : 'hidden' }, field('Час', time));
    const offWrap = h('div', { class: anchor === 'wake' ? '' : 'hidden' }, field('Після орієнтиру підйому', offset, 'Час зсуватиметься разом із режимом сну.'));
    const anchorSel = segmented([{ value: 'clock', label: 'Точний час' }, { value: 'wake', label: 'Від підйому' }], anchor, (v) => {
      anchor = v; timeWrap.classList.toggle('hidden', v !== 'clock'); offWrap.classList.toggle('hidden', v !== 'wake');
    });
    const freq = h('select', { class: 'select' },
      [['daily', 'Щодня'], ['weekdays', 'У будні'], ['everyOther', 'Через день'], ['weekly', 'Обрані дні тижня'], ['once', 'Один раз']].map(([v, l]) => h('option', { value: v, selected: data.freq === v }, l)));
    const DOW = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const days = new Set(data.days || []);
    const daysWrap = h('div', { class: `chips ${data.freq === 'weekly' ? '' : 'hidden'}` }, [1, 2, 3, 4, 5, 6, 0].map((d) => {
      const b = h('button', { class: 'chip', type: 'button', 'aria-pressed': String(days.has(d)), onclick: () => { days.has(d) ? days.delete(d) : days.add(d); b.setAttribute('aria-pressed', String(days.has(d))); } }, DOW[d]);
      return b;
    }));
    const onceDate = h('input', { type: 'date', class: 'input', value: data.date || today() });
    const onceWrap = h('div', { class: data.freq === 'once' ? '' : 'hidden' }, field('Дата', onceDate));
    freq.addEventListener('change', () => { daysWrap.classList.toggle('hidden', freq.value !== 'weekly'); onceWrap.classList.toggle('hidden', freq.value !== 'once'); });

    return h('div', { class: 'stack' },
      field('Текст', text, data.variants ? 'Якщо змінити текст, він більше не підлаштовуватиметься під тон. Можна вставляти {bed} і {wake} — орієнтири сну.' : 'Можна вставляти {bed} і {wake} — орієнтири сну на сьогодні.'),
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Коли'), anchorSel),
      timeWrap, offWrap,
      field('Частота', freq), daysWrap, onceWrap,
      h('button', {
        class: 'btn block', onclick: async () => {
          const v = text.value.trim();
          if (!v) { text.focus(); return; }
          const out = { ...data, anchor, time: time.value || '12:00', offset: Number(offset.value), freq: freq.value, days: [...days], date: freq.value === 'once' ? onceDate.value : null };
          const original = data.variants ? data.variants[tone] : data.text;
          if (v !== original) { out.text = v; out.variants = null; }
          await save('reminders', out);
          close(); toast('Нагадування збережено.');
        },
      }, 'Зберегти'),
      !isNew ? h('button', { class: 'btn block quiet', onclick: async () => { if (await confirmSheet('Видалити нагадування?', '', { ok: 'Видалити', danger: true })) { await remove('reminders', data.id); close(); } } }, 'Видалити') : null,
    );
  });
}

/* ---------- Рутини ---------- */
const PARTS = { morning: 'Ранок', day: 'День', evening: 'Вечір', any: 'Будь-коли' };

function routinesCard() {
  return card('Рутини',
    h('div', null, state.routines.map((r) => h('div', { class: 'list-row clickable', onclick: () => editRoutine(r) },
      h('div', { class: 'grow' },
        h('div', { style: { fontWeight: 580, opacity: r.active === false ? 0.5 : 1 } }, r.name),
        h('div', { class: 'xsmall muted' }, `${PARTS[r.part] || ''} · ${r.steps.length} кроків${r.active === false ? ' · вимкнено' : ''}`)),
      icon('edit', 'sm')))),
    h('button', { class: 'btn sm secondary mt-2', onclick: () => editRoutine(null) }, icon('plus', 'sm'), 'Рутина'),
  );
}

function editRoutine(r) {
  const isNew = !r;
  const data = r ? { ...r, steps: [...r.steps] } : { id: uid(), name: '', part: 'any', active: true, steps: [] };
  sheet(isNew ? 'Нова рутина' : 'Рутина', (close) => {
    const name = h('input', { class: 'input', value: data.name, placeholder: 'Назва', autofocus: isNew });
    let part = data.part;
    const steps = h('textarea', { class: 'textarea', rows: 6, value: data.steps.map((s) => s.text).join('\n'), placeholder: 'Один крок на рядок' });
    let active = data.active !== false;
    return h('div', { class: 'stack' },
      field('Назва', name),
      h('div', { class: 'field' }, h('span', { class: 'label' }, 'Частина дня'),
        segmented(Object.entries(PARTS).map(([value, label]) => ({ value, label })), part, (v) => { part = v; })),
      field('Кроки', steps, 'Краще 3–5 простих кроків, ніж довгий список.'),
      switchRow('Показувати на екрані «Сьогодні»', active, (v) => { active = v; }),
      h('button', {
        class: 'btn block', onclick: async () => {
          if (!name.value.trim()) { name.focus(); return; }
          const lines = steps.value.split('\n').map((x) => x.trim()).filter(Boolean);
          const byText = new Map(data.steps.map((s) => [s.text, s.id]));
          await save('routines', { ...data, name: name.value.trim(), part, active, steps: lines.map((text) => ({ id: byText.get(text) || uid(), text })) });
          close(); toast('Рутину збережено.');
        },
      }, 'Зберегти'),
      !isNew ? h('button', { class: 'btn block quiet', onclick: async () => { if (await confirmSheet('Видалити рутину?', 'Історія відміток залишиться в даних днів.', { ok: 'Видалити', danger: true })) { await remove('routines', data.id); close(); } } }, 'Видалити') : null,
    );
  });
}

/* ---------- Дані ---------- */
function dataCard() {
  const last = state.meta.lastBackup;
  const file = h('input', { type: 'file', accept: 'application/json,.json', class: 'hidden', onchange: (e) => importFile(e.target.files[0], e.target) });
  return card('Дані й резервна копія',
    h('div', { class: 'stack' },
      h('p', { class: 'small soft', style: { margin: 0 } },
        'Усе зберігається лише в браузері на цьому пристрої (IndexedDB). Нічого не надсилається в інтернет. ',
        state.meta.persisted ? 'Браузер погодився зберігати дані надійно.' : 'Встанови застосунок на головний екран, щоб браузер зберігав дані надійніше.'),
      h('div', { class: 'row small' }, icon('shield', 'sm'), h('span', null, last ? `Остання копія: ${new Date(last).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` : 'Резервних копій ще не було.')),
      h('button', {
        class: 'btn block', onclick: async () => {
          downloadJSON(snapshot(), `ritm-backup-${today()}.json`);
          await setMeta('lastBackup', Date.now());
          toast('Копію збережено у «Завантаження».');
          window.dispatchEvent(new Event('ritm:render'));
        },
      }, icon('download', 'sm'), 'Експортувати копію (JSON)'),
      h('button', { class: 'btn block secondary', onclick: () => file.click() }, icon('upload', 'sm'), 'Імпортувати з файлу'),
      file,
      h('p', { class: 'xsmall muted', style: { margin: 0 } }, 'Порада: роби копію раз на тиждень і зберігай її в надійному місці.'),
      h('button', {
        class: 'btn block quiet', style: { color: 'var(--danger)' }, onclick: async () => {
          const ok = await confirmSheet('Почати з початку?', 'Усі дані буде видалено й замінено початковим планом. Спершу краще зробити резервну копію.', { ok: 'Видалити все й почати знову', danger: true });
          if (ok) { await resetAll(); toast('Дані скинуто.'); location.hash = '#today'; }
        },
      }, 'Скинути всі дані'),
    ));
}

async function importFile(f, input) {
  if (!f) return;
  input.value = '';
  if (f.size > 20 * 1024 * 1024) { toast('Файл завеликий для резервної копії.'); return; }
  const text = await f.text();
  const res = validateBackup(text);
  if (!res.ok) {
    sheet('Не вдалося імпортувати', () => h('p', { class: 'soft' }, res.error));
    return;
  }
  const summary = res.report.filter(([, n]) => n).map(([c, n]) => `${LABELS[c]}: ${n}`).join(', ');
  const when = res.exportedAt ? new Date(res.exportedAt).toLocaleString('uk-UA') : 'невідомо';
  const ok = await confirmSheet('Замінити поточні дані?',
    `Копія від ${when}. ${summary}.${res.dropped ? ` Пошкоджених записів відкинуто: ${res.dropped}.` : ''} Поточні дані буде замінено.`,
    { ok: 'Імпортувати' });
  if (!ok) return;
  await replaceWith(res.data);
  toast('Дані відновлено.');
}

/* ---------- Вибір кольорової теми ---------- */
const PALETTES = [
  { id: 'sky', name: 'Небо', note: 'ніжно-блакитна', bg: '#EAF1F8', ink: '#18202E', sw: ['#EAF1F8', '#D2453A', '#18202E'] },
  { id: 'fig', name: 'Інжир', note: 'тепле світло, корал і зелень', bg: '#FBF8EF', ink: '#1F2414', sw: ['#E8452C', '#E3A21A', '#9DB43A'] },
  { id: 'pomelo', name: 'Помело', note: 'рожево-кремова, мед', bg: '#FBF3F0', ink: '#2A1A1D', sw: ['#E0457B', '#F3C9D2', '#DE9A3E'] },
  { id: 'martini', name: 'Мартіні', note: 'чорна, шавлія й крем', bg: '#000000', ink: '#EEF2FB', sw: ['#8BB4A3', '#E3D4B0', '#678690', '#B3BFC6'] },
];

function palettePicker(s) {
  const cur = s.palette || 'sky';
  return h('div', { class: 'palettes', role: 'group', 'aria-label': 'Кольорова тема' }, PALETTES.map((p) => h('button', {
    class: 'palette', type: 'button', 'aria-pressed': String(cur === p.id),
    style: { background: `radial-gradient(120% 90% at 50% 0%, ${p.sw[1]}33, transparent 70%), ${p.bg}`, color: p.ink },
    onclick: () => saveSettings({ palette: p.id }),
  },
    h('span', { class: 'sw' }, p.sw.map((c) => h('i', { style: { background: c } }))),
    h('div', null, h('b', null, p.name), h('br'), h('span', { class: 'note' }, p.note)))));
}
