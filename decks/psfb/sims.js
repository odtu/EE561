/* PSFB: circuits, waveforms and labs. SI units. K = Np/Ns, Lr on the primary, time origin t0 = turn-off of Q1 (leading leg).
   Example data from the source: K = 3, Lr = 24 µH, Lf = 75 µH, fs = 100 kHz, 54 V, 10 A, IRF840 with Coss(25 V) = 310 pF. */
(function () {
  'use strict';
  const PI = Math.PI, col = (n) => K.css(n);
  const KT = 3, LR = 24e-6, LF = 75e-6, FS = 1e5, VO = 54, IO = 10;
  const Ceq = (V) => (4 / 3) * 310e-12 * Math.sqrt(25 / V); // energy-equivalent capacitance per switch, eq. 3.55

  // ---------- switched model: both legs with 2C at the node, ideal diodes, Lr + reflected Lf ----------
  // gate(t) → [a, b]: 1 upper switch on, −1 lower switch on, 0 none. s = {vA, vB, ip, iL, m}, m = 1: DR1 only, −1: DR2 only, 0: both
  function run(p, gate, s, T, dt) {
    const o = { t: [], vA: [], vB: [], vAB: [], ip: [], iL: [], vr: [], m: [] }, n = Math.round(T / dt);
    let { vA, vB, ip, iL, m } = s; const { Vin, Vo, Lr, Lf, K: k, C } = p, Lt = Lr + k * k * Lf;
    for (let i = 0; i <= n; i++) {
      const t = i * dt, [ga, gb] = gate(t);
      if (ga) vA = ga > 0 ? Vin : 0; if (gb) vB = gb > 0 ? Vin : 0;
      const v = vA - vB; let vr = 0;
      if (m) { const di = (m * v - k * Vo) / Lt, vp = m * v - Lr * di; if (vp < -1e-6) m = 0; else vr = vp / k; }
      o.t.push(t); o.vA.push(vA); o.vB.push(vB); o.vAB.push(v); o.ip.push(ip); o.iL.push(iL); o.vr.push(vr); o.m.push(m);
      if (m) { ip += (m * (m * v - k * Vo) / Lt) * dt; iL = Math.abs(ip) * k; }
      else { ip += ((v - (p.Rd && !ga && !gb ? p.Rd * ip : 0)) / Lr) * dt; iL -= (Vo / Lf) * dt; if (iL < 0) iL = 0; if (ip >= iL / k && v > 0) { m = 1; ip = iL / k; } else if (ip <= -iL / k && v < 0) { m = -1; ip = -iL / k; } }
      if (!ga) vA = K.clamp(vA - (ip * dt) / (2 * C), 0, Vin); if (!gb) vB = K.clamp(vB + (ip * dt) / (2 * C), 0, Vin);
    }
    o.end = { vA, vB, ip, iL, m }; return o;
  }
  // periodic steady state for a given D (fraction of the half period with vAB ≠ 0) and Io; returns one half period from t0
  function steady(p) {
    const Th = 0.5 / p.fs, t2 = (1 - p.D) * Th, dt = p.dt || Th / 2500, g = (t) => [t < p.tdA ? 0 : -1, t < t2 ? -1 : t < t2 + p.tdB ? 0 : 1];
    let Vo = (p.D * p.Vin) / p.K, i0 = p.Io, o;
    for (let k = 0; k < 8; k++) { o = run(Object.assign({}, p, { Vo }), g, { vA: p.Vin, vB: 0, ip: i0 / p.K, iL: i0, m: 1 }, Th, dt); const n = o.t.length, av = (a) => a.reduce((x, y) => x + y, 0) / n; Vo = 0.4 * Vo + 0.6 * av(o.vr); i0 += p.Io - av(o.iL) + 0; if (i0 < 0.02) i0 = 0.02; }
    const first = (f, a) => { for (let i = a || 0; i < o.t.length; i++) if (f(i)) return i; return o.t.length - 1; };
    const i1 = first((i) => o.vA[i] <= 0), i2 = first((i) => o.t[i] >= t2), i3 = first((i) => o.vB[i] >= p.Vin, i2), i4 = first((i) => o.ip[i] <= 0, i2), i5 = first((i) => o.m[i] === -1, i2);
    return Object.assign(o, { Vo, Th, t1: o.t[i1], t2, t3: o.t[i3], t4: o.t[i4], t5: o.t[i5], I1: o.ip[0], I2: o.ip[i2] });
  }
  // extend a half period by symmetry over [a, b]
  function ext(o, p, a, b) {
    const r = { t: [], vAB: [], ip: [], vr: [], iL: [] }, n = o.t.length - 1, dt = o.Th / n;
    for (let j = Math.round(a / dt); j <= Math.round(b / dt); j++) { const h = Math.floor(j / n), i = j - h * n, s = h % 2 ? -1 : 1; r.t.push(j * dt); r.vAB.push(s * o.vAB[i]); r.ip.push(s * o.ip[i]); r.vr.push(o.vr[i]); r.iL.push(o.iL[i]); }
    return r;
  }
  const dloss = (Lr, Io, Vin, k) => (4 * Lr * Io * FS) / (k * Vin);
  const lagMin = (Vin, Lr, k) => k * Vin * Math.sqrt((2 * Ceq(Vin)) / Lr);
  const leadMin = (Vin, td, k) => (2 * Ceq(Vin) * Vin * k) / td;
  function lag(Vin, Io, Lr, k) { const C = Ceq(Vin), Z = Math.sqrt(Lr / (2 * C)), w = 1 / Math.sqrt(2 * Lr * C), I2 = Io / k, ok = Z * I2 >= Vin; const t23 = ok ? Math.asin(Vin / (Z * I2)) / w : null, I3 = ok ? I2 * Math.cos(w * t23) : 0; return { C, Z, w, I2, ok, t23, I3, t24: ok ? t23 + (Lr * I3) / Vin : null, pk: Z * I2 }; }
  window.PSFB = { run, steady, ext, Ceq, dloss, lagMin, leadMin, lag };

  // ---------- circuits ----------
  const N = { A: [245, 175], B: [415, 295] };
  CIRCS.psfb = {
    title: 'Phase-shifted full bridge with output capacitances and full-wave rectifier', vb: '-20 15 1050 440',
    parts: [['V', 'V_in', 40, 235, { side: 'right', pol: 1 }],
      ['sw', 'Q1', 160, 115, { lab: '' }], ['sw', 'Q3', 160, 355, { lab: '' }], ['sw', 'Q2', 330, 115, { lab: '' }], ['sw', 'Q4', 330, 355, { lab: '' }],
      ['C', 'C_1', 245, 107, { len: 80, k: 0.75, side: 'left' }], ['C', 'C_3', 245, 363, { len: 80, k: 0.75, side: 'left' }], ['C', 'C_2', 415, 107, { len: 80, k: 0.75 }], ['C', 'C_4', 415, 363, { len: 80, k: 0.75 }],
      ['L', 'L_r', 505, 175, { rot: -90, len: 90 }], ['xf', 'T', 610, 235, { ct: 1, len: 120, lab: 'K : 1' }],
      ['d', 'D_R1', 700, 95, { rot: 90, len: 80 }], ['d', 'D_R2', 700, 375, { rot: 90, len: 80, side: 'bottom' }],
      ['L', 'L_f', 835, 95, { rot: -90, len: 90 }], ['C', 'C_f', 905, 165, { len: 140, side: 'left' }], ['R', 'R', 975, 165, { len: 140, lab: 'R' }]],
    wires: [['V_in.a', [40, 40], [415, 40], 'C_2.a'], ['V_in.b', [40, 430], [415, 430], 'C_4.b'], [[160, 40], 'Q1.a'], [[330, 40], 'Q2.a'], [[245, 40], 'C_1.a'], [[160, 430], 'Q3.b'], [[330, 430], 'Q4.b'], [[245, 430], 'C_3.b'],
      ['Q1.b', 'Q3.a'], ['Q2.b', 'Q4.a'], ['C_1.b', 'C_3.a'], ['C_2.b', 'C_4.a'], [[160, 175], 'L_r.a'], ['L_r.b', 'Tp.a'], [[330, 295], 'Tp.b'],
      ['Ts1.a', [638, 95], 'D_R1.b'], ['Ts2.b', [638, 375], 'D_R2.b'], ['D_R1.a', 'L_f.a'], ['D_R2.a', [765, 375], [765, 95]], ['L_f.b', [975, 95]], [[638, 235], [975, 235]]],
    dots: [[160, 40], [245, 40], [330, 40], [160, 430], [245, 430], [330, 430], [160, 175], [245, 175], [330, 295], [415, 295], [765, 95], [905, 95], [905, 235], [638, 235]],
    labels: [[122, 88, 'Q_1', {}], [122, 328, 'Q_3', {}], [292, 88, 'Q_2', {}], [292, 328, 'Q_4', {}], [146, 180, 'A', { an: 'end' }], [316, 300, 'B', { an: 'end' }], [452, 160, 'i_p', {}]],
    states: {},
  };
  const vin = ['V_in', [40, 40]], ret = [[40, 430], 'V_in.b'], toA = [[160, 175], 'L_r', 'Tp', [330, 295]];
  const load = [[765, 95], 'L_f', [975, 95], 'R', [975, 235], [638, 235]];
  const s1 = { p: ['Ts1', [638, 95], 'D_R1'].concat(load, ['Ts1.b']), c: 2 }, s2 = { p: ['Ts2', [638, 375], 'D_R2', [765, 375]].concat(load, ['Ts2.a']), c: 2 };
  const vt = (t) => [[500, 262, t, {}]];
  Object.assign(CIRCS.psfb.states, {
    m0: { on: ['Q1', 'Q4'], flow: [{ p: vin.concat([[160, 40], 'Q1'], toA, ['Q4', [330, 430]], ret) }, s1], txt: vt('v_{AB} = +V_{in}') },
    m1: { on: ['Q4'], flow: [{ p: vin.concat([[245, 40], 'C_1', [245, 175], 'L_r', 'Tp', [330, 295], 'Q4', [330, 430]], ret) }, { p: [[330, 430], [245, 430], 'C_3', [245, 175]], c: 1 }, s1], txt: vt('v_{AB}: V_{in} → 0') },
    m2: { on: ['Q3', 'Q4'], flow: [{ p: [[330, 430], [160, 430], 'Q3:d'].concat(toA, ['Q4', [330, 430]]) }, s1], txt: vt('v_{AB} = 0') },
    m3: { on: ['Q3'], flow: [{ p: [[415, 430], [160, 430], 'Q3'].concat([[160, 175], 'L_r', 'Tp', [415, 295], 'C_4', [415, 430]]) }, { p: [[415, 295], 'C_2', [415, 40], [40, 40], 'V_in', [40, 430], [160, 430]] }, s1, s2], txt: vt('v_{AB}: 0 → −V_{in}') },
    m4: { on: ['Q3', 'Q2'], flow: [{ p: [[160, 430], 'Q3'].concat(toA, ['Q2:d', [330, 40], [40, 40], 'V_in', [40, 430], [160, 430]]) }, s1, s2], txt: vt('v_{AB} = −V_{in}') },
    m5: { on: ['Q2', 'Q3'], flow: [{ p: vin.concat([[330, 40], 'Q2', [330, 295], 'Tp', 'L_r', [160, 175], 'Q3', [160, 430]], ret) }, s1, s2], txt: vt('v_{AB} = −V_{in}') },
    m6: { on: ['Q2', 'Q3'], flow: [{ p: vin.concat([[330, 40], 'Q2', [330, 295], 'Tp', 'L_r', [160, 175], 'Q3', [160, 430]], ret) }, s2], txt: vt('v_{AB} = −V_{in}') },
  });

  // bridge only, for the switching states
  CIRCS.fbst = {
    title: 'Full bridge switching state', vb: '-8 15 396 440',
    parts: [['V', 'V_in', 30, 235, { pol: 1 }], ['sw', 'Q_1', 140, 115], ['sw', 'Q_3', 140, 355], ['sw', 'Q_2', 250, 115], ['sw', 'Q_4', 250, 355], ['L', 'T_r', 365, 235, { len: 90, turns: 5, side: 'left' }]],
    wires: [['V_in.a', [30, 40], [250, 40], 'Q_2.a'], ['V_in.b', [30, 430], [250, 430], 'Q_4.b'], [[140, 40], 'Q_1.a'], [[140, 430], 'Q_3.b'], ['Q_1.b', 'Q_3.a'], ['Q_2.b', 'Q_4.a'], [[140, 190], [365, 190]], [[250, 280], [365, 280]]],
    dots: [[140, 40], [140, 430], [140, 190], [250, 280]], labels: [[126, 196, 'A', { an: 'end' }], [236, 286, 'B', { an: 'end' }]],
    states: {
      p: { on: ['Q_1', 'Q_4'], flow: [['V_in', [30, 40], [140, 40], 'Q_1', [140, 190], [365, 190], 'T_r', [365, 280], [250, 280], 'Q_4', [250, 430], [30, 430], 'V_in.b']] },
      zt: { on: ['Q_1', 'Q_2'], flow: [[[140, 40], 'Q_1', [140, 190], [365, 190], 'T_r', [365, 280], [250, 280], 'Q_2', [250, 40], [140, 40]]] },
      zb: { on: ['Q_3', 'Q_4'], flow: [[[140, 430], 'Q_3', [140, 190], [365, 190], 'T_r', [365, 280], [250, 280], 'Q_4', [250, 430], [140, 430]]] },
      n: { on: ['Q_2', 'Q_3'], flow: [['V_in', [30, 40], [250, 40], 'Q_2', [250, 280], [365, 280], 'T_r', [365, 190], [140, 190], 'Q_3', [140, 430], [30, 430], 'V_in.b']] },
    },
  };

  // rectifiers
  CIRCS.rfw = {
    title: 'Full-wave rectifier', vb: '20 0 470 330',
    parts: [['xf', 'T', 90, 165, { ct: 1, len: 120 }], ['d', 'D_R1', 190, 45, { rot: 90, len: 80 }], ['d', 'D_R2', 190, 285, { rot: 90, len: 80, side: 'top' }], ['L', 'L_f', 330, 45, { rot: -90, len: 90 }], ['R', 'R', 430, 105, { len: 120, lab: '' }]],
    wires: [['Ts1.a', [118, 45], 'D_R1.b'], ['Ts2.b', [118, 285], 'D_R2.b'], ['D_R1.a', 'L_f.a'], ['D_R2.a', [260, 285], [260, 45]], ['L_f.b', 'R.a'], [[118, 165], 'R.b'], ['Tp.a', [40, 105]], ['Tp.b', [40, 225]]], dots: [[260, 45], [118, 165]], terms: [[40, 105], [40, 225]],
    states: { p: { flow: [{ p: ['Ts1', [118, 45], 'D_R1', 'L_f', [430, 45], 'R', [430, 165], 'Ts1.b'], c: 2 }] } },
  };
  CIRCS.rfb = {
    title: 'Full-bridge rectifier', vb: '20 0 470 330',
    parts: [['xf', 'T', 90, 165, { len: 120 }], ['d', 'D_1', 190, 90, { len: 90 }], ['d', 'D_3', 190, 240, { len: 90 }], ['d', 'D_2', 265, 90, { len: 90 }], ['d', 'D_4', 265, 240, { len: 90 }], ['L', 'L_f', 345, 45, { rot: -90, len: 90 }], ['R', 'R', 430, 165, { len: 240, lab: '' }]],
    wires: [['D_1.a', [190, 45], 'L_f.a'], ['D_2.a', [265, 45]], ['L_f.b', 'R.a'], ['D_3.b', [190, 285], 'R.b'], ['D_4.b', [265, 285]], ['D_1.b', 'D_3.a'], ['D_2.b', 'D_4.a'], ['Ts.a', [118, 145], [190, 145]], ['Ts.b', [118, 185], [265, 185]], ['Tp.a', [40, 105]], ['Tp.b', [40, 225]]], dots: [[265, 45], [265, 285], [190, 145], [265, 185]], terms: [[40, 105], [40, 225]],
    states: { p: { flow: [{ p: [[118, 145], [190, 145], 'D_1', [190, 45], 'L_f', [430, 45], 'R', [430, 285], [265, 285], 'D_4', [265, 185], [118, 185]], c: 2 }] } },
  };
  CIRCS.rfb.wires = CIRCS.rfb.wires.filter((w) => w[0] !== 'Ts.a' && w[0] !== 'Ts.b').concat([['Ts.a', [150, 105], [150, 145], [190, 145]], ['Ts.b', [150, 225], [150, 185], [265, 185]]]);
  CIRCS.rfb.states.p.flow[0].p = ['Ts', [150, 105], [150, 145], [190, 145], 'D_1', [190, 45], 'L_f', [430, 45], 'R', [430, 285], [265, 285], 'D_4', [265, 185], [150, 185], [150, 225], 'Ts.b'];
  CIRCS.rcd = {
    title: 'Current-doubler rectifier', vb: '20 0 470 330',
    parts: [['xf', 'T', 90, 165, { len: 120 }], ['d', 'D_1', 190, 105, { len: 120 }], ['d', 'D_2', 190, 225, { rot: 180, len: 120 }], ['L', 'L_f1', 280, 45, { rot: -90, len: 90 }], ['L', 'L_f2', 280, 285, { rot: -90, len: 90 }], ['R', 'R', 430, 105, { len: 120, lab: '' }]],
    wires: [['Ts.a', [118, 45], 'L_f1.a'], ['Ts.b', [118, 285], 'L_f2.a'], ['L_f1.b', 'R.a'], ['L_f2.b', [355, 285], [355, 45]], [[190, 165], 'R.b'], ['Tp.a', [40, 105]], ['Tp.b', [40, 225]]], dots: [[190, 45], [190, 285], [190, 165], [355, 45]], terms: [[40, 105], [40, 225]],
    states: { p: { flow: [{ p: ['Ts', [118, 45], 'L_f1', [430, 45], 'R', [430, 165], [190, 165], 'D_2', [190, 285], [118, 285], 'Ts.b'], c: 2 }, { p: [[190, 285], 'L_f2', [355, 285], [355, 45]], c: 3 }] } },
  };

  // what pushes each node
  CIRCS.eqlead = {
    title: 'Leading transition: current source and two capacitors', vb: '0 5 560 330',
    parts: [['C', 'C_1', 180, 95, { len: 110, side: 'left' }], ['C', 'C_3', 180, 235, { len: 110, side: 'left' }], ['I', 'I_1', 400, 235, { len: 110, val: 'load current ÷ K' }]],
    wires: [[[60, 40], [180, 40]], ['C_1.b', 'C_3.a'], [[60, 290], [400, 290]], [[180, 165], [400, 165], [400, 180]]], dots: [[180, 165], [180, 290]], terms: [[60, 40, '+V_{in}', 'bottom'], [60, 290, '0', 'top']], labels: [[196, 158, 'A', { an: 'start' }]],
    states: { p: { flow: [[[60, 40], [180, 40], 'C_1', [180, 165], [400, 165], 'I_1', [400, 290]], [[400, 290], [180, 290], 'C_3', [180, 165]]] } },
  };
  CIRCS.eqlag = {
    title: 'Lagging transition: only Lr and two capacitors', vb: '0 5 560 330',
    parts: [['C', 'C_2', 380, 95, { len: 110 }], ['C', 'C_4', 380, 235, { len: 110 }], ['L', 'L_r', 230, 165, { rot: -90, len: 120, val: '' }]],
    wires: [[[60, 40], [380, 40]], ['C_2.b', 'C_4.a'], [[60, 290], [380, 290]], [[120, 290], [120, 165], 'L_r.a'], ['L_r.b', [380, 165]]], dots: [[380, 165], [120, 290]], terms: [[60, 40, '+V_{in}', 'bottom'], [60, 290, '0', 'top']], labels: [[396, 172, 'B', { an: 'start' }], [106, 172, 'A', { an: 'end' }]],
    states: { p: { flow: [[[380, 290], [120, 290], [120, 165], 'L_r', [380, 165], 'C_4', [380, 290]], [[380, 165], 'C_2', [380, 40], [60, 40]]] } },
  };

  // rectifier countermeasures
  const SB = { p: [['L', 'Ts1', 98, 175, { len: 60, turns: 3, flip: true, k: 0.9, lab: '' }], ['L', 'Ts2', 98, 235, { len: 60, turns: 3, flip: true, k: 0.9, lab: '' }], ['d', 'D_R1', 190, 90, { rot: 90, len: 80, side: 'bottom' }], ['d', 'D_R2', 190, 320, { rot: 90, len: 80, side: 'top' }]],
    w: [['Ts1.a', [98, 90], 'D_R1.b'], ['Ts2.b', [98, 320], 'D_R2.b'], ['D_R2.a', [255, 320], [255, 90]]], d: [[255, 90], [98, 205], [113, 158], [113, 218]] };
  CIRCS.snrc = {
    title: 'RC snubber across each rectifier diode', vb: '75 12 440 384',
    parts: SB.p.concat([['L', 'L_f', 360, 90, { rot: -90, len: 90 }], ['R', 'R', 480, 147, { len: 115, lab: '' }], ['C', 'C_s1', 165, 35, { rot: -90, len: 50, k: 0.6, lab: 'C_s', side: 'left', dx: 0 }], ['R', 'R_s1', 215, 35, { rot: -90, len: 50, k: 0.6, lab: '' }], ['C', 'C_s2', 165, 375, { rot: -90, len: 50, k: 0.6, lab: '' }], ['R', 'R_s2', 215, 375, { rot: -90, len: 50, k: 0.6, lab: '' }]]),
    wires: SB.w.concat([['D_R1.a', 'L_f.a'], ['L_f.b', 'R.a'], [[98, 205], [480, 205]], [[125, 90], [125, 35], 'C_s1.a'], ['R_s1.b', [255, 35], [255, 90]], [[125, 320], [125, 375], 'C_s2.a'], ['R_s2.b', [255, 375], [255, 320]]]), dots: SB.d.concat([[125, 90], [125, 320], [255, 320]]), labels: [[222, 66, 'R_s', {}]], states: {},
  };
  CIRCS.snrc.parts.find((q) => q[1] === 'C_s1')[4] = { rot: -90, len: 50, k: 0.6, lab: '' }; CIRCS.snrc.labels.push([160, 66, 'C_s', {}]);
  CIRCS.snrcd = {
    title: 'RCD snubber on vrect', vb: '75 12 440 384',
    parts: SB.p.concat([['L', 'L_f', 390, 90, { rot: -90, len: 90 }], ['R', 'R', 500, 147, { len: 115, lab: '' }], ['d', 'D_s', 310, 118, { rot: 180, len: 56, k: 0.8 }], ['C', 'C_s', 310, 176, { len: 58, k: 0.8, side: 'left' }], ['R', 'R_s', 395, 147, { rot: -90, len: 80, k: 0.8, side: 'bottom' }]]),
    wires: SB.w.concat([['D_R1.a', 'L_f.a'], ['L_f.b', 'R.a'], [[98, 205], [500, 205]], [[310, 147], 'R_s.a'], ['R_s.b', [455, 147], [455, 90]]]), dots: SB.d.concat([[310, 90], [310, 147], [310, 205], [455, 90]]), states: { p: { flow: [{ p: [[255, 90], [310, 90], 'D_s', 'C_s', [310, 205]] }, { p: [[310, 147], 'R_s', [455, 147], [455, 90]], c: 2 }] } },
  };
  CIRCS.snac = {
    title: 'Active clamp on vrect', vb: '75 12 440 384',
    parts: SB.p.concat([['L', 'L_f', 420, 90, { rot: -90, len: 90 }], ['R', 'R', 500, 172, { len: 165, lab: '' }], ['sw', 'Q_s', 330, 130, { rot: 180, len: 80, k: 0.72, lab: '' }], ['C', 'C_s', 330, 212, { len: 84, k: 0.8 }]]),
    wires: SB.w.concat([['D_R1.a', 'L_f.a'], ['L_f.b', 'R.a'], [[98, 205], [225, 205], [225, 254], [500, 254]]]), dots: SB.d.concat([[330, 90], [330, 254]]), labels: [[374, 136, 'Q_s', { an: 'start' }]], states: { p: { flow: [{ p: [[255, 90], [330, 90], 'Q_s:d', 'C_s', [330, 254]] }] } },
  };
  CIRCS.sncd = {
    title: 'Clamping diodes on the primary side', vb: '8 30 550 350',
    parts: [['V', 'V_in', 40, 205, { pol: 1 }], ['sw', 'Q_1', 140, 120], ['sw', 'Q_3', 140, 290], ['sw', 'Q_2', 500, 120], ['sw', 'Q_4', 500, 290], ['L', 'L_r', 240, 205, { rot: -90, len: 90 }], ['L', 'T_r', 410, 205, { rot: -90, len: 100, turns: 5 }], ['d', 'D_c1', 325, 120], ['d', 'D_c2', 325, 290]],
    wires: [['V_in.a', [40, 45], [500, 45], 'Q_2.a'], ['V_in.b', [40, 365], [500, 365], 'Q_4.b'], [[140, 45], 'Q_1.a'], [[140, 365], 'Q_3.b'], [[325, 45], 'D_c1.a'], [[325, 365], 'D_c2.b'], ['Q_1.b', 'Q_3.a'], ['Q_2.b', 'Q_4.a'], ['D_c1.b', 'D_c2.a'], [[140, 205], 'L_r.a'], ['L_r.b', 'T_r.a'], ['T_r.b', [500, 205]]],
    dots: [[140, 45], [140, 365], [325, 45], [325, 365], [140, 205], [500, 205], [325, 205]], labels: [[340, 226, 'C', {}], [126, 211, 'A', { an: 'end' }], [514, 211, 'B', { an: 'start' }]],
    states: { p: { on: ['Q_1', 'Q_4'], flow: [{ p: [[140, 45], 'Q_1', [140, 205], 'L_r', [325, 205], 'D_c1', [325, 45], [140, 45]] }] } },
  };

  // ---------- modes: commutation intervals stretched so that they are visible ----------
  const MP = { Vin: 300, K: 3, Lr: 42e-6, Lf: 75e-6, C: 1.55e-9, fs: 1e5, Io: 10, D: 0.72, tdA: 0.42e-6, tdB: 0.62e-6 };
  let mw = null; const modeW = () => (mw = mw || steady(MP));
  function psfbWaves() {
    const o = modeW(), a = -0.62e-6, b = 5.62e-6, w = ext(o, MP, a, b), ac = col('--accent'), s1 = col('--s1'), g = (ts, v0) => ({ x: [a].concat(ts, [b]), y: ts.reduce((q, t) => q.concat(1 - q[q.length - 1]), [v0]).concat([0]) });
    const gate = (ts, v0) => { const x = [a], y = [v0]; let v = v0; ts.forEach((t) => { v = 1 - v; x.push(t); y.push(v); }); x.push(b); y.push(v); return { x, y, step: 1, width: 2.4 }; };
    const k = MP.K, sh = { x: [], y: [], color: '#f0a50055' }; w.t.forEach((t, i) => { if (t >= o.t2 && t <= o.t5) { sh.x.push(t); sh.y.push(MP.Vin / k); } });
    const tk = [[0, 't_0'], [o.t1, 't_1'], [o.t2, 't_2'], [o.t3, 't_3'], [o.t4, 't_4'], [o.t5, 't_5'], [o.Th, 't_6']];
    return { xlim: [a, b], left: 92, xticks: tk, fs: 18, gap: 12, rows: [
      { lab: 'Q_1  Q_3', h: 0.5, ylim: [-0.1, 1.1], s: [gate([0], 1), Object.assign(gate([MP.tdA, o.Th], 0), { color: s1 })] },
      { lab: 'Q_4  Q_2', h: 0.5, ylim: [-0.1, 1.1], s: [gate([o.t2], 1), Object.assign(gate([o.t2 + MP.tdB], 0), { color: s1 })] },
      { lab: 'v_{AB}', h: 1.25, ylim: [-340, 340], s: [{ x: w.t, y: w.vAB, width: 3 }] },
      { lab: 'i_p', h: 1.6, color: ac, ylim: [-4.4, 4.4], s: [{ x: w.t, y: w.iL.map((v) => v / k), color: col('--muted'), width: 1.8, dash: [6, 5], nodot: true }, { x: w.t, y: w.iL.map((v) => -v / k), color: col('--muted'), width: 1.8, dash: [6, 5], nodot: true }, { x: w.t, y: w.ip, color: ac, width: 3.4 }] },
      { lab: 'v_{rect}', h: 0.95, color: s1, ylim: [-6, 112], fill: sh, s: [{ x: w.t, y: w.vr, color: s1, width: 3 }] }] };
  }
  const O = modeW();
  MODES.psfb = { c: 'psfb', waves: psfbWaves, modes: [
    { st: 'm0', n: '0, power transfer', eq: 'v<sub>AB</sub> = V<sub>in</sub>, &nbsp;di<sub>p</sub>/dt = (V<sub>in</sub> − KV<sub>o</sub>)/(L<sub>r</sub> + K²L<sub>f</sub>)', x0: -0.62e-6, x1: 0, t: 'Mode 0, before t₀: power transfer', cap: 'Q<sub>1</sub> and Q<sub>4</sub> on. i<sub>p</sub> = i<sub>Lf</sub>/K, rising slowly.' },
    { st: 'm1', n: '1, leading leg swings', eq: 'v<sub>C1</sub> = I<sub>1</sub>(t − t<sub>0</sub>)/(2C<sub>lead</sub>), &nbsp;v<sub>AB</sub> = V<sub>in</sub> − v<sub>C1</sub>', x0: 0, x1: O.t1, t: 'Mode 1: leading leg moves', cap: 'Q<sub>1</sub> off. i<sub>p</sub> charges C<sub>1</sub>, discharges C<sub>3</sub>. Node A falls <b>linearly</b>.' },
    { st: 'm2', n: '2, zero state', eq: 'v<sub>AB</sub> = 0, &nbsp;di<sub>p</sub>/dt = −KV<sub>o</sub>/(L<sub>r</sub> + K²L<sub>f</sub>)', x0: O.t1, x1: O.t2, t: 'Mode 2: zero state', cap: 'D<sub>3</sub> conducts, so Q<sub>3</sub> turns on at 0 V. i<sub>p</sub> circulates, <b>no power</b> to the load.' },
    { st: 'm3', n: '3, lagging leg swings', eq: 'v<sub>C4</sub> = Z<sub>1</sub>I<sub>2</sub> sin ω<sub>1</sub>(t − t<sub>2</sub>), &nbsp;i<sub>p</sub> = I<sub>2</sub> cos ω<sub>1</sub>(t − t<sub>2</sub>)', x0: O.t2, x1: O.t3, t: 'Mode 3: lagging leg moves', cap: 'Q<sub>4</sub> off. <b>Both</b> rectifier diodes conduct: the transformer is shorted, only L<sub>r</sub> swings node B.' },
    { st: 'm4', n: '4, window for Q2', eq: 'v<sub>AB</sub> = −V<sub>in</sub>, &nbsp;i<sub>p</sub> = I<sub>3</sub> − (V<sub>in</sub>/L<sub>r</sub>)(t − t<sub>3</sub>)', x0: O.t3, x1: O.t4, t: 'Mode 4: window for Q₂', cap: 'D<sub>2</sub> conducts. i<sub>p</sub> falls at V<sub>in</sub>/L<sub>r</sub>. Turn Q<sub>2</sub> on <b>before i<sub>p</sub> reaches 0</b>.' },
    { st: 'm5', n: '5, current reverses', eq: 'v<sub>rect</sub> = 0, &nbsp;i<sub>p</sub> = −(V<sub>in</sub>/L<sub>r</sub>)(t − t<sub>4</sub>)', x0: O.t4, x1: O.t5, t: 'Mode 5: current reverses', cap: 'i<sub>p</sub> ramps to −i<sub>Lf</sub>/K. v<sub>AB</sub> = −V<sub>in</sub>, but v<sub>rect</sub> is <b>still 0</b> (shaded: lost duty).' },
    { st: 'm6', n: '6, power transfer', eq: 'v<sub>AB</sub> = −V<sub>in</sub>, &nbsp;di<sub>p</sub>/dt = −(V<sub>in</sub> − KV<sub>o</sub>)/(L<sub>r</sub> + K²L<sub>f</sub>)', x0: O.t5, x1: O.Th, t: 'Mode 6: power transfer', cap: 'D<sub>R1</sub> is off. D<sub>R2</sub> feeds the load. At t<sub>6</sub> Q<sub>3</sub> opens: the mirror image follows.' },
  ] };

  // ---------- labs ----------
  const span = (g, tau) => g.o.xlim[0] + (g.o.xlim[1] - g.o.xlim[0]) * tau;
  const run6 = (sec) => ({ live: sec || 6, over: ({ ctx, g, tau }) => K.cursor(ctx, g, span(g, tau)) }); // time cursor over the whole figure
  // time cursor over one or more finished canvases of a custom sim: figs() → [[cv, g]]
  function cursors(paint, figs, sec, hold) {
    let tau = 0, C = []; const keep = () => { C = figs().map(([cv, g]) => { const c = document.createElement('canvas'); c.width = cv.el.width; c.height = cv.el.height; c.getContext('2d').drawImage(cv.el, 0, 0); return [cv, g, c]; }); };
    const full = () => { paint(); if (!K.still) keep(); }, L = K.loop((dt) => { tau = (tau + dt / sec) % (1 + (hold || 0)); for (const [cv, g, c] of C) { cv.clear(); cv.ctx.drawImage(c, 0, 0, cv.w, cv.h); K.cursor(cv.ctx, g, span(g, Math.min(1, tau))); } });
    K.onTheme(full); full(); return { full, start() { if (!K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); } };
  }
  SIMS.psfbps = (host, cfg) => K.lab(host, {
    live: 9, over({ ctx, g, tau, P }) {
      const t = tau, z = P.d / 360, a = t < 0.5, b = (t - z + 1) % 1 < 0.5, st = a && b ? 'Q_1 and Q_4 on: +V_{in}' : !a && !b ? 'Q_2 and Q_3 on: −V_{in}' : a ? 'Q_1 and Q_2 on: zero' : 'Q_3 and Q_4 on: zero';
      K.cursor(ctx, g, t); ctx.save(); ctx.font = '700 20px ' + K.font; ctx.textBaseline = 'middle'; ctx.textAlign = t < 0.5 ? 'left' : 'right'; ctx.fillStyle = col(a === b ? '--ink' : '--accent'); const x = g.X(t) + (t < 0.5 ? 14 : -14), y = g.rows[2].top + g.rows[2].h * (a && b ? 0.72 : a === b ? 0.3 : 0.25), w = 216; ctx.globalAlpha = 0.88; const f = ctx.fillStyle; ctx.fillStyle = col('--paper'); ctx.fillRect(t < 0.5 ? x - 4 : x - w, y - 15, w + 4, 30); ctx.globalAlpha = 1; ctx.fillStyle = f; K.ctext(ctx, st, x, y); ctx.restore();
    },
    side: 440, h: (cfg && cfg.h) || 520,
    ctl: [{ id: 'd', label: 'Zero-state angle δ', min: 0, max: 180, step: 1, value: 60, fmt: (v) => v + '°' }, { id: 'v', label: 'Input V<sub>in</sub>', min: 200, max: 400, step: 5, value: 300, fmt: (v) => v + ' V' }, { id: 'k', label: 'Turns ratio K = N<sub>p</sub>/N<sub>s</sub>', min: 2, max: 6, step: 0.5, value: 3, fmt: (v) => v.toFixed(1) }],
    ro: [{ id: 'D', label: 'Duty D<sub>y</sub> = 1 − δ/180°' }, { id: 'o', label: 'V<sub>o</sub> = D<sub>y</sub>V<sub>in</sub>/K' }, { id: 'ov', label: 'The same setting as overlap angle', wide: 1 }],
    steps: [{ d: 60 }, { d: 120 }, { d: 0 }],
    draw({ ctx, cv, P, ro }) {
      const z = P.d / 360, V = P.v, D = 1 - P.d / 180, sq = (on, v0) => { const x = [], y = []; for (const t of K.lin(0, 1, 1441)) { x.push(t); y.push(on((t - 1e-6 + 10) % 1)); } return { x, y, step: 1 }; };
      const q1 = (t) => (t < 0.5 ? 1 : 0), q4 = (t) => ((t - z + 1) % 1 < 0.5 ? 1 : 0), vab = (t) => (q1(t) && q4(t) ? V : !q1(t) && !q4(t) ? -V : 0), s1 = col('--s1'), ac = col('--accent');
      const g = K.stack(ctx, { x: 128, y: 8, w: cv.w - 142, h: cv.h - 48 }, { xlim: [0, 1], xticks: [[0, '0'], [0.25, 'T_s/4'], [0.5, 'T_s/2'], [0.75, '3T_s/4'], [1, 'T_s']], fs: 19, bands: z ? [{ x0: 0, x1: z, color: ac + '1c' }, { x0: 0.5, x1: 0.5 + z, color: ac + '1c' }] : [], rows: [
        { lab: 'Q_1', h: 0.6, ylim: [-0.1, 1.15], s: [sq(q1)] }, { lab: 'Q_4', h: 0.6, ylim: [-0.1, 1.15], s: [sq(q4)] },
        { lab: 'v_{AB}', h: 1.6, ylim: [-440, 440], yticks: [[V, '+' + V], [-V, '−' + V]], s: [Object.assign(sq(vab), { color: ac, width: 3.6 })] },
        { lab: 'v_{rect}', h: 1.1, ylim: [-8, 215], color: s1, yticks: [[V / P.k, (V / P.k).toFixed(0)]], s: [Object.assign(sq((t) => Math.abs(vab(t)) / P.k), { color: s1, width: 3.4 }), { x: [0, 1], y: [(D * V) / P.k, (D * V) / P.k], color: col('--ink'), dash: [8, 6], width: 2, nodot: true }] }] });
      ctx.font = '700 19px ' + K.font; ctx.fillStyle = ac; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (z > 0.05) ctx.fillText('δ', g.X(z / 2), g.rows[2].Y(V * 0.55));
      ctx.fillStyle = col('--ink'); ctx.textAlign = 'right'; if (D > 0.12) K.ctext(ctx, 'V_o', g.X(1) - 6, g.rows[3].Y((D * V) / P.k) + (D > 0.8 ? 16 : -14));
      ro.D(D.toFixed(2)); ro.o(((D * V) / P.k).toFixed(1) + ' V'); ro.ov(180 - P.d + '°'); return g;
    },
  });

  // hard and soft transitions of one switch
  SIMS.psfbsoft = function (host, cfg) {
    const cw = 712, ch = (cfg && cfg.h) || 500, A = K.canvas(cw, ch), B = K.canvas(cw, ch); host.classList.add('figrow'); host.style.gridTemplateColumns = '1fr 1fr'; host.style.gap = '44px'; host.append(A.el, B.el); let k = 0;
    const n = 600, x = K.lin(0, 1, n), ramp = (t, a, b) => K.clamp((t - a) / (b - a), 0, 1);
    const off = { i: x.map((t) => 1 - ramp(t, 0.4, 0.55)), h: x.map((t) => ramp(t, 0.25, 0.4)), s: [] }; { let v = 0; x.forEach((t, j) => { off.s.push(v); if (t > 0.4) v = Math.min(1, v + (1 - off.i[j]) * 4.5 / n); }); }
    const on = { i: x.map((t) => ramp(t, 0.4, 0.55)), h: x.map((t) => 1 - ramp(t, 0.55, 0.7)), s: x.map((t) => 1 - Math.pow(ramp(t, 0.08, 0.34), 1)) };
    const isoft = x.map((t) => (t < 0.34 ? 0 : t < 0.5 ? -0.25 + 0.25 * ramp(t, 0.44, 0.5) : 0) + ramp(t, 0.5, 0.65));
    function one(cv, d, soft, iS, ttl) {
      const ctx = cv.ctx, v = soft ? d.s : d.h, i = soft ? iS : d.i, p = v.map((q, j) => q * i[j]); cv.clear(); const e = p.reduce((a, b) => a + b, 0), eh = d.h.reduce((a, q, j) => a + q * d.i[j], 0);
      const g = K.stack(ctx, { x: 60, y: 44, w: cw - 74, h: ch - 60 }, { xlim: [0, 1], fs: 19, rows: [{ lab: '', h: 1.5, ylim: [-0.35, 1.15], s: [{ x, y: v, color: col('--s1'), width: 4 }, { x, y: i, color: col('--accent'), width: 4 }] }, { lab: 'p', ylim: [-0.12, 1.1], fill: { x, y: p, color: col('--accent') + '44' }, s: [{ x, y: p, width: 2.6 }] }] });
      ctx.font = '700 24px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(ttl + (soft ? ' at zero voltage' : ', hard'), 60, 6);
      ctx.font = '700 21px ' + K.font; ctx.textBaseline = 'middle'; const lb = (t, c, X, Y) => { ctx.fillStyle = col(c); K.ctext(ctx, t, g.X(X), g.rows[0].Y(Y)); };
      const o = ttl === 'Turn-off'; lb('v_{DS}', '--s1', o ? 0.9 : 0.02, 0.88); lb('i_D', '--accent', o ? 0.02 : 0.9, 0.88);
      ctx.fillStyle = col(soft ? '--good' : '--bad'); ctx.textAlign = 'right'; ctx.fillText(soft ? (e / eh < 0.001 ? 'no overlap, no loss' : 'overlap loss ' + Math.round((100 * e) / eh) + ' % of hard') : 'overlap = switching loss', cw - 20, g.rows[1].Y(0.96)); return g;
    }
    const isv = off.i;
    let G = []; function paint() { G = [[A, one(A, on, k >= 1, isoft, 'Turn-on')], [B, one(B, off, k >= 2, isv, 'Turn-off')]]; }
    const M = cursors(paint, () => G, 6, 0.15); return Object.assign(M, { steps: 2, step(q) { k = q; M.full(); } });
  };

  // diagonal switches off together, or one after the other
  SIMS.psfbstag = function (host, cfg) {
    const cw = 712, ch = (cfg && cfg.h) || 470, A = K.canvas(cw, ch), B = K.canvas(cw, ch); host.classList.add('figrow'); host.style.gridTemplateColumns = '1fr 1fr'; host.style.gap = '44px'; host.append(A.el, K.h('div', { 'data-step': 1 }, B.el));
    const p = { Vin: 300, Vo: 72, K: 3, Lr: 42e-6, Lf: 75e-6, C: 1.2e-9, Rd: 18 }, T = 4.6e-6, dt = 2e-9, s0 = { vA: 300, vB: 0, ip: 3.4, iL: 10.2, m: 1 }, t0 = 0.5e-6, tz = 2.6e-6, ta = 2.12e-6;
    const a = run(p, (t) => (t < t0 ? [1, -1] : t < ta ? [0, 0] : [-1, 1]), s0, T, dt), b = run(p, (t) => [t < t0 ? 1 : t < t0 + 0.35e-6 ? 0 : -1, t < 2.1e-6 ? -1 : t < tz ? 0 : 1], s0, T, dt);
    function one(cv, o, t, bad, txt) {
      const ctx = cv.ctx, ac = col('--accent'); cv.clear();
      const g = K.stack(ctx, { x: 70, y: 40, w: cw - 84, h: ch - 76 }, { xlim: [0, T], fs: 19, xticks: bad ? [[t0, 'Q_1, Q_4 off'], [ta, 'Q_2, Q_3 on']] : [[t0, 'Q_1 off'], [2.02e-6, 'Q_4 off'], [tz + 0.08e-6, 'Q_2 on']], rows: [{ lab: 'v_{AB}', h: 1.4, ylim: [-340, 340], s: [{ x: o.t, y: o.vAB, width: 3.4 }] }, { lab: 'i_p', color: ac, ylim: [-4.4, 4.4], s: [{ x: o.t, y: o.ip, color: ac, width: 3.4 }] }] });
      ctx.font = '700 24px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(t, 70, 4);
      const tt = bad ? ta : tz, j = Math.round((tt - dt) / dt), X = g.X(tt), Y = g.rows[0].Y(o.vAB[j]); ctx.fillStyle = col(bad ? '--bad' : '--good'); ctx.beginPath(); ctx.arc(X, Y, 9, 0, 7); ctx.fill(); ctx.font = '700 20px ' + K.font; ctx.textBaseline = 'middle'; ctx.fillText(txt, X + 18, bad ? Y - 18 : Y - 24); return g;
    }
    let G = []; function paint() { G = [[A, one(A, a, 'Together: +1 → −1', 1, 'turn-on with voltage')], [B, one(B, b, 'Staggered: +1 → 0 → −1', 0, 'turn-on at 0 V')]]; }
    const M = cursors(paint, () => G, 8, 0.12); host._r = { a: a.vAB[Math.round((ta - dt) / dt)], b: b.vAB[Math.round((tz - dt) / dt)] }; return M;
  };

  const ns = (t) => (t * 1e9).toFixed(0) + ' ns';
  // one leg during its dead time
  SIMS.psfblag = (host, cfg) => K.lab(host, Object.assign({
    side: 440, h: (cfg && cfg.h) || 640,
    ctl: [{ id: 'g', type: 'seg', label: 'Leg', options: [['lead', 'Leading (A)'], ['lag', 'Lagging (B)']], value: (cfg && cfg.leg) || 'lag' }, { id: 'i', label: 'Load current I<sub>o</sub>', min: 0.5, max: 10, step: 0.1, value: 10, fmt: (v) => v.toFixed(1) + ' A' }, { id: 'v', label: 'Input V<sub>in</sub>', min: 210, max: 373, step: 1, value: 373, fmt: (v) => v + ' V' }, { id: 'l', label: 'L<sub>r</sub>', min: 8, max: 60, step: 1, value: 24, fmt: (v) => v + ' µH' }, { id: 'd', label: 'Dead time', min: 20, max: 300, step: 5, value: 100, fmt: (v) => v + ' ns' }],
    ro: [{ id: 'z', label: 'Swing Z<sub>1</sub>I<sub>2</sub>' }, { id: 'r', label: 'Left over at turn-on' }, { id: 'w', label: 'Dead-time window' }, { id: 'm', label: 'ZVS needs I<sub>o</sub> above' }],
    steps: (cfg && cfg.steps) || [{ g: 'lag', i: 10, v: 373, l: 24, d: 100 }, { i: 2, d: 100 }, { i: 2, l: 60, d: 175 }, { i: 10, l: 24, d: 290 }],
    draw({ ctx, cv, P, ro }) {
      const L = P.l * 1e-6, lg = P.g === 'lag', q = lag(P.v, P.i, L, KT), C = q.C, T = 400e-9, dt = 0.5e-9, I = P.i / KT, td = P.d * 1e-9, x = [], v = [], i = [], Lq = lg ? L : L + KT * KT * LF; let vb = 0, ii = I;
      // node swing (0 → Vin for both legs in this plot: voltage given up by the incoming switch)
      for (let t = 0; t <= T; t += dt) { x.push(t); v.push(vb); i.push(ii); if (lg) ii += (-vb / L) * dt; vb = K.clamp(vb + (ii * dt) / (2 * C), 0, P.v); }
      const j = Math.min(x.length - 1, Math.round(td / dt)), vt = v[j], left = P.v - vt, vs = v.map((q2, k) => (k <= j ? q2 : P.v)), ok = left < 0.02 * P.v, ac = col('--accent');
      const is = i.slice(); if (lg) for (let k = j + 1; k < is.length; k++) is[k] = is[k - 1] - (P.v / L) * dt;
      const g = K.stack(ctx, { x: 116, y: 26, w: cv.w - 146, h: cv.h - 80 }, { xlim: [0, T], fs: 19, xlabel: 'time after the outgoing switch turns off', gap: 26, xticks: [0, 100, 200, 300, 400].map((t) => [t * 1e-9, t + ' ns']), bands: [{ x0: 0, x1: td, color: (ok ? col('--good') : ac) + '1c' }], rows: [
        { lab: lg ? 'v_B' : 'V_{in} − v_A', labx: 1, h: 1.5, ylim: [-20, 410], s: [{ x: [0, T], y: [P.v, P.v], dash: [8, 6], color: col('--muted'), width: 2, nodot: true }, { x, y: v, color: col('--s1'), width: 2.4, dash: [4, 5], nodot: true }, { x, y: vs, color: col('--s1'), width: 4 }] },
        { lab: 'i_p', color: ac, ylim: [-3.9, 3.9], s: [{ x, y: is, color: ac, width: 3.6 }] }] });
      ctx.fillStyle = ok ? col('--good') : col('--bad'); ctx.beginPath(); ctx.arc(g.X(x[j]), g.rows[0].Y(vt), 10, 0, 7); ctx.fill();
      ctx.font = '700 19px ' + K.font; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; const near = !ok && P.v - vt < 60, lf = P.d > 230 || near; ctx.textAlign = lf ? 'right' : 'left'; ctx.fillText('incoming switch turns on', g.X(x[j]) + (lf ? -16 : 16), g.rows[0].Y(vt) + (ok ? 48 : near ? 190 : lf ? 14 : -22)); ctx.fillStyle = col('--muted'); ctx.textAlign = 'right'; K.ctext(ctx, 'V_{in}', g.X(T), g.rows[0].Y(P.v) - 14);
      ro.z(lg ? q.pk.toFixed(0) + ' V' : 'not limited', lg ? (q.ok ? 'good' : 'warn') : ''); ro.r(left < 0.02 * P.v ? '0 V: ZVS' : left.toFixed(0) + ' V', ok ? 'good' : 'warn');
      if (lg) { ro.w(q.ok ? ns(q.t23) + ' … ' + (q.t24 * 1e9).toFixed(0) : 'none'); ro.m(lagMin(P.v, L, KT).toFixed(1) + ' A'); } else { ro.w('> ' + ns((2 * C * P.v) / I)); ro.m(leadMin(P.v, td, KT).toFixed(1) + ' A'); } return g;
    },
  }, run6(6)));

  // dead-time limits against load
  SIMS.psfbdt = function (host, cfg) {
    const cv = K.canvas((cfg && cfg.w) || 960, (cfg && cfg.h) || 600); host.append(cv.el); let k = 9; const V = 373;
    function paint() {
      const ctx = cv.ctx; cv.clear(); const xs = K.lin(0.6, 10, 300), B = { x: 84, y: 34, w: cv.w - 100, h: cv.h - 98 }, X = (v) => B.x + (v / 10) * B.w, Y = (v) => B.y + B.h - (v / 300) * B.h, I0 = lagMin(V, LR, KT), xl = K.lin(I0 * 1.0001, 10, 240), S = [];
      const lo = xl.map((i) => lag(V, i, LR, KT).t23 * 1e9), hi = xl.map((i) => lag(V, i, LR, KT).t24 * 1e9), ld = xs.map((i) => (2 * Ceq(V) * V * KT) / i * 1e9);
      if (k >= 1) { ctx.fillStyle = col('--good') + '2e'; ctx.beginPath(); xl.forEach((i, j) => ctx[j ? 'lineTo' : 'moveTo'](X(i), Y(lo[j]))); xl.slice().reverse().forEach((i, j) => ctx.lineTo(X(i), Y(hi[xl.length - 1 - j]))); ctx.fill(); }
      S.push({ x: xs, y: ld, color: col('--ink'), width: 3.4 }); if (k >= 1) S.push({ x: xl, y: lo, color: col('--s1'), width: 3.4 }, { x: xl, y: hi, color: col('--accent'), width: 3.4 });
      K.plot(ctx, B, { xlim: [0, 10], ylim: [0, 300], xticks: [0, 2, 4, 6, 8, 10], yticks: [0, 50, 100, 150, 200, 250, 300], ylabel: 'dead time, ns', ylabelOff: 62, xlabel: 'load current, A', series: S, hlines: k >= 2 ? [{ v: 200, color: col('--muted'), dash: [8, 6], width: 2 }] : [] });
      ctx.font = '700 20px ' + K.font; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = col('--ink'); ctx.fillText('leading leg: stay above', X(1.35), Y(k >= 1 ? 262 : 200)); if (k >= 1) { ctx.strokeStyle = col('--ink'); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(1.3), Y(258)); ctx.lineTo(X(1.02), Y(238)); ctx.stroke(); }
      if (k >= 1) { ctx.fillStyle = col('--accent'); ctx.textAlign = 'right'; ctx.fillText('lagging leg: before i  reverses'.replace('i ', 'iₚ'), X(8.1), Y(212)); ctx.fillStyle = col('--good'); ctx.textAlign = 'center'; ctx.fillText('ZVS window of the lagging leg', X(7.6), Y(100)); ctx.fillStyle = col('--s1'); ctx.fillText('after node B arrives', X(6.3), Y(58)); ctx.fillStyle = col('--bad'); ctx.fillText('no ZVS', X(2.5), Y(150)); }
      if (k < 1) return;
      ctx.strokeStyle = col('--bad'); ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(I0), Y(0)); ctx.lineTo(X(I0), Y(170)); ctx.stroke(); ctx.setLineDash([]);
    }
    let tau = 0; const L = K.loop((dt) => {
      tau = (tau + dt / 9) % 1; paint(); const ctx = cv.ctx, io = 10 - 9 * (0.5 - 0.5 * Math.cos(2 * PI * tau)), B = { x: 84, y: 34, w: cv.w - 100, h: cv.h - 98 }, X = B.x + (io / 10) * B.w, Y = (v) => B.y + B.h - (Math.min(v, 300) / 300) * B.h, q = lag(V, io, LR, KT);
      const bar = (a, b, c, dx) => { ctx.strokeStyle = col(c) + '88'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(X + dx, Y(a)); ctx.lineTo(X + dx, Y(b)); ctx.stroke(); }; // allowed dead times at this load
      bar((2 * Ceq(V) * V * KT) / io * 1e9, 300, '--ink', -5); if (k >= 1 && q.ok) bar(q.t23 * 1e9, q.t24 * 1e9, '--good', 5); ctx.font = '700 19px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(io.toFixed(1) + ' A', K.clamp(X, B.x + 40, B.x + B.w - 40), B.y - 28);
    });
    const mo = { start() { if (!K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); } }; K.onTheme(paint); paint(); if (cfg && cfg.all) return mo; k = 0; paint(); return Object.assign(mo, { steps: 2, step(q) { k = q; paint(); } });
  };

  // duty-cycle loss with the real example data (ZVS transitions included)
  SIMS.psfbdl = (host, cfg) => K.lab(host, Object.assign({
    side: 440, h: (cfg && cfg.h) || 560,
    ctl: [{ id: 'l', label: 'L<sub>r</sub>', min: 6, max: 60, step: 1, value: 24, fmt: (v) => v + ' µH' }, { id: 'i', label: 'Load current I<sub>o</sub>', min: 3.5, max: 10, step: 0.5, value: 10, fmt: (v) => v.toFixed(1) + ' A' }, { id: 'v', label: 'Input V<sub>in</sub>', min: 210, max: 373, step: 1, value: 311, fmt: (v) => v + ' V' }],
    ro: [{ id: 'd', label: 'D<sub>loss</sub> = 4L<sub>r</sub>I<sub>o</sub>f<sub>s</sub>/(KV<sub>in</sub>)' }, { id: 'e', label: 'Needed: D<sub>eff</sub> = KV<sub>o</sub>/V<sub>in</sub>' }, { id: 'n', label: 'Bridge must give D = D<sub>eff</sub> + D<sub>loss</sub>', wide: 1 }],
    steps: [{ l: 24, i: 10, v: 311 }, { l: 24, i: 10, v: 210 }, { l: 24, i: 5, v: 373 }, { l: 48, i: 10, v: 210 }],
    draw({ ctx, cv, P, ro }) {
      const L = P.l * 1e-6, dl = dloss(L, P.i, P.v, KT), de = (KT * VO) / P.v, D = de + dl, Du = Math.min(0.985, D), ac = col('--accent'), s1 = col('--s1');
      const q = lag(P.v, P.i, L, KT), p = { Vin: P.v, K: KT, Lr: L, Lf: LF, C: Ceq(P.v), fs: FS, Io: P.i, D: Du, tdA: 0.12e-6, tdB: q.ok ? 0.5 * (q.t23 + q.t24) : 0.1e-6, dt: 8e-9 };
      const o = steady(p), w = ext(o, p, 0, 1e-5), T = 1e-5, bands = [{ x0: o.t2, x1: o.t5, color: '#f0a50044' }, { x0: o.t2 + o.Th, x1: Math.min(T, o.t5 + o.Th), color: '#f0a50044' }];
      const g = K.stack(ctx, { x: 116, y: 30, w: cv.w - 142, h: cv.h - 72 }, { xlim: [0, T], bands, fs: 19, xticks: [0, 2.5, 5, 7.5, 10].map((t) => [t * 1e-6, t + ' µs']), rows: [
        { lab: 'v_{AB}', ylim: [-410, 410], s: [{ x: w.t, y: w.vAB, width: 3.2 }] }, { lab: 'i_p', color: ac, ylim: [-4.6, 4.6], h: 1.2, s: [{ x: w.t, y: w.ip, color: ac, width: 3.4 }] }, { lab: 'v_{rect}', color: s1, h: 0.9, ylim: [-5, 135], s: [{ x: w.t, y: w.vr, color: s1, width: 3.4 }] }] });
      ctx.font = '700 19px ' + K.font; ctx.fillStyle = col('--s4'); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText('lost', g.X((o.t2 + o.t5) / 2), 26);
      ro.d(dl.toFixed(3)); ro.e(de.toFixed(2)); ro.n(D.toFixed(2) + (D > 0.985 ? ': not possible, lower K' : ''), D > 0.985 ? 'warn' : 'good'); host._o = { Vo: o.Vo, D: Du, dmeas: (o.t5 - o.t2) / o.Th, dl }; return g;
    },
  }, run6(8)));

  // both sides of the choice of Lr
  SIMS.psfblr = (host, cfg) => K.lab(host, {
    side: 440, h: (cfg && cfg.h) || 560,
    ctl: [{ id: 'l', label: 'L<sub>r</sub>', min: 6, max: 60, step: 1, value: 24, fmt: (v) => v + ' µH' }, { id: 'k', label: 'Turns ratio K', min: 2, max: 3.5, step: 0.1, value: 3, fmt: (v) => v.toFixed(1) }],
    ro: [{ id: 'z', label: 'Lagging ZVS above, at 373 V' }, { id: 'd', label: 'D<sub>loss</sub> at 210 V, 10 A' }, { id: 't', label: 'Total duty at 210 V' }, { id: 'v', label: 'Diode stress 2V<sub>in</sub>/K, 373 V' }],
    steps: [{ l: 24, k: 3 }, { l: 48, k: 3 }, { l: 36, k: 2.6 }],
    draw({ ctx, cv, P, ro }) {
      const L = P.l * 1e-6, x = K.lin(4, 60, 160), w2 = (cv.w - 196) / 2, bx = (i) => ({ x: 74 + i * (w2 + 108), y: 58, w: w2, h: cv.h - 122 }), ac = col('--accent'), s1 = col('--s1');
      const xt = [0, 20, 40, 60], a = K.plot(ctx, bx(0), { xlim: [0, 60], ylim: [0, 8], xticks: xt, yticks: [0, 2, 4, 6, 8], xlabel: 'Lr, µH', ylabel: 'minimum load for ZVS, A', ylabelOff: 50, legend: [['373 V', ac], ['210 V', s1]], series: [{ x, y: x.map((l) => lagMin(373, l * 1e-6, P.k)), color: ac, width: 3.6 }, { x, y: x.map((l) => lagMin(210, l * 1e-6, P.k)), color: s1, width: 3.6 }] });
      const b = K.plot(ctx, bx(1), { xlim: [0, 60], ylim: [0, 0.5], xticks: xt, yticks: [0, 0.1, 0.2, 0.3, 0.4, 0.5], xlabel: 'Lr, µH', ylabel: 'duty-cycle loss at 10 A', ylabelOff: 56, legend: [['373 V', ac], ['210 V', s1]], series: [{ x, y: x.map((l) => dloss(l * 1e-6, IO, 373, P.k)), color: ac, width: 3.6 }, { x, y: x.map((l) => dloss(l * 1e-6, IO, 210, P.k)), color: s1, width: 3.6 }] });
      const dot = (o, y, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(o.X(P.l), o.Y(y), 9, 0, 7); ctx.fill(); };
      const z = lagMin(373, L, P.k), d = dloss(L, IO, 210, P.k), D = d + (P.k * VO) / 210; dot(a, z, ac); dot(a, lagMin(210, L, P.k), s1); dot(b, d, s1); dot(b, dloss(L, IO, 373, P.k), ac);
      ctx.font = '700 21px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText('ZVS range', bx(0).x, 4); ctx.fillText('Lost duty', bx(1).x, 4);
      ro.z(z.toFixed(1) + ' A'); ro.d(d.toFixed(2)); ro.t(D.toFixed(2), D > 0.98 ? 'warn' : 'good'); ro.v((746 / P.k).toFixed(0) + ' V');
    },
  });

  // rectifier ringing, referred to the primary: Lr driven by a step of Vin into C' = 4 C_DR/K²
  function ring(p) {
    const C = (4 * p.C) / (KT * KT), Z = Math.sqrt(p.L / C), w = 1 / Math.sqrt(p.L * C), dt = 1e-9, T = 3e-6, I0 = IO / KT, o = { x: [], v: [], i: [], Z, w, C }; let v = 0, i = I0, vs = 0; const Rd = 2 * p.z * Z, Cs = 3 * C, Rs = 0.8 * Z; let cl = false;
    for (let t = 0; t <= T; t += dt) { o.x.push(t); o.v.push(v); o.i.push(i);
      const ex = i - I0; if (cl) { if (ex > 0.001) { i -= ((2 + 0.6 * i) / p.L) * dt; continue; } cl = false; i = I0; v = p.V; }
      i += ((p.V - v - Rd * ex) / p.L) * dt; const is = p.m === 'rc' ? (v - vs) / Rs : 0; vs += (is / Cs) * dt; v += ((i - I0 - is) / C) * dt; if (p.m === 'cd' && v >= p.V && i > I0) { v = p.V; cl = true; } }
    o.pk = Math.max(...o.v); return o;
  }
  PSFB.ring = ring;
  SIMS.psfbring = (host, cfg) => K.lab(host, Object.assign({
    side: 440, h: (cfg && cfg.h) || 560,
    ctl: [{ id: 'm', type: 'seg', label: 'Countermeasure', options: [['no', 'none'], ['rc', 'RC'], ['cd', 'clamp diodes']], value: 'no' }, { id: 'v', label: 'Input V<sub>in</sub>', min: 210, max: 373, step: 1, value: 311, fmt: (v) => v + ' V' }, { id: 'l', label: 'L<sub>r</sub>', min: 8, max: 60, step: 1, value: 24, fmt: (v) => v + ' µH' }, { id: 'c', label: 'Diode capacitance C<sub>DR</sub>', min: 0.3, max: 3, step: 0.1, value: 1.5, fmt: (v) => v.toFixed(1) + ' nF' }, { id: 'z', label: 'Damping ratio of the parasitics', min: 0, max: 0.3, step: 0.01, value: 0.1, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 'p', label: 'Peak diode voltage' }, { id: 'i', label: 'Ideal, 2V<sub>in</sub>/K' }, { id: 'f', label: 'Ringing frequency' }, { id: 'e', label: 'Extra current V<sub>in</sub>/Z<sub>r</sub>' }],
    steps: (cfg && cfg.steps) || [{ m: 'no', z: 0 }, { m: 'no', z: 0.1 }, { m: 'rc', z: 0.1 }, { m: 'cd', z: 0.1 }],
    draw({ ctx, cv, P, ro }) {
      const o = ring({ V: P.v, L: P.l * 1e-6, C: P.c * 1e-9, z: P.z, m: P.m }), ac = col('--accent'), s1 = col('--s1'), id = (2 * P.v) / KT, x0 = -0.4e-6, vd = [0].concat(o.v.map((v) => (2 * v) / KT)), x = [x0].concat(o.x), i = [IO / KT - (0.4e-6 * P.v) / (P.l * 1e-6)].concat(o.i);
      const g = K.stack(ctx, { x: 128, y: 10, w: cv.w - 156, h: cv.h - 66 }, { xlim: [x0, 3e-6], fs: 19, xlabel: 'time after D_{R1} turns off', gap: 24, xticks: [0, 1, 2, 3].map((t) => [t * 1e-6, t ? t + ' µs' : 't_5']), rows: [
        { lab: 'v_{DR1}', h: 1.6, color: s1, ylim: [-15, 515], yticks: [[id, id.toFixed(0) + ' V', 1], [2 * id, (2 * id).toFixed(0) + ' V', 1]], s: [{ x, y: vd, color: s1, width: 3.8 }] }, { lab: 'i_p', color: ac, ylim: [-2.2, 6.6], yticks: [[IO / KT, '3.3 A', 1]], s: [{ x, y: i, color: ac, width: 3.4 }] }] });
      const pk = (2 * o.pk) / KT; ro.p(pk.toFixed(0) + ' V', pk > 1.4 * id ? 'warn' : pk < 1.05 * id ? 'good' : ''); ro.i(id.toFixed(0) + ' V'); ro.f((o.w / 2 / PI / 1e6).toFixed(2) + ' MHz'); ro.e((P.v / o.Z).toFixed(1) + ' A'); return g;
    },
  }, run6(7)));
})();
