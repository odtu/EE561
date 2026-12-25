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
  // ================= added for the full deck =================
  Object.assign(D, { Cds0: 1.0, Vjd: 1, Cj: 0.06, Rf: 0.3 });
  GD.cds = (v) => D.Cds0 / Math.sqrt(1 + Math.max(v, 0) / D.Vjd);
  // turn-off waveforms of the ideal cell (mirror of GD.on), from V_on to V_off
  GD.offw = function (Rg, I, Von, Voff) {
    const R = Rg + D.Rdoff + D.Rgi, vp = GD.vpl(I), Vd = D.Vbus, Ig = (vp - Voff) / R, ta = R * (D.Cgs + D.Chi), tb = R * (D.Cgs + D.Clo), N = 80;
    const t1 = ta * Math.log((Von - Voff) / (vp - Voff)), t2 = t1 + GD.qgd(Vd) / Ig, t3 = t2 + tb * Math.log((vp - Voff) / (D.Vth - Voff)), t4 = t3 + 3 * tb;
    const w = { t: [], vgs: [], ig: [], vds: [], id: [] }, push = (t, a, b, c) => { w.t.push(t); w.vgs.push(a); w.ig.push((Voff - a) / R); w.vds.push(b); w.id.push(c); };
    for (let k = 0; k <= N; k++) { const t = (t1 * k) / N; push(t, Voff + (Von - Voff) * Math.exp(-t / ta), 0, I); }
    for (let k = 1; k <= N; k++) { const v = (Vd * k) / N; push(t1 + GD.qgd(v) / Ig, vp, v, I); }
    for (let k = 1; k <= N; k++) { const t = t2 + ((t3 - t2) * k) / N, v = Voff + (vp - Voff) * Math.exp(-(t - t2) / tb); push(t, v, Vd, D.K * Math.max(0, v - D.Vth) ** 2); }
    for (let k = 1; k <= N; k++) { const t = t3 + ((t4 - t3) * k) / N; push(t, Voff + (vp - Voff) * Math.exp(-(t - t2) / tb), Vd, 0); }
    return { w, t1, t2, t3, t4, vp, Ig, R };
  };
  /* Switching cell with parasitics, integrated with RK4. Units: V, A, ns, nH, nF, ohm.
     o: { edge:'on'|'off', Vbus, I, Rg (external), R2+at (two-stage turn-off: R2 once v_DS > at*Vbus), Von, Voff, Ll (power loop), Ls (common source), kelvin, Lg, Qrr (nC), tvs (V, drain-gate clamp), T, dt }
     Diode: ideal with small resistance and C_j. Recovery: half of Q_rr leaves before the peak I_rr, the rest as an exponential tail, so I_rr = sqrt(Q_rr di/dt).
     Loop loss: 30 % of L_loop is bridged by 3 ohm, which damps the ringing but not the slow current. */
  GD.cell = function (o) {
    const q = Object.assign({ edge: 'on', Vbus: 400, I: 10, Rg: 10, Von: 12, Voff: 0, Ll: 20, Ls: 0, kelvin: false, Lg: 3, Qrr: 0, tvs: 0, T: 150, dt: 0.02 }, o), on = q.edge === 'on';
    const Rd = (on ? D.Rdon : D.Rdoff) + D.Rgi, vdr = on ? q.Von : q.Voff, Ls = q.Ls, Lg = q.Lg, Lc = q.kelvin ? 0 : Ls;
    const ro = 1 / (2 * D.K * Math.max(1, q.Von - D.Vth));
    let y = on ? [q.Voff, q.Vbus + D.Rf * q.I, 0, 0, -D.Rf * q.I] : [q.Von, q.I * ro, 0, q.I, q.Vbus - q.I * ro]; // vgs, vds, ig, i, vr (reverse voltage of the diode), current of the damped part
    y.push(on ? 0 : q.I); const Rac = 3, L2 = 0.3 * q.Ll, L1 = 0.7 * q.Ll;
    let ph = on ? 0 : 2, qr = 0, tr = 0, Irr = 0, stage = 0;
    const ich = (g, d) => { const u = g - D.Vth; if (u <= 0) return d < 0 ? d * 20 : 0; return d >= u ? D.K * u * u : D.K * (2 * u * d - d * d); };
    const iF = (vr, t) => (ph === 0 ? -vr / D.Rf : ph === 1 ? -Irr * Math.exp(-(t - tr) / (q.Qrr / 2 / Irr)) + (vr < 0 ? -vr / D.Rf : 0) : vr < 0 ? -vr / D.Rf : 0);
    const f = (t, s) => {
      const [g, d, ig, i, vr, i2] = s, R = Rd + (stage ? q.R2 : q.Rg);
      const cg = GD.cgd(d), cd = GD.cds(d), ic = ich(g, d), iz = q.tvs && d - g > q.tvs ? (d - g - q.tvs) / 2 : 0; // TVS from drain to gate, 2 ohm
      // capacitors: i - ic - iz = (cd+cg) d' - cg g' ;  ig + iz = (Cgs+cg) g' - cg d'
      const a = i - ic - iz, b = ig + iz, a11 = cd + cg, a22 = D.Cgs + cg, det = a11 * a22 - cg * cg, dd = (a * a22 + b * cg) / det, dg = (b * a11 + a * cg) / det;
      // inductors: Vbus - vr - d - Rac (i - i2) = (L1+Ls) i' + Lc ig' ;  vdr - R ig - g = (Lg+Lc) ig' + Lc i'
      const u = q.Vbus - vr - d - Rac * (i - i2), w = vdr - R * ig - g, m = (L1 + Ls) * (Lg + Lc) - Lc * Lc, di = (u * (Lg + Lc) - w * Lc) / m, dig = (w * (L1 + Ls) - u * Lc) / m;
      return [dg, dd, dig, di, (i - q.I + iF(vr, t)) / D.Cj, (Rac * (i - i2)) / L2];
    };
    const w = { t: [], vgs: [], vds: [], id: [], ig: [] }, n = Math.round(q.T / q.dt), h = q.dt, every = Math.max(1, Math.round(0.2 / h)); let E = 0, pk = 0, ipk = 0, t90 = 0, t10 = 0, didt = 0, low = false;
    const pt = (s, i) => { w.t.push(i * h); w.vgs.push(s[0]); w.vds.push(s[1]); w.ig.push(s[2]); w.id.push(s[3]); };
    pt(y, 0);
    for (let k = 1; k <= n; k++) {
      const t = (k - 1) * h, k1 = f(t, y), k2 = f(t + h / 2, y.map((v, j) => v + (h / 2) * k1[j])), k3 = f(t + h / 2, y.map((v, j) => v + (h / 2) * k2[j])), k4 = f(t + h, y.map((v, j) => v + h * k3[j]));
      y = y.map((v, j) => v + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
      if (on && ph === 0) { const r = y[4] / D.Rf; if (r > 0) qr += r * h; if (r > 0 && qr >= q.Qrr / 2) { if (q.Qrr > 0) { ph = 1; tr = t + h; Irr = r; } else ph = 2; } }
      if (!on && q.R2 != null && !stage && y[1] > (q.at || 0.85) * q.Vbus) stage = 1;
      if (y[3] < 0.15 * q.I) low = !on || low; if (Math.abs(k1[3]) > didt && !low && ipk < (on ? 0.95 : 2) * q.I && y[3] < 0.9 * q.I) didt = Math.abs(k1[3]);
      E += Math.max(0, y[1]) * y[3] * h; pk = Math.max(pk, y[1]); ipk = Math.max(ipk, y[3]);
      if (on) { if (!t90 && y[1] < 0.9 * q.Vbus && y[3] >= q.I) t90 = t; if (!t10 && y[1] < 0.1 * q.Vbus) { t10 = t; } } else { if (!t10 && y[1] > 0.1 * q.Vbus) t10 = t; if (!t90 && y[1] > 0.9 * q.Vbus) t90 = t; }
      if (k % every === 0) pt(y, k);
    }
    return { w, E: E * 1e-3, vpk: pk, ipk, Irr, didt, dvdt: (0.8 * q.Vbus) / Math.abs(t10 - t90) };
  };
  // peak v_GS rise of the OFF switch for dv/dt = a, loop resistance R, extra gate-source capacitance Cx (nF)
  GD.bumpc = function (a, R, Cx) { const C = X.Ciss + (Cx || 0), tr = X.Vbus / a, A = R * GD.Ceq * a; return a <= 0 ? 0 : A * (1 - Math.exp(-tr / (R * C))); };
  GD.maxdv = function (R, Cx, room) { if (GD.bumpc(1e4, R, Cx) < room) return Infinity; let lo = 0, hi = 1e4; for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (GD.bumpc(m, R, Cx) < room) lo = m; else hi = m; } return lo; };
  // gate power: nC, V, kHz -> mW; and its split between driver, external and internal resistance, average of both edges
  GD.power = function (Q, V, f, Re) { const P = Q * V * f * 1e-3, on = X.Rsrc + Re + X.Rgi, of = X.Rsink + Re + X.Rgi, s = (a, b) => (P / 2) * (a / on + b / of); return { P, drv: s(X.Rsrc, X.Rsink), ext: s(Re, Re), int: s(X.Rgi, X.Rgi), Ion: V / on, Ioff: V / of }; };
  // passive probe: gate edge V(1 - e^(-t/tau)) seen through a ground lead (1 nH/mm) and the tip capacitance (10 pF); Rp = loss in the lead and tip
  GD.probe = function (mm, V, tau) {
    const L = mm * 1, C = 0.01, Rp = 10, h = 0.02, t = [], x = [], y = []; let v = 0, i = 0;
    for (let k = 0; k <= 4000; k++) { const T = k * h, u = V * (1 - Math.exp(-T / tau)); if (k % 5 === 0) { t.push(T); x.push(u); y.push(v); } i += (h * (u - v - Rp * i)) / L; v += (h * i) / C; }
    return { t, x, y, f: 1e3 / (2 * Math.PI * Math.sqrt(L * C)) };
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
    side: cfg.side || 430, w: cfg.w, h: cfg.h || 540,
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

  // =====================================================================  full deck: circuits
  Object.assign(CIRCS.gdcell.states, {
    o1: { on: [], flow: [{ p: ['V_{bus}', [730, 50], [610, 50], 'I_L', [610, 220], [480, 220], 'S', [480, 450], [730, 450], 'V_{bus}.b'] }, { p: [[330, 450], 'C_{GS}', [330, 340], 'R_G', [110, 340], 'v_{drv}', [110, 450], [330, 450]], c: 2 }] },
    o2: { on: [], flow: [{ p: ['V_{bus}', [730, 50], [610, 50], 'I_L', [610, 220], [480, 220], 'S', [480, 450], [730, 450], 'V_{bus}.b'] }, { p: [[480, 240], [330, 240], 'C_{GD}', [330, 340], 'R_G', [110, 340], 'v_{drv}', [110, 450], [330, 450]], c: 2 }] },
    o3: { on: [], flow: [{ p: ['D.b', 'D', [480, 50], [600, 50]], c: 3 }, { p: ['V_{bus}', [730, 50], [610, 50], 'I_L', [610, 220], [480, 220], 'S', [480, 450], [730, 450], 'V_{bus}.b'] }, { p: [[330, 450], 'C_{GS}', [330, 340], 'R_G', [110, 340], 'v_{drv}', [110, 450], [330, 450]], c: 2 }] },
    o4: { on: [], flow: [{ p: ['D.b', 'D', [480, 50], [610, 50], 'I_L', [610, 220], [480, 220]] }, { p: [[330, 450], 'C_{GS}', [330, 340], 'R_G', [110, 340], 'v_{drv}', [110, 450], [330, 450]], c: 2 }] },
  });
  CIRCS.gdsplit = {
    title: 'Driver with separate on and off outputs', vb: '40 30 560 400',
    parts: [['box', 'drv', 120, 220, { w: 110, h: 180, lab: 'driver' }], ['R', 'R_{G,on}', 300, 160, { rot: -90 }], ['R', 'R_{G,off}', 300, 280, { rot: -90, side: 'bottom' }], ['C', 'C_{iss}', 440, 310, { side: 'left' }], ['sw', 'S', 530, 220]],
    wires: [[[175, 160], 'R_{G,on}.a'], ['R_{G,on}.b', [400, 160], [400, 280], 'R_{G,off}.b'], [[175, 280], 'R_{G,off}.a'], [[400, 220], [487, 220]], [[440, 220], 'C_{iss}.a'], ['C_{iss}.b', [440, 400]], [[530, 70], 'S.a'], ['S.b', [530, 400], [120, 400], [120, 310]]],
    dots: [[400, 220], [440, 220], [440, 400]], labels: [[205, 148, 'OUTH', { cls: 'capv' }], [205, 304, 'OUTL', { cls: 'capv' }]],
    states: {
      on: { on: ['S'], flow: [{ p: [[175, 160], 'R_{G,on}', [400, 160], [400, 220], [440, 220], 'C_{iss}', [440, 400], [120, 400], [120, 312]], c: 2 }] },
      off: { on: [], flow: [{ p: [[440, 400], 'C_{iss}', [440, 220], [400, 220], [400, 280], 'R_{G,off}', [175, 280]], c: 2 }, { p: [[120, 312], [120, 400], [440, 400]], c: 2, arrow: false }] },
    },
  };
  CIRCS.gdiso = {
    title: 'Common-mode current through the isolation barrier', vb: '10 20 640 520',
    parts: [['box', 'ctl', 90, 150, { w: 120, h: 80, lab: 'controller' }], ['C', 'C_{sig}', 230, 150, { rot: -90, len: 110 }], ['box', 'drv', 360, 150, { w: 120, h: 80, lab: 'driver' }], ['C', 'C_{sup}', 230, 275, { rot: -90, len: 110, side: 'bottom' }], ['sw', 'S_H', 560, 150], ['sw', 'S_L', 560, 400]],
    wires: [[[150, 150], 'C_{sig}.a'], ['C_{sig}.b', [300, 150]], [[420, 150], [517, 150]], [[360, 190], [360, 275]], ['C_{sup}.b', [560, 275]], ['C_{sup}.a', [90, 275]], [[90, 190], [90, 510], [560, 510], 'S_L.b'], [[560, 60], 'S_H.a'], ['S_H.b', 'S_L.a']],
    dots: [[90, 275], [360, 275], [560, 275]], terms: [[560, 60, '+V_{bus}', 'left']], labels: [[230, 74, 'isolation barrier', { cls: 'vtxt' }], [460, 262, 'SW', { cls: 'capv' }], [320, 500, 'ground of controller and bus', { cls: 'capv' }]],
    states: { cm: { on: ['S_H'], flow: [{ p: [[560, 60], 'S_H', [560, 275], 'C_{sup}', [90, 275], [90, 510], [540, 510]] }, { p: [[360, 275], [360, 192]], c: 1, arrow: false }] } },
  };
  CIRCS.gdzen = {
    title: 'Two gate rails from one isolated supply', vb: '10 30 860 480',
    parts: [['V', 'V_s', 60, 270, { len: 160 }], ['sw', 'T_{on}', 250, 160], ['sw', 'T_{off}', 250, 380], ['R', 'R_G', 370, 270, { rot: -90, len: 100 }], ['C', 'C_{GS}', 520, 270, { rot: -90, len: 100 }], ['C', 'C_1', 640, 160], ['C', 'C_2', 640, 380], ['R', 'R', 780, 160], ['d', 'D_Z', 780, 380]],
    wires: [['V_s.a', [60, 60], [780, 60], 'R.a'], ['V_s.b', [60, 480], [780, 480], 'D_Z.b'], [[250, 60], 'T_{on}.a'], ['T_{on}.b', 'T_{off}.a'], ['T_{off}.b', [250, 480]], [[250, 270], 'R_G.a'], ['R_G.b', 'C_{GS}.a'], ['C_{GS}.b', [780, 270]], [[640, 60], 'C_1.a'], ['C_1.b', 'C_2.a'], ['C_2.b', [640, 480]], ['R.b', 'D_Z.a']],
    dots: [[250, 60], [640, 60], [250, 480], [640, 480], [250, 270], [640, 270], [780, 270]], labels: [[712, 258, 'source (K)', { cls: 'vtxt' }], [446, 252, 'gate', { cls: 'capv' }], [440, 50, 'V_+', { cls: 'capv' }], [440, 502, 'V_−', { cls: 'capv' }]],
    states: {
      on: { on: ['T_{on}'], flow: [{ p: [[640, 270], 'C_1', [640, 60], [250, 60], 'T_{on}', [250, 270], 'R_G', 'C_{GS}', [640, 270]], c: 2 }] },
      off: { on: ['T_{off}'], flow: [{ p: [[640, 270], 'C_{GS}', [420, 270], 'R_G', [250, 270], 'T_{off}', [250, 480], [640, 480], 'C_2', [640, 270]], c: 2 }] },
      bias: { on: ['T_{off}'], flow: [{ p: ['V_s', [60, 60], [780, 60], 'R', [780, 270], 'D_Z', [780, 480], [60, 480], 'V_s.b'] }] },
    },
  };
  const lsBase = (ret) => ({
    vb: '20 20 400 400', parts: [['V', 'v_{drv}', 60, 250, { len: 110 }], ['R', 'R_G', 165, 170, { rot: -90, len: 100 }], ['sw', 'S', 320, 170], ['L', 'L_S', 320, 310, { len: 100 }]],
    wires: [[[320, 45], 'S.a'], ['S.b', 'L_S.a'], ['L_S.b', [320, 410]], ['v_{drv}.a', [60, 170], 'R_G.a'], ['R_G.b', [277, 170]], ret],
  });
  CIRCS.gdls3 = Object.assign(lsBase(['v_{drv}.b', [60, 385], [320, 385]]), { title: 'Gate return through the power source', dots: [[320, 385]],
    states: { g: { on: ['S'], flow: [{ p: [[320, 45], 'S', 'L_S', [320, 410]] }, { p: ['v_{drv}', [60, 170], 'R_G', [288, 170], [300, 200], [300, 385], [60, 385], 'v_{drv}.b'], c: 2 }] } } });
  CIRCS.gdls4 = Object.assign(lsBase(['v_{drv}.b', [60, 345], [220, 345], [220, 245], [320, 245]]), { title: 'Gate return through the Kelvin source', dots: [[320, 245]],
    states: { g: { on: ['S'], flow: [{ p: [[320, 45], 'S', 'L_S', [320, 410]] }, { p: ['v_{drv}', [60, 170], 'R_G', [288, 170], [300, 200], [300, 245], [220, 245], [220, 345], [60, 345], 'v_{drv}.b'], c: 2 }] } } });
  CIRCS.gdclampc = {
    title: 'Active Miller clamp', vb: '20 20 520 560',
    parts: [['sw', 'S_H', 470, 130], ['sw', 'S_L', 470, 390], ['C', 'C_{GD}', 380, 325, { len: 110, k: 0.85, side: 'left' }], ['R', 'R_{G,int}', 300, 390, { rot: -90, len: 90 }], ['sw', 'M_c', 220, 465, { len: 110, k: 0.9 }], ['R', 'R_{off}', 70, 465, { len: 110 }], ['V', 'V_{off}', 345, 540, { rot: 90, len: 90 }]],
    wires: [[[470, 50], 'S_H.a'], ['S_H.b', 'S_L.a'], [[470, 270], [380, 270], 'C_{GD}.a'], ['C_{GD}.b', [380, 390], [427, 390]], ['R_{G,int}.b', [380, 390]], ['R_{G,int}.a', [70, 390], 'R_{off}.a'], [[220, 390], 'M_c.a'], ['M_c.b', [220, 540]], ['R_{off}.b', [70, 540], 'V_{off}.b'], ['V_{off}.a', [470, 540], 'S_L.b']],
    dots: [[470, 270], [380, 390], [220, 390], [220, 540]], terms: [[470, 50, '+V_{bus}', 'left']], labels: [[185, 376, 'gate pin', { cls: 'capv' }], [505, 280, 'dv/dt', { cls: 'vtxt' }]],
    states: {
      r: { on: ['S_H'], flow: [{ p: [[470, 50], 'S_H', [470, 270], [380, 270], 'C_{GD}', [380, 390], 'R_{G,int}', [220, 390], [70, 390], 'R_{off}', [70, 540], [220, 540], 'V_{off}', [470, 540]] }] },
      c: { on: ['S_H', 'M_c'], flow: [{ p: [[470, 50], 'S_H', [470, 270], [380, 270], 'C_{GD}', [380, 390], 'R_{G,int}', [220, 390], 'M_c', [220, 540], 'V_{off}', [470, 540]] }] },
    },
  };
  CIRCS.gdhb = {
    title: 'Half-bridge during the dead time', vb: '20 40 500 470',
    parts: [['V', 'V_{bus}', 70, 275, { len: 160, pol: 1 }], ['sw', 'S_H', 270, 160], ['sw', 'S_L', 270, 390], ['I', 'I_L', 430, 385, { lab: 'I_L' }]],
    wires: [['V_{bus}.a', [70, 60], [270, 60], 'S_H.a'], ['S_H.b', 'S_L.a'], ['S_L.b', [270, 490], [70, 490], 'V_{bus}.b'], [[270, 275], [430, 275], 'I_L.a'], ['I_L.b', [430, 490], [270, 490]]],
    dots: [[270, 275], [270, 490]], labels: [[350, 262, 'SW', { cls: 'capv' }]],
    states: {
      H: { on: ['S_H'], flow: [['V_{bus}', [70, 60], [270, 60], 'S_H', [270, 275], [430, 275], 'I_L', [430, 490], [70, 490], 'V_{bus}.b']] },
      dt: { on: [], flow: [[[430, 490], [270, 490], 'S_L:d', [270, 275], [430, 275], 'I_L', [430, 490]]] },
      L: { on: ['S_L'], flow: [[[430, 490], [270, 490], 'S_L', [270, 275], [430, 275], 'I_L', [430, 490]]] },
      st: { on: ['S_H', 'S_L'], flow: [['V_{bus}', [70, 60], [270, 60], 'S_H', [270, 275], 'S_L', [270, 490], [70, 490], 'V_{bus}.b']], txt: [[170, 160, 'shoot-through']] },
    },
  };
  CIRCS.gddst = {
    title: 'DESAT detection', vb: '10 30 540 460',
    parts: [['I', 'I_{chg}', 130, 130], ['C', 'C_{blk}', 130, 340], ['R', 'R', 225, 230, { rot: -90, len: 90 }], ['d', 'D_{HV}', 340, 230, { rot: 90, len: 90 }], ['sw', 'S', 470, 340]],
    wires: [[[130, 60], 'I_{chg}.a'], ['I_{chg}.b', 'C_{blk}.a'], [[130, 230], 'R.a'], ['R.b', 'D_{HV}.b'], ['D_{HV}.a', [470, 230]], [[470, 60], 'S.a'], ['S.b', [470, 460], [130, 460], 'C_{blk}.b']],
    dots: [[130, 230], [470, 230], [470, 460]], terms: [[130, 60, 'V_{DD}', 'left'], [470, 60, 'power', 'left']], labels: [[64, 236, 'DESAT', { cls: 'vtxt' }], [300, 482, 'source', { cls: 'capv' }]],
    states: {
      ok: { on: ['S'], flow: [{ p: [[470, 60], 'S', [470, 460]] }, { p: [[130, 60], 'I_{chg}', [130, 230], 'R', 'D_{HV}', [452, 230], [452, 460], [130, 460]], c: 2 }] },
      sc: { on: ['S'], flow: [{ p: [[470, 60], 'S', [470, 460]] }, { p: [[130, 60], 'I_{chg}', [130, 230], 'C_{blk}', [130, 460], [440, 460]], c: 2 }], txt: [[380, 170, 'v_{DS} rises'], [340, 296, 'blocks']] },
    },
  };
  CIRCS.gdfull = {
    title: 'High-side gate drive of the design example', vb: '20 20 930 520',
    parts: [['V', 'V_{DD}', 60, 380, { side: 'right' }], ['R', 'R_{boot}', 140, 70, { rot: -90, len: 100 }], ['d', 'D_{boot}', 260, 70, { rot: 90, len: 100 }], ['C', 'C_{boot}', 350, 210, { side: 'left' }],
      ['box', 'drv', 450, 200, { w: 90, h: 150, lab: 'driver' }], ['R', 'R_{G,on}', 580, 150, { rot: -90, len: 100 }], ['R', 'R_{G,off}', 580, 250, { rot: -90, len: 100, side: 'bottom' }], ['L', 'L_G', 710, 200, { rot: -90, len: 90 }], ['sw', 'Q_H', 850, 200], ['sw', 'Q_L', 850, 430]],
    wires: [['V_{DD}.a', [60, 70], 'R_{boot}.a'], ['R_{boot}.b', 'D_{boot}.b'], ['D_{boot}.a', [450, 70], [450, 125]], [[350, 70], 'C_{boot}.a'], ['C_{boot}.b', [350, 330], [850, 330]], [[450, 275], [450, 330]], [[495, 150], 'R_{G,on}.a'], [[495, 250], 'R_{G,off}.a'], ['R_{G,on}.b', [650, 150], [650, 250], 'R_{G,off}.b'], [[650, 200], 'L_G.a'], ['L_G.b', [807, 200]], [[850, 60], 'Q_H.a'], ['Q_H.b', 'Q_L.a'], ['Q_L.b', [850, 510], [60, 510], 'V_{DD}.b']],
    dots: [[350, 70], [450, 330], [650, 200], [850, 330]], terms: [[850, 60, '+400 V', 'left']], labels: [[900, 336, 'SW', { cls: 'capv' }], [720, 320, 'Kelvin return', { cls: 'capv' }]],
    states: {
      ron: { on: ['Q_H'], act: ['R_{G,on}'], flow: [{ p: ['C_{boot}.b', 'C_{boot}', [350, 70], [450, 70], [450, 124]], c: 2, arrow: false }, { p: [[495, 150], 'R_{G,on}', [650, 150], [650, 200], 'L_G', [812, 200], [832, 230], [832, 330], [350, 330]], c: 2 }], txt: [[580, 110, '3.3 Ω']] },
      roff: { on: [], act: ['R_{G,off}'], flow: [{ p: [[832, 330], [832, 230], [812, 200], 'L_G', [650, 200], [650, 250], 'R_{G,off}', [495, 250]], c: 2 }, { p: [[450, 276], [450, 330], [832, 330]], c: 2 }], txt: [[692, 290, '2.2 Ω']] },
      lg: { on: ['Q_H'], act: ['L_G'], flow: [{ p: [[495, 150], 'R_{G,on}', [650, 150], [650, 200], 'L_G', [812, 200], [832, 230], [832, 330], [450, 330], [450, 276]], c: 2 }], txt: [[715, 246, '≤ 9 nH']] },
      cb: { on: ['Q_H'], act: ['C_{boot}'], flow: [{ p: ['C_{boot}.b', 'C_{boot}', [350, 70], [450, 70], [450, 124]], c: 2, arrow: false }], txt: [[298, 246, '220 nF']] },
      rb: { on: ['Q_L'], act: ['R_{boot}'], flow: [['V_{DD}', [60, 70], 'R_{boot}', 'D_{boot}', [350, 70], 'C_{boot}', [350, 330], [850, 330], 'Q_L', [850, 510], [60, 510], 'V_{DD}.b']], txt: [[140, 112, '1.5 Ω']] },
      db: { on: ['Q_H'], act: ['D_{boot}'], txt: [[260, 112, 'blocks 400 V']] },
      hold: { on: ['Q_L'], act: ['R_{G,off}'], flow: [{ p: [[850, 60], [850, 150], [830, 172], [812, 200], 'L_G', [650, 200], [650, 250], 'R_{G,off}', [495, 250]] }, { p: [[450, 276], [450, 330], [850, 330]] }], txt: [[700, 110, 'dv/dt on Q_H']] },
    },
  };

  // =====================================================================  full deck: one cycle, eight intervals
  const Tov = 130, Von1 = K.at({ x: W0.w.t, y: W0.w.vgs }, W0.t3 + Tov), F0 = GD.offw(22, 10, Von1, 0), T4 = W0.t3 + Tov, n1 = (v) => v.toFixed(1);
  MODES.gdcyc = {
    c: 'gdcell', table: false,
    waves() {
      const a = col('--accent'), b = col('--s1'), i0 = W0.w.t.findIndex((t) => t > T4), J = (k) => W0.w[k].slice(0, i0).concat(F0.w[k]), t = W0.w.t.slice(0, i0).concat(F0.w.t.map((v) => v + T4)), vd = J('vds'), id = J('id'), p = vd.map((v, i) => v * id[i]);
      return { left: 104, xlim: [0, T4 + F0.t3 + 60], fs: 19, xticks: [[0, '0'], [W0.t1, 't_1'], [W0.t2, 't_2'], [W0.t3, 't_3'], [T4, 't_4'], [T4 + F0.t1, 't_5'], [T4 + F0.t2, 't_6'], [T4 + F0.t3, 't_7']],
        rows: [
          { lab: 'v_{GS}', h: 1.9, ylim: [0, 12.5], color: b, yticks: [[D.Vth, 'V_{TH}', 1], [W0.vp, 'V_{pl}', 1]], s: [{ x: t, y: J('vgs'), color: b, width: 3.4 }] },
          { lab: 'i_G', h: 1.2, ylim: [-0.52, 0.52], s: [{ x: t, y: J('ig') }] },
          { lab: 'v_{DS}', ylim: [0, 440], yticks: [[400, '400 V']], s: [{ x: t, y: vd, width: 3.2 }] },
          { lab: 'i_D', ylim: [0, 11.5], color: a, yticks: [[10, '10 A']], s: [{ x: t, y: id, color: a, width: 3.2 }] },
          { lab: 'v·i', ylim: [0, 4400], fill: { x: t, y: p, color: a + '55' }, s: [{ x: t, y: p, color: a, width: 2 }] }] };
    },
    modes: [
      { st: 'i1', x0: 0, x1: W0.t1, t: 'Turn-on 1: delay', why: '<p>The driver output goes to 12 V. R<sub>G</sub> charges C<sub>GS</sub>, and v<sub>GS</sub> rises to the threshold V<sub>TH</sub> = 3.5 V.</p><span class="f">t = RC<sub>iss</sub> ln[V<sub>on</sub>/(V<sub>on</sub> − V<sub>TH</sub>)]</span><p>With R = 25.5 Ω and C<sub>iss</sub> = 2 nF this takes <span class="v">17.7 ns</span>.</p><p>The load current of 10 A still flows in the diode. No loss yet.</p>' },
      { st: 'i2', x0: W0.t1, x1: W0.t2, t: 'Turn-on 2: current rise', why: '<p>The channel conducts and takes the current from the diode.</p><span class="f">i<sub>D</sub> = K(v<sub>GS</sub> − V<sub>TH</sub>)²</span><p>K = 4 A/V² describes the channel. As long as the diode conducts, it holds v<sub>DS</sub> at 400 V.</p><p>High voltage and rising current: <b>loss</b> for <span class="v">10.5 ns</span>.</p>' },
      { st: 'i3', x0: W0.t2, x1: W0.t3, t: 'Turn-on 3: Miller plateau', why: '<p>i<sub>D</sub> = 10 A, the diode is off, and v<sub>DS</sub> can fall. The channel carries a constant current, so v<sub>GS</sub> stays at the plateau V<sub>pl</sub> = 5.08 V.</p><p>All gate current goes into C<sub>GD</sub>:</p><span class="f">I<sub>G</sub> = 6.92 V/25.5 Ω = 0.27 A</span><p>Q<sub>GD</sub> = 7.4 nC takes <span class="v">27.4 ns</span>. <b>Loss</b> again.</p>' },
      { st: 'i4', x0: W0.t3, x1: T4, t: 'Turn-on 4: overdrive', why: '<p>v<sub>DS</sub> has collapsed. v<sub>GS</sub> rises again and lowers R<sub>DS(on)</sub>.</p><p>This is slow, but only conduction loss is left.</p><p>The pulse is short here, so the gate reaches 11.2 V instead of 12 V.</p>' },
      { st: 'o1', x0: T4, x1: T4 + F0.t1, t: 'Turn-off 1: delay', why: `<p>The driver output goes to 0 V. The gate discharges from 11.2 V to the plateau. The current in R<sub>G</sub> is reversed.</p><p>Nothing changes in the power stage for <span class="v">${n1(F0.t1)} ns</span>. This delay must fit in the dead time.</p>` },
      { st: 'o2', x0: T4 + F0.t1, x1: T4 + F0.t2, t: 'Turn-off 2: Miller plateau', why: '<p>v<sub>DS</sub> rises, and the driver must remove Q<sub>GD</sub>. Now only V<sub>pl</sub> pushes the current:</p><span class="f">I<sub>G</sub> = 5.08 V/24.5 Ω = 0.21 A</span><p>That is less than the 0.27 A at turn-on, so the edge is slower: <span class="v">35.8 ns</span>. <b>Loss.</b></p>' },
      { st: 'o3', x0: T4 + F0.t2, x1: T4 + F0.t3, t: 'Turn-off 3: current fall', why: `<p>v<sub>DS</sub> has reached 400 V, and the diode takes over the current while v<sub>GS</sub> falls from V<sub>pl</sub> to V<sub>TH</sub>.</p><p><b>Loss</b> for <span class="v">${n1(F0.t3 - F0.t2)} ns</span>.</p><p>In a real circuit the falling current induces L<sub>loop</sub>·di/dt, which adds to v<sub>DS</sub>.</p>` },
      { st: 'o4', x0: T4 + F0.t3, x1: T4 + F0.t3 + 60, t: 'Turn-off 4: off', why: '<p>The gate discharges to 0 V. The load current flows in the diode.</p><p>The loss of the whole cycle was made in <b>four</b> intervals: current rise and plateau at turn-on, plateau and current fall at turn-off.</p><p>Ideal waveforms: no diode recovery, no C<sub>oss</sub> current, no stray inductance.</p>' },
    ],
  };

  // =====================================================================  full deck: labs
  const tl = (ctx, t, x, y, c, al, px) => { ctx.font = F(px || 20); ctx.textBaseline = 'middle'; ctx.textAlign = al || 'left'; ctx.fillStyle = c || col('--ink'); K.ctext(ctx, t, x, y); };
  const mn = (v) => String(v).replace('-', '−'), memo = {}, cell = (o) => { const k = JSON.stringify(o); if (!memo[k]) { if (Object.keys(memo).length > 80) for (const j in memo) delete memo[j]; memo[k] = GD.cell(o); } return memo[k]; };
  const vns = (v) => v + ' V/ns', nH = (v) => v + ' nH';

  SIMS.gdcaps = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 620,
    ctl: [{ id: 'v', label: 'Drain voltage v<sub>DS</sub>', min: 0, max: 400, step: 2, value: 400, fmt: (v) => v + ' V' }],
    ro: [{ id: 'g', label: 'C<sub>GD</sub> = C<sub>rss</sub>' }, { id: 'i', label: 'C<sub>iss</sub>' }, { id: 'o', label: 'C<sub>oss</sub>' }, { id: 'q', label: 'Q<sub>GD</sub> still to move' }],
    text: 'Model of a 650 V silicon MOSFET, used in all silicon slides.', steps: [{ v: 400 }, { v: 50 }, { v: 0 }],
    draw({ ctx, cv, P, ro }) {
      const v = K.lin(0, 400, 401), a = col('--accent'), b = col('--s1'), g3 = col('--s3'), L = (f) => v.map((x) => Math.log10(f(x) * 1e3)), H = (cv.h - 150) * 0.62;
      const cg = GD.cgd, ci = (x) => D.Cgs + cg(x), co = (x) => GD.cds(x) + cg(x);
      const o = K.plot(ctx, { x: 90, y: 34, w: cv.w - 104, h: H }, { xlim: [0, 400], ylim: [0.7, 3.6], xticks: [0, 100, 200, 300, 400].map((x) => [x, '']), yticks: [[1, '10 pF'], [2, '100 pF'], [3, '1 nF']], cursor: P.v, title: 'Capacitance (log scale)',
        series: [{ x: v, y: L(ci), color: b, width: 3.6 }, { x: v, y: L(co), color: g3, width: 3.6 }, { x: v, y: L(cg), color: a, width: 4 }] });
      tl(ctx, 'C_{iss} = C_{GS} + C_{GD}', cv.w - 30, o.Y(3.3) - 20, b, 'right'); tl(ctx, 'C_{oss} = C_{DS} + C_{GD}', cv.w - 30, o.Y(1.98), g3, 'right'); tl(ctx, 'C_{GD}', cv.w - 30, o.Y(1.12), a, 'right');
      const y2 = 34 + H + 50, q = K.plot(ctx, { x: 90, y: y2, w: cv.w - 104, h: cv.h - y2 - 60 }, { xlim: [0, 400], ylim: [0, 8], xticks: [0, 100, 200, 300, 400], yticks: [[0, '0'], [4, '4 nC'], [8, '8 nC']], xlabel: 'drain voltage (V)', cursor: P.v, title: 'Charge still in the way of the plateau', series: [{ x: v, y: v.map(GD.qgd), color: a, width: 4 }] });
      for (const [f, y] of [[o, Math.log10(cg(P.v) * 1e3)], [o, Math.log10(ci(P.v) * 1e3)], [o, Math.log10(co(P.v) * 1e3)], [q, GD.qgd(P.v)]]) { ctx.fillStyle = a; ctx.beginPath(); ctx.arc(f.X(P.v), f.Y(y), 7, 0, 7); ctx.fill(); }
      ro.g((cg(P.v) * 1e3).toFixed(cg(P.v) < 0.05 ? 1 : 0) + ' pF'); ro.i(ci(P.v).toFixed(2) + ' nF'); ro.o((co(P.v) * 1e3).toFixed(0) + ' pF'); ro.q(GD.qgd(P.v).toFixed(1) + ' nC');
    },
  });

  // real edge against the ideal one; circuit with split outputs on the left
  SIMS.gdedge = (host, cfg) => K.lab(host, {
    side: 320, w: cfg.w, h: cfg.h || 640,
    ctl: [{ id: 'e', label: 'Edge', type: 'seg', options: [['on', 'turn-on'], ['off', 'turn-off']], value: 'on' }, { id: 'R', label: 'External R of this edge', min: 2, max: 25, step: 0.5, value: 10, fmt: ohm }, { id: 'Q', label: 'Diode charge Q<sub>rr</sub>', min: 0, max: 100, step: 5, value: 0, fmt: (v) => v + ' nC' }],
    ro: [{ id: 'd', label: 'di/dt' }, { id: 'x', label: 'Peak i<sub>D</sub>' }, { id: 'v', label: 'Peak v<sub>DS</sub>' }, { id: 'E', label: 'Energy' }], text: '400 V, 10 A, power loop 20 nH. Dashed: ideal edge.',
    steps: [{ e: 'on', R: 10, Q: 0 }, { e: 'on', R: 10, Q: 60 }, { e: 'on', R: 2.5, Q: 60 }, { e: 'on', R: 22, Q: 60 }, { e: 'off', R: 22, Q: 60 }, { e: 'off', R: 5, Q: 60 }],
    draw({ ctx, cv, P, ro }) {
      const on = P.e === 'on', q = cell({ edge: P.e, Rg: P.R, Qrr: on ? P.Q : 0, T: on ? 120 : 170 }), z = on ? GD.on(P.R, 10, 12) : GD.offw(P.R, 10, 12, 0), a = col('--accent'), b = col('--s1'), m = col('--muted'), xm = on ? 120 : 170, S = (k, c) => [{ x: z.w.t, y: z.w[k], color: m, width: 2, dash: [7, 6], nodot: true }, { x: q.w.t, y: q.w[k], color: c, width: 3.4 }];
      const g = K.stack(ctx, { x: 104, y: 10, w: cv.w - 118, h: cv.h - 70 }, { xlim: [0, xm], gap: 22, fs: 19, xticks: K.lin(0, on ? 120 : 160, on ? 7 : 9).map((v) => [v, String(v)]), xlabel: 'time (ns)', rows: [
        { lab: 'v_{GS}', h: 1, ylim: [-1, 13], color: b, yticks: [[z.vp, 'V_{pl}', 1]], s: S('vgs', b) }, { lab: 'v_{DS}', h: 1.2, ylim: [-20, 540], yticks: [[400, '400 V', 1]], s: S('vds', col('--ink')) }, { lab: 'i_D', h: 1.4, ylim: [-6, 42], color: a, yticks: [[10, '10 A', 1], [40, '40 A']], s: S('id', a) }] });
      ro.d(q.didt.toFixed(1) + ' A/ns'); ro.x(q.ipk.toFixed(0) + ' A', q.ipk > 25 ? 'warn' : ''); ro.v(q.vpk.toFixed(0) + ' V', q.vpk > 470 ? 'warn' : ''); ro.E(q.E.toFixed(0) + ' µJ'); return Object.assign(g, { xm });
    },
    live: 7, over({ ctx, g, tau }) { K.cursor(ctx, g, g.xm * tau); },
  });

  SIMS.gdpow = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 640,
    ctl: [{ id: 'Q', label: 'Gate charge Q<sub>G</sub>', min: 5, max: 200, step: 1, value: 46, fmt: (v) => v + ' nC' }, { id: 'V', label: 'Swing ΔV = V<sub>on</sub> − V<sub>off</sub>', min: 5, max: 25, step: 1, value: 19, fmt: (v) => v + ' V' }, { id: 'R', label: 'External R<sub>G</sub>', min: 1, max: 30, step: 0.1, value: 3.3, fmt: (v) => (+v).toFixed(1) + ' Ω' }, { id: 'f', label: 'Switching frequency', min: 20, max: 1000, step: 10, value: 100, fmt: (v) => v + ' kHz' }],
    ro: [{ id: 'p', label: 'Gate power P<sub>G</sub>' }, { id: 'd', label: 'Part in the driver' }, { id: 'i', label: 'Peak current, on' }, { id: 'o', label: 'Peak current, off' }],
    steps: [{ Q: 46, V: 19, R: 3.3, f: 100 }, { Q: 46, V: 19, R: 15, f: 100 }, { Q: 46, V: 19, R: 3.3, f: 500 }, { Q: 6, V: 6, R: 5, f: 1000 }],
    draw({ ctx, cv, P, ro }) {
      const q = GD.power(P.Q, P.V, P.f, P.R), a = col('--accent'), b = col('--s1'), Cq = P.Q / P.V, R1 = X.Rsrc + P.R + X.Rgi, R0 = X.Rsrc + 3.3 + X.Rgi, t = K.lin(0, 120, 400), I = (R) => t.map((x) => (P.V / R) * Math.exp(-x / (R * Cq))), H = cv.h - 280, y1 = I(R1), pk = Math.max(P.V / R1, P.V / R0), ym = pk < 0.9 ? 1 : pk < 1.8 ? 2 : pk < 3.6 ? 4 : 8;
      const o = K.plot(ctx, { x: 80, y: 36, w: cv.w - 96, h: H }, { xlim: [0, 120], ylim: [0, ym], xticks: [0, 20, 40, 60, 80, 100, 120], yticks: [0, 0.25, 0.5, 0.75, 1].map((v) => [v * ym, v ? +(v * ym).toFixed(2) + ' A' : '0']), xlabel: 'time (ns)', title: 'Gate current at turn-on: the area is always the gate charge', series: [{ x: t, y: I(R0), color: col('--muted'), width: 2.4, dash: [7, 6] }] });
      ctx.save(); ctx.beginPath(); ctx.rect(80, 36, cv.w - 96, H); ctx.clip(); ctx.fillStyle = b + '33'; ctx.beginPath(); ctx.moveTo(o.X(0), o.Y(0)); t.forEach((x, i) => ctx.lineTo(o.X(x), o.Y(y1[i]))); ctx.lineTo(o.X(120), o.Y(0)); ctx.fill(); ctx.strokeStyle = b; ctx.lineWidth = 4; ctx.beginPath(); t.forEach((x, i) => (i ? ctx.lineTo(o.X(x), o.Y(y1[i])) : ctx.moveTo(o.X(x), o.Y(y1[i])))); ctx.stroke(); ctx.restore();
      tl(ctx, 'area = Q_G = ' + P.Q + ' nC', cv.w - 34, 66, b, 'right'); tl(ctx, 'dashed: 3.3 Ω', cv.w - 34, 96, col('--muted'), 'right');
      // where the power burns
      const y = cv.h - 130, w = cv.w - 96, seg = [['driver', q.drv, a], ['external R_G', q.ext, col('--s4')], ['inside the switch', q.int, b]]; let x = 80; const f1 = (v) => (v < 10 ? v.toFixed(1) : v.toFixed(0)) + ' mW';
      tl(ctx, 'Where the ' + f1(q.P) + ' become heat', 80, y - 24);
      for (const [n, v, c] of seg) { const ww = (w * v) / q.P; ctx.fillStyle = c + 'cc'; ctx.fillRect(x, y, ww - 3, 54); ctx.font = F(20); if (ww > 74) tl(ctx, Math.round((100 * v) / q.P) + ' %', x + ww / 2, y + 28, '#fff', 'center', 22); x += ww; }
      x = 80; for (const [n, v, c] of seg) { ctx.fillStyle = c; ctx.fillRect(x, y + 78, 18, 18); const wd = K.ctext(ctx, '', 0, 0); tl(ctx, n + ' ' + f1(v), x + 26, y + 88, col('--ink2')); ctx.font = F(20); x += ctx.measureText(n + ' ' + f1(v)).width + 70; }
      ro.p(f1(q.P)); ro.d(f1(q.drv)); ro.i(q.Ion.toFixed(1) + ' A'); ro.o(q.Ioff.toFixed(1) + ' A');
    },
  });

  SIMS.gdcmti = (host, cfg) => K.lab(host, {
    side: 320, w: cfg.w, h: cfg.h || 640,
    ctl: [{ id: 'a', label: 'dv/dt of the node', min: 5, max: 200, step: 5, value: 50, fmt: vns }, { id: 'C', label: 'Barrier capacitance C<sub>sup</sub>', min: 1, max: 50, step: 1, value: 10, fmt: (v) => v + ' pF' }],
    ro: [{ id: 'i', label: 'Common-mode current', wide: 1 }, { id: 'c', label: 'Driver CMTI, at least', wide: 1 }, { id: 't', label: 'Isolator', wide: 1 }], steps: [{ a: 50, C: 10 }, { a: 100, C: 10 }, { a: 100, C: 3 }],
    draw({ ctx, cv, P, ro }) {
      const tr = 400 / P.a, i = (P.a * P.C) / 1000, a = col('--accent'), v = [-10, 5, 5 + tr, 60, 60 + tr, 160], im = i > 2 ? 10.5 : 2.2;
      const g = K.stack(ctx, { x: 104, y: 34, w: cv.w - 118, h: cv.h - 96 }, { xlim: [-10, 160], gap: 54, fs: 19, xticks: [0, 40, 80, 120, 160].map((x) => [x, String(x)]), xlabel: 'time (ns)', rows: [
        { ylim: [-20, 440], yticks: [[0, '0'], [400, '400 V']], s: [{ x: P.a < 8 ? [-10, 5, 5 + tr, 160] : v.map((x, k) => (k > 2 ? x + 30 : x)), y: P.a < 8 ? [0, 0, 400, 400] : [0, 0, 400, 400, 0, 0], width: 3.4 }] },
        { ylim: [-im, im], h: 1.3, yticks: im > 5 ? [[-10, '−10 A'], [0, '0'], [10, '10 A']] : [[-2, '−2 A'], [-1, '−1 A'], [0, '0'], [1, '1 A'], [2, '2 A']], s: [{ step: true, x: P.a < 8 ? [-10, 5, 5 + tr, 160] : [-10, 5, 5 + tr, 90, 90 + tr, 160], y: P.a < 8 ? [0, i, 0, 0] : [0, i, 0, -i, 0, 0], color: a, width: 3.4 }] }] });
      tl(ctx, 'Switch-node voltage', 104, 16); tl(ctx, 'Current through C_{sup} into the controller ground', 104, g.rows[1].top - 20);
      const need = 2 * P.a; ro.i(i.toFixed(2) + ' A per edge', i >= 0.5 ? 'warn' : 'good'); ro.c(need + ' V/ns'); ro.t(need <= 50 ? 'any type' : need <= 100 ? 'fastest optocouplers, digital' : need <= 300 ? 'digital isolator only' : 'beyond 300 V/ns'); return g;
    },
    live: 6, over({ ctx, g, tau }) { K.cursor(ctx, g, -10 + 170 * tau); },
  });

  // driver selector: rules of the source, one row per driver family
  GD.pick = function (P) {
    const r = [], iso = P.i, V = P.V, a = P.a, low = P.p === 'low';
    const add = (n, x, cm, dl, why) => r.push({ n, x, cm, dl, why });
    add('Low side, not isolated', 'none', '–', '≈ 20 ns', !low ? 'source must be at ground' : iso ? 'no isolation' : '');
    add('Bootstrap half-bridge IC (HVIC)', 'level shift only', '≈ 50 V/ns', '≈ 100 ns', iso ? 'no galvanic isolation' : V > 600 ? 'above 600 V' : a > 20 ? 'above 20 V/ns' : P.d ? 'C_boot never refills' : '');
    add('Charge pump', 'none', '–', 'slow', iso ? 'no galvanic isolation' : V > 100 ? 'above 100 V' : a > 20 ? 'for slow switches' : '');
    add('Optocoupler driver', 'galvanic', '25–100 V/ns', '100–500 ns', 2 * a > 100 ? 'CMTI too low' : '');
    add('Digital isolator driver', 'galvanic', '100–300 V/ns', '20–100 ns', 2 * a > 300 ? 'CMTI too low' : '');
    add('Pulse transformer', 'galvanic', 'high', '≈ 20 ns', P.d ? 'AC coupled' : '');
    r.first = r.findIndex((q) => !q.why); return r;
  };
  SIMS.gdpick = function (host) {
    const P = { p: 'hb', V: 48, a: 10, i: 0, d: 0 }, C = {}, tb = K.h('table', { class: 'tb md' }), out = K.h('div', { class: 'callout' });
    host.classList.add('sim'); host.style.gridTemplateColumns = '360px 1fr'; host.style.gap = '40px';
    const seg = (id, label, options) => (C[id] = K.seg({ label, options, value: P[id], onChange: (v) => { P[id] = v; upd(); } }));
    seg('p', 'Switch position', [['low', 'low side'], ['hb', 'half-bridge']]); seg('V', 'Bus voltage', [[48, '48 V'], [400, '400 V'], [800, '800 V']]);
    C.a = K.slider({ label: 'dv/dt', min: 2, max: 160, step: 1, value: P.a, fmt: vns, onInput: (v) => { P.a = v; upd(); } }); seg('i', 'Safety isolation needed', [[0, 'no'], [1, 'yes']]); seg('d', '100 % duty needed', [[0, 'no'], [1, 'yes']]);
    host.append(K.h('div', { class: 'lab-side', style: { gap: '24px' } }, C.p.el, C.V.el, C.a.el, C.i.el, C.d.el), K.h('div', { class: 'sim-col', style: { gap: '24px', justifyContent: 'center' } }, tb, out));
    function upd() {
      const r = GD.pick(P), w = r[r.first];
      tb.innerHTML = '<tr><th>Driver type</th><th>Isolation</th><th>CMTI</th><th>Delay</th><th>Here</th></tr>' + r.map((q, i) => `<tr class="${i === r.first ? 'hl' : ''}"><td><b>${q.n}</b></td><td>${q.x}</td><td>${q.cm}</td><td>${q.dl}</td><td class="${q.why ? 'r' : 'g'}">${q.why ? '✗ ' + K.shtml(q.why) : i === r.first ? '✓ first choice' : '✓ works'}</td></tr>`).join('');
      out.innerHTML = w ? `First choice: <b>${w.n}</b>` + (r.first > 1 && P.p === 'hb' ? '. The high side also needs a floating supply' : '') : 'No standard family fits: slow the edge down';
    }
    const st = [{ p: 'low', V: 400, a: 30, i: 0, d: 0 }, { p: 'hb', V: 48, a: 10, i: 0, d: 0 }, { p: 'hb', V: 800, a: 8, i: 1, d: 0 }, { p: 'hb', V: 400, a: 80, i: 0, d: 0 }]; upd();
    return { steps: st.length - 1, step(k) { Object.assign(P, st[Math.min(k, st.length - 1)]); for (const i in C) C[i].set(P[i]); upd(); } };
  };

  SIMS.gdrail = (host, cfg) => K.lab(host, {
    side: 300, w: cfg.w, h: cfg.h || 600,
    ctl: [{ id: 'V', label: 'Isolated supply V<sub>s</sub>', min: 16, max: 26, step: 0.5, value: 22, fmt: (v) => v + ' V' }, { id: 'Z', label: 'Zener voltage', min: 3, max: 6, step: 0.1, value: 4.7, fmt: (v) => (+v).toFixed(1) + ' V' }, { id: 'e', label: 'Error of the supply', min: -15, max: 15, step: 1, value: 0, fmt: (v) => mn(v) + ' %' }],
    ro: [{ id: 'p', label: 'On level' }, { id: 'n', label: 'Off level' }], text: 'Shaded: usual levels for SiC.', steps: [{ V: 22, Z: 4.7, e: 0 }, { V: 22, Z: 4.7, e: 0 }, { V: 22, Z: 4.7, e: 0 }, { V: 22, Z: 4.7, e: 15 }, { V: 20, Z: 4.7, e: 0 }],
    draw({ ctx, cv, P, ro }) {
      const x = [-15, 15], a = col('--accent'), b = col('--s1'), Vp = (e) => P.V * (1 + e / 100) - P.Z, up = Vp(P.e), ok = up >= 15 && up <= 20;
      const o = K.plot(ctx, { x: 74, y: 34, w: cv.w - 88, h: cv.h - 98 }, { xlim: [-15, 15], ylim: [-8, 25], xticks: [[-15, '−15 %'], [-10, ''], [-5, ''], [0, '0'], [5, ''], [10, ''], [15, '+15 %']], yticks: [[-5, '−5 V'], [0, '0'], [5, '5 V'], [10, '10 V'], [15, '15 V'], [20, '20 V']], xlabel: 'supply error', title: 'Gate levels against the source', cursor: P.e, bands: [{ y0: 15, y1: 20, color: b + '22' }, { y0: -5, y1: -3, color: b + '22' }], series: [{ x, y: x.map(Vp), color: a, width: 4 }, { x, y: [-P.Z, -P.Z], color: b, width: 4 }] });
      tl(ctx, 'V_+ = V_s − V_Z', cv.w - 26, o.Y(22.6), a, 'right', 19); tl(ctx, 'V_− = −V_Z', cv.w - 26, o.Y(-1.4), b, 'right', 19);
      ro.p('+' + up.toFixed(1) + ' V', ok ? 'good' : 'warn'); ro.n('−' + (+P.Z).toFixed(1) + ' V', P.Z >= 3 && P.Z <= 5 ? 'good' : 'warn');
    },
  });

  SIMS.gdls = (host, cfg) => K.lab(host, {
    side: 330, w: cfg.w, h: cfg.h || 660,
    ctl: [{ id: 'L', label: 'Source inductance L<sub>S</sub>', min: 0.2, max: 13, step: 0.2, value: 0.2, fmt: (v) => (+v).toFixed(1) + ' nH' }, { id: 'k', label: 'Gate return', type: 'seg', options: [[0, 'power source'], [1, 'Kelvin source']], value: 0 }, { id: 'R', label: 'External R<sub>G</sub>', min: 2, max: 25, step: 0.5, value: 10, fmt: ohm }],
    ro: [{ id: 'E', label: 'E<sub>on</sub>' }, { id: 'd', label: 'di/dt' }, { id: 'v', label: 'Largest L<sub>S</sub>·di/dt', wide: 1 }], text: '400 V, 10 A. Dashed: L<sub>S</sub> = 0.2 nH.',
    steps: [{ L: 0.2, k: 0, R: 10 }, { L: 3, k: 0, R: 10 }, { L: 8, k: 0, R: 10 }, { L: 8, k: 1, R: 10 }],
    draw({ ctx, cv, P, ro }) {
      const q = cell({ Rg: P.R, Ls: P.L, kelvin: !!P.k, T: 100 }), z = cell({ Rg: P.R, Ls: 0.2, kelvin: false, T: 100 }), a = col('--accent'), b = col('--s1'), m = col('--muted'), S = (k, c) => [{ x: z.w.t, y: z.w[k], color: m, width: 2, dash: [7, 6], nodot: true }, { x: q.w.t, y: q.w[k], color: c, width: 3.4 }], pw = (u) => u.w.t.map((_, i) => Math.max(0, u.w.vds[i] * u.w.id[i]));
      const g = K.stack(ctx, { x: 104, y: 10, w: cv.w - 118, h: cv.h - 70 }, { xlim: [0, 100], gap: 20, fs: 19, xticks: [0, 20, 40, 60, 80, 100].map((v) => [v, String(v)]), xlabel: 'time (ns)', rows: [
        { lab: 'v_{GS}', ylim: [-0.5, 13], color: b, yticks: [[D.Vth, 'V_{TH}', 1]], s: S('vgs', b) }, { lab: 'v_{DS}', ylim: [-10, 440], yticks: [[400, '400 V']], s: S('vds', col('--ink')) }, { lab: 'i_D', ylim: [-1, 17], color: a, yticks: [[10, '10 A', 1]], s: S('id', a) },
        { lab: 'v·i', ylim: [0, 5200], fill: { x: q.w.t, y: pw(q), color: a + '44' }, s: [{ x: z.w.t, y: pw(z), color: m, width: 2, dash: [7, 6], nodot: true }, { x: q.w.t, y: pw(q), color: a, width: 2.4 }] }] });
      ro.E(q.E.toFixed(0) + ' µJ', q.E > 1.2 * z.E ? 'warn' : 'good'); ro.d(q.didt.toFixed(1) + ' A/ns'); ro.v((P.L * q.didt).toFixed(1) + ' V' + (P.k ? ', outside' : ' against driver')); return g;
    },
    live: 7, over({ ctx, g, tau }) { K.cursor(ctx, g, 100 * tau); },
  });

  // largest dv/dt that keeps the OFF switch off, for every cure
  SIMS.gdcure = (host, cfg) => K.lab(host, {
    side: 330, w: cfg.w, h: cfg.h || 660,
    ctl: [{ id: 'T', label: 'Threshold V<sub>TH</sub>', type: 'seg', options: [[2.5, '2.5 V, 25 °C'], [1.8, '1.8 V, hot']], value: 2.5 }, { id: 'r', label: 'Internal R<sub>G,int</sub>', min: 1, max: 12, step: 0.5, value: 3, fmt: ohm }, { id: 'C', label: 'Extra C<sub>GS</sub>', min: 0, max: 4, step: 0.1, value: 0, fmt: (v) => (+v).toFixed(1) + ' nF' }, { id: 'a', label: 'dv/dt of the design', min: 5, max: 80, step: 1, value: 25, fmt: vns }],
    ro: [{ id: 'n', label: 'Cures that hold here', wide: 1 }], steps: [{ T: 2.5, r: 3, C: 0, a: 25 }, { T: 1.8, r: 3, C: 0, a: 25 }, { T: 1.8, r: 9, C: 0, a: 25 }, { T: 1.8, r: 3, C: 2, a: 25 }],
    draw({ ctx, cv, P, ro }) {
      const S = X.Rsink + P.r, L = [['one 10 Ω resistor, 0 V', 10 + S, 0], ['split, R_{off} = 2.2 Ω, 0 V', 2.2 + S, 0], ['clamp 0.5 Ω, 0 V', X.Rcl + P.r, 0], ['2.2 Ω, −4 V', 2.2 + S, -4], ['clamp and −4 V', X.Rcl + P.r, -4]], x0 = 250, w = cv.w - x0 - 100, mx = 80, g3 = col('--good'), a = col('--accent'), top = 60, dy = (cv.h - 130) / 5, N = []; let n = 0;
      tl(ctx, 'Largest dv/dt that keeps the switch off (V/ns)', cv.w - 8, 22, null, 'right');
      ctx.strokeStyle = col('--grid'); ctx.lineWidth = 1; for (const v of [0, 20, 40, 60, 80]) { const x = x0 + (w * v) / mx; ctx.beginPath(); ctx.moveTo(x, top - 10); ctx.lineTo(x, top + 5 * dy); ctx.stroke(); tl(ctx, String(v), x, top + 5 * dy + 18, col('--muted'), 'center', 18); }
      L.forEach(([t, R, V], i) => { const d = GD.maxdv(R, P.C, P.T - V), ok = d >= P.a, y = top + dy * i + dy * 0.2, ww = (w * Math.min(d, mx)) / mx; if (ok) n++; tl(ctx, t, x0 - 16, y + dy * 0.3, col('--ink'), 'right', 19); ctx.fillStyle = (ok ? g3 : a) + 'cc'; ctx.fillRect(x0, y, ww, dy * 0.6); N.push([d > 999 ? 'no limit' : d > mx ? '> 80' : d.toFixed(0), x0 + ww + 10, y + dy * 0.3, ok ? g3 : a]); });
      const x = x0 + (w * P.a) / mx; ctx.strokeStyle = col('--ink'); ctx.lineWidth = 2.4; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(x, top - 10); ctx.lineTo(x, top + 5 * dy); ctx.stroke(); ctx.setLineDash([]); for (const [t, x, y, c] of N) { ctx.font = F(22); ctx.fillStyle = col('--paper'); ctx.fillRect(x - 4, y - 15, ctx.measureText(t).width + 8, 30); tl(ctx, t, x, y, c, 'left', 22); } ro.n(n + ' of 5', n >= 2 ? 'good' : 'warn');
    },
  });

  // dead time: half-bridge and gate signals together
  const SD = { si: ['Si', 1.0], sic: ['SiC', 4.0], gan: ['GaN', 2.5] };
  SIMS.gddead = (host, cfg) => {
    host.classList.add('sim'); host.style.gridTemplateColumns = '400px 1fr'; host.style.gap = '34px';
    const c = CIRC.draw('gdhb', { state: 'dt' }), cap = K.h('div', { style: { font: '700 25px ' + K.font, textAlign: 'center', color: 'var(--accent)' } }), box = K.h('div'); host.append(K.h('div', { class: 'sim-col' }, c.el, cap), box); let now = '';
    const N = { H: 'S_H on', dt: 'dead time: reverse conduction', L: 'S_L on', st: 'both on' }, set = (s) => { if (s === now) return; now = s; c.set(s); cap.innerHTML = K.shtml(N[s]); };
    return K.lab(box, {
      side: 320, w: 684, h: cfg.h || 640,
      ctl: [{ id: 'd', label: 'Switch', type: 'seg', options: [['si', 'Si'], ['sic', 'SiC'], ['gan', 'GaN']], value: 'sic' }, { id: 't', label: 'Dead time t<sub>d</sub>', min: 5, max: 500, step: 5, value: 100, fmt: (v) => v + ' ns' }, { id: 'o', label: 'Slowest turn-off', min: 5, max: 250, step: 5, value: 60, fmt: (v) => v + ' ns' }, { id: 'm', label: 'Delay mismatch', min: 0, max: 50, step: 1, value: 10, fmt: (v) => v + ' ns' }],
      ro: [{ id: 'g', label: 'Margin' }, { id: 'v', label: 'Voltage error' }, { id: 'p', label: 'Dead-time loss', wide: 1 }], steps: [{ d: 'sic', t: 100, o: 60, m: 10 }, { d: 'sic', t: 40, o: 60, m: 10 }, { d: 'sic', t: 500, o: 60, m: 10 }, { d: 'gan', t: 15, o: 10, m: 3 }],
      draw({ ctx, cv, P, ro }) {
        const ton = Math.min(10, P.o), mg = P.t + ton - P.o - P.m, U = Math.max(P.t, P.o + P.m), T1 = U * 0.5, T2 = T1 + U * 2.6, W = T2 + U * 2.2, a = col('--accent'), b = col('--s1'), g3 = col('--s3'), m = col('--muted');
        const hOff = T1 + P.o + P.m, lOn = T1 + P.t + ton, lOff = T2 + P.o + P.m, hOn = T2 + P.t + ton, st = mg < 0, sq = (e, v0) => { const x = [0], y = [v0]; let v = v0; for (const t of e) { x.push(t); v = 1 - v; y.push(v); } x.push(W); y.push(v); return { x, y, step: true }; };
        const ev = [[0, 'H'], [st ? lOn : hOff, st ? 'st' : 'dt'], [st ? hOff : lOn, 'L'], [st ? hOn : lOff, st ? 'st' : 'dt'], [st ? lOff : hOn, 'H']], y = { H: 1, st: 0.5, L: 0, dt: -0.14 };
        const g = K.stack(ctx, { x: 116, y: 34, w: cv.w - 130, h: cv.h - 96 }, { xlim: [0, W], gap: 46, fs: 19, xticks: [[T1, ''], [T1 + P.t, ''], [T2, ''], [T2 + P.t, '']], bands: [[1, 2], [3, 4]].map(([i, j]) => ({ x0: ev[i][0], x1: ev[j][0], color: st ? a + '44' : g3 + '22' })), rows: [
          { ylim: [0, 1.25], yticks: [[1, 'on'], [0, 'off']], s: [Object.assign(sq([T1, T2 + P.t], 1), { color: m, width: 2, dash: [6, 5], nodot: true }), Object.assign(sq([hOff, hOn], 1), { color: a, width: 3.6 })] },
          { ylim: [0, 1.25], yticks: [[1, 'on'], [0, 'off']], s: [Object.assign(sq([T1 + P.t, T2], 0), { color: m, width: 2, dash: [6, 5], nodot: true }), Object.assign(sq([lOn, lOff], 0), { color: b, width: 3.6 })] },
          { ylim: [-0.3, 1.2], h: 1.3, yticks: [[1, 'V_{bus}'], [0, '0'], [-0.18, '−V_{SD}']], s: [{ step: true, x: ev.map((e) => e[0]).concat([W]), y: ev.map((e) => y[e[1]]).concat([1]), width: 3.6 }] }] });
        tl(ctx, 'S_H: command (dashed) and channel', 116, 16, a, 'left', 19); tl(ctx, 'S_L: command (dashed) and channel', 116, g.rows[1].top - 16, b, 'left', 19); tl(ctx, 'v_{SW}, −V_{SD} not to scale', 116, g.rows[2].top - 16, col('--ink'), 'left', 19);
        K.dim(ctx, g.X(T1), g.X(T1 + P.t), cv.h - 40, '', col('--ink')); tl(ctx, 't_d = ' + P.t + ' ns', g.X(T1 + P.t) + 14, cv.h - 40);
        ro.g(mn(mg.toFixed(0)) + ' ns', st ? 'warn' : 'good'); ro.v(st ? '–' : (P.t * 20e3 * 600 * 1e-9).toFixed(1) + ' V'); const pl = 2 * P.t * 1e-9 * 20e3 * SD[P.d][1] * 10; ro.p(st ? 'shoot-through' : (pl < 1 ? (pl * 1e3).toFixed(0) + ' mW' : pl.toFixed(1) + ' W') + ' at V<sub>SD</sub> = ' + SD[P.d][1].toFixed(1) + ' V');
        if (K.calm) set(ev[1][1]); return Object.assign(g, { ev, W });
      },
      live: 9, over({ ctx, g, tau }) { const x = g.W * tau; let s = 'H'; for (const e of g.ev) if (x >= e[0]) s = e[1]; set(s); K.cursor(ctx, g, x); },
    });
  };

  // turning off a large current: normal, soft, two-stage (active gate driver), drain-gate clamp
  SIMS.gdsoft = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 640,
    ctl: [{ id: 'm', label: 'Turn-off', type: 'seg', options: [['n', '2 Ω'], ['s', '22 Ω'], ['t', '2 → 30 Ω'], ['c', 'clamp']], value: 'n' }, { id: 'I', label: 'Current to switch off', min: 10, max: 60, step: 5, value: 10, fmt: (v) => v + ' A' }, { id: 'L', label: 'Power-loop inductance', min: 5, max: 80, step: 5, value: 30, fmt: nH }],
    ro: [{ id: 'v', label: 'Peak v<sub>DS</sub>' }, { id: 'm', label: 'Margin to 650 V' }, { id: 'E', label: 'E<sub>off</sub>' }, { id: 'd', label: 'Largest di/dt' }], text: '400 V bus, 650 V silicon switch. Dashed: plain 2 Ω turn-off.',
    steps: [{ m: 'n', I: 10, L: 30 }, { m: 'n', I: 50, L: 30 }, { m: 's', I: 50, L: 30 }, { m: 't', I: 50, L: 30 }, { m: 'c', I: 50, L: 30 }, { m: 't', I: 10, L: 30 }],
    draw({ ctx, cv, P, ro }) {
      const O = { n: { Rg: 2 }, s: { Rg: 22 }, t: { Rg: 2, R2: 30 }, c: { Rg: 2, tvs: 520 } }, run = (m) => cell(Object.assign({ edge: 'off', I: P.I, Ll: P.L, T: 160 }, O[m])), q = run(P.m), z = run('n'), a = col('--accent'), b = col('--s1'), mu = col('--muted'), bad = q.vpk > 650, S = (k, c) => [{ x: z.w.t, y: z.w[k], color: mu, width: 2, dash: [7, 6], nodot: true }, { x: q.w.t, y: q.w[k], color: c, width: 3.6 }];
      const g = K.stack(ctx, { x: 116, y: 10, w: cv.w - 130, h: cv.h - 70 }, { xlim: [0, 160], gap: 24, fs: 19, xticks: [0, 20, 40, 60, 80, 100, 120, 140, 160].map((v) => [v, String(v)]), xlabel: 'time (ns)', rows: [
        { lab: 'v_{GS}', h: 0.8, ylim: [-3, 13], color: b, yticks: [[0, '0']], s: S('vgs', b) }, { lab: 'v_{DS}', h: 1.7, ylim: [-20, 860], yticks: [[400, '400 V', 1], [650, '650 V', 1]], s: S('vds', bad ? a : col('--ink')) }, { lab: 'i_D', h: 1.1, ylim: [-16, 64], color: a, yticks: [[P.I, P.I + ' A', 1]], s: S('id', a) }] });
      tl(ctx, 'rating of the switch', cv.w - 26, g.rows[1].Y(650) - 14, a, 'right', 18);
      ro.v(q.vpk.toFixed(0) + ' V', bad ? 'warn' : 'good'); ro.m(mn((650 - q.vpk).toFixed(0)) + ' V', bad ? 'warn' : 'good'); ro.E(q.E < 10 ? q.E.toFixed(1) + ' µJ' : q.E.toFixed(0) + ' µJ'); ro.d(q.didt.toFixed(1) + ' A/ns'); return g;
    },
    live: 7, over({ ctx, g, tau }) { K.cursor(ctx, g, 160 * tau); },
  });

  // gate-voltage windows (data chart: absolute limits, usual levels, threshold)
  const WIN = [['Si MOSFET', [-20, 20], [0, 0], [10, 12], [3, 4]], ['IGBT', [-20, 20], [-15, -8], [15, 15], [5, 6]], ['SiC MOSFET', [-8, 19], [-4, -4], [15, 15], [1.8, 2.5]], ['GaN, e-mode', [-10, 7], [-3, 0], [6, 6], [1.3, 1.3]]];
  SIMS.gdwin = function (host, cfg) {
    const cv = K.canvas(1472, cfg.h || 360); let k = 0; host.append(cv.el);
    function paint() {
      const { ctx } = cv, x0 = 190, w = cv.w - x0 - 30, X = (v) => x0 + (w * (v + 22)) / 44, top = 40, dy = (cv.h - 84) / 4, a = col('--accent'), b = col('--s1'); cv.clear();
      ctx.lineWidth = 1; for (let v = -20; v <= 20; v += 5) { ctx.strokeStyle = v ? col('--grid') : col('--line'); ctx.beginPath(); ctx.moveTo(X(v), top); ctx.lineTo(X(v), top + 4 * dy); ctx.stroke(); tl(ctx, mn(v) + (v === 20 ? ' V' : ''), X(v), top + 4 * dy + 18, col('--muted'), 'center', 18); }
      const leg = [['allowed v_{GS}', b + '2e'], ['usual off and on level', b], ['threshold V_{TH}', a]]; let lx = x0; for (const [t, c] of leg) { ctx.fillStyle = c; ctx.fillRect(lx, 8, 22, 18); tl(ctx, t, lx + 30, 18, col('--ink2'), 'left', 19); lx += 280; }
      WIN.forEach(([n, lim, off, on, th], i) => { const y = top + dy * i + 8, h = dy - 16, hot = !k || k === i + 1; ctx.globalAlpha = hot ? 1 : 0.28; tl(ctx, n, x0 - 18, y + h / 2, col('--ink'), 'right', 22); ctx.fillStyle = b + '2e'; ctx.fillRect(X(lim[0]), y, X(lim[1]) - X(lim[0]), h); ctx.fillStyle = b; for (const q of [off, on]) ctx.fillRect(X(q[0]) - 4, y, X(q[1]) - X(q[0]) + 8, h); ctx.fillStyle = a; ctx.fillRect(X(th[0]) - 3, y, X(th[1]) - X(th[0]) + 6, h); tl(ctx, mn(lim[0]) + ' V', X(lim[0]) + 8, y + h / 2, col('--muted'), 'left', 17); if (lim[1] > on[1] + 2.5) tl(ctx, '+' + lim[1] + ' V', X(lim[1]) - 8, y + h / 2, col('--muted'), 'right', 17); else tl(ctx, '+' + lim[1] + ' V', X(lim[1]) + 10, y + h / 2, col('--accent'), 'left', 19); ctx.globalAlpha = 1; });
    }
    K.onTheme(paint); paint(); return { steps: 4, step(q) { k = q; paint(); host.closest('.slide').querySelectorAll('table.tb tr').forEach((r) => [...r.children].forEach((c, j) => { c.style.opacity = j && k && j !== k ? 0.35 : 1; })); } };
  };

  // layout sketch: two boards, one topic per click
  SIMS.gdpcb = function (host) {
    const s = K.s, svg = s('svg', { class: 'sch', viewBox: '0 0 1472 640', role: 'img', 'aria-label': 'Sketch of two half-bridge layouts' }), G = []; host.style.height = '100%'; host.append(svg);
    const T = (x, y, t, c, an) => K.stext({ class: c || 'lbl', x, y, 'text-anchor': an || 'middle' }, t), R = (x, y, w, h, st) => s('rect', { x, y, width: w, height: h, rx: 4, style: st });
    const cu = 'fill:#d97706;fill-opacity:.2;stroke:none', body = 'fill:var(--panel);stroke:var(--ink2);stroke-width:2.4';
    const board = (x0, good) => {
      const g = s('g', { transform: `translate(${x0},0)` }), dx = good ? 285 : 60, cx = good ? 545 : 625; svg.append(g);
      g.append(T(0, 26, good ? 'Recommended' : 'Typical first layout', 'rail', 'start'), R(0, 44, 706, 556, 'fill:none;stroke:var(--line);stroke-width:2'));
      const sw = s('g', {}, R(good ? 412 : 30, good ? 296 : 236, good ? 96 : 510, good ? 48 : 168, cu)); g.append(sw);
      // power copper, devices, drivers, capacitor
      for (const [y, n] of [[110, 'Q_H'], [410, 'Q_L']]) g.append(R(405, y, 110, 130, body), T(434, y + 28, n), R(dx, y + 30, 74, 70, body), T(dx + 37, y + 71, 'driver', 'capv'));
      g.append(R(cx, 250, good ? 34 : 56, 140, body), T(cx + (good ? 48 : -8), 326, good ? 'ceramics' : 'DC link', 'capv', good ? 'start' : 'end'));
      const gl = s('g'), pl = s('g'), kl = s('g'), P = (pts, c, arrow) => { const o = s('g', {}, s('polyline', { class: 'flow-glow' + c, points: K.pts(pts) }), s('polyline', { class: 'flow' + c, points: K.pts(pts) })); return o; };
      for (const y of [110, 410]) { const a = [[dx + 74, y + 48], [405, y + 48]], r = good ? [[405, y + 64], [dx + 74, y + 64]] : [[405, y + 118], [dx + 37, y + 118], [dx + 37, y + 100]]; g.append(s('polyline', { class: 'wire', points: K.pts(a) }), s('polyline', { class: 'wire', points: K.pts(r), 'stroke-dasharray': good ? '7 5' : null })); gl.append(P(a, ' f2'), P(r, ' f2')); }
      gl.append(T(dx + (good ? -14 : 190), good ? 180 : 214, good ? '≈ 5 nH' : '≈ 60 nH', 'vout', good ? 'end' : 'middle'));
      const xr = cx + (good ? 17 : 28); const lp = [[xr, 250], [xr, 76], [460, 76], [460, 570], [xr, 570], [xr, 390]]; g.append(s('polyline', { class: 'wire', points: K.pts([[xr, 250], [xr, 76], [460, 76], [460, 110]]) }), s('polyline', { class: 'wire', points: K.pts([[460, 240], [460, 410]]) }), s('polyline', { class: 'wire', points: K.pts([[460, 540], [460, 570], [xr, 570], [xr, 390]]) })); pl.append(P(lp, ''), T(good ? 640 : 570, good ? 160 : 150, good ? '≈ 6 nH' : '≈ 80 nH', 'vout'));
      sw._lab = T(good ? 400 : 230, 327, good ? 'small, away from the drivers' : 'switch node under the drivers', 'lbl', good ? 'end' : 'middle'); const sl = s('g', {}, R(good ? 412 : 30, good ? 296 : 236, good ? 96 : 510, good ? 48 : 168, 'fill:#d97706;fill-opacity:.55;stroke:none'), sw._lab);
      for (const y of [110, 410]) { const q = good ? [[405, y + 64]] : [[405, y + 118]]; for (const [x, yy] of q) kl.append(s('circle', { cx: x, cy: yy, r: 13, style: 'fill:none;stroke:var(--accent);stroke-width:5' })); kl.append(T(390, y + (good ? 122 : 150), good ? 'K pin' : 'power source', 'vtxt', 'end')); }
      g.append(gl, pl, sl, kl); G.push([gl, pl, sl, kl]);
    };
    board(0, false); board(766, true); svg.append(T(736, 630, 'Sketch, not to scale. Inductance values from the source', 'capv'));
    return { steps: 4, step(k) { for (const b of G) b.forEach((e, i) => { e.style.display = k === i + 1 ? '' : 'none'; }); } };
  };

  // probe artefact
  SIMS.gdprobe = (host, cfg) => K.lab(host, {
    side: 270, w: cfg.w, h: cfg.h || 560,
    ctl: [{ id: 'l', label: 'Ground lead', min: 5, max: 200, step: 5, value: 150, fmt: (v) => v + ' mm' }], ro: [{ id: 'f', label: 'False ringing at', wide: 1 }, { id: 'e', label: 'Largest error', wide: 1 }], steps: [{ l: 150 }, { l: 5 }],
    draw({ ctx, cv, P, ro }) {
      const q = GD.probe(P.l, 15, 4), a = col('--accent'), k = col('--ink'); let e = 0; q.y.forEach((v, i) => { e = Math.max(e, Math.abs(v - q.x[i])); });
      const g = K.plot(ctx, { x: 60, y: 34, w: cv.w - 74, h: cv.h - 98 }, { xlim: [0, 60], ylim: [0, 20], xticks: [0, 20, 40, 60], yticks: [[0, '0'], [5, '5 V'], [10, '10 V'], [15, '15 V'], [20, '20 V']], xlabel: 'time (ns)', legend: [['at the die', k], ['on the scope', a]], series: [{ x: q.t, y: q.x, color: k, width: 3.4 }, { x: q.t, y: q.y, color: a, width: 3.4 }] });
      ro.f(q.f.toFixed(0) + ' MHz'); ro.e(e.toFixed(1) + ' V', e > 2 ? 'warn' : 'good'); return g;
    },
  });

  SYMBOLS.gddesign = { c: 'gdfull', items: [
    { st: 'ron', s: 'R<sub>on</sub>', n: 'from dv/dt = 25 V/ns.', d: 'I<sub>G</sub> = 42.5 pF · 25 V/ns = 1.06 A. (15 − 7 V)/1.06 A − 4.5 Ω = 3.0 Ω.', v: '3.3 Ω, peak 15 V/7.8 Ω = 1.9 A' },
    { st: 'roff', s: 'R<sub>off</sub>', n: 'from 30 V/ns.', d: '7 V/1.28 A − 3.8 Ω = 1.7 Ω. Overshoot 10 nH · 4.8 A/ns = 48 V.', v: '2.2 Ω, 27 V/ns, peak 448 V' },
    { st: 'lg', s: 'L<sub>G</sub>', n: 'from damping, ζ = 1.', d: 'Turn-off is the worst case: 1 nF · (6 Ω)²/4.', v: '≤ 9 nH: driver within 10 mm, return underneath' },
    { st: 'cb', s: 'C<sub>boot</sub>', n: 'from 0.5 V droop.', d: '(46 nC + 2 mA · 9 µs)/0.5 V = 128 nF.', v: '220 nF X7R, 180 nF left at 15 V' },
    { st: 'rb', s: 'R<sub>boot</sub>', n: 'from the shortest off-time.', d: '3R<sub>boot</sub>C<sub>boot</sub> ≤ 1 µs. Inrush 13.7 V/1.5 Ω = 9 A.', v: '1.5 Ω, pulse-rated' },
    { st: 'db', s: 'D<sub>boot</sub>', n: 'blocks the bus.', d: '1.5 · 400 V = 600 V. Average 64 nC · 100 kHz = 6.4 mA.', v: '650 V SiC Schottky, no recovery' },
    { st: 'hold', s: 'Hold-off', n: 'check at 0 V.', d: '25 V/ns lifts the OFF gate to 5.9 V, above V<sub>TH</sub> = 2.5 V.', v: 'Fails: use −4 V and a Miller clamp' }] };
})();
