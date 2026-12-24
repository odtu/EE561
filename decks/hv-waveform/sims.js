/* HV waveform generation: circuits, block diagrams and labs.
   Divider models are normalised to their DC gain: step response = 1 + Σ c·e^(−t/T). */
(function () {
  'use strict';
  const PI = Math.PI, col = (n) => K.css(n), h = K.h, s = K.s;
  const lg = Math.log10, tk = (v, l) => [lg(v), l];
  const si = (v, u, d) => { // engineering format
    const a = Math.abs(v), p = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']].find((q) => a >= q[0] * 0.9995) || [1e-12, 'p'];
    const x = v / p[0]; return (d != null ? x.toFixed(d) : Math.abs(x) >= 99.95 ? x.toFixed(0) : Math.abs(x) >= 9.995 ? x.toFixed(1) : x.toFixed(2)) + ' ' + p[1] + u;
  };
  const txt = (ctx, t, x, y, c, al, sz) => { ctx.font = '700 ' + (sz || 19) + 'px ' + K.font; ctx.fillStyle = c; ctx.textAlign = al || 'left'; ctx.textBaseline = 'middle'; K.ctext(ctx, t, x, y); };
  const dot = (ctx, x, y, c, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r || 8, 0, 7); ctx.fill(); };

  // ---------------- divider and loop models ----------------
  // Identified 3rd-order model of the author's lab divider: poles 172, 43, 8 µs, DC gain 8.36e-4, HF gain 4.78e-3 (speaker notes).
  // The three residues are not given; they were recovered from the published model curve (residual 0.18 mV rms on a 120 mV peak).
  const LAB0 = { c: [1.502, 7.306, -4.0903], T: [172e-6, 43e-6, 8e-6] }, RLV = 118e3, RP = 1 / (1 / 118e3 + 1 / 140e6);
  const IDEAL = { c: [], T: [] };
  // extra capacitance ca across the LV arm: the LV-node pole (43 µs) moves to 43 µs + R_LV·ca, the poles of the HV column stay
  function lab(ca) {
    if (!(ca > 0)) return LAB0;
    const T0 = 43e-6, T1 = T0 + RLV * ca, a = -1 / T1;
    const H = 1 + LAB0.c.reduce((q, k, i) => q + (k * a * LAB0.T[i]) / (1 + a * LAB0.T[i]), 0);
    return { c: [0, 2].map((i) => (LAB0.c[i] * (1 - T0 / LAB0.T[i])) / (1 - T1 / LAB0.T[i])).concat(-H * (1 - T0 / T1)), T: [LAB0.T[0], LAB0.T[2], T1] };
  }
  const oneRC = (tz, tp) => ({ c: [tz / tp - 1], T: [tp] });
  const labRC = (clv) => oneRC(573e-6, RP * (clv + 4.1e-12)); // 140 MΩ ∥ 4.1 pF over 118 kΩ ∥ C_LV
  const stepOf = (d, t) => (t < 0 ? 0 : d.c.reduce((a, k, i) => a + k * Math.exp(-t / d.T[i]), 1));
  const peakOf = (d) => { let m = 0; for (let k = 0; k <= 1500; k++) m = Math.max(m, stepOf(d, k * 2e-6)); return m; };
  const { mul, div, add } = K.cx;
  const Hs = (d) => (q) => d.c.reduce((a, k, i) => { const z = [q[0] * d.T[i], q[1] * d.T[i]]; return add(a, mul([k, 0], div(z, [1 + z[0], z[1]]))); }, [1, 0]);
  const F1 = 1e5, F2 = 2 * PI * 2e5; // 10 kΩ · 1 nF and 200 kHz, rad/s
  const loopT = (d, f0) => { const H = Hs(d); return (q) => mul(H(q), div([2 * PI * f0, 0], mul(q, mul([1, q[1] / F1], [1, q[1] / F2])))); };
  // closed-loop step, RK4: x0 integrator, x1 and x2 power stage (x2 = real output), then the divider states
  const memo = new Map();
  function closed(d, f0) {
    const key = f0 + '|' + d.c.join() + d.T.join(); if (memo.has(key)) return memo.get(key);
    const n = 3 + d.c.length, w = 2 * PI * f0, dt = 1e-6, N = 2000, hf = d.c.reduce((a, b) => a + b, 1);
    let x = new Float64Array(n); const y = new Float64Array(n), k = [0, 1, 2, 3].map(() => new Float64Array(n));
    const mon = (z) => { let m = hf * z[2]; for (let i = 3; i < n; i++) m -= d.c[i - 3] * z[i]; return m; };
    const f = (z, o) => { o[0] = w * (1 - mon(z)); o[1] = F1 * (z[0] - z[1]); o[2] = F2 * (z[1] - z[2]); for (let i = 3; i < n; i++) o[i] = (z[2] - z[i]) / d.T[i - 3]; };
    const r = { t: [], v: [], m: [], pk: 0, mpk: 0 };
    for (let j = 0; j <= N; j++) {
      const m = mon(x); r.pk = Math.max(r.pk, x[2]); r.mpk = Math.max(r.mpk, m);
      if (j < 400 || j % 5 === 0) { r.t.push(j * dt * 1e3); r.v.push(x[2]); r.m.push(m); }
      f(x, k[0]); for (let i = 0; i < n; i++) y[i] = x[i] + (dt / 2) * k[0][i];
      f(y, k[1]); for (let i = 0; i < n; i++) y[i] = x[i] + (dt / 2) * k[1][i];
      f(y, k[2]); for (let i = 0; i < n; i++) y[i] = x[i] + dt * k[2][i];
      f(y, k[3]); for (let i = 0; i < n; i++) x[i] += (dt / 6) * (k[0][i] + 2 * k[1][i] + 2 * k[2][i] + k[3][i]);
    }
    r.at = (ms) => { let i = r.t.findIndex((q) => q >= ms - 1e-9); return r.v[i < 0 ? r.v.length - 1 : i]; };
    if (memo.size > 60) memo.clear(); memo.set(key, r); return r;
  }
  window.HVW = { lab, labRC, oneRC, stepOf, peakOf, loopT, closed, IDEAL };

  // ---------------- circuits ----------------
  const gnd = (x, y) => [[[x - 17, y], [x + 17, y]], [[x - 11, y + 7], [x + 11, y + 7]], [[x - 5, y + 14], [x + 5, y + 14]]];
  // Cockcroft–Walton, 3 stages, positive output
  const CX = [330, 540, 750], TY = 50, BY = 230;
  const CWT = (pos, v) => [[880, 60, pos ? 'source rising:' : 'source falling:', {}], [880, 84, pos ? 'smoothing column charges' : 'pump column charges', {}]].concat(CX.map((x, i) => [x, 262, (typeof v[i] === 'number' && v[i] % 1 ? v[i].toFixed(1) : v[i]) + ' V_{pk}', {}]));
  const cwPath = (pos, k) => { // charging path through stage k
    const top = [], bot = []; for (let i = 0; i <= k; i++) top.push('Ct' + i, [CX[i], TY]); for (let i = 0; i < (pos ? k + 1 : k); i++) bot.push('Cb' + i, [CX[i], BY]);
    return pos ? ['V.a', [120, TY], ...top, 'Dv' + k, ...bot.reverse(), [120, BY], 'V.b'] : ['V.b', [120, BY], ...bot, ...(k ? [[CX[k] - 190, BY]] : [[140, BY]]), 'Dd' + k, ...top.reverse(), [120, TY], 'V.a'];
  };
  CIRCS.hvcw = {
    title: 'Three-stage Cockcroft–Walton multiplier', vb: '20 14 960 254',
    parts: [['S', 'V', 120, 140, { lab: 'V_{pk}', side: 'left' }]]
      .concat(...CX.map((x, i) => [['C', 'Ct' + i, x - 105, TY, { rot: -90, len: 100, lab: '' }], ['C', 'Cb' + i, x - 105, BY, { rot: -90, len: 100, lab: '' }], ['d', 'Dv' + i, x, 140, { rot: 180, len: 120, lab: '' }], ['d', 'Dd' + i, x - 95, 140, { rot: 45, len: 130, lab: '' }]])),
    wires: [['V.a', [120, TY], 'Ct0.a'], ['V.b', [120, BY], 'Cb0.a']].concat(gnd(120, 246), [[[120, BY], [120, 246]]],
      ...CX.map((x, i) => [['Ct' + i + '.b', [x, TY]], ['Cb' + i + '.b', [x, BY]], [[x, TY], 'Dv' + i + '.b'], ['Dv' + i + '.a', [x, BY]], [[x - 190, BY], 'Dd' + i + '.b'], ['Dd' + i + '.a', [x, TY]]].concat(i < 2 ? [[[x, TY], 'Ct' + (i + 1) + '.a'], [[x, BY], 'Cb' + (i + 1) + '.a']] : [])), [[[750, BY], [860, BY]]]),
    dots: CX.flatMap((x) => [[x, TY], [x, BY]]).concat([[120, BY]], [140, 350, 560].map((x) => [x, BY])), terms: [[860, BY, '≈ 2n·V_{pk}', 'top']],
    labels: [[330, 34, 'pump column', { cls: 'capv' }]],
    states: {
      neg: { flow: [['V.b', [120, BY], 'Cb0', [330, BY], 'Cb1', [560, BY], 'Dd2', [750, TY], 'Ct2', [540, TY], 'Ct1', [330, TY], 'Ct0', [120, TY], 'V.a']], txt: CWT(0, [2, 4, 6]) },
      pos: { flow: [{ c: 2, p: ['V.a', [120, TY], 'Ct0', [330, TY], 'Ct1', [540, TY], 'Ct2', [750, TY], 'Dv2', [750, BY], 'Cb2', [540, BY], 'Cb1', [330, BY], 'Cb0', [120, BY], 'V.b'] }], txt: CWT(1, [2, 4, 6]) },
    },
  };
  // start-up from zero: ideal-diode model without load, implicit Euler, 24 steps per half-cycle, 45 cycles. v in units of V_pk
  let cwRun = null;
  function cwStart() {
    if (cwRun) return cwRun; const n = 3, N = 6, M = 48, CY = 45, g = 1, on = 60; let x = new Array(N).fill(0), src = 0; const fr = [];
    for (let k = 1; k <= M * CY; k++) {
      const v = -Math.sin((2 * PI * k) / M), A = Array.from({ length: N }, () => new Array(N + 1).fill(0)), id = [];
      const st = (i, j, G, c) => { if (i >= 0) { A[i][i] += G; if (j >= 0) A[i][j] -= G; A[i][N] += c; } if (j >= 0) { A[j][j] += G; if (i >= 0) A[j][i] -= G; A[j][N] -= c; } }, V = (i) => (i < 0 ? 0 : x[i]);
      for (let m = 0; m < n; m++) {
        if (m) st(m, m - 1, g, g * (x[m] - x[m - 1])); else { A[0][0] += g; A[0][N] += g * (x[0] - src) + g * v; }
        const q = m ? n + m - 1 : -1; st(n + m, q, g, g * (x[n + m] - V(q)));
        const top = x[m] + (v - src), a = V(q) - top, b = top - x[n + m]; if (a > 0) st(m, q, on, 0); if (b > 0) st(n + m, m, on, 0); id.push(a, b);
      }
      for (let i = 0; i < N; i++) for (let w = i + 1; w < N; w++) { const z = A[w][i] / A[i][i]; if (z) for (let q = i; q <= N; q++) A[w][q] -= z * A[i][q]; }
      const y = new Array(N); for (let i = N - 1; i >= 0; i--) { let a = A[i][N]; for (let q = i + 1; q < N; q++) a -= A[i][q] * y[q]; y[i] = a / A[i][i]; }
      x = y; src = v; let b = 0.004, s0 = -1; id.forEach((d, i) => { if (d > b) { b = d; s0 = i; } }); fr.push({ v, b: x.slice(3), s: s0 });
    }
    return (cwRun = { fr, M, CY });
  }
  // the multiplier starting from zero: the conducting stage lights up, the node voltages climb
  SIMS.hvcwcirc = function (host) {
    host.classList.add('sim', 'sim-col'); host.style.display = 'flex'; host.style.minHeight = '0';
    const T = CIRCS.hvcw; for (let k = 0; k < 3; k++) for (const p of [0, 1]) T.states['s' + (2 * k + p)] = { flow: [{ c: p ? 2 : 1, p: cwPath(p, k) }] };
    T.states.idle = {}; const c = CIRC.draw('hvcw', { state: 'neg' }); host.append(c.el); let pos = 0, hold = 0, last = '', step = 0, v = [0, 0, 0], shown = '';
    // pos counts cycles; the motion speeds up from 1.6 s to 0.3 s per cycle
    const L = K.loop((dt) => {
      const R = cwStart(), end = pos >= R.CY - 0.02; if (end) { hold += dt; if (hold > 4) { pos = 0; hold = 0; v = [0, 0, 0]; } } else pos = Math.min(R.CY - 0.02, pos + dt / Math.max(0.3, 1.6 * Math.pow(0.86, pos)));
      const i = Math.floor(pos * R.M), f = R.fr[i], k = Math.floor(pos), st = end || f.s < 0 ? 'idle' : 's' + f.s; if (k) v = R.fr[(k - 1) * R.M + (3 * R.M) / 4 - 1].b;
      const key = st + k + end; if (key === shown) return; shown = key;
      if (st !== last) { c.set(st); last = st; }
      const w = CWT(0, v.map((q) => q.toFixed(1))); w.splice(0, 2, [880, 60, end ? 'charged, no load' : 'cycle ' + (k + 1), {}], [880, 84, end ? '' : f.s < 0 ? 'no diode conducts' : f.s % 2 ? 'smoothing column charges' : 'pump column charges', {}]);
      c.el.lastChild.replaceChildren(...w.map(([x, y, s0]) => K.stext({ class: 'vtxt', x, y, 'text-anchor': 'middle' }, s0)));
    });
    return { steps: 1, step(k) { step = k; if (!L.on) c.set(k ? 'pos' : 'neg'); }, start() { if (!K.calm) { pos = 0; hold = 0; v = [0, 0, 0]; last = shown = ''; L.start(); } }, stop() { L.stop(); c.set(step ? 'pos' : 'neg'); }, toggle() { if (L.on) L.stop(); else L.start(); }, reset() { pos = 0; hold = 0; v = [0, 0, 0]; } };
  };
  // output stages: two series devices per side stand for a longer stack
  const stage = (L) => ({
    title: L ? 'Switched output stage' : 'Linear output stage', vb: '58 8 262 420',
    parts: [['sw', 'Q1', 110, 85, { len: 90, lab: 'Q_1' }], ['sw', 'Q2', 110, 175, { len: 90, lab: 'Q_2' }], ['sw', 'Q3', 110, 265, { len: 90, lab: 'Q_3' }], ['sw', 'Q4', 110, 355, { len: 90, lab: 'Q_4' }], ['C', 'C', 290, 300, { len: 80, lab: 'C_L', dx: -78, dy: 0 }]].concat(L ? [['L', 'L', 210, 220, { rot: -90, len: 90, lab: 'L' }]] : []),
    wires: [[[110, 30], 'Q1.a'], ['Q4.b', [110, 410]], L ? [[110, 220], 'L.a'] : [[110, 220], [290, 220]], ['C.a', [290, 220]], ['C.b', [290, 352]]].concat(L ? [['L.b', [290, 220]]] : [], gnd(290, 352)),
    dots: [[110, 220], [290, 220]], terms: [[110, 30, '+V_{rail}', 'right'], [110, 410, '−V_{rail}', 'right'], [290, 220, 'v_{out}', 'top']],
    states: {
      src: { on: ['Q1', 'Q2'], flow: [[[110, 30], 'Q1', 'Q2', [110, 220]].concat(L ? ['L'] : [], [[290, 220], 'C', [290, 352]])] },
      sink: { on: ['Q3', 'Q4'], flow: [{ c: 2, p: [[290, 352], 'C', [290, 220], [110, 220], 'Q3', 'Q4', [110, 410]] }] },
      lo: !L ? {} : { on: ['Q3', 'Q4'], flow: [{ c: 2, p: [[290, 352], 'C', [290, 220], 'L', [110, 220], 'Q3', 'Q4', [110, 410]] }] },
      ret: !L ? {} : { on: [], flow: [{ c: 2, p: [[290, 352], 'C', [290, 220], 'L', [110, 220], 'Q2:d', 'Q1:d', [110, 30]] }] },
    },
  });
  CIRCS.hvlin = stage(0); CIRCS.hvsw = stage(1);
  // one cell of the cascaded H-bridge
  CIRCS.hvhb = {
    title: 'H-bridge cell', vb: '4 24 350 392',
    parts: [['V', 'V_c', 45, 220, { len: 120, lab: 'V_c', pol: 0 }], ['sw', 'S1', 150, 120, { len: 130, lab: 'S_1' }], ['sw', 'S2', 150, 320, { len: 130, lab: 'S_2' }], ['sw', 'S3', 280, 120, { len: 130, lab: 'S_3' }], ['sw', 'S4', 280, 320, { len: 130, lab: 'S_4' }]],
    wires: [['V_c.a', [45, 40], [280, 40], 'S3.a'], [[150, 40], 'S1.a'], ['V_c.b', [45, 400], [280, 400], 'S4.b'], [[150, 400], 'S2.b'], ['S1.b', 'S2.a'], ['S3.b', 'S4.a'], [[150, 200], [110, 200]], [[280, 240], [335, 240]]],
    dots: [[150, 40], [150, 400], [150, 200], [280, 240]], terms: [[110, 200, 'a', 'bottom'], [335, 240, 'b', 'bottom']],
    states: {
      p: { on: ['S1', 'S4'], flow: [{ p: ['V_c.a', [45, 40], [150, 40], 'S1', [150, 200], [110, 200]] }, { p: [[335, 240], [280, 240], 'S4', [280, 400], [45, 400], 'V_c.b'] }] },
      z1: { on: ['S1', 'S3'], flow: [{ p: [[335, 240], [280, 240], 'S3', [280, 40], [150, 40], 'S1', [150, 200], [110, 200]] }] },
      z2: { on: ['S2', 'S4'], flow: [{ p: [[335, 240], [280, 240], 'S4', [280, 400], [150, 400], 'S2', [150, 200], [110, 200]] }] },
      n: { on: ['S2', 'S3'], flow: [{ p: [[335, 240], [280, 240], 'S3', [280, 40], [45, 40], 'V_c.a'] }, { p: ['V_c.b', [45, 400], [150, 400], 'S2', [150, 200], [110, 200]] }] },
    },
  };
  // the state of cell 1 drives the cell circuit and its state table; the two zero states alternate
  const cellCb = [], cellNow = { s: 'p' }; let zf = 0, lastLv = null;
  const setCell = (lv) => { if (lv === lastLv) return; if (!lv) zf = 1 - zf; lastLv = lv; cellNow.s = lv > 0 ? 'p' : lv < 0 ? 'n' : zf ? 'z1' : 'z2'; cellCb.forEach((f) => f(cellNow.s)); };
  SIMS.hvcell = function (host) { host.classList.add('sim-col'); const c = CIRC.draw('hvhb', { state: cellNow.s }); c.el.style.flex = '1 1 0'; host.append(c.el); cellCb.push((q) => c.set(q)); return {}; };
  SIMS.hvcelltab = function (host) {
    const o = ['p', 'z1', 'z2', 'n'], T = K.states('hvhb', [{ st: 'p', t: '+1', eq: 'v<sub>ab</sub> = +V<sub>c</sub>' }, { st: 'z1', t: '0, upper pair', eq: 'v<sub>ab</sub> = 0' }, { st: 'z2', t: '0, lower pair', eq: 'v<sub>ab</sub> = 0' }, { st: 'n', t: '−1', eq: 'v<sub>ab</sub> = −V<sub>c</sub>' }], 'Cell state (current out of a)');
    host.append(T.el); const m = (q) => T.mark(o.indexOf(q)); cellCb.push(m); m(cellNow.s); return {};
  };
  // four divider types
  const divd = (up, lo) => ({ vb: '30 0 260 420', parts: [].concat(up.p, lo.p), wires: [[[60, 30], [130, 30]], [[130, 390], [130, 396]], [[130, 220], [230, 220]]].concat(up.w, lo.w, gnd(130, 396)), dots: [[130, 220]], terms: [[60, 30, 'V_{in}', 'bottom'], [230, 220, 'V_{LV}', 'top']] });
  const arm = {
    R: (y0, y1, l) => ({ p: [['R', l, 130, (y0 + y1) / 2, { len: y1 - y0, side: 'left', lab: l }]], w: [] }),
    C: (y0, y1, l) => ({ p: [['C', l, 130, (y0 + y1) / 2, { len: y1 - y0, side: 'left', lab: l }]], w: [] }),
    RC: (y0, y1, l) => { const a = y0 + 26, b = y1 - 26, m = (y0 + y1) / 2; return { p: [['R', 'R_{' + l + '}', 130, m, { len: y1 - y0, side: 'left' }], ['C', 'C_{' + l + '}', 205, m, { len: b - a, k: 0.8 }]], w: [[[130, a], [205, a]], [[130, b], [205, b]]] }; },
  };
  CIRCS.dvR = divd(arm.R(30, 220, 'R_{HV}'), arm.R(220, 390, 'R_{LV}'));
  CIRCS.dvC = divd(arm.C(30, 220, 'C_{HV}'), arm.C(220, 390, 'C_{LV}'));
  CIRCS.dvD = divd({ p: [['R', 'R_d', 130, 80, { len: 100, k: 0.8, side: 'left' }], ['C', 'C_{HV}', 130, 175, { len: 90, side: 'left' }]], w: [] }, arm.C(220, 390, 'C_{LV}'));
  CIRCS.dvU = divd(arm.RC(30, 220, 'HV'), arm.RC(220, 390, 'LV'));
  // the two arms with their stray capacitance
  CIRCS.hvarms = {
    title: 'Divider with stray capacitances', vb: '0 0 520 560',
    parts: [['R', 'R_{HV}', 170, 155, { len: 210, k: 1.25, side: 'left' }], ['C', 'C_{HV}', 310, 155, { len: 130, k: 1.1 }], ['R', 'R_{LV}', 170, 395, { len: 210, k: 1.25, side: 'left' }], ['C', 'C_{LV}', 310, 395, { len: 130, k: 1.1 }]],
    wires: [[[70, 40], [170, 40]], [[170, 40], 'R_{HV}.a'], ['R_{HV}.b', 'R_{LV}.a'], ['R_{LV}.b', [170, 516]], [[170, 70], [310, 70], 'C_{HV}.a'], ['C_{HV}.b', [310, 240], [170, 240]], [[170, 310], [310, 310], 'C_{LV}.a'], ['C_{LV}.b', [310, 480], [170, 480]], [[170, 275], [430, 275]]].concat(gnd(170, 516)),
    dots: [[170, 70], [170, 240], [170, 275], [170, 310], [170, 480]], terms: [[70, 40, 'V_{in} (HV)', 'bottom'], [430, 275, 'V_{LV}', 'top']],
    labels: [[372, 188, 'stray, a few pF', { cls: 'capv', an: 'start' }], [372, 428, 'stray + cable', { cls: 'capv', an: 'start' }], [372, 448, '+ scope or ADC', { cls: 'capv', an: 'start' }]],
    states: {
      dc: { dim: ['C_{HV}', 'C_{LV}'], flow: [[[70, 40], [170, 40], 'R_{HV}', [170, 275], 'R_{LV}', [170, 516]]] },
      hf: { dim: ['R_{HV}', 'R_{LV}'], flow: [{ c: 2, p: [[70, 40], [170, 40], [170, 70], [310, 70], 'C_{HV}', [310, 240], [170, 240], [170, 310], [310, 310], 'C_{LV}', [310, 480], [170, 480], [170, 516]] }] },
    },
  };
  // resistor column with stray capacitance to ground
  const LY = [90, 190, 290];
  CIRCS.hvladder = {
    title: 'HV column as a ladder', vb: '24 10 360 530',
    parts: [].concat(...LY.map((y, i) => [['R', 'Ra' + i, 120, y, { len: 100, k: 0.85, lab: '' }], ['C', 'Ca' + i, 205, y, { len: 60, k: 0.7, lab: '' }]]), [['C', 'Ce0', 320, 175, { len: 50, k: 0.7, lab: 'C_e' }], ['C', 'Ce1', 320, 275, { len: 50, k: 0.7, lab: 'C_e' }], ['R', 'R_{LV}', 120, 430, { len: 140, k: 0.95, side: 'left' }], ['C', 'C_{LV}', 205, 430, { len: 90, k: 0.9 }]]),
    wires: [[[50, 30], [120, 30], [120, 40]], [[120, 340], [120, 360]], [[120, 500], [120, 512]], [[120, 350], [300, 350]], [[120, 375], [205, 375], 'C_{LV}.a'], ['C_{LV}.b', [205, 485], [120, 485]]].concat(gnd(120, 512), gnd(320, 200), gnd(320, 300), [[[120, 140], [320, 140], 'Ce0.a'], [[120, 240], [320, 240], 'Ce1.a']],
      ...LY.map((y, i) => [[[120, y - 38], [205, y - 38], 'Ca' + i + '.a'], ['Ca' + i + '.b', [205, y + 38], [120, y + 38]]])),
    dots: [[120, 140], [120, 240], [120, 350]], terms: [[50, 30, 'V_{in}', 'bottom'], [300, 350, 'V_{LV}', 'right']],
  };

  // ---------------- block diagrams ----------------
  const BD = {
    anatomy: {
      vb: '0 0 1472 520', fs: 23,
      boxes: [['bus', 120, 95, 200, 92, 'LV DC bus'], ['inv', 400, 95, 220, 92, 'Resonant inverter\n(ZVS)'], ['xf', 690, 95, 210, 92, 'High-frequency\nHV transformer'], ['cw', 980, 95, 220, 92, 'Cockcroft–Walton\nmultiplier'], ['rail', 1290, 95, 220, 92, '±HV DC rails'],
        ['ref', 120, 290, 200, 92, 'Reference v*(t)\n±10 V'], ['ctl', 510, 290, 220, 92, 'Controller'], ['out', 1290, 290, 220, 92, 'Output stage\nlinear or switched'], ['load', 1290, 455, 220, 84, 'Capacitive load'], ['div', 850, 455, 260, 84, 'HV divider H(s)\n1000 : 1']],
      ar: [[[220, 95], [290, 95]], [[510, 95], [585, 95]], [[795, 95], [870, 95]], [[1090, 95], [1180, 95]], [[1290, 141], [1290, 244]], [[220, 290], [400, 290]], [[620, 290], [1180, 290]], [[1290, 336], [1290, 413]], [[1180, 455], [980, 455]], [[720, 455], [510, 455], [510, 336]]],
      tx: [[20, 28, 'Rail supply: efficient, slow, usually open loop', 'start'], [20, 224, 'Waveform: fast, closed loop', 'start'], [1310, 199, 'power', 'start'], [900, 272, 'gate or drive signals', 'middle'], [1080, 437, 'tens of kV', 'middle'], [610, 437, 'a few volts', 'middle']],
      hl: [['bus', 'inv', 'xf', 'cw', 'rail'], ['ref', 'ctl', 'out'], ['div']], mv: [[0, 1, 2, 3, 4], [5, 6, 7], [8, 9]],
    },
    loop: {
      vb: '0 0 1100 330', fs: 25,
      boxes: [['c', 390, 90, 230, 96, 'Compensator\nC(s)'], ['p', 720, 90, 250, 96, 'Power stage\nP(s)'], ['h', 590, 262, 270, 96, 'HV divider\nH(s)']],
      ar: [[[70, 90], [156, 90]], [[204, 90], [275, 90]], [[505, 90], [595, 90]], [[845, 90], [1000, 90]], [[920, 90], [920, 262], [725, 262]], [[455, 262], [180, 262], [180, 114]]],
      tx: [[52, 97, 'v*', 'end'], [1012, 97, 'v_{out}', 'start'], [200, 142, '−', 'start'], [238, 78, 'e', 'middle'], [330, 246, 'what the loop sees', 'middle']], sum: [180, 90],
      hl: [[], ['h']], mv: [[0, 1, 2, 3], [4, 5]],
    },
    chb: {
      vb: '0 0 640 560', fs: 21,
      boxes: [['src', 85, 280, 160, 100, 'LV DC\n+ ZVS driver'], ['xf', 285, 280, 160, 110, 'MF transformer\n10 kV isolation'], ['c1', 490, 120, 150, 92, 'H-bridge\n2.7 kV'], ['c2', 490, 280, 150, 92, 'H-bridge\n2.7 kV'], ['c3', 490, 440, 150, 92, 'H-bridge\n2.7 kV']],
      ar: [[[165, 280], [205, 280]], [[365, 250], [415, 135]], [[365, 280], [415, 280]], [[365, 310], [415, 425]]],
      ln: [[[540, 74], [540, 40], [600, 40]], [[540, 166], [540, 234]], [[540, 326], [540, 394]], [[540, 486], [540, 520], [600, 520]]], tm: [[600, 40], [600, 520]],
      tx: [[570, 206, 'series', 'start'], [570, 366, 'series', 'start'], [600, 286, 'v_{out}', 'middle']], hl: [[]],
    },
  };
  let nb = 0;
  SIMS.hvbd = function (host, cfg) {
    const B = BD[cfg.d], id = 'hvar' + nb++, g = s('svg', { class: 'bd', viewBox: B.vb, role: 'img', 'aria-label': 'block diagram' });
    g.append(s('defs', {}, s('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto' }, s('path', { d: 'M0,0 L10,5 L0,10 Z', style: 'fill:var(--ink2)' }))));
    for (const p of B.ln || []) g.append(s('polyline', { points: K.pts(p), style: 'stroke:var(--ink2);stroke-width:2.6;fill:none' }));
    for (const p of B.ar) g.append(s('polyline', { class: 'ar', points: K.pts(p), style: `stroke-width:2.6;marker-end:url(#${id})` }));
    for (const p of B.tm || []) g.append(s('circle', { cx: p[0], cy: p[1], r: 6, style: 'fill:var(--panel);stroke:var(--ink2);stroke-width:2.4' }));
    if (B.sum) g.append(s('circle', { cx: B.sum[0], cy: B.sum[1], r: 24, style: 'fill:var(--panel);stroke:var(--ink2);stroke-width:2.4' }), s('text', { x: B.sum[0], y: B.sum[1] + 9, 'text-anchor': 'middle', style: 'font:700 26px var(--font);fill:var(--ink)', text: 'Σ' }));
    // moving signals along the arrows of the highlighted part
    const mv = B.ar.map((p) => { const q = s('polyline', { points: K.pts(p), style: 'fill:none;stroke:var(--flow);stroke-width:9;stroke-linecap:round;stroke-dasharray:.1 18;opacity:0;' + (K.calm ? '' : 'animation:flowmove .8s linear infinite') }); g.append(q); return q; });
    const el = {};
    for (const [n, x, y, w, hh, t] of B.boxes) {
      const q = (el[n] = s('g', { class: 'box' }, s('rect', { x: x - w / 2, y: y - hh / 2, width: w, height: hh, rx: 4 }))), L = t.split('\n');
      L.forEach((l, i) => q.append(s('text', { x, y: y + (i - (L.length - 1) / 2) * (B.fs + 5), style: `font-size:${i ? B.fs - 1 : B.fs}px;font-weight:${i ? 500 : 700}`, text: l }))); g.append(q);
    }
    for (const [x, y, t, an] of B.tx || []) g.append(K.stext({ x, y, 'text-anchor': an, style: `font:600 ${B.fs - 2}px var(--font);fill:var(--muted)` }, t));
    g.style.display = 'block'; host.append(g); host.style.minHeight = '0';
    const hl = cfg.hl || B.hl;
    return { steps: hl.length - 1, step(k) { const on = hl[Math.min(k, hl.length - 1)]; for (const n in el) el[n].classList.toggle('acc', on.includes(n)); if (B.mv && !K.still) { const a = cfg.hl ? B.mv.flat() : B.mv[Math.min(k, B.mv.length - 1)]; mv.forEach((q, i) => (q.style.opacity = a.includes(i) ? 1 : 0)); } } };
  };

  // ---------------- waveforms ----------------
  const ring = (t, T, d) => 1 + 0.42 * Math.exp(-t / d) * Math.cos((2 * PI * t) / T); // after an edge
  const pulse = (x, n) => { const u = (x * n) % 1; return u < 0.55 ? (u < 0.004 ? 0 : ring(u, 0.09, 0.07)) : 1 - ring(u - 0.55, 0.09, 0.07); };
  const SPARK = {
    dc: (x) => 0.72 + 0.05 * Math.sin(2 * PI * 9 * x), ac: (x) => Math.sin(2 * PI * 3 * x), imp: (x) => { const t = (x - 0.08) * 160; return t < 0 ? 0 : 1.037 * (Math.exp(-t / 68.2) - Math.exp(-t / 0.405)); },
    vlf: (x) => Math.sin(2 * PI * x), fast: (x) => (x < 0.04 ? 0 : pulse(x - 0.04, 5)), sq: (x) => ((x * 3) % 1 < 0.5 ? 0.9 : -0.9), dcimp: (x) => { const t = (x - 0.4) * 160; return 0.4 + (t < 0 ? 0 : 0.6 * (Math.exp(-t / 45) - Math.exp(-t / 0.405))); }, stair: (x) => Math.round(3 * Math.sin(2 * PI * 1.5 * x)) / 3,
  };
  SIMS.hvspark = function (host, cfg) {
    const cv = K.canvas(190, 46), f = SPARK[cfg.k], uni = ['imp', 'dc', 'fast', 'dcimp'].includes(cfg.k); host.append(cv.el);
    const paint = () => { cv.clear(); const c = cv.ctx, Y = uni ? (v) => 42 - v * 27 : (v) => 23 - v * 19; c.strokeStyle = col('--line'); c.lineWidth = 1.2; c.beginPath(); c.moveTo(2, Y(0)); c.lineTo(188, Y(0)); c.stroke(); c.strokeStyle = col(cfg.a ? '--accent' : '--ink2'); c.lineWidth = 2.4; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i <= 744; i++) c[i ? 'lineTo' : 'moveTo'](2 + i / 4, Y(f(i / 744))); c.stroke(); };
    K.onTheme(paint); paint(); return {};
  };
  SIMS.hvconv = function (host, cfg) {
    const cv = K.canvas(cfg.w || 880, cfg.h || 600); host.append(cv.el); let pls = [], tau = 0;
    const back = K.h('canvas'); back.width = cv.el.width; back.height = cv.el.height;
    const L = K.loop((dt) => { tau = (tau + dt / 9) % 1; cv.clear(); cv.ctx.drawImage(back, 0, 0, cv.w, cv.h); for (const { o, f, c } of pls) dot(cv.ctx, o.X(tau), o.Y(f(tau)), c, 9); });
    const paint = () => {
      cv.clear(); const x = K.lin(0, 1, 2400), W = cv.w - 30, H = (cv.h - 130) / 2; pls = [];
      const one = (y0, t, f, c, lim, xl) => { const o = K.plot(cv.ctx, { x: 14, y: y0, w: W, h: H }, { xlim: [0, 1], ylim: lim, hlines: [{ v: 0 }], series: [{ x, y: x.map(f), color: c, width: 3 }] }); txt(cv.ctx, t, 14, y0 - 18, c, 'left', 22); txt(cv.ctx, xl, 14 + W, y0 + H + 17, col('--muted'), 'right', 17); pls.push({ o, f, c }); };
      one(36, 'Grid: 50 Hz sine', (q) => Math.sin(2 * PI * q), col('--ink'), [-1.3, 1.3], '20 ms');
      one(36 + H + 62, 'Converter terminal: fast edges, repetition, overshoot', (q) => (q < 0.03 ? 0 : pulse(q - 0.03, 6)), col('--accent'), [-0.6, 1.6], 'a few switching periods, shape only');
      const b = back.getContext('2d'); b.clearRect(0, 0, back.width, back.height); b.drawImage(cv.el, 0, 0);
    };
    K.onTheme(paint); paint(); return { start() { if (!K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); } };
  };

  // ---------------- 0.1 Hz ----------------
  const fHz = (v) => { const f = Math.pow(10, v); return f < 1 ? f.toFixed(2) + ' Hz' : f < 99.5 ? f.toFixed(f < 10 ? 1 : 0) + ' Hz' : si(f, 'Hz'); };
  SIMS.hvvlf = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 560,
    ctl: [{ id: 'f', label: 'Test frequency f', min: -2, max: 2, step: 0.01, value: lg(50), fmt: fHz }, { id: 'l', label: 'Cable length (200 nF/km)', min: 0.5, max: 10, step: 0.5, value: 3, fmt: (v) => v + ' km' }, { id: 'v', label: 'Test voltage, rms', min: 5, max: 60, step: 1, value: 30, fmt: (v) => v + ' kV' }],
    ro: [{ id: 'q', label: 'Reactive power Q' }, { id: 'i', label: 'Current, rms' }, { id: 'c', label: 'Capacitance' }, { id: 'e', label: 'Peak energy ½CV²' }],
    steps: [{ f: lg(50) }, { f: -1 }],
    draw({ ctx, cv, P, ro }) {
      const f = Math.pow(10, P.f), C = P.l * 200e-9, V = P.v * 1e3, Q = (q) => 2 * PI * q * C * V * V;
      const o = K.plot(ctx, { x: 104, y: 16, w: cv.w - 124, h: cv.h - 80 }, { xlim: [-2, 2], ylim: [0, 7], xticks: [tk(0.01, '0.01'), tk(0.1, '0.1'), tk(1, '1'), tk(10, '10'), tk(50, '50'), [2, '100']], yticks: [[0, '1 VA'], [1, ''], [2, '100 VA'], [3, '1 kVA'], [4, ''], [5, '100 kVA'], [6, '1 MVA'], [7, '']], xlabel: 'frequency (Hz)', series: [{ x: [-2, 2], y: [lg(Q(0.01)), lg(Q(100))], color: col('--ink'), width: 4 }] });
      const m = (q, c, r) => { const X = o.X(lg(q)), Y = o.Y(lg(Q(q))); dot(ctx, X, Y, c, r); };
      const a = Math.abs(P.f + 1) < 0.02, b = Math.abs(P.f - lg(50)) < 0.02;
      m(50, col('--muted'), 7); m(0.1, col('--muted'), 7); m(f, col('--accent'), 12);
      txt(ctx, si(Q(50), 'VA', 0), o.X(lg(50)) - 20, o.Y(lg(Q(50))) - 26, col(b ? '--accent' : '--ink2'), 'right', 24); txt(ctx, si(Q(0.1), 'VA', 0), o.X(-1) - 16, o.Y(lg(Q(0.1))) - 26, col(a ? '--accent' : '--ink2'), 'right', 24);
      txt(ctx, '÷ 500', o.X(0.55), o.Y(1.6), col('--muted'), 'center', 30);
      ro.q(si(Q(f), 'VA')); ro.i(si(Q(f) / V, 'A')); ro.c(si(C, 'F')); ro.e(si(C * V * V, 'J')); // ½C(√2·Vrms)² = C·Vrms²
    },
  });

  // ---------------- Cockcroft–Walton ----------------
  const cwR = (n) => (n * (n + 1)) / 2, cwD = (n) => (2 * n ** 3) / 3 + n ** 2 / 2 - n / 6, VPK = 2000;
  SIMS.hvcwlab = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 420,
    ctl: [{ id: 'f', label: 'Supply frequency f', min: lg(50), max: 5.3, step: 0.01, value: lg(5e4), fmt: fHz }, { id: 'n', label: 'Stages n', min: 1, max: 14, step: 1, value: 3 }, { id: 'i', label: 'Load current I', min: 1, max: 20, step: 1, value: 10, fmt: (v) => v + ' mA' }, { id: 'c', label: 'Stage capacitance C', min: 1, max: 50, step: 1, value: 10, fmt: (v) => v + ' nF' }],
    ro: [{ id: 'r', label: 'Ripple δV<sub>pp</sub>' }, { id: 'd', label: 'Voltage drop ΔV' }],
    steps: cfg.steps || [{ f: lg(5e4), n: 3, i: 10, c: 10 }, { f: lg(5e4), n: 3 }, { f: lg(50), n: 3 }, { f: lg(2e4), n: 10 }],
    draw({ ctx, cv, P, ro }) {
      const f = Math.pow(10, P.f), u = (P.i * 1e-3) / (f * P.c * 1e-9), B = { x: 84, y: 30, w: cv.w - 100, h: cv.h - 88 }, no = Math.sqrt(VPK / u);
      const top = 56, o = K.plot(ctx, B, { xlim: [0.4, 14.6], ylim: [0, top], xticks: K.lin(1, 14, 14), yticks: [0, 10, 20, 30, 40, 50], ylabel: 'output (kV)', ylabelOff: 56, xlabel: 'number of stages n' });
      const bw = (B.w / 14.2) * 0.62;
      for (let n = 1; n <= 14; n++) {
        const v0 = (2 * n * VPK) / 1e3, v = v0 - (u * cwD(n)) / 1e3, r = (u * cwR(n)) / 1e3, x = o.X(n) - bw / 2, on = n === P.n;
        ctx.strokeStyle = col('--off'); ctx.lineWidth = 1.6; ctx.setLineDash([4, 4]); ctx.strokeRect(x, o.Y(v0), bw, o.Y(0) - o.Y(v0)); ctx.setLineDash([]);
        if (v > 0) { ctx.fillStyle = on ? col('--accent') : col('--ink2'); ctx.globalAlpha = on ? 1 : 0.45; ctx.fillRect(x, o.Y(v), bw, o.Y(0) - o.Y(v)); ctx.globalAlpha = 1; const lo = Math.max(0, v - r); if (o.Y(lo) - o.Y(v) > 1) { ctx.fillStyle = col('--flow'); ctx.globalAlpha = 0.85; ctx.fillRect(x, o.Y(v), bw, o.Y(lo) - o.Y(v)); ctx.globalAlpha = 1; } }
      }
      const v = 2 * P.n * VPK - u * cwD(P.n);
      txt(ctx, v > 0 ? 'V_{out} = ' + si(v, 'V') + ' of ' + si(2 * P.n * VPK, 'V') : 'cannot deliver this current: drop > ' + si(2 * P.n * VPK, 'V'), B.x + 14, B.y + 24, col('--accent'), 'left', 23);
      txt(ctx, 'dashed: no load. Yellow: ripple. V_{pk} = 2 kV.', B.x + 14, B.y + 54, col('--muted'), 'left', 18);
      if (no >= 1) txt(ctx, 'n_{opt} ≈ ' + (no > 14 ? no.toFixed(0) + ' (off scale)' : no.toFixed(1)), B.x + 14, B.y + 84, col('--ink2'), 'left', 20);
      ro.r(si(u * cwR(P.n), 'V')); ro.d(si(u * cwD(P.n), 'V'), v < 0 ? 'warn' : '');
    },
  });

  // ---------------- capacitive load ----------------
  const AMP = { hs: { V: 1e4, I: 0.04, bw: 19500, sr: 700, n: '10/10B-HS' }, b3: { V: 1e4, I: 0.002, bw: 400, sr: 30, n: '609B-3' }, a30: { V: 3e4, I: 0.02, n: '30/20A' } };
  SIMS.hvcap = (host, cfg) => K.lab(host, {
    side: 470, h: cfg.h || 520,
    ctl: [{ id: 'a', type: 'seg', label: 'Trek amplifier (data-sheet values)', options: [['hs', '10/10B-HS'], ['b3', '609B-3'], ['a30', '30/20A']], value: 'hs' }, { id: 'c', label: 'Load capacitance C', min: 1, max: 5, step: 0.01, value: 3, fmt: (v) => si(Math.pow(10, v) * 1e-12, 'F') }, { id: 'v', label: 'Sine amplitude V<sub>pk</sub>', min: 10, max: 100, step: 5, value: 100, fmt: (v) => v + ' %' }],
    ro: [{ id: 's', label: 'Slew rate I<sub>pk</sub>/C' }, { id: 'f', label: 'Highest sine frequency' }, { id: 'p', label: 'Heat in a linear stage' }, { id: 'l', label: 'Limited by' }],
    steps: cfg.steps || [{ a: 'hs', c: 3, v: 100 }, { c: 1.3 }, { c: 3, v: 25 }, { a: 'b3', v: 100 }],
    draw({ ctx, cv, P, ro }) {
      const A = AMP[P.a], C = Math.pow(10, P.c) * 1e-12, V = (A.V * P.v) / 100, x = K.lin(0, 5, 301), lim = (f) => Math.min(A.V, A.I / (2 * PI * f * C)), top = A.V * 1.25;
      const B = { x: 92, y: 18, w: cv.w - 112, h: cv.h - 84 }, pts = x.filter((q) => !A.bw || q <= lg(A.bw)), X = (q) => B.x + (q / 5) * B.w, Y = (v) => B.y + B.h - (v / top) * B.h;
      ctx.fillStyle = col('--good') + '26'; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); pts.forEach((q) => ctx.lineTo(X(q), Y(lim(Math.pow(10, q))))); ctx.lineTo(X(pts[pts.length - 1]), Y(0)); ctx.fill();
      const o = K.plot(ctx, B, { xlim: [0, 5], ylim: [0, top], xticks: [[0, '1 Hz'], [1, '10 Hz'], [2, '100 Hz'], [3, '1 kHz'], [4, '10 kHz'], [5, '100 kHz']], yticks: [0, 0.25, 0.5, 0.75, 1].map((k) => [k * A.V, (k * A.V) / 1e3 + ' kV']), xlabel: 'sine frequency', series: [{ x, y: x.map((q) => lim(Math.pow(10, q))), color: col('--accent'), width: 4 }] });
      if (A.bw) { ctx.strokeStyle = col('--ink2'); ctx.setLineDash([8, 6]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(o.X(lg(A.bw)), B.y); ctx.lineTo(o.X(lg(A.bw)), B.y + B.h); ctx.stroke(); ctx.setLineDash([]); const rt = lg(A.bw) > 3.5; txt(ctx, 'catalogue: ' + si(A.bw, 'Hz'), o.X(lg(A.bw)) + (rt ? -10 : 10), B.y + 16, col('--ink2'), rt ? 'right' : 'left', 18); }
      const fi = A.I / (2 * PI * C * V), f = Math.min(fi, A.bw || Infinity), byI = !A.bw || fi <= A.bw;
      ctx.strokeStyle = col('--ink2'); ctx.lineWidth = 1.4; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.moveTo(B.x, o.Y(V)); ctx.lineTo(o.X(lg(f)), o.Y(V)); ctx.lineTo(o.X(lg(f)), o.Y(0)); ctx.stroke(); ctx.setLineDash([]);
      dot(ctx, o.X(lg(f)), o.Y(V), col('--accent'), 11);
      txt(ctx, 'usable', o.X(0.35), o.Y(top * 0.09), col('--good'), 'left', 22); const xl = o.X(lg(A.I / (2 * PI * C * A.V))) + 60, right = xl > B.x + B.w - 130; txt(ctx, 'current limit', right ? B.x + B.w - 4 : xl, o.Y(A.V * (right ? 1.12 : 0.62)), col('--accent'), right ? 'right' : 'left', right ? 17 : 19);
      const sl = A.I / C / 1e6; ro.s(sl > (A.sr || Infinity) ? '> ' + A.sr + ' V/µs' : (sl < 10 ? sl.toFixed(1) : sl.toFixed(0)) + ' V/µs'); ro.f(si(f, 'Hz')); ro.p(si(4 * f * C * A.V * V, 'W')); ro.l(byI ? 'output current' : 'bandwidth', byI ? 'warn' : '');
    },
  });

  // ---------------- four quadrants ----------------
  SIMS.hvquad = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 560,
    ctl: [{ id: 'l', type: 'seg', label: 'Load', options: [['c', 'Capacitor'], ['rc', 'C with loss'], ['r', 'Resistor']], value: 'c' }],
    ro: [{ id: 'q', label: 'Operating quadrant' }, { id: 'p', label: 'Amplifier' }, { id: 'a', label: 'Average power', wide: 1 }],
    steps: [{ l: 'c' }, { l: 'rc' }, { l: 'r' }], live: 9,
    draw({ ctx, cv, P, ro }) {
      const ph = P.l === 'c' ? PI / 2 : P.l === 'r' ? 0 : PI / 4, R = 210, cx = 262, cy = cv.h / 2, V = (a) => Math.sin(a), I = (a) => Math.sin(a + ph), S = 258;
      const g = col('--good') + '22', b = col('--flow') + '40';
      ctx.fillStyle = g; ctx.fillRect(cx, cy - S, S, S); ctx.fillRect(cx - S, cy, S, S); ctx.fillStyle = b; ctx.fillRect(cx - S, cy - S, S, S); ctx.fillRect(cx, cy, S, S);
      ctx.strokeStyle = col('--ink2'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - S, cy); ctx.lineTo(cx + S, cy); ctx.moveTo(cx, cy - S); ctx.lineTo(cx, cy + S); ctx.stroke();
      txt(ctx, 'v', cx + S - 14, cy + 18, col('--ink'), 'center', 22); txt(ctx, 'i', cx + 16, cy - S + 14, col('--s1'), 'center', 22);
      [['I  delivers', 1, -1], ['II  returns', -1, -1], ['III  delivers', -1, 1], ['IV  returns', 1, 1]].forEach(([t, a, c]) => txt(ctx, t, cx + a * (S - 10), cy + c * (S - 18) + (c < 0 ? 0 : 0), col('--ink2'), a > 0 ? 'right' : 'left', 20));
      ctx.strokeStyle = col('--accent'); ctx.lineWidth = 4; ctx.beginPath(); for (let k = 0; k <= 180; k++) { const a = (k * PI) / 90; ctx[k ? 'lineTo' : 'moveTo'](cx + R * V(a), cy - R * I(a)); } ctx.stroke();
      const x = K.lin(0, 360, 361), v = x.map((q) => V((q * PI) / 180)), i = x.map((q) => I((q * PI) / 180)), p = v.map((q, k) => q * i[k]), F = (sg, c) => ({ x, y: p.map((q) => (q * sg > 0 ? q : 0)), color: c });
      const g0 = K.stack(ctx, { x: 600, y: 24, w: cv.w - 616, h: cv.h - 70 }, { xlim: [0, 360], fs: 19, xticks: [[0, '0'], [90, '90°'], [180, '180°'], [270, '270°'], [360, '360°']], rows: [{ lab: 'v, i', ylim: [-1.15, 1.15], s: [{ x, y: v }, { x, y: i, color: col('--s1') }] }, { lab: 'p = v·i', ylim: [-1.1, 1.1], color: col('--accent'), fill: [F(1, col('--good') + '55'), F(-1, col('--flow') + '88')], s: [{ x, y: p, color: col('--accent') }] }] });
      ro.a(P.l === 'c' ? 'zero: all energy comes back' : P.l === 'r' ? '½·V<sub>pk</sub>·I<sub>pk</sub>' : '½·V<sub>pk</sub>·I<sub>pk</sub>·cos 45°');
      g0.at = (deg) => { const th = (deg * PI) / 180; dot(ctx, cx + R * V(th), cy - R * I(th), col('--accent'), 13); K.cursor(ctx, g0, deg); // operating point, cursor and readouts at one instant
      const vv = V(th), ii = I(th), z = Math.abs(vv * ii) < 0.02, q = vv >= 0 ? (ii >= 0 ? 'I' : 'IV') : ii >= 0 ? 'II' : 'III';
      ro.q(z ? 'on an axis' : q); ro.p(z ? '—' : vv * ii > 0 ? 'delivers' : 'absorbs', z || vv * ii > 0 ? '' : 'warn'); };
      if (K.still) g0.at(P.l === 'r' ? 45 : 150);
      return g0;
    },
    over: ({ g, tau }) => g.at(tau * 360),
  });

  // ---------------- cascaded H-bridge ----------------
  SIMS.hvchb = function (host, cfg) {
    const cv = K.canvas(cfg.w || 780, cfg.h || 520), P = { w: 'stair' }; let seg, g = null, tau = 0;
    const back = K.h('canvas'); back.width = cv.el.width; back.height = cv.el.height;
    const L = K.loop((dt) => { tau = (tau + dt / 9) % 1; cv.clear(); cv.ctx.drawImage(back, 0, 0, cv.w, cv.h); K.cursor(cv.ctx, g, tau); setCell(K.at(g.o.rows[0].s[0], tau)); });
    const REF = { stair: (x) => 3 * Math.sin(2 * PI * x), saw: (x) => -3.49 + 6.98 * ((x * 2) % 1), pulse: (x) => ((x * 4) % 1 < 0.3 ? 3 : 0) };
    function paint() {
      cv.clear(); const x = K.lin(0, 1, 1201), lv = x.map((q) => K.clamp(Math.round(REF[P.w](Math.min(q, 0.99999))), -3, 3)), cell = [0, 1, 2].map((k) => lv.map((v) => (Math.abs(v) > k ? Math.sign(v) : 0)));
      const row = (lab, y) => ({ lab, ylim: [-1.25, 1.25], yticks: [], s: [{ x, y, step: 1, color: col('--s1') }] });
      g = K.stack(cv.ctx, { x: 150, y: 10, w: cv.w - 166, h: cv.h - 24 }, { xlim: [0, 1], fs: 20, rows: [row('cell 1', cell[0]), row('cell 2', cell[1]), row('cell 3', cell[2]), { lab: 'v_{out}', labx: 100, h: 2.8, ylim: [-3.4, 3.4], yticks: [[3, '8.1 kV', 1], [0, '0'], [-3, '−8.1 kV', 1]], color: col('--accent'), s: [{ x, y: lv, step: 1, color: col('--accent'), width: 3.6 }].concat(P.w !== 'pulse' ? [{ x, y: x.map(REF[P.w]).map((v) => K.clamp(v, -3, 3)), color: col('--muted'), width: 1.8, dash: [6, 6], nodot: true }] : []) }] });
      const b = back.getContext('2d'); b.clearRect(0, 0, back.width, back.height); b.drawImage(cv.el, 0, 0); if (!L.on) setCell(K.at(g.o.rows[0].s[0], P.w === 'pulse' ? 0.15 : P.w === 'saw' ? 0.02 : 0.2));
    }
    seg = K.seg({ options: [['stair', 'Staircase sine'], ['saw', 'Sawtooth'], ['pulse', 'Pulses']], value: 'stair', onChange: (v) => { P.w = v; paint(); } });
    host.classList.add('sim-col'); host.append(seg.el, cv.el); K.onTheme(paint); paint();
    const st = ['stair', 'saw', 'pulse']; return { steps: 2, step(k) { P.w = st[Math.min(k, 2)]; seg.set(P.w); paint(); }, start() { if (!K.calm) L.start(); }, stop() { L.stop(); paint(); }, toggle() { if (L.on) L.stop(); else L.start(); } };
  };

  // ---------------- divider lab ----------------
  const RH = 99.9e6, RL = 1e5, CH = 5e-12, RPAR = 1 / (1 / RH + 1 / RL);
  SIMS.hvdiv = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 560,
    ctl: [{ id: 'c', label: 'LV capacitance C<sub>LV</sub>', min: 1, max: 15, step: 0.005, value: 3.12, fmt: (v) => v.toFixed(2) + ' nF' }],
    ro: [{ id: 'z', label: 'τ<sub>z</sub> = R<sub>HV</sub>C<sub>HV</sub>' }, { id: 'p', label: 'τ<sub>p</sub>' }, { id: 'r', label: 'HF gain / DC gain' }, { id: 'd', label: 'Phase, extreme' }, { id: 's', label: 'Divider', wide: 1 }],
    text: '<span style="font-size:21px">100 MΩ over 100 kΩ, 1000 : 1 at DC, C<sub>HV</sub> = 5 pF.</span>',
    steps: cfg.steps || [{ c: 3.12 }, { c: 4.995 }, { c: 9.085 }],
    draw({ ctx, cv, P, ro }) {
      const tz = RH * CH, tp = RPAR * (P.c * 1e-9 + CH), d = oneRC(tz, tp), k = tz / tp, ac = col('--accent'), hw = Math.round(cv.w * 0.48);
      const x = K.lin(-0.4, 3, 700), ink = col('--ink2');
      const o = K.plot(ctx, { x: 66, y: 36, w: hw - 84, h: cv.h - 100 }, { title: 'Step response of the divider', xlim: [-0.4, 3], ylim: [0, Math.max(2, Math.ceil(k * 1.05))], xticks: [0, 1, 2, 3], yticks: k > 2.8 ? [0, 1, 2, 3, 4, 5] : [0, 0.5, 1, 1.5, 2], ylabel: 'output / final value', ylabelOff: 48, xlabel: 'time (ms)', series: [{ x: [-0.4, 0, 0, 3], y: [0, 0, 1, 1], color: ink, width: 2, dash: [7, 6] }, { x, y: x.map((t) => stepOf(d, t * 1e-3)), color: ac, width: 4 }] });
      const b = K.bode(Hs(d), 1, 1e5, 240), bx = { x: hw + 66, w: cv.w - hw - 84 }, xt = [[0, '1'], [1, '10'], [2, '100'], [3, '1k'], [4, '10k'], [5, '100k']], hh = (cv.h - 146) / 2;
      K.plot(ctx, { x: bx.x, y: 36, w: bx.w, h: hh }, { title: 'Gain relative to DC (dB)', xlim: [0, 5], ylim: [-12, 16], xticks: xt.map((q) => [q[0], '']), yticks: [-10, 0, 10], hlines: [{ v: 0, color: ink, dash: [7, 6], width: 2 }], series: [{ x: b.lf, y: b.mag, color: ac, width: 4 }] });
      K.plot(ctx, { x: bx.x, y: 82 + hh, w: bx.w, h: hh }, { title: 'Phase (degrees)', xlim: [0, 5], ylim: [-45, 45], xticks: xt, yticks: [-30, 0, 30], hlines: [{ v: 0, color: ink, dash: [7, 6], width: 2 }], xlabel: 'frequency (Hz)', series: [{ x: b.lf, y: b.ph, color: ac, width: 4 }] });
      const m = Math.abs(k - 1) < 0.012; ro.z(si(tz, 's')); ro.p(si(tp, 's')); ro.r(k.toFixed(2) + ' ×'); ro.d((m ? 0 : (Math.asin((k - 1) / (k + 1)) * 180) / PI).toFixed(0).replace('-', '−') + '°'); ro.s(m ? 'matched: flat' : k > 1 ? 'spike: under-compensated (lead)' : 'dip: over-compensated (lag)', m ? 'good' : 'warn');
      host.querySelectorAll('.ro-val').forEach((e, i) => { if (i === 4) e.style.fontSize = '23px'; });
      return { o, d };
    }, live: 7,
    over({ ctx, g, tau }) { const t = -0.4 + 3.4 * tau, X = g.o.X(t), v = stepOf(g.d, t * 1e-3), u = t < 0 ? 0 : 1; ctx.strokeStyle = col('--flow'); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(X, g.o.Y(u)); ctx.lineTo(X, g.o.Y(v)); ctx.stroke(); dot(ctx, X, g.o.Y(u), col('--ink2'), 7); dot(ctx, X, g.o.Y(v), col('--accent'), 9); }, // the bar is the reading error
  });

  // ---------------- loop gain ----------------
  const kHz = (v) => (v / 1e3).toFixed(1) + ' kHz';
  SIMS.hvloop = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 600,
    ctl: [{ id: 'd', type: 'seg', label: 'Divider in the feedback path', options: [['ideal', 'Ideal'], ['lab', 'Lab divider (model)']], value: 'ideal' }, { id: 'ca', with: { d: 'lab' }, label: 'Capacitor added to its LV arm', min: 0, max: 8, step: 0.01, value: 0, fmt: (v) => (v ? '+' : '') + v.toFixed(2) + ' nF' }, { id: 'f', label: 'Controller tuned for', min: 2, max: 10, step: 0.5, value: 5, fmt: (v) => v.toFixed(1) + ' kHz' }],
    ro: [{ id: 'c', label: 'Crossover' }, { id: 'p', label: 'Phase margin' }],
    text: '<span style="font-size:20px">Illustrative amplifier: poles at 16 kHz (10 kΩ · 1 nF) and 200 kHz, integral control.</span>',
    steps: cfg.steps || [{ d: 'ideal', ca: 0, f: 5 }, { d: 'lab' }, { d: 'lab', f: 8 }, { d: 'lab', f: 5, ca: 4.23 }],
    draw({ ctx, cv, P, ro }) {
      const f0 = P.f * 1e3, id = K.bode(loopT(IDEAL, f0), 100, 1e6, 320), lb = P.d === 'lab' ? K.bode(loopT(lab(P.ca * 1e-9), f0), 100, 1e6, 320) : null, mi = K.margins(id), m = lb ? K.margins(lb) : mi, ac = col('--accent'), ink = col('--ink');
      const xt = [[2, '100 Hz'], [3, '1 kHz'], [4, '10 kHz'], [5, '100 kHz'], [6, '1 MHz']], X0 = 84, W = cv.w - 104, h1 = (cv.h - 120) * 0.52, h2 = (cv.h - 120) * 0.48;
      const o = K.plot(ctx, { x: X0, y: 34, w: W, h: h1 }, { title: 'Loop gain |T| (dB)', xlim: [2, 6], ylim: [-40, 50], xticks: xt.map((q) => [q[0], '']), yticks: [-40, -20, 0, 20, 40], hlines: [{ v: 0, color: col('--ink2'), width: 1.8 }], series: [{ x: id.lf, y: id.mag, color: ink, width: 3.4 }].concat(lb ? [{ x: lb.lf, y: lb.mag, color: ac, width: 4 }] : []), legend: [['ideal divider', ink]].concat(lb ? [['lab divider' + (P.ca ? ' + ' + P.ca.toFixed(2) + ' nF' : ''), ac]] : []) });
      const q = K.plot(ctx, { x: X0, y: 76 + h1, w: W, h: h2 }, { title: 'Phase (degrees)', xlim: [2, 6], ylim: [-270, 0], xticks: xt, yticks: [-270, -180, -90, 0], hlines: [{ v: -180, color: col('--ink2'), width: 1.8, dash: [8, 6] }], xlabel: 'frequency', series: [{ x: id.lf, y: id.ph, color: ink, width: 3.4 }].concat(lb ? [{ x: lb.lf, y: lb.ph, color: ac, width: 4 }] : []) });
      const mk = (r, c, lf, pl = lf) => { const x = o.X(lg(r.fc)); dot(ctx, x, o.Y(0), c, 9); dot(ctx, x, q.Y(r.pm - 180), c, 9); ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, q.Y(r.pm - 180)); ctx.lineTo(x, q.Y(-180)); ctx.stroke(); txt(ctx, kHz(r.fc), x + (lf ? -14 : 14), o.Y(0) + (lf ? 20 : -20), c, lf ? 'right' : 'left', 20); txt(ctx, 'PM ' + r.pm.toFixed(0) + '°', x + (pl ? -10 : 14), q.Y(-180) + (pl ? 18 : -14), c, pl ? 'right' : 'left', 20); };
      const low = lb && m.fc < mi.fc; mk(mi, ink, !low); if (lb) mk(m, ac, low, true);
      ro.c(kHz(m.fc)); ro.p(m.pm.toFixed(0) + '°', m.pm < 45 ? 'warn' : 'good');
    },
  });

  // ---------------- compensation: one RC against the identified model ----------------
  const MEAS = { 0: '6.96', 3: '1.27', 4.23: '1.11' };
  SIMS.hvcomp = (host, cfg) => K.lab(host, {
    side: 400, w: cfg.w, h: cfg.h || 560,
    ctl: [{ id: 'ca', label: 'Capacitor added to the LV arm', min: 0, max: 8, step: 0.01, value: 0, fmt: (v) => (v ? '+' : '') + v.toFixed(2) + ' nF' }],
    ro: [{ id: 'a', label: 'Peak / final, one RC' }, { id: 'b', label: 'Peak / final, three poles' }, { id: 'm', label: 'Peak / final, measured', wide: 1 }],
    text: '<span style="font-size:20px">Both curves are models, not measurements.</span>',
    steps: [{ ca: 0 }, { ca: 3 }, { ca: 4.23 }, { ca: 7 }],
    draw({ ctx, cv, P, ro }) {
      const ca = P.ca * 1e-9, A = labRC(0.635e-9 + ca), B = lab(ca), ac = col('--accent'), or = col('--s1'), hh = (cv.h - 160) / 2, W = cv.w - 84, pa = Math.max(1, stepOf(A, 0)), pb = peakOf(B), hi = Math.max(pa, pb) > 2 ? 8 : 1.6;
      const pl = (y, t, x1, u, top, xt, yt, lgd) => { const x = [-x1 * 0.04, -1e-9].concat(K.lin(0, x1, 600)), f = (d) => x.map((q) => stepOf(d, q * u)); return K.plot(ctx, { x: 62, y, w: W, h: hh }, { title: t, xlim: [-x1 * 0.04, x1], ylim: [0, top], xticks: xt, yticks: yt, hlines: [{ v: 1, color: col('--ink2'), dash: [7, 6], width: 1.6 }], series: [{ x, y: f(A), color: or, width: 3, dash: [12, 7] }, { x, y: f(B), color: ac, width: 4 }], legend: lgd ? [['one RC per arm', or, [7, 4]], ['three poles', ac]] : null }); };
      const o1 = pl(34, 'First 250 µs', 250, 1e-6, hi, [0, 50, 100, 150, 200, 250].map((q) => [q, q + '']), hi > 2 ? [0, 2, 4, 6, 8] : [0, 0.5, 1, 1.5], 1);
      const o2 = pl(108 + hh, 'First 3 ms, zoomed', 3, 1e-3, 1.6, [[0, '0'], [1, '1 ms'], [2, '2 ms'], [3, '3 ms']], [0, 0.5, 1, 1.5]);
      ro.a(pa.toFixed(2)); ro.b(pb.toFixed(2)); ro.m(MEAS[P.ca] || '—');
      return { A, B, p: [[o1, 250, 1e-6, hi], [o2, 3, 1e-3, 1.6]] };
    }, live: 8,
    over({ ctx, g, tau }) { for (const [o, x1, u, top] of g.p) for (const [d, c] of [[g.A, '--s1'], [g.B, '--accent']]) { const v = stepOf(d, tau * x1 * u); if (v <= top) dot(ctx, o.X(tau * x1), o.Y(v), col(c), 8); } },
  });

  // ---------------- closed loop: monitor against the real output ----------------
  const CASE = { ideal: ['Ideal', () => IDEAL], lab: ['Lab divider', () => lab(0)], comp: ['+4.23 nF', () => lab(4.23e-9)], over: ['6.5 nF', () => labRC(6.5e-9)] };
  SIMS.hvcl = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 580,
    ctl: [{ id: 'd', type: 'seg', label: 'Divider in the loop', options: Object.keys(CASE).map((k) => [k, CASE[k][0]]), value: 'ideal' }, { id: 'f', label: 'Controller tuned for', min: 2, max: 10, step: 0.5, value: 5, fmt: (v) => v.toFixed(1) + ' kHz' }],
    ro: [{ id: 'c', label: 'Crossover' }, { id: 'p', label: 'Phase margin' }, { id: 'a', label: 'Real output, 0.5 ms' }, { id: 'b', label: 'Real output, 1 ms' }, { id: 'k', label: 'Peak of the real output', wide: 1 }],
    text: '<span style="font-size:20px">Simulation with divider models. 6.5 nF: too much LV capacitance, one RC per arm.</span>',
    steps: cfg.steps || [{ d: 'ideal', f: 5 }, { d: 'lab' }, { d: 'over' }, { d: 'comp' }],
    draw({ ctx, cv, P, ro }) {
      const d = CASE[P.d][1](), f0 = P.f * 1e3, r = closed(d, f0), i = closed(IDEAL, f0), m = K.margins(K.bode(loopT(d, f0), 100, 1e6, 320)), ac = col('--accent'), gr = col('--ink2'), w = (cv.w - 150) / 2;
      const pl = (x, t, k, c) => K.plot(ctx, { x, y: 40, w, h: cv.h - 104 }, { xlim: [0, 2], ylim: [0, 1.75], xticks: [0, 0.5, 1, 1.5, [2, '2']], yticks: [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5], xlabel: 'time (ms)', title: t, hlines: [{ v: 1, color: col('--muted'), width: 1.4 }], series: [{ x: i.t, y: i[k], color: gr, width: 2.2, dash: [7, 6] }, { x: r.t, y: r[k], color: c, width: 4 }] });
      const om = pl(62, 'Monitor: what the divider reports', 'm', col('--s1')), o = pl(62 + w + 74, 'Load: the real high voltage', 'v', ac);
      txt(ctx, 'dashed: ideal divider', o.X(1.95), o.Y(0.1), gr, 'right', 18);
      const pc = (v) => (100 * v).toFixed(0) + ' %'; ro.c(kHz(m.fc)); ro.p(m.pm.toFixed(0) + '°', m.pm < 45 ? 'warn' : 'good'); const a = r.at(0.5), b = r.at(1); ro.a(pc(a), Math.abs(a - 1) > 0.05 ? 'warn' : 'good'); ro.b(pc(b), Math.abs(b - 1) > 0.05 ? 'warn' : 'good'); ro.k(pc(r.pk), r.pk > 1.1 ? 'warn' : '');
      return { om, o, r };
    }, live: 9,
    over({ ctx, g, tau }) { // the same instant in both plots, with the error at the load
      const t = 2 * tau, m = K.at({ x: g.r.t, y: g.r.m }, t), v = K.at({ x: g.r.t, y: g.r.v }, t), X = g.o.X(t), pc = (q) => (100 * q).toFixed(0) + ' %';
      ctx.strokeStyle = col('--flow'); ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(X, g.o.Y(1)); ctx.lineTo(X, g.o.Y(v)); ctx.stroke();
      dot(ctx, g.om.X(t), g.om.Y(m), col('--s1'), 9); dot(ctx, X, g.o.Y(v), col('--accent'), 9);
      txt(ctx, 'reads ' + pc(m), g.om.X(1.95), g.om.Y(0.3), col('--s1'), 'right', 28); txt(ctx, 'gets ' + pc(v), g.o.X(1.95), g.o.Y(0.3), col('--accent'), 'right', 28);
    },
  });

  // fit residual against model order
  SIMS.hvresid = function (host, cfg) {
    const cv = K.canvas(cfg.w || 800, cfg.h || 220); host.append(cv.el);
    const paint = () => { cv.clear(); const v = [672, 554, 321, 182, 176], B = { x: 60, y: 44, w: cv.w - 70, h: cv.h - 76 }; K.bars(cv.ctx, B, { n: 5, ylim: [0, 760], yticks: [0, 250, 500, 750], labels: ['1 pole', '2', '3', '3 + drift', '4–5'], top: v.map(String), maxBar: 80, stack: [{ values: v, color: (i) => col(i === 3 ? '--accent' : '--off') }], title: 'Fit residual, rms (µV)' }); const y = B.y + B.h * (1 - 168 / 760), c = cv.ctx; c.strokeStyle = col('--ink2'); c.lineWidth = 2; c.setLineDash([8, 6]); c.beginPath(); c.moveTo(B.x, y); c.lineTo(B.x + B.w, y); c.stroke(); c.setLineDash([]); txt(c, 'dashed: noise floor, 168 µV', B.x + B.w, B.y - 16, col('--muted'), 'right', 17); };
    K.onTheme(paint); paint(); return {};
  };
})();
