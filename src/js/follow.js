// Follow: Spieler im Video verfolgen und seinen Laufweg als Spur zeigen.
// Eine Spur (track) speichert Punkte { t, x, y, cx, cy }:
//   x, y   = Position des Spielers im Bild (0..1) zum Zeitpunkt t
//   cx, cy = bis dahin aufsummierte Kamerabewegung (Bildinhalt-Verschiebung, 0..1)
// Beim Zeichnen werden ältere Punkte um die seither erfolgte Kamerabewegung verschoben,
// damit die Spur auch bei schwenkender Kamera auf dem Eis „liegen bleibt“.

const REF_H = 720;
export const TAIL_SECS = 2.5;
// So lange bleibt der ganze Weg nach dem Ende der Verfolgung noch stehen
export const HOLD_SECS = 1.5;
export function trackEnd(tr) { const p = tr.pts; return p.length ? p[p.length - 1].t + (tr.style === 'tail' ? 0.06 : HOLD_SECS) : 0; }

function lerp(a, b, f) { return a + (b - a) * f; }

// Index des letzten Punktes mit t <= T (binäre Suche), -1 wenn keiner
function idxAt(pts, T) {
  let lo = 0, hi = pts.length - 1, r = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (pts[m].t <= T + 1e-4) { r = m; lo = m + 1; } else hi = m - 1; }
  return r;
}

export function trackVisible(tr, T) {
  const p = tr.pts;
  return p.length > 1 && T >= p[0].t - 0.02 && T <= trackEnd(tr);
}

// Position (und Kamera-Summe) zum Zeitpunkt T, zwischen zwei Punkten interpoliert
export function trackAt(tr, T) {
  const p = tr.pts;
  if (!p.length) return null;
  const i = idxAt(p, T);
  if (i < 0) return { ...p[0], i: 0 };
  if (i >= p.length - 1) return { ...p[p.length - 1], i: p.length - 1 };
  const a = p[i], b = p[i + 1];
  const f = b.t > a.t ? Math.min(1, Math.max(0, (T - a.t) / (b.t - a.t))) : 0;
  return { t: T, x: lerp(a.x, b.x, f), y: lerp(a.y, b.y, f), cx: lerp(a.cx, b.cx, f), cy: lerp(a.cy, b.cy, f), i };
}

// Schwarz oder Weiß – was auf dieser Farbe besser lesbar ist
function textOn(hex) {
  const h = String(hex || '#888').replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  const r = parseInt(f.slice(0, 2), 16), g = parseInt(f.slice(2, 4), 16), b = parseInt(f.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111' : '#fff';
}

function hexToRgba(hex, a) {
  const h = String(hex || '#ffffff').replace('#', '');
  const f = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  return `rgba(${parseInt(f.slice(0, 2), 16)},${parseInt(f.slice(2, 4), 16)},${parseInt(f.slice(4, 6), 16)},${a})`;
}

// Fadenkreuz-Symbol mit Namen daneben – oder mit Nummernschild direkt am Kreuz
// (das Kreuz bleibt in der Mitte offen, damit der Spieler sichtbar bleibt)
function drawMarker(ctx, x, y, k, color, name, running, num) {
  num = String(num || '').trim().slice(0, 3);
  const r = 15 * k;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 4 * k;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, 3 * k);
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = Math.max(1.2, 2.2 * k);
  const a = r * 0.45, b = r * 1.55;
  ctx.beginPath();
  ctx.moveTo(x - b, y); ctx.lineTo(x - a, y); ctx.moveTo(x + a, y); ctx.lineTo(x + b, y);
  ctx.moveTo(x, y - b); ctx.lineTo(x, y - a); ctx.moveTo(x, y + a); ctx.lineTo(x, y + b);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, 2.6 * k), 0, Math.PI * 2); ctx.fill();
  if (num) {
    // rundes Schild in der Spielerfarbe, oben rechts am Kreis
    const size = Math.max(9, (num.length > 2 ? 13 : 16) * k);
    const br = Math.max(8, 13 * k);
    const bx = x + r * 0.95, by = y - r * 0.95;
    ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1, 1.5 * k);
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.stroke();
    ctx.fillStyle = textOn(color);
    ctx.font = `800 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(num, bx, by + size * 0.06);
    ctx.textAlign = 'start';
    name = '';   // Nummer am Kreuz ersetzt den Namen daneben
  }
  if (running) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(1, 1.2 * k);
    ctx.setLineDash([4 * k, 4 * k]);
    ctx.beginPath(); ctx.arc(x, y, r * 1.9, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (name) {
    const size = Math.max(10, 22 * k);
    ctx.shadowBlur = 0;
    ctx.font = `700 ${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(name).width;
    const pad = size * 0.35, bar = Math.max(3, size * 0.16);
    const bx = x + r * 1.2, by = y - r * 1.25 - size * 0.9, bh = size * 1.35;
    ctx.fillStyle = 'rgba(8,10,14,0.8)';
    ctx.fillRect(bx, by, tw + pad * 2 + bar, bh);
    ctx.fillStyle = color;
    ctx.fillRect(bx, by, bar, bh);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(name, bx + bar + pad, by + bh / 2 + 1);
  }
  ctx.restore();
}

// Alle Spuren zum Zeitpunkt T zeichnen. rect = Videobild-Bereich in Pixeln.
// running = Spuren, die gerade verfolgt werden (Set der IDs): immer zeigen, gestrichelter Ring
export function drawTracks(ctx, tracks, T, rect, running = null) {
  const k = rect.h / REF_H;
  const isRunning = (id) => !!running && running.has(id);
  for (const tr of tracks || []) {
    if (!trackVisible(tr, T) && !isRunning(tr.id)) continue;
    const cur = trackAt(tr, T);
    if (!cur) continue;
    const pts = tr.pts;
    const P = (p) => ({ x: rect.x + (p.x + cur.cx - p.cx) * rect.w, y: rect.y + (p.y + cur.cy - p.cy) * rect.h });
    const tail = tr.style === 'tail';
    const from = tail ? T - TAIL_SECS : -Infinity;
    const list = [];
    for (let j = 0; j <= cur.i && j < pts.length; j++) if (pts[j].t >= from) list.push(pts[j]);
    list.push(cur);
    const lw = Math.max(2, (tr.w || 5) * k);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (list.length > 1) {
      const xy = list.map(P);
      if (!tail) {
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = lw + Math.max(2, 3 * k);
        ctx.beginPath(); xy.forEach((q, j) => (j ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
        ctx.strokeStyle = tr.color;
        ctx.lineWidth = lw;
        ctx.beginPath(); xy.forEach((q, j) => (j ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
        // Startpunkt
        ctx.fillStyle = tr.color;
        ctx.beginPath(); ctx.arc(xy[0].x, xy[0].y, lw * 1.1, 0, Math.PI * 2); ctx.fill();
      } else {
        // Schweif: wird nach hinten dünner und blasser
        for (let j = 1; j < xy.length; j++) {
          const f = Math.max(0, Math.min(1, (list[j].t - from) / TAIL_SECS));
          ctx.strokeStyle = hexToRgba(tr.color, 0.15 + 0.85 * f);
          ctx.lineWidth = lw * (0.35 + 0.65 * f);
          ctx.beginPath(); ctx.moveTo(xy[j - 1].x, xy[j - 1].y); ctx.lineTo(xy[j].x, xy[j].y); ctx.stroke();
        }
      }
    }
    ctx.restore();
    const c = P(cur);
    drawMarker(ctx, c.x, c.y, k, tr.color, tr.name, isRunning(tr.id), tr.num);
  }
}

// Spur-Symbol in der Nähe von p (0..1) zum Zeitpunkt T finden
export function hitTrack(tracks, T, p, tol = 0.035) {
  let best = null, bd = tol;
  for (const tr of tracks || []) {
    if (!trackVisible(tr, T)) continue;
    const c = trackAt(tr, T);
    const d = Math.hypot(c.x - p.x, (c.y - p.y) * 0.5625);
    if (d < bd) { bd = d; best = tr; }
  }
  return best;
}

// Alle Punkte ab Zeitpunkt T entfernen (für Korrekturen)
export function trimTrack(tr, T) {
  const i = idxAt(tr.pts, T - 1e-3);
  tr.pts.length = Math.max(0, i + 1);
}

// ------------------------------------------------------------------ Verfolgung
// Arbeitet auf einer verkleinerten Kopie des Videobilds (640 px breit).
// Kamera: Verschiebung des ganzen Bildes zwischen zwei Bildern (Graustufen, 160/320 px) – einmal für alle.
// Spieler: je Spieler ein Vorlagenvergleich (Farbe), Suche um die vorhergesagte Position.
// Mehrere Spieler werden im selben Durchlauf verfolgt.
const WW = 640;

export class Tracker {
  constructor(video) {
    this.video = video;
    this.cs = document.createElement('canvas');
    this.gs = this.cs.getContext('2d', { willReadFrequently: true });
    this.targets = new Map();
  }

  _dims() {
    const v = this.video;
    const vw = v.videoWidth || 16, vh = v.videoHeight || 9;
    this.W = WW; this.H = Math.max(2, Math.round(WW * vh / vw));
    this.k = vw / WW; // Videopixel je Arbeitspixel
  }

  // Videobild einmal in 640 px Breite holen (das Umwandeln des Videobilds ist der teure Teil)
  _frame() {
    const W = this.W, H = this.H;
    if (this.cs.width !== W || this.cs.height !== H) { this.cs.width = W; this.cs.height = H; }
    this.gs.drawImage(this.video, 0, 0, W, H);
    return { d: this.gs.getImageData(0, 0, W, H).data, ox: 0, oy: 0, rw: W, rh: H };
  }

  // Graustufen in 320 und 160 px Breite (für die Kamerabewegung)
  _small(fr) {
    const d = fr.d, W = this.W;
    const W2 = W >> 1, H2 = this.H >> 1, g2 = new Float32Array(W2 * H2);
    for (let y = 0; y < H2; y++) {
      let o1 = (y * 2 * W) * 4, o2 = o1 + W * 4, i = y * W2;
      for (let x = 0; x < W2; x++, o1 += 8, o2 += 8, i++) {
        g2[i] = (d[o1] + d[o1 + 4] + d[o2] + d[o2 + 4]) * 0.075 + (d[o1 + 1] + d[o1 + 5] + d[o2 + 1] + d[o2 + 5]) * 0.1475
          + (d[o1 + 2] + d[o1 + 6] + d[o2 + 2] + d[o2 + 6]) * 0.0275;
      }
    }
    const W4 = W2 >> 1, H4 = H2 >> 1, g4 = new Float32Array(W4 * H4);
    for (let y = 0; y < H4; y++) for (let x = 0; x < W4; x++) {
      const o = y * 2 * W2 + x * 2;
      g4[y * W4 + x] = (g2[o] + g2[o + 1] + g2[o + W2] + g2[o + W2 + 1]) / 4;
    }
    return { g2, W2, H2, g4, W4, H4 };
  }

  _patch(g, r, cx, cy) {
    const { pw, ph } = g, W = this.W, H = this.H;
    const out = new Float32Array(pw * ph * 3);
    const x0 = Math.round(cx - pw / 2), y0 = Math.round(cy - ph / 2);
    let k = 0;
    for (let y = 0; y < ph; y++) {
      const yy = Math.min(H - 1, Math.max(0, y0 + y)) - r.oy;
      for (let x = 0; x < pw; x++) {
        const xx = Math.min(W - 1, Math.max(0, x0 + x)) - r.ox;
        if (xx < 0 || yy < 0 || xx >= r.rw || yy >= r.rh) { out[k++] = 0; out[k++] = 0; out[k++] = 0; continue; }
        const o = (yy * r.rw + xx) * 4;
        out[k++] = r.d[o]; out[k++] = r.d[o + 1]; out[k++] = r.d[o + 2];
      }
    }
    return out;
  }

  // Gewichteter mittlerer Farbunterschied der Vorlage von Spieler g an Position (cx, cy); step = jeden n-ten Pixel
  _score(g, r, cx, cy, step) {
    const { pw, ph, tpl, wt } = g, W = this.W, H = this.H, d = r.d, rw = r.rw, rh = r.rh;
    const x0 = Math.round(cx - pw / 2), y0 = Math.round(cy - ph / 2);
    let s = 0, n = 0, c = 0;
    for (let y = 0; y < ph; y += step) {
      const yy = y0 + y;
      if (yy < 0 || yy >= H) continue;
      const ry = yy - r.oy;
      if (ry < 0 || ry >= rh) continue;
      for (let x = 0; x < pw; x += step) {
        const xx = x0 + x;
        if (xx < 0 || xx >= W) continue;
        const rx = xx - r.ox;
        if (rx < 0 || rx >= rw) continue;
        const o = (ry * rw + rx) * 4, i = y * pw + x, t = i * 3, w = wt[i];
        s += w * (Math.abs(d[o] - tpl[t]) + Math.abs(d[o + 1] - tpl[t + 1]) + Math.abs(d[o + 2] - tpl[t + 2]));
        n += w; c++;
      }
    }
    return c > (pw * ph) / (step * step) * 0.35 ? s / (n * 3) : 999;
  }

  // Verschiebung des Bildinhalts zwischen zwei Graustufenbildern (in Pixeln der Auflösung von a)
  // reg = untersuchter Bereich { x0, y0, x1, y1 } (optional, sonst ganzes Bild mit Rand)
  // skips = Bereiche, die nicht zählen (dort sind die verfolgten Spieler, die sich selbst bewegen)
  _shift(a, b, W, H, cx, cy, range, step, skips, reg) {
    let best = Infinity, bx = cx, by = cy;
    const scores = new Map();
    const m = range + 2;
    const X0 = reg ? Math.max(m, reg.x0) : m, X1 = reg ? Math.min(W - m, reg.x1) : W - m;
    const Y0 = reg ? Math.max(m, reg.y0) : m, Y1 = reg ? Math.min(H - m, reg.y1) : H - m;
    const inSkip = (x, y) => { for (const s of skips) if (x > s.x1 && x < s.x2 && y > s.y1 && y < s.y2) return true; return false; };
    for (let dy = cy - range; dy <= cy + range; dy++) for (let dx = cx - range; dx <= cx + range; dx++) {
      let s = 0, n = 0;
      for (let y = Y0; y < Y1; y += step) {
        const yb = y + dy;
        if (yb < 0 || yb >= H) continue;
        for (let x = X0; x < X1; x += step) {
          if (skips.length && inSkip(x, y)) continue;
          const xb = x + dx;
          if (xb < 0 || xb >= W) continue;
          s += Math.abs(a[y * W + x] - b[yb * W + xb]); n++;
        }
      }
      const v = n ? s / n + Math.hypot(dx, dy) * 0.01 : Infinity;
      scores.set(dx + ',' + dy, v);
      if (v < best) { best = v; bx = dx; by = dy; }
    }
    // Unterpixel-Genauigkeit (Parabel durch die Nachbarn)
    const sub = (m1, c0, p1) => { const den = m1 - 2 * c0 + p1; return den > 1e-6 ? Math.max(-0.5, Math.min(0.5, (m1 - p1) / (2 * den))) : 0; };
    const g = (dx, dy) => scores.get(dx + ',' + dy);
    let fx = bx, fy = by;
    if (g(bx - 1, by) !== undefined && g(bx + 1, by) !== undefined) fx += sub(g(bx - 1, by), best, g(bx + 1, by));
    if (g(bx, by - 1) !== undefined && g(bx, by + 1) !== undefined) fy += sub(g(bx, by - 1), best, g(bx, by + 1));
    return { dx: fx, dy: fy, ix: bx, iy: by, score: best };
  }

  // Neuer Durchlauf ab dem aktuellen Videobild. camOn = Kamerabewegung ausgleichen
  start(camOn) {
    this._dims();
    this.targets.clear();
    this.camOn = !!camOn;
    this.acc = { cx: 0, cy: 0 };   // Kamerabewegung seit Start des Durchlaufs
    this.fr = this._frame();
    this.prev = this.camOn ? this._small(this.fr) : null;
  }

  // Nach Zurückspulen o. Ä.: Bild neu holen, Spieler behalten (Positionen setzt place())
  resync() {
    this._dims();
    this.fr = this._frame();
    this.prev = this.camOn ? this._small(this.fr) : null;
  }

  // Spieler hinzufügen bzw. neu setzen (Korrektur). p = Position 0..1, box = Rahmengröße 0..1 (optional),
  // cam = Kamera-Summe der Spur an dieser Stelle (damit eine fortgesetzte Spur nahtlos weitergeht)
  place(id, p, box, cam, keepTemplate = false) {
    this._dims();
    const fr = this.fr = this._frame();
    const W = this.W, H = this.H;
    const old = this.targets.get(id);
    const g = old && keepTemplate ? old : { id };
    if (!(old && keepTemplate)) {
      const bw = box && box.w > 0.01 ? box.w * W : (old ? old.pw : H * 0.075);
      const bh = box && box.h > 0.01 ? box.h * H : (old ? old.ph : H * 0.11);
      g.pw = Math.max(10, Math.min(110, Math.round(bw)));
      g.ph = Math.max(12, Math.min(140, Math.round(bh)));
    }
    g.x = p.x * W; g.y = p.y * H;
    if (!(old && keepTemplate)) {
      g.tpl = this._patch(g, fr, g.x, g.y);
      // Mitte zählt mehr als der Rand (am Rand ist meist Eis/Hintergrund)
      g.wt = new Float32Array(g.pw * g.ph);
      for (let y = 0; y < g.ph; y++) for (let x = 0; x < g.pw; x++) {
        const dx = (x + 0.5 - g.pw / 2) / (g.pw / 2), dy = (y + 0.5 - g.ph / 2) / (g.ph / 2);
        g.wt[y * g.pw + x] = Math.exp(-(dx * dx + dy * dy) * 1.6);
      }
    }
    g.vx = 0; g.vy = 0;
    g.avg = null;
    g.lostCount = 0;
    // Ausgabe-Kamera = Basis der Spur + Bewegung seit Start des Durchlaufs
    g.base = { cx: (cam ? cam.cx : 0) - this.acc.cx, cy: (cam ? cam.cy : 0) - this.acc.cy };
    this.targets.set(id, g);
    if (this.camOn) this.prev = this._small(fr);
    return { x: p.x, y: p.y, cx: g.base.cx + this.acc.cx, cy: g.base.cy + this.acc.cy };
  }

  remove(id) { this.targets.delete(id); }
  has(id) { return this.targets.has(id); }
  // Position eines Spielers jetzt (0..1)
  pos(id) { const g = this.targets.get(id); return g ? { x: g.x / this.W, y: g.y / this.H } : null; }

  // Nächstes Videobild verarbeiten. gap = wie viele Bilder seit dem letzten Schritt vergangen sind
  // (auf langsamen Geräten werden Bilder übersprungen: dann weiter vorhersagen und größer suchen)
  // skip = Spieler, die gerade nicht gesucht werden (z. B. verloren)
  // Ergebnis: { id: { x, y, cx, cy, score, lost } }
  step(gap = 1, skip = null) {
    gap = Math.max(1, Math.min(20, gap));
    this._dims();
    const W = this.W, H = this.H;
    const fr = this.fr = this._frame();
    const f = this.camOn ? this._small(fr) : null;
    const list = [...this.targets.values()];
    // 1) Kamerabewegung (Bildinhalt verschiebt sich um dx, dy)
    let camDx = 0, camDy = 0;
    if (f && this.prev && this.prev.W4 === f.W4) {
      const sk = (s) => list.map((g) => {
        const r = 0.5 * (g.pw + 8) / s;
        return { x1: g.x / s - r, x2: g.x / s + r, y1: g.y / s - r * 1.4, y2: g.y / s + r * 1.4 };
      });
      const c = this._shift(this.prev.g4, f.g4, f.W4, f.H4, 0, 0, Math.min(24, Math.round(6 + 3 * gap)), 2, sk(4));
      const sk2 = sk(2);
      // Feinabgleich in 4×3 Bereichen, davon der Median: andere Spieler, die sich bewegen,
      // verfälschen nur einzelne Bereiche
      const a = this.prev.g2, b = f.g2, W2 = f.W2, H2 = f.H2;
      const dxs = [], dys = [];
      for (let by = 0; by < 3; by++) for (let bx = 0; bx < 4; bx++) {
        const reg = { x0: Math.round(bx * W2 / 4), x1: Math.round((bx + 1) * W2 / 4), y0: Math.round(by * H2 / 3), y1: Math.round((by + 1) * H2 / 3) };
        // nur Bereiche mit genug Struktur (Linien, Banden, Werbung)
        let tex = 0, tn = 0;
        for (let y = reg.y0 + 1; y < reg.y1 - 1; y += 2) for (let x = reg.x0 + 1; x < reg.x1 - 1; x += 2) {
          tex += Math.abs(a[y * W2 + x + 1] - a[y * W2 + x - 1]) + Math.abs(a[(y + 1) * W2 + x] - a[(y - 1) * W2 + x]); tn++;
        }
        if (!tn || tex / tn < 6) continue;
        const r = this._shift(a, b, W2, H2, c.ix * 2, c.iy * 2, 2, 1, sk2, reg);
        dxs.push(r.dx); dys.push(r.dy);
      }
      const med = (v) => { const q = v.slice().sort((x, y) => x - y); const n = q.length; return n % 2 ? q[n >> 1] : (q[n / 2 - 1] + q[n / 2]) / 2; };
      if (dxs.length >= 3) { camDx = med(dxs) * 2; camDy = med(dys) * 2; } // in 640er-Pixeln
      else { camDx = c.dx * 4; camDy = c.dy * 4; }
      // kleine Zitterbewegungen nicht aufsummieren
      if (Math.abs(camDx) < 0.3) camDx = 0;
      if (Math.abs(camDy) < 0.3) camDy = 0;
      this.acc.cx += camDx / W; this.acc.cy += camDy / H;
    }
    this.prev = f;
    const out = {};
    for (const g of list) {
      if (skip && skip.has(g.id)) {
        // nicht suchen, nur mit der Kamera mitschieben
        g.x = Math.max(0, Math.min(W - 1, g.x + camDx)); g.y = Math.max(0, Math.min(H - 1, g.y + camDy));
        continue;
      }
      out[g.id] = this._track(g, fr, camDx, camDy, gap);
    }
    return out;
  }

  // 2) Einen Spieler suchen: Vorhersage = alte Position + Kamera + eigene Bewegung
  _track(g, fr, camDx, camDy, gap) {
    const W = this.W, H = this.H;
    const px = g.x + camDx + g.vx * gap, py = g.y + camDy + g.vy * gap;
    const R = Math.min(90, Math.max(14, Math.round(Math.max(g.pw, g.ph) * 0.7), Math.round(6 + 5 * gap)));
    let best = 999, bx = px, by = py;
    for (let dy = -R; dy <= R; dy += 2) for (let dx = -R; dx <= R; dx += 2) {
      const s = this._score(g, fr, px + dx, py + dy, 2) + Math.hypot(dx, dy) * 0.04;
      if (s < best) { best = s; bx = px + dx; by = py + dy; }
    }
    const cx0 = bx, cy0 = by;
    best = 999;
    let bestP = 9999;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const s = this._score(g, fr, cx0 + dx, cy0 + dy, 1);
      const sp = s + Math.hypot(cx0 + dx - px, cy0 + dy - py) * 0.04;
      if (sp < bestP) { bestP = sp; best = s; bx = cx0 + dx; by = cy0 + dy; }
    }
    bx = Math.max(0, Math.min(W - 1, bx)); by = Math.max(0, Math.min(H - 1, by));
    // 3) Vertrauen prüfen
    if (g.avg === null) g.avg = Math.max(best, 6);
    const lostNow = best > Math.max(45, g.avg * 3);
    if (lostNow) g.lostCount++; else g.lostCount = 0;
    if (!lostNow) {
      const ox = g.x + camDx, oy = g.y + camDy;
      g.vx = g.vx * 0.5 + (bx - ox) / gap * 0.5;
      g.vy = g.vy * 0.5 + (by - oy) / gap * 0.5;
      g.x = bx; g.y = by;
      g.avg = g.avg * 0.9 + best * 0.1;
      // Vorlage langsam anpassen (Spieler dreht sich, wird größer/kleiner)
      if (best < g.avg * 1.4) {
        const np = this._patch(g, fr, bx, by);
        for (let i = 0; i < np.length; i++) g.tpl[i] = g.tpl[i] * 0.88 + np[i] * 0.12;
      }
    } else {
      // kurz unsicher: mit der Vorhersage weiter, nach mehreren Bildern = verloren
      g.x = Math.max(0, Math.min(W - 1, px)); g.y = Math.max(0, Math.min(H - 1, py));
      g.vx *= 0.6; g.vy *= 0.6;
      if (gap > 1) g.lostCount += Math.min(3, Math.floor(gap / 3)); // lange unsicher = schneller „verloren“
    }
    return { x: g.x / W, y: g.y / H, cx: g.base.cx + this.acc.cx, cy: g.base.cy + this.acc.cy, score: best, lost: g.lostCount >= 5 };
  }
}
