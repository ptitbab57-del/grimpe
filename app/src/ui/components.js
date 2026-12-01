// Petits composants d'interface partagés.

// h('button', { class: 'primary', onclick }, 'Texte', enfant…)
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [prop, val] of Object.entries(v)) {
        if (prop.startsWith('--')) el.style.setProperty(prop, val);
        else el.style[prop] = val;
      }
    }
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function button(label, onClick, { variant = '', type = 'button', ...attrs } = {}) {
  return h('button', { type, class: variant, onclick: onClick, ...attrs }, label);
}

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
}

// Boîte de dialogue maison (pas de confirm() natif).
export function dialog(content, actions) {
  return new Promise((resolve) => {
    const close = (value) => { backdrop.remove(); resolve(value); };
    const box = h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true' },
      typeof content === 'string' ? h('p', {}, content) : content,
      h('div', { class: 'row' }, actions.map(([label, value, variant]) => button(label, () => close(value), { variant }))));
    const backdrop = h('div', { class: 'dialog-backdrop' }, box);
    document.body.append(backdrop);
    box.querySelector('button:last-child')?.focus();
  });
}

export function confirmDialog(message, { yes = 'Confirmer', no = 'Annuler', danger = false } = {}) {
  return dialog(message, [[no, false, ''], [yes, true, danger ? 'danger' : 'primary']]);
}

export function header(title, { back } = {}) {
  return h('div', { class: 'screen-header' },
    back ? h('button', { type: 'button', class: 'back', 'aria-label': 'Retour', onclick: back }, '‹') : null,
    h('h1', {}, title));
}

// Couleur CSS lisible pour une couleur de voie {h,s,v}.
export function cssColor({ h: hue, s, v }) {
  const l = v * (1 - s / 2);
  const sl = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l);
  return `hsl(${Math.round(hue)} ${Math.round(sl * 100)}% ${Math.round(l * 100)}%)`;
}

// Texte lisible (foncé ou blanc) sur la couleur de la voie, selon sa luminance.
export function textOn({ h: hue, s, v }) {
  const f = (n) => {
    const k = (n + hue / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(f(5)) + 0.7152 * lin(f(3)) + 0.0722 * lin(f(1));
  return L > 0.35 ? '#1F2428' : '#fff';
}

const urls = new WeakMap();
export function blobUrl(blob) {
  if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob));
  return urls.get(blob);
}
