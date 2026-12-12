// Точка входу: ініціалізація, маршрутизація, навігація, цикл нагадувань.
import { h, icon, clear, toast } from './ui.js';
import { init, state, subscribe, today, getDay, markShown } from './store.js';
import { remindersDue } from './logic.js';
import { nowMin } from './dates.js';
import { showSystemNotification, permission, registerPeriodicSync } from './notify.js';
import * as Today from './views/today.js';
import * as Tasks from './views/tasks.js';
import * as Plan from './views/plan.js';
import * as Ideas from './views/ideas.js';
import * as Journal from './views/journal.js';
import * as Settings from './views/settings.js';

const ROUTES = {
  today: { view: Today, icon: 'sun', label: 'Сьогодні' },
  tasks: { view: Tasks, icon: 'list', label: 'Задачі' },
  plan: { view: Plan, icon: 'map', label: 'План' },
  ideas: { view: Ideas, icon: 'bulb', label: 'Ідеї', section: 'ideas' },
  journal: { view: Journal, icon: 'book', label: 'Щоденник', section: 'journal' },
  settings: { view: Settings, icon: 'gear', label: 'Налаштування', hidden: true },
};

const $view = document.getElementById('view');
const $nav = document.getElementById('nav');
const $title = document.getElementById('page-title');
const $settingsBtn = document.getElementById('settings-btn');

function currentRoute() {
  const r = (location.hash.replace(/^#\/?/, '') || 'today').split('?')[0];
  const route = ROUTES[r];
  if (!route) return 'today';
  if (route.section && state.settings?.sections?.[route.section] === false) return 'today';
  return r;
}

function renderNav(active) {
  clear($nav);
  for (const [key, r] of Object.entries(ROUTES)) {
    if (r.hidden) continue;
    if (r.section && state.settings.sections?.[r.section] === false) continue;
    $nav.append(h('a', { href: `#${key}`, 'aria-current': key === active ? 'page' : null },
      h('span', { class: 'ico' }, icon(r.icon)), r.label));
  }
}

let lastRoute = null;
function render() {
  const route = currentRoute();
  const r = ROUTES[route];
  const keepScroll = route === lastRoute ? window.scrollY : 0;
  // Зберігаємо стан розгорнутих блоків між перемальовуваннями
  const folds = new Map();
  if (route === lastRoute) $view.querySelectorAll('details[data-key]').forEach((d) => folds.set(d.dataset.key, d.open));
  // Зберігаємо фокус (щоб клавіатура не закривалась після автозбереження)
  const ae = document.activeElement;
  const focusId = route === lastRoute && ae && $view.contains(ae) ? ae.dataset.fid : null;
  renderNav(route);
  $title.textContent = r.view.title || r.label;
  $settingsBtn.setAttribute('aria-current', route === 'settings' ? 'page' : 'false');
  clear($view);
  // FAB-и та інші плаваючі елементи екрана
  document.querySelectorAll('.fab').forEach((f) => f.remove());
  try {
    r.view.render($view);
  } catch (err) {
    console.error(err);
    $view.append(h('div', { class: 'card' }, h('p', null, 'Щось пішло не так під час показу екрана.'), h('pre', { class: 'xsmall muted', style: { whiteSpace: 'pre-wrap' } }, String(err?.stack || err))));
  }
  $view.querySelectorAll('details[data-key]').forEach((d) => { if (folds.has(d.dataset.key)) d.open = folds.get(d.dataset.key); });
  if (focusId) {
    const el = $view.querySelector(`[data-fid="${focusId}"]`);
    if (el) { el.focus({ preventScroll: true }); try { const n = el.value?.length ?? 0; el.setSelectionRange?.(n, n); } catch { /* ignore */ } }
  }
  if (route !== lastRoute) { window.scrollTo(0, 0); $view.focus({ preventScroll: true }); }
  else window.scrollTo(0, keepScroll);
  lastRoute = route;
  savePrefs(route);
}

const PREF_KEYS = ['taskFilter', 'ideaFilter', 'goalCat', 'journalTab', 'todayTab', 'planTab', 'settingsTab'];
function loadPrefs() {
  try { return JSON.parse(localStorage.getItem('ritm:prefs') || '{}'); } catch { return {}; }
}
function savePrefs(route) {
  try {
    const ui = {};
    for (const k of PREF_KEYS) if (state.ui[k] != null) ui[k] = state.ui[k];
    localStorage.setItem('ritm:prefs', JSON.stringify({ route, ui }));
  } catch { /* сховище недоступне — не страшно */ }
}

function applyTheme() {
  const t = state.settings.theme;
  const palette = state.settings.palette || 'sky';
  // «Мартіні» — завжди темна тема
  const dark = palette === 'martini' || t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  if (palette === 'sky') delete root.dataset.palette; else root.dataset.palette = palette;
  root.dataset.glass = state.settings.glass === false ? 'off' : 'on';
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim() || (dark ? '#030817' : '#EAF1F8');
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg));
}

/* ---------- Нагадування, поки застосунок відкритий ---------- */
async function checkReminders() {
  if (!state.settings) return;
  const date = today();
  const due = remindersDue({
    reminders: state.reminders, settings: state.settings, phases: state.phases, tasks: state.tasks,
    shown: state.meta.shown || {}, date, now: nowMin(), day: getDay(date),
  });
  if (!due.length) return;
  for (const d of due) {
    await markShown(date, d.id);
    if (!state.ui.nudges.some((n) => n.id === d.id)) state.ui.nudges.push(d);
    if (document.visibilityState === 'hidden' && state.settings.notify.system && permission() === 'granted') {
      await showSystemNotification(d.text, { tag: d.id, settings: state.settings });
    }
  }
  if (currentRoute() === 'today') render();
  else toast(due[0].text, { action: 'Відкрити', onAction: () => { location.hash = '#today'; } });
}

/* ---------- Service worker ---------- */
async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { type: 'module', scope: './' });
    state.ui.swReady = true;
    if (state.settings.notify.system) registerPeriodicSync(reg).catch(() => {});
    // Повідомлення про оновлення
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      nw?.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          toast('Доступна нова версія.', { action: 'Оновити', onAction: () => location.reload() });
        }
      });
    });
  } catch (err) {
    console.warn('Service worker не зареєстровано:', err);
  }
}

// Встановлення PWA
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  state.ui.installPrompt = e;
  if (currentRoute() === 'settings') render();
});
window.addEventListener('appinstalled', () => { state.ui.installPrompt = null; toast('Застосунок встановлено.'); });

/* ---------- Старт ---------- */
async function main() {
  $settingsBtn.append(icon('gear'));
  $settingsBtn.addEventListener('click', () => { location.hash = currentRoute() === 'settings' ? '#today' : '#settings'; });

  // Відновлюємо збережені вибори інтерфейсу (фільтри, вкладки, останній екран)
  const prefs = loadPrefs();
  Object.assign(state.ui, prefs.ui || {});
  try {
    await init();
  } catch (err) {
    clear($view);
    $view.append(h('div', { class: 'card mt-4' },
      h('h3', { class: 'h-card' }, 'Не вдалося відкрити локальне сховище'),
      h('p', { class: 'soft mt-2' }, 'Можливо, браузер працює в приватному режимі або сховище вимкнено. ', String(err?.message || err))));
    return;
  }

  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

  let lastTheme = state.settings.theme + (state.settings.palette || '') + state.settings.glass;
  subscribe(() => {
    const cur = state.settings.theme + (state.settings.palette || '') + state.settings.glass;
    if (cur !== lastTheme) { lastTheme = cur; applyTheme(); }
    render();
  });
  window.addEventListener('hashchange', render);
  window.addEventListener('ritm:render', render);

  // Перемальовуємо, коли змінюється логічний день або повертаємось у застосунок
  let lastDay = today();
  const tick = () => {
    const d = today();
    if (d !== lastDay) { lastDay = d; state.ui.nudges = []; render(); }
    checkReminders();
  };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
  setInterval(tick, 30 * 1000);

  if (!location.hash && prefs.route && prefs.route !== 'settings') history.replaceState(null, '', '#' + prefs.route);
  render();
  registerSW();
  setTimeout(checkReminders, 1200);

  // Відкриття з системного сповіщення
  navigator.serviceWorker?.addEventListener('message', (e) => {
    if (e.data?.type === 'navigate') location.hash = e.data.hash || '#today';
  });
}

main();
