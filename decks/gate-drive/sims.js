/* Gate Drive Design — circuits, waveforms and labs. Needs kit.js + circ.js. window.GD holds the equations, so node can test them. */
(function () {
  'use strict';
  // ---------------- equations ----------------
  const GD = {};
  // Silicon switch: C_GD falls with voltage, square-law channel. C in nF, t in ns, I in A, V in V, E in uJ.
  const D = (GD.D = { Vbus: 400, Cgs: 2.0, Chi: 0.3, Clo: 0.008, Vk: 15, Vth: 3.5, K: 4, Rdon: 2, Rdoff: 1, Rgi: 1.5, Von_: 1 });
  GD.cgd = (v) => D.Clo + (D.Chi - D.Clo) / Math.pow(1 + Math.max(v, 0) / D.Vk, 2);
  // charge in C_GD between 0 and v (closed form of the integral)
  GD.qgd = (v) => D.Clo * v + (D.Chi - D.Clo) * D.Vk * (1 - 1 / (1 + v / D.Vk));
  GD.vpl = (I) => D.Vth + Math.sqrt(I / D.K);
  // ideal clamped-inductive turn-on: no recovery, no C_oss current, no stray inductance
  GD.on = function (Rg, I, Von) {
    const R = Rg + D.Rdon + D.Rgi, Ci = D.Cgs + D.Clo, tau = R * Ci, vp = GD.vpl(I), Vd = D.Vbus;
    const t1 = tau * Math.log(Von / (Von - D.Vth)), t2 = tau * Math.log(Von / (Von - vp)), Ig = (Von - vp) / R;
    const t3 = t2 + GD.qgd(Vd) / Ig, tau2 = R * (D.Cgs + D.Chi);
    const w = { t: [], vgs: [], ig: [], vds: [], id: [] }, push = (t, a, b, c, d) => { w.t.push(t); w.vgs.push(a); w.ig.push(b); w.vds.push(c); w.id.push(d); };
    const N = 80; let E = 0, pt = 0, pp = 0;
    const acc = (t, p) => { E += 0.5 * (p + pp) * (t - pt); pt = t; pp = p; };
    for (let k = 0; k <= N; k++) { const t = (t1 * k) / N, v = Von * (1 - Math.exp(-t / tau)); push(t, v, (Von - v) / R, Vd, 0); }
    pt = t1; pp = 0;
    for (let k = 1; k <= N; k++) { const t = t1 + ((t2 - t1) * k) / N, v = Von * (1 - Math.exp(-t / tau)), i = D.K * (v - D.Vth) ** 2; push(t, v, (Von - v) / R, Vd, i); acc(t, Vd * i); }
    const Er = E, q0 = GD.qgd(Vd); let t90 = 0, t10 = 0;
    for (let k = 1; k <= 200; k++) { const v = Vd * (1 - k / 200), t = t2 + (q0 - GD.qgd(v)) / Ig; push(t, vp, Ig, v, I); acc(t, v * I); if (!t90 && v <= 0.9 * Vd + 1e-9) t90 = t; if (!t10 && v <= 0.1 * Vd + 1e-9) t10 = t; }
    for (let k = 1; k <= N; k++) { const t = t3 + (5 * tau2 * k) / N, v = Von - (Von - vp) * Math.exp(-(t - t3) / tau2); push(t, v, (Von - v) / R, 0, I); }
    return { w, t1, t2, t3, vp, Ig, R, E: E * 1e-3, Er: Er * 1e-3, dvdt: (0.8 * Vd) / (t10 - t90), didt: I / (t2 - t1) };
  };
  GD.off = function (Rg, I, Voff) {
    const R = Rg + D.Rdoff + D.Rgi, vp = GD.vpl(I), Vd = D.Vbus, Ig = (vp - Voff) / R, tau = R * (D.Cgs + D.Clo);
    let E = 0, pt = 0, pp = 0; const N = 200;
    for (let k = 1; k <= N; k++) { const v = (Vd * k) / N, t = GD.qgd(v) / Ig; E += 0.5 * (v * I + pp) * (t - pt); pt = t; pp = v * I; }
    const tf = tau * Math.log((vp - Voff) / (D.Vth - Voff)); let Ef = 0; pp = Vd * I; pt = 0;
    for (let k = 1; k <= N; k++) { const t = (tf * k) / N, v = Voff + (vp - Voff) * Math.exp(-t / tau), p = Vd * D.K * Math.max(0, v - D.Vth) ** 2; Ef += 0.5 * (p + pp) * (t - pt); pt = t; pp = p; }
    return { E: (E + Ef) * 1e-3, Ig, dvdt: (0.8 * Vd * Ig) / (GD.qgd(0.9 * Vd) - GD.qgd(0.1 * Vd)), didt: I / tf };
  };
  // SiC example of the source: 400 V, 30 A
  const X = (GD.X = { Vbus: 400, I: 30, Qg: 46, Qgd: 17, Ciss: 1, Rgi: 3, Rsrc: 1.5, Rsink: 0.8, Vpl: 7, Vth: 2.5, Von: 15, Iq: 2, f: 100, Dm: 0.9, dVb: 0.5, Rcl: 0.5 });
  GD.Ceq = X.Qgd / X.Vbus; // nF
  // OFF switch under a linear v_DS ramp of slope a (V/ns); R in ohm
  GD.bump = function (a, R) { const tr = X.Vbus / a, tau = R * X.Ciss, A = R * GD.Ceq * a, pk = A * (1 - Math.exp(-tr / tau)); return { tr, tau, A, pk, v: (t) => (t <= 0 ? 0 : t < tr ? A * (1 - Math.exp(-t / tau)) : pk * Math.exp(-(t - tr) / tau)) }; };
  GD.boot = (Qg, Iq, Dm, f, dV) => (Qg + (Iq * Dm * 1000) / f) / dV; // nC, mA, kHz, V → nF
  GD.rlc = function (R, L, C) { // R ohm, L nH, C nF → t in ns; unit step
    const z = (R / 2) * Math.sqrt(C / L), w0 = 1 / Math.sqrt(L * C);
    const v = (t) => {
      if (z < 0.9999) { const wd = w0 * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + (z / Math.sqrt(1 - z * z)) * Math.sin(wd * t)); }
      if (z < 1.0001) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
      const q = Math.sqrt(z * z - 1), s1 = w0 * (z - q), s2 = w0 * (z + q); return 1 - (s2 * Math.exp(-s1 * t) - s1 * Math.exp(-s2 * t)) / (s2 - s1);
    };
    return { z, w0, v, os: z < 1 ? Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z)) : 0 };
  };
  GD.desat = (C, tb) => tb + (C * (9 - 1.8 - 0.7)) / 500 + 0.2; // pF, µs; 500 µA, 0.2 µs filter
  GD.design = function (a, Voff, clamp) {
    const Ig = GD.Ceq * a, Ron = (X.Von - X.Vpl) / Ig - X.Rsrc - X.Rgi, Roff = (X.Vpl - Voff) / Ig - X.Rsink - X.Rgi;
    const Rh = clamp ? X.Rcl + X.Rgi : Math.max(0, Roff) + X.Rsink + X.Rgi, b = GD.bump(a, Rh), Rm = Math.min(Ron + X.Rsrc, Roff + X.Rsink) + X.Rgi;
    return { Ig, Ron, Roff, vpk: Voff + b.pk, Lg: (X.Ciss * Rm * Rm) / 4, Cb: GD.boot(X.Qg, X.Iq, X.Dm, X.f, X.dVb), Pg: X.Qg * (X.Von - Voff) * X.f * 1e-3 };
  };
  if (typeof module !== 'undefined') { module.exports = GD; return; }
  window.GD = GD;

  const col = K.css, F = (px, w) => `${w || 700} ${px}px ${K.font}`;

  // ---------------- circuits ----------------
  CIRCS.gdcell = {
    title: 'Clamped inductive switching cell with gate loop', vb: '20 28 800 450',
    parts: [['V', 'V_{bus}', 730, 255, { pol: 1 }], ['I', 'I_L', 610, 140, { lab: 'I_L' }], ['d', 'D', 480, 140, { side: 'left' }], ['sw', 'S', 480, 340],
      ['C', 'C_{GD}', 330, 290, { len: 100, k: 0.85, side: 'left' }], ['C', 'C_{GS}', 330, 395, { len: 110, k: 0.85, side: 'left' }],
      ['R', 'R_G', 225, 340, { rot: -90, len: 100 }], ['V', 'v_{drv}', 110, 395, { len: 110, k: 0.9, side: 'left' }]],
    wires: [['D.a', [480, 50], [730, 50], 'V_{bus}.a'], [[610, 50], 'I_L.a'], ['I_L.b', [610, 220], [480, 220]], ['D.b', [480, 220], 'S.a'], ['S.b', [480, 450]], ['V_{bus}.b', [730, 450], [110, 450]],
      [[480, 240], 'C_{GD}.a'], ['C_{GD}.b', [330, 340]], [[330, 340], [437, 340]], ['R_G.b', [330, 340]], ['v_{drv}.a', 'R_G.a']],
    dots: [[480, 220], [480, 240], [330, 340], [330, 450], [480, 450], [610, 50]],
    labels: [[388, 330, 'v_{GS}', { cls: 'capv' }], [530, 262, 'v_{DS}', { cls: 'capv' }]],
    states: {
      i1: { on: ['S'], flow: [{ p: ['D.b', 'D', [480, 50], [610, 50], 'I_L', [610, 220], [480, 220]] }, { p: ['v_{drv}', [110, 340], 'R_G', [330, 340], 'C_{GS}', [330, 450], [110, 450]], c: 2 }] },
      i2: { on: ['S'], flow: [{ p: ['D.b', 'D', [480, 50], [600, 50]], c: 3 }, { p: ['V_{bus}', [730, 50], [610, 50], 'I_L', [610, 220], [480, 220], 'S', [480, 450], [730, 450], 'V_{bus}.b'] }, { p: ['v_{drv}', [110, 340], 'R_G', [330, 340], 'C_{GS}', [330, 450], [110, 450]], c: 2 }] },
      i3: { on: ['S'], flow: [{ p: ['V_{bus}', [730, 50], [610, 50], 'I_L', [610, 220], [480, 220], 'S', [480, 450], [730, 450], 'V_{bus}.b'] }, { p: ['v_{drv}', [110, 340], 'R_G', [330, 340], 'C_{GD}', [330, 240], [480, 240]], c: 2 }] },
      i4: { on: ['S'], flow: [{ p: ['V_{bus}', [730, 50], [610, 50], 'I_L', [610, 220], [480, 220], 'S', [480, 450], [730, 450], 'V_{bus}.b'] }, { p: ['v_{drv}', [110, 340], 'R_G', [330, 340], 'C_{GS}', [330, 450], [110, 450]], c: 2 }] },
    },
  };
  CIRCS.gdmiller = {
    title: 'Miller current in the switch that is off', vb: '0 10 420 560',
    parts: [['sw', 'S_H', 300, 120], ['sw', 'S_L', 300, 370], ['C', 'C_{GD}', 180, 315, { len: 110, k: 0.85, side: 'left' }], ['C', 'C_{GS}', 180, 430, { len: 120, k: 0.85, side: 'right' }], ['R', 'R_{off}', 65, 430, { len: 120, side: 'right' }]],
    wires: [[[300, 36], 'S_H.a'], ['S_H.b', 'S_L.a'], ['S_L.b', [300, 530], [65, 530], 'R_{off}.b'], [[300, 260], 'C_{GD}.a'], ['C_{GD}.b', 'C_{GS}.a'], [[65, 370], [257, 370]], ['C_{GS}.b', [180, 530]]],
    dots: [[300, 260], [180, 370], [180, 530], [300, 530]], terms: [[300, 36, '+V_{bus}', 'left']],
    labels: [[352, 266, 'dv/dt', { cls: 'vtxt' }], [100, 558, 'V_{off}', { cls: 'lbl' }]],
    states: { m: { on: ['S_H'], flow: [{ p: [[300, 36], 'S_H', [300, 260], 'C_{GD}', [180, 370], [65, 370], 'R_{off}', [65, 530], [180, 530]] }] } },
  };
  CIRCS.gdboot = {
    title: 'Bootstrap supply of the high-side driver', vb: '10 20 720 500',
    parts: [['V', 'V_{DD}', 70, 400, { side: 'right' }], ['d', 'D_{boot}', 170, 80, { rot: 90, len: 100 }], ['C', 'C_{boot}', 290, 175, { side: 'left' }],
      ['box', 'hs', 410, 165, { w: 96, h: 70, lab: 'high-side\ndriver' }], ['box', 'ls', 410, 375, { w: 96, h: 70, lab: 'low-side\ndriver' }], ['sw', 'Q_H', 570, 165], ['sw', 'Q_L', 570, 375]],
    wires: [['V_{DD}.a', [70, 80], 'D_{boot}.b'], ['D_{boot}.a', [410, 80], [410, 130]], [[290, 80], 'C_{boot}.a'], ['C_{boot}.b', [290, 270], [690, 270]], [[410, 200], [410, 270]], [[458, 165], [527, 165]],
      [[570, 45], 'Q_H.a'], ['Q_H.b', 'Q_L.a'], ['Q_L.b', [570, 490], [70, 490], 'V_{DD}.b'], [[70, 305], [410, 305], [410, 340]], [[410, 410], [410, 490]], [[458, 375], [527, 375]]],
    dots: [[290, 80], [410, 270], [570, 270], [70, 305], [410, 490]], terms: [[570, 45, '+V_{bus}', 'left'], [690, 270, 'SW', 'top']],
    states: {
      charge: { on: ['Q_L'], flow: [['V_{DD}', [70, 80], 'D_{boot}', [290, 80], 'C_{boot}', [290, 270], [570, 270], 'Q_L', [570, 490], [70, 490], 'V_{DD}.b']] },
      feed: { on: ['Q_H'], flow: [{ p: [[570, 45], 'Q_H', [570, 270], [690, 270]] }, { p: ['C_{boot}.b', 'C_{boot}', [290, 80], [410, 80], [410, 128]], c: 2, arrow: false }, { p: [[460, 165], [550, 165], [570, 190], [570, 270], [290, 270]], c: 2 }] },
    },
  };

  // ---------------- turn-on, interval by interval ----------------
  const W0 = GD.on(22, 10, 12);
  MODES.gdon = {
    c: 'gdcell',
    waves() {
      const w = W0.w, a = col('--accent'), b = col('--s1');
      return { left: 104, xlim: [0, W0.t3 + 45], xticks: [[0, 't_0'], [W0.t1, 't_1'], [W0.t2, 't_2'], [W0.t3, 't_3']],
        rows: [
          { lab: 'v_{GS}', h: 2.3, ylim: [0, 12.5], color: b, yticks: [[D.Vth, 'V_{TH}', 1], [W0.vp, 'V_{pl}', 1]], s: [{ x: w.t, y: w.vgs, color: b, width: 3.4 }] },
          { lab: 'i_G', ylim: [0, 0.52], s: [{ x: w.t, y: w.ig }] },
          { lab: 'v_{DS}', ylim: [0, 450], s: [{ x: w.t, y: w.vds, width: 3.2 }] },
          { lab: 'i_D', ylim: [0, 11.5], color: a, s: [{ x: w.t, y: w.id, color: a, width: 3.2 }] }] };
    },
    modes: [
      { st: 'i1', n: '1, delay', eq: 'v<sub>GS</sub> = V<sub>on</sub>(1 − e<sup>−t/RC<sub>iss</sub></sup>), &nbsp;i<sub>D</sub> = 0', x0: 0, x1: W0.t1, t: '1. Delay', cap: 'The gate charges to V<sub>TH</sub>. The load current still flows in the diode.' },
      { st: 'i2', n: '2, current rise', eq: 'i<sub>D</sub> = K(v<sub>GS</sub> − V<sub>TH</sub>)², &nbsp;v<sub>DS</sub> = V<sub>bus</sub>', x0: W0.t1, x1: W0.t2, t: '2. Current rise', cap: 'i<sub>D</sub> climbs to I<sub>L</sub>. The diode conducts, so v<sub>DS</sub> stays at V<sub>bus</sub>: <b>loss</b>.' },
      { st: 'i3', n: '3, Miller plateau', eq: 'i<sub>G</sub> = (V<sub>on</sub> − V<sub>pl</sub>)/R = −C<sub>GD</sub> dv<sub>DS</sub>/dt', x0: W0.t2, x1: W0.t3, t: '3. Miller plateau', cap: 'The diode is off and v<sub>DS</sub> falls. All gate current goes into C<sub>GD</sub>: <b>loss</b>.' },
      { st: 'i4', n: '4, overdrive', eq: 'i<sub>G</sub> = (V<sub>on</sub> − v<sub>GS</sub>)/R, &nbsp;v<sub>DS</sub> = R<sub>DS(on)</sub>I<sub>L</sub>', x0: W0.t3, x1: W0.t3 + 45, t: '4. Overdrive', cap: 'v<sub>GS</sub> rises to V<sub>on</sub> and R<sub>DS(on)</sub> drops. Only conduction loss is left.' },
    ],
  };

  // ---------------- labs ----------------
  const ohm = (v) => v + ' Ω';
  SIMS.gdplateau = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 560,
    ctl: [{ id: 'R', label: 'External R<sub>G</sub>', min: 2, max: 25, step: 1, value: 10, fmt: ohm }, { id: 'I', label: 'Load current I<sub>L</sub>', min: 2, max: 30, step: 1, value: 10, fmt: (v) => v + ' A' }, { id: 'V', label: 'Drive voltage V<sub>on</sub>', min: 8, max: 15, step: 0.5, value: 12, fmt: (v) => v + ' V' }],
    ro: [{ id: 'vp', label: 'Plateau V<sub>pl</sub>' }, { id: 'ig', label: 'I<sub>G</sub> on plateau' }, { id: 'tp', label: 'Plateau time' }, { id: 'dv', label: 'dv/dt (90–10 %)' }, { id: 'e', label: 'E<sub>on</sub>', wide: 1 }],
    steps: [{ R: 10, I: 10, V: 12 }, { R: 22, I: 10, V: 12 }, { R: 10, I: 25, V: 12 }],
    draw({ ctx, cv, P, ro }) {
      const q = GD.on(P.R, P.I, P.V), w = q.w, a = col('--accent'), b = col('--s1'), acc = a + '1f';
      const lim = 130, wv = cv.w - 128 - 190, q1 = (D.Cgs + D.Clo) * q.vp, q2 = GD.qgd(400), q3 = (D.Cgs + D.Chi) * (P.V - q.vp), ti = w.t.map((t, i) => i).filter((i) => w.t[i] >= q.t1 && w.t[i] <= q.t3);
      const g = K.stack(ctx, { x: 112, y: 8, w: wv, h: cv.h - 66 }, { xlim: [0, lim], fs: 18, xticks: [0, 25, 50, 75, 100, 125].map((v) => [v, String(v)]), xlabel: 'time (ns)', bands: [{ x0: q.t2, x1: Math.min(lim, q.t3), color: acc }],
        rows: [
          { lab: 'v_{GS}', labx: 0, h: 1.2, ylim: [0, 16], color: b, yticks: [[q.vp, q.vp.toFixed(1) + ' V', 1]], s: [{ x: w.t, y: w.vgs, color: b, width: 3.6 }] },
          { lab: 'v_{DS}', h: 1, ylim: [0, 440], yticks: [[400, '400 V']], s: [{ x: w.t, y: w.vds, width: 3.2 }] },
          { lab: 'i_D', h: 1, ylim: [0, 33], color: a, yticks: [[P.I, P.I + ' A']], s: [{ x: w.t, y: w.id, color: a, width: 3.2 }] },
          { lab: 'v·i', h: 1, ylim: [0, 12600], fill: [{ x: ti.map((i) => w.t[i]), y: ti.map((i) => w.vds[i] * w.id[i]), color: a + '55' }], s: [{ x: w.t, y: w.t.map((_, i) => w.vds[i] * w.id[i]), color: a, width: 2 }] }] });
      ro.vp(q.vp.toFixed(2) + ' V'); ro.ig(q.Ig.toFixed(2) + ' A'); ro.tp((q.t3 - q.t2).toFixed(1) + ' ns'); ro.dv(q.dvdt.toFixed(0) + ' V/ns'); ro.e(q.E.toFixed(1) + ' µJ');
      // gate charge as a tank: up to the plateau, across the plateau (Q_GD), overdrive
      const T = { x: cv.w - 150, y: 40, w: 54, h: cv.h - 98, max: 40, q1, q2, q3 }, Y = (v) => T.y + T.h * (1 - v / T.max); T.Y = Y;
      ctx.fillStyle = a + '2a'; ctx.fillRect(T.x, Y(q1 + q2), T.w, Y(q1) - Y(q1 + q2)); ctx.strokeStyle = col('--ink2'); ctx.lineWidth = 2.4; ctx.strokeRect(T.x, Y(q1 + q2 + q3), T.w, Y(0) - Y(q1 + q2 + q3));
      for (const v of [q1, q1 + q2]) { ctx.beginPath(); ctx.moveTo(T.x, Y(v)); ctx.lineTo(T.x + T.w, Y(v)); ctx.stroke(); }
      ctx.font = F(19); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = col('--ink'); K.ctext(ctx, 'gate charge', T.x - 10, 16); ctx.fillStyle = a; K.ctext(ctx, 'Q_{GD}', T.x + T.w + 10, Y(q1 + q2 / 2));
      ctx.fillStyle = col('--ink2'); K.ctext(ctx, (q1 + q2 + q3).toFixed(0) + ' nC', T.x + T.w + 10, Math.max(40, Y(q1 + q2 + q3)));
      let s = 0; const Q = w.t.map((t, i) => (i ? (s += 0.5 * (w.ig[i] + w.ig[i - 1]) * (t - w.t[i - 1])) : 0)); return Object.assign(g, { T, Q: { x: w.t, y: Q }, end: Math.min(lim, q.t3 + 2.2 * q.R * (D.Cgs + D.Chi)) });
    },
    live: 8, over({ ctx, g, tau }) {
      const t = g.end * Math.min(1, tau / 0.92), T = g.T, q = Math.min(K.at(g.Q, t), T.q1 + T.q2 + T.q3); K.cursor(ctx, g, t);
      ctx.fillStyle = col('--s1') + 'aa'; ctx.fillRect(T.x + 3, T.Y(q), T.w - 6, T.Y(0) - T.Y(q)); if (q > T.q1) { ctx.fillStyle = col('--accent') + 'cc'; const u = Math.min(q, T.q1 + T.q2); ctx.fillRect(T.x + 3, T.Y(u), T.w - 6, T.Y(T.q1) - T.Y(u)); }
    },
  });

  SIMS.gdrg = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 560,
    ctl: [{ id: 'R', label: 'External R<sub>G</sub>, on and off', min: 2, max: 40, step: 1, value: 10, fmt: ohm }, { id: 'V', label: 'Off voltage V<sub>off</sub>', type: 'seg', options: [[0, '0 V'], [-3, '−3 V'], [-5, '−5 V']], value: 0 }, { id: 'f', play: false, label: 'Switching frequency', min: 20, max: 300, step: 10, value: 100, fmt: (v) => v + ' kHz' }],
    ro: [{ id: 'e', label: 'E<sub>on</sub> + E<sub>off</sub>' }, { id: 'p', label: 'Switching loss' }, { id: 'a', label: 'dv/dt, turn-on' }, { id: 'b', label: 'dv/dt, turn-off' }],
    text: 'Silicon switch, 400 V, 10 A, V<sub>on</sub> = 12 V.',
    steps: [{ R: 10, V: 0 }, { R: 3, V: 0 }, { R: 30, V: 0 }, { R: 30, V: -5 }],
    draw({ ctx, cv, P, ro }) {
      const R = K.lin(2, 40, 77), on = R.map((r) => GD.on(r, 10, 12)), of = R.map((r) => GD.off(r, 10, P.V)), a = col('--accent'), b = col('--s1');
      const g = K.stack(ctx, { x: 150, y: 34, w: cv.w - 170, h: cv.h - 92 }, { xlim: [2, 40], gap: 54, fs: 19, cursor: P.R, xticks: [5, 10, 15, 20, 25, 30, 35, 40].map((v) => [v, String(v)]), xlabel: 'external R_G (Ω)',
        rows: [
          { ylim: [0, 120], yticks: [0, 40, 80, 120].map((v) => [v, v + ' µJ']), s: [{ x: R, y: on.map((q) => q.E), color: a, width: 3.4 }, { x: R, y: of.map((q) => q.E), color: b, width: 3.4 }] },
          { ylim: [0, P.V ? 210 : 130], yticks: (P.V ? [0, 100, 200] : [0, 50, 100]).map((v) => [v, v + ' V/ns']), s: [{ x: R, y: on.map((q) => q.dvdt), color: a, width: 3.4 }, { x: R, y: of.map((q) => q.dvdt), color: b, width: 3.4 }] }] });
      ctx.font = F(20); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = col('--ink');
      K.ctext(ctx, 'Energy per event', 150, 16); K.ctext(ctx, 'Voltage slope', 150, g.rows[1].top - 15);
      ctx.textAlign = 'right'; ctx.fillStyle = a; K.ctext(ctx, 'turn-on', cv.w - 130, 16); ctx.fillStyle = b; K.ctext(ctx, 'turn-off', cv.w - 24, 16);
      const x = GD.on(P.R, 10, 12), y = GD.off(P.R, 10, P.V);
      [[0, x.E, a], [0, y.E, b], [1, x.dvdt, a], [1, y.dvdt, b]].forEach(([r, v, c]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(g.X(P.R), g.rows[r].Y(v), 7, 0, 7); ctx.fill(); });
      ro.e((x.E + y.E).toFixed(0) + ' µJ'); ro.p(((x.E + y.E) * P.f * 1e-3).toFixed(1) + ' W'); ro.a(x.dvdt.toFixed(0) + ' V/ns'); ro.b(y.dvdt.toFixed(0) + ' V/ns');
    },
  });

  SIMS.gdcross = (host, cfg) => K.lab(host, {
    side: 390, w: 610, h: cfg.h || 540,
    ctl: [{ id: 'a', label: 'dv/dt at the switch node', min: 5, max: 80, step: 1, value: 25, fmt: (v) => v + ' V/ns' }, { id: 'R', label: 'External R<sub>off</sub>', min: 0, max: 15, step: 0.1, value: 2.2, fmt: (v) => (+v).toFixed(1) + ' Ω' },
      { id: 'V', label: 'Off voltage V<sub>off</sub>', type: 'seg', options: [[0, '0 V'], [-4, '−4 V']], value: 0 }, { id: 'c', label: 'Active Miller clamp', type: 'seg', options: [[0, 'off'], [1, 'on']], value: 0 }],
    ro: [{ id: 'v', label: 'Peak v<sub>GS</sub>' }, { id: 'm', label: 'Margin to V<sub>TH</sub>' }, { id: 's', label: 'Result', wide: 1 }],
    steps: [{ a: 25, R: 2.2, V: 0, c: 0 }, { a: 25, R: 2.2, V: 0, c: 1 }, { a: 25, R: 2.2, V: -4, c: 0 }, { a: 50, R: 2.2, V: -4, c: 1 }],
    draw({ ctx, cv, P, ro }) {
      const R = (P.c ? X.Rcl : P.R + X.Rsink) + X.Rgi, q = GD.bump(P.a, R), t = K.lin(-5, 60, 400), a = col('--accent'), b = col('--s1'), pk = P.V + q.pk, ok = pk < X.Vth;
      const y = t.map((v) => P.V + q.v(v));
      const g = K.stack(ctx, { x: 84, y: 34, w: cv.w - 98, h: cv.h - 92 }, { xlim: [-5, 60], gap: 36, fs: 19, xticks: [0, 20, 40, 60].map((v) => [v, String(v)]), xlabel: 'time (ns)',
        rows: [{ ylim: [-20, 440], yticks: [[0, '0'], [400, '400']], s: [{ x: t, y: t.map((v) => K.clamp(v * P.a, 0, 400)), width: 3.2 }] },
          { h: 2.3, ylim: [-5, 16], yticks: [[-4, '−4'], [0, '0'], [5, '5'], [10, '10'], [15, '15']], s: [{ x: t, y, color: ok ? b : a, width: 3.8 }, { nodot: true, x: [-5, 60], y: [X.Vth, X.Vth], color: a, width: 2, dash: [8, 6] }] }] });
      ctx.font = F(20); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = col('--ink');
      K.ctext(ctx, 'v_{DS} of the OFF switch (V)', 84, 16); K.ctext(ctx, 'its v_{GS} at the die (V)', 84, g.rows[1].top - 16);
      ctx.textAlign = 'right'; ctx.fillStyle = a; K.ctext(ctx, 'V_{TH} = 2.5 V', cv.w - 20, g.rows[1].Y(X.Vth) - 15);
      ro.v(pk.toFixed(1) + ' V'); ro.m((X.Vth - pk).toFixed(1).replace('-', '−') + ' V', ok ? 'good' : 'warn'); ro.s(ok ? 'stays off' : 'turns on: shoot-through', ok ? 'good' : 'warn'); return g;
    },
    live: 6, over({ ctx, g, tau }) { K.cursor(ctx, g, -5 + 65 * tau); },
  });

  // bootstrap circuit: refill, supply, then both in turn
  SIMS.gdbootcirc = function (host) {
    const c = CIRC.draw('gdboot', { state: 'charge' }), cap = K.h('div', { style: { font: '700 25px ' + K.font, textAlign: 'center', color: 'var(--accent)', paddingBottom: '14px' } }); let t = 0, on = 0;
    const tb = K.states('gdboot', [{ st: 'charge', t: 'Refill', eq: 'v<sub>boot</sub> → V<sub>DD</sub> − V<sub>F</sub>' }, { st: 'feed', t: 'Supply', eq: 'Δv<sub>boot</sub> = −(Q<sub>G</sub> + I<sub>Q</sub>t<sub>on</sub>)/C<sub>boot</sub>' }]), fx = host.closest('.slide').querySelector('.fx'); if (fx) fx.prepend(tb.el);
    const show = (i) => { on = i; c.set(i ? 'feed' : 'charge'); tb.mark(i); cap.textContent = i ? 'high side on: C feeds the driver' : 'low side on: C refills'; };
    host.classList.add('sim', 'sim-col'); host.style.display = 'flex'; host.append(c.el, cap);
    const L = K.loop((dt) => { t += dt; if (t > 1.8) { t = 0; show(1 - on); } });
    return { steps: 2, step(k) { t = 0; show(k ? 1 : 0); if (k === 2 && !K.calm) L.start(); else L.stop(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); } };
  };

  SIMS.gdbootlab = (host, cfg) => K.lab(host, {
    side: 370, w: 400, h: cfg.h || 540,
    ctl: [{ id: 'lf', label: 'Switching frequency', min: 0, max: 2.5, step: 0.05, value: 2, fmt: (v) => { const f = Math.pow(10, v); return (f < 10 ? f.toFixed(1) : f.toFixed(0)) + ' kHz'; } }, { id: 'D', label: 'Maximum duty ratio', min: 0.5, max: 0.98, step: 0.01, value: 0.9, fmt: (v) => (+v).toFixed(2) },
      { id: 'Q', label: 'Gate charge Q<sub>G</sub>', min: 5, max: 200, step: 1, value: 46, fmt: (v) => v + ' nC' }, { id: 'd', label: 'Allowed droop', min: 0.2, max: 2, step: 0.1, value: 0.5, fmt: (v) => (+v).toFixed(1) + ' V' }],
    ro: [{ id: 'q', label: 'Charge per cycle' }, { id: 'c', label: 'C<sub>boot</sub> ≥' }],
    steps: [{ lf: 2, D: 0.9 }, { lf: 2, D: 0.9 }, { lf: 0.7, D: 0.98 }],
    draw({ ctx, cv, P, ro }) {
      const x = K.lin(0, 2.5, 200), C = (l) => GD.boot(P.Q, X.Iq, P.D, Math.pow(10, l), P.d), a = col('--accent'), c = C(P.lf);
      const o = K.plot(ctx, { x: 66, y: 36, w: cv.w - 78, h: cv.h - 100 }, { xlim: [0, 2.5], ylim: [1, 4.2], xticks: [[0, '1'], [1, '10'], [2, '100']], yticks: [[1, '10 n'], [2, '100 n'], [3, '1 µ'], [4, '10 µ']], xlabel: 'switching frequency (kHz)',
        series: [{ x, y: x.map(() => Math.log10(P.Q / P.d)), color: col('--ink'), width: 2.2, dash: [7, 6] }, { x, y: x.map((l) => Math.log10(C(l))), color: a, width: 4 }], legend: [['needed (F)', a], ['gate charge only', col('--ink'), [6, 4]]] });
      ctx.fillStyle = a; ctx.beginPath(); ctx.arc(o.X(P.lf), o.Y(Math.log10(c)), 9, 0, 7); ctx.fill();
      const q = c * P.d; ro.q(q < 1000 ? q.toFixed(0) + ' nC' : (q / 1000).toFixed(1) + ' µC'); ro.c(c < 1000 ? c.toFixed(0) + ' nF' : (c / 1000).toFixed(1) + ' µF');
    },
  });

  const DEV = { sic: { C: 1.0, V: 15, n: 'SiC, 1 nF, 15 V' }, si: { C: 3.0, V: 12, n: 'Si, 3 nF, 12 V' }, gan: { C: 0.24, V: 6, max: 7, n: 'GaN, 0.24 nF, 6 V' } };
  SIMS.gdring = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 540,
    ctl: [{ id: 'd', label: 'Switch', type: 'seg', options: [['si', 'Si'], ['sic', 'SiC'], ['gan', 'GaN']], value: 'sic' }, { id: 'L', label: 'Gate-loop inductance L<sub>G</sub>', min: 0.5, max: 40, step: 0.5, value: 10, fmt: (v) => v + ' nH' }, { id: 'R', label: 'Total gate resistance', min: 1, max: 20, step: 0.5, value: 7.5, fmt: ohm }],
    ro: [{ id: 'z', label: 'Damping ζ' }, { id: 'o', label: 'Overshoot' }, { id: 'v', label: 'Peak v<sub>GS</sub>' }, { id: 'r', label: 'R for ζ = 1' }],
    steps: [{ d: 'sic', L: 10, R: 7.5 }, { d: 'sic', L: 40, R: 3 }, { d: 'gan', L: 10, R: 3 }, { d: 'gan', L: 1.5, R: 5 }],
    draw({ ctx, cv, P, ro }) {
      const d = DEV[P.d], q = GD.rlc(P.R, P.L, d.C), t = K.lin(0, 100, 900), pk = d.V * (1 + q.os), bad = d.max ? pk > d.max : q.z < 0.5, c = bad ? col('--accent') : col('--s1'), ym = d.V * 1.85;
      const g = K.plot(ctx, { x: 70, y: 36, w: cv.w - 86, h: cv.h - 100 }, { xlim: [0, 100], ylim: [0, ym], xticks: [0, 20, 40, 60, 80, 100], yticks: (d.V === 6 ? [0, 2, 4, 6, 8, 10] : [0, 5, 10, 15, 20, 25]).filter((v) => v < ym), xlabel: 'time (ns)', title: 'v at the die (V): ' + d.n,
        hlines: [{ v: d.V, dash: [6, 6], color: col('--muted')}].concat(d.max ? [{ v: d.max, dash: [6, 6], color: col('--accent'), width: 2 }] : []), series: [{ x: t, y: t.map((v) => d.V * q.v(v)), color: c, width: 4 }] });
      const lb = (t, v, cc, dy) => { ctx.font = F(19); ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = cc; ctx.fillText(t, cv.w - 24, 36 + (cv.h - 100) * (1 - v / ym) + dy); };
      lb('drive ' + d.V + ' V', d.V, col('--muted'), 18); if (d.max) lb('maximum rating 7 V', 7, col('--accent'), -14);
      ro.z(q.z.toFixed(2), q.z >= 0.7 ? 'good' : q.z < 0.5 ? 'warn' : ''); ro.o((100 * q.os).toFixed(0) + ' %'); ro.v(pk.toFixed(1) + ' V', bad ? 'warn' : 'good'); ro.r((2 * Math.sqrt(P.L / d.C)).toFixed(1) + ' Ω'); return Object.assign(g, { v: (u) => d.V * q.v(u), c });
    },
    live: 7, over({ ctx, g, tau }) { const u = 100 * tau; ctx.fillStyle = g.c; ctx.beginPath(); ctx.arc(g.X(u), g.Y(g.v(u)), 10, 0, 7); ctx.fill(); },
  });

  SIMS.gddesat = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 540,
    ctl: [{ id: 'd', label: 'Switch', type: 'seg', options: [['igbt', 'IGBT, 10 µs'], ['sic', 'SiC, 2.5 µs']], value: 'igbt' }, { id: 'C', label: 'Blanking capacitor C<sub>blk</sub>', min: 10, max: 330, step: 1, value: 220, fmt: (v) => v + ' pF' }, { id: 'b', label: 'Internal blanking', min: 0.1, max: 2, step: 0.1, value: 0.5, fmt: (v) => (+v).toFixed(1) + ' µs' }],
    ro: [{ id: 't', label: 'Fault detected' }, { id: 'e', label: 'Current back at zero' }, { id: 'v', label: 'Verdict', wide: 1 }],
    steps: [{ d: 'igbt', C: 220, b: 0.5 }, { d: 'sic', C: 220, b: 0.5 }, { d: 'sic', C: 33, b: 0.2 }],
    draw({ ctx, cv, P, ro }) {
      const td = GD.desat(P.C, P.b), te = td + 1, ts = P.d === 'igbt' ? 10 : 2.5, ok = te < ts, xm = P.d === 'igbt' ? 12 : 5, a = col('--accent'), b = col('--s1');
      const t = K.lin(-0.3, xm, 1500), I = (x) => (x < 0 ? 1 : x < td ? Math.min(4, 1 + 20 * x) : Math.max(0, 4 * (1 - (x - td)))), V = (x) => (x < P.b ? 2.5 : Math.min(9, 2.5 + (500 * (x - P.b)) / P.C));
      const g = K.stack(ctx, { x: 100, y: 34, w: cv.w - 116, h: cv.h - 92 }, { xlim: [-0.3, xm], gap: 38, fs: 19, xticks: (xm > 6 ? [0, 2, 4, 6, 8, 10, 12] : [0, 1, 2, 3, 4, 5]).map((v) => [v, String(v)]), xlabel: 'time after the short circuit (µs)', bands: [{ x0: ts, x1: xm, color: a + '26' }],
        rows: [{ ylim: [0, 4.6], yticks: [[1, 'I_n'], [4, '4 I_n']], s: [{ x: t, y: t.map(I), color: ok ? b : a, width: 3.8 }] }, { ylim: [0, 10.5], yticks: [[2.5, '2.5 V'], [9, '9 V', 1]], s: [{ x: t, y: t.map(V), width: 3.4 }] }] });
      ctx.font = F(20); ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = col('--ink'); K.ctext(ctx, 'Switch current', 100, 16); K.ctext(ctx, 'DESAT pin: trips at 9 V, after a 0.2 µs filter', 100, g.rows[1].top - 17);
      ctx.fillStyle = a; ctx.textAlign = 'right'; K.ctext(ctx, 'beyond the withstand time', cv.w - 24, g.rows[1].Y(5));
      ctx.strokeStyle = col('--muted'); ctx.setLineDash([5, 5]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(g.X(td), g.rows[0].top); ctx.lineTo(g.X(td), g.rows[1].top + g.rows[1].h); ctx.stroke(); ctx.setLineDash([]);
      ro.t(td.toFixed(2) + ' µs'); ro.e(te.toFixed(2) + ' µs', ok ? 'good' : 'warn'); ro.v(ok ? 'survives' : 'too late', ok ? 'good' : 'warn'); return Object.assign(g, { xm });
    },
    live: 8, over({ ctx, g, tau }) { K.cursor(ctx, g, -0.3 + (g.xm + 0.3) * tau); },
  });

  // recipe calculator (no plot): SiC example
  SIMS.gdcalc = function (host) {
    const P = { a: 25, V: -4, c: 1 }, C = {}, ro = {};
    host.classList.add('lab-side'); host.style.gap = '18px';
    C.a = K.slider({ label: 'dv/dt limit', min: 10, max: 40, step: 1, value: P.a, fmt: (v) => v + ' V/ns', onInput: (v) => { P.a = v; upd(); } });
    C.V = K.seg({ label: 'Off voltage', options: [[0, '0 V'], [-4, '−4 V']], value: P.V, onChange: (v) => { P.V = v; upd(); } });
    C.c = K.seg({ label: 'Miller clamp', options: [[0, 'off'], [1, 'on']], value: P.c, onChange: (v) => { P.c = v; upd(); } });
    const row = K.h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' } }, C.V.el, C.c.el), g = K.h('div', { class: 'ro-grid', style: { gridTemplateColumns: '1fr 1fr' } });
    for (const [id, l] of [['ig', 'Plateau current'], ['on', 'R<sub>G,on</sub>'], ['off', 'R<sub>G,off</sub>'], ['v', 'v<sub>GS</sub> of the OFF switch'], ['l', 'Largest L<sub>G</sub> for ζ = 1'], ['p', 'Gate power Q<sub>G</sub>ΔV f'], ['b', 'C<sub>boot</sub> for 0.5 V droop'], ['pk', 'Peak current, on / off']]) { ro[id] = K.readout(l); g.append(ro[id].el); }
    host.append(C.a.el, row, g);
    function upd() {
      const q = GD.design(P.a, P.V, P.c), ok = q.vpk < X.Vth;
      ro.ig.set(q.Ig.toFixed(2) + ' A'); ro.on.set(q.Ron > 0 ? q.Ron.toFixed(1) + ' Ω' : 'limit not reached'); ro.off.set(q.Roff > 0 ? q.Roff.toFixed(1) + ' Ω' : 'limit not reached'); ro.v.set(q.vpk.toFixed(1).replace('-', '−') + (ok ? ' V, off' : ' V, turns on'));
      ro.v.el.classList.toggle('good', ok); ro.v.el.classList.toggle('warn', !ok); ro.l.set(q.Lg.toFixed(0) + ' nH'); ro.p.set(q.Pg.toFixed(0) + ' mW'); ro.b.set(q.Cb.toFixed(0) + ' nF');
      const dV = X.Von - P.V; ro.pk.set((dV / (Math.max(0, q.Ron) + X.Rsrc + X.Rgi)).toFixed(1) + ' / ' + (dV / (Math.max(0, q.Roff) + X.Rsink + X.Rgi)).toFixed(1) + ' A');
    }
    const st = [{ V: 0, c: 0 }, { V: -4, c: 0 }, { V: -4, c: 1 }]; upd();
    return { steps: 2, step(k) { Object.assign(P, st[Math.min(k, 2)], { a: 25 }); for (const i in C) C[i].set(P[i]); upd(); } };
  };
})();
