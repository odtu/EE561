/* Controller design for a 12 V to 24 V boost: circuits, Bode plots and labs. */
(function () {
  'use strict';
  // ---------- shared core of the two control decks: transfer functions, step responses, Bode panels, block diagrams ----------
  const PI = Math.PI, W2 = 2 * PI, col = (n) => K.css(n);
  // polynomials: coefficients in ascending powers of s
  const pm = (a, b) => { const r = Array(a.length + b.length - 1).fill(0); a.forEach((x, i) => b.forEach((y, j) => { r[i + j] += x * y; })); return r; };
  const pa = (a, b) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] || 0) + (b[i] || 0));
  const pv = (a, s) => { let r = [0, 0]; for (let i = a.length - 1; i >= 0; i--) r = [r[0] * s[0] - r[1] * s[1] + a[i], r[0] * s[1] + r[1] * s[0]]; return r; };
  const ev = (g) => (s) => K.cx.div(pv(g.n, s), pv(g.d, s));
  const tmul = (...g) => g.reduce((a, b) => ({ n: pm(a.n, b.n), d: pm(a.d, b.d) }));
  // roots (Durand–Kerner) with s scaled to 2π·1 kHz
  function roots(p) {
    const S = W2 * 1e3; let q = p.map((c, i) => c * Math.pow(S, i)); const big = Math.max(...q.map(Math.abs)); while (q.length > 1 && Math.abs(q[q.length - 1]) < 1e-14 * big) q.pop();
    const n = q.length - 1, a = q.map((c) => c / q[n]), R = 1 + Math.max(...a.slice(0, n).map(Math.abs)), r0 = Math.min(R, Math.pow(Math.abs(a[0]) || 1, 1 / n) + 0.3), z = Array.from({ length: n }, (_, k) => [r0 * Math.cos(0.4 + (W2 * k) / n), r0 * Math.sin(0.4 + (W2 * k) / n)]);
    for (let it = 0; it < 400; it++) { let mx = 0; for (let i = 0; i < n; i++) { let d = [1, 0]; for (let j = 0; j < n; j++) if (j !== i) d = K.cx.mul(d, [z[i][0] - z[j][0], z[i][1] - z[j][1]]); const e = K.cx.div(pv(a, z[i]), d); z[i] = [z[i][0] - e[0], z[i][1] - e[1]]; mx = Math.max(mx, K.cx.abs(e) / (K.cx.abs(z[i]) + 1e-9)); } if (mx < 1e-12) break; }
    return z.map((c) => [c[0] * S, c[1] * S]);
  }
  const clStable = (T) => roots(pa(T.n, T.d)).every((r) => r[0] < 0);
  // response of N/D to a unit step, exact, by partial fractions (simple poles)
  function stepResp(g, ts) {
    const r = roots(g.d), dd = g.d.map((c, i) => c * i).slice(1), y0 = g.n[0] / g.d[0];
    const c = r.map((p) => K.cx.div(pv(g.n, p), K.cx.mul(p, pv(dd, p))));
    return ts.map((t) => { let y = y0; r.forEach((p, i) => { const e = Math.exp(Math.min(60, p[0] * t)), a = p[1] * t; y += e * (c[i][0] * Math.cos(a) - c[i][1] * Math.sin(a)); }); return y; });
  }
  // averaged boost, small signal: control to output and output impedance
  function boost(p) {
    const Dp = 1 - p.D, Vo = p.Vin / Dp, IL = Vo / (p.R * Dp), den = [Dp * Dp / (p.L * p.C), 1 / (p.R * p.C), 1];
    let n = [Vo * Dp / (p.L * p.C), -IL / p.C]; if (p.rc) n = pm(n, [1, p.rc * p.C]);
    return { G: { n, d: den }, Z: { n: p.rc ? pm([0, 1 / p.C], [1, p.rc * p.C]) : [0, 1 / p.C], d: den }, Vo, IL, G0: Vo / Dp, f0: Dp / Math.sqrt(p.L * p.C) / W2, Q: Dp * p.R * Math.sqrt(p.C / p.L), fz: p.R * Dp * Dp / p.L / W2 };
  }
  // Type III: K(1 + s/wz1)(1 + s/wz2) / (s(1 + s/wp1)(1 + s/wp2)); leave out what you do not need
  const typ = (Kc, z, p) => ({ n: z.reduce((a, f) => pm(a, [1, 1 / (W2 * f)]), [Kc]), d: p.reduce((a, f) => pm(a, [1, 1 / (W2 * f)]), [0, 1]) });
  // margins; with several −180° crossings the gain margin is the one closest to 0 dB
  const margins = (b) => { const m = K.margins(b); let g = null, f = null; for (let i = 1; i < b.f.length; i++) { const p = b.ph[i - 1] + 180, q = b.ph[i] + 180; if (p * q < 0) { const t = p / (p - q), v = -(b.mag[i - 1] + t * (b.mag[i] - b.mag[i - 1])); if (g == null || Math.abs(v) < Math.abs(g)) { g = v; f = Math.pow(10, b.lf[i - 1] + t * (b.lf[i] - b.lf[i - 1])); } } } if (g != null) { m.gm = g; m.f180 = f; } return m; };
  const kf = (f) => (f == null ? '—' : f >= 9950 ? (f / 1e3).toFixed(1) + ' kHz' : f >= 995 ? (f / 1e3).toFixed(2) + ' kHz' : f.toFixed(0) + ' Hz');
  const sg = (v, n, u) => (v < 0 && +v.toFixed(n) !== 0 ? '−' : '') + Math.abs(v).toFixed(n) + (u || '');
  const FT = [[1, '1'], [10, '10'], [100, '100'], [1e3, '1k'], [1e4, '10k'], [1e5, '100k'], [1e6, '1M']];
  const lt = (a, b) => FT.filter(([v]) => v >= a * 0.999 && v <= b * 1.001).map(([v, t]) => [Math.log10(v), t]);
  /* two stacked panels, gain and phase. o: {f0,f1,mag:[lo,hi],ph:[lo,hi],c:[{g,color,width,dash,lab}],m:margins,marks:[{f,t,color}],hz} */
  function bodePanel(ctx, B, o) {
    const x0 = Math.log10(o.f0), x1 = Math.log10(o.f1), g = 46, hm = (B.h - g) * 0.54, hp = B.h - g - hm, xt = lt(o.f0, o.f1), rng = (a, b, s) => { const r = []; for (let v = Math.ceil(a / s) * s; v <= b; v += s) r.push(v); return r; };
    const cs = o.c.map((c) => Object.assign({ b: c.b || K.bode(ev(c.g), o.f0, o.f1, o.n || 360) }, c));
    const mg = K.plot(ctx, { x: B.x, y: B.y, w: B.w, h: hm }, { xlim: [x0, x1], ylim: o.mag, xticks: xt.map((t) => [t[0], '']), yticks: rng(o.mag[0], o.mag[1], o.mag[1] - o.mag[0] > 110 ? 40 : 20), ylabel: 'gain, dB', ylabelOff: 58, hlines: [{ v: 0, color: col('--ink2'), width: 1.6 }], legend: o.leg === false ? null : cs.filter((c) => c.lab).map((c) => [c.lab, c.color, c.dash]), series: cs.map((c) => ({ x: c.b.lf, y: c.b.mag, color: c.color, width: c.width || 3.4, dash: c.dash })) });
    const py = B.y + hm + g - 22;
    const ph = K.plot(ctx, { x: B.x, y: py, w: B.w, h: hp }, { xlim: [x0, x1], ylim: o.ph, xticks: xt, yticks: rng(o.ph[0], o.ph[1], 90), ylabel: 'phase, °', ylabelOff: 58, xlabel: o.xl === false ? null : 'frequency, Hz', hlines: [{ v: -180, color: col('--ink2'), width: 1.6, dash: [6, 5] }], series: cs.map((c) => ({ x: c.b.lf, y: c.b.ph, color: c.color, width: c.width || 3.4, dash: c.dash })) });
    ctx.save(); ctx.font = '700 17px ' + K.font; ctx.textBaseline = 'middle';
    for (const m of o.marks || []) { const X = mg.X(Math.log10(m.f)); ctx.strokeStyle = m.color || col('--muted'); ctx.lineWidth = 1.6; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.moveTo(X, B.y); ctx.lineTo(X, B.y + hm); ctx.moveTo(X, py); ctx.lineTo(X, py + hp); ctx.stroke(); ctx.setLineDash([]); if (m.t) { ctx.fillStyle = m.color || col('--muted'); ctx.textAlign = m.al || 'left'; K.ctext(ctx, m.t, X + (m.al === 'right' ? -7 : 7), B.y + (m.dy || 14)); } }
    if (o.m) {
      const arrow = (X, y0, y1, c, t, side) => { if (Math.abs(y1 - y0) < 3) return; const far = Math.abs(y1 - y0) < 22 ? -20 : 0; ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(X, y0); ctx.lineTo(X, y1); ctx.stroke(); ctx.textAlign = side < 0 ? 'right' : 'left'; ctx.fillText(t, X + side * 9, (y0 + y1) / 2 + far); };
      const lim = (v, a, b) => Math.max(a, Math.min(b, v)), pc = o.m.pm > 0 ? col('--good') : col('--bad');
      if (o.m.fc) { const X = mg.X(Math.log10(o.m.fc)); ctx.fillStyle = col('--ink'); ctx.beginPath(); ctx.arc(X, mg.Y(0), 6, 0, 7); ctx.fill(); arrow(X, ph.Y(-180), ph.Y(lim(o.m.pm - 180, o.ph[0], o.ph[1])), pc, 'PM', 1); }
      if (o.m.f180 && o.m.f180 < o.f1) { const X = mg.X(Math.log10(o.m.f180)); arrow(X, mg.Y(0), mg.Y(lim(-o.m.gm, o.mag[0], o.mag[1])), o.m.gm > 0 ? col('--good') : col('--bad'), 'GM', 1); }
    }
    ctx.restore(); return { mg, ph, cs, f0: o.f0, f1: o.f1, dot(cx, i, f, cl) { const b = cs[i].b, q = Math.log10(f), a = K.at({ x: b.lf, y: b.mag }, q), p = K.at({ x: b.lf, y: b.ph }, q); if (a > o.mag[0] && a < o.mag[1]) ball(cx, mg.X(q), mg.Y(a), cl); if (p > o.ph[0] && p < o.ph[1]) ball(cx, ph.X(q), ph.Y(p), cl); } };
  }
  // load-step response of the closed loop: −Zo/(1 + Gc·G), in volts per ampere
  const loadStep = (P, C, ts) => stepResp({ n: pm(P.Z.n, C.d).map((v) => -v), d: pa(pm(P.G.d, C.d), pm(P.G.n, C.n)) }, ts);

  // ---------- circuits with extra symbols: CIRCS.x.extra = [[tag, attrs], ...] drawn on top ----------
  SIMS.cx = function (host, cfg) { const r = SIMS.circ(host, cfg), T = CIRCS[cfg.c]; const g = K.s('g'); for (const [t, a] of T.extra || []) g.append(t === 'stext' ? K.stext(a, a.t) : K.s(t, a)); host.querySelector('svg.sch').append(g); return r; };
  const X = {
    dia: (x, y, kind) => { const l = [['path', { class: 'box', d: `M${x},${y - 32} L${x + 32},${y} L${x},${y + 32} L${x - 32},${y} Z` }]]; if (kind === 'v') l.push(['path', { class: 'part', d: `M${x - 6},${y - 12} h12 M${x},${y - 18} v12 M${x - 6},${y + 13} h12` }]); else l.push(['path', { class: 'part', d: `M${x - 16},${y} h28 M${x + 4},${y - 7} l9,7 l-9,7` }]); return l; },
    gnd: (x, y) => [['path', { class: 'part', d: `M${x},${y} v10 M${x - 16},${y + 10} h32 M${x - 10},${y + 16} h20 M${x - 4},${y + 22} h8` }]],
    amp: (x, y, h, w) => [['path', { class: 'box', d: `M${x},${y - h / 2} V${y + h / 2} L${x + w},${y} Z` }], ['path', { class: 'part', d: `M${x + 10},${y - h / 4} h14 M${x + 10},${y + h / 4} h14 M${x + 17},${y + h / 4 - 7} v14` }]],
    npn: (x, y) => [['path', { class: 'part', style: 'stroke-width:4.5', d: `M${x},${y - 24} v48` }], ['path', { class: 'part', d: `M${x},${y - 10} L${x + 34},${y - 36} M${x},${y + 10} L${x + 34},${y + 36}` }], ['path', { class: 'dot', d: `M${x + 34},${y + 36} l-15,-3 l8,-11 Z` }]],
  };

  // ---------- block diagrams ----------
  /* D = { vb, b:[[id,x,y,w,h,'label\nline 2']], sum:[[id,x,y,[['+',dx,dy],['−',dx,dy]]]], l:[[id,[[x,y],...],noArrow]], t:[[x,y,'text',{cls,an,id}]], hl:{1:['id',...]} } */
  SIMS.blk = function (host, cfg) {
    const D = BLK[cfg.b], sv = K.s('svg', { class: 'sch bdg', style: 'display:block', viewBox: cfg.vb || D.vb }), E = {}; host.style.minHeight = 0;
    const put = (id, e) => { (E[id] = E[id] || []).push(e); sv.append(e); };
    for (const [id, p, na] of D.l || []) { const n = p.length, a = p[n - 2], b = p[n - 1], r = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / PI, g = K.s('g', {}, K.s('polyline', { class: 'wire', points: K.pts(p) })); if (!na) g.append(K.s('path', { class: 'ah', d: 'M-13,-6.5 L0,0 L-13,6.5 Z', transform: `translate(${b[0]},${b[1]}) rotate(${r})` })); put(id, g); }
    for (const [id, x, y, w, h, t] of D.b || []) { const g = K.s('g', {}, K.s('rect', { class: 'box', x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 4 })); String(t).split('\n').forEach((q, i, a) => g.append(K.stext({ class: 'lbl', x, y: y + 6 + (i - (a.length - 1) / 2) * 22, 'text-anchor': 'middle' }, q))); put(id, g); }
    for (const [id, x, y, s] of D.sum || []) { const g = K.s('g', {}, K.s('circle', { class: 'box', cx: x, cy: y, r: 20 })); s.forEach(([t, dx, dy]) => g.append(K.s('text', { class: 'lbl', x: x + dx, y: y + dy + 6, 'text-anchor': 'middle', text: t }))); put(id, g); }
    for (const [x, y, t, o] of D.t || []) put((o && o.id) || '_', K.stext({ class: (o && o.cls) || 'lbl', x, y, 'text-anchor': (o && o.an) || 'middle' }, t));
    for (const [id, tag, a] of D.x || []) put(id, K.s(tag, a));
    host.append(sv); const hl = cfg.hl || D.hl || {}, ks = Object.keys(hl).map(Number);
    const paint = (k) => { const on = new Set(hl[k] || []); for (const id in E) E[id].forEach((e) => e.classList.toggle('hi', on.has(id))); };
    // D.run = [[points, seconds per lap, colour]]: a signal that travels around the loop
    const rs = (D.run || []).map(([p, sec, cl]) => { const el = K.s('circle', { r: 9, fill: `var(${cl})`, stroke: 'var(--paper)', 'stroke-width': 2.5, cx: p[0][0], cy: p[0][1] }), q = [0]; for (let i = 1; i < p.length; i++) q.push(q[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); if (!K.still) sv.append(el); return { p, q, sec, el, t: 0 }; });
    const L = K.loop((dt) => rs.forEach((r) => { r.t = (r.t + dt / r.sec) % 1; const s = r.t * r.q[r.q.length - 1]; let i = 1; while (r.q[i] < s) i++; const u = (s - r.q[i - 1]) / (r.q[i] - r.q[i - 1]); r.el.setAttribute('cx', r.p[i - 1][0] + u * (r.p[i][0] - r.p[i - 1][0])); r.el.setAttribute('cy', r.p[i - 1][1] + u * (r.p[i][1] - r.p[i - 1][1])); }));
    paint(0); return { steps: ks.length ? Math.max(...ks) : 0, step: paint, start() { if (rs.length && !K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else if (rs.length) L.start(); } };
  };
  const BLK = {};
  document.head.append(K.h('style', { html: '.bdg .ah{fill:var(--ink2)} .bdg .hi .box,.bdg .box.hi{stroke:var(--accent);stroke-width:4} .bdg .hi .wire{stroke:var(--accent);stroke-width:4} .bdg .hi .ah{fill:var(--accent)} .bdg .hi .lbl,.bdg text.hi{fill:var(--accent)} .ob{border-top:.055em solid currentColor;display:inline-block;line-height:.92;padding-top:.04em} html .slide .sch .lbl,html .slide .sch .vtxt{font-size:21px} .slide .sch .lbl.sm{font-size:19px!important} .slide .bdg .lbl{font-size:22px} .slide .sch .capv{font-size:18px} .slide .fxc{flex:1 1 auto} .p1 .tight .fxc{padding:8px 12px 10px} .p1 .tight .fxc .eq{font-size:23px} .nums>div>b:first-child{line-height:1.2!important} [data-sim="circ"]>svg.sch,[data-sim="cx"]>svg.sch{display:block} .p1 .tcard.use{border-top:4px solid var(--good)}' }));
  // canvas figure; o.over(ctx, g, tau, k) is drawn on top in a loop of o.live seconds, g = what paint returned
  const canv = (host, w, h, paint, o) => {
    const cv = K.canvas(w, h), b = document.createElement('canvas'), bc = b.getContext('2d'); b.width = cv.el.width; b.height = cv.el.height; host.append(cv.el); let k = 0, g = null, tau = 0; o = o || {};
    const go = () => { cv.clear(); g = paint(cv.ctx, cv, k); if (o.over) { bc.clearRect(0, 0, b.width, b.height); bc.drawImage(cv.el, 0, 0); if (!K.still) o.over(cv.ctx, g, tau, k); } };
    const L = o.over ? K.loop((dt) => { tau = (tau + dt / (o.live || 8)) % 1; cv.clear(); cv.ctx.drawImage(b, 0, 0, cv.w, cv.h); o.over(cv.ctx, g, tau, k); }) : null;
    K.onTheme(go); go(); return { steps: o.steps || 0, step(q) { k = q; go(); }, start() { if (L && !K.calm) L.start(); }, stop() { if (L) L.stop(); }, toggle() { if (L) { if (L.on) L.stop(); else L.start(); } } };
  };
  const ball = (ctx, x, y, c) => { ctx.fillStyle = c || col('--accent'); ctx.beginPath(); ctx.arc(x, y, 8.5, 0, 7); ctx.fill(); ctx.fillStyle = col('--paper'); ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); };
  // what lies in the future is pale: r = {x, y, w, h}
  const future = (ctx, X, r) => { ctx.save(); ctx.globalAlpha = 0.86; ctx.fillStyle = col('--paper'); ctx.fillRect(X, r.y, r.x + r.w - X, r.h); ctx.restore(); };
  const hold = (tau) => Math.min(1, tau * 1.25);
  // ================= case study: 12 V to 24 V, 2 A, 48 kHz =================
  const FS = 48e3, B0 = { Vin: 12, D: 0.5, L: 1e-4, C: 680e-6, R: 12 }, PL = boost(B0), KD = { K: 105, z: 300, p1: 4700, p2: 24000 }, CD = typ(KD.K, [KD.z, KD.z], [KD.p1, KD.p2]);
  const PARTS = { R1: 1e4, R2: 510, R3: 120, C1: 1e-6, C2: 68e-9, C3: 56e-9 };
  // exact networks (ideal op-amp, sign of the inversion left out)
  function net(q, t) {
    const { R1, R2, R3, C1, C2, C3 } = q; if (t === 1) return { g: typ(1 / (R1 * C1), [], []), K: 1 / (R1 * C1), z: [], p: [] };
    const Cs = C1 + C2, r = { K: 1 / (R1 * Cs), z: [1 / (W2 * R2 * C1)], p: [Cs / (W2 * R2 * C1 * C2)] }; if (t === 3) { r.z.push(1 / (W2 * (R1 + R3) * C3)); r.p.push(1 / (W2 * R3 * C3)); }
    r.g = typ(r.K, r.z, r.p); return r;
  }
  window.CDE = { FS, B0, PL, CD, PARTS, net, boost, typ };

  // ================= circuits =================
  CIRCS.plant = {
    title: 'Boost converter of the case study', vb: '0 12 760 440',
    parts: [['V', 'V', 90, 230, { lab: 'V_in', side: 'left', pol: 1 }], ['L', 'L', 215, 70, { rot: -90, lab: 'L = 100 µH' }], ['sw', 'S', 340, 230, { lab: 'S' }], ['d', 'D', 450, 70, { rot: 90, lab: 'D' }], ['C', 'C', 540, 230, { lab: 'C', side: 'left' }], ['R', 'R', 650, 230, { lab: 'R' }]],
    wires: [['V.a', [90, 70], 'L.a'], ['L.b', 'D.b'], [[340, 70], 'S.a'], ['S.b', [340, 390]], ['V.b', [90, 390], [650, 390], 'R.b'], ['D.a', [650, 70], 'R.a'], [[540, 70], 'C.a'], ['C.b', [540, 390]], [[240, 230], [303, 230]]],
    dots: [[340, 70], [340, 390], [540, 70], [540, 390]], labels: [[60, 262, '12 V', { an: 'end', cls: 'capv' }], [514, 262, '680 µF', { an: 'end', cls: 'capv' }], [668, 262, '12 Ω', { an: 'start', cls: 'capv' }], [232, 224, 'd', { an: 'end' }], [215, 108, 'i_L →', {}], [690, 130, 'V_o', { an: 'start' }], [690, 156, '24 V', { an: 'start' }], [340, 426, 'f_s = 48 kHz', {}]],
    states: { on: { on: ['S'], flow: [['V', [90, 70], 'L', [340, 70], 'S', [340, 390], [90, 390], 'V.b'], { p: ['C', [540, 70], [650, 70], 'R', [650, 390], [540, 390], 'C.b'], c: 2 }] }, off: { flow: [['V', [90, 70], 'L', 'D', [650, 70], 'R', [650, 390], [90, 390], 'V.b']] } },
  };
  function ampnet(t, v) {
    const V = (k) => (v ? { val: v[k] } : {}), H = (id, x, y, side, k, len) => [k, id, x, y, Object.assign({ rot: -90, len: len || 100, lab: id[0] + '_' + id.slice(1), side: side || 'top' }, V(id))];
    const parts = [['R', 'R1', 190, 250, { rot: -90, len: 120, lab: v ? 'R_1 = 10 kΩ' : 'R_1', side: 'bottom' }], ['R', 'Rl', 330, 335, { len: 110, lab: 'R_low', side: 'left' }], ['V', 'Vr', 412, 398, Object.assign({ len: 80, k: 0.9, lab: v ? 'V_ref = 2.5 V' : 'V_ref' }, {})]];
    const wires = [[[50, 250], 'R1.a'], ['R1.b', [450, 250]], [[330, 250], 'Rl.a'], [[450, 330], [412, 330], 'Vr.a'], [[590, 290], [790, 290]]], dots = [[330, 250], [400, 250], [650, 290]];
    if (t === 1) { parts.push(H('C1', 525, 150, 'top', 'C')); wires.push([[400, 250], [400, 150], 'C1.a'], ['C1.b', [650, 150], [650, 290]]); }
    else { parts.push(H('R2', 470, 60, 'top', 'R'), H('C1', 580, 60, 'top', 'C'), H('C2', 525, 160, 'top', 'C')); wires.push([[400, 250], [400, 60], 'R2.a'], ['R2.b', 'C1.a'], ['C1.b', [650, 60], [650, 290]], [[400, 160], 'C2.a'], ['C2.b', [650, 160]]); dots.push([400, 160], [650, 160]); }
    if (t === 3) { parts.push(H('R3', 140, 135, 'top', 'R'), H('C3', 250, 135, 'top', 'C')); wires.push([[80, 250], [80, 135], 'R3.a'], ['R3.b', 'C3.a'], ['C3.b', [330, 135], [330, 250]]); dots.push([80, 250]); }
    return { title: 'Type ' + t + ' compensator', vb: t === 1 ? '10 85 830 390' : '10 -5 830 480', parts, wires, dots, labels: v ? [[312, 366, v.Rl, { an: 'end', cls: 'capv' }]] : [], terms: [[50, 250, 'V_o', 'top'], [790, 290, 'V_c', 'top']], extra: [...X.amp(450, 290, 160, 140), ...X.gnd(330, 390), ...X.gnd(412, 438)] };
  }
  CIRCS.t1 = ampnet(1); CIRCS.t2 = ampnet(2); CIRCS.t3 = ampnet(3); CIRCS.t3v = ampnet(3, { R1: '10 kΩ', R2: '510 Ω', R3: '120 Ω', C1: '1 µF', C2: '68 nF', C3: '56 nF', Rl: '1.15 kΩ' });

  // UC3843 with the current-sense network. CS line at y = 330, ground rail at y = 450
  function uc(pins, parts, wires, dots, extra, more) {
    return Object.assign({
      title: 'UC3843 and current sense', vb: '35 28 730 462', parts: [['box', 'ic', 110, 255, { w: 130, h: 390, lab: '' }], ['sw', 'Q', 640, 200, { lab: 'S' }], ['R', 'Rcs', 640, 390, { lab: 'R_cs' }], ['R', 'Rf', 540, 330, { rot: -90, len: 100, lab: 'R_f' }], ...parts],
      wires: [[[640, 45], 'Q.a'], ['Q.b', [640, 330], 'Rcs.a'], ['Rf.b', [640, 330]], [[175, 330], 'Rf.a'], ['Cf.b', [cfx(parts), 450], [640, 450], 'Rcs.b'], ...wires], dots: [[640, 330], [cfx(parts), 330], ...dots],
      labels: [[110, 50, 'UC3843', {}], [166, 336, 'CS', { an: 'end' }], ...pins.map(([y, t]) => [166, y + 6, t, { an: 'end' }]), [656, 62, 'i_L ↓', { an: 'start' }]], extra: [...X.gnd(500, 450), ...extra],
    }, more || {});
  }
  const cfx = (parts) => parts.find((p) => p[1] === 'Cf')[2];
  CIRCS.ucp = uc([[130, 'V_ref']], [['R', 'Rp', 250, 230, { len: 120, lab: 'R_p' }], ['C', 'Cf', 380, 390, { lab: 'C_f' }]], [[[175, 130], [250, 130], 'Rp.a'], ['Rp.b', [250, 330]], [[560, 200], [603, 200]]], [[250, 330]], [], {
    states: { sense: { on: ['Q'], dim: ['Rp'], flow: [[[640, 45], 'Q', [640, 330], 'Rcs', [640, 450]]] }, off: { on: ['Q'], flow: [[[640, 45], 'Q', [640, 330], 'Rcs', [640, 450]], { p: [[175, 130], [250, 130], 'Rp', [250, 330], 'Rf', [640, 330]], c: 2 }] }, idle: { flow: [{ p: [[175, 130], [250, 130], 'Rp', [250, 330], 'Rf', [640, 330], 'Rcs', [640, 450]], c: 2 }] } } });
  CIRCS.ucp.labels.push([552, 206, 'gate', { an: 'end' }]);
  const osc = [['R', 'RT', 250, 145, { len: 90, k: 0.85, lab: 'R_T' }], ['C', 'CT', 250, 235, { len: 70, k: 0.8, lab: 'C_T', side: 'left' }]], oscw = [['RT.b', 'CT.a'], [[175, 195], [250, 195]], [[560, 200], [603, 200]]];
  CIRCS.ucr = uc([[90, 'V_ref'], [195, 'RT/CT']], [...osc, ['C', 'Cf', 300, 390, { lab: 'C_f' }], ['R', 'Rse', 400, 262, { len: 135, lab: 'R_se' }]], [...oscw, [[175, 90], [250, 90], 'RT.a'], [[250, 195], 'Rse.a']], [[250, 195], [400, 330]], X.gnd(250, 270), {
    states: { load: { on: ['Q'], flow: [[[640, 45], 'Q', [640, 330], 'Rcs', [640, 450]], { p: [[250, 195], [400, 195], 'Rse', [400, 330], 'Rf', [640, 330]], c: 2 }] } } });
  CIRCS.uce = uc([[90, 'V_ref'], [195, 'RT/CT']], [...osc, ['C', 'Cf', 300, 390, { lab: 'C_f' }], ['R', 'Rse', 414, 280, { len: 98, lab: 'R_se' }]], [...oscw, [[175, 90], [414, 90], [414, 159]], [[250, 90], 'RT.a'], [[250, 195], [380, 195]]], [[250, 195], [250, 90], [414, 330]], [...X.gnd(250, 270), ...X.npn(380, 195)], {
    states: { load: { on: ['Q'], flow: [[[640, 45], 'Q', [640, 330], 'Rcs', [640, 450]], { p: [[175, 90], [414, 90], [414, 159], [380, 185], [380, 205], [414, 231], 'Rse', [414, 330], 'Rf', [640, 330]], c: 2 }] } } });
  CIRCS.ucr.labels.push([552, 206, 'gate', { an: 'end' }]); CIRCS.uce.labels.push([552, 206, 'gate', { an: 'end' }]);
  CIRCS.ucg = uc([[110, 'OUT']], [['d', 'Dr', 275, 165, { rot: -90, len: 110, lab: 'D_r' }], ['R', 'Rr', 275, 225, { rot: -90, len: 110, lab: 'R_r', side: 'bottom', dy: -2 }], ['C', 'Cr', 390, 235, { len: 80, k: 0.8, lab: 'C_r', side: 'left' }], ['R', 'Rse', 450, 262, { len: 135, lab: 'R_se' }], ['R', 'Rg', 520, 110, { rot: -90, len: 90, lab: 'R_g' }], ['C', 'Cf', 270, 390, { lab: 'C_f' }]],
    [[[175, 110], 'Rg.a'], ['Rg.b', [585, 110], [585, 200], [603, 200]], [[220, 110], [220, 225]], [[330, 165], [330, 225]], [[330, 195], 'Rse.a']], [[220, 110], [220, 165], [330, 195], [390, 195], [450, 330]], X.gnd(390, 275), {
    states: { charge: { on: ['Q'], flow: [[[640, 45], 'Q', [640, 330], 'Rcs', [640, 450]], { p: [[175, 110], [220, 110], [220, 225], 'Rr', [330, 225], [330, 195], [390, 195], 'Cr'], c: 2 }], txt: [[420, 182, 'ramp', {}]] }, inject: { on: ['Q'], flow: [[[640, 45], 'Q', [640, 330], 'Rcs', [640, 450]], { p: [[330, 195], 'Rse.a', 'Rse', [450, 330], 'Rf', [640, 330]], c: 2 }], txt: [[420, 182, 'ramp', {}]] }, reset: { flow: [{ p: ['Cr.b', 'Cr', [390, 195], [330, 195], [330, 165], 'Dr', [220, 165], [220, 110], [175, 110]], c: 3 }], txt: [[420, 182, 'ramp', {}]] } } });

  // ================= block diagrams =================
  BLK.sys = {
    vb: '0 20 1180 330',
    l: [['ref', [[30, 130], [110, 130]]], ['gc', [[150, 130], [250, 130]]], ['pwm', [[450, 130], [540, 130]]], ['ps', [[720, 130], [810, 130]]], ['ps', [[1010, 130], [1150, 130]]], ['sens', [[1080, 130], [1080, 280], [700, 280]]], ['sens', [[510, 280], [130, 280], [130, 150]]]],
    b: [['gc', 350, 130, 200, 84, 'Controller\nG_c(s)'], ['pwm', 630, 130, 180, 84, 'PWM\nmodulator'], ['ps', 910, 130, 200, 84, 'Power stage\nG_vd(s)'], ['sens', 605, 280, 190, 60, 'Sensor']], sum: [['ref', 130, 130, [['+', -10, 0], ['−', 0, 10]]]],
    t: [[34, 112, 'V_ref', { an: 'start', id: 'ref' }], [495, 112, 'v_c', { id: 'pwm' }], [765, 112, 'd', { id: 'ps' }], [1120, 112, 'V_o', { id: 'ps' }]],
    run: [[[[150, 130], [1080, 130], [1080, 280], [130, 280], [130, 150]], 6, '--accent']], hl: { 0: [], 1: ['ps'], 2: ['gc'], 3: ['pwm', 'sens'] },
  };
  const tri = (id, x, y, h, w) => X.amp(x, y, h, w).map(([t, a]) => [id, t, a]);
  BLK.uc = {
    vb: '0 5 1180 500',
    l: [['osc', [[90, 80], [170, 80]]], ['osc', [[350, 80], [820, 80], [820, 205], [850, 205]]], ['ea', [[90, 275], [190, 275]]], ['ea', [[130, 215], [190, 215]]], ['ea', [[310, 245], [420, 245]]], ['ea', [[350, 245], [350, 345], [90, 345]]], ['cs', [[590, 245], [660, 245]]], ['cs', [[90, 440], [620, 440], [620, 305], [660, 305]]], ['la', [[770, 275], [850, 275]]], ['la', [[930, 240], [980, 240]]], ['la', [[1080, 240], [1140, 240]]], ['pw', [[1140, 80], [1080, 80]]]],
    b: [['osc', 260, 80, 180, 60, 'Oscillator'], ['cs', 505, 245, 170, 84, '− 2 diodes, ÷ 3\nmax. 1 V'], ['la', 890, 240, 80, 120, ''], ['la', 1030, 240, 100, 70, 'Driver'], ['pw', 980, 80, 200, 60, '5 V ref., UVLO']],
    t: [[84, 87, 'RT/CT', { an: 'end', id: 'osc' }], [84, 282, 'V_FB', { an: 'end', id: 'ea' }], [84, 352, 'COMP', { an: 'end', id: 'ea' }], [84, 447, 'CS', { an: 'end', id: 'cs' }], [124, 222, '2.5 V', { an: 'end', id: 'ea' }], [1146, 247, 'OUT', { an: 'start', id: 'la' }], [1146, 87, 'V_CC', { an: 'start', id: 'pw' }], [868, 212, 'S', { id: 'la' }], [868, 282, 'R', { id: 'la' }], [890, 330, 'PWM latch', { id: 'la' }], [580, 66, 'clock', { id: 'osc' }], [235, 330, 'error amplifier', { an: 'middle', id: 'ea', cls: 'lbl' }], [725, 370, 'comparator', { id: 'cs' }]],
    x: [['ea', 'path', { class: 'box', d: 'M190,185 V305 L310,245 Z' }], ['ea', 'path', { class: 'part', d: 'M200,215 h14 M207,208 v14 M200,275 h14' }], ['cs', 'path', { class: 'box', d: 'M660,215 V335 L770,275 Z' }], ['cs', 'path', { class: 'part', d: 'M670,245 h14 M670,305 h14 M677,298 v14' }]],
    run: [[[[90, 440], [620, 440], [620, 305], [690, 305], [770, 275], [850, 275], [930, 240], [1140, 240]], 4, '--accent'], [[[170, 80], [820, 80], [820, 205], [850, 205], [930, 240], [1140, 240]], 4, '--s1']], hl: { 0: [], 1: ['osc'], 2: ['ea'], 3: ['cs'], 4: ['la'] },
  };

  // ================= plant =================
  SIMS.cplant = (host, cfg) => canv(host, cfg.w || 1010, cfg.h || 600, (ctx, cv, k) => {
    const mk = [{ f: PL.f0, t: '305 Hz: resonance', color: col('--s1'), al: 'right' }]; if (k >= 1) mk.push({ f: PL.fz, t: '4.78 kHz: RHP zero', color: col('--accent') });
    const g = bodePanel(ctx, { x: 80, y: 30, w: cv.w - 96, h: cv.h - 88 }, { f0: 10, f1: 1e5, mag: [-40, 60], ph: [-270, 0], c: [{ g: PL.G, color: col('--ink') }], marks: mk });
    if (k >= 2) { const m = 20 * Math.log10(K.cx.abs(ev(PL.G)([0, W2 * 1e3]))), x = g.mg.X(3), y = g.mg.Y(m); ctx.fillStyle = col('--s4'); ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.fill(); ctx.font = '700 20px ' + K.font; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText('1 kHz: +' + m.toFixed(0) + ' dB', x + 14, y - 4); }
    return g;
  }, { steps: 2, live: 9, over: (ctx, g, tau) => g.dot(ctx, 0, Math.pow(10, 1 + 4 * tau), col('--accent')) });

  // Bode plot of one compensator type, with the values of the final design
  SIMS.ctype = (host, cfg) => canv(host, cfg.w || 640, cfg.h || 600, (ctx, cv) => {
    const q = net(PARTS, cfg.t), mk = q.z.map((f, i) => ({ f, t: i ? '' : cfg.t === 3 ? 'zeros' : 'zero', color: col('--good'), al: 'right' })).concat(q.p.map((f, i) => ({ f, t: cfg.t === 3 ? (i ? 'p2' : 'p1') : 'pole', color: col('--accent') })));
    return bodePanel(ctx, { x: 80, y: 30, w: cv.w - 96, h: cv.h - 88 }, { f0: 10, f1: 1e5, mag: [-80, 40], ph: [-180, 90], c: [{ g: q.g, color: col('--ink') }], marks: mk });
  }, { live: 9, over: (ctx, g, tau) => g.dot(ctx, 0, Math.pow(10, 1 + 4 * tau), col('--accent')) });

  // ---------- loop panel shared by the design labs ----------
  const RO = [{ id: 'fc', label: 'Crossover f<sub>c</sub>' }, { id: 'pm', label: 'Phase margin' }, { id: 'gm', label: 'Gain margin' }, { id: 's', label: 'Closed loop' }];
  const loopOver = { live: 7, over({ ctx, g, tau }) { const t = g.tm * hold(tau); future(ctx, g.o.X(t), g.r); if (t <= g.q.x[g.q.x.length - 1]) ball(ctx, g.o.X(t), g.o.Y(K.at(g.q, t)), g.c); } };
  function loopDraw({ ctx, cv, ro }, P, C, o) {
    o = o || {}; const T = tmul(P.G, C), b = K.bode(ev(T), 10, 1e5, 500), m = margins(b), ok = clStable(T), w2 = 290, bw = cv.w - w2 - 176, tm = o.tm || (ok ? (m.fc < 100 ? 30 : 5) : 2);
    bodePanel(ctx, { x: 80, y: 34, w: bw, h: cv.h - 92 }, { f0: 10, f1: 1e5, mag: [-60, 80], ph: [-360, 90], c: [{ g: P.G, color: col('--s1'), width: 2.4, dash: [8, 6], lab: 'plant' }].concat(o.ref ? [{ g: tmul(P.G, o.ref), color: col('--s4'), width: 3, dash: [3, 4], lab: 'target loop' }] : [{ g: C, color: col('--s4'), width: 2.4, dash: [3, 4], lab: 'compensator' }], [{ b, color: col('--ink'), lab: 'loop' }]), m });
    const t = K.lin(0, tm * 1e-3, 900); let y = loadStep(P, C, t), mx = Math.max(...y.map(Math.abs)), lim = !ok ? 1 : [0.3, 0.6, 1, 2, 4, 8].find((v) => v >= mx) || 8; const cut = y.findIndex((v) => Math.abs(v) >= lim * 1.05); if (!ok && cut > 0) y = y.slice(0, cut);
    const x = t.map((v) => v * 1e3).slice(0, y.length), r = { x: 80 + bw + 96, y: 34, w: w2 - 20, h: cv.h - 92 }, c = ok ? col('--ink') : col('--bad');
    const p = K.plot(ctx, r, { xlim: [0, tm], ylim: [-lim, lim], xticks: [0, tm / 2, tm], yticks: [-lim, 0, lim].map((v) => [v, String(v).replace('-', '−')]), title: 'output after +1 A of load', ylabel: 'V', ylabelOff: 58, xlabel: 'time, ms', hlines: [{ v: 0, color: col('--muted'), dash: [4, 4] }], series: [{ x, y, color: c, width: 3 }] });
    ro.fc(kf(m.fc)); ro.pm(sg(m.pm, 0, '°'), m.pm >= 45 ? 'good' : m.pm < 30 ? 'warn' : ''); ro.gm(m.gm == null ? '∞' : sg(m.gm, 1, ' dB'), m.gm == null || m.gm > 6 ? 'good' : m.gm < 3 ? 'warn' : ''); ro.s(ok ? 'stable' : 'unstable', ok ? 'good' : 'warn');
    return { o: p, r, tm, q: { x, y }, c, m };
  }
  const TX = { 1: '<b>Type I:</b> the integrator adds −90° to a plant that is already at −180°. Only a very slow loop is stable.', 2: '<b>Type II:</b> one zero gives at most 90° back. Not enough for the double pole and the RHP zero.', 3: '<b>Type III:</b> two zeros give up to 180°. The crossover can be above the resonance.' };
  SIMS.cthree = (host, cfg) => K.lab(host, Object.assign({
    side: 370, h: cfg.h || 640, ctl: [{ id: 't', type: 'seg', label: 'Compensator', options: [[1, 'Type I'], [2, 'Type II'], [3, 'Type III']], value: 1 }, { id: 'k', label: 'Gain K', min: 0, max: 2.7, step: 0.02, value: 0.3, fmt: (v) => (v < 1 ? Math.pow(10, v).toFixed(1) : Math.pow(10, v).toFixed(0)) }], ro: RO, text: ' ',
    steps: [{ t: 1, k: 0.3 }, { t: 1, k: 2.02 }, { t: 2, k: 2.02 }, { t: 3, k: 2.02 }],
    draw(a) { const { P } = a; host.querySelector('.modecap').innerHTML = TX[P.t]; return loopDraw(a, PL, typ(Math.pow(10, P.k), [[], [300], [300, 300]][P.t - 1], [[], [4700], [4700, 24000]][P.t - 1])); },
  }, loopOver));
  const lg = (id, label, a, b, v) => ({ id, label, min: a, max: b, step: 0.001, value: Math.log10(v), fmt: (q) => kf(Math.pow(10, q)) }), L10 = Math.log10;
  SIMS.cdes = (host, cfg) => K.lab(host, Object.assign({
    side: 370, h: cfg.h || 640, ctl: [{ id: 'k', label: 'Gain K', min: 1, max: 2.7, step: 0.01, value: L10(105), fmt: (v) => Math.pow(10, v).toFixed(0) }, lg('z', 'Double zero', 2, 5, 300), lg('a', 'Pole 1', 3, 5.5, 4700), lg('b', 'Pole 2', 3.5, 5.5, 24000)], ro: RO,
    steps: cfg.steps || [{ k: L10(105), z: 5, a: 5.5, b: 5.5 }, { k: L10(105), z: L10(300), a: 5.5, b: 5.5 }, { k: L10(105), z: L10(300), a: L10(4700), b: 5.5 }, { k: L10(105), z: L10(300), a: L10(4700), b: L10(24000) }, { k: L10(50), z: L10(200), a: L10(15000), b: L10(24000) }],
    draw(a) { const { P } = a, f = (q) => Math.pow(10, q); return loopDraw(a, PL, typ(f(P.k), [f(P.z), f(P.z)], [f(P.a), f(P.b) * 1.003])); },
  }, loopOver));

  // ================= component values =================
  SIMS.cmatch = function (host) {
    const e = net(PARTS, 3), { R1, R2, R3, C1, C2, C3 } = PARTS, row = (n, f, t, s, x) => `<tr><td><b>${n}</b></td><td>${f}</td><td class="c">${t}</td><td class="c">${s}</td><td class="c">${x}</td></tr>`;
    host.innerHTML = `<table class="tb md"><tr><th></th><th>simple formula</th><th class="c">wanted</th><th class="c">simple</th><th class="c">exact</th></tr>
      ${row('K', '1/(R<sub>1</sub>C<sub>1</sub>)', 105, (1 / (R1 * C1)).toFixed(0), e.K.toFixed(0))}${row('zero 1', '1/(2πR<sub>2</sub>C<sub>1</sub>)', '300 Hz', kf(e.z[0]), kf(e.z[0]))}${row('zero 2', '1/(2πR<sub>1</sub>C<sub>3</sub>)', '300 Hz', kf(1 / (W2 * R1 * C3)), kf(e.z[1]))}${row('pole 1', '1/(2πR<sub>2</sub>C<sub>2</sub>)', '4.70 kHz', kf(1 / (W2 * R2 * C2)), kf(e.p[0]))}${row('pole 2', '1/(2πR<sub>3</sub>C<sub>3</sub>)', '24.0 kHz', kf(1 / (W2 * R3 * C3)), kf(e.p[1]))}</table>`; return {};
  };
  SIMS.crc = (host, cfg) => K.lab(host, Object.assign({
    side: 400, h: cfg.h || 640, ctl: [{ id: 'R2', label: 'R<sub>2</sub>', min: 100, max: 2000, step: 10, value: 510, fmt: (v) => v + ' Ω' }, { id: 'R3', label: 'R<sub>3</sub>', min: 20, max: 1000, step: 10, value: 120, fmt: (v) => v + ' Ω' }, { id: 'C1', label: 'C<sub>1</sub>', min: 0.2, max: 3, step: 0.05, value: 1, fmt: (v) => v.toFixed(2) + ' µF' }, { id: 'C2', label: 'C<sub>2</sub>', min: 5, max: 200, step: 1, value: 68, fmt: (v) => v + ' nF' }, { id: 'C3', label: 'C<sub>3</sub>', min: 10, max: 200, step: 1, value: 56, fmt: (v) => v + ' nF' }],
    ro: [{ id: 'k', label: 'K' }, { id: 'pm', label: 'Phase margin' }, { id: 'z', label: 'Zeros', wide: 1 }, { id: 'p', label: 'Poles', wide: 1 }], text: '', steps: [{ R2: 510, R3: 120, C1: 1, C2: 68, C3: 56 }, { R2: 510, R3: 120, C1: 2, C2: 68, C3: 56 }, { R2: 510, R3: 120, C1: 1, C2: 20, C3: 56 }],
    draw(a) { const { P, ro } = a, q = net({ R1: 1e4, R2: P.R2, R3: P.R3, C1: P.C1 * 1e-6, C2: P.C2 * 1e-9, C3: P.C3 * 1e-9 }, 3), x = q.p.slice(); if (Math.abs(x[0] / x[1] - 1) < 0.003) x[1] *= 1.004; const no = () => {}; const r = loopDraw({ ctx: a.ctx, cv: a.cv, ro: { fc: no, gm: no, s: no, pm: ro.pm } }, PL, typ(q.K, q.z, x), { ref: CD }); ro.k(q.K.toFixed(0)); ro.z(kf(q.z[0]) + ', ' + kf(q.z[1])); ro.p(kf(q.p[0]) + ', ' + kf(q.p[1])); return r; },
  }, loopOver));

  // ================= digital version =================
  function tustin(K0, z, p, Ts) { const c = 2 / Ts, f = (q) => [1 + c / (W2 * q), 1 - c / (W2 * q)]; let b = pm(pm(f(z[0]), f(z[1])), [1, 1]).map((v) => (v * K0) / c), a = pm(pm(f(p[0]), f(p[1])), [1, -1]); const n = a[0]; return { b: b.map((v) => v / n), a: a.map((v) => v / n) }; }
  function digSim(fs, nd, tm) { // linear plant, sampled output, difference equation, duty held for one period; load step of 1 A at t = 0
    const Ts = 1 / fs, D = tustin(KD.K, [KD.z, KD.z], [KD.p1, KD.p2], Ts), n = 24, h = Ts / n, e = [0, 0, 0, 0], u = [0, 0, 0, 0], x = [], y = [], sx = [], sy = [], ux = [], uy = []; let i = 0, v = 0, d = 0, old = 0; const { L, C, R } = B0, Dp = 0.5, Vo = 24, IL = 4;
    for (let k = 0; k * Ts < tm; k++) {
      sx.push(k * Ts * 1e3); sy.push(v); e.pop(); e.unshift(-v); const nu = D.b.reduce((s, q, j) => s + q * e[j], 0) - (D.a[1] * u[0] + D.a[2] * u[1] + D.a[3] * u[2]); u.pop(); u.unshift(nu);
      d = nd ? old : nu; old = nu; ux.push(k * Ts * 1e3); uy.push(d);
      for (let j = 0; j < n; j++) { x.push((k * Ts + j * h) * 1e3); y.push(v); const f = (a, b) => [(Vo * d - Dp * b) / L, (Dp * a - IL * d - b / R - 1) / C], [p1, q1] = f(i, v), [p2, q2] = f(i + (p1 * h) / 2, v + (q1 * h) / 2); i += p2 * h; v += q2 * h; } if (Math.abs(v) > 3) break;
    }
    return { x, y, sx, sy, ux, uy, D };
  }
  const digLoop = (fs, nd) => { const Ts = 1 / fs, D = tustin(KD.K, [KD.z, KD.z], [KD.p1, KD.p2], Ts), G = ev(PL.G); return (s) => { const w = s[1], zi = (k) => [Math.cos(k * w * Ts), -Math.sin(k * w * Ts)], P = (c) => c.reduce((r, q, k) => { const e = zi(k); return [r[0] + q * e[0], r[1] + q * e[1]]; }, [0, 0]), x = (w * Ts) / 2, sc = Math.sin(x) / x, th = x + nd * w * Ts; return K.cx.mul(K.cx.mul(K.cx.div(P(D.b), P(D.a)), G(s)), [sc * Math.cos(th), -sc * Math.sin(th)]); }; };
  Object.assign(window.CDE, { tustin, digSim, digLoop });
  SIMS.cdig = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 480, ctl: [{ id: 'f', label: 'Sampling frequency', min: 24, max: 192, step: 6, value: 48, fmt: (v) => v + ' kHz' }, { id: 'n', type: 'seg', label: 'New duty cycle is used', options: [[0, 'at once'], [1, 'one period later']], value: 0 }], ro: [{ id: 'a', label: 'Analog PM' }, { id: 'd', label: 'Digital PM' }, { id: 'b', label: 'b<sub>0</sub> … b<sub>3</sub>', wide: 1 }, { id: 'c', label: 'a<sub>1</sub> … a<sub>3</sub>', wide: 1 }], steps: [{ f: 48, n: 0 }, { f: 48, n: 1 }, { f: 24, n: 1 }],
    live: 9, over({ ctx, g, tau }) { const t = 1.5 * hold(tau); g.rows.forEach((r) => future(ctx, g.X(t), { x: g.box.x, y: r.top - 4, w: g.box.w, h: r.h + 8 })); let k = 0; while (k + 1 < g.S.sx.length && g.S.sx[k + 1] <= t) k++; ball(ctx, g.X(g.S.sx[k]), g.rows[0].Y(g.S.sy[k])); ball(ctx, g.X(Math.max(t, g.S.sx[k])), g.rows[1].Y(100 * g.S.uy[k]), col('--s1')); },
    draw({ ctx, cv, P, ro }) {
      const fs = P.f * 1e3, S = digSim(fs, P.n, 1.5e-3), t = K.lin(0, 1.5e-3, 500), y = loadStep(PL, CD, t), ac = col('--accent'), um = Math.max(4, Math.ceil(Math.max(...S.uy.map((v) => Math.abs(v))) * 100 * 1.1)), vm = Math.max(0.3, Math.ceil(Math.max(...S.y.map(Math.abs)) * 11) / 10);
      const g = K.stack(ctx, { x: 124, y: 30, w: cv.w - 138, h: cv.h - 86 }, { xlim: [0, 1.5], fs: 20, gap: 26, labx: 62, xticks: [[0, '0'], [0.5, '0.5'], [1, '1'], [1.5, '1.5']], xlabel: 'time after +1 A of load, ms', rows: [{ lab: 'v_o, V', h: 1.5, color: ac, ylim: [-vm, vm], yticks: [[-vm, '−' + vm.toFixed(1)], [0, '0'], [vm, vm.toFixed(1)]], s: [{ x: t.map((v) => v * 1e3), y, color: col('--muted'), width: 2.4, dash: [7, 6] }, { x: S.x, y: S.y, color: col('--ink'), width: 2.6 }] }, { lab: 'd, %', color: col('--s1'), ylim: [-um, um], yticks: [[-um, '−' + um], [0, '0'], [um, '+' + um]], s: [{ x: S.ux, y: S.uy.map((v) => v * 100), step: 1, color: col('--s1') }] }] });
      ctx.fillStyle = ac; S.sx.forEach((q, k) => { if (q > 1.5) return; ctx.beginPath(); ctx.arc(g.X(q), g.rows[0].Y(S.sy[k]), 4, 0, 7); ctx.fill(); });
      ctx.font = '700 18px ' + K.font; ctx.textBaseline = 'top'; ctx.textAlign = 'right'; let lx = cv.w - 14; for (const [s, c] of [['ADC samples', '--accent'], ['digital loop', '--ink'], ['analog loop (dashed)', '--muted']]) { ctx.fillStyle = col(c); ctx.fillText(s, lx, 2); lx -= ctx.measureText(s).width + 26; }
      const ma = margins(K.bode(ev(tmul(PL.G, CD)), 10, 2e4, 400)), md = margins(K.bode(digLoop(fs, P.n), 10, Math.min(2e4, fs * 0.45), 400)), f2 = (v) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(3);
      ro.a(sg(ma.pm, 0, '°')); ro.d(sg(md.pm, 0, '°'), md.pm < 30 ? 'warn' : ''); ro.b(S.D.b.map(f2).join(', ')); ro.c(S.D.a.slice(1).map(f2).join(', ')); return Object.assign(g, { S });
    },
  });

  // ================= ESR =================
  function ripple(rc) { // steady state at 2 A: iL from 3.375 to 4.625 A, two periods
    const T = 1 / FS, x = [], y = [], N = 80; let q = 0; const qs = [], ic = (u) => (u < 0.5 ? -2 : 4.625 - (1.25 * (u - 0.5)) / 0.5 - 2); for (let k = 0; k <= 2 * N; k++) { const u = (k % N) / N; if (k) { const u0 = ((k - 1) % N) / N; q += (ic(u0 + 1e-9) + ic(k % N ? u - 1e-9 : 1 - 1e-9)) / 2 / N * T; } qs.push(q); }
    const m = qs.reduce((a, b) => a + b, 0) / qs.length; for (let k = 0; k <= 2 * N; k++) { const u = (k % N) / N, v = (qs[k] - m) / B0.C; for (const e of k % N === 0 || k % N === N / 2 ? [-1e-9, 1e-9] : [0]) { let w = u + e; if (w < 0) w += 1; x.push((k / N) * T * 1e6); y.push((v + rc * ic(w)) * 1e3); } }
    return { x, y, pp: Math.max(...y) - Math.min(...y) };
  } window.CDE.ripple = ripple;
  SIMS.cesr = (host, cfg) => K.lab(host, {
    side: 380, h: cfg.h || 560, ctl: [{ id: 'r', label: 'ESR of the capacitor', min: 0, max: 120, step: 2, value: 0, fmt: (v) => v + ' mΩ' }], ro: [{ id: 'z', label: 'ESR zero' }, { id: 'pm', label: 'Phase margin' }, { id: 'v', label: 'Output ripple' }, { id: 'gm', label: 'Gain margin' }], text: 'Controller: K = 105, 300 Hz, 4.7 kHz, 24 kHz', steps: [{ r: 0 }, { r: 50 }, { r: 100 }],
    live: 6, over: ({ ctx, g, tau }) => { g.b.dot(ctx, 1, Math.pow(10, 1 + 4 * tau), col('--accent')); K.cursor(ctx, g.w, (2e6 / FS) * tau); },
    draw({ ctx, cv, P, ro }) {
      const rc = P.r * 1e-3, Q = boost(Object.assign({ rc }, B0)), w2 = 320, bw = cv.w - w2 - 180, fz = rc ? 1 / (W2 * rc * B0.C) : null, m = margins(K.bode(ev(tmul(Q.G, CD)), 10, 1e6, 900)), r = ripple(rc), mk = [{ f: PL.fz, t: 'RHP zero', color: col('--muted') }]; if (fz && fz < 9e4) mk.push({ f: fz, t: 'ESR zero', color: col('--good'), dy: 38, al: 'right' });
      const b = bodePanel(ctx, { x: 80, y: 34, w: bw, h: cv.h - 92 }, { f0: 10, f1: 1e5, mag: [-60, 60], ph: [-270, 0], c: [{ g: PL.G, color: col('--ink'), width: 2.6, dash: [8, 6], lab: 'ideal capacitor' }, { g: Q.G, color: col('--good'), lab: 'with ESR' }], marks: mk });
      const x0 = 80 + bw + 104; ctx.font = '650 19px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText('output ripple at 2 A', x0, 28);
      const w = K.stack(ctx, { x: x0, y: 34, w: w2 - 18, h: cv.h - 92 }, { xlim: [0, 2e6 / FS], fs: 19, labx: 62, xticks: [[0, '0'], [1e6 / FS, 'T_s'], [2e6 / FS, '2T_s']], rows: [{ lab: '', ylim: [-300, 300], yticks: [[-200, '−200'], [-100, '−100'], [0, '0'], [100, '100'], [200, '200 mV']], s: [{ x: r.x, y: r.y, color: col('--accent'), width: 3.4 }] }] });
      ro.z(fz ? kf(fz) : 'none'); ro.pm(sg(m.pm, 0, '°'), m.pm >= 40 ? 'good' : ''); ro.v(r.pp.toFixed(0) + ' mV', r.pp > 150 ? 'warn' : 'good'); ro.gm(m.gm == null ? '∞' : sg(m.gm, 1, ' dB'), 'good'); return { b, w };
    },
  });

  // ================= current mode =================
  SIMS.cvmcm = (host, cfg) => canv(host, cfg.w || 720, cfg.h || 600, (ctx, cv, k) => {
    const v = { n: PL.G.n.map((q) => q / PL.G0), d: PL.G.d }, c = { n: [1, -1 / (W2 * PL.fz)], d: [1, (B0.R * B0.C) / 2] };
    return bodePanel(ctx, { x: 80, y: 34, w: cv.w - 96, h: cv.h - 92 }, { f0: 1, f1: 1e5, mag: [-80, 40], ph: [-270, 0], c: [{ g: v, color: col('--s1'), lab: 'voltage mode' }].concat(k >= 1 ? [{ g: c, color: col('--accent'), lab: 'current mode' }] : []) });
  }, { steps: 1, live: 9, over: (ctx, g, tau) => g.cs.forEach((c, i) => g.dot(ctx, i, Math.pow(10, 5 * tau), c.color)) });

  SIMS.cosc = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 540, ctl: [{ id: 'r', label: 'R<sub>T</sub>', min: 5, max: 40, step: 0.5, value: 18, fmt: (v) => v + ' kΩ' }, { id: 'c', label: 'C<sub>T</sub>', min: 1, max: 5, step: 0.1, value: 2, fmt: (v) => v.toFixed(1) + ' nF' }], ro: [{ id: 'f', label: 'f = 1.72/(R<sub>T</sub>C<sub>T</sub>)' }, { id: 'e', label: 'Error to 48 kHz' }], text: '<span class="eq">R<sub>T</sub> = <span class="fr"><i>1.72</i><i>48 kHz · 2 nF</i></span> = 17.9 kΩ</span>', steps: [{ r: 18, c: 2 }, { r: 36, c: 2 }],
    live: 7, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 80 * tau),
    draw({ ctx, cv, P, ro }) {
      const f = 1.72 / (P.r * 1e3 * P.c * 1e-9), T = 1e6 / f, dis = 0.05 * T, x = [], y = [], q = [], A = 1.1, B = 2.8, tau = (T - dis) / Math.log((5 - A) / (5 - B)); for (let k = 0; k <= 1600; k++) { const t = k / 20, u = t % T; x.push(t); y.push(u < T - dis ? 5 - (5 - A) * Math.exp(-u / tau) : B - ((B - A) * (u - T + dis)) / dis); q.push(u >= T - dis ? 1 : 0); }
      ro.f((f / 1e3).toFixed(1) + ' kHz'); const e = (f / 48e3 - 1) * 100; ro.e((e > 0 ? '+' : '−') + Math.abs(e).toFixed(1) + ' %', Math.abs(e) < 3 ? 'good' : 'warn');
      return K.stack(ctx, { x: 110, y: 10, w: cv.w - 126, h: cv.h - 66 }, { xlim: [0, 80], fs: 20, gap: 30, xticks: [0, 20, 40, 60, 80].map((v) => [v, String(v)]), xlabel: 'time, µs', rows: [{ lab: 'v_CT', h: 2, color: col('--s3'), ylim: [0.7, 3], s: [{ x, y, color: col('--s3'), width: 3.4 }] }, { lab: 'clock', ylim: [-0.1, 1.25], s: [{ x, y: q, step: 1 }] }] });
    },
  });

  // current sense: iL 3.375 … 4.625 A at 2 A load
  const IPK = 4.625, IV = 3.375, IS2 = 0.5 * (16 + (1.25 * 1.25) / 12);
  SIMS.csense = (host, cfg) => K.lab(host, {
    side: cfg.side || 400, w: cfg.w || 480, h: cfg.h || 540, ctl: [{ id: 'r', label: 'R<sub>cs</sub>', min: 40, max: 216, step: 2, value: 216, fmt: (v) => v + ' mΩ' }, { id: 'p', type: 'seg', label: 'Pull-up R<sub>p</sub>', options: [[0, 'none'], [1, 'for a 1 V peak']], value: 0 }], ro: [{ id: 'k', label: 'Peak at CS' }, { id: 'w', label: 'Loss in R<sub>cs</sub>' }, { id: 'o', label: 'Offset V<sub>off</sub>' }, { id: 'x', label: 'R<sub>p</sub> for R<sub>f</sub> = 1 kΩ' }], steps: [{ r: 216, p: 0 }, { r: 100, p: 0 }, { r: 100, p: 1 }],
    live: 6, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 3 * tau),
    draw({ ctx, cv, P, ro }) {
      const R = P.r / 1e3, off = P.p ? Math.max(0, 1 - R * IPK) : 0, x = [], y = [], q = []; for (let c = 0; c < 3; c++) { x.push(c, c + 0.5, c + 0.5, c + 1); y.push(off + R * IV, off + R * IPK, off, off); q.push(1, 1, 0, 0); }
      const pk = off + R * IPK; ro.k(pk.toFixed(2) + ' V', pk > 0.98 ? 'good' : 'warn'); ro.w((IS2 * R).toFixed(2) + ' W', IS2 * R > 1.2 ? 'warn' : 'good'); ro.o((off * 1e3).toFixed(0) + ' mV'); ro.x(off > 0.004 ? (5 / off - 1).toFixed(1) + ' kΩ' : '—');
      return K.stack(ctx, { x: 88, y: 10, w: cv.w - 100, h: cv.h - 60 }, { xlim: [0, 3], fs: 20, gap: 28, labx: 46, xticks: [[0, '0'], [1, 'T_s'], [2, '2T_s'], [3, '3T_s']], rows: [{ lab: 'v_CS', h: 2.6, color: col('--accent'), ylim: [0, 1.15], yticks: [[0, '0'], [1, '1 V', 1]].concat(off > 0.05 ? [[off, 'V_off', 1]] : []), s: [{ x, y, color: col('--accent'), width: 3.6 }] }, { lab: 'gate', ylim: [-0.1, 1.2], s: [{ x, y: q, step: 1 }] }] });
    },
  });

  // slope compensation for the case study: D follows the input voltage at Vo = 24 V
  const slope = (Vin, Rcs) => { const D = 1 - Vin / 24, M = (1 / PI + 0.5) / (1 - D), Sn = (Vin / 1e-4) * Rcs, Se = Math.max(0, (M - 1) * Sn); return { D, M, Sn, Se, Sf: ((24 - Vin) / 1e-4) * Rcs }; }; window.CDE.slope = slope;
  function sub(D, x, d0, N) { const m1 = 1 / D, m2 = 1 / (1 - D), mc = x * m2, Ic = 1 + mc * D, X1 = [], Y = []; let i = d0; for (let c = 0; c < N; c++) { const ton = Math.max(0, Math.min(1, (Ic - i) / (m1 + mc))), pk = i + m1 * ton; X1.push(c, c + ton); Y.push(i, pk); i = Math.max(-1.5, pk - m2 * (1 - ton)); } X1.push(N); Y.push(i); return { x: X1, y: Y, Ic, mc, a: -(m2 - mc) / (m1 + mc) }; }
  SIMS.cslope = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 540, ctl: [{ id: 'v', label: 'Input voltage (V<sub>o</sub> = 24 V)', min: 7, max: 18, step: 0.5, value: 12, fmt: (v) => v.toFixed(1) + ' V' }, { id: 's', type: 'seg', label: 'Compensation ramp', options: [[0, 'none'], [1, 'S<sub>e</sub>']], value: 0 }], ro: [{ id: 'd', label: 'Duty cycle D' }, { id: 'm', label: 'M<sub>ideal</sub>' }, { id: 'n', label: 'S<sub>n</sub> at R<sub>cs</sub> = 0.1 Ω' }, { id: 'e', label: 'Ramp S<sub>e</sub>' }, { id: 'a', label: 'Error ratio per period', wide: 1 }], steps: [{ v: 12, s: 0 }, { v: 9, s: 0 }, { v: 9, s: 1 }, { v: 12, s: 1 }],
    live: 12, over({ ctx, g, tau }) { const t = 10 * hold(tau); future(ctx, g.X(t), g.box); if (t < 10) K.cursor(ctx, g, t); },
    draw({ ctx, cv, P, ro }) {
      const q = slope(P.v, 0.1), x = P.s ? q.Se / q.Sf : 0, a = sub(q.D, x, 0.15, 10), s = sub(q.D, x, 0, 10), rx = [], ry = []; for (let c = 0; c < 10; c++) { rx.push(c, c + 1); ry.push(a.Ic, a.Ic - a.mc); }
      ro.d(q.D.toFixed(2)); ro.m(q.M.toFixed(2)); ro.n((q.Sn / 1e3).toFixed(1) + ' mV/µs'); ro.e((q.Se / 1e3).toFixed(1) + ' mV/µs'); const r = a.a; ro.a(sg(r, 2) + (Math.abs(r) < 0.999 ? ': dies out' : Math.abs(r) < 1.001 ? ': never dies out' : ': grows'), Math.abs(r) < 0.999 ? 'good' : 'warn');
      ctx.font = '700 18px ' + K.font; ctx.textBaseline = 'top'; let lx = cv.w - 14; ctx.textAlign = 'right'; for (const [t, c] of [['disturbed', '--accent'], ['steady state', '--muted'], ['peak limit minus ramp', '--s4']]) { ctx.fillStyle = col(c); ctx.fillText(t, lx, 2); lx -= ctx.measureText(t).width + 26; }
      return K.stack(ctx, { x: 88, y: 32, w: cv.w - 102, h: cv.h - 90 }, { xlim: [0, 10], fs: 20, xticks: K.lin(0, 10, 11).map((v) => [v, String(v)]), xlabel: 'time, in switching periods', rows: [{ lab: 'v_CS', ylim: [Math.min(-0.25, Math.min(...a.y) - 0.1), Math.max(1.25, a.Ic * 1.06)], s: [{ x: rx, y: ry, color: col('--s4'), width: 3, nodot: true }, { x: s.x, y: s.y, color: col('--muted'), width: 2.4, dash: [7, 6] }, { x: a.x, y: a.y, color: col('--accent'), width: 3.6 }] }] });
    },
  });

  // ramp from the gate drive. Example values, not from the slides: V1 = 12 V, Rf = 1 kΩ, Rcs = 0.1 Ω
  const ramp = (Rr, Cr, D) => { const tau = Rr * Cr, ton = D / FS, Vp = 12 * (1 - Math.exp(-ton / tau)); return { tau, ton, Vp, S: Vp / ton }; }; window.CDE.ramp = ramp;
  SIMS.cramp = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 560, ctl: [{ id: 'r', label: 'R<sub>r</sub>', min: 2, max: 30, step: 0.5, value: 10, fmt: (v) => v + ' kΩ' }, { id: 'c', label: 'C<sub>r</sub>', min: 1, max: 10, step: 0.1, value: 4.7, fmt: (v) => v.toFixed(1) + ' nF' }], ro: [{ id: 't', label: 'τ = R<sub>r</sub>C<sub>r</sub>' }, { id: 'v', label: 'Peak V<sub>p</sub>' }, { id: 's', label: 'S<sub>ramp</sub>' }, { id: 'x', label: 'R<sub>se</sub>' }], text: 'Example: V<sub>1</sub> = 12 V, D = 0.5, R<sub>f</sub> = 1 kΩ, R<sub>cs</sub> = 0.1 Ω, so S<sub>e</sub> = 7.6 mV/µs', steps: [{ r: 10, c: 4.7 }, { r: 2, c: 4.7 }],
    live: 7, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 3 * tau),
    draw({ ctx, cv, P, ro }) {
      const q = ramp(P.r * 1e3, P.c * 1e-9, 0.5), Se = slope(12, 0.1).Se, T = 1 / FS, Rse = 1e3 * (q.S / Se - 1), x = [], g = [], v = [], li = [], a = []; for (let k = 0; k <= 600; k++) { const t = k / 200, u = t % 1, on = u < 0.5 && k < 600; x.push(t); g.push(on ? 12 : 0); v.push(on ? 12 * (1 - Math.exp((-u * T) / q.tau)) : q.Vp * Math.exp(-(u - 0.5) * 40) * (k < 600 ? 1 : 0)); li.push(on ? q.S * u * T : 0); const sn = on ? 0.1 * (3.375 + 2.5 * u) : 0; a.push((sn * Rse + v[k] * 1e3) / (Rse + 1e3)); }
      ro.t((q.tau * 1e6).toFixed(0) + ' µs', q.tau > 4 * q.ton ? 'good' : 'warn'); ro.v(q.Vp.toFixed(2) + ' V'); ro.s((q.S / 1e6).toFixed(2) + ' V/µs'); ro.x((Rse / 1e3).toFixed(0) + ' kΩ'); const vm = Math.ceil(q.Vp * 1.1);
      return K.stack(ctx, { x: 116, y: 10, w: cv.w - 132, h: cv.h - 54 }, { xlim: [0, 3], fs: 20, gap: 24, labx: 56, xticks: [[0, '0'], [1, 'T_s'], [2, '2T_s'], [3, '3T_s']], rows: [{ lab: 'OUT', ylim: [-0.6, 13.5], yticks: [[0, '0'], [12, '12 V']], s: [{ x, y: g, step: 1 }] }, { lab: 'ramp', color: col('--s3'), h: 1.4, ylim: [0, vm], yticks: [[0, '0'], [vm, vm + ' V']], s: [{ x, y: li, color: col('--muted'), width: 2.2, dash: [6, 5], nodot: true }, { x, y: v, color: col('--s3'), width: 3.6 }] }, { lab: 'v_CS', color: col('--accent'), h: 1.4, ylim: [0, 0.8], yticks: [[0, '0'], [0.8, '0.8 V']], s: [{ x, y: a, color: col('--accent'), width: 3.6 }] }] });
    },
  });
})();
