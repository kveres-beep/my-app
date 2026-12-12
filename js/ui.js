// Мінімальні UI-хелпери: створення елементів, іконки, нижні аркуші, тости.

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  append(el, kids);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (k === 'value' || k === 'checked' || k === 'selected' || k === 'disabled' || k === 'open') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  return el;
}

function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

export function clear(el) { while (el.firstChild) el.firstChild.remove(); }

/* ---------- Іконки (inline SVG, без зовнішніх ресурсів) ---------- */
const P = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  leaf: '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19c3-4 6-6 10-8"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/>',
  split: '<path d="M6 4v6a4 4 0 0 0 4 4h8"/><path d="M6 10v10"/><path d="m15 11 3 3-3 3"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  feather: '<path d="M20 4c-8 0-14 6-14 14v2"/><path d="M6 14h7M8.5 10H16"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
  coffee: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3"/>',
  plane: '<path d="M10.5 13 3 10.5l1.5-1.5 8 1 4-4.5a2 2 0 0 1 3 3L15 13l1 8-1.5 1.5L12 15l-3 3v2.5L7.5 22 6 18l-4-1.5L3.5 15H6l3-3"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  feather2: '<path d="M4 20 20 4"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3z"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14a4 4 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  battery: '<rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 10.5v3"/>',
};

export function icon(name, size = '') {
  return h('span', { class: `ico ${size}`, 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${P[name] || ''}</svg>` });
}

export function checkSvg() {
  return h('span', { html: '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>', style: { display: 'contents' } });
}

/* ---------- Нижній аркуш ---------- */
export function sheet(title, build, { onClose } = {}) {
  const layer = document.getElementById('layer');
  const prevFocus = document.activeElement;
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    overlay.classList.add('closing');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => {
      overlay.remove();
      if (!layer.children.length) document.body.style.overflow = '';
      prevFocus?.focus?.({ preventScroll: true });
      onClose?.();
    }, 180);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };

  const body = h('div', { class: 'sheet-body' });
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sheet-grip' }),
    h('div', { class: 'sheet-head' },
      h('h2', null, title),
      h('button', { class: 'icon-btn', 'aria-label': 'Закрити', onclick: close }, icon('x')),
    ),
    body,
  );
  const overlay = h('div', { class: 'sheet-overlay', onclick: (e) => { if (e.target === overlay) close(); } }, panel);

  const content = build(close, body);
  if (content) append(body, [content]);

  layer.append(overlay);
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onKey);
  requestAnimationFrame(() => {
    const first = body.querySelector('[autofocus]');
    if (first) first.focus();
  });
  return { close, body };
}

export function confirmSheet(title, text, { ok = 'Так', cancel = 'Скасувати', danger = false } = {}) {
  return new Promise((resolve) => {
    let result = false;
    sheet(title, (close) => h('div', { class: 'stack' },
      text ? h('p', { class: 'soft' }, text) : null,
      h('button', { class: `btn block ${danger ? 'danger' : ''}`, onclick: () => { result = true; close(); } }, ok),
      h('button', { class: 'btn block quiet', onclick: close }, cancel),
    ), { onClose: () => resolve(result) });
  });
}

/** Список дій у нижньому аркуші. actions: [{icon, label, hint, onClick, danger}] */
export function actionSheet(title, actions) {
  return sheet(title, (close) => h('div', { class: 'sheet-actions' },
    actions.filter(Boolean).map((a) => h('button', {
      class: `action ${a.danger ? 'danger' : ''}`,
      onclick: () => { close(); setTimeout(() => a.onClick(), 190); },
    }, a.icon ? icon(a.icon, 'sm') : null, h('span', { class: 'grow' }, a.label, a.hint ? h('small', null, a.hint) : null))),
  ));
}

/* ---------- Тости ---------- */
export function toast(message, { action, onAction, timeout = 3800 } = {}) {
  const host = document.getElementById('toasts');
  const el = h('div', { class: 'toast', role: 'status' }, h('span', null, message));
  if (action) {
    el.append(h('button', { onclick: () => { onAction?.(); el.remove(); } }, action));
  }
  host.append(el);
  setTimeout(() => el.remove(), action ? timeout + 2200 : timeout);
}

/* ---------- Елементи форм ---------- */
export function field(label, control, hint) {
  const id = control.id || ('f' + Math.random().toString(36).slice(2, 8));
  control.id = id;
  return h('div', { class: 'field' }, h('label', { for: id }, label), control, hint ? h('div', { class: 'hint' }, hint) : null);
}

export function switchRow(label, checked, onChange, hint) {
  const input = h('input', { type: 'checkbox', role: 'switch', checked, onchange: (e) => onChange(e.target.checked) });
  return h('label', { class: 'switch' },
    h('span', { class: 'grow' }, label, hint ? h('div', { class: 'hint' }, hint) : null),
    input,
  );
}

export function segmented(options, value, onChange, label) {
  const wrap = h('div', { class: 'segmented', role: 'group', 'aria-label': label || '' });
  const render = (v) => {
    clear(wrap);
    for (const o of options) {
      wrap.append(h('button', {
        type: 'button', 'aria-pressed': String(o.value === v),
        onclick: () => { render(o.value); onChange(o.value); },
      }, o.label));
    }
  };
  render(value);
  return wrap;
}

export function ring(pct, size = 40) {
  const r = 16, c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(1, pct)));
  return h('span', {
    class: 'ring', style: { width: size + 'px', height: size + 'px' },
    html: `<svg viewBox="0 0 40 40" width="${size}" height="${size}"><circle class="bg" cx="20" cy="20" r="${r}"/><circle class="fg" cx="20" cy="20" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg>`,
  });
}

export function progressBar(pct) {
  return h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': Math.round(pct * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 },
    h('i', { style: { width: `${Math.round(Math.max(0, Math.min(1, pct)) * 100)}%` } }));
}

/* ---------- Друкарська машинка ---------- */
// Анімує текст лише один раз за сесію для кожного ключа, щоб не дратувати при перемальовуваннях.
const typed = new Set();
export function typewriter(text, { key, tag = 'span', cls = '', speed = 34, delay = 0 } = {}) {
  const el = h(tag, { class: cls, 'aria-label': text });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!key || typed.has(key) || reduce) { el.textContent = text; return el; }
  typed.add(key);
  const out = h('span', { 'aria-hidden': 'true' });
  const caret = h('span', { class: 'tw-caret', 'aria-hidden': 'true' });
  el.append(out, h('span', { style: { opacity: 0 } }, '\u200b'));
  let i = 0;
  const step = () => {
    if (!el.isConnected && i > 0) return;
    if (i === 0) { el.lastChild.remove(); el.append(caret); }
    i++;
    out.textContent = text.slice(0, i);
    if (i < text.length) {
      const ch = text[i - 1];
      setTimeout(step, speed + (/[,.!?—]/.test(ch) ? speed * 5 : Math.random() * speed * 0.6));
    } else {
      setTimeout(() => caret.remove(), 1400);
    }
  };
  setTimeout(step, delay);
  return el;
}

/* ---------- Розділи вгорі екрана ---------- */
// options: [{ value, label, count? }]
export function tabs(options, value, onChange, label = 'Розділи') {
  return h('div', { class: 'tabs', role: 'tablist', 'aria-label': label },
    options.map((o) => h('button', {
      role: 'tab', 'aria-selected': String(o.value === value),
      onclick: () => { if (o.value !== value) { onChange(o.value); window.scrollTo({ top: 0 }); } },
    }, o.label, o.count != null ? h('span', { class: 'count' }, String(o.count)) : null)));
}
