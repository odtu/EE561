/* Control and modelling of power converters: circuits, block diagrams and labs. */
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
  // ================= circuits =================
  const rail = [['V.a', [80, 70], 'L.a'], ['L.b', [330, 70]], ['C.b', [560, 390]], ['V.b', [80, 390], [665, 390], 'R.b'], [[560, 70], 'C.a'], [[560, 70], [665, 70], 'R.a']];
  const base = (extra) => [['V', 'V', 80, 230, { lab: 'V_in', side: 'left', pol: 1 }], ['L', 'L', 205, 70, { rot: -90, lab: 'L' }], ...extra, ['C', 'C', 560, 230, { lab: 'C', side: 'left' }], ['R', 'R', 665, 230, { lab: 'R' }]];
  CIRCS.boost = {
    title: 'Boost converter', vb: '10 15 740 425', parts: base([['sw', 'Q', 330, 230, { lab: 'Q' }], ['d', 'D', 445, 70, { rot: 90, lab: 'D' }]]),
    wires: [...rail, [[330, 70], 'Q.a'], ['Q.b', [330, 390]], [[330, 70], 'D.b'], ['D.a', [560, 70]]], dots: [[330, 70], [330, 390], [560, 70], [560, 390]],
    labels: [[205, 108, 'i_L →', {}], [690, 110, '+', {}], [690, 368, '−', {}], [712, 170, 'v_o', {}]],
    states: {
      on: { on: ['Q'], flow: [['V', [80, 70], 'L', [330, 70], 'Q', [330, 390], [80, 390], 'V.b'], { p: ['C', [560, 70], [665, 70], 'R', [665, 390], [560, 390], 'C.b'], c: 2 }], txt: [[330, 426, 'q = 1', {}]] },
      off: { flow: [['V', [80, 70], 'L', 'D', [560, 70], [665, 70], 'R', [665, 390], [80, 390], 'V.b']], txt: [[330, 426, 'q = 0', {}]] },
    },
  };
  const bv = (st) => ({
    title: 'Boost converter with dependent sources', vb: '10 15 740 425', parts: base([]),
    wires: [...rail, [[330, 70], [330, 390]], [[330, 70], [560, 70]]], dots: [[330, 70], [330, 390], [560, 70], [560, 390]],
    labels: [[205, 108, 'i_L →', {}], [712, 170, 'v_o', {}], [370, 268, st + '·v_o', { an: 'start', cls: 'vtxt' }], [445, 128, st + '·i_L', { cls: 'vtxt' }]], extra: [...X.dia(330, 230, 'v'), ...X.dia(445, 70, 'i')],
  });
  CIRCS.boostq = bv('(1 − q)'); CIRCS.boostd = bv("d'");
  CIRCS.pfc = {
    title: 'Boost PFC with inner current loop and outer voltage loop', vb: '14 14 1140 590',
    parts: [['S', 'vg', 90, 160, { lab: '|v_ac|' }], ['L', 'L', 240, 60, { rot: -90, lab: 'L' }], ['sw', 'Q', 420, 160], ['d', 'D', 560, 60, { rot: 90, lab: 'D' }], ['C', 'C', 700, 160, { lab: 'C', side: 'left' }], ['R', 'R', 830, 160, { lab: 'load' }], ['R', 'Rs', 240, 260, { rot: -90, len: 110, lab: 'R_s', side: 'top' }],
      ['box', 'mul', 200, 510, { w: 150, h: 76, lab: 'Multiplier\nk·x·y' }], ['box', 'gc', 430, 470, { w: 120, h: 50, lab: 'G_c(s)' }], ['box', 'pwm', 430, 375, { w: 120, h: 50, lab: 'PWM' }], ['box', 'gcv', 720, 565, { w: 130, h: 50, lab: 'G_cv(s)' }]],
    wires: [['vg.a', [90, 60], 'L.a'], ['L.b', 'D.b'], [[420, 60], 'Q.a'], ['D.a', [830, 60], 'R.a'], [[700, 60], 'C.a'], ['vg.b', [90, 260], 'Rs.a'], ['Rs.b', [830, 260], 'R.b'], ['Q.b', [420, 260]], ['C.b', [700, 260]],
      [[90, 60], [30, 60], [30, 490], [125, 490]], [[275, 510], [305, 510]], [[325, 260], [325, 490]], [[345, 510], [430, 510], [430, 495]], [[430, 445], [430, 400]], [[430, 350], [430, 300], [356, 300], [356, 160], [383, 160]],
      [[830, 60], [980, 60], [980, 545]], [[960, 565], [785, 565]], [[655, 565], [80, 565], [80, 530], [125, 530]], [[1080, 565], [1000, 565]]],
    dots: [[90, 60], [420, 60], [420, 260], [700, 60], [700, 260], [830, 60], [325, 260]],
    labels: [[335, 46, 'i_L', {}], [905, 48, 'v_o', {}], [1088, 571, 'V_ref', { an: 'start' }], [312, 380, 'i_L·R_s', { an: 'end' }], [520, 552, 'v_control', {}], [290, 497, '', {}], [72, 480, 'x', {}], [104, 552, 'y', {}]],
    extra: [['circle', { class: 'box', cx: 325, cy: 510, r: 20 }], ['circle', { class: 'box', cx: 980, cy: 565, r: 20 }], ['text', { class: 'lbl', x: 313, y: 516, 'text-anchor': 'middle', text: '+' }], ['text', { class: 'lbl', x: 325, y: 505, 'text-anchor': 'middle', text: '−' }], ['text', { class: 'lbl', x: 980, y: 560, 'text-anchor': 'middle', text: '−' }], ['text', { class: 'lbl', x: 992, y: 571, 'text-anchor': 'middle', text: '+' }]],
    states: {
      ton: { on: ['Q'], flow: [['vg', [90, 60], 'L', [420, 60], 'Q', [420, 260], 'Rs', [90, 260], 'vg.b']] },
      p: { flow: [['vg', [90, 60], 'L', 'D', [830, 60], 'R', [830, 260], 'Rs', [90, 260], 'vg.b']] },
      shape: { flow: [{ p: [[90, 60], [30, 60], [30, 490], [125, 490]], c: 3 }, { p: [[275, 510], [305, 510]], c: 3 }] },
      inner: { flow: [{ p: [[325, 260], [325, 490]], c: 2 }, { p: [[345, 510], [430, 510], [430, 495]], c: 2, arrow: false }, { p: [[430, 350], [430, 300], [356, 300], [356, 160], [383, 160]], c: 2 }] },
      outer: { flow: [{ p: [[830, 60], [980, 60], [980, 545]], c: 1 }, { p: [[960, 565], [785, 565]], c: 1 }, { p: [[655, 565], [80, 565], [80, 530], [125, 530]], c: 1 }] },
    },
  };

  // ================= block diagrams =================
  BLK.loop = {
    vb: '0 10 1180 330',
    l: [['ref', [[30, 130], [110, 130]]], ['err', [[150, 130], [240, 130]]], ['vc', [[430, 130], [530, 130]]], ['q', [[680, 130], [800, 130]]], ['out', [[1000, 130], [1150, 130]]], ['fb', [[1070, 130], [1070, 280], [700, 280]]], ['fb', [[510, 280], [130, 280], [130, 150]]]],
    b: [['comp', 335, 130, 190, 80, 'Compensator\nC(s)'], ['pwm', 605, 130, 150, 80, 'PWM'], ['conv', 900, 130, 200, 80, 'Converter\nP(s)'], ['sens', 605, 280, 190, 60, 'Sensor']],
    sum: [['sum', 130, 130, [['+', -10, 0], ['−', 0, 10]]]],
    t: [[40, 114, 'V_ref', { an: 'start', id: 'ref' }], [194, 114, 'v_err', { id: 'err' }], [480, 114, 'v_c', { id: 'vc' }], [740, 114, 'q(t)', { id: 'q' }], [1120, 114, 'v_o', { id: 'out' }]],
    x: [['q', 'path', { class: 'wire', d: 'M700,80 h14 v-26 h16 v26 h12 v-26 h16 v26 h12 v-26 h16 v26 h8' }], ['vc', 'path', { class: 'wire', d: 'M560,80 L590,40 V80 L620,40 V80 L650,40 V80' }], ['vc', 'path', { class: 'wire', style: 'stroke-width:2.4', d: 'M555,64 C590,68 620,54 655,58' }]],
    run: [[[[150, 130], [1070, 130], [1070, 280], [130, 280], [130, 150]], 6, '--accent']],
    hl: { 0: [], 1: ['fb', 'sens', 'sum', 'ref'], 2: ['err', 'comp'], 3: ['vc', 'pwm', 'q'], 4: ['conv'] },
  };
  BLK.nest = {
    vb: '0 6 1180 330',
    l: [['vref', [[30, 100], [90, 100]]], ['o', [[130, 100], [200, 100]]], ['iref', [[370, 100], [460, 100]]], ['i', [[500, 100], [580, 100]]], ['i', [[750, 100], [830, 100]]], ['il', [[1010, 80], [1150, 80]]], ['vo', [[1010, 120], [1150, 120]]], ['i', [[1050, 80], [1050, 200], [480, 200], [480, 120]]], ['o', [[1095, 120], [1095, 290], [110, 290], [110, 120]]]],
    b: [['o', 285, 100, 170, 76, 'Voltage\ncontroller'], ['i', 665, 100, 170, 76, 'Current\ncontroller'], ['p', 920, 100, 180, 90, 'PWM and\nconverter']],
    sum: [['o', 110, 100, [['+', -10, 0], ['−', 0, 10]]], ['i', 480, 100, [['+', -10, 0], ['−', 0, 10]]]],
    t: [[34, 84, 'V_ref', { an: 'start', id: 'vref' }], [415, 84, 'I_ref', { id: 'iref' }], [790, 84, 'd', {}], [1128, 66, 'i_L', { id: 'il' }], [1130, 146, 'v_o', { id: 'vo' }], [770, 192, 'fast inner loop', { id: 'i' }], [600, 282, 'slow outer loop', { id: 'o' }]],
    run: [[[[500, 100], [1010, 100], [1010, 80], [1050, 80], [1050, 200], [480, 200], [480, 120]], 1.6, '--accent'], [[[130, 100], [1010, 100], [1010, 120], [1095, 120], [1095, 290], [110, 290], [110, 120]], 9, '--s1']],
    hl: { 0: [], 1: ['i', 'il'], 2: ['iref'], 3: ['o', 'vo', 'vref'] },
  };

  // ================= why feedback =================
  const OB = { L: 4e-5, fs: 1e5, rL: 0.15, Vf: 0.5 };
  const voReal = (Vin, D, Io) => { const c = (Vin - (Io * OB.rL) / (1 - D)) / (1 - D) - OB.Vf, d = Vin - OB.Vf + (Vin * Vin * D * D) / (2 * OB.L * OB.fs * Io); return d > c ? { v: d, m: 'DCM' } : { v: c, m: 'CCM' }; };
  SIMS.ctlopen = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 530,
    ctl: [{ id: 'io', label: 'Load current', min: 0.02, max: 4, step: 0.02, value: 2, fmt: (v) => v.toFixed(2) + ' A' }, { id: 'vin', label: 'Input voltage', min: 9, max: 15, step: 0.5, value: 12, fmt: (v) => v.toFixed(1) + ' V' }, { id: 'd', label: 'Duty cycle D', min: 0.3, max: 0.65, step: 0.01, value: 0.5, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 'i', label: 'Ideal V<sub>in</sub>/(1 − D)' }, { id: 'v', label: 'Real output' }, { id: 'm', label: 'Conduction' }, { id: 'e', label: 'Error to 24 V' }],
    steps: [{ io: 2, vin: 12, d: 0.5 }, { io: 0.06, vin: 12, d: 0.5 }, { io: 2, vin: 9, d: 0.5 }],
    draw({ ctx, cv, P, ro }) {
      const x = K.lin(0.02, 4, 400), id = P.vin / (1 - P.d), r = voReal(P.vin, P.d, P.io), Bx = { x: 78, y: 34, w: cv.w - 96, h: cv.h - 98 };
      const o = K.plot(ctx, Bx, { xlim: [0, 4], ylim: [0, 80], xticks: [0, 1, 2, 3, 4], yticks: [0, 20, 40, 60, 80], ylabel: 'output voltage, V', xlabel: 'load current, A', hlines: [{ v: 24, color: col('--good'), width: 2, dash: [3, 5] }], series: [{ x: [0, 4], y: [id, id], color: col('--ink'), width: 2.4, dash: [9, 7] }, { x, y: x.map((i) => voReal(P.vin, P.d, i).v), color: col('--accent'), width: 4 }], legend: [['ideal formula', col('--ink'), [9, 7]], ['converter with losses', col('--accent')]] });
      ctx.font = '700 18px ' + K.font; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillStyle = col('--good'); ctx.fillText('wanted: 24 V', o.X(3.95), o.Y(24) - 5);
      ctx.fillStyle = col('--accent'); ctx.beginPath(); ctx.arc(o.X(P.io), o.Y(Math.min(80, r.v)), 10, 0, 7); ctx.fill();
      ro.i(id.toFixed(1) + ' V'); ro.v(r.v.toFixed(1) + ' V', Math.abs(r.v - 24) > 1.2 ? 'warn' : 'good'); ro.m(r.m); const e = ((r.v / 24 - 1) * 100); ro.e((e > 0 ? '+' : '−') + Math.abs(e).toFixed(0) + ' %', Math.abs(e) > 5 ? 'warn' : 'good');
    },
  });

  // ================= local average =================
  SIMS.ctllao = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 530, ctl: [{ id: 'T', label: 'Window T / T<sub>s</sub>', min: 0.1, max: 6, step: 0.1, value: 0.5, fmt: (v) => v.toFixed(1) }],
    ro: [{ id: 'r', label: 'Ripple left' }, { id: 's', label: 'Slow signal left' }, { id: 'd', label: 'Delay T/2' }],
    text: cfg.text === false ? '' : '<span class="eq sm"><span class="ob"><span class="m">x</span></span>(<span class="m">t</span>) = <span class="fr"><i>1</i><i><span class="m">T</span></i></span> ∫<sub>t−T</sub><sup>t</sup> <span class="m">x</span>(<span class="m">τ</span>) d<span class="m">τ</span></span><br><span class="eq sm">|<span class="m">H</span>| = |sinc(<span class="m">fT</span>)|</span>', steps: [{ T: 0.5 }, { T: 1 }, { T: 6 }], live: 10,
    over({ ctx, g, tau, P }) { const t = 24 * tau, a = Math.max(0, t - P.T); ctx.fillStyle = col('--flow') + '55'; ctx.fillRect(g.o.X(a), g.y, g.o.X(t) - g.o.X(a), g.h); ctx.fillStyle = col('--accent'); ctx.beginPath(); ctx.arc(g.o.X(t), g.o.Y(K.at({ x: g.x, y: g.a }, t)), 8, 0, 7); ctx.fill(); },
    draw({ ctx, cv, P, ro }) {
      const n = 40, m = 24, back = 8, N = (m + back) * n, fm = 1 / 12, sl = (t) => 1 + 0.45 * Math.sin(W2 * fm * t), rp = (t) => 0.36 * (K.tri(t) - 0.5), sa = [0], ra = [0];
      for (let k = 0; k < N; k++) { const t = (k + 0.5) / n - back; sa.push(sa[k] + sl(t) / n); ra.push(ra[k] + rp(t) / n); }
      const x = [], y = [], s0 = [], a = [], ar = [], w = Math.max(1, Math.round(P.T * n)); for (let k = back * n; k <= N; k++) { const t = k / n - back; x.push(t); y.push(sl(t) + rp(t)); s0.push(sl(t)); const r = (ra[k] - ra[k - w]) / P.T; ar.push(r); a.push((sa[k] - sa[k - w]) / P.T + r); }
      const wl = Math.round((cv.w - 200) * 0.63), wr = cv.w - 78 - wl - 92, H = cv.h - 98;
      const g0 = K.plot(ctx, { x: 62, y: 34, w: wl, h: H }, { xlim: [0, m], ylim: [0.2, 1.9], xticks: [0, 6, 12, 18, 24], yticks: [0.5, 1, 1.5], xlabel: 't / Ts', series: [{ x, y, color: col('--s1'), width: 2 }, { x, y: a, color: col('--accent'), width: 4.4 }], legend: [['x(t)', col('--s1')], ['local average', col('--accent')]] });
      const f = K.lin(0, 4.2, 420), snc = (v) => (v < 1e-6 ? 1 : Math.abs(Math.sin(PI * v) / (PI * v)));
      const o = K.plot(ctx, { x: 62 + wl + 84, y: 34, w: wr, h: H }, { xlim: [0, 4.2], ylim: [0, 1.05], xticks: [0, 1, 2, 3, 4], yticks: [0, 0.5, 1], ylabel: '|H|', ylabelOff: 46, xlabel: 'f / fs', title: 'gain of the average', series: [{ x: f, y: f.map((v) => snc(v * P.T)), color: col('--accent'), width: 3.6 }] });
      const dot = (q, c) => { ctx.fillStyle = col(c); ctx.beginPath(); ctx.arc(o.X(q), o.Y(snc(q * P.T)), 8, 0, 7); ctx.fill(); }; dot(fm, '--ink'); dot(1, '--s1'); dot(2, '--s1'); dot(3, '--s1'); dot(4, '--s1');
      const left = (Math.max(...ar) - Math.min(...ar)) / 0.36; ro.r((100 * left).toFixed(0) + ' %', left < 0.01 ? 'good' : 'warn'); const g = snc(fm * P.T); ro.s((100 * g).toFixed(0) + ' %', g > 0.95 ? 'good' : 'warn'); ro.d((P.T / 2).toFixed(2) + ' T<sub>s</sub>'); return { o: g0, x, a, y: 34, h: H };
    },
  });

  // average of a product
  const PC = { A: ['Two switching signals', 'q is 1 exactly when 1 − q is 0. The product is always zero.'], B: ['Slow signal with small ripple', 'Inductor current, capacitor voltage: averaging each factor alone is enough.'], C: ['A fast change', 'The current moves a lot within one period, and the approximation is off.'] };
  SIMS.ctlprod = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 560, ctl: [{ id: 'c', type: 'seg', label: 'y(t) is', options: [['A', 'q(t)'], ['B', 'i<sub>L</sub>, steady'], ['C', 'i<sub>L</sub>, fast']], value: 'A' }],
    ro: [{ id: 'p', label: 'Average of x·y' }, { id: 'q', label: 'Average x · average y' }], text: ' ', steps: [{ c: 'A' }, { c: 'B' }, { c: 'C' }], live: 8, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 4 * tau),
    draw({ ctx, cv, P, ro }) {
      host.querySelector('.modecap').innerHTML = `<span class="mt">${PC[P.c][0]}</span>${PC[P.c][1]}`;
      const n = 200, M = 4, q = (t) => (t - Math.floor(t + 1e-9) < 0.5 - 1e-9 ? 1 : 0), yf = P.c === 'A' ? q : (t) => 1 + 0.3 * (K.tri(t) - 0.5) + (P.c === 'C' ? 0.45 * (t - 2) : 0), x = [], a = [], b = [], c = [], A = [], B = [], C = [];
      for (let k = 0; k <= M * n; k++) { const t = k / n; x.push(t); a.push(1 - q(t)); b.push(yf(t)); c.push(a[k] * b[k]); }
      const av = (y, k) => { const s = Math.min(M - 1, Math.floor(k / n)) * n; let r = 0; for (let j = 0; j < n; j++) r += (y[s + j] + (y === c || y === a || P.c === 'A' ? y[s + j] : y[s + j + 1])) / 2 / n; return r; };
      const Ma = [], Mb = [], Mc = []; for (let j = 0; j < M; j++) { Ma.push(av(a, j * n)); Mb.push(av(b, j * n)); Mc.push(av(c, j * n)); } const stp = (v) => ({ x: [0, 1, 1, 2, 2, 3, 3, 4], y: v.flatMap((q2) => [q2, q2]), color: col('--accent'), width: 3.4, dash: [9, 6] });
      const mx = P.c === 'C' ? 2.2 : 1.35, sq = P.c === 'A' ? 1 : 0;
      const gg = K.stack(ctx, { x: 120, y: 8, w: cv.w - 134, h: cv.h - 66 }, { xlim: [0, M], xticks: [[0, '0'], [1, 'T_s'], [2, '2T_s'], [3, '3T_s'], [4, '4T_s']], fs: 20, gap: 22, rows: [
        { lab: 'x = 1 − q', ylim: [-0.08, 1.2], s: [{ x, y: a, step: 1 }, stp(Ma)] }, { lab: P.c === 'A' ? 'y = q' : 'y = i_L', color: col('--s1'), ylim: [-0.08, mx], s: [{ x, y: b, step: sq, color: col('--s1') }, stp(Mb)] }, { lab: 'x · y', ylim: [-0.08, mx], fill: { x, y: c, color: col('--flow') + '66' }, s: [{ x, y: c, step: sq }, stp(Mc)] }] });
      ctx.font = '600 18px ' + K.font; ctx.fillStyle = col('--accent'); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText('dashed: average over each period', cv.w - 14, cv.h - 4);
      const p1 = Mc[2], p2 = Ma[2] * Mb[2]; ro.p(p1.toFixed(2)); ro.q(p2.toFixed(2), Math.abs(p1 - p2) < 0.01 ? 'good' : 'warn'); return gg;
    },
  });

  // ================= switched and averaged boost =================
  const BP = { Vin: 12, L: 4e-5, C: 2e-5, fs: 1e5 }, memo = {};
  function simBoost(D, R1, R2) {
    const key = [D, R1, R2].join(); if (memo[key]) return memo[key];
    const Ts = 1 / BP.fs, n = 12, N = 200, t = [], i = [], v = [], ta = [], ia = [], va = []; let a = 0, b = 0, A = 0, Bv = 0;
    const st = (x, y, on, r, h) => { const f = (p, q) => [(BP.Vin - on * q) / BP.L, (on * p - q / r) / BP.C], [d1, e1] = f(x, y), [d2, e2] = f(x + (d1 * h) / 2, y + (e1 * h) / 2); return [Math.max(0, x + d2 * h), y + e2 * h]; };
    for (let c = 0; c < N; c++) {
      const r = c >= N / 2 ? R2 : R1; let tt = c * Ts;
      for (const [on, w] of [[0, D], [1, 1 - D]]) { const h = (w * Ts) / n; for (let k = 0; k < n; k++) { if (k % 3 === 0) { t.push(tt * 1e3); i.push(a); v.push(b); } [a, b] = st(a, b, on, r, h); tt += h; } }
      for (let k = 0; k < 4; k++) { ta.push((c + k / 4) * Ts * 1e3); ia.push(A); va.push(Bv); [A, Bv] = st(A, Bv, 1 - D, r, Ts / 4); }
    }
    return (memo[key] = { t, i, v, ta, ia, va });
  }
  SIMS.ctlavg = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 560, ctl: [{ id: 's', type: 'seg', label: 'Show', options: [['s', 'switched'], ['a', 'averaged'], ['b', 'both']], value: 's' }, { id: 'd', label: 'Duty cycle D', min: 0.3, max: 0.6, step: 0.05, value: 0.5, fmt: (v) => v.toFixed(2) }, { id: 'r', label: 'Load after 1 ms', min: 2, max: 12, step: 1, value: 3, fmt: (v) => v + ' Ω' }],
    ro: [{ id: 'i', label: 'Final i<sub>L</sub>' }, { id: 'v', label: 'Final v<sub>o</sub>' }], text: 'V<sub>in</sub> = 12 V, L = 40 µH, C = 20 µF, f<sub>s</sub> = 100 kHz, R = 6 Ω at the start.', steps: cfg.both ? [{ s: 'b' }] : [{ s: 's' }, { s: 'a' }, { s: 'b' }], live: 10, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 2 * tau),
    draw({ ctx, cv, P, ro }) {
      const w = simBoost(P.d, 6, P.r), sw = P.s !== 'a', av = P.s !== 's', im = K.niceMax(Math.max(...w.i) * 1.02), vm = K.niceMax(Math.max(...w.v) * 1.02), ac = col('--accent'), s = (y, ya) => [sw ? { x: w.t, y, color: col('--s1'), width: 1.7 } : null, av ? { x: w.ta, y: ya, color: ac, width: 3.6 } : null].filter(Boolean);
      const gg = K.stack(ctx, { x: 116, y: 10, w: cv.w - 132, h: cv.h - 66 }, { xlim: [0, 2], xticks: [[0, '0'], [0.5, '0.5'], [1, '1'], [1.5, '1.5'], [2, '2']], xlabel: 'time, ms', fs: 20, gap: 26, labx: 58, rows: [{ lab: 'i_L, A', ylim: [0, im], yticks: [[0, '0'], [im / 2, String(im / 2)], [im, String(im)]], s: s(w.i, w.ia) }, { lab: 'v_o, V', ylim: [0, vm], yticks: [[0, '0'], [vm / 2, String(vm / 2)], [vm, String(vm)]], s: s(w.v, w.va) }] });
      ro.i(w.ia[w.ia.length - 1].toFixed(1) + ' A'); ro.v(w.va[w.va.length - 1].toFixed(1) + ' V'); return gg;
    },
  });

  // tangent to Vo(D)
  SIMS.ctltan = (host, cfg) => canv(host, cfg.w || 560, cfg.h || 480, (ctx, cv, k) => {
    const x = K.lin(0.2, 0.75, 200), D = 0.5, V = 24, s = 48;
    const o = K.plot(ctx, { x: 72, y: 34, w: cv.w - 90, h: cv.h - 100 }, { xlim: [0.2, 0.75], ylim: [0, 50], xticks: [0.2, 0.3, 0.4, 0.5, 0.6, 0.7], yticks: [0, 10, 20, 30, 40, 50], ylabel: 'V_o, V'.replace('_o', 'o'), ylabelOff: 50, xlabel: 'duty cycle D', legend: [['Vin/(1 − D)', col('--ink')], ['tangent', col('--accent')]], series: [{ x, y: x.map((d) => 12 / (1 - d)), color: col('--ink'), width: 3.6 }].concat([{ x: [D - 0.2, D + 0.2], y: [V - 0.2 * s, V + 0.2 * s], color: col('--accent'), width: 3.2, dash: [9, 6] }]) });
    ctx.fillStyle = col('--accent') + '22'; ctx.fillRect(o.X(D - 0.05), 34, o.X(D + 0.05) - o.X(D - 0.05), cv.h - 100);
    ctx.fillStyle = col('--accent'); ctx.beginPath(); ctx.arc(o.X(D), o.Y(V), 9, 0, 7); ctx.fill(); ctx.font = '700 20px ' + K.font; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText('slope Vin/(1 − D)² = 48 V', o.X(0.735), o.Y(7)); ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.fillText('operating point', o.X(D) + 16, o.Y(V) + 20); return o;
  }, { live: 5, over(ctx, o, tau) { const d = 0.5 + 0.05 * Math.sin(W2 * tau), a = o.X(d), y1 = o.Y(12 / (1 - d)); ctx.strokeStyle = col('--muted'); ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(a, o.Y(0)); ctx.lineTo(a, y1); ctx.lineTo(o.X(0.2), y1); ctx.stroke(); ctx.setLineDash([]); ball(ctx, a, y1); } });

  // ================= poles, zero and the step response =================
  SIMS.ctlpz = (host, cfg) => K.lab(host, {
    side: 380, h: cfg.h || 540, ctl: [{ id: 'd', label: 'Duty cycle D', min: 0.4, max: 0.7, step: 0.02, value: 0.5, fmt: (v) => v.toFixed(2) }, { id: 'r', label: 'Load R', min: 4, max: 16, step: 1, value: 12, fmt: (v) => v + ' Ω' }],
    ro: [{ id: 'g', label: 'DC gain' }, { id: 'f', label: 'Resonance f<sub>0</sub>' }, { id: 'q', label: 'Q' }, { id: 'z', label: 'RHP zero' }], steps: [{ d: 0.5, r: 12 }, { d: 0.5, r: 4 }, { d: 0.7, r: 12 }],
    text: 'L = 40 µH, C = 20 µF, V<sub>in</sub> = 12 V', live: 7, over({ ctx, g, tau }) { const t = 1.5 * hold(tau); future(ctx, g.o.X(t), g.r); ball(ctx, g.o.X(t), g.o.Y(K.at(g.q, t))); },
    draw({ ctx, cv, P, ro }) {
      const p = boost({ Vin: 12, D: P.d, L: 4e-5, C: 2e-5, R: P.r }), H = cv.h - 98, w1 = Math.round((cv.w - 170) * 0.54), w2 = cv.w - 170 - w1;
      const o = K.plot(ctx, { x: 58, y: 34, w: w1, h: H }, { xlim: [-6, 24], ylim: [-5, 5], xticks: [-5, 0, 5, 10, 15, 20], yticks: [-4, -2, 0, 2, 4], title: 's-plane, in kHz', ylabel: 'imaginary', ylabelOff: 44, xlabel: 'real part, kHz', hlines: [{ v: 0, color: col('--line'), width: 1.6 }], series: [{ x: [0, 0], y: [-5, 5], color: col('--ink2'), width: 1.6 }] });
      ctx.fillStyle = col('--bad') + '12'; ctx.fillRect(o.X(0), 34, o.X(24) - o.X(0), H);
      ctx.lineWidth = 4; ctx.strokeStyle = col('--s1'); for (const r of roots(p.G.d)) { const a = o.X(r[0] / W2 / 1e3), b = o.Y(r[1] / W2 / 1e3); ctx.beginPath(); ctx.moveTo(a - 9, b - 9); ctx.lineTo(a + 9, b + 9); ctx.moveTo(a + 9, b - 9); ctx.lineTo(a - 9, b + 9); ctx.stroke(); }
      ctx.strokeStyle = col('--accent'); ctx.fillStyle = col('--paper'); ctx.beginPath(); ctx.arc(o.X(p.fz / 1e3), o.Y(0), 10, 0, 7); ctx.fill(); ctx.stroke();
      ctx.font = '700 18px ' + K.font; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = col('--s1'); ctx.fillText('poles', o.X(0) + 14, o.Y(p.f0 / 1e3)); ctx.fillStyle = col('--accent'); ctx.textAlign = 'center'; ctx.fillText('RHP zero', o.X(Math.min(p.fz / 1e3, 20.5)), o.Y(0) - 28);
      const t = K.lin(0, 1.5e-3, 500), y = stepResp(p.G, t).map((v) => v * 0.01), hi = K.niceMax(Math.max(...y) * 1.05), lo = Math.min(-0.12 * hi, Math.min(...y) * 1.2);
      const r1 = { x: 58 + w1 + 92, y: 34, w: w2, h: H }, o1 = K.plot(ctx, r1, { xlim: [0, 1.5], ylim: [lo, hi], xticks: [0, 0.5, 1, 1.5], yticks: [0, hi / 2, hi].map((v) => [v, String(+v.toFixed(2))]), title: 'output after D + 0.01', ylabel: 'change of the output, V', ylabelOff: 56, xlabel: 'time, ms', hlines: [{ v: 0, color: col('--ink2'), width: 1.4 }], series: [{ x: t.map((v) => v * 1e3), y, color: col('--accent'), width: 3.6 }] });
      ro.g(p.G0.toFixed(0) + ' V'); ro.f(kf(p.f0)); ro.q(p.Q.toFixed(1)); ro.z(kf(p.fz), p.fz < 6e3 ? 'warn' : ''); return { o: o1, r: r1, q: { x: t.map((v) => v * 1e3), y } };
    },
  });

  // ================= stability =================
  function nyq(ctx, x, y, s, T, f0, f1, o) { // square panel around the unit circle, ±2
    const R = 2, X0 = (v) => x + ((v + R) / (2 * R)) * s, Y0 = (v) => y + s - ((v + R) / (2 * R)) * s, C = col('--ink');
    ctx.save(); ctx.strokeStyle = col('--line'); ctx.lineWidth = 1.3; ctx.strokeRect(x, y, s, s); ctx.beginPath(); ctx.moveTo(x, Y0(0)); ctx.lineTo(x + s, Y0(0)); ctx.moveTo(X0(0), y); ctx.lineTo(X0(0), y + s); ctx.stroke();
    ctx.strokeStyle = col('--s1'); ctx.lineWidth = 1.8; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.arc(X0(0), Y0(0), s / (2 * R), 0, 7); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.rect(x, y, s, s); ctx.clip(); ctx.strokeStyle = C; ctx.lineWidth = 3.4; ctx.beginPath(); let st = 0; const g = ev(T);
    for (const l of K.lin(Math.log10(f0), Math.log10(f1), 900)) { const v = g([0, W2 * Math.pow(10, l)]); const a = X0(Math.max(-40, Math.min(40, v[0]))), b = Y0(Math.max(-40, Math.min(40, v[1]))); ctx[st ? 'lineTo' : 'moveTo'](a, b); st = 1; } ctx.stroke();
    ctx.fillStyle = col('--accent'); ctx.beginPath(); ctx.arc(X0(-1), Y0(0), 8, 0, 7); ctx.fill(); ctx.font = '700 17px ' + K.font; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText('−1', X0(-1) - 9, Y0(0) - 5);
    if (o && o.f) { const v = g([0, W2 * o.f]), a = K.cx.abs(v), k = a > 1.9 ? 1.9 / a : 1; ctx.strokeStyle = ctx.fillStyle = col('--s4'); ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(X0(0), Y0(0)); ctx.lineTo(X0(v[0] * k), Y0(v[1] * k)); ctx.stroke(); if (k === 1) { ctx.beginPath(); ctx.arc(X0(v[0]), Y0(v[1]), 8, 0, 7); ctx.fill(); } }
    if (o && o.near) { ctx.strokeStyle = col('--bad'); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X0(-1), Y0(0)); ctx.lineTo(X0(o.near[0]), Y0(o.near[1])); ctx.stroke(); }
    ctx.restore(); ctx.font = '650 19px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText('Nyquist, near the unit circle', x, y - 6);
    return (cx, f, cl) => { const v = g([0, W2 * f]); if (Math.hypot(v[0], v[1]) > 1.98) return; cx.strokeStyle = cl; cx.lineWidth = 2.6; cx.beginPath(); cx.moveTo(X0(0), Y0(0)); cx.lineTo(X0(v[0]), Y0(v[1])); cx.stroke(); ball(cx, X0(v[0]), Y0(v[1]), cl); };
  }
  const lag = (...f) => ({ n: [1], d: f.reduce((a, q) => pm(a, [1, 1 / (W2 * q)]), [1]) });
  SIMS.ctlnyq = (host, cfg) => K.lab(host, {
    side: 340, h: cfg.h || 560, ctl: [{ id: 'k', label: 'DC gain K', min: 0.6, max: 2.4, step: 0.02, value: Math.log10(12), fmt: (v) => Math.pow(10, v).toFixed(0) }, { id: 'f', label: 'Marker frequency', min: 2, max: 4.6, step: 0.01, value: 2.5, fmt: (v) => kf(Math.pow(10, v)) }],
    ro: [{ id: 'fc', label: 'Crossover f<sub>c</sub>' }, { id: 'pm', label: 'Phase margin' }, { id: 'gm', label: 'Gain margin' }, { id: 's', label: 'Closed loop' }],
    steps: [{ k: 1.08, f: 2.5 }, { k: 1.08, f: 3.02 }, { k: 1.08, f: 3.61 }, { k: 2.18, f: 3.61 }], live: 9,
    over({ ctx, g, tau }) { const f = Math.pow(10, 1.3 + 3.2 * tau); g.b.dot(ctx, 0, f, col('--accent')); g.n(ctx, f, col('--accent')); },
    draw({ ctx, cv, P, ro }) {
      const T = tmul({ n: [Math.pow(10, P.k)], d: [1] }, lag(100, 2e3, 8e3)), f = Math.pow(10, P.f), b = K.bode(ev(T), 10, 1e5, 500), m = margins(b), s = Math.min(460, cv.h - 60), g = ev(T)([0, W2 * f]);
      const nn = nyq(ctx, 6, 34, s, T, 1, 1e6, { f });
      ctx.font = '600 18px ' + K.font; ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillStyle = col('--s4'); K.ctext(ctx, `at ${kf(f)}: |T| = ${K.cx.abs(g).toFixed(2)}`, 6, s + 46); ctx.fillStyle = col('--muted'); ctx.fillText('dashed: |T| = 1', 6, s + 72);
      const bb = bodePanel(ctx, { x: s + 92, y: 34, w: cv.w - s - 106, h: cv.h - 92 }, { f0: 10, f1: 1e5, mag: [-60, 60], ph: [-270, 0], c: [{ b, color: col('--ink') }], m, marks: [{ f, color: col('--s4') }] });
      ro.fc(kf(m.fc)); ro.pm(sg(m.pm, 0, '°'), m.pm > 45 ? 'good' : m.pm < 30 ? 'warn' : ''); ro.gm((m.gm < 0 ? '−' : '') + Math.abs(m.gm).toFixed(1) + ' dB', m.gm > 6 ? 'good' : m.gm < 0 ? 'warn' : ''); const ok = clStable(T); ro.s(ok ? 'stable' : 'unstable', ok ? 'good' : 'warn'); return { n: nn, b: bb };
    },
  });

  const zPM = (d) => { const f = (z) => (Math.atan((2 * z) / Math.sqrt(Math.sqrt(1 + 4 * z ** 4) - 2 * z * z)) * 180) / PI; let a = 0, b = 6; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (f(m) < d) a = m; else b = m; } return a; };
  SIMS.ctlpm = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 530, ctl: [{ id: 'p', label: 'Phase margin', min: 0, max: 76, step: 1, value: 60, fmt: (v) => v + '°' }], ro: [{ id: 'o', label: 'Overshoot' }, { id: 'n', label: 'Swings above 5 %' }], text: ' ', steps: [{ p: 60 }, { p: 45 }, { p: 20 }, { p: 0 }], live: 7, over({ ctx, g, tau }) { const t = 40 * hold(tau); future(ctx, g.o.X(t), g.r); ball(ctx, g.o.X(t), g.o.Y(K.at(g.q, t)), g.c); },
    draw({ ctx, cv, P, ro }) {
      const z = P.p < 0.5 ? 0 : zPM(P.p), wc = Math.sqrt(Math.sqrt(1 + 4 * z ** 4) - 2 * z * z), t = K.lin(0, 40, 900), f = (z1, w1) => t.map((q) => { const u = q / w1; if (z1 >= 1) { const r = Math.sqrt(z1 * z1 - 1) || 1e-6; return 1 - Math.exp(-z1 * u) * (Math.cosh(r * u) + (z1 / r) * Math.sinh(r * u)); } const w = Math.sqrt(1 - z1 * z1); return 1 - Math.exp(-z1 * u) * (Math.cos(w * u) + (z1 / w) * Math.sin(w * u)); }); // time in units of 1/ωc
      const y = f(z, 1 / wc);
      const r0 = { x: 74, y: 34, w: cv.w - 92, h: cv.h - 98 }, oo = K.plot(ctx, r0, { xlim: [0, 40], ylim: [0, 2.1], xticks: [0, 10, 20, 30, 40], yticks: [0, 0.5, 1, 1.5, 2], bands: [{ y0: 0.95, y1: 1.05, color: col('--good') + '26' }], ylabel: 'closed-loop response to a step', ylabelOff: 52, xlabel: 'time, in units of 1/ωc', series: [{ x: t, y, color: P.p >= 45 ? col('--good') : col('--accent'), width: 4 }], legend: [['±5 % band', col('--good')]] });
      const os = z < 1 ? 100 * Math.exp((-PI * z) / Math.sqrt(1 - z * z)) : 0; ro.o(os.toFixed(0) + ' %', os < 25 ? 'good' : 'warn'); let n = 0; for (let k = 1; k < 200 && z > 0 && z < 1; k++) if (Math.exp((-PI * z * k) / Math.sqrt(1 - z * z)) > 0.05) n = k; ro.n(z === 0 ? 'no end' : String(n), n <= 2 && z > 0 ? 'good' : 'warn');
      host.querySelector('.modecap').innerHTML = P.p >= 45 ? '<b>45° to 60°:</b> one clean overshoot, then settled.' : P.p > 0 ? '<b>Below 45°:</b> the output rings several times before it settles.' : '<b>0°:</b> the limit. The oscillation neither grows nor dies; below 0° it grows.';
      return { o: oo, r: r0, q: { x: t, y }, c: P.p >= 45 ? col('--good') : col('--accent') };
    },
  });

  const two = (f, Q) => [1, 1 / (W2 * f * Q), 1 / (W2 * f) ** 2], S0 = W2 * 2500;
  const CASES = {
    A: { T: { n: [100, 100 / (W2 * 150)], d: two(35, 10) }, f: [1, 1e5], tm: 5, t: 'A zero before the crossover', c: 'The resonance takes 180° of phase. The zero at 150 Hz gives almost 90° back in time.' },
    B: { T: { n: [100], d: pm(two(35, 10), [1, 1 / (W2 * 120)]) }, f: [1, 1e5], tm: 10, t: 'A pole before the crossover', c: 'A third pole at 120 Hz instead of the zero: the phase is below −180° at the crossover.' },
    C: { T: { n: [0.38 * 0.55, (0.38 * 0.1) / S0, 0.38 / S0 ** 2], d: pm(pm([0, 1 / S0], [1, 1 / S0]), [0.5, 0.06 / S0, 1 / S0 ** 2]) }, f: [50, 1e5], tm: 5, t: 'Good margins, hidden risk', c: 'PM and GM look fine, but a resonance after the crossover brings the curve close to −1.' },
  };
  SIMS.ctlcases = (host, cfg) => K.lab(host, {
    side: 370, h: cfg.h || 640, ctl: [{ id: 'c', type: 'seg', label: 'Loop gain', options: [['A', 'A'], ['B', 'B'], ['C', 'C']], value: 'A' }], ro: [{ id: 'pm', label: 'Phase margin' }, { id: 'gm', label: 'Gain margin' }, { id: 'd', label: 'Closest to −1' }, { id: 's', label: 'Closed loop' }], text: ' ', steps: [{ c: 'A' }, { c: 'B' }, { c: 'C' }], live: 10,
    over({ ctx, g, tau, P }) { const [a, b] = CASES[P.c].f, f = a * Math.pow(b / a, tau); g.b.dot(ctx, 0, f, col('--accent')); g.n(ctx, f, col('--accent')); },
    draw({ ctx, cv, P, ro }) {
      const q = CASES[P.c], b = K.bode(ev(q.T), q.f[0], q.f[1], 700), m = margins(b), ok = clStable(q.T), g = ev(q.T); host.querySelector('.modecap').innerHTML = `<span class="mt">${q.t}</span>${q.c}`;
      let d = 9, nr = null; for (const l of K.lin(Math.log10(q.f[0]), Math.log10(q.f[1]), 2500)) { const v = g([0, W2 * Math.pow(10, l)]), e = Math.hypot(1 + v[0], v[1]); if (e < d) { d = e; nr = v; } }
      const s = 370, bw = cv.w - s - 176; const bb = bodePanel(ctx, { x: 80, y: 34, w: bw, h: cv.h - 92 }, { f0: q.f[0], f1: q.f[1], mag: P.c === 'C' ? [-60, 40] : [-80, 80], ph: [-270, 0], c: [{ b, color: col('--ink') }], m });
      const xs = 80 + bw + 84, nn = nyq(ctx, xs, 34, s - 70, q.T, q.f[0] / 10, 1e6, { near: d < 0.9 ? nr : null });
      const t = K.lin(0, q.tm * 1e-3, 700), y = stepResp({ n: q.T.n, d: pa(q.T.n, q.T.d) }, t), y0 = 34 + s - 70 + 54;
      K.plot(ctx, { x: xs, y: y0, w: s - 70, h: cv.h - y0 - 58 }, { xlim: [0, q.tm], ylim: ok ? [0, 1.8] : [-3, 5], xticks: K.lin(0, q.tm, 6), yticks: ok ? [0, 1] : [-3, 1, 5], title: 'closed-loop step', xlabel: 'ms', hlines: [{ v: 1, dash: [4, 4], color: col('--muted') }], series: [{ x: t.map((v) => v * 1e3), y: ok ? y : y.slice(0, 1 + y.findIndex((v) => Math.abs(v - 1) > 8)), color: ok ? col('--ink') : col('--bad'), width: 3 }] });
      ro.pm((m.pm < 0 ? '−' : '') + Math.abs(m.pm).toFixed(0) + '°', m.pm > 45 ? 'good' : 'warn'); ro.gm(m.gm == null ? '∞' : (m.gm < 0 ? '−' : '') + Math.abs(m.gm).toFixed(0) + ' dB', m.gm == null || m.gm > 6 ? 'good' : 'warn'); ro.d(d.toFixed(2), d > 0.5 && ok ? 'good' : 'warn'); ro.s(ok ? 'stable' : 'unstable', ok ? 'good' : 'warn'); return { b: bb, n: nn };
    },
  });

  // ================= design lab =================
  const P2 = boost({ Vin: 12, D: 0.5, L: 4e-5, C: 1e-4, R: 12 }); window.CTL = { P2, typ, CASES, boost, simBoost, voReal };
  SIMS.ctldesign = (host, cfg) => K.lab(host, {
    side: 370, h: cfg.h || 640, ctl: [{ id: 'k', label: 'Gain K', min: 0.5, max: 3.3, step: 0.02, value: 2.3, fmt: (v) => Math.pow(10, v).toFixed(0) }, { id: 'z', label: 'Double zero', min: 2.5, max: 3.7, step: 0.02, value: 3, fmt: (v) => kf(Math.pow(10, v)) }, { id: 'p', label: 'Double pole', min: 3.7, max: 5, step: 0.02, value: 4.7, fmt: (v) => kf(Math.pow(10, v)) }],
    ro: [{ id: 'fc', label: 'Crossover f<sub>c</sub>' }, { id: 'pm', label: 'Phase margin' }, { id: 'gm', label: 'Gain margin' }, { id: 's', label: 'Closed loop' }], text: 'Plant: f<sub>0</sub> = 1.26 kHz, Q = 9.5, RHP zero at 11.9 kHz, f<sub>s</sub> = 100 kHz', live: 6, over({ ctx, g, tau }) { const t = g.tm * hold(tau); future(ctx, g.o.X(t), g.r); const e = g.q.x[g.q.x.length - 1]; if (t <= e) ball(ctx, g.o.X(t), g.o.Y(K.at(g.q, t)), g.c); },
    steps: cfg.steps || [{ k: 0.6, z: 3.7, p: 5 }, { k: 1.8, z: 2.8, p: 5 }, { k: 2.2, z: 2.8, p: 5 }, { k: 2.5, z: 2.8, p: 4.3 }],
    draw({ ctx, cv, P, ro }) {
      const Kc = Math.pow(10, P.k), z = Math.pow(10, P.z), p = Math.pow(10, P.p), C = typ(Kc, [z, z], [p, p * 1.01]), T = tmul(P2.G, C), b = K.bode(ev(T), 10, 1e5, 500), m = margins(b), ok = clStable(T), w2 = 300, bw = cv.w - w2 - 176;
      bodePanel(ctx, { x: 80, y: 34, w: bw, h: cv.h - 92 }, { f0: 10, f1: 1e5, mag: [-60, 80], ph: [-360, 90], c: [{ g: P2.G, color: col('--s1'), width: 2.4, dash: [8, 6], lab: 'plant P' }, { g: C, color: col('--s4'), width: 2.4, dash: [3, 4], lab: 'compensator C' }, { b, color: col('--ink'), lab: 'loop T = C·P' }], m });
      const tm = !ok ? 0.6 : m.fc < 300 ? 10 : 4, t = K.lin(0, tm * 1e-3, 800), y = loadStep(P2, C, t).map((v) => Math.max(-9, Math.min(9, v)));
      const cut = y.findIndex((v) => Math.abs(v) >= 2), yy = ok || cut < 0 ? y : y.slice(0, cut + 1), yl = Math.max(0.6, K.niceMax(Math.max(...y.map(Math.abs)) * 1.02)), lim = ok ? Math.min(3, yl) : 2;
      const r1 = { x: 80 + bw + 92, y: 34, w: w2 - 16, h: cv.h - 92 }, o1 = K.plot(ctx, r1, { xlim: [0, tm], ylim: [-lim, lim], xticks: [0, tm / 2, tm], yticks: [-lim, 0, lim].map((v) => [v, String(+v.toFixed(2)).replace('-', '−')]), title: 'output after +1 A of load', ylabel: 'V', ylabelOff: 56, xlabel: 'time, ms', hlines: [{ v: 0, color: col('--muted'), dash: [4, 4] }], series: [{ x: t.map((v) => v * 1e3).slice(0, yy.length), y: yy, color: ok ? col('--ink') : col('--bad'), width: 3 }] });
      if (!ok) { ctx.font = '700 19px ' + K.font; ctx.fillStyle = col('--bad'); ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText('grows without limit', cv.w - 24, 44); }
      ro.fc(kf(m.fc)); ro.pm((m.pm < 0 ? '−' : '') + Math.abs(m.pm).toFixed(0) + '°', m.pm >= 45 ? 'good' : m.pm < 30 ? 'warn' : ''); ro.gm(m.gm == null ? '∞' : (m.gm < 0 ? '−' : '') + Math.abs(m.gm).toFixed(1) + ' dB', m.gm == null || m.gm > 6 ? 'good' : m.gm < 3 ? 'warn' : ''); ro.s(ok ? 'stable' : 'unstable', ok ? 'good' : 'warn'); return { o: o1, r: r1, tm, q: { x: t.map((v) => v * 1e3).slice(0, yy.length), y: yy }, c: ok ? col('--ink') : col('--bad') };
    },
  });

  // ================= current mode =================
  SIMS.ctlpwm = (host, cfg) => canv(host, 1472, cfg.h || 500, (ctx, cv, k) => {
    const M = 5, n = 100, ac = col('--accent'), s1 = col('--s1'), half = 640, saw = [], x = [], vc = [], g1 = [], il = [], ir = [], g2 = []; let i = 0.7 - 0.615, on = 1;
    const m1 = 1.6, m2 = 1; for (let c = 0; c < M; c++) { on = 1; for (let j = 0; j < n; j++) { const t = c + j / n, v = 0.3 + 0.09 * t, r = c < 2 ? 0.7 : 0.98; x.push(t); saw.push(j / n); vc.push(v); g1.push(j / n < v ? 1 : 0); if (on && i >= r) on = 0; il.push(i); ir.push(r); g2.push(on); i += (on ? m1 : -m2) / n; } }
    const xt = Array.from({ length: M + 1 }, (_, q) => [q, q ? (q > 1 ? q : '') + 'T_s' : '0']);
    const pan = (X0, title, col1, a, b, g, la) => { ctx.font = '700 24px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(title, X0, 0); return K.stack(ctx, { x: X0, y: 40, w: half - 20, h: cv.h - 80 }, { xlim: [0, M], xticks: xt, fs: 20, gap: 26, rows: [{ lab: la, h: 2, color: col1, ylim: [0, 1.08], s: [{ x, y: a, color: col1 }, { x, y: b, color: ac, width: 3.4, dash: [9, 6], step: 1 }] }, { lab: 'q', ylim: [-0.05, 1.15], s: [{ x, y: g, step: 1 }] }] }); };
    const G = [pan(110, 'Voltage mode (or average current mode)', s1, saw, vc, g1, 'ramp')]; if (k >= 1) G.push(pan(110 + half + 90, 'Peak current mode', s1, il, ir, g2, 'i_L'));
    ctx.font = '700 19px ' + K.font; ctx.fillStyle = ac; ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText('control voltage', 110 + half - 24, 6); if (k >= 1) ctx.fillText('current reference', 1472 - 10, 6); return G;
  }, { steps: 1, live: 12, over: (ctx, G, tau) => G.forEach((g) => K.cursor(ctx, g, 5 * tau)) });

  // perturbed and steady inductor current under peak-current control. m1 = 1/D, m2 = 1/(1 − D): ripple 1; mc = x·m2
  function sub(D, x, d0, N) {
    const m1 = 1 / D, m2 = 1 / (1 - D), mc = x * m2, Ic = 1 + mc * D, X1 = [], Y = []; let i = d0;
    for (let c = 0; c < N; c++) { const ton = Math.max(0, Math.min(1, (Ic - i) / (m1 + mc))), pk = i + m1 * ton; X1.push(c, c + ton); Y.push(i, pk); i = Math.max(-1.5, pk - m2 * (1 - ton)); }
    X1.push(N); Y.push(i); return { x: X1, y: Y, Ic, mc, a: -(m2 - mc) / (m1 + mc) };
  } window.CTL.sub = sub;
  SIMS.ctlsub = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 540, ctl: [{ id: 'd', label: 'Duty cycle D', min: 0.2, max: 0.85, step: 0.01, value: 0.4, fmt: (v) => v.toFixed(2) }, { id: 'x', label: 'Ramp slope / falling slope', min: 0, max: 1.2, step: 0.05, value: 0, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 'a', label: 'Error ratio per period' }, { id: 's', label: 'Inner loop' }], text: cfg.text === false ? '' : 'The disturbance starts at 15 % of the ripple.', steps: cfg.steps || [{ d: 0.4, x: 0 }, { d: 0.6, x: 0 }, { d: 0.6, x: 0.5 }, { d: 0.6, x: 1 }], live: 12, over({ ctx, g, tau }) { const t = 10 * hold(tau); future(ctx, g.X(t), g.box); if (t < 10) K.cursor(ctx, g, t); },
    draw({ ctx, cv, P, ro }) {
      const N = 10, a = sub(P.d, P.x, 0.15, N), s = sub(P.d, P.x, 0, N), rx = [], ry = []; for (let c = 0; c < N; c++) { rx.push(c, c + 1); ry.push(a.Ic, a.Ic - a.mc); }
      const hi = Math.max(1.25, a.Ic * 1.06), lo = Math.min(-0.25, Math.min(...a.y) - 0.1), ys = a.y.filter((_, k) => k % 2 === 0), ds = ys.map((v) => v), K0 = K.stack(ctx, { x: 88, y: 30, w: cv.w - 102, h: cv.h - 88 }, { xlim: [0, N], fs: 20, gap: 26, xticks: Array.from({ length: N + 1 }, (_, q) => [q, q ? String(q) : '0']), xlabel: 'time, in switching periods', rows: [
        { lab: 'i_L', h: 2.6, ylim: [lo, hi], s: [{ x: rx, y: ry, color: col('--s4'), width: 3, nodot: true }, { x: s.x, y: s.y, color: col('--muted'), width: 2.4, dash: [7, 6] }, { x: a.x, y: a.y, color: col('--accent'), width: 3.6 }] },
        { lab: 'error', ylim: [-1, 1].map((v) => v * Math.max(0.2, Math.min(1.1, Math.max(...ds.map(Math.abs)) * 1.15))), s: [] }] });
      ds.forEach((v, k) => { ctx.fillStyle = col('--accent'); const X0 = K0.X(k), y0 = K0.rows[1].Y(0), y1 = K0.rows[1].Y(v); ctx.fillRect(X0 - (k ? 9 : 0), Math.min(y0, y1), k === N ? 9 : k ? 18 : 9, Math.min(K0.rows[1].h, Math.max(2, Math.abs(y1 - y0)))); });
      ctx.font = '700 18px ' + K.font; ctx.textBaseline = 'top'; let lx = cv.w - 14; ctx.textAlign = 'right'; for (const [t, c] of [['disturbed', '--accent'], ['steady state', '--muted'], ['peak reference', '--s4']]) { ctx.fillStyle = col(c); ctx.fillText(t, lx, 2); lx -= ctx.measureText(t).width + 26; }
      const r = a.a; ro.a(sg(r, 2), Math.abs(r) < 1 ? 'good' : 'warn'); ro.s(Math.abs(r) < 0.999 ? 'stable' : Math.abs(r) < 1.001 ? 'limit' : 'unstable', Math.abs(r) < 0.999 ? 'good' : 'warn'); return K0;
    },
  });

  // ================= rectifier and PFC =================
  const rm = {};
  function rect(Lg, Pw) { // 230 V, 50 Hz, C = 1 mF, constant power load
    const key = Lg + '/' + Pw; if (rm[key]) return rm[key]; const V = 230, w = 100 * PI, Vm = V * Math.SQRT2, N = 1000, dt = 0.02 / N, C = 1e-3, x = [], vs = [], is = []; let v = Vm * 0.97, i = 0;
    for (let c = 0; c < 9; c++) for (let k = 0; k < N; k++) { const s = Vm * Math.sin(w * k * dt), sg = i > 0 ? 1 : i < 0 ? -1 : Math.abs(s) > v ? Math.sign(s) : 0; if (c === 8) { x.push(k * dt * 1e3); vs.push(s); is.push(i); } let id = 0; if (sg) { const n = i + ((s - sg * v) / Lg) * dt; id = Math.abs(i); i = i !== 0 && n * i < 0 ? 0 : n; } v += ((id - Pw / v) / C) * dt; }
    let r = 0, p = 0; const h = []; is.forEach((q, k) => { r += (q * q) / N; p += (q * vs[k]) / N; });
    for (let n = 1; n <= 39; n += 2) { let a = 0, b = 0; for (let k = 0; k < N; k++) { const th = (n * W2 * k) / N; a += is[k] * Math.cos(th); b += is[k] * Math.sin(th); } h.push((Math.SQRT2 * Math.hypot(a, b)) / N); }
    return (rm[key] = { x, vs, is, h, rms: Math.sqrt(r), PF: p / (V * Math.sqrt(r)), pk: Math.max(...is) });
  } window.CTL.rect = rect;
  const LIM = { 3: [3.4, 2.3], 5: [1.9, 1.14], 7: [1, 0.77], 9: [0.5, 0.4], 11: [0.35, 0.33] }, limD = (n, P) => (n === 1 ? 0 : LIM[n] ? Math.min((LIM[n][0] * P) / 1e3, LIM[n][1]) : Math.min((3.85 / n) * (P / 1e3), n === 13 ? 0.21 : 2.25 / n)); window.CTL.limD = limD;
  SIMS.ctlrect = (host, cfg) => K.lab(host, {
    side: 370, h: cfg.h || 540, ctl: [{ id: 'p', label: 'Power', min: 100, max: 600, step: 50, value: 600, fmt: (v) => v + ' W' }, { id: 'l', label: 'Line inductance', min: 1, max: 20, step: 1, value: 2, fmt: (v) => v + ' mH' }], ro: [{ id: 'pf', label: 'Power factor' }, { id: 'i', label: 'Peak current' }, { id: 't', label: 'Current THD' }, { id: 'c', label: 'Class D' }], text: '230 V, 50 Hz, C = 1 mF', steps: [{ p: 600, l: 2 }, { p: 600, l: 20 }], live: 8, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 20 * tau),
    draw({ ctx, cv, P, ro }) {
      const r = rect(P.l * 1e-3, P.p), w1 = Math.round(cv.w * 0.44), im = K.niceMax(r.pk * 1.05);
      const gg = K.stack(ctx, { x: 96, y: 34, w: w1 - 100, h: cv.h - 92 }, { xlim: [0, 20], xticks: [[0, '0'], [5, '5'], [10, '10'], [15, '15'], [20, '20']], xlabel: 'time, ms', fs: 20, gap: 26, labx: 60, rows: [{ lab: 'v_s, V', color: col('--s1'), ylim: [-350, 350], yticks: [[-325, '−325'], [0, '0'], [325, '325']], s: [{ x: r.x, y: r.vs, color: col('--s1') }] }, { lab: 'i_s, A', color: col('--accent'), ylim: [-im, im], yticks: [[-im, '−' + im], [0, '0'], [im, String(im)]], s: [{ x: r.x, y: r.is, color: col('--accent'), width: 3.4 }] }] });
      const bx = w1 + 66, bw = cv.w - bx - 8, H = cv.h - 98, n = 11, ym = K.niceMax(Math.max(...r.h) * 1.05), o = K.plot(ctx, { x: bx, y: 34, w: bw, h: H }, { xlim: [0, n], ylim: [0, ym], yticks: [0, ym / 2, ym].map((v) => [v, String(+v.toFixed(2))]), xticks: [], ylabel: 'RMS current, A', ylabelOff: 48, xlabel: 'harmonic order', legend: [['rectifier', col('--s1')], ['Class D limit', col('--accent')]] }); let ok = true;
      ctx.font = '600 17px ' + K.font; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (let k = 0; k < 20; k++) if (k && r.h[k] > limD(2 * k + 1, P.p)) ok = false;
      for (let k = 0; k < n; k++) { const h = 2 * k + 1, u = bw / n, L = limD(h, P.p); ctx.fillStyle = col('--s1'); ctx.fillRect(bx + u * k + u * 0.14, o.Y(r.h[k]), u * 0.36, 34 + H - o.Y(r.h[k])); if (L) { ctx.fillStyle = col('--accent'); ctx.fillRect(bx + u * k + u * 0.52, o.Y(L), u * 0.34, 34 + H - o.Y(L)); } ctx.fillStyle = col('--muted'); ctx.fillText(h, bx + u * (k + 0.5), 34 + H + 6); }
      let q = 0; for (let k = 1; k < 20; k++) q += r.h[k] ** 2; ro.pf(r.PF.toFixed(2), r.PF > 0.9 ? 'good' : 'warn'); ro.i(r.pk.toFixed(1) + ' A'); ro.t(((100 * Math.sqrt(q)) / r.h[0]).toFixed(0) + ' %'); ro.c(ok ? 'pass' : 'fail', ok ? 'good' : 'warn'); return gg;
    },
  });

  // conduction modes over half a line period: Vo = 400 V, peak line voltage 325 V, same average power
  function cmode(m) {
    const Vo = 400, Vp = 325, g = (x) => Vp * Math.sin(PI * Math.min(1, Math.max(0, x))), x = [0], y = [0], ax = K.lin(0, 1, 121); let av, N = m === 'DCM' ? 24 : 26;
    if (m === 'CCM') { for (let k = 0; k < N; k++) { const t = (k + 0.5) / N, v = g(t), D = 1 - v / Vo, r = (0.42 * v * D) / 100, c = (u) => Math.sin(PI * u); x.push(k / N + D / N, (k + 1) / N); y.push(c(k / N + D / N) + r / 2, Math.max(0, c((k + 1) / N) - r / 2)); } av = ax.map((u) => Math.sin(PI * u)); }
    if (m === 'CrCM') { let t = 0; const T = []; while (t < 0.995) { const v = Math.max(1, g(t + 0.01)), a = 0.017, b = (a * v) / (Vo - v); T.push([t, a, b, v]); t += a + b; } const s = 1 / t; T.forEach(([q, a, b, v]) => { x.push((q + a) * s, (q + a + b) * s); y.push((2 * v) / Vp, 0); }); av = ax.map((u) => Math.sin(PI * u)); }
    if (m === 'DCM') { const a = 0.14, al = (u) => { const v = g(u); return ((v / Vp) * (a + (a * v) / (Vo - v))) / 2; }; let p = 0; ax.forEach((u) => (p += (al(u) * Math.sin(PI * u) * 2) / 121)); av = ax.map((u) => al(u) / p); for (let k = 0; k < N; k++) { const v = g((k + 0.3) / N), b = (a * v) / (Vo - v); x.push(k / N, (k + a) / N, (k + a + b) / N); y.push(0, v / Vp / p, 0); } x.push(1); y.push(0); }
    let r = 0; for (let k = 1; k < x.length; k++) r += ((x[k] - x[k - 1]) * (y[k] ** 2 + y[k] * y[k - 1] + y[k - 1] ** 2)) / 3;
    return { x, y, ax, av, pk: Math.max(...y), rms: Math.sqrt(r) / Math.SQRT1_2 };
  } window.CTL.cmode = cmode;
  const CMT = { DCM: ['Discontinuous (DCM)', 'Fixed frequency. The current rests at zero in every period. The highest peak.'], CrCM: ['Critical (CrCM)', 'The next pulse starts when the current reaches zero, so the frequency varies. The peak is twice the average.'], CCM: ['Continuous (CCM)', 'Fixed frequency. Small ripple around the average: the lowest peak and RMS current.'] };
  SIMS.ctlmodes = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 560, ctl: [{ id: 'm', type: 'seg', label: 'Conduction mode', options: ['DCM', 'CrCM', 'CCM'].map((v) => [v, v]), value: 'DCM' }], ro: [{ id: 'p', label: 'Peak / average peak' }, { id: 'r', label: 'RMS, sine = 1' }], text: ' ', steps: [{ m: 'DCM' }, { m: 'CrCM' }, { m: 'CCM' }], live: 10, over({ ctx, g, tau }) { const t = hold(tau); future(ctx, g.o.X(t), g.r); ball(ctx, g.o.X(t), g.o.Y(K.at(g.q, t)), col('--s1')); },
    draw({ ctx, cv, P, ro }) {
      const q = cmode(P.m); host.querySelector('.modecap').innerHTML = `<span class="mt">${CMT[P.m][0]}</span>${CMT[P.m][1]}`;
      const r1 = { x: 70, y: 34, w: cv.w - 86, h: cv.h - 98 }, o1 = K.plot(ctx, r1, { xlim: [0, 1], ylim: [0, 4.2], xticks: [[0, "0"], [0.5, "5 ms"], [1, "10 ms"]], yticks: [0, 1, 2, 3, 4], ylabel: 'inductor current (normalised)', ylabelOff: 46, xlabel: 'half a line period', series: [{ x: q.x, y: q.y, color: col('--s1'), width: 2.6 }, { x: q.ax, y: q.av, color: col('--accent'), width: 4, dash: [10, 7] }], legend: [['inductor current', col('--s1')], ['average', col('--accent'), [8, 5]]] });
      ro.p((q.pk / Math.max(...q.av)).toFixed(1)); ro.r(q.rms.toFixed(2)); return { o: o1, r: r1, q };
    },
  });
})();
