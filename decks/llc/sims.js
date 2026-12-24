/* LLC: circuits, waveforms and labs. Normalised units: tank voltage V_AB = ±1, ω_r = 1, Z_0 = 1 → L_r = C_r = 1, L_m = m − 1, currents in V_AB/Z_0.
   Q = Z_0/R_ac, R_ac = (8/π²)·n²R_o, so the output current referred to the primary is I_o/n = (8/π²)·Q·M. */
(function () {
  'use strict';
  const PI = Math.PI;

  // ---------------- first harmonic approximation ----------------
  const gain = (f, Q, m) => { const l = 1 / (m - 1), a = 1 + l - l / (f * f), b = Q * (f - 1 / f); return 1 / Math.sqrt(a * a + b * b); };
  // Q at which Z_in is real at the frequency f (edge of the capacitive region); NaN below 1/√m, Infinity at f = 1
  const qEdge = (f, m) => { const L = m - 1, q = (L * f * f / (1 - f * f) - 1) / (f * f * L * L); return q < 0 ? NaN : Math.sqrt(q); };
  const zinIm = (f, Q, m) => { const L = m - 1; return f - 1 / f + (L * f) / (1 + Q * Q * f * f * L * L); };
  const peak = (Q, m) => { let b = [0, 0]; for (let f = 1 / Math.sqrt(m) * 0.98; f <= 1.001; f += 0.0005) { const g = gain(f, Q, m); if (g > b[1]) b = [f, g]; } return b; };
  // frequency on the falling side of the curve that gives the gain M; null when the curve does not reach it
  const fFor = (M, Q, m, fmax) => { const p = peak(Q, m); let lo = p[0], hi = fmax || 5; if (M > p[1] || gain(hi, Q, m) > M) return null; for (let k = 0; k < 50; k++) { const c = (lo + hi) / 2; if (gain(c, Q, m) > M) lo = c; else hi = c; } return hi; };

  // ---------------- time domain: exact piecewise solution, periodic by half-wave symmetry ----------------
  // state [iLr, vC, iLm]; mode s = ±1: rectifier on, L_m clamped at s·M; mode 0: rectifier off, L_m resonates with the tank
  function adv(s, x, dt, V, M, m) {
    if (s) { const E = V - s * M, c = Math.cos(dt), q = Math.sin(dt), u = x[1] - E; return [x[0] * c - u * q, E + u * c + x[0] * q, x[2] + (s * M * dt) / (m - 1)]; }
    const Z = Math.sqrt(m), c = Math.cos(dt / Z), q = Math.sin(dt / Z), u = x[1] - V, i = x[0] * c - (u / Z) * q; return [i, V + u * c + x[0] * Z * q, i];
  }
  function half(x0, M, fn, m, o) { // half a period from the instant V_AB steps to +1; o.td: time for the V_AB swing at the end of the half period (0 = step)
    const T2 = PI / fn, N = (o && o.n) || 60, td = (o && o.td) || 0, rec = o && o.rec, h = T2 / N; let x = x0.slice(), t = 0, sum = 0;
    const vlm = (y, V) => ((V - y[1]) * (m - 1)) / m, pick = (y, V) => { const v = vlm(y, V); return Math.abs(v) <= M ? 0 : Math.sign(v); };
    const VT = (tt) => (td && tt > T2 - td ? 1 - (2 * (tt - T2 + td)) / td : 1);
    let d0 = x[0] - x[2], s = Math.abs(d0) > 1e-9 ? Math.sign(d0) : pick(x, 1);
    const push = () => rec && rec.push([t, x[0], x[1], x[2], s, VT(t)]);
    push();
    for (let k = 0; k < N; k++) {
      let left = h, V = VT(t + h / 2), guard = 0;
      while (left > 1e-12 && guard++ < 8) {
        const y = adv(s, x, left, V, M, m), g = (z) => (s ? s * (z[0] - z[2]) : M - Math.abs(vlm(z, V)));
        let dt = left, yy = y, ev = false;
        if (g(y) < -1e-13) { let a = 0, b = left; for (let q = 0; q < 40; q++) { const c = (a + b) / 2; if (g(adv(s, x, c, V, M, m)) < 0) b = c; else a = c; } dt = b; yy = adv(s, x, dt, V, M, m); ev = true; }
        // average of |iLr − iLm| over the piece (exact for s ≠ 0)
        if (s) sum += s * (yy[1] - x[1] - ((x[2] + yy[2]) / 2) * dt);
        x = yy; t += dt; left -= dt;
        if (ev) { if (s) { const i = x[0]; x[2] = i; s = pick(x, V); } else s = Math.sign(vlm(x, V)); push(); }
      }
      push();
    }
    return { x, avg: sum / T2 };
  }
  function lin(A, b) { const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } } for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c]; b[i] /= A[i][i]; } return b; }
  function newton(z, fn, Q, m, o) {
    const F = (y) => { const r = half([y[0], y[1], y[2]], Math.abs(y[3]), fn, m, o); return [r.x[0] + y[0], r.x[1] + y[1], r.x[2] + y[2], r.avg - (8 * Q * y[3]) / (PI * PI)]; };
    const nr = (f) => Math.hypot(...f); let f = F(z), e = nr(f);
    for (let k = 0; k < 25 && e > 1e-8; k++) {
      const J = [[], [], [], []]; for (let c = 0; c < 4; c++) { const y = z.slice(), d = 1e-6; y[c] += d; const g = F(y); for (let r = 0; r < 4; r++) J[r][c] = (g[r] - f[r]) / d; }
      const dz = lin(J, f.map((v) => -v)); let a = 1, ok = false; for (let q = 0; q < 8; q++) { const y = z.map((v, i) => v + a * dz[i]); if (y[3] > 0) { const g = F(y), ge = nr(g); if (ge < e) { z = y; f = g; e = ge; ok = true; break; } } a /= 2; } if (!ok) break;
    }
    return { z, e };
  }
  const memo = new Map();
  /* steady state at (fn, Q, m): continuation from the closed form at resonance */
  function solve(fn, Q, m, o) {
    const key = [fn.toFixed(4), Q.toFixed(4), m.toFixed(3), (o && o.td) || 0].join(); if (memo.has(key)) return memo.get(key);
    let z = [-PI / (2 * (m - 1)), (-4 * Q) / PI, -PI / (2 * (m - 1)), 1], zp = null, e = 0;
    const n = Math.max(1, Math.ceil(Math.abs(Math.log(fn)) / 0.06));
    for (let k = 0; k <= n; k++) { const f = Math.exp((Math.log(fn) * k) / n), g = zp ? z.map((v, i) => 2 * v - zp[i]) : z.slice(); if (g[3] < 0.02) g[3] = 0.02; let r = newton(g, f, Q, m, o); if (r.e > 1e-6) { const r2 = newton(z, f, Q, m, o); if (r2.e < r.e) r = r2; } zp = z; z = r.z; e = r.e; if (n === 1 && k === 0 && fn === 1) break; }
    const rec = []; const r = half([z[0], z[1], z[2]], z[3], fn, m, Object.assign({}, o, { n: 240, rec })), T2 = PI / fn;
    const w = { t: [], iL: [], iM: [], vC: [], iT: [], s: [], v: [], T: 2 * T2, M: z[3], err: e };
    for (const sg of [1, -1]) for (const q of rec) { w.t.push(q[0] + (sg < 0 ? T2 : 0)); w.iL.push(sg * q[1]); w.vC.push(sg * q[2]); w.iM.push(sg * q[3]); w.iT.push(sg * (q[1] - q[3])); w.s.push(sg * q[4]); w.v.push(sg * q[5]); }
    let sq = 0; for (let i = 1; i < rec.length; i++) sq += ((rec[i][0] - rec[i - 1][0]) * (rec[i][1] ** 2 + rec[i][1] * rec[i - 1][1] + rec[i - 1][1] ** 2)) / 3;
    w.rms = Math.sqrt(sq / T2); w.isw = r.x[0]; w.imsw = r.x[2]; w.iTend = r.x[0] - r.x[2]; w.pkC = Math.max(...w.vC); w.pk = Math.max(...w.iL.map(Math.abs)); w.Io = (8 * Q * w.M) / (PI * PI);
    w.on = rec.reduce((a, q, i) => a + (i && rec[i - 1][4] ? q[0] - rec[i - 1][0] : 0), 0) / T2;
    if (memo.size > 400) memo.clear(); memo.set(key, w); return w;
  }
  // ---------------- design equations ----------------
  const design = (D) => { // full bridge, V_in,nom = 400 V, V_o = 48 V, f_r = 100 kHz
    const Vn = 400, Vo = 48, fr = 1e5, n = Vn / Vo, Ro = (Vo * Vo) / D.p, Rac = (8 / (PI * PI)) * n * n * Ro, Z = D.q * Rac, Lr = Z / (2 * PI * fr), Cr = 1 / (2 * PI * fr * Z), Mx = Vn / D.lo, Mn = Vn / D.hi, pk = peak(D.q, D.m);
    return { n, Rac, Z, Lr, Cr, Lm: (D.m - 1) * Lr, Mx, Mn, pk, fmin: fFor(Mx, D.q, D.m), fmax: Mn >= 1 ? 1 : fFor(Mn, D.q * 0.1, D.m, 20), mlim: Mn >= 1 ? Infinity : 1 / (1 - Mn), Vn, Vo, fr };
  };
  window.LLC = { gain, qEdge, zinIm, peak, fFor, solve, half, design };
  if (typeof K === 'undefined') return;

  const col = (n) => K.css(n), F = (px, w) => `${w || 700} ${px}px ` + K.font;
  const region = (w, f) => (w.isw < 0 ? ['capacitive', '--bad'] : Math.abs(f - 1) < 0.006 ? ['at resonance', '--good'] : f > 1 ? ['above resonance', '--s1'] : ['below resonance', '--s4']);

  // animation of a custom figure: frame(tau) redraws it, tau runs 0..1 in sec seconds; frame(null) is the still version
  const mover = (frame, sec) => { let tau = 0; const L = K.loop((dt) => { tau = (tau + dt / sec) % 1; frame(tau); }); return { start() { if (!K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); }, reset() { tau = 0; } }; };

  // ---------------- circuits ----------------
  CIRCS.llcfull = {
    title: 'Full-bridge LLC converter with a full-bridge rectifier', vb: '-5 5 1010 460',
    parts: [['V', 'V', 45, 235, { lab: 'V_in', side: 'right', pol: 1 }], ['sw', 'S_1', 180, 105], ['sw', 'S_2', 180, 365], ['sw', 'S_3', 305, 105], ['sw', 'S_4', 305, 365], ['C', 'C_r', 400, 175, { rot: -90, len: 80 }], ['L', 'L_r', 480, 175, { rot: -90, len: 80 }], ['L', 'L_m', 545, 235, { len: 120, side: 'left' }], ['xf', 'T', 630, 235, { len: 120, lab: 'n : 1' }],
      ['d', 'D_1', 750, 105], ['d', 'D_2', 750, 365], ['d', 'D_3', 835, 105], ['d', 'D_4', 835, 365], ['C', 'C_o', 900, 235, { side: 'left', dx: 4 }], ['R', 'R_o', 960, 235]],
    wires: [['V.a', [45, 30], [305, 30], 'S_3.a'], [[180, 30], 'S_1.a'], ['V.b', [45, 440], [305, 440], 'S_4.b'], [[180, 440], 'S_2.b'], ['S_1.b', 'S_2.a'], ['S_3.b', 'S_4.a'], [[180, 175], 'C_r.a'], ['C_r.b', 'L_r.a'], ['L_r.b', 'Tp.a'], [[305, 295], 'Tp.b'],
      ['Ts.a', [750, 175]], ['Ts.b', [835, 295]], ['D_1.b', 'D_2.a'], ['D_3.b', 'D_4.a'], ['D_1.a', [750, 30], [960, 30], 'R_o.a'], [[835, 30], 'D_3.a'], [[900, 30], 'C_o.a'], ['D_2.b', [750, 440], [960, 440], 'R_o.b'], [[835, 440], 'D_4.b'], [[900, 440], 'C_o.b']],
    dots: [[180, 30], [180, 440], [180, 175], [305, 295], [545, 175], [545, 295], [750, 175], [835, 295], [835, 30], [835, 440], [900, 30], [900, 440]],
    labels: [[345, 160, 'A', {}], [345, 318, 'B', {}]],
    states: {
      tank: { act: ['C_r', 'L_r', 'L_m'] },
      p: { on: ['S_1', 'S_4'], flow: [['V', [45, 30], [180, 30], 'S_1', [180, 175], 'C_r', 'L_r', 'Tp', [305, 295], 'S_4', [305, 440], [45, 440], 'V.b'], { p: ['Ts.a', [750, 175], 'D_1', [750, 30], [960, 30], 'R_o', [960, 440], [835, 440], 'D_4', [835, 295], 'Ts.b', 'Ts'], c: 2 }] },
      n: { on: ['S_2', 'S_3'], flow: [['V', [45, 30], [305, 30], 'S_3', [305, 295], 'Tp', 'L_r', 'C_r', [180, 175], 'S_2', [180, 440], [45, 440], 'V.b'], { p: ['Ts.b', [835, 295], 'D_3', [835, 30], [960, 30], 'R_o', [960, 440], [750, 440], 'D_2', [750, 175], 'Ts.a', 'Ts'], c: 2 }] },
    },
  };
  // modes: full bridge with C_oss, centre-tapped rectifier
  const cs = { len: 90, k: 0.7, lab: '' };
  CIRCS.llc = {
    title: 'Full-bridge LLC converter with a centre-tapped rectifier', vb: '20 5 1010 450',
    parts: [['V', 'V', 60, 235, { lab: 'V_in', pol: 1 }], ['sw', 'S_1', 180, 105, { side: 'left', dy: -28, dx: 26 }], ['sw', 'S_2', 180, 365, { side: 'left', dy: -28, dx: 26 }], ['C', 'C1', 238, 105, cs], ['C', 'C2', 238, 365, cs], ['sw', 'S_3', 330, 105, { side: 'left', dy: -28, dx: 26 }], ['sw', 'S_4', 330, 365, { side: 'left', dy: -28, dx: 26 }], ['C', 'C3', 388, 105, cs], ['C', 'C4', 388, 365, cs],
      ['C', 'C_r', 460, 175, { rot: -90, len: 70 }], ['L', 'L_r', 535, 175, { rot: -90, len: 80 }], ['L', 'L_m', 605, 235, { len: 120, side: 'left' }], ['xf', 'T', 685, 235, { len: 120, ct: 1, lab: 'n : 1 : 1' }], ['d', 'D_{R1}', 800, 175, { rot: 90, len: 80 }], ['d', 'D_{R2}', 800, 295, { rot: 90, len: 80, side: 'bottom' }], ['C', 'C_o', 905, 300, { len: 100, side: 'left' }], ['R', 'R_o', 975, 300, { len: 100 }]],
    wires: [['V.a', [60, 30], [388, 30], 'C3.a'], ['V.b', [60, 440], [388, 440], 'C4.b'], [[180, 30], 'S_1.a'], [[238, 30], 'C1.a'], [[330, 30], 'S_3.a'], [[180, 440], 'S_2.b'], [[238, 440], 'C2.b'], [[330, 440], 'S_4.b'], ['S_1.b', 'S_2.a'], ['S_3.b', 'S_4.a'], ['C1.b', 'C2.a'], ['C3.b', 'C4.a'], [[180, 175], 'C_r.a'], ['C_r.b', 'L_r.a'], ['L_r.b', 'Tp.a'], [[330, 295], 'Tp.b'],
      ['Ts1.a', 'D_{R1}.b'], ['Ts2.b', 'D_{R2}.b'], ['D_{R2}.a', [850, 295], [850, 175]], ['D_{R1}.a', [975, 175], 'R_o.a'], [[905, 175], 'C_o.a'], ['Ts1.b', [738, 235], [738, 400], [975, 400], 'R_o.b'], [[905, 400], 'C_o.b']],
    dots: [[180, 30], [238, 30], [330, 30], [180, 440], [238, 440], [330, 440], [180, 175], [238, 175], [330, 295], [388, 295], [605, 175], [605, 295], [850, 175], [905, 175], [905, 400], [713, 235]],
    labels: [[425, 160, 'A', {}], [425, 318, 'B', {}]],
    states: {},
  };
  {
    const up = ['V', [60, 30]], ret = [[60, 440], 'V.b'], CT = [[738, 400], [738, 235], [713, 235]], R = [[975, 175], 'R_o', [975, 400]], sec1 = { p: [[713, 235], 'Ts1', [713, 175], 'D_{R1}', ...R, ...CT], c: 2 }, sec2 = { p: [[713, 235], 'Ts2', [713, 295], 'D_{R2}', [850, 295], [850, 175], ...R, ...CT], c: 2 }, coL = { p: ['C_o.b', 'C_o', [905, 175], ...R, [905, 400], 'C_o.b'], c: 2 };
    CIRCS.llc.states = {
      m1: { flow: [['V.b', [60, 440], [330, 440], 'S_4:d', [330, 295], [605, 295], 'L_m', [605, 175], 'L_r', 'C_r', [180, 175], 'S_1:d', [180, 30], [60, 30], 'V.a'], { p: [[605, 175], 'Tp', [605, 295]], c: 3 }, sec1] },
      m2: { on: ['S_1', 'S_4'], flow: [[...up, [180, 30], 'S_1', [180, 175], 'C_r', 'L_r', [605, 175], 'Tp', [605, 295], [330, 295], 'S_4', [330, 440], ...ret], sec1] },
      m3: { on: ['S_1', 'S_4'], flow: [[...up, [180, 30], 'S_1', [180, 175], 'C_r', 'L_r', [605, 175], 'L_m', [605, 295], [330, 295], 'S_4', [330, 440], ...ret], coL], dim: ['D_{R1}', 'D_{R2}'] },
      m4: { flow: [[...up, [238, 30], 'C1', [238, 175], 'C_r', 'L_r', [605, 175], 'L_m', [605, 295], [388, 295], 'C4', [388, 440], ...ret], { p: [[238, 440], 'C2', [238, 175]], c: 3 }, { p: [[388, 295], 'C3', [388, 30]], c: 3 }, coL], dim: ['D_{R1}', 'D_{R2}'] },
      m5: { flow: [['V.b', [60, 440], [180, 440], 'S_2:d', [180, 175], 'C_r', 'L_r', [605, 175], 'L_m', [605, 295], [330, 295], 'S_3:d', [330, 30], [60, 30], 'V.a'], { p: [[605, 295], 'Tp', [605, 175]], c: 3 }, sec2] },
    };
  }
  // primary bridges, same tank
  const tk = (x) => [['C', 'C_r', x, 150, { rot: -90, len: 80 }], ['L', 'L_r', x + 85, 150, { rot: -90, len: 90 }], ['L', 'L_m', x + 155, 195, { len: 90, side: 'left' }], ['xf', 'T', x + 235, 195, { len: 90 }]];
  CIRCS.pHB = {
    title: 'Half bridge', vb: '-10 5 640 380', parts: [['V', 'V', 50, 195, { lab: 'V_in', side: 'right', pol: 1 }], ['sw', 'S_1', 190, 85], ['sw', 'S_2', 190, 305], ...tk(290)],
    wires: [['V.a', [50, 20], [190, 20], 'S_1.a'], ['V.b', [50, 370], [445, 370], [445, 240]], [[190, 370], 'S_2.b'], ['S_1.b', 'S_2.a'], [[190, 150], 'C_r.a'], ['C_r.b', 'L_r.a'], ['L_r.b', 'Tp.a'], [[445, 240], 'Tp.b'], ['Ts.a', [600, 150]], ['Ts.b', [600, 240]]],
    dots: [[190, 150], [445, 150], [445, 240], [190, 370]], terms: [[600, 150, '', 'top'], [600, 240, '', 'top']],
    states: { neg: { on: ['S_2'], flow: [['C_r', [190, 150], 'S_2', [190, 370], [445, 370], [445, 240], 'Tp', 'L_r', 'C_r.b']] }, on: { on: ['S_1'], flow: [['V', [50, 20], [190, 20], 'S_1', [190, 150], 'C_r', 'L_r', 'Tp', [445, 240], [445, 370], [50, 370], 'V.b']] } },
  };
  CIRCS.pFB = {
    title: 'Full bridge', vb: '-10 5 740 380', parts: [['V', 'V', 50, 195, { lab: 'V_in', side: 'right', pol: 1 }], ['sw', 'S_1', 190, 85], ['sw', 'S_2', 190, 305], ['sw', 'S_3', 310, 85], ['sw', 'S_4', 310, 305], ...tk(400)],
    wires: [['V.a', [50, 20], [310, 20], 'S_3.a'], [[190, 20], 'S_1.a'], ['V.b', [50, 370], [310, 370], 'S_4.b'], [[190, 370], 'S_2.b'], ['S_1.b', 'S_2.a'], ['S_3.b', 'S_4.a'], [[190, 150], 'C_r.a'], ['C_r.b', 'L_r.a'], ['L_r.b', 'Tp.a'], [[310, 240], 'Tp.b'], ['Ts.a', [710, 150]], ['Ts.b', [710, 240]]],
    dots: [[190, 20], [190, 370], [190, 150], [310, 240], [555, 150], [555, 240]], terms: [[710, 150, '', 'top'], [710, 240, '', 'top']],
    states: { neg: { on: ['S_2', 'S_3'], flow: [['V', [50, 20], [310, 20], 'S_3', [310, 240], 'Tp', 'L_r', 'C_r', [190, 150], 'S_2', [190, 370], [50, 370], 'V.b']] }, on: { on: ['S_1', 'S_4'], flow: [['V', [50, 20], [190, 20], 'S_1', [190, 150], 'C_r', 'L_r', 'Tp', [310, 240], 'S_4', [310, 370], [50, 370], 'V.b']] } },
  };
  CIRCS.rFB = {
    title: 'Full-bridge rectifier', vb: '-10 5 640 380', parts: [['xf', 'T', 90, 195, { len: 90 }], ['d', 'D_1', 240, 85], ['d', 'D_2', 240, 305], ['d', 'D_3', 350, 85], ['d', 'D_4', 350, 305], ['C', 'C_o', 460, 195], ['R', 'R_o', 560, 195]],
    wires: [[[20, 150], 'Tp.a'], [[20, 240], 'Tp.b'], ['Ts.a', [240, 150]], ['Ts.b', [350, 240]], ['D_1.b', 'D_2.a'], ['D_3.b', 'D_4.a'], ['D_1.a', [240, 20], [560, 20], 'R_o.a'], [[350, 20], 'D_3.a'], [[460, 20], 'C_o.a'], ['D_2.b', [240, 370], [560, 370], 'R_o.b'], [[350, 370], 'D_4.b'], [[460, 370], 'C_o.b']],
    dots: [[240, 150], [350, 240], [350, 20], [350, 370], [460, 20], [460, 370]], terms: [[20, 150, '', 'top'], [20, 240, '', 'top']],
    states: { neg: { flow: [{ p: ['Ts.a', 'Ts', [350, 240], 'D_3', [350, 20], [560, 20], 'R_o', [560, 370], [240, 370], 'D_2', [240, 150], 'Ts.a'], c: 2 }] }, on: { flow: [{ p: ['Ts.b', 'Ts', [240, 150], 'D_1', [240, 20], [560, 20], 'R_o', [560, 370], [350, 370], 'D_4', [350, 240], 'Ts.b'], c: 2 }] } },
  };
  CIRCS.rCT = {
    title: 'Centre-tapped rectifier', vb: '-10 5 640 380', parts: [['xf', 'T', 90, 170, { len: 180, ct: 1 }], ['d', 'D_1', 260, 80, { rot: 90 }], ['d', 'D_2', 260, 260, { rot: 90 }], ['C', 'C_o', 460, 215], ['R', 'R_o', 560, 215]],
    wires: [[[20, 80], 'Tp.a'], [[20, 260], 'Tp.b'], ['Ts1.a', 'D_1.b'], ['Ts2.b', 'D_2.b'], ['D_2.a', [370, 260], [370, 80]], ['D_1.a', [560, 80], 'R_o.a'], [[460, 80], 'C_o.a'], ['Ts1.b', [165, 170], [165, 350], [560, 350], 'R_o.b'], [[460, 350], 'C_o.b']],
    dots: [[370, 80], [460, 80], [460, 350], [118, 170]], terms: [[20, 80, '', 'top'], [20, 260, '', 'top']],
    states: { neg: { flow: [{ p: [[118, 170], 'Ts2', [118, 260], 'D_2', [370, 260], [370, 80], [560, 80], 'R_o', [560, 350], [165, 350], [165, 170], [118, 170]], c: 2 }] }, on: { flow: [{ p: [[118, 170], 'Ts1', [118, 80], 'D_1', [560, 80], 'R_o', [560, 350], [165, 350], [165, 170], [118, 170]], c: 2 }] } },
  };
  CIRCS.llceq = {
    title: 'Equivalent circuit for the fundamental', vb: '-10 5 660 290', parts: [['S', 'v', 70, 160, { lab: 'V_{AB,1}', side: 'right' }], ['C', 'C_r', 210, 50, { rot: -90, len: 90 }], ['L', 'L_r', 320, 50, { rot: -90, len: 100 }], ['L', 'L_m', 430, 160], ['R', 'Rac', 560, 160, { lab: 'R_{ac}' }]],
    wires: [['v.a', '|-', 'C_r.a'], ['C_r.b', 'L_r.a'], ['L_r.b', [560, 50], 'Rac.a'], [[430, 50], 'L_m.a'], ['v.b', [70, 270], [560, 270], 'Rac.b'], ['L_m.b', [430, 270]]], dots: [[430, 50], [430, 270]], labels: [[375, 34, '', {}]],
  };
  CIRCS.leg = {
    title: 'Bridge leg in the capacitive region', vb: '88 5 266 450', parts: [['sw', 'S_1', 200, 115], ['sw', 'S_2', 200, 345]],
    wires: [[[135, 30], [200, 30], 'S_1.a'], ['S_1.b', 'S_2.a'], ['S_2.b', [200, 430], [135, 430]], [[200, 230], [330, 230]]], dots: [[200, 230]], terms: [[330, 230, 'tank', 'top'], [135, 30, '+V', 'left'], [135, 430, '0', 'left']],
    states: {
      a: { on: ['S_1'], flow: [[[330, 230], [200, 230], 'S_1', [200, 30], [135, 30]]] },
      b: { flow: [[[330, 230], [200, 230], 'S_1:d', [200, 30], [135, 30]]] },
      c: { on: ['S_2'], flow: [{ p: [[135, 30], [200, 30], 'S_1:d', [200, 230], 'S_2', [200, 430], [135, 430]] }, { p: [[330, 230], [200, 230]], c: 2 }], txt: [[296, 135, 'recovery', {}], [296, 157, 'current', {}]] },
    },
  };

  // ---------------- block diagrams ----------------
  // {vb, box:[[x,y,w,h,'text|text',cls]], sum:[[x,y]], ar:[[points, 'label', lx, ly]], txt:[[x,y,'t',cls]], frame:[[x,y,w,h,'title',color]]}
  let uid = 0;
  function blocks(o) {
    const s = K.s, id = 'llcar' + uid++, sv = s('svg', { class: 'bd sch', viewBox: o.vb, style: 'display:block' }), df = s('defs'), mk = s('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, s('path', { d: 'M0,0 L10,5 L0,10 Z', style: 'fill:var(--ink2)' }));
    df.append(mk); sv.append(df);
    for (const f of o.frame || []) { sv.append(s('rect', { x: f[0], y: f[1], width: f[2], height: f[3], rx: 6, style: `fill:none;stroke:${f[5]};stroke-width:2.4;stroke-dasharray:8 6` })); sv.append(K.stext({ x: f[0] + 12, y: f[1] + 24, style: `font:700 19px var(--font);fill:${f[5]}` }, f[4])); }
    for (const a of o.ar || []) { sv.append(s('polyline', { points: K.pts(a[0]), style: `stroke:var(--ink2);stroke-width:2.4;fill:none;marker-end:url(#${id})` })); if (a[1]) sv.append(K.stext({ x: a[2], y: a[3], 'text-anchor': 'middle', style: 'font:700 19px var(--font);fill:var(--accent)' }, a[1])); }
    for (const l of o.loop || []) { const g = s('g', { class: 'lp' }); g.append(s('polyline', { class: 'flow-glow', points: K.pts(l) }), s('polyline', { class: 'flow', points: K.pts(l) })); sv.append(g); }
    for (const b of o.box || []) { const g = s('g'); if (b[6] === 'dia') g.append(s('path', { d: `M${b[0]},${b[1] - b[3] / 2} l${b[2] / 2},${b[3] / 2} l${-b[2] / 2},${b[3] / 2} l${-b[2] / 2},${-b[3] / 2} Z`, style: `fill:var(--panel);stroke:${b[5] || 'var(--ink2)'};stroke-width:2.4` })); else g.append(s('rect', { x: b[0] - b[2] / 2, y: b[1] - b[3] / 2, width: b[2], height: b[3], rx: 5, style: `fill:var(--panel);stroke:${b[5] || 'var(--ink2)'};stroke-width:${b[5] ? 3 : 2.4}` })); b[4].split('|').forEach((t, i, A) => g.append(K.stext({ x: b[0], y: b[1] + 7 + (i - (A.length - 1) / 2) * 24, 'text-anchor': 'middle', style: 'font:700 20px var(--font);fill:var(--ink)' }, t))); sv.append(g); }
    for (const c of o.sum || []) { sv.append(s('circle', { cx: c[0], cy: c[1], r: 19, style: 'fill:var(--panel);stroke:var(--ink2);stroke-width:2.4' })); sv.append(s('text', { x: c[0] - 32, y: c[1] - 12, style: 'font:700 22px var(--font);fill:var(--ink)', text: '+' })); sv.append(s('text', { x: c[0] + 10, y: c[1] + 40, style: 'font:700 22px var(--font);fill:var(--ink)', text: '−' })); }
    for (const t of o.txt || []) sv.append(K.stext({ x: t[0], y: t[1], 'text-anchor': t[4] || 'middle', style: `font:600 19px var(--font);fill:${t[3] || 'var(--ink2)'}` }, t[2]));
    return sv;
  }
  const BD = {
    single: { vb: '0 0 1440 215', sum: [[120, 70]], box: [[250, 70, 90, 60, '× (−1)', 'var(--accent)'], [420, 70, 140, 70, 'PI|controller'], [620, 70, 150, 70, 'f_s limits|f_min … f_max'], [840, 70, 170, 70, 'PWM, 50 %|variable carrier'], [1050, 70, 120, 70, 'Gate|drivers'], [1240, 70, 140, 70, 'LLC|converter', 'var(--s1)'], [840, 175, 170, 54, 'Voltage sensor']],
      ar: [[[[20, 70], [101, 70]], 'V_{o,ref}', 52, 55], [[[139, 70], [205, 70]], 'error', 172, 55], [[[295, 70], [350, 70]]], [[[490, 70], [545, 70]]], [[[695, 70], [755, 70]], 'f_s', 725, 55], [[[925, 70], [990, 70]]], [[[1110, 70], [1170, 70]]], [[[1310, 70], [1420, 70]], 'V_o', 1375, 55], [[[1355, 70], [1355, 175], [925, 175]]], [[[755, 175], [120, 175], [120, 89]]]], loop: [[[139, 70], [1355, 70], [1355, 175], [120, 175], [120, 89]]] },
    dual: { vb: '0 0 1440 330', frame: [[20, 14, 1330, 302, 'Outer voltage loop', 'var(--s3)'], [420, 54, 650, 226, 'Inner current loop', 'var(--s1)']], sum: [[130, 140], [480, 140]], box: [[290, 140, 130, 72, 'G_v(s)|voltage PI'], [630, 140, 130, 72, 'G_i(s)|current PI', 'var(--accent)'], [840, 140, 150, 72, 'G_{if}(s)|f_s to i_rec'], [1180, 140, 140, 72, 'G_{vi}(s)|i_rec to V_o'], [840, 238, 150, 46, 'Average']],
      ar: [[[[36, 140], [111, 140]], 'V_{o,ref}', 72, 122], [[[149, 140], [225, 140]], 'e_v', 186, 128], [[[355, 140], [461, 140]], 'i_ref', 400, 128], [[[499, 140], [565, 140]], 'e_i', 530, 128], [[[695, 140], [765, 140]], 'f_s', 730, 128], [[[915, 140], [1110, 140]], 'i_rec', 1015, 128], [[[1250, 140], [1410, 140]], 'V_o', 1385, 128], [[[1000, 140], [1000, 238], [915, 238]]], [[[765, 238], [480, 238], [480, 159]]], [[[1300, 140], [1300, 300], [130, 300], [130, 159]]]], loop: [[[149, 140], [1300, 140], [1300, 300], [130, 300], [130, 159]], [[499, 140], [1000, 140], [1000, 238], [480, 238], [480, 159]]] },
    flow: { vb: '-80 0 720 640', box: [[280, 40, 300, 56, '1  Choose Q_max'], [280, 130, 300, 56, '2  Choose m'], [280, 220, 300, 56, '3  Find f_min at Q_max'], [280, 310, 300, 56, '4  Find the gain there'], [280, 440, 220, 120, 'Gain as|required?', null, 'dia'], [280, 595, 300, 62, '5  L_r, C_r, L_m', 'var(--accent)']],
      ar: [[[[280, 68], [280, 102]]], [[[280, 158], [280, 192]]], [[[280, 248], [280, 282]]], [[[280, 338], [280, 380]]], [[[280, 500], [280, 564]], 'yes', 306, 536], [[[170, 440], [-50, 440], [-50, 130], [130, 130]], 'too low', 60, 428], [[[390, 440], [610, 440], [610, 130], [430, 130]], 'too high', 500, 428]], txt: [[-36, 290, 'decrease m', 'var(--ink)', 'start'], [596, 290, 'increase m', 'var(--ink)', 'end']] },
  };
  SIMS.llcbd = (host, cfg) => { host.style.height = '100%'; const v = blocks(BD[cfg.d]), l = [...v.querySelectorAll('.lp')]; host.append(v); const step = (k) => l.forEach((g, i) => { g.style.display = i === Math.min(k, l.length - 1) ? '' : 'none'; }); step(0); return { step }; };

  // ---------------- FHA figure ----------------
  SIMS.llcfha = function (host, cfg) {
    const cv = K.canvas(cfg.w || 600, cfg.h || 560); host.append(cv.el); let k = 0;
    function paint(tau) {
      cv.clear(); const x = K.lin(0, 2 * PI, 361), sq = x.map((t) => (t < PI ? 1 : -1)), f1 = x.map((t) => (4 / PI) * Math.sin(t)), ir = x.map((t) => (PI / 2) * Math.abs(Math.sin(t))), B = col('--s1'), A = col('--accent');
      const rows = [{ lab: 'v_{AB}', ylim: [-1.5, 1.5], yticks: [[1, 'V_{in}'], [-1, '−V_{in}']], s: [{ x, y: sq, step: 1 }].concat(k >= 1 ? [{ x, y: f1, color: A, width: 3.6 }] : []) }, { lab: 'v_{ac}', ylim: [-1.5, 1.5], yticks: [[1, 'nV_o'], [-1, '−nV_o']], s: [{ x, y: sq, step: 1 }].concat(k >= 1 ? [{ x, y: f1, color: A, width: 3.6 }] : []) }, { lab: 'i_{rec}', ylim: [0, 1.75], yticks: [[1, 'I_o', 1]], s: [{ x, y: ir, color: B, width: 3.6 }] }];
      const g = K.stack(cv.ctx, { x: 140, y: 8, w: cv.w - 152, h: cv.h - 46 }, { labx: 84, xlim: [0, 2 * PI], xticks: [[0, '0'], [PI, 'T/2'], [2 * PI, 'T']], fs: 19, rows });
      if (k >= 1) { cv.ctx.font = F(18); cv.ctx.fillStyle = A; cv.ctx.textAlign = 'left'; cv.ctx.textBaseline = 'middle'; K.ctext(cv.ctx, '4V_{in}/π', g.X(2.35), g.rows[0].Y(1.28)); K.ctext(cv.ctx, '4nV_o/π', g.X(2.35), g.rows[1].Y(1.28)); }
      if (typeof tau === 'number') K.cursor(cv.ctx, g, 2 * PI * tau);
    }
    const mv = mover(paint, 6); K.onTheme(() => paint()); paint(); return { steps: 1, step(q) { k = q; paint(); }, start: mv.start, stop: mv.stop, toggle: mv.toggle };
  };

  // ---------------- gain plots ----------------
  const LX = K.lin(Math.log10(0.2), Math.log10(4), 420), XT = [0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 3, 4].map((v) => [Math.log10(v), v + '']);
  function capArea(ctx, o, m, ymax, box) { // left of the line where Z_in is real
    ctx.save(); ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip(); ctx.fillStyle = col('--bad') + '14'; ctx.beginPath(); ctx.moveTo(box.x, box.y + box.h); ctx.lineTo(box.x, box.y);
    const pts = []; for (let f = 1 / Math.sqrt(m) + 1e-4; f < 0.9999; f += 0.002) { const q = qEdge(f, m); if (!(q >= 0)) continue; pts.push([o.X(Math.log10(f)), o.Y(gain(f, q, m))]); } pts.push([o.X(0), o.Y(1)]);
    ctx.lineTo(pts[0][0], box.y); pts.forEach((p) => ctx.lineTo(p[0], Math.max(-2000, p[1]))); ctx.lineTo(o.X(0), box.y + box.h); ctx.fill();
    ctx.strokeStyle = col('--bad'); ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], Math.max(-2000, p[1]))); ctx.lineTo(o.X(0), box.y + box.h); ctx.stroke(); ctx.restore();
  }
  SIMS.llcgain = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 640,
    ctl: [{ id: 'f', label: 'Frequency f<sub>n</sub> = f<sub>s</sub>/f<sub>r</sub>', min: Math.log10(0.3), max: Math.log10(3), step: 0.005, value: 0, fmt: (v) => (10 ** v).toFixed(2) }, { id: 'q', label: 'Quality factor Q (load)', min: 0.1, max: 1.5, step: 0.05, value: 0.4, fmt: (v) => v.toFixed(2) }, { id: 'm', label: 'm = (L<sub>r</sub> + L<sub>m</sub>)/L<sub>r</sub>', min: 3, max: 12, step: 0.5, value: 6, fmt: (v) => v.toFixed(1) }],
    ro: [{ id: 'g', label: 'Gain M (FHA)' }, { id: 't', label: 'Gain M (exact)' }, { id: 'r', label: 'Region', wide: 1 }, { id: 'p', label: 'Peak gain, at f<sub>n</sub>' }, { id: 'n', label: 'No-load gain, f → ∞' }],
    steps: cfg.steps || [{ f: 0, q: 0.4, m: 6 }, { f: Math.log10(1.5), q: 0.4, m: 6 }, { f: Math.log10(0.65), q: 0.4, m: 6 }, { f: Math.log10(0.4), q: 0.4, m: 6 }, { f: Math.log10(0.65), q: 1, m: 6 }],
    draw({ ctx, cv, P, ro }) {
      const f = 10 ** P.f, B = { x: 78, y: 34, w: cv.w - 96, h: cv.h - 98 }, gs = (q) => ({ x: LX, y: LX.map((v) => gain(10 ** v, q, P.m)) }), w = solve(f, P.q, P.m), good = w.err < 1e-3, rg = region(w, f);
      const o = K.plot(ctx, B, { xlim: [LX[0], LX[LX.length - 1]], ylim: [0, 2.5], xticks: XT, yticks: [0, 0.5, 1, 1.5, 2, 2.5], ylabel: 'gain M = nVo / Vin', ylabelOff: 54, xlabel: 'fs / fr (log scale)' });
      capArea(ctx, o, P.m, 2.5, B);
      K.plot(ctx, B, { xlim: [LX[0], LX[LX.length - 1]], ylim: [0, 2.5], series: [0.1, 0.2, 0.7, 1.5].map((q) => Object.assign(gs(q), { color: col('--muted'), width: 1.8, alpha: 0.7 })).concat([Object.assign(gs(P.q), { color: col('--ink'), width: 4.5 })]) });
      ctx.font = F(20); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col('--bad'); ctx.fillText('capacitive', o.X(Math.log10(0.27)), o.Y(1.75)); ctx.fillStyle = col('--s1'); ctx.fillText('inductive: ZVS', o.X(Math.log10(1.9)), o.Y(1.75));
      ctx.font = F(16, 600); ctx.fillStyle = col('--muted'); ctx.textAlign = 'left'; [0.1, 1.5].filter((q) => Math.abs(q - P.q) > 0.55 || (q < 1 && P.q > 0.3)).forEach((q) => ctx.fillText('Q = ' + q, o.X(Math.log10(2.6)), o.Y(gain(2.6, q, P.m)) - 13));
      const X = o.X(P.f), Y = o.Y(Math.min(2.5, gain(f, P.q, P.m))); ctx.fillStyle = col(rg[1]); ctx.beginPath(); ctx.arc(X, Y, 12, 0, 7); ctx.fill(); if (good) { ctx.strokeStyle = col('--ink'); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X, o.Y(Math.min(2.5, w.M)), 9, 0, 7); ctx.stroke(); }
      const pk = peak(P.q, P.m); ro.g(gain(f, P.q, P.m).toFixed(2)); ro.t(good ? w.M.toFixed(2) : '—'); ro.r(`<span style="color:var(${rg[1]})">${rg[0]}${rg[0] === 'capacitive' ? ': ZVS lost' : ''}</span>`); ro.p(pk[1].toFixed(2) + ', ' + pk[0].toFixed(2)); ro.n(((P.m - 1) / P.m).toFixed(2));
    },
  });

  SIMS.llcqm = function (host, cfg) {
    const h = cfg.h || 480, cvs = [K.canvas(724, h), K.canvas(724, h)]; host.classList.add('figrow'); Object.assign(host.style, { gridTemplateColumns: '1fr 1fr', gap: '24px' });
    cvs.forEach((c, i) => host.append(K.h('div', i && cfg.build !== false ? { 'data-step': 1 } : {}, c.el)));
    function paint() {
      const C = ['--accent', '--s4', '--s3', '--s1', '--ink'];
      [[[0.2, 0.3, 0.4, 0.6, 1], (f, v) => gain(f, v, 6), 'Q = ', 'm = 6: change the load'], [[3, 4, 6, 9, 12], (f, v) => gain(f, 0.4, v), 'm = ', 'Q = 0.4: change L_m']].forEach(([vs, g, lab, t], i) => {
        const cv = cvs[i]; cv.clear(); const x = K.lin(0.3, 2, 340), o = K.plot(cv.ctx, { x: 66, y: 40, w: 640, h: h - 104 }, { xlim: [0.3, 2], ylim: [0, 2.6], xticks: [0.4, 0.6, 0.8, 1, 1.2, 1.4, 1.6, 1.8, 2], yticks: [0, 0.5, 1, 1.5, 2, 2.5], ylabel: 'gain M', ylabelOff: 46, xlabel: 'fs / fr', series: vs.map((v, j) => ({ x, y: x.map((f) => g(f, v)), color: col(C[j]), width: 3.6 })) });
        const c = cv.ctx; c.font = F(21); c.fillStyle = col('--ink'); c.textAlign = 'left'; c.textBaseline = 'middle'; K.ctext(c, t, 66, 20);
        c.font = F(18); c.textAlign = 'left'; vs.forEach((v, j) => { const yy = 62 + j * 25; c.fillStyle = col(C[j]); c.fillRect(560, yy - 2, 26, 4); c.fillText(lab + v, 594, yy); });
      });
    }
    K.onTheme(paint); paint(); return { steps: cfg.build === false ? 0 : 1 };
  };

  // ---------------- time-domain waveforms ----------------
  function wrows(w, y, small) {
    const A = col('--accent'), B = col('--s1'), G = col('--s3'); y = y || Math.max(0.4, w.pk * 1.12);
    const v = { x: [], y: [] }; w.t.forEach((t, i) => { v.x.push(t); v.y.push(w.v[i]); });
    const f = { x: w.t, y: w.iT.map((q) => Math.abs(q)), color: G + '33' };
    return [{ lab: small ? '' : 'v_{AB}', ylim: [-1.25, 1.25], s: [Object.assign(v, { width: 2.8 })] },
      { lab: small ? '' : 'i_{Lr}, i_{Lm}', h: 2, ylim: [-y, y], color: A, s: [{ x: w.t, y: w.iM, color: B, width: 3, dash: [9, 6] }, { x: w.t, y: w.iL, color: A, width: 3.8 }] },
      { lab: small ? '' : 'i_{rec}', h: 1.1, ylim: [-0.03 * y, y], color: G, fill: f, s: [{ x: w.t, y: f.y, color: G, width: 3 }] }];
  }
  SIMS.llcthree = function (host, cfg) {
    const cs = [[0.6, 'Below resonance'], [1, 'At resonance'], [1.6, 'Above resonance']], Q = 0.35, m = 5, W = [530, 455, 455], ch = cfg.h || 500, cvs = []; host.classList.add('figrow'); Object.assign(host.style, { gridTemplateColumns: W.map((v) => v + 'px').join(' '), gap: '16px' });
    cs.forEach((c, i) => { const cv = K.canvas(W[i], ch); cvs.push(cv); host.append(K.h('div', i && cfg.build !== false ? { 'data-step': i } : {}, cv.el)); });
    function paint(tau) {
      cs.forEach(([f, t], i) => {
        const w = solve(f, Q, m), cv = cvs[i], ctx = cv.ctx, L = i ? 10 : 92; cv.clear();
        const g = K.stack(ctx, { x: L, y: 66, w: W[i] - L - 8, h: ch - 102 }, { xlim: [0, w.T], xticks: [[0, '0'], [w.T / 2, 'T_s/2'], [w.T, 'T_s']], fs: 18, rows: wrows(w, 1.75, i > 0) }); if (typeof tau === 'number') K.cursor(ctx, g, w.T * tau);
        ctx.font = F(24); ctx.fillStyle = col(['--s4', '--good', '--s1'][i]); ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(t, L, 2); ctx.font = F(19, 600); ctx.fillStyle = col('--ink2'); K.ctext(ctx, 'f_s = ' + f + ' f_r,  M = ' + w.M.toFixed(2), L, 34);
      });
    }
    const mv = mover(paint, 6); K.onTheme(() => paint()); paint(); return { steps: cfg.build === false ? 0 : 2, start: mv.start, stop: mv.stop, toggle: mv.toggle };
  };
  SIMS.llctd = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 650,
    ctl: [{ id: 'f', label: 'Frequency f<sub>s</sub>/f<sub>r</sub>', min: 0.4, max: 2, step: 0.02, value: 1, fmt: (v) => v.toFixed(2) }, { id: 'q', label: 'Quality factor Q (load)', min: 0.1, max: 1, step: 0.05, value: 0.4, fmt: (v) => v.toFixed(2) }, { id: 'm', label: 'm = (L<sub>r</sub> + L<sub>m</sub>)/L<sub>r</sub>', min: 3, max: 12, step: 0.5, value: 6, fmt: (v) => v.toFixed(1) }],
    ro: [{ id: 'g', label: 'Gain, exact (FHA)' }, { id: 'r', label: 'Region' }, { id: 'z', label: 'Primary turn-on' }, { id: 'd', label: 'Rectifier turn-off' }, { id: 'i', label: 'Tank RMS current, relative to a pure sine for the same I<sub>o</sub>', wide: 1 }],
    steps: cfg.steps || [{ f: 1, q: 0.4, m: 6 }, { f: 1.5, q: 0.4, m: 6 }, { f: 0.7, q: 0.4, m: 6 }, { f: 0.44, q: 0.4, m: 6 }, { f: 1, q: 0.1, m: 6 }],
    draw({ ctx, cv, P, ro }) {
      const w = solve(P.f, P.q, P.m), rg = region(w, P.f); if (w.err > 1e-3) { ctx.font = F(22, 600); ctx.fillStyle = col('--muted'); ctx.fillText('No steady-state solution found here.', 130, 200); return null; }
      const y = Math.max(0.4, w.pk * 1.12), g = K.stack(ctx, { x: 116, y: 10, w: cv.w - 130, h: cv.h - 48 }, { xlim: [0, w.T], xticks: [[0, '0'], [w.T / 2, 'T_s/2'], [w.T, 'T_s']], fs: 19, rows: wrows(w) });
      ctx.fillStyle = col(w.isw > 0 ? '--good' : '--bad'); [[w.T / 2, w.isw]].forEach(([t, v]) => { ctx.beginPath(); ctx.arc(g.X(t), g.rows[1].Y(v), 10, 0, 7); ctx.fill(); });
      ctx.font = F(17, 600); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = col('--s1'); K.ctext(ctx, 'dashed: i_{Lm}', g.X(w.T) - 6, g.rows[1].top + 14);
      ro.g(w.M.toFixed(2) + ' (' + gain(P.f, P.q, P.m).toFixed(2) + ')'); ro.r(`<span style="color:var(${rg[1]});font-size:22px">${rg[0]}</span>`); ro.z(w.isw > 0 ? 'ZVS possible' : 'hard', w.isw > 0 ? 'good' : 'warn'); const zc = Math.abs(w.iTend) < 0.01 * Math.max(0.1, w.pk); ro.d(zc ? 'ZCS' : 'forced', zc ? 'good' : 'warn');
      ro.i((w.rms / ((w.Io * PI) / (2 * Math.SQRT2))).toFixed(2) + ' ×'); return g;
    },
    live: 6, over({ ctx, g, tau }) { if (g) K.cursor(ctx, g, g.o.xlim[1] * tau); },
  });

  // ---------------- below resonance, step by step ----------------
  const MD = { fn: 0.62, Q: 0.35, m: 5, td: 0.36 }; let mw = null;
  function modeW() {
    if (mw) return mw; const w = solve(MD.fn, MD.Q, MD.m, { td: MD.td }), T2 = w.T / 2; let tz = 0, t2 = 0;
    for (let i = 1; i < w.t.length; i++) { if (!tz && w.iL[i - 1] < 0 && w.iL[i] >= 0) tz = w.t[i]; if (!t2 && tz && w.s[i] === 0) t2 = w.t[i]; }
    return (mw = { w, T2, tz, t1: tz * 0.75, t2, t3: T2 - MD.td });
  }
  const MM = modeW(), T5 = MM.T2 + MM.t1;
  MODES.llc = {
    c: 'llc',
    waves() {
      const { w, T2, t1, t3 } = MM, T = w.T, y = w.pk * 1.12, A = col('--accent'), B = col('--s1'), G = col('--good'), x = [0, t1, t3, T2 + t1, T2 + t3, T];
      const p = w.iT.map((q) => Math.max(0, q)), n = w.iT.map((q) => Math.max(0, -q));
      return { xlim: [0, T], left: 112, xticks: [[0, 't_0'], [t1, ''], [MM.t2, 't_2'], [t3, 't_3'], [T2, ''], [T2 + t1, 't_5'], [T, '']], rows: [
        { lab: 'S_1, S_4', h: 0.42, ylim: [-0.1, 1.25], color: G, s: [{ x, y: [0, 1, 0, 0, 0, 0], step: 1, color: G, width: 3 }] }, { lab: 'S_2, S_3', h: 0.42, ylim: [-0.1, 1.25], color: G, s: [{ x, y: [0, 0, 0, 1, 0, 0], step: 1, color: G, width: 3 }] },
        { lab: 'v_{AB}', h: 0.8, ylim: [-1.2, 1.2], s: [{ x: w.t, y: w.v, width: 2.8 }] }, { lab: 'i_{Lr}, i_{Lm}', h: 2.2, ylim: [-y, y], color: A, s: [{ x: w.t, y: w.iM, color: B, width: 3, dash: [9, 6] }, { x: w.t, y: w.iL, color: A, width: 3.6 }] },
        { lab: 'i_{DR1}', h: 0.75, ylim: [-0.05, y], s: [{ x: w.t, y: p, width: 2.8 }] }, { lab: 'i_{DR2}', h: 0.75, ylim: [-0.05, y], s: [{ x: w.t, y: n, width: 2.8 }] }] };
    },
    modes: [
      { st: 'm1', n: '1, body diodes', eq: 'L<sub>r</sub>·di<sub>Lr</sub>/dt = V<sub>in</sub> − v<sub>Cr</sub> − nV<sub>o</sub>, &nbsp;i<sub>Lr</sub> &lt; 0', x0: 0, x1: MM.t1, t: 'Mode 1, t<sub>0</sub> to t<sub>1</sub>: body diodes conduct', cap: 'i<sub>Lr</sub> is negative and flows through the diodes of S<sub>1</sub>, S<sub>4</sub>: their voltage is zero. D<sub>R1</sub> already feeds the output.' },
      { st: 'm2', n: '2, power transfer', eq: 'L<sub>r</sub>·di<sub>Lr</sub>/dt = V<sub>in</sub> − v<sub>Cr</sub> − nV<sub>o</sub>, &nbsp;L<sub>m</sub>·di<sub>Lm</sub>/dt = nV<sub>o</sub>', x0: MM.t1, x1: MM.t2, t: 'Mode 2, t<sub>1</sub> to t<sub>2</sub>: power transfer', cap: 'S<sub>1</sub>, S<sub>4</sub> turn on with <b>ZVS</b>. L<sub>r</sub> and C<sub>r</sub> resonate; the output clamps L<sub>m</sub>, so i<sub>Lm</sub> rises linearly.' },
      { st: 'm3', n: '3, freewheeling', eq: '(L<sub>r</sub> + L<sub>m</sub>)·di<sub>Lr</sub>/dt = V<sub>in</sub> − v<sub>Cr</sub>, &nbsp;i<sub>Lr</sub> = i<sub>Lm</sub>', x0: MM.t2, x1: MM.t3, t: 'Mode 3, t<sub>2</sub> to t<sub>3</sub>: freewheeling', cap: 'i<sub>Lr</sub> = i<sub>Lm</sub>: D<sub>R1</sub> turns off with <b>ZCS</b>. L<sub>m</sub> joins the resonance. Current circulates, C<sub>o</sub> feeds the load.' },
      { st: 'm4', n: '4, dead time', eq: '|dv/dt| = i<sub>Lr</sub>/(2C<sub>oss</sub>) in each leg', x0: MM.t3, x1: MM.T2, t: 'Mode 4, t<sub>3</sub> to t<sub>4</sub>: dead time', cap: 'S<sub>1</sub>, S<sub>4</sub> are off. The current charges their C<sub>oss</sub> and <b>discharges that of S<sub>2</sub>, S<sub>3</sub></b>.' },
      { st: 'm5', n: '5, mirror image', eq: 'L<sub>r</sub>·di<sub>Lr</sub>/dt = −V<sub>in</sub> − v<sub>Cr</sub> + nV<sub>o</sub>, &nbsp;L<sub>m</sub>·di<sub>Lm</sub>/dt = −nV<sub>o</sub>', x0: MM.T2, x1: T5, t: 'Mode 5, t<sub>4</sub> to t<sub>5</sub>: the mirror image starts', cap: 'The diodes of S<sub>2</sub>, S<sub>3</sub> conduct and D<sub>R2</sub> takes over. S<sub>2</sub>, S<sub>3</sub> turn on at t<sub>5</sub> with <b>ZVS</b>.' },
    ],
  };

  SIMS.llccap = function (host, cfg) {
    const cv = K.canvas(cfg.w || 560, cfg.h || 520); host.append(cv.el);
    function paint(tau) {
      cv.clear(); const w = solve(0.42, 0.45, 6), y = w.pk * 1.12, g = K.stack(cv.ctx, { x: 112, y: 10, w: cv.w - 126, h: cv.h - 48 }, { xlim: [0, w.T], xticks: [[0, '0'], [w.T / 2, 'T_s/2'], [w.T, 'T_s']], fs: 19, rows: wrows(w, y).slice(0, 2) }), c = cv.ctx;
      c.fillStyle = col('--bad'); c.beginPath(); c.arc(g.X(w.T / 2), g.rows[1].Y(w.isw), 10, 0, 7); c.fill(); c.font = F(19); c.textAlign = 'left'; c.textBaseline = 'middle'; c.textAlign = 'right'; K.ctext(c, 'i_{Lr} < 0 when S_1 opens', g.X(w.T * 0.5) - 14, g.rows[1].Y(-0.82 * y)); if (typeof tau === 'number') K.cursor(c, g, w.T * tau);
    }
    const mv = mover(paint, 6); K.onTheme(() => paint()); paint(); return mv;
  };

  // ---------------- ZVS and dead time ----------------
  SIMS.llczvs = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 560,
    ctl: [{ id: 'b', type: 'seg', label: 'Primary bridge', options: [['f', 'full bridge'], ['h', 'half bridge']], value: 'f' }, { id: 'l', label: 'Magnetizing inductance L<sub>m</sub>', min: 50, max: 1500, step: 25, value: 300, fmt: (v) => v + ' µH' }, { id: 'c', label: 'C<sub>oss</sub> of each switch', min: 50, max: 600, step: 10, value: 200, fmt: (v) => v + ' pF' }, { id: 't', label: 'Dead time t<sub>d</sub>', min: 40, max: 400, step: 10, value: 150, fmt: (v) => v + ' ns' }],
    ro: [{ id: 'i', label: 'I<sub>m,pk</sub>' }, { id: 'n', label: 'Time for the swing' }, { id: 's', label: 'Turn-on of S<sub>2</sub>' }, { id: 'x', label: 'Largest L<sub>m</sub>' }],
    text: 'V<sub>in</sub> = 400 V, f<sub>s</sub> = f<sub>r</sub> = 100 kHz, C<sub>oss</sub> taken as constant.', steps: cfg.steps || [{ b: 'f', l: 400, c: 200, t: 150 }, { b: 'f', l: 1200, c: 200, t: 150 }, { b: 'f', l: 1200, c: 200, t: 250 }, { b: 'h', l: 1200, c: 200, t: 250 }],
    draw({ ctx, cv, P, ro }) {
      const V = 400, fs = 1e5, nVo = P.b === 'f' ? V : V / 2, L = P.l * 1e-6, C = P.c * 1e-12, td = P.t * 1e-9, I = nVo / (4 * L * fs), tn = (2 * C * V) / I * 1e9, res = Math.max(0, V * (1 - P.t / tn)), Lx = (nVo * td) / (8 * C * fs * V) * 1e6, x1 = 520, ok = res <= 0;
      const te = Math.min(tn, P.t), vx = [-60, 0, te, P.t, P.t, x1], vy = [V, V, V - (V * te) / tn, res, 0, 0];
      const g = K.stack(ctx, { x: 116, y: 10, w: cv.w - 130, h: cv.h - 50 }, { xlim: [-60, x1], fs: 19, bands: [{ x0: 0, x1: P.t, color: col('--ink2') + '12' }], xticks: [[0, 'S_1 off'], [P.t, 'S_2 on']], rows: [
        { lab: 'S_1', h: 0.4, ylim: [-0.1, 1.2], color: col('--good'), s: [{ x: [-60, 0, x1], y: [1, 0, 0], step: 1, color: col('--good'), width: 3.4 }] }, { lab: 'S_2', h: 0.4, ylim: [-0.1, 1.2], color: col('--good'), s: [{ x: [-60, P.t, x1], y: [0, 1, 1], step: 1, color: col('--good'), width: 3.4 }] },
        { lab: 'v_{DS2}', h: 2, ylim: [-20, 440], yticks: [[400, '400 V', 1], [0, '0']], color: col('--s1'), fill: ok ? [] : { x: [P.t - 3, P.t - 3, P.t + 3, P.t + 3], y: [0, res, res, 0], color: col('--bad') }, s: [{ x: vx, y: vy, color: col('--s1'), width: 4 }] }] });
      ctx.font = F(20); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = col(ok ? '--good' : '--bad'); ctx.fillText(ok ? 'v = 0 before turn-on: ZVS' : 'turns on at ' + res.toFixed(0) + ' V', g.X(P.t) + 14, g.rows[2].Y(ok ? 60 : Math.max(50, res)));
      ro.i(I.toFixed(2) + ' A'); ro.n(tn.toFixed(0) + ' ns', ok ? 'good' : 'warn'); ro.s(ok ? 'ZVS' : 'hard, ' + res.toFixed(0) + ' V', ok ? 'good' : 'warn'); ro.x(Lx.toFixed(0) + ' µH', P.l <= Lx ? 'good' : 'warn'); return g;
    },
    live: 4, over({ ctx, g, tau }) { K.cursor(ctx, g, -60 + 580 * tau); },
  });

  // ---------------- design calculator ----------------
  SIMS.llccalc = (host, cfg) => K.lab(host, {
    side: 480, h: cfg.h || 650,
    ctl: [{ id: 'lo', label: 'Lowest input voltage', min: 300, max: 400, step: 5, value: 340, fmt: (v) => v + ' V' }, { id: 'hi', label: 'Highest input voltage', min: 400, max: 480, step: 5, value: 440, fmt: (v) => v + ' V' }, { id: 'p', label: 'Output power', min: 200, max: 3000, step: 100, value: 1000, fmt: (v) => v + ' W' }, { id: 'q', label: 'Q at full load, Q<sub>max</sub>', min: 0.2, max: 1, step: 0.02, value: 0.4, fmt: (v) => v.toFixed(2) }, { id: 'm', label: 'm', min: 3, max: 12, step: 0.5, value: 6, fmt: (v) => v.toFixed(1) }],
    ro: [{ id: 'g', label: 'Peak gain / needed' }, { id: 'f', label: 'Frequency range' }, { id: 'l', label: 'L<sub>r</sub>' }, { id: 'c', label: 'C<sub>r</sub>' }, { id: 'lm', label: 'L<sub>m</sub>' }, { id: 'vc', label: 'Peak voltage of C<sub>r</sub>' }],
    steps: cfg.steps || [{ lo: 340, hi: 440, p: 1000, q: 0.4, m: 6 }, { lo: 340, hi: 440, p: 1000, q: 0.7, m: 6 }, { lo: 340, hi: 440, p: 1000, q: 0.7, m: 3.5 }],
    draw({ ctx, cv, P, ro }) {
      const d = design(P), B = { x: 78, y: 34, w: cv.w - 96, h: cv.h - 98 }, S = [[P.q, '--accent', 4.5], [P.q * 0.1, '--s1', 3.4]].map(([q, c, w]) => ({ x: LX, y: LX.map((v) => gain(10 ** v, q, P.m)), color: col(c), width: w }));
      const o = K.plot(ctx, B, { xlim: [LX[0], LX[LX.length - 1]], ylim: [0.5, 2], xticks: XT.map((t) => [t[0], Math.round(+t[1] * 100) + '']), yticks: [0.5, 1, 1.5, 2], ylabel: 'gain M = nVo / Vin', ylabelOff: 54, xlabel: 'switching frequency, kHz (fr = 100 kHz)', legend: [['full load', col('--accent')], ['10 % load', col('--s1')]] }); capArea(ctx, o, P.m, 2, B);
      const y1 = o.Y(d.Mx), y2 = o.Y(d.Mn); ctx.fillStyle = col('--good') + '1c'; ctx.fillRect(B.x, y1, B.w, y2 - y1); K.plot(ctx, B, { xlim: [LX[0], LX[LX.length - 1]], ylim: [0.5, 2], series: S, hlines: [{ v: d.Mx, color: col('--good'), dash: [7, 5], width: 2 }, { v: d.Mn, color: col('--good'), dash: [7, 5], width: 2 }] });
      ctx.font = F(18); ctx.fillStyle = col('--good'); ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText('M at ' + P.lo + ' V: ' + d.Mx.toFixed(2), B.x + 8, y1 - 5); ctx.textBaseline = 'top'; ctx.fillText('M at ' + P.hi + ' V: ' + d.Mn.toFixed(2), B.x + 8, y2 + 5);
      const dot = (f, M, c) => { ctx.fillStyle = col(c); ctx.beginPath(); ctx.arc(o.X(Math.log10(f)), o.Y(M), 11, 0, 7); ctx.fill(); }; if (d.fmin) dot(d.fmin, d.Mx, '--accent'); if (d.fmax && d.fmax <= 4) dot(d.fmax, d.Mn, '--s1');
      ro.g((d.pk[1] / d.Mx).toFixed(2) + ' ×', d.fmin ? (d.pk[1] / d.Mx > 1.08 ? 'good' : 'warn') : 'warn'); ro.f(!d.fmin ? 'gain too low' : !d.fmax ? 'no f<sub>max</sub>: m &gt; ' + d.mlim.toFixed(1) : (d.fmin * 100).toFixed(0) + '–' + (d.fmax * 100).toFixed(0) + ' kHz', d.fmin && d.fmax ? 'good' : 'warn');
      const e = d.Lr * 1e6; ro.l(e.toFixed(1) + ' µH'); ro.c((d.Cr * 1e9).toFixed(1) + ' nF'); ro.lm((d.Lm * 1e6).toFixed(0) + ' µH'); const w = d.fmin ? solve(d.fmin, P.q, P.m) : null; ro.vc(w && w.err < 1e-3 ? (w.pkC * P.lo).toFixed(0) + ' V' : '—');
    },
  });

  // ---------------- frequency control ----------------
  SIMS.llcctl = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 400, ctl: [{ id: 'v', label: 'Input voltage (nominal 400 V)', min: 330, max: 450, step: 5, value: 400, fmt: (v) => v + ' V' }, { id: 'l', label: 'Load', min: 10, max: 100, step: 5, value: 100, fmt: (v) => v + ' %' }],
    ro: [{ id: 'f', label: 'Switching frequency' }, { id: 'g', label: 'Needed gain M' }], text: cfg.text || '', steps: cfg.steps || [{ v: 400, l: 100 }, { v: 350, l: 100 }, { v: 440, l: 100 }, { v: 440, l: 20 }],
    draw({ ctx, cv, P, ro }) {
      const Q = (0.4 * P.l) / 100, M = 400 / P.v, f = M === 1 ? 1 : fFor(M, Q, 6, 6), x = K.lin(0.4, 2.6, 300), B = { x: 78, y: 16, w: cv.w - 96, h: cv.h - 80 }, pk = peak(Q, 6)[0];
      const o = K.plot(ctx, B, { xlim: [0.4, 2.6], ylim: [0.6, 1.6], xticks: [50, 100, 150, 200, 250].map((v) => [v / 100, v + '']), yticks: [0.6, 0.8, 1, 1.2, 1.4, 1.6], ylabel: 'gain M', ylabelOff: 54, xlabel: 'switching frequency, kHz', hlines: [{ v: M, color: col('--good'), dash: [7, 5], width: 2.4, label: 'needed: ' + M.toFixed(2) }], series: [{ x: x.filter((q) => q <= pk), y: x.filter((q) => q <= pk).map((q) => gain(q, Q, 6)), color: col('--bad'), width: 2.6, dash: [6, 6] }, { x: x.filter((q) => q >= pk), y: x.filter((q) => q >= pk).map((q) => gain(q, Q, 6)), color: col('--accent'), width: 4.5 }] });
      if (f && f <= 2.6) { ctx.fillStyle = col('--ink'); ctx.beginPath(); ctx.arc(o.X(f), o.Y(M), 11, 0, 7); ctx.fill(); }
      ro.f(f ? (f * 100).toFixed(0) + ' kHz' : 'not reachable', f ? '' : 'warn'); ro.g(M.toFixed(2));
    },
  });

  SIMS.llcburst = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 560, ctl: [{ id: 'a', label: 'Burst: cycles on', min: 2, max: 20, step: 1, value: 6, fmt: (v) => v + '' }, { id: 'b', label: 'Pause: cycles off', min: 0, max: 40, step: 1, value: 0, fmt: (v) => v + '' }],
    ro: [{ id: 'd', label: 'T<sub>on</sub>/(T<sub>on</sub> + T<sub>off</sub>)' }, { id: 'p', label: 'Average power' }, { id: 's', label: 'Switching and gate loss' }, { id: 'r', label: 'Output ripple' }], text: 'Relative to continuous switching at the same power per cycle. The ripple is relative to the first burst step.',
    steps: cfg.steps || [{ a: 6, b: 0 }, { a: 6, b: 10 }, { a: 6, b: 30 }],
    draw({ ctx, cv, P, ro }) {
      const N = 60, per = P.a + P.b, D = P.a / per, x = K.lin(0, N, 4801), on = x.map((t) => t % per < P.a || !P.b), g1 = x.map((t, i) => (on[i] && t % 1 < 0.48 ? 1 : 0)), g2 = x.map((t, i) => (on[i] && t % 1 >= 0.5 && t % 1 < 0.98 ? 1 : 0)), ir = x.map((t, i) => (on[i] ? (PI / 2) * Math.abs(Math.sin(2 * PI * t)) : 0));
      let v = 0; const h = x[1]; const vo = x.map((t, i) => { const q = v; v += h * (ir[i] - D); return q; }), one = vo.filter((q, i) => x[i] <= per), mx = Math.max(...one), mn = Math.min(...one), mid = (mx + mn) / 2, A = col('--accent'), dv = mx - mn;
      const g = K.stack(ctx, { x: 116, y: 10, w: cv.w - 130, h: cv.h - 76 }, { xlim: [0, N], xticks: [0, 10, 20, 30, 40, 50, 60].map((q) => [q, q + '']), xlabel: 'switching cycles', fs: 18, rows: [{ lab: 'S_1, S_4', h: 0.6, ylim: [-0.1, 1.2], color: col('--good'), s: [{ x, y: g1, nodot: true, color: col('--good'), width: 1.8 }] }, { lab: 'S_2, S_3', h: 0.6, ylim: [-0.1, 1.2], color: col('--good'), s: [{ x, y: g2, nodot: true, color: col('--good'), width: 1.8 }] },
        { lab: 'i_{rec}', ylim: [0, 1.7], color: col('--s1'), yticks: [[D, 'I_o', 1]], s: [{ x, y: ir, nodot: true, color: col('--s1'), width: 2.2 }] }, { lab: 'v_o ripple', h: 1.2, ylim: [-7, 7], color: A, s: [{ x, y: vo.map((q) => q - mid), color: A, width: 3.4 }] }] });
      ro.d(D.toFixed(2)); ro.p(Math.round(100 * D) + ' %'); ro.s(Math.round(100 * D) + ' %', D < 1 ? 'good' : ''); ro.r((dv / BR).toFixed(2) + ' ×'); return g;
    },
    live: 10, over({ ctx, g, tau }) { K.cursor(ctx, g, 60 * tau); },
  });
  // ripple of the first burst step (6 on, 10 off), used as the unit
  const BR = (() => { let v = 0, a = 0, b = 0; const D = 6 / 16, h = 1 / 400; for (let i = 0; i < 16 * 400; i++) { const t = i * h; v += h * ((t < 6 ? (PI / 2) * Math.abs(Math.sin(2 * PI * t)) : 0) - D); a = Math.max(a, v); b = Math.min(b, v); } return a - b; })();

  // ---------------- losses ----------------
  SIMS.llcloss = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 540, ctl: [{ id: 'i', label: 'Output current I<sub>o</sub>', min: 1, max: 60, step: 1, value: 20, fmt: (v) => v + ' A' }, { id: 'v', label: 'Diode drop V<sub>F</sub>', min: 0.3, max: 1.2, step: 0.05, value: 0.7, fmt: (v) => v.toFixed(2) + ' V' }, { id: 'r', label: 'MOSFET R<sub>DS(on)</sub>', min: 0.5, max: 20, step: 0.5, value: 3, fmt: (v) => v.toFixed(1) + ' mΩ' }],
    ro: [{ id: 'd', label: 'Diodes' }, { id: 's', label: 'Synchronous rectifier' }], text: 'Centre-tapped rectifier, one device in the path, half-sine current.', steps: [{ i: 20, v: 0.7, r: 3 }, { i: 50, v: 0.7, r: 3 }],
    draw({ ctx, cv, P, ro }) {
      const D = [['Diode conduction', 51], ['Core', 19], ['MOSFET conduction', 11], ['Copper', 9], ['Switching', 9], ['Other', 1]], w1 = 460, top = 56, rh = Math.min(66, (cv.h - 120) / 6);
      ctx.font = F(20); ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('Loss breakdown of one design, %', 0, 20);
      D.forEach(([t, v], i) => { const y = top + i * rh; ctx.fillStyle = col('--ink2'); ctx.font = F(18, 600); ctx.textAlign = 'right'; ctx.fillText(t, 170, y + rh * 0.35); ctx.fillStyle = col(i ? '--s1' : '--accent'); ctx.fillRect(182, y, v * 4.4, rh * 0.7); ctx.textAlign = 'left'; ctx.font = F(19); ctx.fillStyle = col('--ink'); ctx.fillText(v, 182 + v * 4.4 + 8, y + rh * 0.35); });
      const x = K.lin(0, 60, 121), Pd = (i) => i * P.v, Ps = (i) => ((PI * PI) / 8) * i * i * P.r * 1e-3, mx = K.niceMax(Math.max(Pd(60), 10)), o = K.plot(ctx, { x: w1 + 70, y: 46, w: cv.w - w1 - 84, h: cv.h - 112 }, { xlim: [0, 60], ylim: [0, mx], xticks: [0, 20, 40, 60], yticks: [0, mx / 2, mx], title: 'Rectifier conduction loss, W', xlabel: 'output current, A', series: [{ x, y: x.map(Pd), color: col('--accent'), width: 4 }, { x, y: x.map(Ps), color: col('--s3'), width: 4 }], cursor: P.i });
      ctx.font = F(18); ctx.textAlign = 'left'; ctx.fillStyle = col('--accent'); ctx.fillText('diodes', o.X(3), o.Y(mx * 0.9)); ctx.fillStyle = col('--s3'); ctx.fillText('MOSFETs', o.X(3), o.Y(mx * 0.82));
      ro.d(Pd(P.i).toFixed(1) + ' W'); ro.s(Ps(P.i).toFixed(1) + ' W', Ps(P.i) < Pd(P.i) ? 'good' : 'warn');
    },
  });
})();
