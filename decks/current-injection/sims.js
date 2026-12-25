/* Current-injection converters: circuits, mode explorers and labs.
   Phase voltages v_a, v_b, v_c = V·cos(θ − k·120°), V = 311 V (220 V rms, 50 Hz). T, M, B = highest, middle, lowest phase voltage of the instant.
   Conductance of the target currents: G = 2P/(3V²), i_x = G·v_x. Averages over one switching period unless a slide shows the switching itself. */
(function () {
  'use strict';
  const { h } = K, PI = Math.PI, V = 311, P0 = 10000, GC = (2 * P0) / (3 * V * V), IP = GC * V, col = (n) => K.css(n), RAD = PI / 180;
  const NM = ['a', 'b', 'c'], PC = ['--s2', '--s3', '--s1'], LY = [170, 240, 310];
  const v3 = (th) => [0, 1, 2].map((k) => Math.cos(th - (2 * PI * k) / 3)); // in units of V
  const order = (v) => [0, 1, 2].sort((a, b) => v[b] - v[a]); // [T, M, B]
  const tmb = (th) => { const v = v3(th), o = order(v); return [v[o[0]], v[o[1]], v[o[2]]]; };
  const rms = (y) => Math.sqrt(y.reduce((s, q) => s + q * q, 0) / y.length);
  const fund = (y) => { let a = 0, b = 0; const n = y.length; y.forEach((q, i) => { const w = (2 * PI * (i + 0.5)) / n; a += q * Math.cos(w); b += q * Math.sin(w); }); return (2 * Math.hypot(a, b)) / n; };
  const thd = (y) => { const f = fund(y), r = rms(y), m = y.reduce((s, q) => s + q, 0) / y.length; return Math.sqrt(Math.max(0, r * r - m * m - (f * f) / 2)) / (f / Math.SQRT2); };
  const NX = 1440, DEG = Array.from({ length: NX }, (_, i) => ((i + 0.5) * 360) / NX), TH = DEG.map((d) => d * RAD), SEC = [0, 60, 120, 180, 240, 300, 360];
  const DT = SEC.map((d) => [d, d < 360 ? d + '°' : '']);

  // grid current of phase a with a bridge and a middle-phase injector. load: 'P' constant power, 'I' constant current, 'R' resistor. k = share of the full injection
  const LOAD = { P: (u) => P0 / u, I: () => P0 / (1.65399 * V), R: (u) => (u * P0) / (2.74049 * V * V) };
  function inject(th, load, k) {
    const v = v3(th), [T, M, B] = order(v), u = (v[T] - v[B]) * V, il = LOAD[load](u), iy = -k * GC * V * v[M], d = (v[M] - v[B]) / (v[T] - v[B]), i = [0, 0, 0];
    i[T] = il + d * iy; i[M] = -iy; i[B] = -il + (1 - d) * iy;
    return { i, il, iy, d, T, M, B, u, p: u * il };
  }
  // third-harmonic injection, equal share in every phase. A in units of I_o, ph = phase in degrees of 3θ
  const third = (th, A, ph) => { const o = order(v3(th)), ih = A * Math.cos(3 * th - (ph || 0) * RAD); return { ih, ia: o[0] === 0 ? 1 + ih / 3 : o[2] === 0 ? -1 + ih / 3 : (-2 / 3) * ih }; };
  // SWISS rectifier / its inverse: share of time in which T and B are connected to the current I. m = Vo/(1.5·V)
  const swiss = (th, m) => { const [t, , b] = tmb(th); return { dp: m * t, dm: -m * b }; };
  // diode rectifier with ac inductors L, dc capacitor C and resistor R, solved in time until steady state; returns the last period
  function rectifier(L, C, R) {
    const n = 4096, dt = 0.02 / n, per = Math.ceil(Math.min(14, 8 + (3 * R * C) / 0.02)); let i = [0, 0, 0], vc = 520, on = [0, 0, 0]; const ia = [], uc = [];
    for (let s = 0; s < per * n; s++) {
      const v = v3((2 * PI * (s + 0.5)) / n).map((q) => q * V); let c = [0, 1, 2].filter((k) => on[k]), vn;
      if (c.length >= 2) { vn = c.reduce((a, k) => a + v[k] - (on[k] > 0 ? vc : 0), 0) / c.length; for (const k of [0, 1, 2]) if (!on[k]) { if (v[k] - vn > vc) on[k] = 1; else if (v[k] - vn < 0) on[k] = -1; } }
      else { on = [0, 0, 0]; i = [0, 0, 0]; const o = order(v); if (v[o[0]] - v[o[2]] > vc) { on[o[0]] = 1; on[o[2]] = -1; } }
      c = [0, 1, 2].filter((k) => on[k]);
      if (c.length >= 2) { vn = c.reduce((a, k) => a + v[k] - (on[k] > 0 ? vc : 0), 0) / c.length; for (const k of c) { i[k] += (dt / L) * (v[k] - (on[k] > 0 ? vc : 0) - vn); if (i[k] * on[k] <= 0) { i[k] = 0; on[k] = 0; } } }
      c = [0, 1, 2].filter((k) => on[k]);
      if (c.length < 2) { i = [0, 0, 0]; on = [0, 0, 0]; } else { const e = (i[0] + i[1] + i[2]) / c.length; c.forEach((k) => { i[k] -= e; }); }
      vc += (dt / C) * (Math.max(0, i[0]) + Math.max(0, i[1]) + Math.max(0, i[2]) - vc / R);
      if (s >= (per - 1) * n) { ia.push(i[0]); uc.push(vc); }
    }
    return { ia, uc };
  }
  /* duties of the regulation stages. type: bkC, bk, bst, bbC, bb; Vd = dc voltage, t = v_TM, b = v_MB (volts) */
  function duty(type, Vd, t, b) {
    if (type === 'bkC') return { s: [t / (Vd / 2), b / (Vd / 2)], p: [0, 0], ok: Math.max(t, b) <= Vd / 2 + 1e-6 };
    if (type === 'bk') return { s: [t / Vd, b / Vd], p: [0, 0], ok: t + b <= Vd + 1e-6 };
    if (type === 'bbC') { const f = (v) => [Math.min(1, v / (Vd / 2)), Math.max(0, 1 - Vd / 2 / Math.max(v, 1e-6))], x = f(t), y = f(b); return { s: [x[0], y[0]], p: [x[1], y[1]], ok: true }; }
    if (type === 'bb') { const u = Math.max(Vd, t + b), D = Math.max(0, 1 - Vd / (t + b)); return { s: [t / u, b / u], p: [D, D], ok: true }; }
    return null; // boost: see below, its duties follow from the currents
  }
  window.CIB = { V, GC, IP, v3, tmb, inject, third, swiss, rectifier, duty, thd, rms, fund, TH };

  document.head.append(h('style', null, '.sch .dev.ideal.csw .gate{stroke:var(--on)}.sch .rl{font:700 20px var(--font);fill:var(--ink)}.sch .inj{font:700 17px var(--font);fill:var(--s3)}.sch .no{font:700 20px var(--font);fill:var(--bad)}'
    + '.lab-side .sch .lbl{font-size:21px}.lab-side .sch .inj{font-size:21px}.fam{border-collapse:collapse;width:100%;font-size:24px;line-height:1.22;color:var(--ink2)}.fam th{font:700 20px/1.2 var(--font);color:var(--muted);text-align:left;padding:6px 10px;border-bottom:2px solid var(--line)}.fam td{border:1px solid var(--line);padding:17px 12px;vertical-align:middle}.fam td.hd{font-weight:700;color:var(--ink)}.fam td.hd small{display:block;font-weight:400;color:var(--muted);font-size:17px}'
    + '.fam td.go{cursor:pointer}.fam td.go b{color:var(--ink)}.fam td.na{color:var(--bad)}.fam td.cur{background:color-mix(in srgb,var(--accent) 11%,transparent);box-shadow:inset 0 0 0 2px var(--accent)}.famcap{font-size:24px;line-height:1.32;color:var(--ink2);min-height:3.9em}.famcap b{color:var(--ink)}'));

  // ====================================================================  circuits
  const HL = (o) => Object.assign({ rot: -90, len: 90 }, o), cat = (...a) => [].concat(...a);
  const gridP = () => NM.map((n, k) => ['S', 'v' + n, 90, LY[k], { rot: -90, len: 60, lab: '' }]);
  const gridW = () => cat([[[40, 170], [40, 310]]], NM.map((n, k) => [[40, LY[k]], 'v' + n + '.a']));
  const gridT = (x) => cat([[24, 246, 'n']], NM.map((n, k) => [x || 138, LY[k] - 10, 'v_' + n]));
  // diode bridge, columns X, rails y = 60 and 420
  const brP = (X) => cat(...NM.map((n, k) => [['d', 'P' + n, X[k], 112, { len: 80, lab: '' }], ['d', 'N' + n, X[k], 368, { len: 80, lab: '' }]]));
  const brW = (X) => cat(...NM.map((n, k) => [[[X[k], 60], 'P' + n + '.a'], ['P' + n + '.b', 'N' + n + '.a'], ['N' + n + '.b', [X[k], 420]]]));
  const brD = (X) => cat(...NM.map((n, k) => (k ? [[X[k], LY[k]], [X[k], 60], [X[k], 420]] : [[X[k], LY[k]]])));
  const up = (k, X, L) => cat([[40, 240], [40, LY[k]], 'v' + NM[k]], L ? ['L' + NM[k]] : [], [[X[k], LY[k]], 'P' + NM[k], [X[k], 60]]);
  const dn = (k, X, L) => cat([[X[k], 420], 'N' + NM[k], [X[k], LY[k]]], L ? ['L' + NM[k]] : [], ['v' + NM[k], [40, LY[k]], [40, 240]]);
  const SEQ = [[0, 1, 2], [1, 0, 2], [1, 2, 0], [2, 1, 0], [2, 0, 1], [0, 2, 1]]; // T, M, B in the six 60° sectors that start at θ = 0

  // ---- plain bridge
  const X6 = [220, 300, 380];
  CIRCS.br6 = {
    title: 'Three-phase diode bridge with a smooth load current', vb: '4 26 590 430',
    parts: cat(gridP(), brP(X6), [['I', 'I_o', 520, 240, {}]]),
    wires: cat(gridW(), brW(X6), NM.map((n, k) => ['v' + n + '.b', [X6[k], LY[k]]]), [[[X6[0], 60], [520, 60], 'I_o.a'], ['I_o.b', [520, 420], [X6[0], 420]]]),
    dots: cat(brD(X6), [[40, 240]]), labels: gridT(),
    states: Object.fromEntries(SEQ.map(([T, M, B], i) => ['s' + i, { flow: [{ p: cat(up(T, X6), [[520, 60], 'I_o', [520, 420]], dn(B, X6)) }], dim: ['v' + NM[M], 'P' + NM[M], 'N' + NM[M]], txt: [[455, 48, NM[T] + ' = T', { cls: 'vtxt' }], [455, 446, NM[B] + ' = B', { cls: 'vtxt' }], [440, 246, NM[M] + ' = M: idle', { cls: 'vtxt' }]] }])),
  };
  // ---- the same with L, C, R
  CIRCS.brc = {
    title: 'Diode rectifier with ac inductors and a dc capacitor', vb: '4 26 660 430',
    parts: cat(gridP(), NM.map((n, k) => ['L', 'L' + n, 190, LY[k], HL({ len: 80, lab: k ? '' : 'L' })]), brP([280, 350, 420]), [['C', 'C', 510, 240, {}], ['R', 'R', 600, 240, {}]]),
    wires: cat(gridW(), brW([280, 350, 420]), NM.map((n, k) => ['v' + n + '.b', 'L' + n + '.a']), NM.map((n, k) => ['L' + n + '.b', [[280, 350, 420][k], LY[k]]]), [[[280, 60], [600, 60], 'R.a'], ['R.b', [600, 420], [280, 420]], [[510, 60], 'C.a'], ['C.b', [510, 420]]]),
    dots: cat(brD([280, 350, 420]), [[40, 240], [510, 60], [510, 420]]), labels: gridT(136), states: { x: {} },
  };
  // ---- one-line diagram of the parallel filter
  CIRCS.apf = {
    title: 'Parallel active filter, one line per three phases', vb: '10 40 650 410',
    parts: [['S', 'grid', 70, 130, { rot: -90, len: 60, lab: 'grid' }], ['L', 'L_s', 170, 130, HL({ len: 80 })], ['box', 'load', 560, 130, { w: 170, h: 110, lab: 'diode bridge\nload' }], ['L', 'L_f', 320, 230, { len: 100 }], ['box', 'conv', 320, 375, { w: 260, h: 110, lab: 'PWM converter\n6 fast switches, C_{dc}' }]],
    wires: [[[30, 130], 'grid.a'], ['grid.b', 'L_s.a'], ['L_s.b', [475, 130]], [[320, 130], 'L_f.a'], ['L_f.b', [320, 320]]], dots: [[320, 130]],
    labels: [[258, 112, 'i_S →', {}], [404, 112, 'i_L →', {}], [306, 180, 'i_C', { an: 'end', cls: 'inj' }]],
    states: { x: { flow: [{ p: [[100, 130], 'L_s', [320, 130]] }, { p: [[320, 130], [475, 130]], c: 2 }, { p: [[320, 320], 'L_f', [320, 130]], c: 3 }] } },
  };
  // ---- principle of third-harmonic injection
  const XH = [350, 420, 490], XI = [150, 210, 270];
  CIRCS.h3 = {
    title: 'Third-harmonic injection, equal share for every phase', vb: '4 26 760 566',
    parts: cat(gridP(), brP(XH), [['I', 'i_h1', 590, 150, { lab: 'i_h' }], ['I', 'i_h2', 590, 330, { lab: 'i_h', rot: 180 }], ['I', 'I_o', 700, 240, {}]], NM.map((n, k) => ['I', 'j' + n, XI[k], 490, { rot: 180, len: 90, lab: '' }])),
    wires: cat(gridW(), brW(XH), NM.map((n, k) => ['v' + n + '.b', [XH[k], LY[k]]]), NM.map((n, k) => ['j' + n + '.b', [XI[k], LY[k]]]), [[[150, 535], 'ja.a'], [[210, 535], 'jb.a'], [[270, 535], 'jc.a'], [[150, 535], [270, 535]], [[210, 535], [210, 570], [540, 570], [540, 240], [590, 240]],
      [[350, 60], [700, 60], 'I_o.a'], ['I_o.b', [700, 420], [350, 420]], [[590, 60], 'i_h1.a'], ['i_h1.b', 'i_h2.b'], ['i_h2.a', [590, 420]]]),
    dots: cat(brD(XH), [[40, 240], [590, 60], [590, 420], [590, 240], [210, 535]], NM.map((n, k) => [XI[k], LY[k]])),
    labels: cat(gridT(118), [[298, 498, '⅔ i_h each', { an: 'start', cls: 'inj' }], [520, 232, '2i_h', { an: 'end', cls: 'inj' }]]),
    states: { x: { flow: [{ p: [[590, 60], 'i_h1', [590, 240]], c: 3, arrow: false }, { p: [[590, 420], 'i_h2', [590, 240]], c: 3, arrow: false }, { p: [[590, 240], [540, 240], [540, 570], [210, 570], [210, 535]], c: 3 }] } },
  };
  // ---- Minnesota rectifier
  const XN = [110, 180, 250];
  const mnT = (T) => [[40, LY[T]], [XN[T], LY[T]], 'P' + NM[T], [XN[T], 60], 'L_1', [560, 60]], mnB = (B) => ['L_2', [XN[B], 420], 'N' + NM[B], [XN[B], LY[B]], [40, LY[B]]];
  const zz = { p: [[560, 240], [405, 240]], c: 3 }, zb = { p: [[315, 240], [40, 240]], c: 3 }, zA = { p: [[315, 170], [110, 170]], c: 3 }, zC = { p: [[315, 310], [250, 310]], c: 3 };
  CIRCS.mn = {
    title: 'Minnesota rectifier', vb: '0 14 870 440',
    parts: cat(brP(XN), [['box', 'zz', 360, 240, { w: 90, h: 180, lab: 'zig-zag\ntrans-\nformer' }], ['L', 'L_1', 450, 60, HL({ len: 100 })], ['L', 'L_2', 450, 420, HL({ len: 100, side: 'bottom' })], ['sw', 'Q1', 560, 150, {}], ['sw', 'Q2', 560, 330, {}], ['d', 'D1', 660, 60, { rot: 90, len: 80 }], ['d', 'D2', 660, 420, { rot: -90, len: 80, side: 'bottom' }], ['C', 'C1', 750, 150, {}], ['C', 'C2', 750, 330, {}]]),
    wires: cat(brW(XN), NM.map((n, k) => [[40, LY[k]], [315, LY[k]]]), [[[XN[0], 60], 'L_1.a'], ['L_1.b', 'D1.b'], ['D1.a', [820, 60]], [[XN[0], 420], 'L_2.a'], ['L_2.b', 'D2.a'], ['D2.b', [820, 420]], [[405, 240], [750, 240]], [[560, 60], 'Q1.a'], ['Q1.b', 'Q2.a'], ['Q2.b', [560, 420]], [[750, 60], 'C1.a'], ['C1.b', 'C2.a'], ['C2.b', [750, 420]]]),
    dots: cat(brD(XN), [[560, 60], [560, 240], [560, 420], [750, 60], [750, 240], [750, 420]]),
    terms: cat(NM.map((n, k) => [40, LY[k], n, 'left']), [[820, 60, '+', 'right'], [820, 420, '−', 'right']]), labels: [[826, 246, 'V_o', {}], [480, 228, '← 3i_y', { cls: 'inj' }], [540, 262, 'O', { an: 'end' }]],
    states: {
      on: { on: ['Q1', 'Q2'], flow: [{ p: cat(mnT(0), ['Q1', 'Q2', [560, 420]], mnB(2)) }, zz, zb, zA, zC] },
      off: { flow: [{ p: cat(mnT(0), ['D1', [750, 60], 'C1', 'C2', [750, 420], 'D2', [560, 420]], mnB(2)) }, zz, zb, zA, zC] },
      up: { on: ['Q1'], flow: [{ p: cat(mnT(0), ['Q1', [560, 240], [750, 240], 'C2', [750, 420], 'D2', [560, 420]], mnB(2)) }, zz, zb, zA, zC] },
    },
  };
  const ZX = [110, 270, 430], leg = (k) => ((k - 1) % 3) + 1;
  CIRCS.zig = {
    title: 'Zig-zag windings', vb: '6 26 560 430',
    parts: cat(...[1, 2, 3].map((k) => [['L', 'U' + k, ZX[k - 1], 140, { lab: 'leg ' + leg(k), len: 110 }], ['L', 'W' + k, ZX[k - 1], 280, { lab: 'leg ' + leg(k + 1), len: 110 }]])),
    wires: cat(...[1, 2, 3].map((k) => [[[ZX[k - 1], 60], 'U' + k + '.a'], ['U' + k + '.b', 'W' + k + '.a'], ['W' + k + '.b', [ZX[k - 1], 380]]]), [[[110, 380], [430, 380], [500, 380]]]), dots: [[270, 380], [430, 380]],
    terms: cat(NM.map((n, k) => [ZX[k], 60, n, 'top']), [[500, 380, 'O', 'right']]), labels: cat(...ZX.map((x) => [[x - 18, 112, '●', { cls: 'vtxt' }], [x - 18, 326, '●', { cls: 'vtxt' }]]), ZX.map((x) => [x - 14, 212, 'i_y', { an: 'end', cls: 'inj' }]), [[466, 410, '3i_y', { cls: 'inj' }]]),
    states: { x: { flow: [1, 2, 3].map((k) => ({ p: [[500, 380], [ZX[k - 1], 380], 'W' + k, 'U' + k, [ZX[k - 1], 60]], c: 3, arrow: k === 1 })) } },
  };
  // ---- Korea rectifier: selectors to a line-commutated middle rail Y, half bridge with one inductor
  const XK = [210, 280, 350], sel = (x, l) => NM.map((n, k) => ['sw', 'S_' + n, x, LY[k], { rot: -90, len: 80, sym: 'ideal', lab: l === '' ? '' : 'S_' + n }]);
  const kMain = { p: cat(up(0, XK), [[840, 60], 'load', [840, 420]], dn(2, XK)) }, kIn = [[700, 240], 'L', [510, 240], 'S_b', 'vb', [40, 240]];
  CIRCS.kor = {
    title: 'Korea rectifier', vb: '4 26 930 430',
    parts: cat(gridP(), brP(XK), sel(440), [['L', 'L', 600, 240, HL()], ['sw', 'Q1', 700, 150, {}], ['sw', 'Q2', 700, 330, {}], ['I', 'load', 840, 240, { lab: 'P = const' }]]),
    wires: cat(gridW(), brW(XK), NM.map((n, k) => ['v' + n + '.b', 'S_' + n + '.a']), NM.map((n, k) => ['S_' + n + '.b', [510, LY[k]]]), [[[510, 170], [510, 310]], [[510, 240], 'L.a'], ['L.b', [700, 240]], [[210, 60], [840, 60], 'load.a'], ['load.b', [840, 420], [210, 420]], [[700, 60], 'Q1.a'], ['Q1.b', 'Q2.a'], ['Q2.b', [700, 420]]]),
    dots: cat(brD(XK), [[40, 240], [510, 240], [700, 240], [700, 60], [700, 420]]), labels: cat(gridT(), [[526, 268, 'Y', { an: 'start' }]]),
    states: { q1: { on: ['S_b', 'Q1'], flow: [kMain, { p: cat([[700, 60], 'Q1'], kIn), c: 3 }] }, q2: { on: ['S_b', 'Q2'], flow: [kMain, { p: cat([[700, 420], 'Q2'], kIn), c: 3 }] } },
  };
  // ---- Vienna rectifier
  const XV = [280, 350, 420];
  CIRCS.vie = {
    title: 'Vienna rectifier', vb: '4 26 870 430',
    parts: cat(gridP(), NM.map((n, k) => ['L', 'L' + n, 195, LY[k], HL({ len: 80, lab: k ? '' : 'L' })]), brP(XV), sel(520), [['C', 'C_1', 690, 150, {}], ['C', 'C_2', 690, 330, {}], ['R', 'load', 800, 240, {}]]),
    wires: cat(gridW(), brW(XV), NM.map((n, k) => ['v' + n + '.b', 'L' + n + '.a']), NM.map((n) => ['L' + n + '.b', 'S_' + n + '.a']), NM.map((n, k) => ['S_' + n + '.b', [590, LY[k]]]), [[[590, 170], [590, 310]], [[590, 240], [690, 240]], [[280, 60], [800, 60], 'load.a'], ['load.b', [800, 420], [280, 420]], [[690, 60], 'C_1.a'], ['C_1.b', 'C_2.a'], ['C_2.b', [690, 420]]]),
    dots: cat(brD(XV), [[40, 240], [590, 240], [690, 240], [690, 60], [690, 420]]), labels: cat(gridT(136), [[708, 246, 'M', { an: 'start' }]]),
    states: Object.fromEntries(['111', '011', '010', '000'].map((q) => ['v' + q, { on: NM.filter((n, k) => q[k] === '1').map((n) => 'S_' + n), flow: NM.map((n, k) => {
      const toM = cat([[40, 240], [40, LY[k]], 'v' + n, 'L' + n, 'S_' + n, [590, LY[k]], [590, 240], [690, 240]]), S = q[k] === '1';
      return { c: k === 1 ? 3 : k + 1 > 2 ? 2 : 1, p: S ? (k ? toM.slice().reverse() : toM) : k ? cat([[690, 420]], dn(k, XV, 1)) : cat(up(0, XV, 1), [[690, 60]]) };
    }) }])),
  };
  // ---- SWISS rectifier
  const XS = [200, 270, 340], sT = [[540, 60], 'L_1', [780, 60], [860, 60], 'R', [860, 420], [780, 420], 'L_2', [610, 420]];
  CIRCS.sws = {
    title: 'SWISS rectifier', vb: '4 6 930 476',
    parts: cat(gridP(), brP(XS), [['sw', 'QP', 450, 60, { rot: -90, len: 90, lab: 'Q_P' }], ['sw', 'QN', 450, 420, { rot: 90, len: 90, side: 'bottom', lab: 'Q_N' }]], sel(450), [['d', 'DP', 610, 150, { lab: 'D_P' }], ['d', 'DN', 610, 330, { lab: 'D_N' }], ['L', 'L_1', 700, 60, HL()], ['L', 'L_2', 700, 420, HL({ side: 'bottom' })], ['C', 'C', 780, 240, {}], ['R', 'R', 860, 240, {}]]),
    wires: cat(gridW(), brW(XS), NM.map((n) => ['v' + n + '.b', 'S_' + n + '.a']), NM.map((n, k) => ['S_' + n + '.b', [540, LY[k]]]), [[[540, 170], [540, 310]], [[540, 240], [610, 240]], [[200, 60], 'QP.a'], ['QP.b', 'L_1.a'], ['L_1.b', [860, 60], 'R.a'], ['R.b', [860, 420], 'L_2.b'], ['L_2.a', 'QN.a'], ['QN.b', [200, 420]], [[610, 60], 'DP.a'], ['DP.b', 'DN.a'], ['DN.b', [610, 420]], [[780, 60], 'C.a'], ['C.b', [780, 420]]]),
    dots: cat(brD(XS), [[40, 240], [540, 240], [610, 240], [610, 60], [610, 420], [780, 60], [780, 420]]), labels: cat(gridT(), [[626, 246, 'Y', { an: 'start' }]]),
    states: {
      k1: { on: ['QP', 'QN', 'S_b'], flow: [{ p: cat(up(0, XS), ['QP'], sT, ['QN'], dn(2, XS)) }] },
      k3: { on: ['QP', 'S_b'], flow: [{ p: cat(up(0, XS), ['QP'], sT, ['DN', [610, 240]]) }, { p: [[610, 240], [540, 240], 'S_b', 'vb', [40, 240]], c: 3 }] },
      k2: { on: ['QN', 'S_b'], flow: [{ p: [[40, 240], 'vb', 'S_b', [540, 240], [610, 240]], c: 3 }, { p: cat([[610, 240], 'DP', [610, 60]], sT.slice(1), ['QN'], dn(2, XS)) }] },
      k4: { on: ['S_b'], flow: [{ p: cat([[610, 240], 'DP', [610, 60]], sT.slice(1), ['DN', [610, 240]]) }] },
    },
  };
  // ---- H5
  const hg = ['L1', [560, 190], 'v_g', [560, 290]], h0 = ['V_dc', [60, 60], 'Q5'];
  CIRCS.h5 = {
    title: 'H5 inverter', vb: '-24 6 740 540',
    parts: [['V', 'V_dc', 60, 240, { side: 'left', dx: 4, pol: 1 }], ['sw', 'Q5', 150, 60, { rot: -90, len: 90 }], ['sw', 'Q1', 250, 125, { len: 110 }], ['sw', 'Q2', 250, 355, { len: 110 }], ['sw', 'Q3', 370, 125, { len: 110 }], ['sw', 'Q4', 370, 355, { len: 110 }], ['L', 'L1', 480, 190, HL({ len: 90 })], ['S', 'v_g', 560, 240, { len: 100 }], ['C', 'C_p', 60, 475, { len: 70, side: 'right' }]],
    wires: [['V_dc.a', [60, 60], 'Q5.a'], ['Q5.b', [370, 60], 'Q3.a'], [[250, 60], 'Q1.a'], ['Q1.b', 'Q2.a'], ['Q3.b', 'Q4.a'], ['Q2.b', [250, 420]], ['Q4.b', [370, 420], [60, 420]], ['V_dc.b', 'C_p.a'], [[250, 190], 'L1.a'], ['L1.b', 'v_g.a'], ['v_g.b', [370, 290]], ['C_p.b', [60, 525], [640, 525], [640, 290], [560, 290]]],
    dots: [[250, 60], [250, 190], [370, 290], [250, 420], [60, 420], [560, 290]], labels: [[234, 212, 'A', { an: 'end' }], [388, 316, 'N', { an: 'start' }], [350, 514, 'earth: the grid neutral is earthed, C_p is the capacitance of the panel', { cls: 'capv' }]],
    states: {
      pA: { on: ['Q5', 'Q1', 'Q4'], flow: [cat(h0, [[250, 60], 'Q1', [250, 190]], hg, [[370, 290], 'Q4', [370, 420], [60, 420], 'V_dc.b'])] },
      pF: { on: ['Q1'], flow: [cat([[250, 190]], hg, [[370, 290], 'Q3:d', [370, 60], [250, 60], 'Q1', [250, 190]])] },
      nA: { on: ['Q5', 'Q3', 'Q2'], flow: [cat(h0, [[370, 60], 'Q3', [370, 290], [560, 290], 'v_g', [560, 190], 'L1', [250, 190], 'Q2', [250, 420], [60, 420], 'V_dc.b'])] },
      nF: { on: ['Q3'], flow: [[[370, 60], 'Q3', [370, 290], [560, 290], 'v_g', [560, 190], 'L1', [250, 190], 'Q1:d', [250, 60], [370, 60]]] },
    },
  };

  // ---- building blocks of the family: regulation-and-injection stages with outputs T, M, B at x = R.x, and unfolders that start there
  const Vd = ['V', 'V_dc', 60, 240, { side: 'left', dx: 4, pol: 1 }], ser = (id, x) => ['sw', id, x, 60, { rot: -90, len: 90 }], serB = (id, x) => ['sw', id, x, 420, { rot: 90, len: 90, side: 'bottom' }], l1 = (x) => ['L', 'L1', x, 60, HL()], l2 = (x) => ['L', 'L2', x, 420, HL({ side: 'bottom' })];
  const col2 = (x, a, b) => [[[x, 60], a + '.a'], [a + '.b', b + '.a'], [b + '.b', [x, 420]]], caps = [['C', 'C1', 140, 150, {}], ['C', 'C2', 140, 330, {}]], capW = [[[140, 60], 'C1.a'], ['C1.b', 'C2.a'], ['C2.b', [140, 420]]];
  const src = ['V_dc', [60, 60]], snk = [[60, 420], 'V_dc.b'], colD = (x) => [[x, 60], [x, 240], [x, 420]];
  const RCI = {
    st1: { x: 480, parts: [Vd, ser('Q1', 170), ['d', 'D1', 260, 150, {}], ['d', 'D2', 260, 330, {}], serB('Q2', 170), l1(370), l2(370)], wires: cat([['V_dc.a', [60, 60], 'Q1.a'], ['Q1.b', 'L1.a'], ['L1.b', [480, 60]], ['V_dc.b', [60, 420], 'Q2.b'], ['Q2.a', 'L2.a'], ['L2.b', [480, 420]], [[260, 240], [480, 240]]], col2(260, 'D1', 'D2')), dots: colD(260) },
    bkC: { x: 500, parts: cat([Vd], caps, [ser('Q1', 220), ['d', 'D1', 300, 150, {}], ['d', 'D2', 300, 330, {}], serB('Q2', 220), l1(400), l2(400)]), wires: cat([['V_dc.a', [60, 60], 'Q1.a'], ['Q1.b', 'L1.a'], ['L1.b', [500, 60]], ['V_dc.b', [60, 420], 'Q2.b'], ['Q2.a', 'L2.a'], ['L2.b', [500, 420]], [[140, 240], [500, 240]]], capW, col2(300, 'D1', 'D2')), dots: cat(colD(140), colD(300)),
      pos: [[140, 240], 'C1', [140, 60], 'Q1', 'L1'], ret: [[140, 240]], up: cat(src, ['Q1', 'L1']), dn: cat(['L2', 'Q2'], snk), on1: ['Q1'], on3: ['Q1', 'Q2'] },
    st3: { x: 480, parts: [Vd, ser('Q1', 170), ['sw', 'Q2', 260, 150, {}], ['sw', 'Q3', 260, 330, {}], serB('Q4', 170), l1(370), l2(370)], wires: cat([['V_dc.a', [60, 60], 'Q1.a'], ['Q1.b', 'L1.a'], ['L1.b', [480, 60]], ['V_dc.b', [60, 420], 'Q4.b'], ['Q4.a', 'L2.a'], ['L2.b', [480, 420]], [[260, 240], [480, 240]]], col2(260, 'Q2', 'Q3')), dots: colD(260) },
    bk: { x: 480, parts: [Vd, ser('Q1', 170), ['sw', 'Q2', 260, 150, {}], ['sw', 'Q3', 260, 330, {}], l1(370), l2(370)], wires: cat([['V_dc.a', [60, 60], 'Q1.a'], ['Q1.b', 'L1.a'], ['L1.b', [480, 60]], ['V_dc.b', [60, 420], 'L2.a'], ['L2.b', [480, 420]], [[260, 240], [480, 240]]], col2(260, 'Q2', 'Q3')), dots: colD(260),
      pos: cat(src, ['Q1', 'L1']), ret: cat([[260, 240], 'Q3', [260, 420]], snk), up: cat(src, ['Q1', 'L1']), dn: cat(['L2'], snk), on1: ['Q1', 'Q3'], on3: ['Q1', 'Q3'], mid: [[260, 240], 'Q3', [260, 420]] },
    bst: { x: 450, parts: [Vd, l1(150), l2(150), ['sw', 'Q1', 250, 150, {}], ['sw', 'Q2', 250, 330, {}], ['d', 'D1', 350, 60, { rot: 90, len: 90 }], ['d', 'D2', 350, 420, { rot: -90, len: 90, side: 'bottom' }]], wires: cat([['V_dc.a', [60, 60], 'L1.a'], ['L1.b', 'D1.b'], ['D1.a', [450, 60]], ['V_dc.b', [60, 420], 'L2.a'], ['L2.b', 'D2.a'], ['D2.b', [450, 420]], [[250, 240], [450, 240]]], col2(250, 'Q1', 'Q2')), dots: colD(250), up: cat(src, ['L1', 'D1']), dn: cat(['D2', 'L2'], snk), on3: [] },
    bbC: { x: 690, parts: cat([Vd], caps, [ser('T1', 220), ['d', 'D1', 300, 150, {}], ['d', 'D2', 300, 330, {}], serB('T2', 220), l1(400), l2(400), ['sw', 'T3', 500, 150, {}], ['sw', 'T4', 500, 330, {}], ['d', 'D3', 610, 60, { rot: 90, len: 90 }], ['d', 'D4', 610, 420, { rot: -90, len: 90, side: 'bottom' }]]),
      wires: cat([['V_dc.a', [60, 60], 'T1.a'], ['T1.b', 'L1.a'], ['L1.b', 'D3.b'], ['D3.a', [690, 60]], ['V_dc.b', [60, 420], 'T2.b'], ['T2.a', 'L2.a'], ['L2.b', 'D4.a'], ['D4.b', [690, 420]], [[140, 240], [690, 240]]], capW, col2(300, 'D1', 'D2'), col2(500, 'T3', 'T4')), dots: cat(colD(140), colD(300), colD(500)),
      pos: [[140, 240], 'C1', [140, 60], 'T1', 'L1', 'D3'], ret: [[140, 240]], up: cat(src, ['T1', 'L1', 'D3']), dn: cat(['D4', 'L2', 'T2'], snk), on1: ['T1'], on3: ['T1', 'T2'] },
    bb: { x: 660, parts: [Vd, ser('T1', 170), ['sw', 'T2', 260, 150, {}], ['sw', 'T3', 260, 330, {}], l1(370), l2(370), ['sw', 'T4', 470, 150, {}], ['sw', 'T5', 470, 330, {}], ['d', 'D1', 580, 60, { rot: 90, len: 90 }], ['d', 'D2', 580, 420, { rot: -90, len: 90, side: 'bottom' }]],
      wires: cat([['V_dc.a', [60, 60], 'T1.a'], ['T1.b', 'L1.a'], ['L1.b', 'D1.b'], ['D1.a', [660, 60]], ['V_dc.b', [60, 420], 'L2.a'], ['L2.b', 'D2.a'], ['D2.b', [660, 420]], [[260, 240], [660, 240]]], col2(260, 'T2', 'T3'), col2(470, 'T4', 'T5')), dots: cat(colD(260), colD(470)),
      pos: cat(src, ['T1', 'L1', 'D1']), ret: cat([[260, 240], 'T3', [260, 420]], snk), up: cat(src, ['T1', 'L1', 'D1']), dn: cat(['D2', 'L2'], snk), on1: ['T1', 'T3'], on3: ['T1', 'T3'], mid: [[260, 240], 'T3', [260, 420]] },
  };
  const tmbT = (x) => [[x, 60, 'T', 'right'], [x, 240, 'M', 'right'], [x, 420, 'B', 'right']];
  function u1(x, S1, S2, filt) { // single-phase unfolder; filt adds C_f and L_g
    const c = x + 50, m = x + 135, xg = filt ? x + 360 : x + 200;
    const pos = cat([[x, 60], [c, 60], S1, [c, 190]], filt ? ['L_g'] : [], [[xg, 190], 'v_g', [xg, 290], [m, 290], [m, 240], [x, 240]]);
    return {
      parts: cat([['sw', S1, c, 125, { len: 110 }], ['sw', S2, c, 355, { len: 110 }], ['S', 'v_g', xg, 240, { len: 100 }]], filt ? [['C', 'C_f', x + 190, 240, { len: 100 }], ['L', 'L_g', x + 290, 190, HL({ len: 90 })]] : []),
      wires: cat([[[x, 60], [c, 60], S1 + '.a'], [S1 + '.b', S2 + '.a'], [S2 + '.b', [c, 420], [x, 420]], [[x, 240], [m, 240], [m, 290], [xg, 290], 'v_g.b']], filt ? [[[c, 190], 'L_g.a'], ['L_g.b', [xg, 190], 'v_g.a'], [[x + 190, 190], 'C_f.a'], ['C_f.b', [x + 190, 290]]] : [[[c, 190], [xg, 190], 'v_g.a']]),
      dots: cat([[c, 190]], filt ? [[x + 190, 190], [x + 190, 290]] : []), labels: [[c + 58, 178, 'phase', { cls: 'capv', an: 'start' }], [m + 8, 312, 'neutral', { cls: 'capv', an: 'start' }]],
      pos, neg: cat([[x, 240], [m, 240], [m, 290], [xg, 290], 'v_g', [xg, 190]], filt ? ['L_g'] : [], [[c, 190], S2, [c, 420], [x, 420]]), w: filt ? 420 : 260, out: { p: [[x + 190, 290], 'C_f', [x + 190, 190], 'L_g', [xg, 190], 'v_g', [xg, 290], [x + 190, 290]], c: 2 },
    };
  }
  function u3(x, src3) { // three-phase unfolder
    const bus = x + 20, C = [x + 180, x + 290, x + 400], xe = x + 480;
    const T = (k) => cat([[x, 60], [C[k], 60], 'S_T' + NM[k], [C[k], LY[k]]], src3 ? ['v' + NM[k], [xe + 100, LY[k]], [xe + 100, 240]] : [[xe, LY[k]]]), B = (k) => cat(src3 ? [[xe + 100, 240], [xe + 100, LY[k]], 'v' + NM[k]] : [[xe, LY[k]]], [[C[k], LY[k]], 'S_B' + NM[k], [C[k], 420], [x, 420]]);
    const M = (k) => cat([[x, 240], [bus, 240], [bus, LY[k]], 'S_M' + NM[k]], src3 ? ['v' + NM[k], [xe + 100, LY[k]], [xe + 100, 240]] : [[xe, LY[k]]]);
    return {
      parts: cat(...NM.map((n, k) => [['sw', 'S_T' + n, C[k], 112, { len: 90, lab: 'S_{T' + n + '}' }], ['sw', 'S_M' + n, x + 80, LY[k], { rot: -90, len: 80, sym: 'ideal', lab: 'S_{M' + n + '}' }], ['sw', 'S_B' + n, C[k], 368, { len: 90, lab: 'S_{B' + n + '}' }]]), src3 ? NM.map((n, k) => ['S', 'v' + n, xe + 40, LY[k], { rot: -90, len: 60, lab: '' }]) : []),
      wires: cat([[[x, 60], [C[2], 60]], [[x, 420], [C[2], 420]], [[x, 240], [bus, 240]], [[bus, 170], [bus, 310]]], ...NM.map((n, k) => [[[C[k], 60], 'S_T' + n + '.a'], ['S_T' + n + '.b', 'S_B' + n + '.a'], ['S_B' + n + '.b', [C[k], 420]], [[bus, LY[k]], 'S_M' + n + '.a'], ['S_M' + n + '.b', src3 ? 'v' + n + '.a' : [xe, LY[k]]]]), src3 ? cat([[[xe + 100, 170], [xe + 100, 310]]], NM.map((n, k) => ['v' + n + '.b', [xe + 100, LY[k]]])) : []),
      dots: cat([[bus, 240]], NM.map((n, k) => [C[k], LY[k]]), [[C[0], 60], [C[1], 60], [C[0], 420], [C[1], 420]], src3 ? [[xe + 100, 240]] : []),
      terms: src3 ? [] : NM.map((n, k) => [xe, LY[k], n, 'right']), labels: src3 ? cat([[xe + 116, 246, 'n', { an: 'start' }]], NM.map((n, k) => [xe - 14, LY[k] - 9, 'v_' + n])) : [], T, B, M, w: src3 ? 640 : 530,
    };
  }
  const join = (title, R, U, states) => ({ title, vb: `-24 2 ${R.x + U.w + 30} 480`, parts: cat(R.parts, U.parts), wires: cat(R.wires, U.wires), dots: cat(R.dots, U.dots, [[R.x, 60], [R.x, 240], [R.x, 420]]), labels: cat(U.labels, [[R.x, 48, 'T', { cls: 'rl' }], [R.x, 228, 'M', { cls: 'rl' }], [R.x, 450, 'B', { cls: 'rl' }]]), terms: U.terms || [], states });
  const TYPES = ['bkC', 'bk', 'bst', 'bbC', 'bb'], UN = { bkC: ['Q3', 'Q4'], bk: ['Q4', 'Q5'], bst: ['Q3', 'Q4'], bbC: ['T5', 'T6'], bb: ['T6', 'T7'] }, FU = {};
  TYPES.forEach((t) => {
    const R = RCI[t], U = u1(R.x, ...UN[t], t[1] === 'b'), W = u3(R.x); FU[t] = U;
    CIRCS['f_' + t + '_1'] = join(t + ' with single-phase unfolder', R, U, { on: t === 'bst' ? {} : { on: cat(R.on1, [UN[t][0]]), flow: [cat(R.pos, U.pos, R.ret)] } });
    CIRCS['f_' + t + '_3'] = join(t + ' with three-phase unfolder', R, W, { on: { on: cat(R.on3, ['S_Ta', 'S_Mb', 'S_Bc']), flow: cat([{ p: cat(R.up, W.T(0)) }, { p: cat(W.B(2), R.dn), c: 2 }], [{ p: cat(W.M(1).reverse(), R.mid || [[t === 'bst' ? 250 : t === 'bbC' ? 140 : 140, 240]]), c: 3 }]) } });
    CIRCS['r_' + t] = { title: 'regulation stage ' + t, vb: `-24 2 ${R.x + 70} 480`, parts: R.parts, wires: R.wires, dots: R.dots, terms: tmbT(R.x), states: { x: {} } };
  });
  // the four steps from two buck converters to the stage without capacitors
  const e = 480, mk = (R, states, labels) => ({ vb: `-24 2 ${R.x + 70} 480`, title: 'buck stage', parts: R.parts, wires: R.wires, dots: R.dots, terms: tmbT(R.x), states, labels: labels || [] });
  CIRCS.stp1 = mk(RCI.st1, { x: { on: ['Q1'], flow: [{ p: cat(src, ['Q1', 'L1', [e, 60]]) }, { p: [[e, 240], [260, 240]], c: 3 }], txt: [[395, 268, 'no way back to V_dc', { cls: 'no' }]] } });
  CIRCS.stp2 = mk(RCI.bkC, { x: { on: ['Q1'], flow: [{ p: cat([[140, 240], 'C1', [140, 60], 'Q1', 'L1', [500, 60]]) }, { p: [[500, 240], [140, 240]], c: 3 }] } });
  CIRCS.stp3 = mk(RCI.st3, { x: { on: ['Q1', 'Q3', 'Q4'], flow: [{ p: cat(src, ['Q1', 'L1', [e, 60]]) }, { p: cat([[e, 240], [260, 240], 'Q3', [260, 420], 'Q4'], snk), c: 3 }] } });
  CIRCS.stp4 = mk(RCI.bk, { x: { on: ['Q1', 'Q3'], flow: [{ p: cat(src, ['Q1', 'L1', [e, 60]]) }, { p: cat([[e, 240], [260, 240], 'Q3', [260, 420]], snk), c: 3 }] } });
  // capacitorless buck stage, three switching states, a = T, b = M, c = B with v_b < 0 (current enters M)
  CIRCS.rb = { title: 'Buck stage without capacitors', vb: '-24 2 590 480', parts: RCI.bk.parts, wires: RCI.bk.wires, dots: RCI.bk.dots, terms: tmbT(e), labels: [[272, 50, 'X', { an: 'start' }], [272, 448, 'Z', { an: 'start' }], [440, 48, 'i_T →', {}], [408, 230, '← i_M', { cls: 'inj' }], [440, 408, '← i_B', {}]],
    states: {
      A: { on: ['Q1', 'Q3'], flow: [{ p: cat(src, ['Q1', 'L1', [e, 60]]) }, { p: cat([[e, 420], 'L2'], snk), c: 2 }, { p: [[e, 240], [260, 240], 'Q3', [260, 420]], c: 3 }] },
      B: { on: ['Q1', 'Q2'], flow: [{ p: cat(src, ['Q1', 'L1', [e, 60]]) }, { p: cat([[e, 420], 'L2'], snk), c: 2 }, { p: [[e, 240], [260, 240], 'Q2', [260, 60]], c: 3 }] },
      F: { on: ['Q2', 'Q3'], flow: [{ p: cat([[e, 420], 'L2', [260, 420], 'Q3', 'Q2', [260, 60], 'L1', [e, 60]]) }, { p: [[e, 240], [260, 240]], c: 3 }] },
    } };
  // three-phase unfolder alone, and the single-phase one with its two source voltages
  const W0 = u3(50, true);
  CIRCS.unf3 = { title: 'Three-phase unfolder', vb: '6 26 700 430', parts: W0.parts, wires: W0.wires, dots: W0.dots, labels: W0.labels, terms: [[50, 60, 'T', 'left'], [50, 240, 'M', 'left'], [50, 420, 'B', 'left']],
    states: Object.fromEntries(SEQ.map(([T, M, B], i) => ['s' + i, { on: ['S_T' + NM[T], 'S_M' + NM[M], 'S_B' + NM[B]], flow: [{ p: W0.T(T) }, { p: W0.M(M), c: 3, arrow: false }, { p: W0.B(B), c: 2 }] }])) };
  const U0 = u1(120, 'Q1', 'Q2', false), uq = (k) => (k ? ['v_{MB}', 330] : ['v_{TM}', 150]);
  CIRCS.unf1 = { title: 'Single-phase unfolder', vb: '-30 26 440 430', parts: cat([['V', 'tm', 60, 150, { side: 'left', lab: uq(0)[0], dx: 4 }], ['V', 'mb', 60, 330, { side: 'left', lab: uq(1)[0], dx: 4 }]], U0.parts), wires: cat([['tm.a', [60, 60], [120, 60]], ['tm.b', 'mb.a'], [[60, 240], [120, 240]], ['mb.b', [60, 420], [120, 420]]], U0.wires), dots: cat([[60, 240]], U0.dots), labels: cat(U0.labels, [[112, 48, 'T', { cls: 'rl' }], [112, 228, 'M', { cls: 'rl' }], [112, 448, 'B', { cls: 'rl' }]]),
    states: { p: { on: ['Q1'], flow: [cat([[60, 240], 'tm', [60, 60]], U0.pos, [[60, 240]])] }, n: { on: ['Q2'], flow: [cat([[60, 420], 'mb', [60, 240]], U0.neg, [[60, 420]])] } } };
  // Aalborg and Ankara inverters: switching states
  const RA = RCI.bbC, UA = FU.bbC, A0 = [[140, 240], 'C1', [140, 60], 'T1', 'L1'];
  CIRCS.aal = join('Aalborg inverter, single-source version', RA, UA, {
    on: { on: ['T1', 'T5'], flow: [cat(A0, ['D3'], UA.pos, [[140, 240]])] }, fr: { on: ['T5'], flow: [cat([[300, 240], 'D1', [300, 60], 'L1', 'D3'], UA.pos, [[300, 240]])] },
    ch: { on: ['T1', 'T3', 'T5'], flow: [cat(A0, [[500, 60], 'T3', [500, 240], [140, 240]]), UA.out] },
    nn: { on: ['T2', 'T6'], flow: [cat([[140, 420], 'C2', [140, 240]], UA.neg, ['D4', 'L2', 'T2', [140, 420]])] }, nf: { on: ['T6'], flow: [cat([[300, 240]], UA.neg, ['D4', 'L2', [300, 420], 'D2', [300, 240]])] },
  });
  const RB = RCI.bb, UB = FU.bb, B0 = cat(src, ['T1', 'L1']);
  CIRCS.ank = join('Ankara inverter', RB, UB, {
    on: { on: ['T1', 'T3', 'T6'], flow: [cat(B0, ['D1'], UB.pos, RB.ret)] }, fr: { on: ['T3', 'T6'], flow: [cat([[260, 240], 'T2:d', [260, 60], 'L1', 'D1'], UB.pos, [[260, 240]])] },
    ch: { on: ['T1', 'T3', 'T4', 'T6'], flow: [cat(B0, [[470, 60], 'T4', [470, 240]], RB.ret), UB.out] },
    nn: { on: ['T1', 'T2', 'T7'], flow: [cat(src, ['T1', [260, 60], 'T2', [260, 240]], UB.neg, ['D2', 'L2'], snk)] }, nf: { on: ['T2', 'T7'], flow: [cat([[260, 420], 'T3:d', [260, 240]], UB.neg, ['D2', 'L2', [260, 420]])] },
  });
  // block diagram of the two stages
  CIRCS.chain = { title: 'Two-stage structure', vb: '0 14 1100 262', parts: [['box', 'dc', 95, 150, { w: 140, h: 220, lab: 'dc side\nV_{dc}' }], ['box', 'u', 370, 85, { w: 230, h: 78, lab: 'dc-dc converter\nT to M' }], ['box', 'l', 370, 215, { w: 230, h: 78, lab: 'dc-dc converter\nM to B' }], ['box', 'uf', 720, 150, { w: 190, h: 220, lab: '(un)folder\n50 Hz switches' }], ['box', 'ac', 1000, 150, { w: 150, h: 220, lab: 'ac side' }]],
    wires: [[[165, 85], [255, 85]], [[165, 215], [255, 215]], [[370, 124], [370, 176]], [[485, 60], [625, 60]], [[370, 150], [625, 150]], [[485, 240], [625, 240]], [[815, 85], [925, 85]], [[815, 150], [925, 150]], [[815, 215], [925, 215]]], dots: [[370, 150]], labels: [[555, 50, 'T', { cls: 'rl' }], [555, 140, 'M', { cls: 'rl' }], [555, 230, 'B', { cls: 'rl' }]],
    states: {}, };
  { const s = (r) => { const f = (p, c) => ({ p: r ? p.slice().reverse() : p, c }); return { flow: [f([[165, 85], [255, 85]]), f([[485, 60], [625, 60]]), f([[815, 85], [925, 85]]), f([[925, 215], [815, 215]], 2), f([[625, 240], [485, 240]], 2), f([[255, 215], [165, 215]], 2), { p: [[430, 150], [625, 150]], c: 3, arrow: false }, { p: [[815, 150], [925, 150]], c: 3, arrow: false }] }; }; CIRCS.chain.states = { inv: s(0), rect: s(1) }; const C1 = CIRCS.chain; CIRCS.chain1 = { title: C1.title, vb: C1.vb, parts: C1.parts, wires: C1.wires.slice(0, -1), dots: C1.dots, labels: C1.labels, states: { inv: { flow: [{ p: [[165, 85], [255, 85]] }, { p: [[485, 60], [625, 60]] }, { p: [[815, 85], [925, 85]] }, { p: [[925, 150], [815, 150]], c: 2 }, { p: [[625, 150], [430, 150]], c: 2 }, { p: [[255, 215], [165, 215]], c: 2 }] } } }; }

  // ====================================================================  mode explorers
  const row = (lab, x, y, ylim, o) => Object.assign({ lab, ylim, s: [{ x, y, color: o && o.color, step: o && o.step, dash: o && o.dash, width: (o && o.width) || 2.8 }] }, o);
  const D1 = K.lin(0, 360, 721), blk = (k, sgn) => D1.map((d) => { const o = order(v3(Math.min(d, 359.9) * RAD)); return o[0] === k ? 1 : o[2] === k ? -1 : 0; });
  const sect = (f) => SEQ.map(([T, M, B], i) => Object.assign({ st: 's' + i, x0: 60 * i, x1: 60 * (i + 1) }, f(NM[T], NM[M], NM[B], i)));
  const phaseRow = (hh) => ({ lab: 'v_{a,b,c}', h: hh || 1.8, ylim: [-1.1, 1.1], s: [0, 1, 2].map((k) => ({ x: D1, y: D1.map((d) => v3(d * RAD)[k]), color: col(PC[k]), width: 3 })) });
  MODES.idle = {
    c: 'br6', waves: () => ({ xlim: [0, 360], left: 104, fs: 19, xticks: DT, rows: cat([phaseRow()], [0, 1, 2].map((k) => row('i_' + NM[k], D1, blk(k), [-1.25, 1.25], { color: col(PC[k]), step: 1, width: 3.2 }))) }),
    modes: sect((T, M, B, i) => ({ n: `${60 * i}° to ${60 * i + 60}°`, eq: `v<sub>${T}</sub> &gt; v<sub>${M}</sub> &gt; v<sub>${B}</sub>, &nbsp;i<sub>${T}</sub> = I<sub>o</sub>, &nbsp;i<sub>${B}</sub> = −I<sub>o</sub>, &nbsp;i<sub>${M}</sub> = 0`, t: `Phase ${M} is in the middle`, cap: `Phase ${T} has the highest voltage and phase ${B} the lowest. They carry I<sub>o</sub>. <b>Both diodes of phase ${M} block.</b>` })),
  };
  // Korea rectifier at θ = 15°, 10 kW: the half bridge makes the current of the middle phase
  const t15 = 15 * RAD, J = inject(t15, 'P', 1);
  MODES.kor = {
    c: 'kor',
    waves() {
      const d = J.d, x = [0, d, 1, 1 + d, 2], q1 = [1, 0, 1, 0, 0], X = K.lin(0, 2, 401), f = (u) => { const a = u % 1; return a < d ? a / d - 0.5 : 0.5 - (a - d) / (1 - d); }, iy = X.map((u) => J.iy + 1.6 * f(u)), on = X.map((u) => (u % 1 < d && u < 2 ? 1 : 0)), da = X.map((u, i) => J.il + on[i] * iy[i]);
      return { xlim: [0, 2], left: 128, labx: 58, fs: 18, xticks: [[0, '0'], [d, 'dT_s'], [1, 'T_s'], [1 + d, ''], [2, '2T_s']], rows: [row('Q1', x, q1, [-0.1, 1.2], { step: 1, h: 0.5 }), row('Q2', x, q1.map((v) => 1 - v), [-0.1, 1.2], { step: 1, h: 0.5 }),
        row('i_{inj}', X, iy, [0, 8], { color: col('--s3'), h: 1.2, yticks: [[0, '0'], [J.iy, J.iy.toFixed(1) + ' A', 1]] }), row('i_{Pa}', X, da, [0, 28], { color: col('--s4'), h: 1.3, step: 0, yticks: [[0, '0'], [J.il, J.il.toFixed(1) + ' A', 1]] })] };
    },
    modes: [
      { st: 'q1', n: 'Q1 on', x0: 0, x1: J.d, t: 'Q1 on: i<sub>inj</sub> comes from the top rail', eq: 'v<sub>L</sub> = v<sub>a</sub> − v<sub>b</sub> &gt; 0, &nbsp;i<sub>Pa</sub> = i<sub>load</sub> + i<sub>inj</sub>', cap: 'Phase a pays for the load and for the injected current. The injected current goes back to the grid through phase b.' },
      { st: 'q2', n: 'Q2 on', x0: J.d, x1: 1, t: 'Q2 on: i<sub>inj</sub> comes from the bottom rail', eq: 'v<sub>L</sub> = v<sub>c</sub> − v<sub>b</sub> &lt; 0, &nbsp;i<sub>Pa</sub> = i<sub>load</sub>', cap: 'The inductor current falls. Phase a carries only the load current, 19.2 A. Its average with both intervals is <b>20.7 A = G·v<sub>a</sub></b>.' },
    ],
  };
  // Vienna rectifier at θ = 15°, V_dc = 700 V
  const VD = 700, vv = v3(t15), dl = vv.map((q) => 1 - (Math.abs(q) * V) / (VD / 2)); // on-time share of the switches
  MODES.vie = {
    c: 'vie',
    waves() {
      const x = [0, dl[0] / 2, dl[2] / 2, dl[1] / 2, 0.5], S = (k) => [0, 1, 2, 3].map((i) => (x[i] + 1e-6 < dl[k] / 2 ? 0 : Math.sign(vv[k]))), im = [0, 1, 2, 3].map((i) => vv.reduce((s, q, k) => s + (x[i] + 1e-6 < dl[k] / 2 ? q * IP : 0), 0)), ex = (y) => y.concat([y[3]]), av = 2 * [0, 1, 2, 3].reduce((s, i) => s + im[i] * (x[i + 1] - x[i]), 0);
      return { xlim: [0, 0.5], left: 138, labx: 66, fs: 18, xticks: [[0, '0'], [x[1], ''], [x[2], ''], [x[3], ''], [0.5, 'T_s/2']], rows: cat(NM.map((n, k) => row('u_{' + n + 'M}', x, ex(S(k)), [-1.2, 1.2], { step: 1, color: col(PC[k]), h: 0.8, yticks: [[k ? -1 : 1, k ? '−350' : '350']] })), [{ lab: 'i_M', ylim: [-24, 8], h: 1.2, yticks: [[0, '0'], [av, av.toFixed(1).replace('-', '−') + ' A', 1]], s: [{ x, y: ex(im), step: 1, color: col('--ink') }] }]) };
    },
    modes: [
      { st: 'v111', n: 'a, b, c on', x0: 0, x1: dl[0] / 2, t: 'All three switches on', eq: 'u<sub>a</sub> = u<sub>b</sub> = u<sub>c</sub> = 0, &nbsp;i<sub>M</sub> = 0', cap: 'The three inductors see the grid voltages alone. All currents grow, and the capacitors feed the load.' },
      { st: 'v011', n: 'b, c on', x0: dl[0] / 2, x1: dl[2] / 2, t: 'S<sub>a</sub> opens', eq: 'u<sub>a</sub> = +V<sub>dc</sub>/2, &nbsp;i<sub>M</sub> = i<sub>b</sub> + i<sub>c</sub> = −i<sub>a</sub>', cap: 'Phase a has the largest voltage, so it opens first. Its current moves to the upper diode and charges C<sub>1</sub>.' },
      { st: 'v010', n: 'b on', x0: dl[2] / 2, x1: dl[1] / 2, t: 'Only the middle phase stays on M', eq: 'u<sub>c</sub> = −V<sub>dc</sub>/2, &nbsp;i<sub>M</sub> = i<sub>b</sub>', cap: 'The switch of the <b>middle phase is on for the longest time</b>, 77 % of T<sub>s</sub>. This is the injection.' },
      { st: 'v000', n: 'all off', x0: dl[1] / 2, x1: 0.5, t: 'All switches off', eq: 'u<sub>b</sub> = −V<sub>dc</sub>/2, &nbsp;i<sub>M</sub> = 0', cap: 'The circuit is a plain diode bridge. The inductor voltages push the currents down.' },
    ],
  };
  // SWISS rectifier: one period at 15° and one at 45°, V_o = 400 V, I = 25 A
  const m400 = 400 / (1.5 * V), dA = swiss(t15, m400), dB = swiss(45 * RAD, m400), vA = v3(t15), vB = v3(45 * RAD), I25 = 25;
  MODES.sws = {
    c: 'sws',
    waves() {
      const x = [0, dA.dm, dA.dp, 1, 1 + dB.dp, 1 + dB.dm, 2], ex = (y) => y.concat([y[5]]), ll = (v, i, j) => (v[i] - v[j]) * V;
      const u = ex([ll(vA, 0, 2), ll(vA, 0, 1), 0, ll(vB, 0, 2), ll(vB, 1, 2), 0]), av = [0, 1].map((q) => (q ? dB.dp * u[3] + (dB.dm - dB.dp) * u[4] : dA.dm * u[0] + (dA.dp - dA.dm) * u[1])); void av;
      return { xlim: [0, 2], left: 132, labx: 64, fs: 18, xticks: [[0, 'θ = 15°'], [1, 'θ = 45°'], [2, '']], rows: [row('Q_P', x, ex([1, 1, 0, 1, 0, 0]), [-0.1, 1.2], { step: 1, h: 0.45 }), row('Q_N', x, ex([1, 0, 0, 1, 1, 0]), [-0.1, 1.2], { step: 1, h: 0.45 }),
        Object.assign(row('v_{XZ}', x, u, [0, 600], { step: 1, h: 1.3, color: col('--s4'), yticks: [[0, '0'], [400, '400 V', 1]] })), row('i_a', x, ex([1, 1, 0, 1, 0, 0]), [-1.25, 1.25], { step: 1, h: 0.8, color: col(PC[0]) }), row('i_b', x, ex([0, -1, 0, 0, 1, 0]), [-1.25, 1.25], { step: 1, h: 0.8, color: col(PC[1]) }), row('i_c', x, ex([-1, 0, 0, -1, -1, 0]), [-1.25, 1.25], { step: 1, h: 0.8, color: col(PC[2]) })] };
    },
    modes: [
      { st: 'k1', n: '15°: both on', x0: 0, x1: dA.dm, t: 'Both on', eq: 'v<sub>XZ</sub> = v<sub>ac</sub> = 520 V, &nbsp;i<sub>b</sub> = 0', cap: 'The dc current I flows from phase a to phase c. Phase b is idle, as in the diode bridge.' },
      { st: 'k3', n: '15°: Q<sub>P</sub> on', x0: dA.dm, x1: dA.dp, t: 'Q<sub>P</sub> on, Q<sub>N</sub> off', eq: 'v<sub>XZ</sub> = v<sub>ab</sub> = 381 V, &nbsp;i<sub>b</sub> = −I', cap: 'D<sub>N</sub> takes over. The current returns through Y and S<sub>b</sub>. <b>Phase b carries −I: this is the injected current.</b>' },
      { st: 'k4', n: '15°: both off', x0: dA.dp, x1: 1, t: 'Both off', eq: 'v<sub>XZ</sub> = 0, &nbsp;i<sub>a</sub> = i<sub>b</sub> = i<sub>c</sub> = 0', cap: 'The current freewheels through D<sub>P</sub> and D<sub>N</sub>. The grid carries nothing.' },
      { st: 'k1', n: '45°: both on', x0: 1, x1: 1 + dB.dp, t: '30° later: both on', eq: 'v<sub>XZ</sub> = v<sub>ac</sub> = 520 V, &nbsp;i<sub>b</sub> = 0', cap: 'The same path. Now v<sub>b</sub> is positive, so phase b must deliver current.' },
      { st: 'k2', n: '45°: Q<sub>N</sub> on', x0: 1 + dB.dp, x1: 1 + dB.dm, t: 'Q<sub>P</sub> off, Q<sub>N</sub> on', eq: 'v<sub>XZ</sub> = v<sub>bc</sub> = 381 V, &nbsp;i<sub>b</sub> = +I', cap: 'D<sub>P</sub> conducts. The current leaves phase b through S<sub>b</sub>, and phase c is still the return.' },
      { st: 'k4', n: '45°: both off', x0: 1 + dB.dm, x1: 2, t: 'Both off', eq: 'v<sub>XZ</sub> = 0', cap: 'Freewheeling again.' },
    ],
  };
  // H5: one period of the positive half wave, one of the negative; D = |v_g|/V_dc = 0.7
  const Dh = 0.7;
  MODES.h5 = {
    c: 'h5',
    waves() {
      const x = [0, Dh, 1, 1 + Dh, 2], ex = (y) => y.concat([y[3]]), X = K.lin(0, 2, 401), tr = (a) => (a < Dh ? a / Dh - 0.5 : 0.5 - (a - Dh) / (1 - Dh)), g = (lab, y, yl, o) => row(lab, x, ex(y), yl, Object.assign({ step: 1 }, o));
      return { xlim: [0, 2], left: 176, labx: 74, fs: 18, xticks: [[0, 'v_g > 0'], [1, 'v_g < 0'], [2, '']], rows: [g('Q5', [1, 0, 1, 0], [-0.1, 1.2], { h: 0.5 }), g('v_{AN}', [1, 0, -1, 0], [-1.2, 1.2], { h: 1, color: col('--s4'), yticks: [[1, 'V_{dc}'], [-1, '−V_{dc}']] }), row('i_L', X, X.map((u) => (u < 1 ? 1 + 0.22 * tr(u) : u === 2 ? -1 + 0.11 : -1 - 0.22 * tr(u - 1))), [-1.3, 1.3], { h: 0.9 }),
        g('v_{cm} H5', [0.5, 0.5, 0.5, 0.5], [-0.1, 1.1], { h: 0.9, color: col('--good'), width: 3.6, yticks: [[0.5, '½V_{dc}']] }), g('v_{cm} H4', [0.5, 0, 0.5, 1], [-0.1, 1.1], { h: 0.9, color: col('--bad'), yticks: [[0, '0'], [1, 'V_{dc}']] })] };
    },
    modes: [
      { st: 'pA', n: '+ active', x0: 0, x1: Dh, t: 'Positive half wave, active', eq: 'v<sub>AN</sub> = V<sub>dc</sub>, &nbsp;v<sub>cm</sub> = (V<sub>dc</sub> + 0)/2', cap: 'Q5, Q1 and Q4 connect the source to the grid. The current rises.' },
      { st: 'pF', n: '+ freewheel', x0: Dh, x1: 1, t: 'Positive half wave, freewheel', eq: 'v<sub>AN</sub> = 0, &nbsp;v<sub>cm</sub> = V<sub>dc</sub>/2 (floating)', cap: 'Q5 and Q4 are off. The current circulates through Q1 and the diode of Q3. <b>The panel is disconnected from the grid.</b>' },
      { st: 'nA', n: '− active', x0: 1, x1: 1 + Dh, t: 'Negative half wave, active', eq: 'v<sub>AN</sub> = −V<sub>dc</sub>, &nbsp;v<sub>cm</sub> = (0 + V<sub>dc</sub>)/2', cap: 'Q5, Q3 and Q2 apply the opposite polarity.' },
      { st: 'nF', n: '− freewheel', x0: 1 + Dh, x1: 2, t: 'Negative half wave, freewheel', eq: 'v<sub>AN</sub> = 0, &nbsp;v<sub>cm</sub> = V<sub>dc</sub>/2 (floating)', cap: 'Q3 and the diode of Q1 conduct. Q1 and Q3 change state only once per half wave.' },
    ],
  };
  // buck-boost inverters. E = voltage seen by one cell: 250 V. Instants with |v_g| = 150 V, 300 V and −150 V; grid current 12.9 A peak (2 kW)
  const Ea = 250, da1 = 150 / Ea, da2 = 1 - Ea / 300, ig1 = (2 * 2000) / (V * V) * 150, ig2 = (2 * 2000) / (V * V) * 300;
  const bbWaves = (n1, n2, n3) => () => {
    const x = [0, da1, 1, 1 + da2, 2, 2 + da1, 3], ex = (y) => y.concat([y[5]]), X = K.lin(0, 3, 601), tr = (a, D) => (a < D ? a / D - 0.5 : 0.5 - (a - D) / (1 - D)), i1 = X.map((u) => (u < 1 ? ig1 + 2 * tr(u, da1) : u < 2 ? ig2 / (1 - da2) + 2 * tr(u - 1, da2) : 0)), i2 = X.map((u) => (u < 2 ? 0 : ig1 + 2 * tr(Math.min(u - 2, 0.9999), da1)));
    return { xlim: [0, 3], left: 130, labx: 62, fs: 18, xticks: [[0, ''], [0.5, 'v_g = 150 V'], [1, ''], [1.5, 'v_g = 300 V'], [2, ''], [2.5, 'v_g = −150 V'], [3, '']], rows: [row(n1, x, ex(n1 === 'T1' && !n3.endsWith('T1') ? [1, 0, 1, 1, 0, 0] : [1, 0, 1, 1, 1, 0]), [-0.1, 1.2], { step: 1, h: 0.45 }), row(n2, x, ex([0, 0, 1, 0, 0, 0]), [-0.1, 1.2], { step: 1, h: 0.45 }), row('T2', x, ex(n3 === 'T1' ? [0, 0, 0, 0, 1, 1] : [0, 0, 0, 0, 1, 0]), [-0.1, 1.2], { step: 1, h: 0.45 }),
      row('i_{L1}', X, i1, [0, 18], { h: 1.2, color: col('--s4'), yticks: [[0, '0'], [ig1, ig1.toFixed(1) + ' A', 1], [ig2 / (1 - da2), (ig2 / (1 - da2)).toFixed(1) + ' A', 1]] }), row('i_{L2}', X, i2, [0, 18], { h: 1.2, color: col('--s1'), yticks: [[0, '0'], [ig1, ig1.toFixed(1) + ' A', 1]] })] };
  };
  const bbModes = (T) => [
    { st: 'on', n: 'Buck: on', x0: 0, x1: da1, t: 'Low grid voltage, buck: T1 on', eq: 'v<sub>L1</sub> = E − v<sub>g</sub> = 100 V', cap: T.on },
    { st: 'fr', n: 'Buck: freewheel', x0: da1, x1: 1, t: 'Buck: T1 off', eq: 'v<sub>L1</sub> = −v<sub>g</sub> = −150 V', cap: T.fr },
    { st: 'ch', n: 'Boost: charge', x0: 1, x1: 1 + da2, t: 'High grid voltage, boost: inductor charges', eq: 'v<sub>L1</sub> = E = 250 V', cap: T.ch },
    { st: 'on', n: 'Boost: transfer', x0: 1 + da2, x1: 2, t: 'Boost: energy to the grid', eq: 'v<sub>L1</sub> = E − v<sub>g</sub> = −50 V', cap: 'T1 stays on, so the current flows through one inductor and few devices. The path is the same as in buck mode.' },
    { st: 'nn', n: 'Negative: on', x0: 2, x1: 2 + da1, t: 'Negative half wave: the lower cell works', eq: 'v<sub>L2</sub> = E − |v<sub>g</sub>| = 100 V', cap: T.nn },
    { st: 'nf', n: 'Negative: freewheel', x0: 2 + da1, x1: 3, t: 'Negative half wave: freewheel', eq: 'v<sub>L2</sub> = −|v<sub>g</sub>| = −150 V', cap: T.nf },
  ];
  MODES.aal = { c: 'aal', waves: bbWaves('T1', 'T3', 'T2'), modes: bbModes({ on: 'Only C<sub>1</sub> feeds this path. It holds half of the source voltage, here E = V<sub>dc</sub>/2 = 250 V.', fr: 'The current of L<sub>1</sub> freewheels through D<sub>1</sub>.', ch: 'T3 closes the loop C<sub>1</sub>, T1, L<sub>1</sub>. The filter capacitor C<sub>f</sub> feeds the grid alone.', nn: 'C<sub>2</sub>, T6, D<sub>4</sub>, L<sub>2</sub> and T2 make the negative half wave. The upper cell is off.', nf: 'T2 is off. D<sub>2</sub> closes the loop.' }) };
  MODES.ank = { c: 'ank', waves: bbWaves('T1', 'T4', 'T1'), modes: bbModes({ on: 'The return current goes through T3. <b>The cell sees the full source voltage</b>, E = V<sub>dc</sub> = 250 V.', fr: 'The diode of T2 closes the loop of L<sub>1</sub>.', ch: 'T4 closes the loop. The filter capacitor C<sub>f</sub> feeds the grid.', nn: 'T1 and T2 connect the neutral to the positive terminal. The current returns through T7, D<sub>2</sub> and L<sub>2</sub>.', nf: 'T1 is off. The diode of T3 closes the loop of L<sub>2</sub>.' }) };
  // unfolders
  const env = (k) => D1.map((d) => tmb(d * RAD)[k]), TC = ['--s4', '--ink', '--lvL'];
  MODES.unf3 = {
    c: 'unf3',
    waves: () => ({ xlim: [0, 360], left: 118, fs: 18, xticks: DT, rows: cat([{ lab: 'v_{T,M,B}', h: 1.7, ylim: [-1.1, 1.1], s: [0, 1, 2].map((k) => ({ x: D1, y: env(k), color: col(TC[k]), width: 3.2 })) }], [['T', 0], ['M', 1], ['B', 2]].map(([l, j]) => row('S_{' + l + 'a}', D1, D1.map((d) => (order(v3(Math.min(d, 359.9) * RAD))[j] === 0 ? 1 : 0)), [-0.1, 1.2], { step: 1, h: 0.42, color: col(TC[j]) })), [phaseRow(1.7)]) }),
    modes: sect((T, M, B, i) => ({ n: `${60 * i}° to ${60 * i + 60}°`, eq: `v<sub>${T}</sub> = v<sub>T</sub>, &nbsp;v<sub>${M}</sub> = v<sub>M</sub>, &nbsp;v<sub>${B}</sub> = v<sub>B</sub>`, t: `T → ${T}, M → ${M}, B → ${B}`, cap: ['', 'At 60° v<sub>a</sub> and v<sub>b</sub> are equal. T and M exchange their phases <b>at zero voltage difference</b>.', 'At 120° phases a and c exchange M and B.', 'Phase c is now the highest.', 'Each step moves only two phases, and one rail stays connected.', 'Three-phase sine waves leave the unfolder, but each switch changes state only 2 or 4 times per period.'][i] })),
  };
  MODES.unf3.modes[0].cap = 'Exactly one switch per phase is on: S<sub>Ta</sub>, S<sub>Mb</sub>, S<sub>Bc</sub>. The middle rail carries the injected current.';
  MODES.unf1 = {
    c: 'unf1', waves: () => { const ab = D1.map((d) => Math.abs(Math.sin(d * RAD))); return { xlim: [0, 360], left: 104, fs: 19, xticks: [[0, '0'], [90, '5 ms'], [180, '10 ms'], [270, '15 ms'], [360, '']], rows: [row('v_{TM}', D1, ab, [0, 1.15], { color: col('--s4'), h: 1 }), row('v_{MB}', D1, ab, [0, 1.15], { color: col('--lvL'), h: 1 }), row('Q1', D1, D1.map((d) => (d < 180 ? 1 : 0)), [-0.1, 1.2], { step: 1, h: 0.45 }), row('Q2', D1, D1.map((d) => (d < 180 ? 0 : 1)), [-0.1, 1.2], { step: 1, h: 0.45 }), row('v_g', D1, D1.map((d) => Math.sin(d * RAD)), [-1.15, 1.15], { color: col('--accent'), h: 1.6 })] }; },
    modes: [{ st: 'p', n: 'Positive half wave', x0: 0, x1: 180, t: 'Q1 on: phase = T, neutral = M', eq: 'v<sub>g</sub> = +v<sub>TM</sub>', cap: 'The upper converter makes the half wave |sin θ|. The lower one can rest.' }, { st: 'n', n: 'Negative half wave', x0: 180, x1: 360, t: 'Q2 on: phase = B, neutral = M', eq: 'v<sub>g</sub> = −v<sub>MB</sub>', cap: 'The lower converter works. The change happens at v<sub>g</sub> = 0, so <b>Q1 and Q2 switch at zero voltage</b>, 50 times per second.' }],
  };
  // capacitorless buck stage at θ = 15°, V_dc = 700 V, 10 kW
  const [tT, tM, tB] = tmb(t15).map((q) => q * V), aa = (tT - tM) / VD, bb = (tM - tB) / VD;
  MODES.rb = {
    c: 'rb',
    waves() {
      const x = [0, aa, aa + bb, 1], ex = (y) => y.concat([y[2]]), X = K.lin(0, 1, 401), L = 0.7e-3, fs = 5e4;
      const ramp = (on, vo, I0) => { let q = 0; const y = X.map((u, i) => { if (i) { const um = (X[i] + X[i - 1]) / 2; q += ((on(um) ? VD : 0) - vo) / (L * fs) / 400; } return q; }), m = y.reduce((s, z) => s + z, 0) / y.length; return y.map((z) => z - m + I0); };
      return { xlim: [0, 1], left: 132, labx: 64, fs: 18, xticks: [[0, '0'], [aa, '0.54T_s'], [aa + bb, '0.74T_s'], [1, 'T_s']], rows: [row('Q1', x, ex([1, 1, 0]), [-0.1, 1.2], { step: 1, h: 0.42 }), row('Q2', x, ex([0, 1, 1]), [-0.1, 1.2], { step: 1, h: 0.42 }), row('Q3', x, ex([1, 0, 1]), [-0.1, 1.2], { step: 1, h: 0.42 }),
        row('v_{XM}', x, ex([700, 0, 0]), [0, 760], { step: 1, h: 0.85, color: col('--s4'), yticks: [[0, '0'], [tT - tM, '381 V', 1]] }), row('v_{MZ}', x, ex([0, 700, 0]), [0, 760], { step: 1, h: 0.85, color: col('--lvL'), yticks: [[0, '0'], [tM - tB, '139 V', 1]] }),
        { lab: 'i_T, i_B', ylim: [8, 26], h: 1.2, yticks: [[GC * tT, '20.7 A', 1], [-GC * tB, '15.2 A', 1]], s: [{ x: X, y: ramp((u) => u < aa, tT - tM, GC * tT), color: col('--s4') }, { x: X, y: ramp((u) => u > aa && u < aa + bb, tM - tB, -GC * tB), color: col('--lvL') }] }] };
    },
    modes: [
      { st: 'A', n: 'Q1, Q3 on', x0: 0, x1: aa, t: 'State A: the source is between X and M', eq: 'v<sub>XM</sub> = V<sub>dc</sub>, &nbsp;v<sub>MZ</sub> = 0, &nbsp;i<sub>dc</sub> = i<sub>T</sub>', cap: 'L<sub>1</sub> charges. i<sub>T</sub> comes from the source. The injected current i<sub>M</sub> returns through Q3.' },
      { st: 'B', n: 'Q1, Q2 on', x0: aa, x1: aa + bb, t: 'State B: the source is between M and Z', eq: 'v<sub>XM</sub> = 0, &nbsp;v<sub>MZ</sub> = V<sub>dc</sub>, &nbsp;i<sub>dc</sub> = i<sub>B</sub>', cap: 'L<sub>2</sub> charges. M is at the positive terminal, and i<sub>M</sub> flows through Q2 into L<sub>1</sub>.' },
      { st: 'F', n: 'Q2, Q3 on', x0: aa + bb, x1: 1, t: 'State F: freewheel', eq: 'v<sub>XM</sub> = v<sub>MZ</sub> = 0, &nbsp;i<sub>dc</sub> = 0', cap: '<b>Exactly one of the three switches is off</b> at any time. Two voltages are regulated with three switches and one source.' },
    ],
  };

  // ====================================================================  labs
  const f1 = (v) => v.toFixed(1), pct = (v) => (100 * v).toFixed(1) + ' %', dgX = DEG;
  const addSch = (host, c, state, hh) => { const q = window.CIRC.draw(c, { state }), w = h('div', { style: { height: hh + 'px', flex: 'none' } }, q.el); host.querySelector('.lab-side').append(w); return q; };
  const vRow = (o) => Object.assign({ lab: 'v, V', h: 1.15, ylim: [-340, 340], yticks: [[311, '311'], [-311, '−311']], s: [0, 1, 2].map((k) => ({ x: dgX, y: TH.map((t) => V * v3(t)[k]), color: col(PC[k]), width: 2.6 })) }, o);
  const title = (ctx, t, x, y) => { ctx.font = '700 20px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; K.ctext(ctx, t, x, y); };

  // diode rectifier with a capacitor
  const memo = {}, rec = (l) => memo[l] || (memo[l] = (() => { const q = rectifier(l * 1e-3, 1e-3, 28), H = K.harmonics(q.ia), n = q.ia.length; let p = 0; q.ia.forEach((v, i) => { p += (3 * V * Math.cos((2 * PI * (i + 0.5)) / n) * v) / n; }); return Object.assign(q, { H, p, x: q.ia.map((_, i) => ((i + 0.5) * 360) / n) }); })());
  SIMS.cirect = (host, cfg) => {
    const L = K.lab(host, {
      side: 520, h: cfg.h || 700, ctl: [{ id: 'l', label: 'Inductor L per phase', min: -1, max: 1, step: 0.1, value: -0.5, fmt: (v) => Math.pow(10, v).toFixed(v < 0 ? 2 : 1) + ' mH' }], ro: [{ id: 't', label: 'THD of i<sub>a</sub>' }, { id: 'f', label: 'Power factor' }, { id: 'p', label: 'Peak of i<sub>a</sub>' }, { id: 'v', label: 'Output voltage' }],
      text: '311 V peak, 50 Hz, C = 1 mF, R = 28 Ω.', steps: [{ l: -0.5 }, { l: -1 }, { l: 0.5 }],
      draw({ ctx, cv, P, ro }) {
        const l = Math.pow(10, P.l), q = rec(l), w1 = Math.round(cv.w * 0.63), r = rms(q.ia), t = Math.sqrt(q.H.slice(2, 41).reduce((s, v) => s + v * v, 0)) / q.H[1], pk = Math.max(...q.ia), top = Math.max(30, Math.ceil(pk / 10) * 10 + 5);
        const g = K.stack(ctx, { x: 96, y: 34, w: w1 - 110, h: cv.h - 78 }, { xlim: [0, 360], gap: 46, fs: 19, labx: 60, xticks: DT, rows: [{ lab: '', ylim: [-360, 620], yticks: [[-311, '−311'], [0, '0'], [311, '311'], [q.uc[0], q.uc[0].toFixed(0)]], s: [{ x: q.x, y: q.x.map((d) => V * Math.cos(d * RAD)), color: col(PC[0]) }, { x: q.x, y: q.uc, color: col('--s4'), width: 3.4 }] }, { lab: '', ylim: [-top, top], yticks: [[-Math.round(pk), '−' + Math.round(pk)], [0, '0'], [Math.round(pk), Math.round(pk) + '']], fill: { x: q.x, y: q.ia, color: col(PC[0]) + '22' }, s: [{ x: q.x, y: q.x.map((d) => 21.44 * Math.cos(d * RAD)), color: col('--muted'), dash: [7, 6], width: 2, nodot: 1 }, { x: q.x, y: q.ia, color: col(PC[0]), width: 3.4 }] }] });
        title(ctx, 'v_a and the output voltage, V', 96, 16); title(ctx, 'i_a, A; dashed: 10 kW with unity power factor', 96, 34 + (cv.h - 78 - 46) / 2 + 25);
        const hs = [5, 7, 11, 13, 17, 19]; K.bars(ctx, { x: w1 + 62, y: 60, w: cv.w - w1 - 70, h: cv.h - 130 }, { n: 6, ylim: [0, 100], yticks: [0, 20, 40, 60, 80, 100], labels: hs, stack: [{ values: hs.map((n) => (100 * q.H[n]) / q.H[1]), color: col('--accent') }], top: hs.map((n) => ((100 * q.H[n]) / q.H[1]).toFixed(0)), xlabel: 'harmonic order' }); title(ctx, 'harmonics, % of I_1', w1 + 40, 32);
        ro.t(pct(t), 'warn'); ro.f((q.p / (3 * (V / Math.SQRT2) * r)).toFixed(2)); ro.p(f1(pk) + ' A'); ro.v(q.uc.reduce((s, v) => s + v, 0) / q.uc.length | 0 ? (q.uc.reduce((s, v) => s + v, 0) / q.uc.length).toFixed(0) + ' V' : '');
        return g;
      },
      over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau), live: 9,
    });
    addSch(host, 'brc', 'x', 330); return L;
  };

  // middle-phase injection
  SIMS.ciinj = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 700, ctl: [{ id: 'l', type: 'seg', label: 'Load of the bridge', options: [['P', 'const. power'], ['I', 'const. current'], ['R', 'resistor']], value: 'P' }, { id: 'k', label: 'Injected current', min: 0, max: 1.2, step: 0.05, value: 0, fmt: (v) => (100 * v).toFixed(0) + ' % of −G·v<sub>M</sub>' }],
    ro: [{ id: 't', label: 'THD of i<sub>a</sub>', wide: 1 }, { id: 'm', label: 'RMS of i<sub>inj</sub>' }, { id: 'g', label: 'RMS of i<sub>a</sub>' }], text: '10 kW, 311 V peak. The switching ripple is not shown.<br>Green: phase a is in the middle and carries the injected current.', steps: cfg.steps || [{ l: 'P', k: 0 }, { l: 'P', k: 1 }, { l: 'I', k: 1 }, { l: 'R', k: 1 }],
    draw({ ctx, cv, P, ro }) {
      const Q = TH.map((t) => inject(t, P.l, P.k)), ia = Q.map((q) => q.i[0]), mid = Q.map((q) => (q.M === 0 ? q.i[0] : 0)), out = Q.map((q) => (q.M === 0 ? 0 : q.i[0]));
      const g = K.stack(ctx, { x: 104, y: 6, w: cv.w - 118, h: cv.h - 46 }, { xlim: [0, 360], gap: 20, fs: 20, labx: 56, xticks: DT, rows: [vRow({ s: vRow().s.concat([{ x: dgX, y: TH.map((t) => V * tmb(t)[1]), color: col('--ink'), width: 5, nodot: 1 }]) }),
        { lab: 'i_{load}', h: 0.7, ylim: [0, 26], yticks: [[0, '0'], [20, '20']], s: [{ x: dgX, y: Q.map((q) => q.il), color: col('--s4') }] }, { lab: 'i_{inj}', h: 0.8, ylim: [-14, 14], yticks: [[10, '10'], [-10, '−10']], s: [{ x: dgX, y: Q.map((q) => q.iy), color: col('--s3') }] },
        { lab: 'i_a', h: 1.7, ylim: [-27, 27], yticks: [[21.4, '21.4'], [0, '0'], [-21.4, '−21.4']], fill: [{ x: dgX, y: out, color: col(PC[0]) + '22' }, { x: dgX, y: mid, color: col('--s3') + '66' }], s: [{ x: dgX, y: TH.map((t) => IP * Math.cos(t)), color: col('--muted'), dash: [7, 6], width: 2, nodot: 1 }, { x: dgX, y: ia, color: col(PC[0]), width: 4 }] }] });
      const t = thd(ia); ro.t(pct(t), t < 0.01 ? 'good' : t > 0.08 ? 'warn' : ''); ro.m(f1(rms(Q.map((q) => q.iy))) + ' A'); ro.g(f1(rms(ia)) + ' A');
      return g;
    },
    over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau), live: 10,
  });

  // parallel active filter
  SIMS.ciapf = (host, cfg) => {
    const L = K.lab(host, {
      side: 520, h: cfg.h || 700, ctl: [{ id: 'l', type: 'seg', label: 'Load current', options: [['b', '120° blocks'], ['p', 'capacitor pulses']], value: 'b' }, { id: 'k', label: 'Filter compensates', min: 0, max: 1, step: 0.05, value: 0, fmt: (v) => (100 * v).toFixed(0) + ' %' }], ro: [{ id: 't', label: 'THD of i<sub>S</sub>' }, { id: 'c', label: 'RMS i<sub>C</sub> / RMS i<sub>L</sub>' }, { id: 's', label: 'Filter rating / load power', wide: 1 }],
      steps: [{ l: 'b', k: 0 }, { l: 'b', k: 1 }, { l: 'p', k: 1 }],
      draw({ ctx, cv, P, ro }) {
        const q = rec(Math.pow(10, -0.5)), n = q.ia.length, iL = TH.map((t, i) => { if (P.l === 'b') { const o = order(v3(t)); return o[0] === 0 ? 1 : o[2] === 0 ? -1 : 0; } return q.ia[Math.floor(((i + 0.5) / NX) * n)] / 18; });
        let a = 0; iL.forEach((v, i) => { a += (2 * v * Math.cos(TH[i])) / NX; }); const iC = iL.map((v, i) => P.k * (v - a * Math.cos(TH[i]))), iS = iL.map((v, i) => v - iC[i]), y = P.l === 'b' ? 1.5 : 2.9, r = rms(iC) / rms(iL);
        const mk1 = (lab, d, c, hh) => ({ lab, h: hh || 1, ylim: [-y, y], fill: { x: dgX, y: d, color: col(c) + '20' }, s: [{ x: dgX, y: d, color: col(c), width: 3.6 }] });
        const g = K.stack(ctx, { x: 70, y: 6, w: cv.w - 84, h: cv.h - 46 }, { xlim: [0, 360], gap: 24, fs: 22, xticks: DT, rows: [mk1('i_L', iL, '--s1'), mk1('i_C', iC, '--s3'), mk1('i_S', iS, '--accent')] });
        const t = thd(iS); ro.t(pct(t), t < 0.01 ? 'good' : 'warn'); ro.c(pct(r)); ro.s(pct(rms(iC) / (a / Math.SQRT2)) + ' (P = 100 %)');
        return g;
      },
      over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau), live: 10,
    });
    addSch(host, 'apf', 'x', 370); return L;
  };

  // third harmonic, equal share
  const best = K.lin(0, 1.5, 61).map((A) => [A, 100 * thd(TH.map((t) => third(t, A, 0).ia))]);
  SIMS.cih3 = (host, cfg) => {
    const L = K.lab(host, {
      side: 560, h: cfg.h || 700, ctl: [{ id: 'a', label: 'Amplitude of i<sub>h</sub>', min: 0, max: 1.5, step: 0.05, value: 0, fmt: (v) => v.toFixed(2) + ' I<sub>o</sub>' }, { id: 'p', label: 'Phase error of i<sub>h</sub>', min: -90, max: 90, step: 5, value: 0, fmt: (v) => v + '°' }], ro: [{ id: 't', label: 'THD of i<sub>a</sub>' }, { id: 'y', label: 'Peak of i<sub>y</sub> per phase' }], steps: [{ a: 0, p: 0 }, { a: 0.75, p: 0 }, { a: 1.5, p: 0 }, { a: 0.75, p: 60 }],
      draw({ ctx, cv, P, ro }) {
        const Q = TH.map((t) => third(t, P.a, P.p)), ia = Q.map((q) => q.ia), w1 = Math.round(cv.w * 0.6), t = thd(ia), f = fund(ia);
        const g = K.stack(ctx, { x: 88, y: 6, w: w1 - 100, h: cv.h - 46 }, { xlim: [0, 360], gap: 22, fs: 20, labx: 40, xticks: [[0, '0°'], [120, '120°'], [240, '240°'], [360, '']], rows: [{ lab: 'i_h', h: 0.6, ylim: [-1.6, 1.6], s: [{ x: dgX, y: Q.map((q) => q.ih), color: col('--s3') }] }, { lab: 'i_P, i_N', h: 0.9, ylim: [-0.7, 2.7], yticks: [], s: [{ x: dgX, y: Q.map((q) => 1 + q.ih), color: col('--s4') }, { x: dgX, y: Q.map((q) => 1 - q.ih), color: col('--lvL') }] },
          { lab: 'i_a', h: 1.7, ylim: [-1.6, 1.6], yticks: [[1, '1'], [0, '0'], [-1, '−1']], s: [{ x: dgX, y: TH.map((q) => f * Math.cos(q)), color: col('--muted'), dash: [7, 6], width: 2, nodot: 1 }, { x: dgX, y: ia, color: col(PC[0]), width: 4 }] }] });
        const o = K.plot(ctx, { x: w1 + 66, y: 44, w: cv.w - w1 - 84, h: cv.h - 114 }, { xlim: [0, 1.5], ylim: [0, 40], xticks: [0, 0.5, 1, 1.5], yticks: [0, 10, 20, 30, 40], ylabel: 'THD of i_a, %'.replace('_a', 'a'), ylabelOff: 46, xlabel: 'amplitude of i_h / I_o'.replace(/_/g, ''), hlines: [{ v: 5.12, dash: [6, 6] }], series: [{ x: best.map((q) => q[0]), y: best.map((q) => q[1]), color: col('--accent'), width: 3.6 }] });
        ctx.fillStyle = col('--accent'); ctx.beginPath(); ctx.arc(o.X(P.a), o.Y(Math.min(40, 100 * t)), 10, 0, 7); ctx.fill(); ro.t(pct(t), t < 0.06 ? 'good' : 'warn'); ro.y(((2 / 3) * P.a).toFixed(2) + ' I<sub>o</sub>');
        return g;
      },
      over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau), live: 10,
    });
    addSch(host, 'h3', 'x', 430); return L;
  };

  // SWISS rectifier over the line period
  SIMS.cisw = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 700, ctl: [{ id: 'v', label: 'Output voltage V<sub>o</sub>', min: 200, max: 466, step: 2, value: 400, fmt: (v) => v + ' V' }, { id: 'm', type: 'seg', label: 'Duties', options: [[1, 'with injection'], [0, 'd<sub>P</sub> = d<sub>N</sub>']], value: 1 }],
    ro: [{ id: 't', label: 'THD of the average i<sub>a</sub>' }, { id: 'i', label: 'dc current, 10 kW' }, { id: 'd', label: 'Highest duty' }, { id: 'n', label: 'RMS of i<sub>Y</sub>' }], text: 'The pulses of i<sub>a</sub> are drawn at 3 kHz to make them visible. A real converter switches much faster.', steps: cfg.steps || [{ v: 400, m: 0 }, { v: 400, m: 1 }, { v: 466, m: 1 }, { v: 230, m: 1 }],
    draw({ ctx, cv, P, ro }) {
      const m = P.v / (1.5 * V), I = P0 / P.v, D = TH.map((t) => { if (P.m) return swiss(t, m); const q = tmb(t), d = P.v / (V * (q[0] - q[2])); return { dp: d, dm: d }; });
      const avg = [0, 1, 2].map((k) => TH.map((t, i) => { const o = order(v3(t)), d = D[i]; return o[0] === k ? d.dp * I : o[2] === k ? -d.dm * I : (d.dm - d.dp) * I; }));
      const n = 5760, px = [], py = []; for (let i = 0; i < n; i++) { const dg = ((i + 0.5) * 360) / n, t = dg * RAD, o = order(v3(t)), d = D[Math.floor((i * NX) / n)], c = Math.abs(((i * 60) / n) % 1 * 2 - 1), qp = c < d.dp ? 1 : 0, qm = c < d.dm ? 1 : 0; px.push(dg); py.push(I * (o[0] === 0 ? qp : o[2] === 0 ? -qm : qm - qp)); }
      const lim = I * 1.12, g = K.stack(ctx, { x: 128, y: 6, w: cv.w - 142, h: cv.h - 46 }, { xlim: [0, 360], gap: 20, fs: 20, labx: 58, xticks: DT, rows: [vRow({ h: 1 }), { lab: 'd_P, d_N', h: 0.9, ylim: [0, 1.08], yticks: [[0, '0'], [1, '1', 1]], s: [{ x: dgX, y: D.map((q) => q.dp), color: col('--s4'), width: 7 }, { x: dgX, y: D.map((q) => q.dm), color: col('--lvL'), width: 3.4 }] },
        { lab: 'i_a', h: 1.5, ylim: [-lim, lim], yticks: [[I, f1(I)], [0, '0'], [-I, '−' + f1(I)]], s: [{ x: px, y: py, step: 1, color: col(PC[0]) + '66', width: 1.2, nodot: 1 }, { x: dgX, y: avg[0], color: col(PC[0]), width: 4 }] }, { lab: 'i_{a,b,c}', h: 1.1, ylim: [-26, 26], yticks: [[21.4, '21.4'], [-21.4, '−21.4']], s: [0, 1, 2].map((k) => ({ x: dgX, y: avg[k], color: col(PC[k]), width: 3.2 })) }] });
      const t = thd(avg[0]); ro.t(pct(t), t < 0.01 ? 'good' : 'warn'); ro.i(f1(I) + ' A'); ro.d(Math.max(...D.map((q) => Math.max(q.dp, q.dm))).toFixed(2)); ro.n(f1(rms(D.map((q) => (q.dp - q.dm) * I))) + ' A');
      return g;
    },
    over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau), live: 11,
  });

  // the two stages with the waveforms of each interface below the blocks
  SIMS.cichain = function (host, cfg) {
    host.classList.add('sim', 'sim-col'); host.style.display = 'flex';
    const c3 = window.CIRC.draw('chain', {}), c1 = window.CIRC.draw('chain1', {}), W = 1472, H = cfg.h || 380, cv = K.canvas(W, H), box = h('div', { style: { height: '351px', flex: 'none' } }, c3.el), cap = h('div', { class: 'modecap', style: { minHeight: 0, textAlign: 'center' } }); let k = 0;
    host.append(box, cv.el, cap); const st = [['inv', 3, '<b>Inverter, three phases:</b> dc in, two shaped rails out, sine waves after the unfolder'], ['rect', 3, '<b>Rectifier, three phases:</b> the same blocks, power flows to the left, the unfolder becomes a folder'], ['inv', 1, '<b>Inverter, one phase:</b> each converter shapes one half wave; the paths show the positive one']];
    const PL = [[70, 250, 'V_{dc}'], [560, 380, 'T, M, B against the neutral'], [1086, 340, 'ac side']];
    function paint() {
      const [s0, n, t] = st[k], c = n === 3 ? c3 : c1; c.set(s0); box.replaceChildren(c.el); cap.innerHTML = t; cv.clear(); const ctx = cv.ctx, X = D1, one = X.map((d) => Math.abs(Math.sin(d * RAD)));
      const mid = n === 3 ? [0, 1, 2].map((j) => ({ x: X, y: env(j), color: col(TC[j]), width: 3.4 })) : [{ x: X, y: one, color: col(TC[0]), width: 3.4 }, { x: [0, 360], y: [0, 0], color: col(TC[1]), width: 3.4 }, { x: X, y: one.map((v) => -v), color: col(TC[2]), width: 3.4 }];
      const ac = n === 3 ? [0, 1, 2].map((j) => ({ x: X, y: X.map((d) => v3(d * RAD)[j]), color: col(PC[j]), width: 3.4 })) : [{ x: X, y: X.map((d) => Math.sin(d * RAD)), color: col('--accent'), width: 3.4 }];
      [[{ x: [0, 360], y: [0.7, 0.7], color: col('--ink'), width: 3.4 }], mid, ac].forEach((q, i) => { const [x, w, lab] = PL[i]; title(ctx, lab, x, 20); K.stack(ctx, { x, y: 44, w, h: H - 84 }, { xlim: [0, 360], xticks: i ? [[0, '0'], [180, '10 ms'], [360, '20 ms']] : [[0, ''], [360, '']], rows: [{ lab: '', ylim: [-1.12, 1.12], s: q }] }); });
    }
    K.onTheme(paint); return { steps: 2, step(q) { k = Math.min(q, 2); paint(); } };
  };

  // which stage for which dc voltage
  const TN = { bkC: 'buck, C', bk: 'buck', bst: 'boost', bbC: 'buck-boost, C', bb: 'buck-boost' };
  SIMS.cirange = (host, cfg) => {
    let fig = null, cur = '';
    const L = K.lab(host, {
      side: 560, h: cfg.h || 700, ctl: [{ id: 't', type: 'seg', label: 'Regulation stage (C: with split capacitors)', options: TYPES.map((t) => [t, TN[t]]), value: 'bk' }, { id: 'n', type: 'seg', label: 'Unfolder', options: [[1, 'single phase'], [3, 'three phases']], value: 3 }, { id: 'v', label: 'dc voltage V<sub>dc</sub>', min: 200, max: 1000, step: 10, value: 700, fmt: (v) => v + ' V' }],
      ro: [{ id: 'k', label: 'At this voltage' }, { id: 'r', label: 'Usable range of V<sub>dc</sub>' }], steps: cfg.steps || [{ t: 'bk', n: 3, v: 700 }, { t: 'bkC', n: 3, v: 700 }, { t: 'bst', n: 3, v: 400 }, { t: 'bst', n: 1, v: 200 }, { t: 'bb', n: 1, v: 250 }],
      draw({ ctx, cv, P, ro }) {
        const X = P.n === 3 ? TH.map((t) => { const q = tmb(t); return [V * (q[0] - q[1]), V * (q[1] - q[2]), q[0], -q[2]]; }) : TH.map((t) => { const s = Math.sin(t) * V; return [Math.max(0, s), Math.max(0, -s), 0, 0]; });
        const LIM = { bkC: [P.n === 3 ? 3 * V : 2 * V, 1e9], bk: [P.n === 3 ? Math.sqrt(3) * V : V, 1e9], bst: P.n === 3 ? [0, 1.5 * V] : [1, 0], bbC: [0, 1e9], bb: [0, 1e9] }[P.t], ok = P.v >= LIM[0] - 0.5 && P.v <= LIM[1] + 0.5;
        const M = (2 * P.v) / (3 * V); const Dy = X.map((q) => (P.t === 'bst' ? (P.n === 3 ? { s: [1, 1], p: [1 - M * q[2], 1 - M * q[3]] } : { s: [1, 1], p: [1 - P.v / Math.max(q[0], 1), 1 - P.v / Math.max(q[1], 1)] }) : duty(P.t, P.v, q[0], q[1])));
        const bad = Dy.map((q) => { const a = q.s.concat(q.p); return a.some((z) => z > 1.0005 || z < -0.0005) || (P.t === 'bk' && q.s[0] + q.s[1] > 1.0005); }), cl = (y) => y.map((v) => K.clamp(v, -0.2, 1.35));
        const E = P.t === 'bkC' || P.t === 'bbC' ? P.v / 2 : P.v, bands = []; let s0 = null; bad.forEach((b, i) => { if (b && s0 == null) s0 = i; if ((!b || i === NX - 1) && s0 != null) { bands.push({ x0: DEG[s0], x1: DEG[i], color: col('--bad') + '1e' }); s0 = null; } });
        const only = P.t === 'bst' ? 'p' : 's', rows = [{ lab: '', h: 1.2, ylim: [0, 1030], yticks: [[0, '0'], [E, E + ' V', 1]], s: [{ x: dgX, y: X.map((q) => q[0]), color: col('--s4'), width: 3.6 }, { x: dgX, y: X.map((q) => q[1]), color: col('--lvL'), width: 3.6 }].concat(P.t === 'bk' || P.t === 'bb' ? [{ x: dgX, y: X.map((q) => q[0] + q[1]), color: col('--muted'), dash: [7, 6], width: 2.4 }] : []) },
          { lab: '', h: 1, ylim: [-0.2, 1.35], yticks: [[0, '0'], [1, '1', 1]], s: [{ x: dgX, y: cl(Dy.map((q) => q[only][0])), color: col('--s4'), width: 3.6 }, { x: dgX, y: cl(Dy.map((q) => q[only][1])), color: col('--lvL'), width: 3.6 }].concat(P.t[1] === 'b' ? [{ x: dgX, y: Dy.map((q) => Math.max(q.p[0], q.p[1])), color: col('--accent'), width: 3.6 }] : []) }];
        const g = K.stack(ctx, { x: 92, y: 36, w: cv.w - 106, h: cv.h - 78 }, { xlim: [0, 360], gap: 50, fs: 19, labx: 50, xticks: DT, bands, rows });
        title(ctx, 'v_{TM} (orange), v_{MB} (blue), V' + (P.t === 'bk' || P.t === 'bb' ? '; dashed: their sum' : ''), 92, 17); title(ctx, P.t === 'bst' ? 'duty of the shunt switches Q1 (orange), Q2 (blue)' : P.t[1] === 'b' ? 'buck duty, upper (orange), lower (blue); red: boost duty' : 'duty, upper cell (orange), lower cell (blue)', 92, g.rows[1].top - 20);
        ro.k(ok ? 'works' : 'does not work', ok ? 'good' : 'warn'); ro.r(P.t === 'bst' ? (P.n === 3 ? '≤ ' + LIM[1].toFixed(0) + ' V' : 'none') : LIM[0] ? '≥ ' + LIM[0].toFixed(0) + ' V' : 'any');
        if (fig && cur !== P.t) { cur = P.t; const q = window.CIRC.draw('r_' + P.t, { state: 'x' }); fig.replaceChildren(q.el); }
        return g;
      },
      over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau), live: 10,
    });
    fig = h('div', { style: { height: '480px', flex: 'none' } }); host.querySelector('.lab-side').append(fig); cur = L.P.t; fig.append(window.CIRC.draw('r_' + cur, { state: 'x' }).el); return L;
  };

  // family map
  const FAM = [
    ['bkC', 'Buck, split capacitors', ['Author’s proposal', 'Two independent buck converters. The capacitor midpoint is the neutral, so the potential of the source is fixed. Needs V<sub>dc</sub> above 2·311 = 622 V.'], ['Author’s proposal', 'Simple, but one capacitor must cover 1.5·V̂ alone. It needs V<sub>dc</sub> above 933 V.']],
    ['bk', 'Buck, no capacitors', ['H5 inverter', 'The H5 of 2008, with one inductor in the phase wire, belongs here. Needs V<sub>dc</sub> above 311 V.'], ['Author’s proposal, patented', 'Three fast switches and twelve 50 Hz switches. Needs V<sub>dc</sub> above √3·311 = 539 V.']],
    ['bst', 'Boost', ['Not applicable', 'The rail voltage must fall to zero in every half wave. A boost converter cannot go below V<sub>dc</sub>.'], ['Inverse SWISS rectifier', 'The mirror image of the SWISS rectifier of 2012. V<sub>dc</sub> must stay below 1.5·311 = 467 V.']],
    ['bbC', 'Buck-boost, split capacitors', ['Aalborg inverter', 'Published in 2013. Each half wave uses one half of V<sub>dc</sub>.'], ['Author’s proposal', 'Works at any V<sub>dc</sub>. Boost is needed below 933 V.']],
    ['bb', 'Buck-boost, no capacitors', ['Ankara inverter', 'The author’s inverter, patented. Each half wave uses the full V<sub>dc</sub>, and there is no midpoint to balance.'], ['Author’s proposal, patented', 'Works at any V<sub>dc</sub>. Boost is needed below 539 V.']],
  ];
  SIMS.cifam = function (host, cfg) {
    host.classList.add('sim'); host.style.gridTemplateColumns = '640px 1fr'; host.style.gap = '28px';
    const cells = [], tb = h('table', { class: 'fam' }, h('tr', { html: '<th>Regulation stage</th><th>Single-phase unfolder</th><th>Three-phase unfolder</th>' })), fig = h('div', { style: { height: (cfg.fh || 480) + 'px', flex: 'none' } }), cap = h('div', { class: 'famcap' });
    FAM.forEach(([t, n, a, b]) => { const tr = h('tr', null, h('td', { class: 'hd', html: n })); [a, b].forEach((q, j) => { const td = h('td', { class: 'go' + (q[0] === 'Not applicable' ? ' na' : ''), html: q[0].startsWith('Author') ? q[0] : `<b>${q[0]}</b>` }); if (td.classList.contains('na')) td.innerHTML = q[0]; td.addEventListener('click', () => show(t, j)); cells.push([t, j, td, q, n]); tr.append(td); }); tb.append(tr); });
    host.append(h('div', { class: 'sim-col', style: { justifyContent: 'center' } }, tb), h('div', { class: 'sim-col', style: { justifyContent: 'center' } }, fig, cap));
    function show(t, j) { cells.forEach((c) => { const on = c[0] === t && c[1] === j; c[2].classList.toggle('cur', on); if (on) cap.innerHTML = `<b>${c[4]} + ${j ? 'three-phase' : 'single-phase'} unfolder: ${c[3][0]}.</b> ${c[3][1]}`; }); fig.replaceChildren(window.CIRC.draw('f_' + t + '_' + (j ? 3 : 1), { state: 'on' }).el); }
    const st = cfg.steps || [['bk', 0], ['bst', 1], ['bst', 0], ['bbC', 0], ['bb', 0], ['bk', 1]]; return { steps: st.length - 1, step(k) { show(...st[Math.min(k, st.length - 1)]); } };
  };
})();
