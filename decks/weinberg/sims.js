/* Weinberg converter: circuits, waveforms and labs. Ideal parts, CCM, D < 0.5.
   Example design of the slides: 100 V bus, 100 kHz per switch, L3 = L4 = 9 µH (k = 1), Lm = 90 µH (L1–L2), boost L = 36 µH, Co = 100 µF. */
(function () {
  'use strict';
  const PI = Math.PI, col = (n) => K.css(n);
  const DEF = { Vo: 100, P: 1000, fs: 1e5, L3: 9e-6, Lm: 9e-5, Lb: 36e-6, Co: 1e-4 };

  // ---------------- piecewise-linear steady state ----------------
  // An interval: [t0, t1, {name: [start, end]}], time in units of Ts
  const seg = (a, b) => ({ m: (a + b) / 2, q: (a * a + a * b + b * b) / 3 });
  function pack(iv, Ts) {
    const w = (n) => { const o = { x: [], y: [] }; for (const [a, b, v] of iv) { const p = v[n] || [0, 0]; o.x.push(a, b); o.y.push(p[0], p[1]); } return o; };
    const st = (n) => { let m = 0, q = 0, pk = -1e9; for (const [a, b, v] of iv) { const p = v[n] || [0, 0], s = seg(p[0], p[1]); m += (b - a) * s.m; q += (b - a) * s.q; pk = Math.max(pk, p[0], p[1]); } return { avg: m, rms: Math.sqrt(q), ac: Math.sqrt(Math.max(0, q - m * m)), pk }; };
    const ripple = (n, C) => { const x = [0], y = [0]; let v = 0; for (const [a, b, u] of iv) { const p = u[n], N = 40, h = (b - a) / N; for (let k = 0; k < N; k++) { v += ((p[0] + ((p[1] - p[0]) * (k + 0.5)) / N) * h * Ts) / C; x.push(a + (k + 1) * h); y.push(v); } } let m = 0; for (let k = 1; k < y.length; k++) m += ((y[k] + y[k - 1]) / 2) * (x[k] - x[k - 1]); const z = y.map((q) => q - m); return { x, y: z, pp: Math.max(...z) - Math.min(...z) }; };
    return { iv, w, st, ripple };
  }
  function wein(Vin, o) {
    const { Vo, P, fs, L3, Lm } = Object.assign({}, DEF, o), T = 1 / fs, Io = P / Vo, D = (Vo / Vin - 1) / 2, h = 0.5 - D;
    const dI = ((Vin - Vo / 2) * D * T) / L3, up = ((Vo / 2) * D * T) / Lm, dn = (((Vo - Vin) / 2) * h * T) / Lm, A = (up - dn) / 2, B = A + dn; // im: −A → B in I, B → A in II
    const av = 2 * (D * (dI + A - B) / 4 + h * (dI + A + B) / 4), p0 = 2 * (Io - av), p1 = p0 + dI; // flux current of L3–L4 in amperes of one winding
    const c = (Vin + Vo) / 2, s = (Vin - Vo) / 2, k = (v) => [v, v];
    const f = (x, y) => [(x[0] + y[0]) / 2, (x[1] + y[1]) / 2], g = (x, y) => [(x[0] - y[0]) / 2, (x[1] - y[1]) / 2], neg = (x) => [-x[0], -x[1]], u = [p0, p1], d = [p1, p0];
    const mk = (a, b, v) => { v.iC = [v.iout[0] - Io, v.iout[1] - Io]; return [a, b, v]; };
    let m = [-A, B];
    const I = mk(0, D, { im: m, iin: u, iL1: f(u, m), iL2: g(u, m), iM1: f(u, m), iout: g(u, m), iD1: g(u, m), vL3: k(Vin - Vo / 2), vM1: k(0), vM2: k(Vo), vCT: k(Vo / 2) }); m = [B, A];
    const II = mk(D, 0.5, { im: m, iin: f(d, m), iL4: g(d, m), iD3: g(d, m), iL1: m, iD2: m, iout: f(d, m), vL3: k(s), vM1: k(Vo), vM2: k(Vin), vCT: k(c) }); m = [A, -B];
    const III = mk(0.5, 0.5 + D, { im: m, iin: u, iL1: f(u, m), iL2: g(u, m), iD2: f(u, m), iout: f(u, m), vL3: k(Vin - Vo / 2), vM1: k(Vo), vM2: k(0), vCT: k(Vo / 2) }); m = [-B, -A];
    const IV = mk(0.5 + D, 1, { im: m, iin: g(d, m), iL4: f(d, m), iD3: f(d, m), iL2: neg(m), iD1: neg(m), iout: g(d, m), vL3: k(s), vM1: k(Vin), vM2: k(Vo), vCT: k(c) });
    return Object.assign(pack([I, II, III, IV], T), { D, A, B, p0, p1, Io });
  }
  function boost(Vin, o) {
    const { Vo, P, fs, Lb } = Object.assign({}, DEF, o), T = 1 / fs, Io = P / Vo, D = 1 - Vin / Vo, IL = P / Vin, r = (Vin * D * T) / Lb, a = IL - r / 2, b = IL + r / 2;
    return Object.assign(pack([[0, D, { iin: [a, b], iM1: [a, b], iout: [0, 0], iC: [-Io, -Io] }], [D, 1, { iin: [b, a], iout: [b, a], iC: [b - Io, a - Io] }]], T), { D, Io });
  }
  // isolated, matched turns n; per-unit friendly: pass Vin, D, n, Io and the two inductances
  function iso(Vin, D, n, Io, Lp, Lm, T) {
    const Vo = 2 * n * D * Vin, r = Vo / n, h = 0.5 - D, dI = ((Vin - r) * D * T) / Lp, up = (r * D * T) / Lm, dn = (r * h * T) / Lm, A = (up - dn) / 2, B = A + dn;
    const av = 2 * (D * (dI + A - B) / 2 + h * (dI + A + B) / 2) / n, p0 = n * (Io - av), p1 = p0 + dI, k = (v) => [v, v];
    const ad = (x, y, s) => [(x[0] + s * y[0]) / n, (x[1] + s * y[1]) / n], sc = (x) => [Math.abs(x[0]) / n, Math.abs(x[1]) / n], u = [p0, p1], d = [p1, p0];
    return Object.assign(pack([
      [0, D, { iin: u, iout: ad(u, [-A, B], -1), iD1: ad(u, [-A, B], -1), vL: k(Vin - r), vQ1: k(0) }],
      [D, 0.5, { iin: k(0), iout: ad(d, [B, A], 1), iD3: ad(d, k(0), 1), iD2: sc([B, A]), vL: k(-r), vQ1: k(Vin + 2 * r) }],
      [0.5, 0.5 + D, { iin: u, iout: ad(u, [A, -B], 1), iD2: ad(u, [A, -B], 1), vL: k(Vin - r), vQ1: k(2 * r) }],
      [0.5 + D, 1, { iin: k(0), iout: ad(d, [-B, -A], -1), iD3: ad(d, k(0), 1), iD1: sc([B, A]), vL: k(-r), vQ1: k(Vin) }]], T), { Vo, A, B, p0, p1 });
  }
  // averaged response to a duty step; Weinberg = buck with input 2·Vin·ΔD and Leq = 4·L3
  function duty(Vin, dD, tEnd, n) {
    const { Vo, P, L3, Lb, Co } = DEF, R = (Vo * Vo) / P, Leq = 4 * L3, h = tEnd / n, sub = 4, dt = h / sub;
    const Dw = (Vo / Vin - 1) / 2 + dD, Db = 1 - Vin / Vo + dD; let iw = Vo / R, vw = Vo, ib = P / Vin, vb = Vo; const t = [0], w = [0], b = [0];
    const fw = (i, v) => [((1 + 2 * Dw) * Vin - v) / Leq, (i - v / R) / Co], fb = (i, v) => [(Vin - (1 - Db) * v) / Lb, ((1 - Db) * i - v / R) / Co];
    const rk = (f, i, v) => { const a = f(i, v), c = f(i + (a[0] * dt) / 2, v + (a[1] * dt) / 2); return [i + c[0] * dt, v + c[1] * dt]; };
    for (let k = 1; k <= n; k++) { for (let q = 0; q < sub; q++) { [iw, vw] = rk(fw, iw, vw); [ib, vb] = rk(fb, ib, vb); } t.push(k * h); w.push(vw - Vo); b.push(vb - Vo); }
    return { t, w, b, fz: (R * (1 - (1 - Vin / Vo)) ** 2) / (2 * PI * Lb) };
  }
  const SYMBOLS = (window.SYMBOLS = window.SYMBOLS || {});
  window.WEIN = { DEF, wein, boost, iso, duty };

  // ---------------- circuits ----------------
  const H90 = (lab, o) => Object.assign({ rot: 90, len: 110, lab }, o), pd = (x, y, g) => [x, y, g || '●', { cls: 'vtxt' }];
  CIRCS.wein = {
    title: 'Non-isolated Weinberg converter', vb: '-10 28 960 500',
    parts: [['V', 'V_in', 70, 260, { side: 'left', dx: 2, pol: 1 }], ['L', 'L_3', 225, 90, { rot: -90 }], ['L', 'L_4', 425, 90, { rot: -90 }],
      ['L', 'L_1', 240, 215, { len: 130, side: 'left' }], ['L', 'L_2', 410, 215, { len: 130, flip: true }], ['sw', 'M_1', 240, 430], ['sw', 'M_2', 410, 430],
      ['d', 'D_1', 600, 295, H90('D_1')], ['d', 'D_2', 600, 345, H90('D_2', { side: 'bottom' })], ['d', 'D_3', 600, 90, H90('D_3')], ['C', 'C_o', 800, 300], ['R', 'R', 890, 300]],
    wires: [['V_in.a', [70, 90], 'L_3.a'], ['L_3.b', 'L_4.a'], ['L_4.b', 'D_3.b'], [[325, 90], [325, 150]], ['L_1.a', 'L_2.a'], ['L_1.b', 'M_1.a'], ['L_2.b', 'M_2.a'], [[410, 295], 'D_1.b'], [[240, 345], 'D_2.b'],
      ['D_3.a', [890, 90], 'R.a'], ['D_1.a', [710, 295]], ['D_2.a', [710, 345], [710, 90]], [[800, 90], 'C_o.a'], ['V_in.b', [70, 510], [890, 510], 'R.b'], ['C_o.b', [800, 510]], ['M_1.b', [240, 510]], ['M_2.b', [410, 510]]],
    dots: [[325, 90], [325, 150], [410, 295], [240, 345], [710, 90], [710, 295], [800, 90], [800, 510], [240, 510], [410, 510]],
    labels: [pd(273, 80), pd(473, 80), pd(258, 172, '■'), pd(392, 270, '■'), [325, 218, '1 : 1', { cls: 'lbl' }], [325, 62, '1 : 1', { cls: 'lbl' }], [757, 76, 'i_{out} →', { cls: 'lbl' }], [905, 96, 'V_o', { cls: 'lbl', an: 'start' }]],
    states: {
      cl: { act: ['L_3', 'L_4'], dim: ['M_1', 'M_2', 'D_1', 'D_2', 'D_3', 'L_1', 'L_2'] }, at: { act: ['L_1', 'L_2'], dim: ['D_1', 'D_2', 'D_3', 'L_3', 'L_4', 'M_1', 'M_2'] },
      I: { on: ['M_1'], txt: [[226, 351, '0', { an: 'end' }], [420, 326, 'V_o', { an: 'start' }], [337, 136, 'V_o/2', { an: 'start' }]],
        flow: [{ p: ['V_in', [70, 90], 'L_3', [325, 90], [325, 150], [240, 150], 'L_1', 'M_1', [240, 510], [70, 510], 'V_in.b'] }, { p: [[325, 150], [410, 150], 'L_2', [410, 295], 'D_1', [710, 295], [710, 90], [890, 90], 'R', [890, 510], [240, 510]], c: 2 }] },
      II: { txt: [[226, 351, 'V_o', { an: 'end' }], [420, 326, 'V_{in}', { an: 'start' }], [337, 136, '(V_{in}+V_o)/2', { an: 'start' }]],
        flow: [{ p: ['V_in', [70, 90], 'L_3', 'L_4', 'D_3', [890, 90], 'R', [890, 510], [70, 510], 'V_in.b'], c: 2 }, { p: [[325, 90], [325, 150], [240, 150], 'L_1', [240, 345], 'D_2', [710, 345], [710, 90]], c: 3 }] },
      III: { on: ['M_2'], txt: [[226, 351, 'V_o', { an: 'end' }], [420, 326, '0', { an: 'start' }], [337, 136, 'V_o/2', { an: 'start' }]],
        flow: [{ p: ['V_in', [70, 90], 'L_3', [325, 90], [325, 150], [410, 150], 'L_2', 'M_2', [410, 510], [70, 510], 'V_in.b'] }, { p: [[325, 150], [240, 150], 'L_1', [240, 345], 'D_2', [710, 345], [710, 90], [890, 90], 'R', [890, 510], [410, 510]], c: 2 }] },
      IV: { txt: [[226, 351, 'V_{in}', { an: 'end' }], [420, 326, 'V_o', { an: 'start' }], [337, 136, '(V_{in}+V_o)/2', { an: 'start' }]],
        flow: [{ p: ['V_in', [70, 90], 'L_3', 'L_4', 'D_3', [890, 90], 'R', [890, 510], [70, 510], 'V_in.b'], c: 2 }, { p: [[325, 90], [325, 150], [410, 150], 'L_2', [410, 295], 'D_1', [710, 295], [710, 90]], c: 3 }] },
    },
  };
  CIRCS.bst = {
    title: 'Boost converter', vb: '-10 28 660 400',
    parts: [['V', 'V_in', 70, 230, { side: 'left', dx: 2, pol: 1 }], ['L', 'L', 190, 90, { rot: -90 }], ['sw', 'M', 310, 230], ['d', 'D', 420, 90, H90('D')], ['C', 'C_o', 520, 230], ['R', 'R', 600, 230]],
    wires: [['V_in.a', [70, 90], 'L.a'], ['L.b', 'D.b'], [[310, 90], 'M.a'], ['D.a', [600, 90], 'R.a'], [[520, 90], 'C_o.a'], ['V_in.b', [70, 400], [600, 400], 'R.b'], ['M.b', [310, 400]], ['C_o.b', [520, 400]]],
    dots: [[310, 90], [520, 90], [310, 400], [520, 400]], labels: [[614, 86, 'V_o', { cls: 'lbl', an: 'start' }]],
    states: {
      on: { on: ['M'], flow: [['V_in', [70, 90], 'L', [310, 90], 'M', [310, 400], [70, 400], 'V_in.b'], { p: ['C_o', [520, 90], [600, 90], 'R', [600, 400], [520, 400], 'C_o.b'], c: 2 }] },
      off: { flow: [{ p: ['V_in', [70, 90], 'L', 'D', [600, 90], 'R', [600, 400], [70, 400], 'V_in.b'], c: 2 }] },
    },
  };
  const gnd = (x, y) => [[[x, y], [x, y + 14]], [[x - 15, y + 14], [x + 15, y + 14]], [[x - 9, y + 21], [x + 9, y + 21]], [[x - 3, y + 28], [x + 3, y + 28]]];
  const inP = ['V_in', [70, 290], 'L_p', [398, 290]], outR = [[710, 90], [890, 90], 'R', [890, 300], [845, 300]];
  CIRCS.weiniso = {
    title: 'Isolated Weinberg converter', vb: '-25 28 975 510',
    parts: [['V', 'V_in', 70, 410, { side: 'left', dx: 2, pol: 1 }], ['L', 'N_2', 130, 200, { rot: -90 }], ['L', 'L_p', 130, 290, { rot: -90, lab: 'L_p (N_1)', side: 'bottom', flip: true }],
      ['xf', 'T', 430, 290, { gap: 64, len: 240, ct: 1, ctp: 1, lab: '1 : n', dot: ['b', 'a'] }], ['sw', 'Q_1', 215, 460], ['sw', 'Q_2', 345, 460],
      ['d', 'D_1', 600, 170, H90('D_1')], ['d', 'D_2', 600, 410, H90('D_2')], ['d', 'D_3', 600, 90, H90('D_3')], ['C', 'C_o', 800, 200], ['R', 'R', 890, 200]],
    wires: [['V_in.a', [70, 290]], ['L_p.b', [398, 290]], ['Tp1.a', [215, 170], 'Q_1.a'], ['Tp2.b', [345, 410]], [[345, 410], 'Q_2.a'], ['V_in.b', [70, 520], [345, 520], 'Q_2.b'], ['Q_1.b', [215, 520]],
      ['N_2.a', [30, 200]], ...gnd(30, 200), ['N_2.b', [190, 90], 'D_3.b'], ['D_3.a', [890, 90], 'R.a'], ['Ts1.a', 'D_1.b'], ['Ts2.b', 'D_2.b'], ['D_1.a', [710, 170]], ['D_2.a', [710, 410], [710, 90]], [[462, 290], [530, 290]], ...gnd(530, 290),
      [[800, 90], 'C_o.a'], ['C_o.b', [800, 300], [890, 300], 'R.b'], ...gnd(845, 300), [[90, 241], [170, 241]], [[90, 249], [170, 249]]],
    dots: [[398, 290], [215, 520], [710, 90], [710, 170], [800, 90], [462, 290], [845, 300]],
    labels: [pd(82, 192), pd(82, 280), [757, 76, 'i_{out} →', { cls: 'lbl' }], [905, 96, 'V_o', { cls: 'lbl', an: 'start' }]],
    states: {
      I: { on: ['Q_1'], txt: [[208, 176, '0', { an: 'end' }], [336, 404, '2V_o/n', { an: 'end' }], [300, 280, 'V_o/n', { an: 'middle' }]], flow: [{ p: inP.concat(['Tp1', [215, 170], 'Q_1', [215, 520], [70, 520], 'V_in.b']) }, { p: [[530, 304], [530, 290], [462, 290], 'Ts1', 'D_1', [710, 170]].concat(outR), c: 2 }] },
      II: { txt: [[232, 160, 'V_{in}+2V_o/n', { an: 'start' }], [336, 404, 'V_{in}', { an: 'end' }], [292, 280, 'V_{in}+V_o/n', { an: 'middle' }]], flow: [{ p: [[30, 214], [30, 200], 'N_2', [190, 200], [190, 90], 'D_3'].concat(outR), c: 2 }, { p: [[530, 304], [530, 290], [462, 290], 'Ts2', 'D_2', [710, 410], [710, 90]], c: 3 }] },
      III: { on: ['Q_2'], txt: [[232, 160, '2V_o/n', { an: 'start' }], [332, 404, '0', { an: 'end' }], [300, 280, 'V_o/n', { an: 'middle' }]], flow: [{ p: inP.concat(['Tp2', [345, 410], 'Q_2', [345, 520], [70, 520], 'V_in.b']) }, { p: [[530, 304], [530, 290], [462, 290], 'Ts2', 'D_2', [710, 410]].concat(outR), c: 2 }] },
      IV: { txt: [[232, 160, 'V_{in}', { an: 'start' }], [336, 404, 'V_{in}+2V_o/n', { an: 'end' }], [292, 280, 'V_{in}+V_o/n', { an: 'middle' }]], flow: [{ p: [[30, 214], [30, 200], 'N_2', [190, 200], [190, 90], 'D_3'].concat(outR), c: 2 }, { p: [[530, 304], [530, 290], [462, 290], 'Ts1', 'D_1', [710, 170], [710, 90]], c: 3 }] },
    },
  };

  // ---------------- the symbols, one at a time on the circuit ----------------
  Object.assign(CIRCS.wein.states, {
    s_iin: { flow: [{ p: ['V_in.a', [70, 90], 'L_3', [325, 90]] }], txt: [[130, 76, 'i_{in}', {}]] },
    s_ct: { act: [], txt: [[337, 136, 'v_{CT}', { an: 'start' }]] },
    s_vl3: { act: ['L_3'], txt: [[166, 80, '+', {}], [300, 126, '−', {}], [225, 134, 'v_{L3}', {}]] },
    s_phi: { act: ['L_3', 'L_4'], flow: [{ p: [[150, 90], 'L_3', 'L_4', [500, 90]], c: 2 }], txt: [[425, 132, 'φ = i_{L3} + i_{L4}', {}]] },
    s_iout: { flow: [{ p: [[710, 90], [890, 90], 'R', [890, 510], [800, 510]], c: 2 }] },
    s_im: { act: ['L_1', 'L_2'], flow: [{ p: [[325, 150], [240, 150], 'L_1', [240, 345]], c: 3 }], txt: [[336, 252, 'i_m', {}]] },
    s_vm1: { act: [], txt: [[214, 372, '+', {}], [214, 496, '−', {}], [166, 438, 'v_{M1}', {}]] },
  });
  SYMBOLS.wein = { c: 'wein', items: [
    { st: 's_iin', s: 'i<sub>in</sub>', n: 'Battery current.', d: 'The current of the battery. It is always the current of L<sub>3</sub>.', v: 'steps between about 20 A and 10 A' },
    { st: 's_ct', s: 'v<sub>CT</sub>', n: 'Centre-tap voltage.', d: 'The point where L<sub>1</sub> and L<sub>2</sub> meet, measured to ground.', v: '50 V with a switch on, 80 V with both off' },
    { st: 's_vl3', s: 'v<sub>L3</sub>', n: 'Voltage across L<sub>3</sub>.', d: 'Battery side minus tap side. Positive: the current of L<sub>3</sub>–L<sub>4</sub> rises. Negative: it falls.', v: '+10 V or −20 V' },
    { st: 's_phi', s: 'φ', n: 'Flux current of L<sub>3</sub>–L<sub>4</sub>.', d: 'φ = i<sub>L3</sub> + i<sub>L4</sub>, in ampere. It measures the flux in the common core, so it cannot jump, even when L<sub>4</sub> joins in.', v: '18.0 … 21.7 A' },
    { st: 's_iout', s: 'i<sub>out</sub>', n: 'Bus current.', d: 'The sum of the three diode currents, before C<sub>o</sub>. It never stops.', v: 'about 10 A' },
    { st: 's_im', s: 'i<sub>m</sub>', n: 'Magnetizing current of L<sub>1</sub>–L<sub>2</sub>.', d: 'i<sub>L1</sub> − i<sub>L2</sub>, the small current that makes the flux of the autotransformer. It changes sign every half period.', v: '−1.1 … 1.1 A' },
    { st: 's_vm1', s: 'v<sub>M1</sub>', n: 'Switch voltage.', d: 'Drain to ground. It is 0 while M1 is on.', v: '0, 60 or 100 V' },
  ] };

  // ---------------- duty: two gates half a period apart ----------------
  SIMS.weinduty = (host, cfg) => K.lab(host, {
    side: 430, h: (cfg && cfg.h) || 640,
    ctl: [{ id: 'd', label: 'Duty D of each switch', min: 0.05, max: 0.48, step: 0.01, value: 0.33, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 'a', label: 'One switch on: D·T<sub>s</sub>' }, { id: 'b', label: 'Both off: (½ − D)·T<sub>s</sub>' }, { id: 'v', label: 'V<sub>o</sub> = (1 + 2D)·V<sub>in</sub>' }, { id: 'l', label: 'v<sub>L3</sub>, on / off' }],
    text: 'V<sub>in</sub> = 60 V, f<sub>s</sub> = 100 kHz for each switch, so T<sub>s</sub> = 1/f<sub>s</sub> = 10 µs.',
    steps: [{ d: 0.33 }, { d: 0.15 }, { d: 0.45 }], live: 8,
    draw({ ctx, cv, P, ro }) {
      const D = P.d, Vin = 60, Vo = (1 + 2 * D) * Vin, on = Vin - Vo / 2, off = (Vin - Vo) / 2, s1 = col('--s1'), ac = col('--accent'), sq = (a) => { const x = [0], y = [0]; for (let k = 0; k < 2; k++) for (const [e, v] of [[a + k, 1], [a + k + D, 0]]) { x.push(e, e); y.push(y[y.length - 1], v); } x.push(2); y.push(0); return { x, y, width: 3 }; };
      const v = { x: [], y: [], width: 3, color: ac }; for (let k = 0; k < 4; k++) { v.x.push(k / 2, k / 2 + D, k / 2 + D, k / 2 + 0.5); v.y.push(on, on, off, off); }
      let ph = 0; const f = { x: [0], y: [0], width: 3.2 }; for (let k = 0; k < 4; k++) { ph += on * D; f.x.push(k / 2 + D); f.y.push(ph); ph += off * (0.5 - D); f.x.push(k / 2 + 0.5); f.y.push(ph); }
      const g = K.stack(ctx, { x: 110, y: 34, w: cv.w - 124, h: cv.h - 72 }, { xlim: [0, 2], fs: 19, gap: 14, labx: 66, bands: [{ x0: 0, x1: D, color: ac + '1c' }, { x0: 0.5, x1: 0.5 + D, color: s1 + '1c' }], xticks: [[0, '0'], [D, D < 0.38 && D > 0.08 ? 'D·T_s' : ''], [0.5, 'T_s/2'], [1, 'T_s'], [1.5, ''], [2, '2T_s']], rows: [
        { lab: 'gate M1', h: 1.1, ylim: [-0.1, 2.25], s: [sq(0)] }, { lab: 'gate M2', h: 1.1, color: s1, ylim: [-0.1, 2.25], s: [Object.assign(sq(0.5), { color: s1 })] },
        { lab: 'v_{L3}', h: 1.2, color: ac, ylim: [-34, 34], yticks: [[0, '0'], [on, Math.round(on) + ' V'], [off, '−' + Math.round(-off) + ' V']].filter((q, i) => !i || Math.abs(q[0]) > 7), labx: 74, s: [v] }, { lab: 'φ', h: 1, ylim: [-1.5, 6], s: [f] }] });
      K.dim(ctx, g.X(0), g.X(D), g.rows[0].Y(1.35), 'D·T_s', ac); if (0.5 - D > 0.09) K.dim(ctx, g.X(D), g.X(0.5), g.rows[0].Y(0.42), '(½ − D)·T_s', col('--muted')); K.dim(ctx, g.X(0), g.X(0.5), g.rows[1].Y(1.35), 'T_s/2', s1);
      ctx.font = '700 19px ' + K.font; ctx.fillStyle = col('--ink2'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; [['I', D / 2], ['II', (D + 0.5) / 2], ['III', 0.5 + D / 2], ['IV', (D + 1.5) / 2]].forEach(([n, x]) => ctx.fillText(n, g.X(x), 16));
      ro.a((10 * D).toFixed(2) + ' µs'); ro.b((10 * (0.5 - D)).toFixed(2) + ' µs'); ro.v(Vo.toFixed(0) + ' V'); ro.l('+' + on.toFixed(0) + ' / −' + (-off).toFixed(0) + ' V'); return g;
    },
    over: ({ ctx, g, tau }) => K.cursor(ctx, g, 2 * tau),
  });

  // ---------------- mode explorers ----------------
  const gates = (D, lab) => ({ lab, h: 0.62, ylim: [-0.1, 1.15], s: [{ x: [0, D, D, 1], y: [1, 1, 0, 0], width: 2.6 }, { x: [0, 0.5, 0.5, 0.5 + D, 0.5 + D, 1], y: [0, 0, 1, 1, 0, 0], width: 2.6, color: col('--s1') }] });
  const xt = (D) => [[0, '0'], [D, 'DT_s'], [0.5, 'T_s/2'], [0.5 + D, ''], [1, 'T_s']];
  const row = (s, lab, n, ylim, o) => Object.assign({ lab, ylim, s: [Object.assign({ color: o && o.color }, s.w(n))] }, o);
  const M0 = wein(60);
  MODES.wein = {
    c: 'wein',
    waves() {
      const a = col('--accent'), b = col('--s1');
      return { xlim: [0, 1], left: 116, xticks: xt(M0.D), labx: 64, rows: [gates(M0.D, 'M_1  M_2'),
        row(M0, 'i_{in}', 'iin', [0, 25], { yticks: [[0, '0'], [10, 'i_{out}', 1], [20, '2i_{out}', 1]] }), row(M0, 'i_{out}', 'iout', [0, 14], { color: b, yticks: [[0, '0'], [10, 'I_o', 1]] }),
        row(M0, 'v_{L3}', 'vL3', [-32, 22], { color: a, yticks: [[0, '0']] }), row(M0, 'v_{M1}', 'vM1', [-8, 112], { yticks: [[0, '0'], [60, 'V_{in}', 1], [100, 'V_o', 1]] })] };
    },
    modes: [
      { why: '<p><span class="q">What happens</span>M1 is on for D·T<sub>s</sub>. The battery current goes through L<sub>3</sub> to the centre tap and splits there: one half through L<sub>1</sub> and M1 to ground, one half through L<sub>2</sub> and D<sub>1</sub> to the bus.</p><p><span class="q">Where the equation comes from</span><b>Voltage.</b> M1 holds the lower end of L<sub>1</sub> at 0. D<sub>1</sub> holds the lower end of L<sub>2</sub> at V<sub>o</sub>. L<sub>1</sub> and L<sub>2</sub> have equal turns, so the tap is in the middle: v<sub>CT</sub> = V<sub>o</sub>/2. L<sub>3</sub> lies between battery and tap:<span class="f">v<sub>L3</sub> = V<sub>in</sub> − V<sub>o</sub>/2</span><b>Current.</b> Equal turns carry equal currents, apart from the small i<sub>m</sub>:<span class="f">i<sub>in</sub> = 2i<sub>out</sub> + i<sub>m</sub></span></p><p><span class="q">With the numbers of the plot</span><span class="f">v<sub>L3</sub> = 60 − 50 = +10 V</span>The current of L<sub>3</sub> rises from 18.0 to 21.7 A in 3.33 µs. The bus gets about half, 10 A.</p>', st: 'I', n: 'I, M1 on', eq: 'v<sub>L3</sub> = V<sub>in</sub> − V<sub>o</sub>/2, &nbsp;i<sub>in</sub> = 2i<sub>out</sub> + i<sub>m</sub>, &nbsp;v<sub>M2</sub> = V<sub>o</sub>', x0: 0, x1: M0.D, t: 'Interval I: M1 on', cap: 'The current of L3 splits at the centre tap: one half goes to M1, <b>the other half to the bus through D1</b>. L3 sees V<sub>in</sub> − V<sub>o</sub>/2 &gt; 0.' },
      { why: '<p><span class="q">What happens</span>Both switches are off for (½ − D)·T<sub>s</sub>. The core of L<sub>3</sub>–L<sub>4</sub> must keep its flux, so L<sub>4</sub> now conducts too. Battery, L<sub>3</sub>, L<sub>4</sub> and D<sub>3</sub> form one path to the bus.</p><p><span class="q">Where the equation comes from</span><b>Voltage.</b> L<sub>3</sub> and L<sub>4</sub> are in series between V<sub>in</sub> and V<sub>o</sub> and share the difference equally:<span class="f">v<sub>L3</sub> = (V<sub>in</sub> − V<sub>o</sub>)/2</span><b>Current.</b> The flux needs φ ampere. Twice the turns need half the current, and all of it goes to the bus:<span class="f">i<sub>in</sub> = i<sub>out</sub> ≈ φ/2</span></p><p><span class="q">With the numbers of the plot</span><span class="f">v<sub>L3</sub> = (60 − 100)/2 = −20 V</span>Before: L<sub>3</sub> alone with 21.7 A. After: L<sub>3</sub> and L<sub>4</sub> with about 10.8 A. The battery current halves, the bus current stays near 10 A. i<sub>m</sub> (1.1 A) leaves through D<sub>2</sub>, so M1 blocks V<sub>o</sub> = 100 V.</p>', st: 'II', n: 'II, both off', eq: 'v<sub>L3</sub> = (V<sub>in</sub> − V<sub>o</sub>)/2, &nbsp;i<sub>in</sub> = i<sub>out</sub>, &nbsp;v<sub>M1</sub> = V<sub>o</sub>, v<sub>M2</sub> = V<sub>in</sub>', x0: M0.D, x1: 0.5, t: 'Interval II: both off', cap: 'The flux current moves to <b>L3 + L4 in series and reaches the bus through D3</b>. The small magnetizing current of L1–L2 leaves through D2 (green).' },
      { why: '<p><span class="q">What happens</span>The same as I with the other half: M2 is on for D·T<sub>s</sub>. L<sub>2</sub> now carries the switch current, and L<sub>1</sub> feeds the bus through D<sub>2</sub>.</p><p><span class="q">Where the equation comes from</span>M2 holds the lower end of L<sub>2</sub> at 0, and D<sub>2</sub> holds the lower end of L<sub>1</sub> at V<sub>o</sub>. The tap is again at V<sub>o</sub>/2:<span class="f">v<sub>L3</sub> = V<sub>in</sub> − V<sub>o</sub>/2</span>i<sub>m</sub> has the opposite direction in this half period, so its sign changes:<span class="f">i<sub>in</sub> = 2i<sub>out</sub> − i<sub>m</sub></span></p><p><span class="q">With the numbers of the plot</span>v<sub>L3</sub> = <span class="v">+10 V</span>, 18.0 to 21.7 A again. M1 is off and sees V<sub>o</sub> = 100 V.</p>', st: 'III', n: 'III, M2 on', eq: 'v<sub>L3</sub> = V<sub>in</sub> − V<sub>o</sub>/2, &nbsp;i<sub>in</sub> = 2i<sub>out</sub> − i<sub>m</sub>, &nbsp;v<sub>M1</sub> = V<sub>o</sub>', x0: 0.5, x1: 0.5 + M0.D, t: 'Interval III: M2 on', cap: 'Mirror image of I. Now <b>D2 feeds the bus</b> and M1 blocks V<sub>o</sub>.' },
      { why: '<p><span class="q">What happens</span>The same as II. L<sub>3</sub>, L<sub>4</sub> and D<sub>3</sub> feed the bus. The magnetizing current is negative now: it flows in L<sub>2</sub> and leaves through D<sub>1</sub>.</p><p><span class="q">Where the equation comes from</span>Same loop as in II:<span class="f">v<sub>L3</sub> = (V<sub>in</sub> − V<sub>o</sub>)/2</span>D<sub>1</sub> conducts, so M2 blocks V<sub>o</sub>. The tap is at (V<sub>in</sub> + V<sub>o</sub>)/2, so M1 sees 2v<sub>CT</sub> − V<sub>o</sub> = V<sub>in</sub>.</p><p><span class="q">With the numbers of the plot</span>v<sub>L3</sub> = <span class="v">−20 V</span> for 1.67 µs. Check the balance of L<sub>3</sub>:<span class="f">10 V·3.33 µs = 20 V·1.67 µs</span>What L<sub>3</sub> gains while a switch is on, it gives back while both are off.</p>', st: 'IV', n: 'IV, both off', eq: 'v<sub>L3</sub> = (V<sub>in</sub> − V<sub>o</sub>)/2, &nbsp;i<sub>in</sub> = i<sub>out</sub>, &nbsp;v<sub>M1</sub> = V<sub>in</sub>, v<sub>M2</sub> = V<sub>o</sub>', x0: 0.5 + M0.D, x1: 1, t: 'Interval IV: both off', cap: 'Mirror image of II. The magnetizing current is negative and returns through L2 and D1.' },
    ],
  };
  const S0 = iso(1, 0.35, 1, 1, 0.55, 5, 1);
  MODES.weiniso = {
    c: 'weiniso',
    waves() {
      const a = col('--accent'), b = col('--s1'), v = 0.7;
      return { xlim: [0, 1], left: 132, xticks: xt(0.35), labx: 92, rows: [gates(0.35, 'Q_1  Q_2'),
        row(S0, 'i_{in}', 'iin', [0, 1.35], { yticks: [[0, '0'], [1, 'n·i_{out}', 1]] }), row(S0, 'i_{out}', 'iout', [0, 1.35], { color: b, yticks: [[0, '0'], [1, 'I_o', 1]] }),
        row(S0, 'v_{Lp}', 'vL', [-0.9, 0.5], { color: a, yticks: [[0, '0']] }), row(S0, 'v_{Q1}', 'vQ1', [-0.2, 2.6], { yticks: [[0, '0'], [1, 'V_{in}', 1], [1 + 2 * v, 'V_{in}+2V_o/n', 1]] })] };
    },
    modes: [
      { why: '<p><span class="q">What happens</span>Q<sub>1</sub> is on for D·T<sub>s</sub>. The battery current flows through L<sub>p</sub> and the upper primary half. The transformer passes it on: D<sub>1</sub> feeds the bus.</p><p><span class="q">Where the equation comes from</span>D<sub>1</sub> connects the secondary half to V<sub>o</sub>. Seen from the primary, this is V<sub>o</sub>/n across one half winding. Q<sub>1</sub> holds its end at 0, so the tap is at V<sub>o</sub>/n:<span class="f">v<sub>Lp</sub> = V<sub>in</sub> − V<sub>o</sub>/n</span>Current ratio of a 1 : n transformer, plus i<sub>m</sub>:<span class="f">i<sub>in</sub> = n·i<sub>out</sub> + i<sub>m</sub></span></p><p><span class="q">With the numbers of the plot</span>Take V<sub>in</sub> = 60 V and V<sub>o</sub>/n = 42 V:<span class="f">v<sub>Lp</sub> = +18 V</span>Q<sub>2</sub> sees both halves: 2·42 = 84 V.</p>', st: 'I', n: 'I, Q1 on', eq: 'v<sub>Lp</sub> = V<sub>in</sub> − V<sub>o</sub>/n, &nbsp;i<sub>in</sub> = n·i<sub>out</sub> + i<sub>m</sub>, &nbsp;v<sub>Q2</sub> = 2V<sub>o</sub>/n', x0: 0, x1: 0.35, t: 'Interval I: Q1 on', cap: 'Forward path: the transformer delivers i<sub>in</sub>/n through D1. L<sub>p</sub> charges with V<sub>in</sub> − V<sub>o</sub>/n.' },
      { why: '<p><span class="q">What happens</span>Both switches are off. The battery has no path, so i<sub>in</sub> is zero. The energy of L<sub>p</sub> leaves through its second winding N<sub>2</sub> and D<sub>3</sub>, as in a flyback converter.</p><p><span class="q">Where the equation comes from</span>D<sub>3</sub> connects N<sub>2</sub> to V<sub>o</sub>. N<sub>2</sub> has n times the turns of L<sub>p</sub>, so L<sub>p</sub> sees<span class="f">v<sub>Lp</sub> = −V<sub>o</sub>/n</span>This lifts the tap to V<sub>in</sub> + V<sub>o</sub>/n. The magnetizing current keeps D<sub>2</sub> on, which adds one more V<sub>o</sub>/n at Q<sub>1</sub>:<span class="f">v<sub>Q1</sub> = V<sub>in</sub> + 2V<sub>o</sub>/n</span></p><p><span class="q">With the numbers of the plot</span><span class="f">v<sub>Lp</sub> = −42 V</span><span class="f">v<sub>Q1</sub> = 60 + 84 = 144 V</span>This is the highest switch voltage of the converter.</p>', st: 'II', n: 'II, both off', eq: 'v<sub>Lp</sub> = −V<sub>o</sub>/n, &nbsp;i<sub>in</sub> = 0, &nbsp;v<sub>Q1</sub> = V<sub>in</sub> + 2V<sub>o</sub>/n, v<sub>Q2</sub> = V<sub>in</sub>', x0: 0.35, x1: 0.5, t: 'Interval II: both off', cap: '<b>The battery current is zero.</b> N<sub>2</sub> feeds the bus through D3 (flyback path), and Q1 blocks V<sub>in</sub> + 2V<sub>o</sub>/n.' },
      { why: '<p><span class="q">What happens</span>The same as I with the lower half windings: Q<sub>2</sub> and D<sub>2</sub> conduct.</p><p><span class="q">Where the equation comes from</span>Same loop as in I:<span class="f">v<sub>Lp</sub> = V<sub>in</sub> − V<sub>o</sub>/n</span>i<sub>m</sub> has changed its direction:<span class="f">i<sub>in</sub> = n·i<sub>out</sub> − i<sub>m</sub></span></p><p><span class="q">With the numbers of the plot</span>v<sub>Lp</sub> = <span class="v">+18 V</span>. Now Q<sub>1</sub> sees 84 V.</p>', st: 'III', n: 'III, Q2 on', eq: 'v<sub>Lp</sub> = V<sub>in</sub> − V<sub>o</sub>/n, &nbsp;i<sub>in</sub> = n·i<sub>out</sub> − i<sub>m</sub>, &nbsp;v<sub>Q1</sub> = 2V<sub>o</sub>/n', x0: 0.5, x1: 0.85, t: 'Interval III: Q2 on', cap: 'Mirror image of I: lower half windings and D2.' },
      { why: '<p><span class="q">What happens</span>The same as II. N<sub>2</sub> and D<sub>3</sub> feed the bus. The magnetizing current returns through D<sub>1</sub>.</p><p><span class="q">Where the equation comes from</span>Same as in II:<span class="f">v<sub>Lp</sub> = −V<sub>o</sub>/n</span>Now Q<sub>2</sub> sees V<sub>in</sub> + 2V<sub>o</sub>/n, and Q<sub>1</sub> sees V<sub>in</sub>.</p><p><span class="q">With the numbers of the plot</span>Balance of L<sub>p</sub> with D = 0.35:<span class="f">18 V·0.35 = 42 V·0.15</span>Both sides are 6.3 V, times T<sub>s</sub>. This gives V<sub>o</sub> = 2nD·V<sub>in</sub>.</p>', st: 'IV', n: 'IV, both off', eq: 'v<sub>Lp</sub> = −V<sub>o</sub>/n, &nbsp;i<sub>in</sub> = 0, &nbsp;v<sub>Q1</sub> = V<sub>in</sub>, v<sub>Q2</sub> = V<sub>in</sub> + 2V<sub>o</sub>/n', x0: 0.85, x1: 1, t: 'Interval IV: both off', cap: 'Mirror image of II. The magnetizing current now returns through D1.' },
    ],
  };

  // ---------------- volt-second figure ----------------
  SIMS.weinvs = function (host, cfg) {
    const cv = K.canvas(cfg.w || 760, cfg.h || 470); host.append(cv.el); let k = cfg.k || 0;
    let tau = null; // position in the half period while the animation runs
    function paint() {
      cv.clear(); const ctx = cv.ctx, D = 1 / 3, x0 = 40, W = cv.w - 90, X = (t) => x0 + (t / 0.5) * W, y0 = cv.h * 0.44, U = cv.h * 0.016, up = 10 * U, dn = 20 * U, a = col('--accent'), b = col('--s1'); // 60 V: +10 V, −20 V
      ctx.fillStyle = a + '2e'; ctx.fillRect(X(0), y0 - up, X(D) - X(0), up); if (k >= 1) { ctx.fillStyle = b + '2a'; ctx.fillRect(X(D), y0, X(0.5) - X(D), dn); }
      ctx.strokeStyle = col('--muted'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x0, 20); ctx.lineTo(x0, cv.h - 20); ctx.moveTo(x0, y0); ctx.lineTo(cv.w - 20, y0); ctx.stroke();
      if (tau != null && k >= 2) {
        const t = tau * 0.5, q = t < D ? 10 * t : 10 * D - 20 * (t - D); ctx.fillStyle = a + '66'; ctx.fillRect(X(0), y0 - up, X(Math.min(t, D)) - X(0), up); if (t > D) { ctx.fillStyle = b + '66'; ctx.fillRect(X(D), y0, X(t) - X(D), dn); }
        ctx.strokeStyle = col('--ink2'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(t), 50); ctx.lineTo(X(t), cv.h - 34); ctx.stroke();
        ctx.font = '700 24px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; K.ctext(ctx, '∫ v_{L3} dt = ' + (q * 10).toFixed(0).replace('-0', '0') + ' V·µs', x0 + 20, cv.h - 22);
      }
      ctx.lineWidth = 4; ctx.strokeStyle = a; ctx.beginPath(); ctx.moveTo(X(0), y0 - up); ctx.lineTo(X(D), y0 - up); ctx.stroke(); if (k >= 1) { ctx.strokeStyle = b; ctx.beginPath(); ctx.moveTo(X(D), y0 + dn); ctx.lineTo(X(0.5), y0 + dn); ctx.stroke(); ctx.lineWidth = 1.6; ctx.strokeStyle = col('--ink2'); ctx.beginPath(); ctx.moveTo(X(D), y0 - up); ctx.lineTo(X(D), y0 + dn); ctx.stroke(); }
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; const tx = (s, x, y, c, f) => { ctx.font = (f || '700 25px ') + K.font; ctx.fillStyle = c; K.ctext(ctx, s, x, y); };
      tx('V_{in} − V_o/2', X(D / 2), y0 - up - 24, a); tx('A_1', X(D / 2), y0 - up / 2, a); tx('D·T_s', X(D / 2), y0 + 24, col('--ink2'), '600 22px ');
      if (k >= 1) { tx('(V_{in} − V_o)/2', X((D + 0.5) / 2), y0 + dn + 26, b); tx('A_2', X((D + 0.5) / 2), y0 + dn / 2, b); tx('(½ − D)·T_s', X((D + 0.5) / 2), y0 - 24, col('--ink2'), '600 22px '); }
      ctx.textAlign = 'left'; tx('v_{L3}', x0 + 10, 26, col('--ink')); ctx.textAlign = 'right'; tx('T_s/2', cv.w - 24, y0 + 24, col('--muted'), '600 20px ');
    }
    const L = K.loop((dt) => { tau = ((tau || 0) + dt / 6) % 1.12; const u = tau; tau = Math.min(1, u); paint(); tau = u; }), go = () => { if (!K.calm && k >= 2) L.start(); else { L.stop(); tau = null; } };
    K.onTheme(paint); paint();
    return { step(q) { if (cfg.k == null) k = q; tau = null; go(); paint(); }, start: go, stop() { L.stop(); tau = null; paint(); }, toggle() { if (L.on) L.stop(); else L.start(); } };
  };

  // ---------------- labs ----------------
  const vf = (v) => v + ' V', VIN = (v) => ({ id: 'v', label: 'Battery voltage V<sub>in</sub>', min: 56, max: 84, step: 1, value: v || 70, fmt: vf });
  SIMS.weingain = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 600, ctl: [VIN(70)],
    ro: [{ id: 'dw', label: 'Weinberg: D' }, { id: 'db', label: 'Boost: D' }, { id: 'sw', label: 'Weinberg: dV<sub>o</sub>/dD' }, { id: 'sb', label: 'Boost: dV<sub>o</sub>/dD' }],
    text: 'V<sub>o</sub> = 100 V. The slope tells how much the bus moves for 1 % more duty.', steps: [{ v: 70 }, { v: 56 }, { v: 84 }],
    draw({ ctx, cv, P, ro }) {
      const x = K.lin(0, 0.5, 101), g = 100 / P.v, dw = (g - 1) / 2, db = 1 - 1 / g, a = col('--accent'), b = col('--s1');
      const o = K.plot(ctx, { x: 84, y: 38, w: cv.w - 104, h: cv.h - 102 }, { xlim: [0, 0.5], ylim: [1, 2], xticks: [0, 0.1, 0.2, 0.3, 0.4, 0.5], yticks: [1, 1.2, 1.4, 1.6, 1.8, 2], ylabel: 'gain Vo / Vin', ylabelOff: 62, xlabel: 'duty D of each switch', bands: [{ y0: 100 / 84, y1: 100 / 56, color: a + '12' }],
        hlines: [{ v: g, color: col('--muted'), dash: [6, 5] }], series: [{ x, y: x.map((d) => 1 + 2 * d), color: a, width: 4 }, { x, y: x.map((d) => 1 / (1 - d)), color: b, width: 4 }], legend: [['Weinberg, 1 + 2D', a], ['boost, 1/(1 − D)', b]] });
      for (const [d, c] of [[dw, a], [db, b]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(o.X(d), o.Y(g), 10, 0, 7); ctx.fill(); ctx.strokeStyle = c; ctx.lineWidth = 1.8; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(o.X(d), o.Y(g)); ctx.lineTo(o.X(d), o.Y(1)); ctx.stroke(); ctx.setLineDash([]); }
      ctx.font = '600 18px ' + K.font; ctx.fillStyle = col('--muted'); ctx.textAlign = 'right'; ctx.fillText('gain needed for 56–84 V', o.X(0.49), o.Y(1.22));
      ro.dw(dw.toFixed(2)); ro.db(db.toFixed(2)); ro.sw((2 * P.v / 100).toFixed(2) + ' V per %'); ro.sb((P.v / (1 - db) ** 2 / 100).toFixed(2) + ' V per %');
    },
  });

  // winding currents and the effect of Lm
  SIMS.weinwave = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 620, ctl: [VIN(60), { id: 'm', label: 'L<sub>m</sub> of L1–L2, relative to L3', min: 4, max: 60, step: 1, value: 10, fmt: (v) => v + ' ×' }],
    ro: [{ id: 'd', label: 'Duty D' }, { id: 'j', label: 'Step in i<sub>out</sub> at turn-off' }, { id: 'r', label: 'i<sub>C</sub>, RMS' }, { id: 'p', label: 'Switch peak current' }],
    text: 'L3 = 9 µH, 1 kW, 100 kHz.', steps: [{ v: 60, m: 10 }, { v: 60, m: 50 }, { v: 75, m: 10 }],
    draw({ ctx, cv, P, ro }) {
      const s = wein(P.v, { Lm: P.m * 9e-6 }), a = col('--accent'), b = col('--s1'), g = col('--s3'), X = 124;
      const gr = K.stack(ctx, { x: X, y: 8, w: cv.w - X - 12, h: cv.h - 48 }, { xlim: [0, 1], fs: 18, labx: 66, xticks: xt(s.D), bands: [{ x0: 0, x1: s.D, color: a + '14' }, { x0: 0.5, x1: 0.5 + s.D, color: a + '14' }], rows: [
        row(s, 'i_{in}', 'iin', [0, 26], { yticks: [[0, '0'], [10, '10 A', 1], [20, '20 A', 1]] }),
        { lab: 'i_L', h: 1.8, ylim: [-1, 18.5], yticks: [[0, '0'], [10, '10 A', 1]], s: [Object.assign({ color: a, width: 3.4 }, s.w('iL1')), Object.assign({ color: b, width: 3, dash: [9, 6] }, s.w('iL2')), Object.assign({ color: g, width: 3 }, s.w('iL4'))] },
        row(s, 'i_{out}', 'iout', [6, 14], { yticks: [[10, '10 A', 1]] }), row(s, 'v_{M1}', 'vM1', [-6, 112], { yticks: [[0, '0'], [P.v, 'V_{in}', 1], [100, 'V_o', 1]] })] });
      ctx.font = '700 18px ' + K.font; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; [['i_{L1}', a], ['i_{L2} (dashed)', b], ['i_{L4} = i_{D3}', g]].forEach(([t, c], i) => { ctx.fillStyle = c; K.ctext(ctx, t, X + 12 + 130 * i + (i > 1 ? 40 : 0), gr.rows[1].top + 12); });
      const I = s.iv[0][2], II = s.iv[1][2]; ro.d(s.D.toFixed(2)); ro.j((II.iout[0] - I.iout[1]).toFixed(2) + ' A'); ro.r(s.st('iC').rms.toFixed(2) + ' A'); ro.p(s.st('iM1').pk.toFixed(1) + ' A');
      return gr;
    },
    over: ({ ctx, g, tau }) => K.cursor(ctx, g, tau), live: 8,
  });

  // boost against Weinberg, four waveforms each
  SIMS.weincmp = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 620, ctl: [VIN(70), { id: 'p', label: 'Load power', min: 300, max: 1000, step: 50, value: 1000, fmt: (v) => v + ' W' }],
    ro: [{ id: 'cb', label: 'Boost: i<sub>C</sub> RMS' }, { id: 'cw', label: 'Weinberg: i<sub>C</sub> RMS' }, { id: 'rb', label: 'Boost: bus ripple' }, { id: 'rw', label: 'Weinberg: bus ripple' }, { id: 'bb', label: 'Boost: battery AC RMS' }, { id: 'bw', label: 'Weinberg: battery AC RMS' }],
    steps: [{ v: 70, p: 1000 }, { v: 56, p: 1000 }, { v: 84, p: 1000 }],
    draw({ ctx, cv, P, ro }) {
      const B = boost(P.v, { P: P.p }), W = wein(P.v, { P: P.p }), cw = (cv.w - 90 - 40) / 2, C = DEF.Co, gs = [];
      [[B, 'Boost', col('--s1'), 'b'], [W, 'Non-isolated Weinberg', col('--accent'), 'w']].forEach(([s, t, c, id], i) => {
        const x = 90 + i * (cw + 34), r = s.ripple('iC', C), y = (n) => (i ? [] : n);
        gs[i] = K.stack(ctx, { x, y: 36, w: cw, h: cv.h - 76 }, { xlim: [0, 1], fs: 18, labx: 58, xticks: [[0, '0'], [0.5, i ? 'T_s/2' : ''], [1, 'T_s']], rows: [
          { lab: i ? '' : 'i_{bat}', ylim: [0, 26], yticks: y([[0, '0'], [10, '10', 1], [20, '20', 1]]), s: [Object.assign({ color: c, width: 3.2 }, s.w('iin'))] },
          { lab: i ? '' : 'i_{out}', ylim: [0, 26], yticks: y([[0, '0'], [10, '10', 1], [20, '20', 1]]), s: [Object.assign({ color: c, width: 3.2 }, s.w('iout'))] },
          { lab: i ? '' : 'i_C', ylim: [-13, 13], yticks: y([[-10, '−10', 1], [0, '0'], [10, '10', 1]]), fill: [Object.assign({ color: c + '30' }, s.w('iC'))], s: [Object.assign({ color: c, width: 3.2 }, s.w('iC'))] },
          { lab: i ? '' : 'Δv_o', ylim: [-0.3, 0.3], yticks: y([[-0.2, '−0.2', 1], [0, '0'], [0.2, '0.2', 1]]), s: [{ x: r.x, y: r.y, color: c, width: 3.2 }] }] });
        ctx.font = '700 22px ' + K.font; ctx.fillStyle = c; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(t, x, 14);
        ro['c' + id](s.st('iC').rms.toFixed(2) + ' A', i ? 'good' : 'warn'); ro['r' + id]((r.pp * 1000).toFixed(0) + ' mV', i ? 'good' : 'warn'); ro['b' + id](s.st('iin').ac.toFixed(2) + ' A', i ? 'warn' : 'good');
      });
      ctx.font = '600 16px ' + K.font; ctx.fillStyle = col('--muted'); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('A, V', 40, 14);
      return gs;
    },
    over: ({ ctx, g, tau }) => g.forEach((q) => K.cursor(ctx, q, tau)), live: 8,
  });

  SIMS.weinstep = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 600, ctl: [VIN(70), { id: 'd', label: 'Duty step ΔD', min: 0.01, max: 0.1, step: 0.01, value: 0.05, fmt: (v) => '+' + v.toFixed(2) }, { id: 't', type: 'seg', label: 'Time window', options: [[30, '30 µs'], [100, '100 µs'], [2000, '2 ms']], value: 30 }],
    ro: [{ id: 'dip', label: 'Boost: dip' }, { id: 'td', label: 'Boost: back to zero after' }, { id: 'w', label: 'Weinberg at that time' }, { id: 'fz', label: 'Boost RHP zero' }], steps: [{ v: 70, d: 0.05, t: 30 }, { v: 56, d: 0.05, t: 30 }, { v: 70, d: 0.05, t: 2000 }],
    draw({ ctx, cv, P, ro }) {
      const r = duty(P.v, P.d, P.t * 1e-6, 600), q = duty(P.v, P.d, 6e-5, 600), us = r.t.map((t) => t * 1e6), a = col('--accent'), b = col('--s1'), lg = P.t > 100, S = lg ? 1 : 1000;
      const mn = Math.min(...q.b), k0 = q.b.findIndex((v, i) => i > 2 && v > 0), wT = k0 > 0 ? q.w[k0] : NaN, lo = Math.min(0, ...r.b, ...r.w), hi = lg ? Math.max(...r.b, ...r.w) * 1.05 : P.t > 30 ? Math.max(...r.w) * 1.05 : Math.max(r.b[600], -5 * mn) * 1.05;
      const st = K.niceMax((hi - lo) * S / 5), y0 = Math.floor(((lo * S) * 1.05) / st) * st, y1 = Math.ceil((hi * S) / st) * st, yt = []; for (let v = y0; v <= y1 + 1e-9; v += st) yt.push([v, (Math.round(v * 100) / 100 + '').replace('-', '−')]);
      const o = K.plot(ctx, { x: 92, y: 38, w: cv.w - 112, h: cv.h - 102 }, { xlim: [-0.1 * P.t, P.t], ylim: [y0, y1], xticks: K.lin(0, P.t, P.t === 30 ? 7 : 5).map((v) => [v, P.t === 2000 ? v / 1000 + '' : v + '']), yticks: yt, ylabel: 'change of the bus voltage, ' + (lg ? 'V' : 'mV'), ylabelOff: 70, xlabel: 'time after the duty step, ' + (lg ? 'ms' : 'µs'), hlines: [{ v: 0, color: col('--muted') }],
        series: [{ x: [-0.1 * P.t, 0].concat(us), y: [0, 0].concat(r.b.map((v) => v * S)), color: b, width: 4 }, { x: [-0.1 * P.t, 0].concat(us), y: [0, 0].concat(r.w.map((v) => v * S)), color: a, width: 4 }], legend: [['boost', b], ['Weinberg', a]] });
      if (!lg) { const i = r.b.indexOf(Math.min(...r.b)); ctx.fillStyle = b; ctx.beginPath(); ctx.arc(o.X(us[i]), o.Y(r.b[i] * S), 8, 0, 7); ctx.fill(); }
      ro.dip((mn * 1000).toFixed(0).replace('-', '−') + ' mV', 'warn'); ro.td(k0 > 0 ? (q.t[k0] * 1e6).toFixed(0) + ' µs' : '> 60 µs'); ro.w(isNaN(wT) ? '—' : '+' + (wT * 1000).toFixed(0) + ' mV', 'good'); ro.fz((q.fz / 1000).toFixed(1) + ' kHz');
      return { o, c: [[r.b, b], [r.w, a]], t: us, S };
    },
    over: ({ ctx, g, tau }) => { const i = Math.round(tau * (g.t.length - 1)); for (const [y, c] of g.c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(g.o.X(g.t[i]), g.o.Y(y[i] * g.S), 9, 0, 7); ctx.fill(); ctx.fillStyle = col('--paper'); ctx.beginPath(); ctx.arc(g.o.X(g.t[i]), g.o.Y(y[i] * g.S), 3.4, 0, 7); ctx.fill(); } }, live: 7,
  });

  // control-to-output transfer functions over the battery range
  const gW = (V) => (s) => { const L = 4 * DEF.L3, R = 10, C = DEF.Co, w = s[1]; return K.cx.div([2 * V, 0], [1 - w * w * L * C, (w * L) / R]); };
  const gB = (V) => (s) => { const e = V / 100, L = DEF.Lb, R = 10, C = DEF.Co, w = s[1]; return K.cx.div([V / (e * e), (-(V / (e * e)) * w * L) / (R * e * e)], [1 - (w * w * L * C) / (e * e), (w * L) / (R * e * e)]); };
  window.WEIN.gW = gW; window.WEIN.gB = gB;
  SIMS.weinbode = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 600, ctl: [VIN(70)], ro: [{ id: 'fb', label: 'Boost: LC corner' }, { id: 'fw', label: 'Weinberg: LC corner' }, { id: 'pb', label: 'Boost: phase at 10 kHz' }, { id: 'pw', label: 'Weinberg: phase at 10 kHz' }, { id: 'fz', label: 'Boost: right-half-plane zero' }, { id: 'gd', label: 'Weinberg: zero' }],
    text: 'Thin lines: 56 V and 84 V.', steps: [{ v: 70 }, { v: 56 }, { v: 84 }],
    draw({ ctx, cv, P, ro }) {
      const cw = (cv.w - 80 - 44) / 2, hh = (cv.h - 34 - 74 - 40) / 2, xt2 = [[2, '100'], [3, '1k'], [4, '10k'], [5, '100k']];
      [[gB, 'Boost', col('--s1'), 'b'], [gW, 'Weinberg', col('--accent'), 'w']].forEach(([g, t, c, id], i) => {
        const x = 80 + i * (cw + 40), bs = [56, 84, P.v].map((v) => K.bode(g(v), 100, 1e5, 240)), S = (k) => bs.map((b, j) => ({ x: b.lf, y: b[k], color: c, width: j === 2 ? 4 : 1.8, alpha: j === 2 ? 1 : 0.6 }));
        K.plot(ctx, { x, y: 34, w: cw, h: hh }, { xlim: [2, 5], ylim: [-20, 80], xticks: xt2.map((v) => [v[0], '']), yticks: [-20, 0, 20, 40, 60, 80].map((v) => [v, i ? '' : v + '']), series: S('mag'), title: t + ', |G_vd| in dB'.replace('_', '') });
        K.plot(ctx, { x, y: 34 + hh + 40, w: cw, h: hh }, { xlim: [2, 5], ylim: [-270, 0], xticks: xt2, yticks: [0, -90, -180, -270].map((v) => [v, i ? '' : (v + '°').replace('-', '−')]), series: S('ph'), title: 'phase', xlabel: 'frequency, Hz' });
        const b = K.bode(g(P.v), 100, 1e4, 200); ro['p' + id](b.ph[199].toFixed(0).replace('-', '−') + '°', i ? 'good' : 'warn');
      });
      const f0 = 1 / (2 * PI * Math.sqrt(DEF.Lb * DEF.Co)), e = P.v / 100; ro.fb((f0 * e / 1000).toFixed(2) + ' kHz'); ro.fw((f0 / 1000).toFixed(2) + ' kHz'); ro.fz(((10 * e * e) / (2 * PI * DEF.Lb) / 1000).toFixed(1) + ' kHz', 'warn'); ro.gd('none', 'good');
    },
  });

  SIMS.weinstress = function (host, cfg) {
    const V = (cfg && cfg.v) || 56, b = boost(V), w = wein(V), n = (v, d) => v.toFixed(d == null ? 1 : d), sb = b.st('iM1'), sw = w.st('iM1');
    const R = [['Switch peak voltage', '100 V', '100 V', ''], ['Switch RMS current', n(sb.rms) + ' A, one switch', n(sw.rms) + ' A, each of two', 'g'], ['Switch peak current', n(sb.pk) + ' A', n(sw.pk) + ' A', 'g'], ['Σ I²<sub>RMS</sub> of the switches', n(sb.rms ** 2, 0) + ' A²', n(2 * sw.rms ** 2, 0) + ' A²', 'g'], ['Diode peak current', n(b.st('iout').pk) + ' A', n(Math.max(w.st('iD1').pk, w.st('iD3').pk)) + ' A', 'g']];
    host.innerHTML = `<table class="tb"><tr><th>${V} V → 100 V, 1 kW</th><th>Boost</th><th>Non-isolated Weinberg</th></tr>${R.map((r, i) => `<tr${cfg.build ? ` data-step="${i > 2 ? 2 : i > 0 ? 1 : 0}"`.replace(' data-step="0"', '') : ''}><td><b>${r[0]}</b></td><td>${r[1]}</td><td class="${r[3]}">${r[2]}</td></tr>`).join('')}</table>`;
    return {};
  };

  // capacitor RMS current over the battery range
  SIMS.weinrange = function (host, cfg) {
    const cv = K.canvas(cfg.w || 700, cfg.h || 560); host.append(cv.el);
    function paint() {
      cv.clear(); const v = K.lin(56, 84, 57), B = v.map((q) => boost(q).st('iC').rms), W = v.map((q) => wein(q).st('iC').rms), a = col('--accent'), b = col('--s1'), ctx = cv.ctx;
      const o = K.plot(ctx, { x: 78, y: 38, w: cv.w - 98, h: cv.h - 102 }, { xlim: [56, 84], ylim: [0, 10], xticks: [56, 63, 70, 77, 84], yticks: [0, 2, 4, 6, 8, 10], ylabel: 'bus capacitor RMS current, A', ylabelOff: 54, xlabel: 'battery voltage, V', series: [{ x: v, y: B, color: b, width: 4 }, { x: v, y: W, color: a, width: 4 }], legend: [['boost', b], ['Weinberg', a]] });
      ctx.font = '700 21px ' + K.font; ctx.textBaseline = 'middle'; ctx.fillStyle = col('--ink2');
      for (const q of [56, 70, 84]) { const y1 = boost(q).st('iC').rms, y2 = wein(q).st('iC').rms; ctx.strokeStyle = col('--muted'); ctx.lineWidth = 1.6; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(o.X(q), o.Y(y1)); ctx.lineTo(o.X(q), o.Y(y2)); ctx.stroke(); ctx.setLineDash([]); ctx.textAlign = q > 80 ? 'right' : 'left'; ctx.fillText((y1 / y2).toFixed(y1 / y2 > 9.4 ? 0 : 1) + ' ×', o.X(q) + (q > 80 ? -10 : 10), o.Y((y1 + y2) / 2.6)); }
    }
    K.onTheme(paint); paint(); return {};
  };

  // satellite power system: sunlight and eclipse alternate, dashes move along the active paths
  SIMS.weinsat = function (host) {
    const s = K.s, svg = s('svg', { class: 'bd', viewBox: '0 0 820 470', role: 'img', 'aria-label': 'Satellite power system' }); svg.style.height = '520px'; host.append(svg);
    const box = (x, y, w, h, a, b) => { const r = s('rect', { x, y, width: w, height: h }), g = s('g', { class: 'box' }, r, s('text', { x: x + w / 2, y: y + (b ? 34 : h / 2), style: 'font-size:25px', text: a })); if (b) g.append(s('text', { x: x + w / 2, y: y + 66, style: 'font-size:22px;font-weight:400', text: b })); svg.append(g); return r; };
    const link = (d, tip, c) => { const q = s('path', { d, fill: 'none', 'stroke-width': 4 }), t = s('path', { d: tip }); svg.append(q, t); return (on, off) => { const k = on ? c : 'var(--line)'; q.style.stroke = k; t.style.fill = k; q.style.strokeDasharray = on && !K.still ? '14 9' : 'none'; q.style.strokeDashoffset = -off; }; };
    const bcr = link('M290,62 H135 V326', 'M125,320 L135,340 L145,320 Z', 'var(--s4)'), sar = link('M530,62 H685 V326', 'M675,320 L685,340 L695,320 Z', 'var(--s4)'), bdr = link('M252,388 H556', 'M550,376 L570,388 L550,400 Z', 'var(--accent)');
    const arr = box(290, 20, 240, 84, 'Solar array'); box(20, 340, 230, 96, 'Battery', '56–84 V'); box(570, 340, 230, 96, 'Regulated bus', '100 V');
    const tx = (x, y, an, t, st) => { const e = s('text', { x, y, 'text-anchor': an, style: 'font:' + st, text: t }); svg.append(e); return e; };
    const g1 = [tx(152, 200, 'start', 'BCR', '700 24px var(--font)'), tx(152, 228, 'start', 'charges the battery', '400 20px var(--font)'), tx(668, 200, 'end', 'SAR', '700 24px var(--font)'), tx(668, 228, 'end', 'feeds the bus', '400 20px var(--font)')], g2 = [tx(408, 362, 'middle', 'BDR, 1 kW', '700 26px var(--font)'), tx(408, 424, 'middle', 'feeds the bus in eclipse', '400 20px var(--font)')], ph = tx(410, 142, 'middle', '', '700 24px var(--font)');
    let t = 4; // starts in eclipse
    function paint() { const sun = t % 8 < 4, off = t * 46; bcr(sun, off); sar(sun, off); bdr(!sun, off); arr.style.fill = sun ? 'color-mix(in srgb, var(--flow) 30%, var(--panel))' : 'var(--panel)'; ph.textContent = sun ? 'sunlight' : 'eclipse'; ph.style.fill = sun ? 'var(--s4)' : 'var(--muted)'; g1.forEach((e) => (e.style.fill = sun ? 'var(--ink)' : 'var(--muted)')); g2.forEach((e, i) => (e.style.fill = sun ? 'var(--muted)' : i ? 'var(--ink)' : 'var(--accent)')); }
    const L = K.loop((dt) => { t += dt; paint(); }); K.onTheme(paint); paint();
    return { start() { if (!K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); } };
  };
})();
