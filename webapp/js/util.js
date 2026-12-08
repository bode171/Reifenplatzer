// Kleine Hilfsfunktionen
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function uid(prefix = '') {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function fmtTime(t, withHundredths = true) {
  if (!isFinite(t) || t < 0) t = 0;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const cs = Math.floor((t * 100) % 100);
  const base = (h > 0 ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')) + ':' + String(s).padStart(2, '0');
  return withHundredths ? base + '.' + String(cs).padStart(2, '0') : base;
}

export function fmtDur(t) {
  if (!isFinite(t) || t < 0) t = 0;
  if (t < 60) return t.toFixed(1).replace('.', ',') + ' s';
  return fmtTime(t, false);
}

export function debounce(fn, ms) {
  let h = null;
  const d = (...args) => { clearTimeout(h); h = setTimeout(() => fn(...args), ms); };
  d.flush = (...args) => { clearTimeout(h); fn(...args); };
  return d;
}

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function el(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(children)) {
    if (c === null || c === undefined || c === false) continue;
    n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return n;
}

// Lesbare Textfarbe für eine Hintergrundfarbe
export function textOn(hex) {
  const h = String(hex || '#888').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  const r = parseInt(full.slice(0, 2), 16), g = parseInt(full.slice(2, 4), 16), b = parseInt(full.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#111' : '#fff';
}

export const PALETTE = ['#ff7a1a', '#2f8cff', '#2ecc71', '#e74c3c', '#f1c40f', '#9b59b6', '#1abc9c', '#e84393', '#95a5a6', '#ffffff', '#00d2ff', '#a3e635'];

export function keyLabel(k) {
  if (!k) return '';
  return k.length === 1 ? k.toUpperCase() : k;
}

export function todayStr() {
  const d = new Date();
  return d.toLocaleDateString('de-DE');
}

export function deepClone(o) { return JSON.parse(JSON.stringify(o)); }
