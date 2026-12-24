/* Interleaving: circuits, waveforms and labs. x = t/Ts, D = duty of the controlled switch, N phases shifted by Ts/N.
   Phase ripple: ΔI = V·D(1 − D)/(fs·L), V = Vo for the boost and V = Vin for the buck. */
(function () {
  'use strict';
  const PI = Math.PI, col = (n) => K.css(n), PC = ['--accent', '--s1', '--s3', '--s4', '--lvL', '--muted'];
  const fr = (v) => v - Math.floor(v + 1e-9);
  const tri = (x, D) => { const a = x - Math.floor(x); return a < D ? a / D - 0.5 : 0.5 - (a - D) / (1 - D); }; // −0.5 … 0.5
  const ratio = (N, D) => { const m = Math.floor(N * D + 1e-9); return Math.max(0, ((N * D - m) * (m + 1 - N * D)) / (N * D * (1 - D))); }; // sum ripple / phase ripple
  const crms = (N, D) => { const f = fr(N * D); return Math.sqrt(Math.max(0, f * (1 - f))) / N; }; // capacitor RMS over the total inductor current, ripple neglected
  // two coupled phases, M = s·k·L (s = −1 inverse, +1 direct); L = 1, V = 1, T = 1
  function coupled(D, k, s, L) {
    L = L || 1; const M = s * k * L, d = L * L - M * M, n = 1200, i1 = [0], i2 = [0], x = [0]; let a = 0, b = 0;
    for (let q = 0; q < n; q++) { const t = (q + 0.5) / n, v1 = (t < D ? 1 : 0) - D, v2 = (fr(t + 0.5) < D ? 1 : 0) - D; a += (L * v1 - M * v2) / d / n; b += (L * v2 - M * v1) / d / n; x.push((q + 1) / n); i1.push(a); i2.push(b); }
    const c = (y) => { const m = y.reduce((p, q) => p + q, 0) / y.length; return y.map((q) => q - m); }, u = c(i1), v = c(i2), pp = (y) => Math.max(...y) - Math.min(...y), sum = u.map((q, j) => q + v[j]);
    return { x, i1: u, i2: v, sum, pp: pp(u), pps: pp(sum) };
  }
  const Lss = (D, k, s) => { const r = D < 0.5 ? D / (1 - D) : (1 - D) / D; return (1 - k * k) / (1 + s * k * r); }, Ltr = (k, s) => 1 + s * k;
  // harmonic h of a phase ripple of 1 A peak to peak
  const harm = (h, D) => Math.abs(Math.sin(PI * h * D)) / (PI * PI * h * h * D * (1 - D));
  // loss model for phase shedding, in % of the output power
  const SH = { a: 9.13, b: 1.3, c: 0.1325 }, loss = (I, N) => (SH.a * N) / I + SH.b + (SH.c * I) / N;
  window.ILV = { tri, ratio, crms, coupled, Lss, Ltr, harm, loss };
  const X = K.lin ? K.lin(0, 1, 481) : [];
  const f2 = (v) => v.toFixed(2);

  // ---------------- circuits ----------------
  const H90 = (lab, o) => Object.assign({ rot: 90, len: 100, lab }, o), HL = { rot: -90 };
  CIRCS.bst1 = {
    title: 'Single-stage boost', vb: '-10 28 660 400',
    parts: [['V', 'V_in', 70, 230, { side: 'left', dx: 2, pol: 1 }], ['L', 'L_1', 190, 90, HL], ['sw', 'S_1', 310, 230], ['d', 'D_1', 420, 90, H90('D_1')], ['C', 'C_o', 520, 230], ['R', 'R', 600, 230]],
    wires: [['V_in.a', [70, 90], 'L_1.a'], ['L_1.b', 'D_1.b'], [[310, 90], 'S_1.a'], ['D_1.a', [600, 90], 'R.a'], [[520, 90], 'C_o.a'], ['V_in.b', [70, 400], [600, 400], 'R.b'], ['S_1.b', [310, 400]], ['C_o.b', [520, 400]]],
    dots: [[310, 90], [520, 90], [310, 400], [520, 400]], labels: [[614, 86, 'V_o', { an: 'start' }]],
    states: {
      on: { on: ['S_1'], flow: [['V_in', [70, 90], 'L_1', [310, 90], 'S_1', [310, 400], [70, 400], 'V_in.b'], { p: ['C_o', [520, 90], [600, 90], 'R', [600, 400], [520, 400], 'C_o.b'], c: 2 }] },
      off: { flow: [['V_in', [70, 90], 'L_1', 'D_1', [600, 90], 'R', [600, 400], [70, 400], 'V_in.b']] },
    },
  };
  const ret = [[840, 480], [60, 480], 'V_in.b'], b1 = ['V_in', [60, 90], 'L_1', [300, 90]];
  const P1on = { p: b1.concat(['S_1', [300, 480], [60, 480], 'V_in.b']) }, P1off = { p: b1.concat(['D_1', [840, 90], 'R']).concat(ret) }, P2on = { p: [[120, 90], [120, 170], 'L_2', [420, 170], 'S_2', [420, 480], [300, 480]], c: 2 }, P2off = { p: [[120, 90], [120, 170], 'L_2', [420, 170], 'D_2', [640, 170], [640, 90]], c: 2 };
  CIRCS.bst2 = {
    title: 'Two-phase interleaved boost', vb: '-20 28 920 476',
    parts: [['V', 'V_in', 60, 290, { side: 'left', dx: 2, pol: 1 }], ['L', 'L_1', 200, 90, HL], ['L', 'L_2', 200, 170, HL], ['sw', 'S_1', 300, 370], ['sw', 'S_2', 420, 370], ['d', 'D_1', 540, 90, H90('D_1')], ['d', 'D_2', 540, 170, H90('D_2')], ['C', 'C_o', 750, 290], ['R', 'R', 840, 290]],
    wires: [['V_in.a', [60, 90], 'L_1.a'], [[120, 90], [120, 170], 'L_2.a'], ['L_1.b', 'D_1.b'], ['L_2.b', 'D_2.b'], [[300, 90], 'S_1.a'], [[420, 170], 'S_2.a'], ['D_1.a', [840, 90], 'R.a'], ['D_2.a', [640, 170], [640, 90]], [[750, 90], 'C_o.a'], ['V_in.b', [60, 480], [840, 480], 'R.b'], ['S_1.b', [300, 480]], ['S_2.b', [420, 480]], ['C_o.b', [750, 480]]],
    dots: [[120, 90], [300, 90], [420, 170], [640, 90], [750, 90], [300, 480], [420, 480], [750, 480]], labels: [[88, 76, 'i_{in} →', {}], [856, 96, 'V_o', { an: 'start' }]],
    states: { A: { on: ['S_1'], flow: [P1on, { p: [[120, 90], [120, 170], 'L_2', [420, 170], 'D_2', [640, 170], [640, 90], [840, 90], 'R', [840, 480], [300, 480]], c: 2 }] }, B: { flow: [P1off, P2off] }, C: { on: ['S_2'], flow: [P1off, { p: P2on.p.slice(0, -1), c: 2 }] } },
  };
  const LX = [150, 320, 490], TY = [215, 265, 315];
  const hs = (k) => [[LX[k], 75], 'S' + (k + 1) + 'a', [LX[k], TY[k]], 'L_' + (k + 1), [810, TY[k]]].concat(k === 1 ? [] : [[810, 265]]), ls = (k) => [[LX[k], 480], 'S' + (k + 1) + 'b', [LX[k], TY[k]], 'L_' + (k + 1), [810, TY[k]]].concat(k === 1 ? [] : [[810, 265]]);
  const bState = (on) => ({ on: [0, 1, 2].map((k) => 'S' + (k + 1) + (k === on ? 'a' : 'b')), flow: [0, 1, 2].map((k) => ({ c: k + 1, p: k === on ? ['V_in', [40, 75]].concat(hs(k)) : ls(k) })) });
  CIRCS.buck3 = {
    title: 'Three-phase buck', vb: '-30 40 1050 460',
    parts: [['V', 'V_in', 40, 280, { side: 'left', dx: 2, pol: 1 }]].concat(...[0, 1, 2].map((k) => [['sw', 'S' + (k + 1) + 'a', LX[k], 130, { len: 110, lab: 'S_{' + (k + 1) + 'a}' }], ['sw', 'S' + (k + 1) + 'b', LX[k], 405, { len: 110, lab: 'S_{' + (k + 1) + 'b}' }], ['L', 'L_' + (k + 1), 720, TY[k], { rot: -90, len: 110 }]])).concat([['C', 'C_o', 880, 375], ['I', 'I_o', 960, 375]]),
    wires: [['V_in.a', [40, 75], [490, 75]], ['V_in.b', [40, 480], [960, 480], 'I_o.b'], [[810, 215], [810, 315]], [[810, 265], [960, 265], 'I_o.a'], [[880, 265], 'C_o.a'], ['C_o.b', [880, 480]]].concat(...[0, 1, 2].map((k) => [[[LX[k], 75], 'S' + (k + 1) + 'a.a'], ['S' + (k + 1) + 'a.b', 'S' + (k + 1) + 'b.a'], ['S' + (k + 1) + 'b.b', [LX[k], 480]], [[LX[k], TY[k]], 'L_' + (k + 1) + '.a'], ['L_' + (k + 1) + '.b', [810, TY[k]]]])),
    dots: [[150, 75], [320, 75], [150, 480], [320, 480], [490, 480], [150, 215], [320, 265], [490, 315], [810, 265], [880, 265], [880, 480]], labels: [[972, 254, 'V_o', { an: 'start' }]],
    states: { P1: bState(0), P2: bState(1), P3: bState(2), F: bState(-1) },
  };
  const cp = (inv) => ({
    title: (inv ? 'Inverse' : 'Direct') + ' coupling', vb: '0 20 620 210',
    parts: [['L', 'L_1', 230, 80, { rot: -90 }], ['L', 'L_2', 230, 180, { rot: -90, side: 'bottom', flip: true }]],
    wires: [[[70, 80], 'L_1.a'], [[70, 180], 'L_2.a'], ['L_1.b', [440, 80], [440, 180], 'L_2.b'], [[440, 130], [540, 130]], [[196, 125], [264, 125]], [[196, 134], [264, 134]]],
    dots: [[440, 130]], terms: [[70, 80, 'v_1', 'left'], [70, 180, 'v_2', 'left'], [540, 130, 'V_o', 'right']],
    labels: [[182, 68, '●', { cls: 'vtxt' }], [inv ? 278 : 182, 203, '●', { cls: 'vtxt' }], [365, 66, 'i_1 →', {}], [365, 206, 'i_2 →', {}]],
  });
  CIRCS.cpd = cp(false); CIRCS.cpi = cp(true);

  // ---------------- mode explorers ----------------
  const st = (lab, y, ylim, o) => Object.assign({ lab, ylim, s: [{ x: X, y, color: o && o.color, step: o && o.step, width: (o && o.width) || 2.8 }] }, o);
  const E1 = 0.4, r1 = 0.5;
  MODES.bst1 = {
    c: 'bst1',
    waves() {
      const L = X.map((x) => 1 + r1 * tri(x === 1 ? 0 : x, E1)), on = X.map((x) => (x < E1 ? 1 : 0)), d = X.map((x, i) => (x < E1 ? 0 : i === 480 ? 1 - r1 / 2 : L[i])), Io = 1 - E1;
      return { xlim: [0, 1], left: 112, labx: 60, xticks: [[0, '0'], [E1, 'DT_s'], [1, 'T_s']], rows: [
        st('S_1', on, [-0.1, 1.2], { step: 1, h: 0.6 }), st('i_{L} = i_{in}', L, [0, 1.4], { color: col('--accent') }), st('i_{D}', d, [-0.05, 1.4], { color: col('--s1') }), st('i_{C}', d.map((v) => v - Io), [-0.75, 0.75], { color: col('--s1') })] };
    },
    modes: [
      { st: 'on', n: 'Switch on', eq: 'v<sub>L</sub> = V<sub>in</sub>, &nbsp;i<sub>D</sub> = 0, &nbsp;i<sub>C</sub> = −I<sub>o</sub>', x0: 0, x1: E1, t: 'Switch on', cap: 'L1 charges from the input. <b>The capacitor alone feeds the load.</b>' },
      { st: 'off', n: 'Switch off', eq: 'v<sub>L</sub> = V<sub>in</sub> − V<sub>o</sub>, &nbsp;i<sub>D</sub> = i<sub>L</sub>, &nbsp;i<sub>C</sub> = i<sub>L</sub> − I<sub>o</sub>', x0: E1, x1: 1, t: 'Switch off', cap: 'The full inductor current goes to the output at once. The capacitor takes what the load does not need.' },
    ],
  };
  const E2 = 0.35, r2 = 0.5;
  MODES.bst2 = {
    c: 'bst2',
    waves() {
      const a = X.map((x) => 0.5 + r2 * tri(x === 1 ? 0 : x, E2)), b = X.map((x) => 0.5 + r2 * tri(x + 0.5, E2)), d1 = X.map((x, i) => (x < E2 ? 0 : a[i])), d2 = X.map((x, i) => (fr(x + 0.5) < E2 && x < 1 ? 0 : b[i])), Io = 1 - E2, dd = d1.map((v, i) => v + d2[i]);
      const A = col('--flow'), B = col('--s1');
      return { xlim: [0, 1], left: 112, labx: 60, xticks: [[0, '0'], [E2, 'DT_s'], [0.5, 'T_s/2'], [0.5 + E2, ''], [1, 'T_s']], rows: [
        { lab: 'i_{L1}, i_{L2}', h: 1.1, ylim: [0, 0.85], s: [{ x: X, y: a, color: A }, { x: X, y: b, color: B }] }, st('i_{in}', a.map((v, i) => v + b[i]), [0.6, 1.4], { width: 3.4, yticks: [[1, 'I_{in}', 1]] }),
        st('i_{D1} + i_{D2}', dd, [0, 1.35], {}), st('i_{C}', dd.map((v) => v - Io), [-0.5, 0.6], {})] };
    },
    modes: [
      { st: 'A', n: 'S1 on', eq: 'L·di<sub>in</sub>/dt = 2V<sub>in</sub> − V<sub>o</sub>, &nbsp;i<sub>C</sub> = i<sub>L2</sub> − I<sub>o</sub>', x0: 0, x1: E2, t: 'S1 on, S2 off', cap: 'i<sub>L1</sub> rises while i<sub>L2</sub> falls. <b>Their slopes partly cancel</b> in i<sub>in</sub>, and phase 2 still feeds the output.' },
      { st: 'B', n: 'Both off', eq: 'L·di<sub>in</sub>/dt = 2(V<sub>in</sub> − V<sub>o</sub>), &nbsp;i<sub>C</sub> = i<sub>L1</sub> + i<sub>L2</sub> − I<sub>o</sub>', x0: E2, x1: 0.5, t: 'Both off', cap: 'Both currents fall. Both diodes feed the output.' },
      { st: 'C', n: 'S2 on', eq: 'L·di<sub>in</sub>/dt = 2V<sub>in</sub> − V<sub>o</sub>, &nbsp;i<sub>C</sub> = i<sub>L1</sub> − I<sub>o</sub>', x0: 0.5, x1: 0.5 + E2, t: 'S2 on, S1 off', cap: 'The same as the first interval with the phases exchanged. The input ripple is at <b>2f<sub>s</sub></b>.' },
      { st: 'B', n: 'Both off', eq: 'L·di<sub>in</sub>/dt = 2(V<sub>in</sub> − V<sub>o</sub>), &nbsp;i<sub>C</sub> = i<sub>L1</sub> + i<sub>L2</sub> − I<sub>o</sub>', x0: 0.5 + E2, x1: 1, t: 'Both off', cap: 'Both currents fall again.' },
    ],
  };
  const E3 = 0.2, r3 = 0.35;
  MODES.buck3 = {
    c: 'buck3',
    waves() {
      const ph = [0, 1, 2].map((k) => X.map((x) => 1 + r3 * tri(x - k / 3, E3))), sw = [0, 1, 2].map((k) => X.map((x) => (fr(x - k / 3 + 1) < E3 && x < 1 ? 1 : 0))), T = [[0, '0'], [1 / 3, 'T_s/3'], [2 / 3, '2T_s/3'], [1, 'T_s']];
      return { xlim: [0, 1], left: 100, labx: 60, xticks: T, rows: [...sw.map((y, k) => st('v_{sw' + (k + 1) + '}', y, [-0.1, 1.2], { step: 1, h: 0.55, color: col(['--flow', '--s1', '--s3'][k]) })),
        { lab: 'i_L', h: 1.2, ylim: [0.78, 1.22], s: ph.map((y, k) => ({ x: X, y, color: col(['--flow', '--s1', '--s3'][k]), width: 3 })) }, st('Σ i_L', X.map((x, i) => ph[0][i] + ph[1][i] + ph[2][i]), [2.78, 3.22], { h: 1.2, color: col('--accent'), width: 3.4 })] };
    },
    modes: [
      { st: 'P1', n: '1 high', eq: 'L·dΣi/dt = V<sub>in</sub> − 3V<sub>o</sub>, &nbsp;i<sub>in</sub> = i<sub>L1</sub>', x0: 0, x1: E3, t: 'Phase 1 high', cap: 'Only phase 1 draws input current. The other two freewheel.' },
      { st: 'F', n: 'All low', eq: 'L·dΣi/dt = −3V<sub>o</sub>, &nbsp;i<sub>in</sub> = 0', x0: E3, x1: 1 / 3, t: 'All low', cap: 'All three phases freewheel. The input current is zero.' },
      { st: 'P2', n: '2 high', eq: 'L·dΣi/dt = V<sub>in</sub> − 3V<sub>o</sub>, &nbsp;i<sub>in</sub> = i<sub>L2</sub>', x0: 1 / 3, x1: 1 / 3 + E3, t: 'Phase 2 high', cap: 'T<sub>s</sub>/3 later: the same picture for phase 2.' },
      { st: 'F', n: 'All low', eq: 'L·dΣi/dt = −3V<sub>o</sub>, &nbsp;i<sub>in</sub> = 0', x0: 1 / 3 + E3, x1: 2 / 3, t: 'All low', cap: 'All three freewheel again.' },
      { st: 'P3', n: '3 high', eq: 'L·dΣi/dt = V<sub>in</sub> − 3V<sub>o</sub>, &nbsp;i<sub>in</sub> = i<sub>L3</sub>', x0: 2 / 3, x1: 2 / 3 + E3, t: 'Phase 3 high', cap: 'And phase 3. The sum has <b>three times the frequency and a fraction of the ripple</b>.' },
      { st: 'F', n: 'All low', eq: 'L·dΣi/dt = −3V<sub>o</sub>, &nbsp;i<sub>in</sub> = 0', x0: 2 / 3 + E3, x1: 1, t: 'All low', cap: 'End of the period: three ripple cycles in the sum.' },
    ],
  };

  // ---------------- labs ----------------
  const DS = (v, a, b) => ({ id: 'd', label: 'Duty D', min: a || 0.05, max: b || 0.95, step: 0.01, value: v, fmt: f2 }), NS = (v, o) => ({ id: 'n', type: 'seg', label: 'Phases N', options: (o || [2, 3, 4, 5, 6]).map((q) => [q, q + '']), value: v });
  const pctF = (N, D, il) => X.map((x) => { let s = 0; for (let k = 0; k < N; k++) s += tri(il ? x * 2 - k / N : x * 2, D); return s; });
  // same power stages, with and without the phase shift; 2 periods shown
  SIMS.ilpar = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 600, ctl: [{ id: 'm', type: 'seg', label: 'Gate signals', options: [[0, 'in phase'], [1, 'shifted 360°/N']], value: 0 }, NS(3, [2, 3, 4]), DS(0.75, 0.05, 0.95)],
    ro: [{ id: 'p', label: 'Ripple of one phase' }, { id: 's', label: 'Ripple of the sum' }, { id: 'f', label: 'Frequency of the sum', wide: 1 }], text: 'Δ is the ripple of one phase.', steps: cfg.steps || [{ m: 0, n: 3, d: 0.75 }, { m: 1, n: 3, d: 0.75 }],
    draw({ ctx, cv, P, ro }) {
      const N = P.n, g = [], c = []; for (let k = 0; k < N; k++) { const sh = P.m ? k / N : 0; g.push({ x: X, y: X.map((x) => (fr(Math.min(x, 0.9999) * 2 - sh + 1) < P.d ? 0.72 : 0) + (N - 1 - k)), color: col(PC[k]), step: 1, width: 2.6 }); c.push({ x: X, y: X.map((x) => tri(x * 2 - sh, P.d) + (P.m ? 0 : (N - 1 - k) * 0.12)), color: col(PC[k]), width: 3 }); }
      const S = pctF(N, P.d, P.m), pp = Math.max(...S) - Math.min(...S);
      const gS = K.stack(ctx, { x: 120, y: 8, w: cv.w - 132, h: cv.h - 44 }, { xlim: [0, 1], gap: 22, fs: 20, xticks: [[0, '0'], [0.5, 'T_s'], [1, '2T_s']], rows: [{ lab: 'gates', h: 0.9, ylim: [-0.1, N - 0.15], s: g }, { lab: 'phase i', h: 0.9, ylim: [-0.6, 0.95], s: c }, { lab: 'Σ i', color: col('--ink'), h: 1.7, ylim: [-2.1, 2.1], yticks: [], s: [{ x: X, y: S, width: 4 }] }] });
      ro.p('Δ'); ro.s((P.m ? ratio(N, P.d) : N).toFixed(2) + ' Δ', P.m ? 'good' : 'warn'); ro.f(P.m ? N + ' · f<sub>s</sub>' : 'f<sub>s</sub>'); void pp;
      return gS;
    },
    over: ({ ctx, g, tau }) => K.cursor(ctx, g, tau), live: 9,
  });

  // N-phase boost in amperes
  SIMS.illab = (host, cfg) => K.lab(host, {
    side: cfg.side || 440, w: cfg.w, h: cfg.h || 620, ctl: [NS(2, [1, 2, 3, 4, 5, 6]), DS(0.4), { id: 'l', label: 'L of each phase', min: 100, max: 600, step: 10, value: 250, fmt: (v) => v + ' µH' }],
    ro: [{ id: 'p', label: 'Ripple of one phase' }, { id: 's', label: 'Ripple of i<sub>in</sub>' }, { id: 'k', label: 'Ratio' }, { id: 'f', label: 'Ripple frequency' }], text: 'Boost, V<sub>o</sub> = 400 V, I<sub>in</sub> = 16 A, f<sub>s</sub> = 100 kHz.',
    steps: [{ n: 1, d: 0.4, l: 250 }, { n: 2, d: 0.4, l: 250 }, { n: 2, d: 0.5, l: 250 }, { n: 3, d: 0.4, l: 250 }, { n: 4, d: 0.4, l: 150 }],
    draw({ ctx, cv, P, ro }) {
      const N = P.n, dI = (400 * P.d * (1 - P.d)) / (1e5 * P.l * 1e-6), I = 16 / N, S = pctF(N, P.d, 1).map((v) => 16 + v * dI), s = [];
      for (let k = 0; k < N; k++) s.push({ x: X, y: X.map((x) => I + dI * tri(x * 2 - k / N, P.d)), color: col(PC[k]), width: 3 });
      const gS = K.stack(ctx, { x: 96, y: 34, w: cv.w - 110, h: cv.h - 74 }, { xlim: [0, 1], gap: 44, fs: 19, labx: 56, xticks: [[0, '0'], [0.5, 'T_s'], [1, '2T_s']], rows: [{ lab: '', ylim: [0, 20], yticks: [0, 5, 10, 15, 20].map((v) => [v, v + '', 1]), s }, { lab: '', ylim: [6, 26], yticks: [10, 16, 20, 25].map((v) => [v, v + '', 1]), s: [{ x: X, y: S, width: 4 }] }] });
      ctx.font = '700 20px ' + K.font; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = col('--ink'); ctx.fillText('phase currents, A', 96, 16); ctx.fillText('their sum = input current, A', 96, 34 + (cv.h - 74 - 44) / 2 + 24);
      const r = ratio(N, P.d); ro.p(dI.toFixed(1) + ' A'); ro.s((r * dI).toFixed(1) + ' A', r < 0.02 ? 'good' : ''); ro.k(f2(r)); ro.f(N * 100 + ' kHz');
      return gS;
    },
    over: ({ ctx, g, tau }) => K.cursor(ctx, g, tau), live: 9,
  });

  // ripple curves: ratio to the phase ripple, or normalised to V/(fs·L)
  SIMS.ilratio = (host, cfg) => {
    const abs = cfg.mode === 'abs', Ns = abs ? [1, 2, 3, 4, 5] : [2, 3, 4, 5];
    return K.lab(host, {
      side: 400, h: cfg.h || 600, ctl: [NS(cfg.n || 3, Ns), DS(0.4, 0.02, 0.98)], ro: Ns.map((n) => ({ id: 'r' + n, label: 'N = ' + n })).concat(abs ? [] : [{ id: 'z', label: 'Zero ripple at D =', wide: 1 }]),
      text: abs ? 'In units of V<sub>in</sub>/(f<sub>s</sub>L).' : '', steps: cfg.steps || [{ n: 2, d: 0.4 }, { n: 3, d: 0.33 }, { n: 4, d: 0.5 }],
      draw({ ctx, cv, P, ro }) {
        const f = (n, d) => ratio(n, d) * (abs ? d * (1 - d) : 1), xs = (n) => { const a = K.lin(0.001, 0.999, 500); for (let k = 1; k < n; k++) a.push(k / n); return a.sort((p, q) => p - q); }, C = { 1: '--muted', 2: '--s1', 3: '--accent', 4: '--s3', 5: '--s4' }, y1 = abs ? 0.25 : 1;
        const o = K.plot(ctx, { x: 86, y: 38, w: cv.w - 106, h: cv.h - 102 }, { xlim: [0, 1], ylim: [0, y1], xticks: [0, 0.2, 0.4, 0.6, 0.8, 1], yticks: abs ? [0, 0.05, 0.1, 0.15, 0.2, 0.25] : [0, 0.2, 0.4, 0.6, 0.8, 1], ylabel: abs ? 'output current ripple' : 'ripple of the sum / phase ripple', ylabelOff: 64, xlabel: 'duty D', cursor: P.d,
          series: Ns.map((n) => { const x = xs(n); return { x, y: x.map((d) => f(n, d)), color: col(C[n]), width: n === P.n ? 5 : 2.2 }; }), legend: Ns.map((n) => ['N = ' + n, col(C[n])]) });
        ctx.fillStyle = col(C[P.n]); ctx.beginPath(); ctx.arc(o.X(P.d), o.Y(f(P.n, P.d)), 10, 0, 7); ctx.fill();
        Ns.forEach((n) => ro['r' + n](f(n, P.d).toFixed(abs ? 3 : 2), n === P.n ? 'good' : '')); if (!abs) ro.z(Array.from({ length: P.n - 1 }, (_, k) => k + 1 + '/' + P.n).join(', '));
      },
    });
  };

  // output capacitor of an N-phase boost: diode current and RMS curves
  SIMS.ilcap = (host, cfg) => K.lab(host, {
    side: 380, h: cfg.h || 540, ctl: [NS(2, [1, 2, 3, 4]), DS(0.35, 0.02, 0.98)], ro: [{ id: 'r', label: 'I<sub>C,rms</sub> / I<sub>in</sub>' }, { id: 'o', label: 'I<sub>C,rms</sub> / I<sub>o</sub>' }], text: 'Inductor ripple neglected.', steps: cfg.steps || [{ n: 1, d: 0.5 }, { n: 2, d: 0.35 }, { n: 3, d: 0.35 }, { n: 4, d: 0.35 }],
    draw({ ctx, cv, P, ro }) {
      const w1 = Math.round(cv.w * 0.55), C = { 1: '--muted', 2: '--s1', 3: '--accent', 4: '--s3' }, x = []; for (let i = 0; i <= 600; i++) x.push(i / 600);
      const o = K.plot(ctx, { x: 80, y: 38, w: w1 - 90, h: cv.h - 102 }, { xlim: [0, 1], ylim: [0, 0.55], xticks: [0, 0.25, 0.5, 0.75, 1], yticks: [0, 0.1, 0.2, 0.3, 0.4, 0.5], ylabel: 'capacitor RMS current / I_in'.replace('_', ''), ylabelOff: 58, xlabel: 'duty D', cursor: P.d, series: [1, 2, 3, 4].map((n) => ({ x, y: x.map((d) => crms(n, d)), color: col(C[n]), width: n === P.n ? 5 : 2.2 })), legend: [1, 2, 3, 4].map((n) => ['N = ' + n, col(C[n])]) });
      const r = crms(P.n, P.d); ctx.fillStyle = col(C[P.n]); ctx.beginPath(); ctx.arc(o.X(P.d), o.Y(r), 10, 0, 7); ctx.fill();
      const D1 = [], xx = [], Io = 1 - P.d; for (let i = 0; i <= 960; i++) { const t = i / 960; xx.push(t); let s = 0; for (let k = 0; k < P.n; k++) if (fr(Math.min(t, 0.99999) * 2 - k / P.n + 1) >= P.d) s += 1 / P.n; D1.push(s); }
      const gS = K.stack(ctx, { x: w1 + 74, y: 60, w: cv.w - w1 - 86, h: cv.h - 124 }, { xlim: [0, 1], gap: 46, labx: 54, xticks: [[0, '0'], [0.5, 'T_s'], [1, '2T_s']], rows: [{ lab: '', ylim: [-0.05, 1.12], yticks: [[0, '0'], [Io, 'I_o', 1], [1, 'I_{in}', 1]], s: [{ x: xx, y: D1, step: 1, color: col(C[P.n]), width: 3.2 }] }, { lab: '', ylim: [-1, 1], yticks: [[0, '0']], fill: [{ x: xx, y: D1.map((v) => v - Io), color: col(C[P.n]) + '2a' }], s: [{ x: xx, y: D1.map((v) => v - Io), step: 1, color: col(C[P.n]), width: 3.2 }] }] });
      ctx.font = '700 19px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('sum of the diode currents', w1 + 74, 42); ctx.fillText('capacitor current', w1 + 74, 60 + (cv.h - 124 - 46) / 2 + 25);
      ro.r(r.toFixed(3)); ro.o((r / Io).toFixed(2));
      return gS;
    },
    over: ({ ctx, g, tau }) => K.cursor(ctx, g, tau), live: 9,
  });

  // spectrum of the input ripple against the conducted-EMI band
  SIMS.ilemi = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 560, ctl: [{ id: 'f', label: 'Switching frequency f<sub>s</sub>', min: 40, max: 200, step: 5, value: 100, fmt: (v) => v + ' kHz' }, NS(2, [2, 3, 4]), DS(0.4, 0.05, 0.95)],
    ro: [{ id: 'a', label: 'In phase: first in the band' }, { id: 'b', label: 'Interleaved: first in the band' }], text: 'Grey: gates in phase. Red: interleaved.', steps: [{ f: 100, n: 2, d: 0.4 }, { f: 70, n: 2, d: 0.4 }, { f: 100, n: 3, d: 0.4 }],
    draw({ ctx, cv, P, ro }) {
      const B = { x: 84, y: 38, w: cv.w - 104, h: cv.h - 102 }, F = 820, ref = harm(1, P.d), dB = (v) => 20 * Math.log10(Math.max(v, 1e-6) / ref), X0 = (f) => B.x + (f / F) * B.w, Y = (v) => B.y + B.h * (1 - (v + 50) / 55);
      ctx.fillStyle = col('--s1') + '14'; ctx.fillRect(X0(150), B.y, B.x + B.w - X0(150), B.h);
      K.plot(ctx, B, { xlim: [0, F], ylim: [-50, 5], xticks: [0, 150, 300, 450, 600, 750], yticks: [-40, -20, 0].map((v) => [v, (v + '').replace('-', '−')]), ylabel: 'harmonic of the input ripple, dB', ylabelOff: 60, xlabel: 'frequency, kHz' });
      let a = 0, b = 0; for (let h = 1; h * P.f < F; h++) { const f = h * P.f, v = dB(harm(h, P.d)), il = h % P.n === 0, x = X0(f); if (v < -50) continue; ctx.fillStyle = col('--line'); ctx.fillRect(x - 11, Y(v), 22, B.y + B.h - Y(v)); if (il) { ctx.fillStyle = col('--accent'); ctx.fillRect(x - 6, Y(v), 12, B.y + B.h - Y(v)); } if (f >= 150) { if (!a) a = [f, v]; if (il && !b) b = [f, v]; } }
      ctx.font = '700 20px ' + K.font; ctx.fillStyle = col('--s1'); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText('conducted-EMI band, from 150 kHz', B.x + B.w - 14, B.y + 22);
      const t = (q) => (q ? q[0] + ' kHz, ' + (q[1].toFixed(0) + '').replace('-', '−') + ' dB' : '—'); ro.a(t(a)); ro.b(t(b), b && (!a || b[0] > a[0]) ? 'good' : 'warn');
    },
  });

  // buck input current, one phase against N phases
  SIMS.ilbuckin = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 600, ctl: [NS(3, [2, 3, 4, 5, 6]), DS(0.17, 0.05, 0.95)], ro: [{ id: 'p1', label: 'N = 1: pulse height' }, { id: 'pn', label: 'N phases: pulse height' }, { id: 'c1', label: 'N = 1: I<sub>Cin</sub> RMS' }, { id: 'cn', label: 'N phases: I<sub>Cin</sub> RMS' }], text: 'Relative to the output current I<sub>o</sub>. Phase ripple 30 %.', steps: cfg.steps || [{ n: 3, d: 0.17 }, { n: 6, d: 0.17 }, { n: 2, d: 0.5 }],
    draw({ ctx, cv, P, ro }) {
      const n = 1920, xx = K.lin(0, 1, n + 1), cur = (N) => xx.map((x) => { let s = 0; const xe = Math.min(x, 0.99999); for (let k = 0; k < N; k++) { const a = fr(xe * 2 - k / N + 1); if (a < P.d - 1e-9) s += (1 + 0.3 * tri(a, P.d)) / N; } return s; }), rms = (y) => { let m = 0, q = 0; for (let i = 0; i < n; i++) { m += y[i] / n; q += (y[i] * y[i]) / n; } return Math.sqrt(q - m * m); }, a = cur(1), b = cur(P.n);
      const r = K.stack(ctx, { x: 86, y: 34, w: cv.w - 100, h: cv.h - 74 }, { xlim: [0, 1], gap: 46, labx: 56, fs: 19, xticks: [[0, '0'], [0.5, 'T_s'], [1, '2T_s']], rows: [[a, '--muted'], [b, '--accent']].map(([y, c]) => ({ lab: '', ylim: [0, 1.25], yticks: [[0, '0'], [P.d, 'avg', 1], [1, 'I_o', 1]], fill: [{ x: xx, y, color: col(c) + '26' }], s: [{ x: xx, y, color: col(c), width: 3.4 }] })) }); void r;
      ctx.font = '700 20px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('input current, one phase', 86, 16); ctx.fillText('input current, ' + P.n + ' phases interleaved', 86, 34 + (cv.h - 74 - 46) / 2 + 24);
      const m = Math.ceil(P.n * P.d - 1e-9); ro.p1('1.00'); ro.pn(f2(m / P.n), 'good'); ro.c1(f2(rms(a)), 'warn'); ro.cn(f2(rms(b)), 'good');
      return r;
    },
    over: ({ ctx, g, tau }) => K.cursor(ctx, g, tau), live: 9,
  });

  // efficiency chart of the thesis, values read from the picture
  SIMS.ileff = function (host, cfg) {
    const cv = K.canvas(cfg.w || 900, cfg.h || 560); host.append(cv.el);
    const I = [4, 6, 8, 10, 12, 13, 16, 17, 19, 21, 23, 25, 27, 28], Q = { 1: [97.26, 97.16, 97.06, 96.87], 2: [97.59, 97.52, 97.53, 97.44, 97.35, 97.31, 97.25, 97.11, 96.94], 3: [97.64, 97.6, 97.63, 97.59, 97.51, 97.51, 97.41, 97.3, 97.22, 97.15, 96.98, 96.96, 96.79], 4: [97.73, 97.73, 97.78, 97.8, 97.81, 97.74, 97.68, 97.6, 97.52, 97.48, 97.37, 97.33, 97.34, 97.23] }, C = { 1: '--muted', 2: '--s1', 3: '--s3', 4: '--accent' };
    function paint() { cv.clear(); const o = K.plot(cv.ctx, { x: 88, y: 38, w: cv.w - 108, h: cv.h - 102 }, { xlim: [2, 30], ylim: [96.6, 98], xticks: [5, 10, 15, 20, 25, 30], yticks: [96.6, 96.8, 97, 97.2, 97.4, 97.6, 97.8, 98].map((v) => [v, v.toFixed(1)]), ylabel: 'efficiency, %', ylabelOff: 66, xlabel: 'output current, A', series: [1, 2, 3, 4].map((n) => ({ x: I.slice(0, Q[n].length), y: Q[n], color: col(C[n]), width: 3.6 })), legend: [1, 2, 3, 4].map((n) => ['N = ' + n, col(C[n])]) }); for (const n in Q) { cv.ctx.fillStyle = col(C[n]); Q[n].forEach((v, i) => { cv.ctx.beginPath(); cv.ctx.arc(o.X(I[i]), o.Y(v), 4.5, 0, 7); cv.ctx.fill(); }); } }
    K.onTheme(paint); paint(); return {};
  };
  // phase shedding with a three-term loss model
  SIMS.ilshed = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 560, ctl: [{ id: 'i', label: 'Output current', min: 3, max: 40, step: 0.5, value: 30, fmt: (v) => v + ' A' }], ro: [1, 2, 3].map((n) => ({ id: 'e' + n, label: 'N = ' + n })).concat([{ id: 'b', label: 'Best number of phases' }]), text: 'Change N at 11.7 A and at 20.3 A.', steps: [{ i: 30 }, { i: 15 }, { i: 6 }],
    draw({ ctx, cv, P, ro }) {
      const x = K.lin(2, 40, 300), C = { 1: '--s1', 2: '--s3', 3: '--s4' }, best = (I) => [1, 2, 3].reduce((p, n) => (loss(I, n) < loss(I, p) ? n : p), 1), bx = best(P.i);
      const o = K.plot(ctx, { x: 88, y: 38, w: cv.w - 108, h: cv.h - 102 }, { xlim: [0, 40], ylim: [94, 97], xticks: [0, 10, 20, 30, 40], yticks: [94, 94.5, 95, 95.5, 96, 96.5, 97].map((v) => [v, v.toFixed(1)]), ylabel: 'efficiency, %', ylabelOff: 66, xlabel: 'output current, A', cursor: P.i,
        series: [{ x, y: x.map((q) => 100 - loss(q, best(q))), color: col('--accent'), width: 9, alpha: 0.32 }].concat([1, 2, 3].map((n) => ({ x, y: x.map((q) => 100 - loss(q, n)), color: col(C[n]), width: 3.2 }))), legend: [1, 2, 3].map((n) => ['N = ' + n, col(C[n])]).concat([['with shedding', col('--accent')]]) });
      ctx.fillStyle = col('--accent'); ctx.beginPath(); ctx.arc(o.X(P.i), o.Y(100 - loss(P.i, bx)), 10, 0, 7); ctx.fill();
      [1, 2, 3].forEach((n) => ro['e' + n]((100 - loss(P.i, n)).toFixed(1) + ' %', n === bx ? 'good' : '')); ro.b(bx + '');
    },
  });

  // core with two windings, flux paths
  SIMS.ilcore = function (host, cfg) {
    const inv = cfg.kind === 'inv', s = K.s, A = 'var(--accent)', B = 'var(--s1)', svg = s('svg', { viewBox: '0 0 560 330', role: 'img', 'aria-label': (inv ? 'Inverse' : 'Direct') + ' coupling: flux paths' }); svg.style.width = '100%'; svg.style.height = (cfg.h || 330) + 'px';
    svg.append(s('path', { d: 'M100,15 H460 V315 H100 Z M160,75 V255 H250 V75 Z M310,75 V255 H400 V75 Z', 'fill-rule': 'evenodd', fill: 'var(--grid)', stroke: 'var(--muted)', 'stroke-width': 1.6 }));
    svg.append(s('rect', { x: 248, y: 158, width: 64, height: 16, fill: 'var(--paper)' }), s('text', { x: 280, y: 172, 'text-anchor': 'middle', style: 'font:600 15px var(--font);fill:var(--muted)', text: 'gap' }));
    const mv = [], line = (d, c, dir) => { const q = s('path', { d, fill: 'none', stroke: c, 'stroke-width': 3.6, 'stroke-linejoin': 'round' }); svg.append(q); mv.push([q, dir]); }, ar = (x, y, up, c) => svg.append(s('path', { d: up ? `M${x - 8},${y + 8} L${x},${y - 9} L${x + 8},${y + 8} Z` : `M${x - 8},${y - 8} L${x},${y + 9} L${x + 8},${y - 8} Z`, fill: c }));
    const loop = (x0, x1, y0, y1) => `M${x0},155 V${y0 + 14} Q${x0},${y0} ${x0 + 14},${y0} H${x1 - 14} Q${x1},${y0} ${x1},${y0 + 14} V${y1 - 14} Q${x1},${y1} ${x1 - 14},${y1} H${x0 + 14} Q${x0},${y1} ${x0},${y1 - 14} Z`;
    line(loop(118, 442, 30, 300), A, 1); line('M268,30 V157 M268,175 V300', A, 1); line(loop(142, 418, 54, 276), B, inv ? -1 : 1); line('M292,54 V157 M292,175 V276', B, inv ? 1 : -1);
    ar(118, 118, true, A); ar(268, 118, false, A); ar(442, 118, false, A); const u = !inv; ar(142, 118, u, B); ar(292, 118, u, B); ar(418, 118, !u, B);
    for (const [x, c, l, tx, an] of [[100, A, 'i_1', 30, 'middle'], [400, B, 'i_2', 530, 'middle']]) { for (let k = 0; k < 5; k++) svg.append(s('path', { d: `M${x - 7},${196 + k * 13} L${x + 67},${188 + k * 13}`, stroke: c, 'stroke-width': 5, 'stroke-linecap': 'round' })); svg.append(K.stext({ x: tx, y: 226, 'text-anchor': an, style: `font:700 24px var(--font);fill:${c}` }, l)); }
    host.append(svg); let off = 0; const L = K.loop((dt) => { off += dt * 34; for (const [q, d] of mv) { q.style.strokeDasharray = '13 7'; q.style.strokeDashoffset = -d * off; } });
    return { start() { if (!K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); } };
  };

  SIMS.ilss = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 620, ctl: [{ id: 's', type: 'seg', label: 'Coupling', options: [[-1, 'inverse'], [1, 'direct']], value: -1 }, { id: 'k', label: 'Coupling factor k', min: 0, max: 0.9, step: 0.05, value: 0.5, fmt: f2 }, DS(0.35, 0.05, 0.95)],
    ro: [{ id: 'a', label: 'L<sub>ss</sub> / L (phase ripple)' }, { id: 't', label: 'L<sub>tr</sub> / L (load step)' }, { id: 'r', label: 'Phase ripple, to uncoupled' }, { id: 'q', label: 'Output ripple, to uncoupled' }], text: 'Uncoupled: two inductors with L = L<sub>tr</sub>, so the same speed at a load step.', steps: [{ s: -1, k: 0, d: 0.35 }, { s: 1, k: 0.5, d: 0.35 }, { s: -1, k: 0.5, d: 0.35 }, { s: -1, k: 0.8, d: 0.45 }],
    draw({ ctx, cv, P, ro }) {
      const L = 1 / Ltr(P.k, P.s), c = coupled(P.d, P.k, P.s, L), u = coupled(P.d, 0, 1, 1), a = col('--accent'), b = col('--s1'), g = col('--muted'), m = Math.max(0.24, u.pp, c.pp) * 0.56; // L scaled so that Ltr = 1 in both
      const gS = K.stack(ctx, { x: 104, y: 34, w: cv.w - 118, h: cv.h - 74 }, { xlim: [0, 1], gap: 20, fs: 19, xticks: [[0, '0'], [P.d, 'DT_s'], [0.5, 'T_s/2'], [1, 'T_s']], rows: [
        { lab: 'i_1', color: a, h: 1.2, ylim: [-m, m], s: [{ x: u.x, y: u.i1, color: g, dash: [8, 6], width: 2.6 }, { x: c.x, y: c.i1, color: a, width: 4 }] }, { lab: 'i_2', color: b, h: 1.2, ylim: [-m, m], s: [{ x: u.x, y: u.i2, color: g, dash: [8, 6], width: 2.6 }, { x: c.x, y: c.i2, color: b, width: 4 }] },
        { lab: 'i_1 + i_2', ylim: [-m, m], s: [{ x: u.x, y: u.sum, color: g, dash: [8, 6], width: 5 }, { x: c.x, y: c.sum, width: 3 }] }] });
      ctx.font = '600 18px ' + K.font; ctx.fillStyle = g; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText('AC part of the currents. Dashed: uncoupled, same transient inductance', cv.w - 14, 15);
      const q = c.pp / u.pp; ro.a(f2(Lss(P.d, P.k, P.s))); ro.t(f2(Ltr(P.k, P.s))); ro.r(f2(q) + ' ×', q < 0.99 ? 'good' : q > 1.01 ? 'warn' : ''); ro.q(f2(c.pps / u.pps) + ' ×');
      return gS;
    },
    over: ({ ctx, g, tau }) => K.cursor(ctx, g, tau), live: 9,
  });

  // current sharing and residual ripple with mismatched phases: 2-phase buck, 12 V, 500 kHz, 1 µH, 40 A
  SIMS.ilbal = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 560, ctl: [{ id: 'e', label: 'Duty error between the phases', min: 0, max: 0.5, step: 0.05, value: 0.2, fmt: (v) => v.toFixed(2) + ' %' }, { id: 'l', label: 'Inductance mismatch', min: 0, max: 30, step: 1, value: 0, fmt: (v) => v + ' %' }, { id: 'r', label: 'Series resistance of a phase', min: 5, max: 40, step: 1, value: 10, fmt: (v) => v + ' mΩ' }],
    ro: [{ id: 'd', label: 'Difference I<sub>1</sub> − I<sub>2</sub>' }, { id: 's', label: 'Ripple of the sum' }, { id: 'i', label: 'Phase currents', wide: 1 }], text: 'Buck, 2 phases, 12 V, D = 0.5, 1 µH, 500 kHz, 40 A.', steps: [{ e: 0, l: 0, r: 10 }, { e: 0.2, l: 0, r: 10 }, { e: 0.2, l: 20, r: 10 }],
    draw({ ctx, cv, P, ro }) {
      const V = 12, dI = ((P.e / 100) * V) / (P.r / 1000), r1 = (V * 0.25) / 0.5, L2 = 1 + P.l / 100, y1 = X.map((x) => 20 + dI / 2 + r1 * tri(x * 2, 0.5)), y2 = X.map((x) => 20 - dI / 2 + (r1 / L2) * tri(x * 2 - 0.5, 0.5)), S = y1.map((v, i) => v + y2[i]), pp = Math.max(...S) - Math.min(...S);
      const gS = K.stack(ctx, { x: 100, y: 34, w: cv.w - 114, h: cv.h - 74 }, { xlim: [0, 1], gap: 46, fs: 19, labx: 56, xticks: [[0, '0'], [0.5, 'T_s'], [1, '2T_s']], rows: [{ lab: '', h: 1.7, ylim: [8, 32], yticks: [10, 15, 20, 25, 30].map((v) => [v, v + '', 1]), s: [{ x: X, y: y1, color: col('--accent'), width: 3.4 }, { x: X, y: y2, color: col('--s1'), width: 3.4 }] }, { lab: '', ylim: [36, 44], yticks: [[38, '38', 1], [40, '40', 1], [42, '42', 1]], s: [{ x: X, y: S, width: 3.8 }] }] });
      ctx.font = '700 20px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('phase currents, A', 100, 16); ctx.fillText('sum, A', 100, 34 + ((cv.h - 74 - 46) * 1.7) / 2.7 + 24);
      ro.d(dI.toFixed(1) + ' A', dI > 2 ? 'warn' : ''); ro.s(pp.toFixed(1) + ' A', pp > 0.3 ? 'warn' : 'good'); ro.i((20 + dI / 2).toFixed(1) + ' A and ' + (20 - dI / 2).toFixed(1) + ' A');
      return gS;
    },
    over: ({ ctx, g, tau }) => K.cursor(ctx, g, tau), live: 9,
  });

  // stored energy of N phases with the same L in each phase
  SIMS.ilen = function (host, cfg) {
    const cv = K.canvas(cfg.w || 700, cfg.h || 480); host.append(cv.el);
    function paint() { cv.clear(); K.bars(cv.ctx, { x: 70, y: 44, w: cv.w - 84, h: cv.h - 84 }, { n: 4, ylim: [0, 1.1], yticks: [0, 0.25, 0.5, 0.75, 1], labels: ['N = 1', 'N = 2', 'N = 3', 'N = 4'], top: ['1', '1/2', '1/3', '1/4'], maxBar: 90, stack: [{ values: [1, 1 / 2, 1 / 3, 1 / 4], color: (i) => col(i ? '--accent' : '--muted') }], title: 'total stored energy, relative to one stage' }); }
    K.onTheme(paint); paint(); return {};
  };
})();
