/* Soft switching: hard-switched buck, snubber trajectory, quasi-resonant ZCS and ZVS buck (after Hart, Introduction to Power Electronics, Chapter 9).
   Quasi-resonant functions work in SI units. y = I_o·Z_0/V_s decides soft switching: ZCS needs y ≤ 1, ZVS needs y ≥ 1. */
(function () {
  'use strict';
  const PI = Math.PI;

  // ---------------- closed forms ----------------
  // sum of the intervals that set the output voltage, times ω0:  ZCS: V_o/V_s = (f_s/f_0)/(2π)·Fc(y);  ZVS: V_o/V_s = 1 − (f_s/f_0)/(2π)·Fv(y)
  const Fc = (y) => y / 2 + PI + Math.asin(y) + (1 + Math.sqrt(1 - y * y)) / y;
  const Fv = (y) => 1 / (2 * y) + PI + Math.asin(1 / y) + y + Math.sqrt(y * y - 1);
  /* one switching period. Returns times, samples and ratios. If the soft condition fails, the switch is forced at the best instant (valley). */
  function zcs(p) {
    const { Vs, Io, L, C, fs } = p, Z = Math.sqrt(L / C), w = 1 / Math.sqrt(L * C), y = (Io * Z) / Vs, ok = y <= 1, T = 1 / fs, t1 = (Io * L) / Vs;
    const a = ok ? PI + Math.asin(y) : 1.5 * PI, t2 = t1 + a / w, v2 = Vs * (1 - Math.cos(a)), i2 = ok ? 0 : Io - Vs / Z, t3 = t2 + (C * v2) / Io;
    const win = ok ? (C * (v2 - Vs)) / Io : 0, toff = t2 + win * 0.5, t = [], i = [], v = [], d = [], N = 400;
    const at = (q) => (q < t1 ? [(Vs / L) * q, 0] : q < t2 ? [Io + (Vs / Z) * Math.sin(w * (q - t1)), Vs * (1 - Math.cos(w * (q - t1)))] : q < t3 ? [0, v2 - (Io / C) * (q - t2)] : [0, 0]);
    const add = (q, e) => { const r = e || at(q); t.push(q); i.push(r[0]); v.push(r[1]); d.push(q < t1 ? Io - r[0] : q >= t3 ? Io : 0); };
    for (let k = 0; k <= N; k++) { const q = (T * k) / N; for (const tt of [t1, t2, t3]) if (tt > (T * (k - 1)) / N && tt <= q && tt < T) { if (tt === t2 && !ok) add(t2, [i2, v2]); if (tt === t3) { t.push(t3); i.push(0); v.push(0); d.push(0); } add(tt); } add(q); }
    return { kind: 'zcs', y, ok, fits: t3 <= T, Z, f0: w / (2 * PI), T, t1, t2, t3, toff, win, v2, i2, t, i, v, d, ipk: Io + Vs / Z, vpk: 2 * Vs, x: fs * ((a - Math.sin(a)) / w + (C * v2 * v2) / (2 * Io * Vs)) /* average of v_C */ };
  }
  function zvs(p) {
    const { Vs, Io, L, C, fs } = p, Z = Math.sqrt(L / C), w = 1 / Math.sqrt(L * C), y = (Io * Z) / Vs, ok = y >= 1, T = 1 / fs, t1 = (Vs * C) / Io;
    const a = ok ? PI + Math.asin(1 / y) : 1.5 * PI, t2 = t1 + a / w, i2 = Io * Math.cos(a), v2 = ok ? 0 : Vs - Io * Z, t3 = t2 + (L * (Io - i2)) / Vs, tz = t2 - (L * i2) / Vs;
    const t = [], i = [], v = [], x = [], N = 400;
    const at = (q) => (q < t1 ? [Io, (Io / C) * q, Vs - (Io / C) * q] : q < t2 ? [Io * Math.cos(w * (q - t1)), Vs + Io * Z * Math.sin(w * (q - t1)), 0] : q < t3 ? [i2 + (Vs / L) * (q - t2), 0, 0] : [Io, 0, Vs]);
    const add = (q, e) => { const r = e || at(q); t.push(q); i.push(r[0]); v.push(r[1]); x.push(r[2]); };
    for (let k = 0; k <= N; k++) { const q = (T * k) / N; for (const tt of [t1, t2, t3]) if (tt > (T * (k - 1)) / N && tt <= q && tt < T) { if (tt === t2 && !ok) add(t2, [i2, v2, 0]); if (tt === t3) add(t3, [Io, 0, 0]); add(tt); } add(q); }
    return { kind: 'zvs', y, ok, fits: t3 <= T, Z, f0: w / (2 * PI), T, t1, t2, t3, tz, ton: (t2 + tz) / 2, win: tz - t2, v2, i2, t, i, v, x_: x, ipk: Io, vpk: Vs + Io * Z, x: 1 - fs * (t3 - t1 / 2) };
  }
  // operating point on the chart: r = R_L/Z_0, fn = f_s/f_0
  function chart(kind, r, fn) {
    const f = (y) => (kind === 'zcs' ? (2 * PI * r * y) / Fc(y) : (2 * PI * (1 - r * y)) / Fv(y)); let lo = kind === 'zcs' ? 1e-4 : 1, hi = kind === 'zcs' ? Math.min(1, 1 / r) : 1 / r;
    const up = kind === 'zcs'; if (up ? fn > f(hi) : fn > f(lo)) return null;
    for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (f(m) < fn === up) lo = m; else hi = m; }
    return { y: lo, x: r * lo };
  }
  // turn-off with a capacitor across the switch (turn-on with a series inductor is the dual). k = C/C_1, C_1 = I_o·t_f/(2V_s). Energies over ½·V_s·I_o·t_f
  const Esw = (k) => (k >= 1 ? 1 / (6 * k) : 1 - (4 / 3) * Math.sqrt(k) + k / 2);
  window.SOFT = { Fc, Fv, zcs, zvs, chart, Esw };
  if (typeof K === 'undefined') return;

  const col = (n) => K.css(n), F = (px, w) => `${w || 700} ${px}px ` + K.font;

  // animation of a custom figure: frame(tau) redraws it, tau runs 0..1 in sec seconds; frame(null) is the still version
  const mover = (frame, sec) => { let tau = 0; const L = K.loop((dt) => { tau = (tau + dt / sec) % 1; frame(tau); }); return { start() { if (!K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); }, reset() { tau = 0; } }; };

  // ---------------- circuits ----------------
  CIRCS.hard = {
    title: 'Buck converter with a hard-switched MOSFET', vb: '0 20 720 340',
    parts: [['V', 'V_s', 70, 200, { side: 'left', pol: 1 }], ['sw', 'S', 220, 90, { rot: -90, dy: -4 }], ['d', 'D', 400, 200], ['I', 'I_o', 600, 200]],
    wires: [['V_s.a', '|-', 'S.a'], ['S.b', [600, 90], 'I_o.a'], ['V_s.b', [70, 310], [600, 310], 'I_o.b'], [[400, 90], 'D.a'], ['D.b', [400, 310]]], dots: [[400, 90], [400, 310]],
    labels: [[300, 72, 'i_S', {}]],
    states: {
      off: { flow: [['I_o', [600, 310], [400, 310], 'D', [400, 90], [600, 90], 'I_o.a']] },
      both: { on: ['S'], flow: [{ p: ['V_s', [70, 90], 'S', [600, 90], 'I_o', [600, 310], [70, 310], 'V_s.b'] }, { p: ['D.b', 'D', [400, 90], [600, 90]], c: 2 }], txt: [[220, 160, 'v_S = V_s', {}]] },
      von: { on: ['S'], flow: [['V_s', [70, 90], 'S', [600, 90], 'I_o', [600, 310], [70, 310], 'V_s.b']], txt: [[220, 160, 'v_S falls', {}]] },
      voff: { flow: [['V_s', [70, 90], 'S', [600, 90], 'I_o', [600, 310], [70, 310], 'V_s.b']], txt: [[220, 160, 'v_S rises', {}]] },
      both2: { flow: [{ p: ['V_s', [70, 90], 'S', [600, 90], 'I_o', [600, 310], [70, 310], 'V_s.b'] }, { p: ['D.b', 'D', [400, 90], [600, 90]], c: 2 }], txt: [[220, 160, 'v_S = V_s', {}]] },
    },
  };
  const sn = { vb: '0 20 460 230' };
  CIRCS.snC = Object.assign({
    title: 'Turn-off snubber', parts: [['sw', 'S', 230, 80, { rot: -90, len: 100, sym: 'ideal', dy: -6 }], ['d', 'D', 165, 150, { rot: 90, len: 90, k: 0.85, lab: '' }], ['R', 'R', 165, 210, { rot: -90, len: 90, side: 'bottom', dy: -4 }], ['C', 'C', 300, 180, { rot: -90, len: 90 }]],
    wires: [[[30, 80], 'S.a'], ['S.b', [430, 80]], [[90, 80], [90, 210], 'R.a'], [[90, 150], 'D.b'], ['D.a', [230, 150], [230, 210]], ['R.b', [230, 210]], [[230, 180], 'C.a'], ['C.b', [370, 180], [370, 80]]],
    dots: [[90, 80], [90, 150], [230, 180], [370, 80]],
    states: { a: { flow: [[[30, 80], [90, 80], [90, 150], 'D', [230, 150], [230, 180], 'C', [370, 180], [370, 80], [430, 80]]] }, b: { on: ['S'], flow: [{ p: ['C.a', [230, 180], [230, 210], 'R', [90, 210], [90, 80], 'S', [370, 80], [370, 180], 'C.b'], c: 1 }] } },
  }, sn);
  CIRCS.snL = Object.assign({
    title: 'Turn-on snubber', parts: [['sw', 'S', 110, 80, { rot: -90, len: 100, sym: 'ideal', dy: -6 }], ['L', 'L', 280, 80, { rot: -90, len: 110 }], ['d', 'D', 245, 180, { rot: -90, len: 80, k: 0.85, lab: '' }], ['R', 'R', 325, 180, { rot: -90, len: 80 }]],
    wires: [[[30, 80], 'S.a'], ['S.b', 'L.a'], ['L.b', [430, 80]], [[190, 80], [190, 180], 'D.a'], ['D.b', 'R.a'], ['R.b', [380, 180], [380, 80]]], dots: [[190, 80], [380, 80]],
    states: { a: { on: ['S'], flow: [[[30, 80], 'S', 'L', [430, 80]]] }, b: { flow: [[[190, 80], 'L', [380, 80], [380, 180], 'R', 'D', [190, 180], [190, 80]]] } },
  }, sn);

  const zcP = [['V', 'V_s', 70, 200, { side: 'left', pol: 1 }], ['sw', 'S', 165, 90, { rot: -90, len: 90, sym: 'ideal', dy: -6 }], ['L', 'L_r', 290, 90, { rot: -90, len: 110 }], ['C', 'C_r', 400, 200, { pol: 1 }], ['d', 'D', 510, 200]];
  const zcW = [['V_s.a', '|-', 'S.a'], ['S.b', 'L_r.a'], [[400, 90], 'C_r.a'], ['C_r.b', [400, 310]], [[510, 90], 'D.a'], ['D.b', [510, 310]]], zcD = [[400, 90], [510, 90], [400, 310], [510, 310]];
  const outP = (x) => [['L', 'L_o', x, 90, { rot: -90, len: 110 }], ['C', 'C_o', x + 100, 200, { side: 'left' }], ['R', 'R_L', x + 200, 200]], outW = (x) => [['L_o.b', [x + 200, 90], 'R_L.a'], [[x + 100, 90], 'C_o.a'], ['C_o.b', [x + 100, 310]]];
  CIRCS.zcs = {
    title: 'ZCS buck converter', vb: '0 30 900 330', parts: zcP.concat(outP(620)), wires: zcW.concat(outW(620), [['L_r.b', 'L_o.a'], ['V_s.b', [70, 310], [820, 310], 'R_L.b']]), dots: zcD.concat([[720, 90], [720, 310]]),
    labels: [[372, 72, 'i_L', {}]], states: { res: { act: ['L_r', 'C_r'] }, io: { dim: ['L_o', 'C_o', 'R_L'], act: ['L_r', 'C_r'], txt: [[700, 345, 'behaves as a constant current I_o', {}]] } },
  };
  const io = (x) => ['I', 'I_o', x, 200, {}];
  CIRCS.zcsi = {
    title: 'ZCS buck converter with a constant output current', vb: '0 25 720 320', parts: zcP.concat([io(630)]), wires: zcW.concat([['L_r.b', [630, 90], 'I_o.a'], ['V_s.b', [70, 310], [630, 310], 'I_o.b']]), dots: zcD, labels: [[372, 72, 'i_L', {}]],
    states: {
      1: { on: ['S'], flow: [['V_s', [70, 90], 'S', 'L_r', [630, 90], 'I_o', [630, 310], [70, 310], 'V_s.b'], { p: ['D.b', 'D', [510, 90], [630, 90]], c: 2 }] },
      '2a': { on: ['S'], flow: [['V_s', [70, 90], 'S', 'L_r', [630, 90], 'I_o', [630, 310], [70, 310], 'V_s.b'], { p: [[400, 90], 'C_r', [400, 310]], c: 2 }], txt: [[460, 160, 'charges', {}]] },
      '2b': { on: ['S'], flow: [['V_s', [70, 90], 'S', 'L_r', [630, 90], 'I_o', [630, 310], [70, 310], 'V_s.b'], { p: [[400, 310], 'C_r', [400, 90]], c: 2 }], txt: [[460, 160, 'discharges', {}]] },
      3: { flow: [{ p: ['C_r.b', 'C_r', [400, 90], [630, 90], 'I_o', [630, 310], [400, 310], 'C_r.b'], c: 2 }] },
      4: { flow: [{ p: ['D.b', 'D', [510, 90], [630, 90], 'I_o', [630, 310], [510, 310], 'D.b'], c: 2 }] },
    },
  };
  const zvP = [['V', 'V_s', 70, 210, { side: 'left', pol: 1 }], ['sw', 'S', 210, 70, { rot: -90, len: 90, sym: 'ideal', dy: -4 }], ['d', 'D_s', 210, 130, { rot: -90, len: 90, k: 0.85, dy: 2 }], ['C', 'C_r', 210, 195, { rot: -90, len: 90, k: 0.9, side: 'bottom' }], ['L', 'L_r', 375, 70, { rot: -90, len: 110 }], ['d', 'D_1', 490, 210]];
  const zvW = [['V_s.a', '|-', 'S.a'], ['S.b', 'L_r.a'], [[130, 70], [130, 195], 'C_r.a'], [[130, 130], 'D_s.a'], [[290, 70], [290, 195], 'C_r.b'], [[290, 130], 'D_s.b'], [[490, 70], 'D_1.a'], ['D_1.b', [490, 320]]], zvD = [[130, 70], [290, 70], [130, 130], [290, 130], [490, 70], [490, 320]];
  const vl = [[154, 222, '+', { cls: 'lbl sm' }], [266, 222, '−', { cls: 'lbl sm' }], [450, 52, 'i_L', {}]];
  const sh = (arr, d) => arr.map((q) => (Array.isArray(q) ? [q[0], q[1] === 90 ? 70 : q[1] === 310 ? 320 : q[1] + d] : q));
  CIRCS.zvs = {
    title: 'ZVS buck converter', vb: '0 15 890 355', parts: zvP.concat(outP(600).map((p) => [p[0], p[1], p[2], p[3] === 90 ? 70 : 210, p[4]])), wires: zvW.concat(outW(600).map((w) => sh(w, 0)), [['L_r.b', 'L_o.a'], ['V_s.b', [70, 320], [800, 320], 'R_L.b']]), dots: zvD.concat([[700, 70], [700, 320]]), labels: vl,
    states: { res: { act: ['L_r', 'C_r'] }, io: { dim: ['L_o', 'C_o', 'R_L'], act: ['L_r', 'C_r'], txt: [[680, 355, 'behaves as a constant current I_o', {}]] } },
  };
  const Cin = [[70, 70], [130, 70], [130, 195], 'C_r', [290, 195], [290, 70]], Dk = { p: ['D_1.b', 'D_1', [490, 70], [630, 70]], c: 2 };
  CIRCS.zvsi = {
    title: 'ZVS buck converter with a constant output current', vb: '0 5 720 350', parts: zvP.concat([['I', 'I_o', 630, 210, {}]]), wires: zvW.concat([['L_r.b', [630, 70], 'I_o.a'], ['V_s.b', [70, 320], [630, 320], 'I_o.b']]), dots: zvD, labels: vl,
    states: {
      1: { flow: [['V_s', ...Cin, 'L_r', [630, 70], 'I_o', [630, 320], [70, 320], 'V_s.b']] },
      '2a': { flow: [['V_s', ...Cin, 'L_r', [630, 70], 'I_o', [630, 320], [70, 320], 'V_s.b'], Dk] },
      '2b': { flow: [['V_s.b', [70, 320], [490, 320], 'D_1', [490, 70], 'L_r', [290, 70], [290, 195], 'C_r', [130, 195], [130, 70], [70, 70], 'V_s.a'], { p: [[490, 70], [630, 70], 'I_o', [630, 320], [490, 320]], c: 2 }] },
      '3a': { flow: [['V_s.b', [70, 320], [490, 320], 'D_1', [490, 70], 'L_r', [290, 70], [290, 130], 'D_s', [130, 130], [130, 70], [70, 70], 'V_s.a'], { p: [[490, 70], [630, 70], 'I_o', [630, 320], [490, 320]], c: 2 }] },
      '3b': { on: ['S'], flow: [['V_s', [70, 70], 'S', 'L_r', [630, 70], 'I_o', [630, 320], [70, 320], 'V_s.b'], Dk] },
      4: { on: ['S'], flow: [['V_s', [70, 70], 'S', 'L_r', [630, 70], 'I_o', [630, 320], [70, 320], 'V_s.b']] },
    },
  };

  // ---------------- interval explorers ----------------
  const tr = [12, 26, 38, 62, 74, 88];
  MODES.hard = {
    c: 'hard',
    waves() {
      const x = [0, ...tr, 100], v = [1, 1, 1, 0, 0, 1, 1, 1], i = [0, 0, 1, 1, 1, 1, 0, 0], px = K.lin(0, 100, 401), ip = (a, q) => { let k = 0; while (k < 6 && x[k + 1] < q) k++; return a[k] + ((a[k + 1] - a[k]) * (q - x[k])) / (x[k + 1] - x[k]); }, p = px.map((q) => ip(v, q) * ip(i, q));
      return { xlim: [0, 100], left: 116, xticks: [[12, ''], [38, ''], [62, ''], [88, '']], rows: [
        { lab: 'v_S', ylim: [-0.08, 1.15], yticks: [[1, 'V_s', 1]], color: col('--s1'), s: [{ x, y: v, color: col('--s1'), width: 3.4 }] },
        { lab: 'i_S', ylim: [-0.08, 1.15], yticks: [[1, 'I_o', 1]], color: col('--accent'), s: [{ x, y: i, color: col('--accent'), width: 3.4 }] },
        { lab: 'p', h: 1.2, ylim: [-0.08, 1.15], yticks: [[1, 'V_{s}I_{o}', 1]], fill: { x: px, y: p, color: col('--bad') + '44' }, s: [{ x: px, y: p, width: 3 }] }] };
    },
    modes: [
      { st: 'off', n: 'S off', eq: 'v<sub>S</sub> = V<sub>s</sub>, &nbsp;i<sub>S</sub> = 0', x0: 0, x1: 12, t: 'S off: the diode carries I<sub>o</sub>', cap: 'The inductor current has only one path. The conducting diode keeps the switch voltage at <b>V<sub>s</sub></b>.' },
      { st: 'both', n: 'Turn-on, i rises', eq: 'v<sub>S</sub> = V<sub>s</sub>, &nbsp;i<sub>S</sub> + i<sub>D</sub> = I<sub>o</sub>', x0: 12, x1: 26, t: 'Turn-on, part 1: the current rises', cap: 'The diode conducts until S carries all of I<sub>o</sub>. Until then the switch still sees <b>the full V<sub>s</sub></b>.' },
      { st: 'von', n: 'Turn-on, v falls', eq: 'i<sub>S</sub> = I<sub>o</sub>, &nbsp;v<sub>S</sub>: V<sub>s</sub> → 0', x0: 26, x1: 38, t: 'Turn-on, part 2: the voltage falls', cap: 'The diode blocks. Now v<sub>S</sub> can fall, while S carries <b>the full I<sub>o</sub></b>.' },
      { st: 'voff', n: 'Turn-off, v rises', eq: 'i<sub>S</sub> = I<sub>o</sub>, &nbsp;v<sub>S</sub>: 0 → V<sub>s</sub>', x0: 62, x1: 74, t: 'Turn-off, part 1: the voltage rises', cap: 'The diode cannot conduct before v<sub>S</sub> = V<sub>s</sub>, so S keeps <b>the full I<sub>o</sub></b> while the voltage rises.' },
      { st: 'both2', n: 'Turn-off, i falls', eq: 'v<sub>S</sub> = V<sub>s</sub>, &nbsp;i<sub>S</sub> + i<sub>D</sub> = I<sub>o</sub>', x0: 74, x1: 88, t: 'Turn-off, part 2: the current falls', cap: 'The diode takes over the current while S sees <b>the full V<sub>s</sub></b>.' },
    ],
  };
  const PC = { Vs: 1, Io: 0.55, L: 1, C: 1, fs: 1 / 9.8 }, PV = { Vs: 1, Io: 1.5, L: 1, C: 1, fs: 1 / 10 };
  const WC = zcs(PC), WV = zvs(PV);
  const gate = (a, b, T, inv) => (inv ? { x: [0, a, b, T], y: [0, 1, 1, 1], step: 1 } : { x: [0, a, T], y: [1, 0, 0], step: 1 });
  function rowsC(w, Vs, Io, lab) {
    const A = col('--accent'), B = col('--s1');
    return [{ lab: 'S', h: 0.4, ylim: [-0.1, 1.2], s: [Object.assign({ color: col('--good'), width: 3 }, gate(Math.min(w.toff, w.T), 0, w.T))] },
      { lab: 'i_L', h: 1.5, ylim: [-0.05 * w.ipk, w.ipk * 1.08], color: A, yticks: [[Io, 'I_o', 1]], s: [{ x: w.t, y: w.i, color: A, width: 3.6 }] },
      { lab: 'v_C', h: 1.5, ylim: [-0.1 * Vs, 2.15 * Vs], color: B, yticks: [[Vs, 'V_s', 1], [2 * Vs, '2V_s', 1]], s: [{ x: w.t, y: w.v, color: B, width: 3.6 }] },
      { lab: 'i_D', h: 0.8, ylim: [-0.08 * Io, 1.2 * Io], yticks: [[Io, 'I_o', 1]], s: [{ x: w.t, y: w.d, width: 3 }] }];
  }
  function rowsV(w, Vs, Io) {
    const A = col('--accent'), B = col('--s1'), on = w.ok ? w.ton : w.t2;
    return [{ lab: 'S', h: 0.4, ylim: [-0.1, 1.2], s: [{ color: col('--good'), width: 3, x: [0, Math.min(on, w.T), w.T], y: [0, on < w.T ? 1 : 0, on < w.T ? 1 : 0], step: 1 }] },
      { lab: 'v_C', h: 1.6, ylim: [-0.06 * w.vpk, w.vpk * 1.08], color: B, yticks: [[Vs, 'V_s', 1]], s: [{ x: w.t, y: w.v, color: B, width: 3.6 }] },
      { lab: 'i_L', h: 1.5, ylim: [-1.12 * Io, 1.2 * Io], color: A, yticks: [[Io, 'I_o', 1]], s: [{ x: w.t, y: w.i, color: A, width: 3.6 }] },
      { lab: 'v_{D1}', h: 0.8, ylim: [-0.1 * Vs, 1.2 * Vs], yticks: [[Vs, 'V_s', 1]], s: [{ x: w.t, y: w.x_, width: 3 }] }];
  }
  const tks = (w) => { const a = [[0, '0'], [w.t1, 't_1'], [w.t2, 't_2'], [w.t3, 't_3'], [w.T, 'T']].filter((q) => q[0] <= w.T * 1.0001), o = []; for (const q of a) { const p = o[o.length - 1]; if (p && q[0] - p[0] < 0.035 * w.T) q[1] = ''; o.push(q); } return o; };
  MODES.zcs = {
    c: 'zcsi', waves: () => ({ xlim: [0, WC.T], left: 124, xticks: tks(WC), rows: rowsC(WC, 1, PC.Io) }),
    modes: [
      { st: '1', n: '0 to t<sub>1</sub>, ramp', eq: 'L<sub>r</sub>·di<sub>L</sub>/dt = V<sub>s</sub>, &nbsp;v<sub>C</sub> = 0', x0: 0, x1: WC.t1, t: '0 to t<sub>1</sub>: the current rises from zero', cap: 'S closes at <b>zero current</b>. The diode still conducts, so L<sub>r</sub> sees V<sub>s</sub> and i<sub>L</sub> rises linearly to I<sub>o</sub>.' },
      { st: '2a', n: 't<sub>1</sub> to t<sub>2</sub>, i<sub>L</sub> &gt; I<sub>o</sub>', eq: 'L<sub>r</sub>·di<sub>L</sub>/dt = V<sub>s</sub> − v<sub>C</sub>, &nbsp;C<sub>r</sub>·dv<sub>C</sub>/dt = i<sub>L</sub> − I<sub>o</sub> &gt; 0', x0: WC.t1, x1: WC.t1 + PI, t: 't<sub>1</sub> to t<sub>2</sub>: resonance, first half', cap: 'The diode blocks. The part of i<sub>L</sub> above I<sub>o</sub> charges C<sub>r</sub>, up to <b>2V<sub>s</sub></b>.' },
      { st: '2b', n: 't<sub>1</sub> to t<sub>2</sub>, i<sub>L</sub> &lt; I<sub>o</sub>', eq: 'L<sub>r</sub>·di<sub>L</sub>/dt = V<sub>s</sub> − v<sub>C</sub>, &nbsp;C<sub>r</sub>·dv<sub>C</sub>/dt = i<sub>L</sub> − I<sub>o</sub> &lt; 0', x0: WC.t1 + PI, x1: WC.t2, t: 't<sub>1</sub> to t<sub>2</sub>: resonance, second half', cap: 'i<sub>L</sub> is below I<sub>o</sub> and C<sub>r</sub> supplies the rest. i<sub>L</sub> reaches zero at t<sub>2</sub>: S opens at <b>zero current</b>.' },
      { st: '3', g: { S: '1 → 0' }, n: 't<sub>2</sub> to t<sub>3</sub>, discharge', eq: 'C<sub>r</sub>·dv<sub>C</sub>/dt = −I<sub>o</sub>, &nbsp;i<sub>L</sub> = 0', x0: WC.t2, x1: WC.t3, t: 't<sub>2</sub> to t<sub>3</sub>: C<sub>r</sub> feeds the load', cap: 'I<sub>o</sub> discharges C<sub>r</sub> linearly. S must be open before v<sub>C</sub> falls below V<sub>s</sub>.' },
      { st: '4', n: 't<sub>3</sub> to T, freewheeling', eq: 'i<sub>D</sub> = I<sub>o</sub>, &nbsp;v<sub>C</sub> = 0', x0: WC.t3, x1: WC.T, t: 't<sub>3</sub> to T: freewheeling', cap: 'v<sub>C</sub> is zero and the diode carries I<sub>o</sub>. <b>This interval sets the output voltage.</b>' },
    ],
  };
  const th = WV.t1 + PI / 2;
  MODES.zvs = {
    c: 'zvsi', waves: () => ({ xlim: [0, WV.T], left: 124, xticks: tks(WV), rows: rowsV(WV, 1, PV.Io) }),
    modes: [
      { st: '1', n: '0 to t<sub>1</sub>, charge', eq: 'C<sub>r</sub>·dv<sub>C</sub>/dt = I<sub>o</sub>, &nbsp;i<sub>L</sub> = I<sub>o</sub>', x0: 0, x1: WV.t1, t: '0 to t<sub>1</sub>: the voltage rises from zero', cap: 'S opens at <b>zero voltage</b>. I<sub>o</sub> charges C<sub>r</sub> linearly to V<sub>s</sub>.' },
      { st: '2a', n: 't<sub>1</sub> to t<sub>2</sub>, i<sub>L</sub> &gt; 0', eq: 'L<sub>r</sub>·di<sub>L</sub>/dt = V<sub>s</sub> − v<sub>C</sub>, &nbsp;C<sub>r</sub>·dv<sub>C</sub>/dt = i<sub>L</sub> &gt; 0', x0: WV.t1, x1: th, t: 't<sub>1</sub> to t<sub>2</sub>: resonance, i<sub>L</sub> &gt; 0', cap: 'D<sub>1</sub> conducts. L<sub>r</sub> gives its energy to C<sub>r</sub>, and v<sub>C</sub> peaks at <b>V<sub>s</sub> + I<sub>o</sub>Z<sub>0</sub></b>.' },
      { st: '2b', n: 't<sub>1</sub> to t<sub>2</sub>, i<sub>L</sub> &lt; 0', eq: 'L<sub>r</sub>·di<sub>L</sub>/dt = V<sub>s</sub> − v<sub>C</sub>, &nbsp;C<sub>r</sub>·dv<sub>C</sub>/dt = i<sub>L</sub> &lt; 0', x0: th, x1: WV.t2, t: 't<sub>1</sub> to t<sub>2</sub>: resonance, i<sub>L</sub> &lt; 0', cap: 'The current reverses and discharges C<sub>r</sub>. v<sub>C</sub> reaches zero at t<sub>2</sub>.' },
      { st: '3a', g: { S: '0 → 1' }, n: 't<sub>2</sub> to t<sub>3</sub>, D<sub>s</sub>', eq: 'L<sub>r</sub>·di<sub>L</sub>/dt = V<sub>s</sub>, &nbsp;v<sub>C</sub> = 0, &nbsp;i<sub>L</sub> &lt; 0', x0: WV.t2, x1: WV.tz, t: 't<sub>2</sub> to t<sub>3</sub>: D<sub>s</sub> conducts', cap: 'D<sub>s</sub> holds the switch voltage at zero. <b>S is turned on now</b>, before i<sub>L</sub> becomes positive.' },
      { st: '3b', n: 't<sub>2</sub> to t<sub>3</sub>, S', eq: 'L<sub>r</sub>·di<sub>L</sub>/dt = V<sub>s</sub>, &nbsp;v<sub>C</sub> = 0, &nbsp;i<sub>L</sub> &gt; 0', x0: WV.tz, x1: WV.t3, t: 't<sub>2</sub> to t<sub>3</sub>: S takes the current', cap: 'L<sub>r</sub> still sees V<sub>s</sub>. i<sub>L</sub> rises linearly to I<sub>o</sub>, where D<sub>1</sub> turns off.' },
      { st: '4', n: 't<sub>3</sub> to T, transfer', eq: 'i<sub>L</sub> = I<sub>o</sub>, &nbsp;v<sub>D1</sub> = V<sub>s</sub>', x0: WV.t3, x1: WV.T, t: 't<sub>3</sub> to T: power transfer', cap: 'S carries I<sub>o</sub> and D<sub>1</sub> blocks V<sub>s</sub>. <b>This interval sets the output voltage.</b>' },
    ],
  };

  // times slide: the same waveforms, one interval shaded per step
  SIMS.qrtimes = function (host, cfg) {
    const c = cfg.kind === 'zcs', w = c ? WC : WV, cv = K.canvas(cfg.w || 760, cfg.h || 600); host.append(cv.el); let k = 0;
    const bd = [[0, w.t1], [w.t1, w.t2], [w.t1, w.t2], [w.t2, w.t3], [w.t3, w.T]];
    function paint(tau) {
      cv.clear(); const b = k ? bd[Math.min(k, 5) - 1] : null, ctx = cv.ctx;
      const g = K.stack(ctx, { x: 124, y: 8, w: cv.w - 136, h: cv.h - 46 }, { xlim: [0, w.T], xticks: tks(w), fs: 19, bands: b ? [{ x0: b[0], x1: b[1], color: col('--accent') + '22' }] : [], rows: c ? rowsC(w, 1, PC.Io) : rowsV(w, 1, PV.Io) });
      ctx.font = F(18); ctx.fillStyle = col('--ink2'); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      if (k >= 2) { if (c) K.ctext(ctx, 'I_o + V_s/Z_0', g.X(w.t1 + PI / 2 + 0.55), g.rows[1].Y(w.ipk * 0.98)); else K.ctext(ctx, 'V_s + I_{o}Z_0', g.X(w.t1 + PI / 2 + 0.7), g.rows[1].Y(w.vpk * 0.97)); }
      if (typeof tau === 'number') { const q = b || [0, w.T]; K.cursor(ctx, g, q[0] + (q[1] - q[0]) * tau); }
    }
    const mv = mover(paint, 4); K.onTheme(() => paint()); paint(); return { step(q) { k = q; mv.reset(); paint(); }, start: mv.start, stop: mv.stop, toggle: mv.toggle };
  };

  // four transitions, hard (grey) and soft (colour)
  SIMS.softgrid = function (host, cfg) {
    const cw = 560, ch = cfg.h || 240, cvs = [], T = [['ZVS', 'off'], ['ZCS', 'off'], ['ZVS', 'on'], ['ZCS', 'on']]; let k = cfg.build === false ? 1 : 0, u = k, cancel = null;
    Object.assign(host.style, { display: 'grid', gridTemplateColumns: `130px ${cw}px ${cw}px`, gap: '14px 46px', alignItems: 'center', justifyContent: 'center' });
    const hd = (t, s) => K.h('div', { html: `<b style="font-size:29px;color:var(--ink)">${t}</b><br><span style="font-size:23px;color:var(--ink2)">${s}</span>`, style: { textAlign: 'center', lineHeight: 1.25 } });
    host.append(K.h('div'), hd('Zero-voltage switching (ZVS)', 'the <b style="color:var(--s1)">voltage</b> is held near zero'), hd('Zero-current switching (ZCS)', 'the <b style="color:var(--accent)">current</b> is held near zero'));
    T.forEach(([a, b], n) => { if (n % 2 === 0) host.append(K.h('div', { html: b === 'off' ? 'Turn-off' : 'Turn-on', style: { font: '700 27px var(--font)', color: 'var(--ink)', textAlign: 'right' } })); const cv = K.canvas(cw, ch); cvs.push(cv); host.append(cv.el); });
    function paint() {
      T.forEach(([a, b], n) => {
        const cv = cvs[n], ctx = cv.ctx, off = b === 'off', x = K.lin(0, 100, 401), A = col('--accent'), B = col('--s1'), sm = (q) => (q <= 0 ? 0 : q >= 1 ? 1 : q), sq = (q) => (q <= 0 ? 0 : q >= 1 ? 1 : 1 - Math.sqrt(1 - q * q)); cv.clear();
        let v = x.map((q) => (off ? sm((q - 34) / 14) : 1 - sm((q - 48) / 14))), i = x.map((q) => (off ? 1 - sm((q - 48) / 14) : sm((q - 34) / 14))); const hv = v, hi = i;
        if (k) { if (a === 'ZVS') v = x.map((q) => (off ? sq((q - 46) / 38) : sq((60 - 22 - (q - 0)) / 26 + 0))); else i = x.map((q) => (off ? sq((38 - q) / 26) : sq((q - 58) / 34))); if (a === 'ZVS' && off) i = x.map((q) => 1 - sm((q - 44) / 14)); if (a === 'ZVS' && !off) i = x.map((q) => sm((q - 40) / 14)); if (a === 'ZCS' && off) v = x.map((q) => sm((q - 40) / 14)); if (a === 'ZCS' && !off) v = x.map((q) => 1 - sm((q - 46) / 14)); }
        if (k && u < 1) { const mix = (a0, b0) => a0.map((q, j) => q + (b0[j] - q) * u); v = mix(hv, v); i = mix(hi, i); }
        const p = x.map((q, j) => v[j] * i[j]), bx = { x: 14, y: 26, w: cw - 28, h: ch - 40 }, X = (q) => bx.x + (q / 100) * bx.w, Y = (q) => bx.y + bx.h * (1 - q);
        const ln = (y, c, w, ds) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(ds || []); ctx.beginPath(); x.forEach((q, j) => ctx[j ? 'lineTo' : 'moveTo'](X(q), Y(y[j]))); ctx.stroke(); ctx.setLineDash([]); };
        ctx.fillStyle = col('--bad') + '40'; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); x.forEach((q, j) => ctx.lineTo(X(q), Y(p[j]))); ctx.lineTo(X(100), Y(0)); ctx.fill();
        ctx.strokeStyle = col('--line'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(X(0), bx.y - 10); ctx.lineTo(X(0), Y(0)); ctx.lineTo(X(100), Y(0)); ctx.stroke();
        if (k) { ln(a === 'ZVS' ? hv : hi, col('--off') || '#999', 2.4, [7, 6]); }
        ln(v, B, 4); ln(i, A, 4); ctx.font = F(20); ctx.textBaseline = 'bottom'; ctx.textAlign = off ? 'left' : 'right'; ctx.fillStyle = A; ctx.fillText('current', off ? X(1.5) : X(98.5), Y(1) - 5); ctx.textAlign = off ? 'right' : 'left'; ctx.fillStyle = B; ctx.fillText('voltage', off ? X(98.5) : X(1.5), Y(1) - 5);
      });
    }
    K.onTheme(() => paint()); paint(); return { steps: cfg.build === false ? 0 : 1, step(q) { if (cfg.build === false || q === k) return; if (cancel) cancel(); k = q; u = 1; if (k) cancel = K.tween(1.4, (e) => { u = e; paint(); }); else paint(); }, stop() { if (cancel) cancel(); cancel = null; u = 1; paint(); } };
  };

  // ---------------- labs ----------------
  SIMS.swfreq = (host) => K.lab(host, {
    side: 440, h: 640,
    ctl: [{ id: 'f', label: 'Switching frequency f<sub>s</sub>', min: 20, max: 500, step: 10, value: 100, fmt: (v) => v + ' kHz' }, { id: 't', label: 'Transition times t<sub>on</sub> + t<sub>off</sub>', min: 20, max: 200, step: 10, value: 100, fmt: (v) => v + ' ns' }],
    ro: [{ id: 'p', label: 'Switching loss' }, { id: 'pc', label: 'Share of the 2 kW output' }, { id: 'l', label: 'Filter inductance' }, { id: 'm', label: 'f<sub>s</sub> for 1 % loss' }],
    text: 'Buck, 400 V to 200 V, 10 A, ripple 2 A peak to peak.',
    steps: [{ f: 100, t: 100 }, { f: 400, t: 100 }, { f: 400, t: 30 }],
    draw({ ctx, cv, P, ro }) {
      const x = K.lin(20, 500, 200), Lf = (f) => (400 * 0.25) / (f * 1e3 * 2) * 1e6, Pf = (f) => 0.5 * 400 * 10 * P.t * 1e-9 * f * 1e3, h = (cv.h - 150) / 2, w = cv.w - 104, xt = [100, 200, 300, 400, 500], pk = K.niceMax(Pf(500));
      const dot = (o, y, c) => { ctx.fillStyle = col(c); ctx.beginPath(); ctx.arc(o.X(P.f), o.Y(y), 10, 0, 7); ctx.fill(); };
      const a = K.plot(ctx, { x: 84, y: 34, w, h }, { xlim: [20, 500], ylim: [0, 2600], xticks: xt.map((v) => [v, '']), yticks: [0, 500, 1000, 1500, 2000, 2500], title: 'Filter inductance for the same ripple, µH', series: [{ x, y: x.map(Lf), color: col('--s1'), width: 4 }] }); dot(a, Lf(P.f), '--s1');
      const b = K.plot(ctx, { x: 84, y: 34 + h + 54, w, h }, { xlim: [20, 500], ylim: [0, pk], xticks: xt.map((v) => [v, v + '']), yticks: [0, pk / 2, pk], title: 'Switching loss, W', xlabel: 'switching frequency, kHz', hlines: pk > 20 ? [{ v: 20, dash: [6, 5], color: col('--muted'), label: '1 % of output' }] : [], series: [{ x, y: x.map(Pf), color: col('--accent'), width: 4 }] }); dot(b, Pf(P.f), '--accent');
      ro.p(Pf(P.f).toFixed(0) + ' W'); ro.pc((Pf(P.f) / 20).toFixed(1) + ' %', Pf(P.f) > 20.01 ? 'warn' : 'good'); ro.l(Lf(P.f).toFixed(0) + ' µH'); ro.m(Math.round(20 / Pf(1)) + ' kHz');
    },
  });

  SIMS.swgate = (host) => K.lab(host, {
    side: 440, h: 600,
    ctl: [{ id: 'r', label: 'Gate resistance R<sub>g</sub>', min: 2, max: 30, step: 1, value: 20, fmt: (v) => v + ' Ω' }],
    ro: [{ id: 't', label: 'Voltage transition t<sub>r</sub>' }, { id: 'd', label: 'dv/dt' }, { id: 'e', label: 'Energy of this edge' }, { id: 'c', label: 'Corner 1/(πt<sub>r</sub>)' }],
    text: 'Example: V<sub>s</sub> = 400 V, I<sub>o</sub> = 10 A, Q<sub>gd</sub> = 20 nC, 6 V across R<sub>g</sub> at the plateau, 100 kHz.',
    steps: [{ r: 20 }, { r: 5 }],
    draw({ ctx, cv, P, ro }) {
      const t = (P.r * 20) / 6, fc = 1e3 / (PI * t), h1 = 215, w = cv.w - 104; // t in ns, fc in MHz
      K.plot(ctx, { x: 84, y: 34, w, h: h1 }, { xlim: [-10, 130], ylim: [-20, 440], xticks: [0, 50, 100].map((v) => [v, v + ' ns']), yticks: [0, 200, 400], title: 'Switch voltage during turn-off, V', series: [{ x: [-10, 0, t, 130], y: [0, 0, 400, 400], color: col('--s1'), width: 4 }] });
      const lx = K.lin(-1, 2.5, 200), env = (f, tr) => { const c = 1e3 / (PI * tr), a = 2 * 400 * 0.5, f1 = 1 / (PI * 5); let q = a; if (f > f1) q *= f1 / f; if (f > c) q *= c / f; return 20 * Math.log10(q / 1e-6); };
      const o = K.plot(ctx, { x: 84, y: 34 + h1 + 78, w, h: cv.h - h1 - 176 }, { xlim: [-1, 2.5], ylim: [40, 180], xticks: [[-1, '0.1'], [0, '1'], [1, '10'], [2, '100']], yticks: [60, 100, 140, 180], title: 'Spectrum envelope of the switch-node voltage, dBµV', xlabel: 'frequency, MHz', series: [{ x: lx, y: lx.map((v) => env(10 ** v, 100)), color: col('--muted'), width: 2.4, dash: [8, 6] }, { x: lx, y: lx.map((v) => env(10 ** v, t)), color: col('--accent'), width: 4 }], legend: [['30 Ω', col('--muted'), [6, 4]], ['now', col('--accent')]] });
      ctx.fillStyle = col('--accent'); ctx.beginPath(); ctx.arc(o.X(Math.log10(fc)), o.Y(env(fc, t)), 9, 0, 7); ctx.fill();
      ro.t(t.toFixed(0) + ' ns'); ro.d((400 / t).toFixed(0) + ' V/ns'); ro.e((0.5 * 400 * 10 * t * 1e-3).toFixed(0) + ' µJ'); ro.c(fc.toFixed(1) + ' MHz');
    },
  });

  SIMS.swtraj = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 640,
    ctl: [{ id: 's', type: 'seg', label: 'Transition', options: [['off', 'turn-off, C across S'], ['on', 'turn-on, L in series']], value: 'off' }, { id: 'k', label: 'Size of C (or L), relative', min: 0, max: 4, step: 0.05, value: 0, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 'v', label: 'Component' }, { id: 'e', label: 'Switch energy' }, { id: 'st', label: 'Energy stored in C or L' }, { id: 'tot', label: 'Sum, if the store is burned' }],
    text: '400 V, 10 A, 50 ns. Energies relative to the hard transition, 100 µJ. Size 1: the ramp ends exactly after 50 ns.',
    steps: cfg.steps || [{ s: 'off', k: 0 }, { s: 'off', k: 1 }, { s: 'off', k: 3 }, { s: 'on', k: 3 }],
    draw({ ctx, cv, P, ro }) {
      const off = P.s === 'off', k = P.k, A = col('--accent'), B = col('--s1'), x = K.lin(-0.4, 2.4, 561);
      const r = (q) => { if (q <= 0) return 0; if (q >= 1e9) return 1; if (!k) return 1; const e = q < 1 ? (q * q) / k : (1 + 2 * (q - 1)) / k; return Math.min(1, e); }, f = (q) => (q <= 0 ? 1 : q >= 1 ? 0 : 1 - q); // r: slow quantity, f: falling one (t in units of 50 ns)
      const slow = x.map(r), fast = x.map(f), v = off ? slow : fast, i = off ? fast : slow, p = x.map((q, j) => v[j] * i[j]), w1 = 560, xt = [0, 1, 2].map((q) => [q, q * 50 + ' ns']);
      const G = K.stack(ctx, { x: 100, y: 10, w: w1 - 100, h: cv.h - 52 }, { xlim: [-0.4, 2.4], xticks: xt, fs: 18, rows: [
        { lab: 'v_S', ylim: [-0.06, 1.12], color: B, yticks: [[1, '400 V']], s: [{ x, y: v, color: B, width: 3.6 }] }, { lab: 'i_S', ylim: [-0.06, 1.12], color: A, yticks: [[1, '10 A']], s: [{ x, y: i, color: A, width: 3.6 }] },
        { lab: 'p', ylim: [-0.06, 1.12], yticks: [[1, '4 kW']], fill: { x, y: p, color: col('--bad') + '44' }, s: [{ x, y: p, width: 3 }] }] });
      const s = Math.min(cv.w - w1 - 96, 330), bx = { x: w1 + 84, y: 90, w: s, h: s }, o = K.plot(ctx, bx, { xlim: [0, 440], ylim: [0, 11], xticks: [0, 200, 400], yticks: [0, 5, 10], xlabel: 'switch voltage, V', ylabel: 'switch current, A', ylabelOff: 52, title: 'Path in the v–i plane', series: [] });
      ctx.strokeStyle = col('--muted'); ctx.lineWidth = 2.4; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(o.X(0), o.Y(10)); ctx.lineTo(o.X(400), o.Y(10)); ctx.lineTo(o.X(400), o.Y(0)); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = A; ctx.lineWidth = 4.5; ctx.beginPath(); x.forEach((q, j) => ctx[j ? 'lineTo' : 'moveTo'](o.X(400 * v[j]), o.Y(10 * i[j]))); ctx.stroke();
      const m = x.reduce((a, q, j) => (Math.abs(fast[j] - 0.5) < Math.abs(fast[a] - 0.5) ? j : a), 0), dx = off ? 1 : -1, j2 = m + 6, j1 = m - 6, a0 = Math.atan2(o.Y(10 * i[j2]) - o.Y(10 * i[j1]), o.X(400 * v[j2]) - o.X(400 * v[j1])), px = o.X(400 * v[m]), py = o.Y(10 * i[m]);
      ctx.save(); ctx.translate(px, py); ctx.rotate(a0); ctx.fillStyle = A; ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-10, -11); ctx.lineTo(-10, 11); ctx.fill(); ctx.restore();
      ctx.font = F(17, 600); ctx.fillStyle = col('--muted'); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText('dashed: hard', o.X(385), o.Y(9.1));
      const e = Esw(k); ro.v(!k ? 'none' : off ? Math.round(k * 625) + ' pF' : (k * 1).toFixed(2) + ' µH'); ro.e(Math.round(100 * e) + ' %', e < 0.3 ? 'good' : e > 0.7 ? 'warn' : ''); ro.st(Math.round(50 * k) + ' %'); ro.tot(Math.round(100 * e + 50 * k) + ' %', 100 * e + 50 * k > 100 ? 'warn' : ''); G.pl = o; return G;
    },
    live: 5, over({ ctx, g, tau }) { // the same instant in both figures
      const t = -0.4 + 2.8 * tau, r = g.o.rows, X = (q) => g.pl.X(400 * K.at(r[0].s[0], q)), Y = (q) => g.pl.Y(10 * K.at(r[1].s[0], q)); K.cursor(ctx, g, t);
      ctx.fillStyle = K.css('--ink'); ctx.beginPath(); ctx.arc(X(t), Y(t), 11, 0, 7); ctx.fill(); ctx.fillStyle = K.css('--paper'); ctx.beginPath(); ctx.arc(X(t), Y(t), 4, 0, 7); ctx.fill();
    },
  });

  const fm = (v, u) => (v * u >= 100 ? (v * u).toFixed(0) : (v * u).toFixed(1));
  function qrlab(kind) {
    const c = kind === 'zcs';
    return (host, cfg) => K.lab(host, {
      side: 440, h: cfg.h || 650,
      ctl: [{ id: 'i', label: 'Load current I<sub>o</sub>', min: 0.5, max: 8, step: 0.1, value: c ? 2.5 : 4, fmt: (v) => v.toFixed(1) + ' A' }, { id: 'f', label: 'Switching frequency f<sub>s</sub>', min: 50, max: c ? 700 : 400, step: 10, value: c ? 400 : 150, fmt: (v) => v + ' kHz' },
        { id: 'l', label: 'Resonant inductor L<sub>r</sub>', min: 0.4, max: 6, step: 0.1, value: c ? 1.6 : 3, fmt: (v) => v.toFixed(1) + ' µH' }, { id: 'c', label: 'Resonant capacitor C<sub>r</sub>', min: 4, max: 50, step: 1, value: c ? 16 : 10, fmt: (v) => v + ' nF' }],
      ro: [{ id: 'y', label: 'I<sub>o</sub>Z<sub>0</sub> / V<sub>s</sub>' }, { id: 's', label: c ? 'Turn-off (needs ≤ 1)' : 'Turn-on (needs ≥ 1)' }, { id: 'x', label: 'V<sub>o</sub> / V<sub>s</sub>' }, { id: 'p', label: c ? 'Peak switch current' : 'Peak switch voltage' }, { id: 'w', label: c ? 'Window to open S' : 'Window to close S' }, { id: 'z', label: 'Z<sub>0</sub>, f<sub>0</sub>' }],
      steps: cfg.steps || (c ? [{ i: 2.5, f: 400, l: 1.6, c: 16 }, { i: 2.5, f: 550, l: 1.6, c: 16 }, { i: 6, f: 400, l: 1.6, c: 16 }, { i: 6, f: 400, l: 1.6, c: 32 }] : [{ i: 4, f: 150, l: 3, c: 10 }, { i: 4, f: 300, l: 3, c: 10 }, { i: 2, f: 150, l: 3, c: 10 }, { i: 2, f: 150, l: 6, c: 8 }]),
      draw({ ctx, cv, P, ro }) {
        const p = { Vs: 48, Io: P.i, L: P.l * 1e-6, C: P.c * 1e-9, fs: P.f * 1e3 }, w = (c ? zcs : zvs)(p);
        ro.y(w.y.toFixed(2), w.ok ? 'good' : 'warn'); ro.z(w.Z.toFixed(1) + ' Ω, ' + (w.f0 / 1e6).toFixed(2) + ' MHz'); ro.p(c ? w.ipk.toFixed(1) + ' A' : w.vpk.toFixed(0) + ' V');
        if (!w.fits) { ro.s('period too short', 'warn'); ro.x('—'); ro.w('—'); ctx.font = F(23, 600); ctx.fillStyle = col('--muted'); ctx.textAlign = 'left'; ctx.fillText('The resonant cycle does not fit in one period.', 130, 180); K.ctext(ctx, 'Lower f_s, L_r or C_r' + (c ? ', or raise I_o.' : '.'), 130, 216); return null; }
        const rows = (c ? rowsC : rowsV)(w, 48, P.i), g = K.stack(ctx, { x: 124, y: 10, w: cv.w - 140, h: cv.h - 50 }, { xlim: [0, w.T], xticks: tks(w), fs: 18, rows, xlabel: '', bands: w.ok ? [] : [{ x0: w.t2 - 0.006 * w.T, x1: w.t2 + 0.006 * w.T, color: col('--bad') + '66' }] });
        ctx.font = F(20); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = col('--bad');
        if (!w.ok) K.ctext(ctx, c ? 'S breaks ' + w.i2.toFixed(1) + ' A: hard turn-off' : 'C_r still at ' + w.v2.toFixed(0) + ' V: hard turn-on', g.X(w.t2) + 14, g.rows[1].top + 16);
        ctx.textAlign = 'right'; ctx.fillStyle = col('--muted'); ctx.font = F(17, 600); ctx.textBaseline = 'top'; ctx.fillText((w.T * 1e6).toFixed(2) + ' µs', g.X(w.T) - 14, g.rows[3].top + g.rows[3].h + 7);
        ro.s(w.ok ? (c ? 'zero current' : 'zero voltage') : c ? 'hard, ' + w.i2.toFixed(1) + ' A' : 'hard, ' + w.v2.toFixed(0) + ' V', w.ok ? 'good' : 'warn'); ro.x(w.x.toFixed(2)); ro.w(w.ok ? fm(w.win, 1e9) + ' ns' : 'none', w.ok ? '' : 'warn'); return g;
      },
      live: 6, over({ ctx, g, tau }) { if (g) K.cursor(ctx, g, g.o.xlim[1] * tau); },
    });
  }
  SIMS.zcslab = qrlab('zcs'); SIMS.zvslab = qrlab('zvs');

  // conversion ratio chart, and the area that gives it
  SIMS.qrchart = (host, cfg) => {
    const c = cfg.kind === 'zcs', fam = c ? [0.5, 1, 2, 5, 10] : [0.1, 0.2, 0.5, 0.8, 0.9];
    return K.lab(host, {
      side: 560, h: cfg.h || 560, ctl: [{ id: 'f', label: 'f<sub>s</sub> / f<sub>0</sub>', min: 0.02, max: 1, step: 0.01, value: c ? 0.5 : 0.3, fmt: (v) => v.toFixed(2) }, { id: 'r', label: 'r = R<sub>L</sub> / Z<sub>0</sub>', min: c ? 0.5 : 0.1, max: c ? 10 : 0.9, step: c ? 0.1 : 0.05, value: c ? 2 : 0.2, fmt: (v) => v.toFixed(c ? 1 : 2) }],
      ro: [{ id: 'x', label: 'V<sub>o</sub> / V<sub>s</sub>' }, { id: 'y', label: 'I<sub>o</sub>Z<sub>0</sub> / V<sub>s</sub> = (V<sub>o</sub>/V<sub>s</sub>)/r' }], text: cfg.text || '', steps: cfg.steps || (c ? [{ f: 0.5, r: 2 }, { f: 0.5, r: 5 }] : [{ f: 0.3, r: 0.2 }, { f: 0.3, r: 0.5 }]),
      draw({ ctx, cv, P, ro }) {
        const curve = (r) => { const x = [], y = []; for (const q of c ? K.lin(0.02, Math.min(1, 1 / r), 160) : K.lin(1, 1 / r, 160)) { const v = r * q, f = c ? (2 * PI * v) / Fc(q) : (2 * PI * (1 - v)) / Fv(q); if (c && v + (f * q) / (4 * PI) > 1.0001) break; x.push(f); y.push(v); } return { x, y }; };
        const S = fam.map((r) => Object.assign(curve(r), { color: col('--s1'), width: 2.4, r })), me = Object.assign(curve(P.r), { color: col('--accent'), width: 4.5 });
        const o = K.plot(ctx, { x: 84, y: 34, w: cv.w - 150, h: cv.h - 98 }, { xlim: [0, 1], ylim: [0, 1], xticks: [0, 0.2, 0.4, 0.6, 0.8, 1], yticks: [0, 0.2, 0.4, 0.6, 0.8, 1], ylabel: 'Vo / Vs', ylabelOff: 56, xlabel: 'fs / f0', series: S.concat([me]) });
        ctx.font = F(17, 600); ctx.fillStyle = col('--s1'); ctx.textBaseline = 'middle'; S.forEach((s) => { const n = c ? s.x.length - 1 : 0, X = o.X(s.x[n]), Y = o.Y(s.y[n]); ctx.beginPath(); ctx.arc(X, Y, 4, 0, 7); ctx.fill(); if (c && s.y[n] > 0.9) { ctx.textAlign = 'center'; ctx.fillText((s.r === 10 ? 'r = ' : '') + s.r, X - (s.r === 1 ? 6 : 0), o.Y(1) - 14); } else { ctx.textAlign = 'left'; ctx.fillText((s.r === 0.5 && c ? 'r = ' : s.r === 0.1 ? 'r = ' : '') + s.r, X + 9, Y + (c ? 2 : s.r > 0.7 ? -4 : 2)); } });
        const q = chart(cfg.kind, P.r, P.f), bad = !q || (c && q.x + (P.f * q.y) / (4 * PI) > 1.0001);
        if (bad) { ro.x('soft switching lost', 'warn'); ro.y(c ? '> 1' : '< 1', 'warn'); if (c && q) { ro.x('period too short', 'warn'); ro.y(q.y.toFixed(2)); } return; }
        ctx.fillStyle = col('--accent'); ctx.beginPath(); ctx.arc(o.X(P.f), o.Y(q.x), 11, 0, 7); ctx.fill(); ro.x(q.x.toFixed(2)); ro.y(q.y.toFixed(2), 'good');
      },
    });
  };

  SIMS.qrstress = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 480,
    ctl: [{ id: 'y', label: 'I<sub>o</sub>Z<sub>0</sub> / V<sub>s</sub>', min: -1, max: 1, step: 0.02, value: -0.3, fmt: (v) => (10 ** v).toFixed(2) }],
    ro: [{ id: 'c', label: 'ZCS: peak switch current' }, { id: 'v', label: 'ZVS: peak switch voltage' }], text: 'Light load is on the left, heavy load on the right.', steps: cfg.steps || [{ y: -0.3 }, { y: 0.3 }, { y: 0.8 }],
    draw({ ctx, cv, P, ro }) {
      const a = K.lin(-1, 0, 100), b = K.lin(0, 1, 100), y = 10 ** P.y, B = { x: 84, y: 34, w: cv.w - 104, h: cv.h - 98 };
      ctx.fillStyle = col('--accent') + '12'; ctx.fillRect(B.x, B.y, B.w / 2, B.h); ctx.fillStyle = col('--s1') + '16'; ctx.fillRect(B.x + B.w / 2, B.y, B.w / 2, B.h);
      const o = K.plot(ctx, B, { xlim: [-1, 1], ylim: [0, 12], xticks: [0.1, 0.2, 0.5, 1, 2, 5, 10].map((v) => [Math.log10(v), v + '']), yticks: [0, 2, 4, 6, 8, 10, 12], xlabel: 'Io·Z0 / Vs (log scale)', ylabel: 'peak stress, per unit', ylabelOff: 56, series: [{ x: a, y: a.map((v) => 1 + 10 ** -v), color: col('--accent'), width: 4.5 }, { x: b, y: b.map((v) => 1 + 10 ** v), color: col('--s1'), width: 4.5 }] });
      ctx.font = F(22); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col('--accent'); ctx.fillText('ZCS works', o.X(-0.5), o.Y(10.8)); K.ctext(ctx, 'i_{pk}/I_o', o.X(-0.55), o.Y(6)); ctx.fillStyle = col('--s1'); ctx.fillText('ZVS works', o.X(0.5), o.Y(10.8)); K.ctext(ctx, 'v_{pk}/V_s', o.X(0.55), o.Y(6));
      const ok = P.y <= 0; ctx.fillStyle = col('--ink'); ctx.beginPath(); ctx.arc(o.X(P.y), o.Y(ok ? 1 + 1 / y : 1 + y), 11, 0, 7); ctx.fill();
      ro.c(y <= 1.0001 ? (1 + 1 / y).toFixed(1) + ' × I<sub>o</sub>' : 'ZCS lost', y <= 1.0001 ? 'good' : 'warn'); ro.v(y >= 0.9999 ? (1 + y).toFixed(1) + ' × V<sub>s</sub>' : 'ZVS lost', y >= 0.9999 ? 'good' : 'warn');
    },
  });
})();
