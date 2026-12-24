/* Active-clamp flyback and forward: circuits, waveforms and labs. SI units.
   Illustrative converter (not a product): Vin = 150 V, Vo = 20 V, N = Np/Ns = 6 → NVo = 120 V, 65 W, 150 kHz, Lm = 150 µH, Lk = 3 µH, Csw = 150 pF.
   Csw lumps everything at the switch node: Coss of both primary switches, the winding and the reflected rectifier capacitance. */
(function () {
  'use strict';
  const PI = Math.PI, col = (n) => K.css(n);
  const B0 = { Vin: 150, NVo: 120, N: 6, P: 65, fs: 150e3, Lm: 150e-6, Lk: 3e-6, Csw: 150e-12, Ccl: 220e-9, td1: 120e-9, td2: 250e-9, R: 0.15, type: 'active' };

  /* Switched model of the flyback with leakage. States: ik (Lk), im (Lm), vs (switch node), vc (clamp capacitor, + at the switch node side).
     The output is a stiff source NVo; the secondary conducts while im > ik. Peak-current control with slope compensation, trimmed to the power P.
     type: 'active' (complementary clamp switch), 'rcd' (clamp at a fixed Vcl through a diode), 'none'. No damping in 'active' except R in the switches. */
  function acf(q, cycles) {
    const p = Object.assign({}, B0, q), T = 1 / p.fs, dt = Math.min(2e-9, T / 3300), n = Math.round(T / dt), Ls = p.Lm + p.Lk, act = p.type === 'active', rcd = p.type === 'rcd', cl = act || rcd;
    const D0 = p.NVo / (p.NVo + p.Vin), Rr = act ? 0 : 0.1 * Math.sqrt(p.Lk / p.Csw), Rm = act ? 0 : 0.12 * Math.sqrt(Ls / p.Csw), mc = (0.6 * p.NVo) / p.Lm, dI = (p.Vin * D0 * T) / p.Lm, Ia = p.P / (p.Vin * D0);
    let im = Ia - dI / 2, ik = im, vs = 0, vc = act ? p.NVo : p.Vcl || 1e9, Ic = Ia + dI / 2 + mc * D0 * T, sec = false, o = null, Pav = 0, toff = 0;
    const NC = cycles || 60;
    for (let c = 0; c < NC; c++) {
      const last = c === NC - 1; let e = 0, ecl = 0; toff = -1;
      if (last) o = { t: [], vs: [], ik: [], im: [], ic: [], is: [], vc: [], st: [], vres: vs };
      for (let i = 0; i < n; i++) {
        const t = i * dt; let main = toff < 0; if (main && t > 80e-9 && (ik >= Ic - mc * t || t > 0.8 * T)) { toff = t; main = false; }
        const aux = act && !main && t > toff + p.td1 && t < T - p.td2, top = p.Vin + vc; let st, va, ic = 0;
        if (main || (vs <= 0 && ik < 0)) { st = main ? 0 : 3; vs = 0; va = p.Vin - p.R * ik; }
        else if (aux || (cl && vs >= top && ik > 0)) { st = aux ? 1 : 4; ic = ik; if (act) vc += (ic * dt) / p.Ccl; vs = p.Vin + vc + p.R * ik; va = p.Vin - vs; ecl += ic * vc * dt; }
        else { st = 2; vs += (ik * dt) / p.Csw; if (vs < 0) vs = 0; else if (cl && vs > top) vs = top; va = p.Vin - vs - (sec ? Rr : Rm) * ik; }
        if (last) { o.t.push(t); o.vs.push(vs); o.ik.push(ik); o.im.push(im); o.ic.push(ic); o.is.push(sec ? p.N * (im - ik) : 0); o.vc.push(vc); o.st.push(st); }
        if (!sec && (va * p.Lm) / Ls < -p.NVo) sec = true;
        if (sec) { ik += ((va + p.NVo) / p.Lk) * dt; im -= (p.NVo / p.Lm) * dt; e += p.NVo * (im - ik) * dt; if (ik >= im) { sec = false; ik = im = (p.Lk * ik + p.Lm * im) / Ls; } }
        else { im += (va / Ls) * dt; ik = im; }
      }
      Pav = e * p.fs; if (last) o.Pcl = ecl * p.fs; else Ic = Math.max(0.05, Ic + (0.3 * (p.P - Pav)) / (p.Vin * D0));
    }
    const mx = (a) => a.reduce((x, y) => (y > x ? y : x), -1e9), mn = (a) => a.reduce((x, y) => (y < x ? y : x), 1e9);
    o.p = p; o.T = T; o.P = Pav; o.toff = toff; o.Ipk = o.ik[Math.round(toff / dt)]; o.vend = vs; o.dt = dt; o.pk = mx(o.vs); o.vcmax = mx(o.vc); o.vcmin = mn(o.vc); o.imv = mn(o.im); return o;
  }
  // the last period, repeated over [a, b] and shifted so that the turn-off of the main switch is at t = 0
  function roll(o, a, b) {
    const n = o.t.length, r = { t: [], vs: [], ik: [], im: [], ic: [], is: [], vc: [] }, j0 = Math.round(o.toff / o.dt);
    for (let j = Math.round(a / o.dt); j <= Math.round(b / o.dt); j++) { const i = (((j + j0) % n) + n) % n; r.t.push(j * o.dt); for (const k of ['vs', 'ik', 'im', 'ic', 'is', 'vc']) r[k].push(o[k][i]); }
    return r;
  }
  // main-switch turn-off with a constant magnetizing current; Vcl undefined: no clamp
  function spike(p) {
    const Z = Math.sqrt(p.Lk / p.Csw), R = 2 * (p.z == null ? 0.05 : p.z) * Z, dt = 0.5e-9, o = { t: [], v: [], i: [], Z, q: 0 }; let v = 0, i = p.Ipk, sec = false;
    for (let t = 0; t <= p.T; t += dt) {
      o.t.push(t); o.v.push(v); o.i.push(i); const cl = p.Vcl && v >= p.Vin + p.Vcl && i > 0; if (cl) { v = p.Vin + p.Vcl; o.q += i * dt; } else v += (i * dt) / p.Csw;
      if (!sec && v > p.Vin + p.NVo) sec = true; if (sec) i += ((p.Vin + p.NVo - v - (cl ? 0 : R * i)) / p.Lk) * dt;
    }
    o.pk = o.v.reduce((a, b) => (b > a ? b : a), 0); return o;
  }
  /* node transition after the clamp switch turns off with ik = −I. src 'Lk': the secondary still conducts, only Lk drives the node.
     'Lm': the secondary is off, Lm + Lk drive the node. */
  function swing(p) {
    const lk = p.src === 'Lk', L = lk ? p.Lk : p.Lm + p.Lk, Vx = lk ? p.Vin + p.NVo : p.Vin, V0 = p.Vin + p.NVo, dt = p.T / 2400, o = { t: [], v: [], i: [], L, Vx, dt }; let v = V0, i = -p.I, t1 = null, t2 = null;
    for (let t = 0; t <= p.T; t += dt) { o.t.push(t); o.v.push(v); o.i.push(i); i += ((Vx - v) / L) * dt; v += (i * dt) / p.C; if (v <= 0 && i < 0) { v = 0; if (t1 == null) t1 = t; } if (t1 != null && t2 == null && i >= 0) t2 = t; if (v > V0) v = V0; }
    o.need = lk ? 0.5 * p.C * V0 * V0 : Math.max(0, 0.5 * p.C * (p.Vin * p.Vin - p.NVo * p.NVo)); o.have = 0.5 * L * p.I * p.I; o.ok = t1 != null; o.t1 = t1; o.t2 = t2; return o;
  }
  const SYMBOLS = (window.SYMBOLS = window.SYMBOLS || {}); window.ACF = { acf, roll, spike, swing, B0 };

  // ---------- circuits ----------
  const sec = [['d', 'D', 590, 130, { rot: 90, len: 80 }], ['C', 'C_o', 680, 190, { len: 120, side: 'left' }], ['R', 'R', 750, 190, { len: 120, lab: 'R' }]];
  const secW = [['Ts.a', 'D.b'], ['D.a', [750, 130]], ['Ts.b', [750, 250]]];
  CIRCS.fb = {
    title: 'Flyback converter', vb: '10 50 620 360',
    parts: [['V', 'V_in', 60, 230, { pol: 1 }], ['xf', 'T', 268, 190, { len: 120, dot: ['a', 'b'], lab: 'N : 1' }], ['sw', 'S', 240, 325, { len: 110 }], ['d', 'D', 370, 130, { rot: 90, len: 80 }], ['C', 'C_o', 470, 190, { len: 120, side: 'left' }], ['R', 'R', 560, 190, { len: 120 }]],
    wires: [['V_in.a', [60, 90], [240, 90], 'Tp.a'], ['Tp.b', 'S.a'], ['S.b', [240, 390], [60, 390], 'V_in.b'], ['Ts.a', 'D.b'], ['D.a', [560, 130]], ['Ts.b', [560, 250]]], dots: [[470, 130], [470, 250]],
    states: {
      on: { on: ['S'], flow: [['V_in', [60, 90], [240, 90], 'Tp', 'S', [240, 390], [60, 390], 'V_in.b'], { p: ['C_o', [470, 130], [560, 130], 'R', [560, 250], [470, 250]], c: 2 }] },
      off: { flow: [{ p: ['Ts.b', 'Ts', [296, 130], 'D', [560, 130], 'R', [560, 250], [296, 250]], c: 2 }] },
    },
  };
  CIRCS.acf = {
    title: 'Active-clamp flyback, high-side clamp', vb: '0 15 850 440',
    parts: [['V', 'V_in', 45, 235, { pol: 1 }], ['C', 'C_cl', 190, 95, { len: 90, side: 'left' }], ['sw', 'Q_H', 190, 190, { len: 100 }], ['L', 'L_k', 330, 85, { len: 90, turns: 3 }], ['L', 'L_m', 330, 190, { len: 120, side: 'left' }],
      ['xf', 'T', 458, 190, { len: 120, dot: ['a', 'b'], lab: 'N : 1' }], ['sw', 'Q_L', 330, 340], ['C', 'C_sw', 425, 340, { len: 120 }]].concat(sec),
    wires: [['V_in.a', [45, 40], [330, 40], 'L_k.a'], [[190, 40], 'C_cl.a'], ['C_cl.b', 'Q_H.a'], ['Q_H.b', [190, 250], [430, 250], 'Tp.b'], ['L_k.b', 'L_m.a'], [[330, 130], 'Tp.a'], ['L_m.b', 'Q_L.a'], ['Q_L.b', [330, 430], [45, 430], 'V_in.b'], [[330, 268], [425, 268], 'C_sw.a'], ['C_sw.b', [425, 430], [330, 430]]].concat(secW),
    dots: [[190, 40], [330, 130], [330, 250], [330, 268], [330, 430], [680, 130], [680, 250]], labels: [[222, 82, '−', {}], [222, 122, '+', {}], [316, 276, 'v_{sw}', { an: 'end' }]], states: {},
  };
  const up = ['V_in', [45, 40], [330, 40], 'L_k', 'L_m', [330, 250]], so = { p: ['Ts.b', 'Ts', 'D', [750, 130], 'R', [750, 250], [486, 250]], c: 2 }, trf = { p: [[330, 130], 'L_m', [330, 250], [430, 250], 'Tp', [430, 130], [330, 130]], c: 2 };
  // Lm carries im. The part im − ik circulates through Tp and appears on the secondary (blue); ik is orange.
  Object.assign(CIRCS.acf.states, {
    1: { on: ['Q_L'], flow: [up.concat(['Q_L', [330, 430], [45, 430], 'V_in.b'])] },
    2: { flow: [up.concat([[330, 268], [425, 268], 'C_sw', [425, 430], [45, 430], 'V_in.b'])] },
    3: { flow: [{ p: ['L_k', 'L_m', [330, 250], [190, 250], 'Q_H:d', 'C_cl', [190, 40], [330, 40]] }] },
    4: { on: ['Q_H'], flow: [{ p: ['L_k', 'L_m', [330, 250], [190, 250], 'Q_H', 'C_cl', [190, 40], [330, 40]] }, trf, so] },
    5: { on: ['Q_H'], flow: [{ p: [[330, 40], [190, 40], 'C_cl', 'Q_H', [190, 250], [430, 250], 'Tp', [430, 130], [330, 130], 'L_k'] }, trf, so] },
    6: { on: ['Q_H'], flow: [{ p: [[330, 40], [190, 40], 'C_cl', 'Q_H', [190, 250], [330, 250], 'L_m', 'L_k'] }] },
    7: { flow: [{ p: ['C_sw', [425, 268], [330, 268], 'L_m', 'L_k', [330, 40], [45, 40], 'V_in', [45, 430], [425, 430]] }] },
    8: { on: ['Q_L'], flow: [{ p: ['Q_L', 'L_m', 'L_k', [330, 40], [45, 40], 'V_in', [45, 430], [330, 430]] }] },
  });
  CIRCS.fbrcd = {
    title: 'Flyback with RCD snubber', vb: '0 15 850 440',
    parts: [['V', 'V_in', 45, 235, { pol: 1 }], ['R', 'R_cl', 140, 100, { len: 120, side: 'left' }], ['C', 'C_cl', 220, 100, { len: 120 }], ['d', 'D_cl', 220, 205, { len: 90, side: 'left' }]].concat(CIRCS.acf.parts.slice(3)),
    wires: [['V_in.a', [45, 40], [330, 40], 'L_k.a'], [[140, 40], 'R_cl.a'], [[220, 40], 'C_cl.a'], ['R_cl.b', [220, 160], 'D_cl.a'], ['D_cl.b', [430, 250], 'Tp.b']].concat(CIRCS.acf.wires.slice(4)),
    dots: [[140, 40], [220, 40], [220, 160]].concat(CIRCS.acf.dots.slice(1)), labels: [],
    states: {
      a: { flow: [{ p: ['L_k', 'L_m', [330, 250], [220, 250], 'D_cl', 'C_cl', [220, 40], [330, 40]] }, trf, so] },
      b: { flow: [{ p: ['C_cl', [220, 160], [140, 160], 'R_cl', [140, 40], [220, 40]] }, trf, so] },
      n: { flow: [up.concat([[330, 268], [425, 268], 'C_sw', [425, 430], [45, 430], 'V_in.b'])] },
    },
  };
  // high side and low side, primary only
  const T1 = [['V', 'V_in', 45, 235, { pol: 1 }], ['L', 'T', 330, 120, { len: 120, turns: 5 }], ['sw', 'Q_1', 330, 340]];
  CIRCS.clhs = {
    title: 'High-side clamp', vb: '0 15 440 440', parts: T1.concat([['C', 'C_cl', 190, 100, { len: 120, side: 'left' }], ['sw', 'Q_2', 190, 205, { len: 90 }]]),
    wires: [['V_in.a', [45, 40], [330, 40], 'T.a'], [[190, 40], 'C_cl.a'], ['C_cl.b', 'Q_2.a'], ['Q_2.b', [330, 250]], ['T.b', 'Q_1.a'], ['Q_1.b', [330, 430], [45, 430], 'V_in.b']], dots: [[190, 40], [330, 250]], labels: [[222, 86, '−', {}], [222, 128, '+', {}]],
    states: { p: { flow: [['T', [330, 250], [190, 250], 'Q_2:d', 'C_cl', [190, 40], [330, 40]]] } },
  };
  CIRCS.clls = {
    title: 'Low-side clamp with a P-channel switch', vb: '0 15 440 440', parts: T1.concat([['C', 'C_cl', 245, 220, { rot: -90, len: 90 }], ['sw', 'Q_2', 160, 340, { rot: 180, lab: '' }]]),
    wires: [['V_in.a', [45, 40], [330, 40], 'T.a'], ['T.b', 'Q_1.a'], ['Q_1.b', [330, 430], [45, 430], 'V_in.b'], ['C_cl.b', [330, 220]], ['C_cl.a', [160, 220], 'Q_2.b'], ['Q_2.a', [160, 430]]], dots: [[330, 220], [160, 430]], labels: [[222, 254, '−', {}], [268, 254, '+', {}], [206, 322, 'Q_2 (P)', { an: 'start' }]],
    states: { p: { flow: [['V_in', [45, 40], [330, 40], 'T', [330, 220], 'C_cl', [160, 220], 'Q_2:d', [160, 430], [45, 430], 'V_in.b']] } },
  };
  /* turn a switch of a drawn circuit into a P-channel MOSFET: terminal a is the source, the body is tied to it, the arrow points away from the channel */
  function pch(host, name, id) {
    const i = CIRCS[name].parts.filter((q) => q[0] === 'sw' || q[0] === 'd').findIndex((q) => q[1] === id), g = host.querySelectorAll('svg.sch .dev')[i]; if (!g) return;
    const b = g.querySelectorAll('path.body'), H = CIRCS[name].P[id].H; b[0].setAttribute('d', `M0,${-H} V-15 H-12 M0,-15 V0 H-12`); b[1].setAttribute('d', `M0,${H} V15 H-12`); g.querySelector('path.arrow').setAttribute('d', 'M-3,0 L-11,-4 V4 Z');
  }

  // forward converter
  const fS = [['d', 'D_1', 450, 70, { rot: 90, len: 80 }], ['d', 'D_2', 520, 135, { len: 130 }], ['L', 'L_o', 600, 70, { rot: -90, len: 90 }], ['R', 'R', 700, 135, { len: 130 }]];
  const fSW = [['Ts.a', [356, 70], 'D_1.b'], ['D_1.a', 'L_o.a'], ['L_o.b', 'R.a'], ['Ts.b', [356, 200], 'R.b']];
  const fP = [['V', 'V_in', 45, 235, { pol: 1 }], ['xf', 'T', 328, 130, { len: 100, lab: '' }], ['sw', 'Q_1', 300, 340]], fPW = [['V_in.a', [45, 40], [300, 40], 'Tp.a'], ['Tp.b', 'Q_1.a'], ['Q_1.b', [300, 430], [45, 430], 'V_in.b']];
  const fon = { p: ['V_in', [45, 40], [300, 40], 'Tp', 'Q_1', [300, 430], [45, 430], 'V_in.b'] }, fsec = { p: ['Ts', [356, 70], 'D_1', 'L_o', [700, 70], 'R', [700, 200], [356, 200], 'Ts.b'], c: 2 }, ffr = { p: [[520, 200], 'D_2', [520, 70], 'L_o', [700, 70], 'R', [700, 200], [520, 200]], c: 2 };
  const fw = (title, parts, wires, dots, labels, states) => ({ title, vb: '0 20 760 430', parts: fP.concat(fS, parts), wires: fPW.concat(fSW, wires), dots: [[520, 70], [520, 200]].concat(dots), labels, states: Object.assign({ on: { on: ['Q_1'], flow: [fon, fsec] } }, states) });
  CIRCS.fwd = fw('Forward converter without reset', [], [], [], [], { off: { flow: [ffr], txt: [[282, 240, 'i_m: no path', { an: 'end' }]] } });
  CIRCS.fw3 = fw('Tertiary reset winding', [['L', 'N_r', 190, 130, { len: 100, turns: 5, side: 'left' }], ['d', 'D_3', 190, 340, { side: 'left' }]], [[[190, 40], 'N_r.a'], ['N_r.b', 'D_3.a'], ['D_3.b', [190, 430]]], [[190, 40], [190, 430], [204, 166]], [], { r: { flow: [{ p: [[190, 430], 'D_3', 'N_r', [190, 40], [45, 40], 'V_in', [45, 430], [190, 430]] }, ffr] } });
  CIRCS.fwrcd = fw('RCD reset', [['R', 'R_cl', 125, 100, { len: 120, side: 'left' }], ['C', 'C_cl', 200, 100, { len: 120 }], ['d', 'D_cl', 200, 205, { len: 90, side: 'left' }]], [[[125, 40], 'R_cl.a'], [[200, 40], 'C_cl.a'], ['R_cl.b', [200, 160]], ['C_cl.b', 'D_cl.a'], ['D_cl.b', [300, 250]]], [[125, 40], [200, 40], [200, 160], [300, 250]], [], { r: { flow: [{ p: ['Tp', [300, 250], [200, 250], 'D_cl', 'C_cl', [200, 40], [300, 40]] }, ffr] } });
  CIRCS.fwac = fw('Active-clamp forward, low-side clamp', [['C', 'C_cl', 235, 235, { rot: -90, len: 80 }], ['sw', 'Q_2', 160, 340, { rot: 180, lab: '' }], ['C', 'C_sw', 385, 340, { len: 120 }]], [['C_cl.b', [300, 235]], ['C_cl.a', [160, 235], 'Q_2.b'], ['Q_2.a', [160, 430]], [[300, 262], [385, 262], 'C_sw.a'], ['C_sw.b', [385, 430], [300, 430]]], [[300, 235], [300, 262], [160, 430], [300, 430]], [[118, 302, 'Q_2 (P)', { an: 'end' }], [212, 269, '−', {}], [258, 269, '+', {}]], {
    up: { flow: [{ p: ['V_in', [45, 40], [300, 40], 'Tp', [300, 262], [385, 262], 'C_sw', [385, 430], [45, 430], 'V_in.b'] }, ffr] },
    r1: { on: ['Q_2'], flow: [{ p: ['V_in', [45, 40], [300, 40], 'Tp', [300, 235], 'C_cl', [160, 235], 'Q_2', [160, 430], [45, 430], 'V_in.b'] }, ffr] },
    r2: { on: ['Q_2'], flow: [{ p: [[45, 430], [160, 430], 'Q_2', [160, 235], 'C_cl', [300, 235], 'Tp', [300, 40], [45, 40], 'V_in', [45, 430]] }, ffr] },
    dn: { flow: [{ p: ['C_sw', [385, 262], [300, 262], 'Tp', [300, 40], [45, 40], 'V_in', [45, 430], [385, 430]] }, ffr] },
  });
  const wrapP = (name, base, fix) => { SIMS[name] = (host, cfg) => { const r = SIMS[base](host, cfg); fix(host); return r; }; };
  wrapP('acfclamps', 'circfig', (h) => pch(h.children[1], 'clls', 'Q_2')); wrapP('fwresets', 'circfig', (h) => pch(h.children[2], 'fwac', 'Q_2')); wrapP('fwmodes', 'modes', (h) => pch(h, 'fwac', 'Q_2'));

  // ---------- modes of the active-clamp flyback (switch-node transitions stretched) ----------
  const MP = { Csw: 1.1e-9, Ccl: 95e-9, td1: 460e-9, td2: 760e-9, Lk: 3.2e-6, Lm: 130e-6, P: 60 }; let mo = null;
  function mw() {
    if (mo) return mo; const o = acf(MP), n = o.t.length, j0 = Math.round(o.toff / o.dt), f = (c, a) => { for (let j = a; j < n; j++) if (c(j)) return j; return n - 1; };
    const j3 = f((j) => o.st[j] === 4 || o.st[j] === 1, j0), j4 = f((j) => o.st[j] === 1, j0), j5 = f((j) => o.ic[j] < 0, j4), j6 = f((j) => o.is[j] === 0, j5), j7 = f((j) => o.st[j] !== 1, j4), j8 = f((j) => o.vs[j] <= 0, j7);
    mo = { o, x: [j0, j3, j4, j5, j6, j7, j8, n].map((j) => j * o.dt - o.toff) }; return mo;
  }
  const XA = -0.85e-6, XB = () => mw().o.T - 0.45e-6;
  function acfWaves() {
    const { o, x } = mw(), a = XA, b = XB(), w = roll(o, a, b), ac = col('--accent'), s1 = col('--s1'), s4 = col('--s4'), mid = (i) => (x[i] + x[i + 1]) / 2;
    const g = (r, v0) => { const X = [a], Y = [v0]; let v = v0; r.forEach((t) => { v = 1 - v; X.push(t); Y.push(v); }); X.push(b); Y.push(v); return { x: X, y: Y, step: 1, width: 2.4 }; };
    return { xlim: [a, b], left: 92, fs: 18, gap: 10, xticks: x.slice(0, 7).map((v) => [v, '']).concat([[a / 2, 'I'], [mid(0), 'II'], [mid(1), 'III'], [mid(2), 'IV'], [mid(3), 'V'], [mid(4), 'VI'], [mid(5), 'VII'], [(x[6] + b) / 2, 'I']].map((q) => q)), rows: [
      { lab: 'Q_L  Q_H', h: 0.5, ylim: [-0.1, 1.1], s: [g([0, x[7]], 1), Object.assign(g([x[2], x[5]], 0), { color: s1 })] },
      { lab: 'v_{sw}', h: 1.2, ylim: [-10, 320], s: [{ x: w.t, y: w.vs, width: 3 }] },
      { lab: 'i_{clamp}', h: 1.15, color: ac, ylim: [-2.6, 2.9], s: [{ x: w.t, y: w.ic, color: ac, width: 3.2 }] },
      { lab: 'i_m', h: 1.05, color: s4, ylim: [-1.3, 2.9], s: [{ x: w.t, y: w.im, color: s4, width: 3.2 }] },
      { lab: 'i_{sec}', h: 0.95, color: s1, ylim: [-1, 22], s: [{ x: w.t, y: w.is, color: s1, width: 3.2 }] }] };
  }
  const X = mw().x;
  MODES.acf = { c: 'acf', waves: acfWaves, modes: [
    { why: '<p><span class="q">What happens</span>Q<sub>L</sub> is on for the time D·T<sub>s</sub>. It connects L<sub>k</sub> and L<sub>m</sub> to V<sub>in</sub>, and the core stores energy. Q<sub>H</sub> is off, so i<sub>clamp</sub> = 0. The secondary voltage is negative, so D blocks.</p><p><span class="q">Where the equation comes from</span>Follow the orange loop: V<sub>in</sub> = v<sub>Lk</sub> + v<sub>Lm</sub>. Both inductors carry i<sub>m</sub>, so<span class="f">V<sub>in</sub> = (L<sub>m</sub> + L<sub>k</sub>)·di<sub>m</sub>/dt</span></p><p><span class="q">With the numbers of the plot</span><span class="f">150 V / 133 µH = 1.13 A/µs</span>i<sub>m</sub> rises to its peak, <span class="v">I<sub>pk</sub> = 2.5 A</span>.</p>', st: '1', n: 'I, L<sub>m</sub> magnetizes', eq: 'di<sub>m</sub>/dt = V<sub>in</sub>/(L<sub>m</sub> + L<sub>k</sub>)', x0: XA, x1: X[0], t: 'I: Q<sub>L</sub> on', cap: 'V<sub>in</sub> magnetizes L<sub>m</sub>. The secondary diode blocks.' },
    { why: '<p><span class="q">What happens</span>Both switches are off (dead time). i<sub>m</sub> cannot stop at once. The only path left is C<sub>sw</sub>, the capacitance at the switch node.</p><p><span class="q">Where the equation comes from</span>A capacitor current is C·dv/dt. Here that current is I<sub>pk</sub>:<span class="f">C<sub>sw</sub>·dv<sub>sw</sub>/dt = I<sub>pk</sub></span></p><p><span class="q">With the numbers of the plot</span>v<sub>sw</sub> rises from 0 to V<sub>in</sub> + V<sub>cl</sub> = <span class="v">150 + 107 = 257 V</span>. This takes 0.11 µs here because C<sub>sw</sub> is drawn large. With the real 150 pF it takes 17 ns.</p>', st: '2', n: 'II, node rises', eq: 'C<sub>sw</sub>·dv<sub>sw</sub>/dt = I<sub>pk</sub>', x0: X[0], x1: X[1], t: 'II: the node rises', cap: 'Q<sub>L</sub> off. The peak current charges C<sub>sw</sub> up to V<sub>in</sub> + V<sub>cl</sub>.' },
    { why: '<p><span class="q">What happens</span>v<sub>sw</sub> is now above V<sub>in</sub> + V<sub>cl</sub>, so the body diode of Q<sub>H</sub> conducts. The current that flowed in Q<sub>L</sub> turns into C<sub>cl</sub>. This is the clamp current. Q<sub>H</sub> turns on now, with 0 V across it.</p><p><span class="q">Where the equation comes from</span>Node v<sub>sw</sub>: the whole current goes to the clamp, i<sub>clamp</sub> = i<sub>m</sub>. Loop L<sub>k</sub>, L<sub>m</sub>, C<sub>cl</sub>:<span class="f">(L<sub>m</sub> + L<sub>k</sub>)·di<sub>m</sub>/dt = −v<sub>cl</sub></span></p><p><span class="q">With the numbers of the plot</span>i<sub>clamp</sub> starts at I<sub>pk</sub>, <span class="v">2.5 A</span>, and falls to 2.2 A. It charges C<sub>cl</sub> from 107 to 116 V. D stays off until v<sub>cl</sub> passes NV<sub>o</sub> = 120 V.</p>', st: '3', n: 'III, body diode of Q<sub>H</sub>', eq: 'i<sub>clamp</sub> = i<sub>m</sub>, &nbsp;di<sub>m</sub>/dt = −v<sub>cl</sub>/(L<sub>m</sub> + L<sub>k</sub>)', x0: X[1], x1: X[2], t: 'III: body diode of Q<sub>H</sub>', cap: 'The current now flows into C<sub>cl</sub>. Q<sub>H</sub> can turn on at 0 V. The output diode is still off.' },
    { why: '<p><span class="q">What happens</span>v<sub>cl</sub> has passed NV<sub>o</sub>, so the output diode D conducts. It holds L<sub>m</sub> at NV<sub>o</sub>. The current of L<sub>k</sub> still charges C<sub>cl</sub>, but it falls quickly.</p><p><span class="q">Where the equation comes from</span>L<sub>k</sub> sits between v<sub>cl</sub> and NV<sub>o</sub>:<span class="f">L<sub>k</sub>·di<sub>clamp</sub>/dt = NV<sub>o</sub> − v<sub>cl</sub> &lt; 0</span>L<sub>m</sub> carries i<sub>m</sub>. A part comes from L<sub>k</sub> (i<sub>clamp</sub>), the rest from the transformer:<span class="f">i<sub>sec</sub> = N(i<sub>m</sub> − i<sub>clamp</sub>)</span></p><p><span class="q">With the numbers of the plot</span>At the end i<sub>clamp</sub> = 0 and i<sub>m</sub> = 1.28 A:<span class="f">i<sub>sec</sub> = 6·1.28 = 7.7 A</span>v<sub>cl</sub> is at its maximum, 132 V.</p>', st: '4', n: 'IV, C<sub>cl</sub> charges', eq: 'L<sub>k</sub>·di<sub>clamp</sub>/dt = NV<sub>o</sub> − v<sub>cl</sub> &lt; 0, &nbsp;i<sub>sec</sub> = N(i<sub>m</sub> − i<sub>clamp</sub>)', x0: X[2], x1: X[3], t: 'IV: C<sub>cl</sub> stores the leakage energy', cap: 'i<sub>clamp</sub> &gt; 0, falling. The rest of i<sub>m</sub> goes to the output (blue): i<sub>sec</sub> = N(i<sub>m</sub> − i<sub>clamp</sub>).' },
    { why: '<p><span class="q">What happens</span>i<sub>clamp</sub> becomes negative: C<sub>cl</sub> now pushes current back. It flows through the transformer to the output. The leakage energy is not lost.</p><p><span class="q">Where the equation comes from</span>Same equations as in IV. L<sub>k</sub> and C<sub>cl</sub> form a resonant circuit, so i<sub>clamp</sub> is a part of a sine:<span class="f">f = 1/(2π√(L<sub>k</sub>C<sub>cl</sub>)) = 290 kHz</span>With i<sub>clamp</sub> negative, i<sub>sec</sub> is larger than N·i<sub>m</sub>.</p><p><span class="q">With the numbers of the plot</span>In the middle i<sub>m</sub> = 0.51 A and i<sub>clamp</sub> = −1.94 A:<span class="f">i<sub>sec</sub> = 6·(0.51 + 1.94) = 14.7 A</span></p>', st: '5', n: 'V, C<sub>cl</sub> discharges', eq: 'the same two equations, now with i<sub>clamp</sub> &lt; 0', x0: X[3], x1: X[4], t: 'V: C<sub>cl</sub> gives it back', cap: 'i<sub>clamp</sub> has reversed. The stored energy goes <b>to the output</b> through the transformer.' },
    { why: '<p><span class="q">What happens</span>i<sub>clamp</sub> and i<sub>m</sub> have become equal, so i<sub>sec</sub> = 0 and D turns off softly. Q<sub>H</sub> is still on, and C<sub>cl</sub> keeps driving L<sub>m</sub> and L<sub>k</sub>. This makes i<sub>m</sub> negative on purpose.</p><p><span class="q">Where the equation comes from</span>Same loop as in III, because D is off again:<span class="f">(L<sub>m</sub> + L<sub>k</sub>)·di<sub>m</sub>/dt = −v<sub>cl</sub></span></p><p><span class="q">With the numbers of the plot</span><span class="f">−109 V / 133 µH = −0.8 A/µs</span>i<sub>m</sub> goes from −0.25 to <span class="v">−0.57 A</span>.</p>', st: '6', n: 'VI, i<sub>m</sub> goes negative', eq: 'i<sub>sec</sub> = 0, &nbsp;di<sub>m</sub>/dt = −V<sub>cl</sub>/(L<sub>m</sub> + L<sub>k</sub>)', x0: X[4], x1: X[5], t: 'VI: i<sub>m</sub> goes negative', cap: 'i<sub>sec</sub> has reached zero: soft diode turn-off. C<sub>cl</sub> drives i<sub>m</sub> <b>below zero</b>.' },
    { why: '<p><span class="q">What happens</span>Q<sub>H</sub> opens (second dead time). i<sub>clamp</sub> = 0. The negative i<sub>m</sub> must continue, so it takes its charge out of C<sub>sw</sub>, and v<sub>sw</sub> falls.</p><p><span class="q">Where the equation comes from</span>As in II, but with a negative current:<span class="f">C<sub>sw</sub>·dv<sub>sw</sub>/dt = i<sub>m</sub> &lt; 0</span>The energy of i<sub>m</sub> must be large enough to bring v<sub>sw</sub> to 0:<span class="f">(L<sub>m</sub> + L<sub>k</sub>)·i<sub>m</sub>² ≥</span><span class="f">C<sub>sw</sub>(V<sub>in</sub>² − (NV<sub>o</sub>)²)</span></p><p><span class="q">With the numbers of the plot</span><span class="f">133 µH·0.57² = 43 µJ</span><span class="f">1.1 nF·(150² − 120²) = 9 µJ</span>43 &gt; 9, so v<sub>sw</sub> reaches zero.</p>', st: '7', n: 'VII, node falls', eq: 'C<sub>sw</sub>·dv<sub>sw</sub>/dt = i<sub>m</sub> &lt; 0', x0: X[5], x1: X[6], t: 'VII: the node falls', cap: 'Q<sub>H</sub> off. The negative i<sub>m</sub> discharges C<sub>sw</sub> and returns its charge to V<sub>in</sub>.' },
    { why: '<p><span class="q">What happens</span>v<sub>sw</sub> is 0. The current is still negative and flows through Q<sub>L</sub> from source to drain, first in its body diode. Q<sub>L</sub> is switched on now, with no voltage across it: ZVS. Then a new period starts.</p><p><span class="q">Where the equation comes from</span>The same loop as in I:<span class="f">V<sub>in</sub> = (L<sub>m</sub> + L<sub>k</sub>)·di<sub>m</sub>/dt</span></p><p><span class="q">With the numbers of the plot</span>i<sub>m</sub> climbs from −0.48 A at 1.13 A/µs. It reaches zero after <span class="v">0.4 µs</span>. Q<sub>L</sub> must turn on before that; otherwise v<sub>sw</sub> rises again.</p>', st: '8', n: 'I, ZVS turn-on of Q<sub>L</sub>', eq: 'v<sub>sw</sub> = 0, &nbsp;di<sub>m</sub>/dt = V<sub>in</sub>/(L<sub>m</sub> + L<sub>k</sub>)', x0: X[6], x1: XB(), t: 'I again: turn-on at 0 V', cap: 'v<sub>sw</sub> is zero and the body diode conducts. Q<sub>L</sub> turns on: <b>ZVS</b>.' },
  ] };

  // ---------- the symbols, one at a time on the circuit ----------
  const imF = { p: [[330, 40], 'L_k', 'L_m', [330, 268]] }, clF = { p: [[330, 250], [190, 250], 'Q_H', 'C_cl', [190, 40], [330, 40]] };
  Object.assign(CIRCS.acf.states, {
    s_vsw: { act: ['C_sw'], txt: [[560, 350, 'v_{sw}', { an: 'end' }], [476, 312, '+', {}], [476, 392, '−', {}]] },
    s_im: { flow: [{ p: [[330, 130], 'L_m', [330, 250]] }], txt: [[292, 158, 'i_m', { an: 'end' }]] },
    s_ipk: { on: ['Q_L'], flow: [imF.p.concat(['Q_L', [330, 430]])], txt: [[312, 92, 'I_{pk}', { an: 'end' }]] },
    s_icl: { on: ['Q_H'], flow: [clF], txt: [[258, 240, 'i_{clamp}', {}]] },
    s_vcl: { act: ['C_cl'], txt: [[128, 128, 'V_{cl}', { an: 'end' }]] },
    s_isec: { flow: [so], txt: [[530, 112, 'i_{sec}', {}]] },
  });
  SYMBOLS.acf = { c: 'acf', items: [
    { st: 's_vsw', s: 'v<sub>sw</sub>', n: 'Switch-node voltage.', d: 'From the drain of Q<sub>L</sub> to ground.', v: '0 V while Q<sub>L</sub> is on, V<sub>in</sub> + V<sub>cl</sub> (about 270 V) while Q<sub>H</sub> is on' },
    { st: 's_im', s: 'i<sub>m</sub>', n: 'Magnetizing current.', d: 'The current in L<sub>m</sub>. It makes the flux of the core, so it cannot jump. It rises while Q<sub>L</sub> is on and falls while Q<sub>L</sub> is off.', v: '−0.65 … 2.5 A' },
    { st: 's_ipk', s: 'I<sub>pk</sub>', n: 'Peak current.', d: 'The value of i<sub>m</sub> at the instant Q<sub>L</sub> turns off.', v: '2.5 A' },
    { st: 's_icl', s: 'i<sub>clamp</sub>', n: 'Clamp current.', d: 'The current through Q<sub>H</sub> into C<sub>cl</sub>. Positive: it charges C<sub>cl</sub>. Negative: C<sub>cl</sub> gives it back. Zero while Q<sub>L</sub> is on.', v: 'starts at I<sub>pk</sub>, ends negative; its average is zero' },
    { st: 's_vcl', s: 'V<sub>cl</sub>', n: 'Clamp voltage.', d: 'The voltage of C<sub>cl</sub>. It settles near NV<sub>o</sub>, the output voltage seen from the primary.', v: '107 … 132 V, NV<sub>o</sub> = 6·20 = 120 V' },
    { st: 's_isec', s: 'i<sub>sec</sub>', n: 'Secondary current.', d: 'The current in D. L<sub>m</sub> needs i<sub>m</sub>; what the clamp branch does not supply comes through the transformer.', v: 'i<sub>sec</sub> = N(i<sub>m</sub> − i<sub>clamp</sub>), N = 6' },
  ] };

  // ---------- duty: gates, node voltage and magnetizing current with ideal switches ----------
  SIMS.acfduty = (host, cfg) => K.lab(host, {
    side: 430, h: (cfg && cfg.h) || 640,
    ctl: [{ id: 'd', label: 'Duty D of Q<sub>L</sub>', min: 0.25, max: 0.6, step: 0.01, value: 0.44, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 'a', label: 'Q<sub>L</sub> on: D·T<sub>s</sub>' }, { id: 'b', label: 'Q<sub>H</sub> on: (1 − D)·T<sub>s</sub>' }, { id: 'v', label: 'V<sub>cl</sub> ≈ NV<sub>o</sub>' }, { id: 's', label: 'v<sub>sw</sub> while Q<sub>L</sub> is off' }],
    text: 'V<sub>in</sub> = 150 V, f<sub>s</sub> = 150 kHz, so T<sub>s</sub> = 1/f<sub>s</sub> = 6.67 µs. Ideal switches; the short dead times are not to scale.',
    steps: [{ d: 0.44 }, { d: 0.3 }, { d: 0.55 }], live: 8,
    draw({ ctx, cv, P, ro }) {
      const D = P.d, Vin = 150, Vc = (Vin * D) / (1 - D), Ts = 1 / 150e3, dt = 0.025, I = 65 / (Vin * D), dI = (Vin * D * Ts) / 150e-6, s1 = col('--s1'), s4 = col('--s4'), ac = col('--accent');
      const sq = (a, b) => ({ x: [0, a, a, b, b, 1 + a, 1 + a, Math.min(2, 1 + b), Math.min(2, 1 + b), 2], y: a === 0 ? [1, 1, 1, 1, 0, 0, 1, 1, 0, 0] : [0, 0, 1, 1, 0, 0, 1, 1, 0, 0] });
      const v = { x: [0, D, D, 1, 1, 1 + D, 1 + D, 2], y: [0, 0, Vin + Vc, Vin + Vc, 0, 0, Vin + Vc, Vin + Vc] }, im = { x: [0, D, 1, 1 + D, 2], y: [I - dI / 2, I + dI / 2, I - dI / 2, I + dI / 2, I - dI / 2] };
      const g = K.stack(ctx, { x: 104, y: 8, w: cv.w - 118, h: cv.h - 46 }, { xlim: [0, 2], fs: 19, gap: 14, bands: [{ x0: 0, x1: D, color: ac + '1c' }], xticks: [[0, '0'], [D, 'D·T_s'], [1, 'T_s'], [1 + D, ''], [2, '2T_s']], rows: [
        { lab: 'gate Q_L', h: 1.05, ylim: [-0.1, 2.25], s: [Object.assign(sq(0, D - dt), { width: 3 })] },
        { lab: 'gate Q_H', h: 1.05, color: s1, ylim: [-0.1, 2.25], s: [Object.assign(sq(D + dt, 1 - dt), { width: 3, color: s1 })] },
        { lab: 'v_{sw}', h: 1.25, ylim: [-20, 420], yticks: [[0, '0'], [Vin + Vc, Math.round(Vin + Vc) + ' V', 1]], labx: 0, s: [Object.assign(v, { width: 3 })] },
        { lab: 'i_m', h: 1.25, color: s4, ylim: [-2.2, 4], yticks: [[0, '0'], [I + dI / 2, 'I_{pk}', 1]], s: [Object.assign(im, { width: 3.2, color: s4 })] }] , labx: 62 });
      K.dim(ctx, g.X(0), g.X(D), g.rows[0].Y(1.35), 'D·T_s', ac); K.dim(ctx, g.X(D), g.X(1), g.rows[1].Y(1.35), '(1 − D)·T_s', s1);
      ro.a((D * Ts * 1e6).toFixed(2) + ' µs'); ro.b(((1 - D) * Ts * 1e6).toFixed(2) + ' µs'); ro.v(Math.round(Vc) + ' V'); ro.s(Math.round(Vin + Vc) + ' V'); return g;
    },
    over: ({ ctx, g, tau }) => K.cursor(ctx, g, 2 * tau),
  });

  // ---------- active-clamp forward intervals ----------
  const FP = { Vin: 48, D: 0.42, Lm: 60e-6, T: 5e-6, C: 1.7e-9, Io: 0.22, td: 0.42e-6 }, FA = -0.35e-6, FB = 5.5e-6; let fo = null;
  function fww() {
    if (fo) return fo; const { Vin, D, Lm, T, C, Io, td } = FP, dt = 2e-9, n = Math.round(T / dt), ton = D * T; let im = -0.7, o, vs = 0, top = Vin / (1 - D);
    for (let c = 0; c < 60; c++) { o = { t: [], vs: [], im: [], x: {} }; const x = o.x, i0 = im;
      for (let i = 0; i < n; i++) { const t = i * dt, aux = t > ton + 0.8 * td && t < T - td;
        if (t < ton) vs = 0; else if (aux || (vs >= top && im > 0)) { vs = top; if (x.b == null) x.b = t; } else { vs = K.clamp(vs + ((im + (vs < Vin ? Io : 0)) * dt) / C, 0, top); if (t > T / 2 && x.d == null) x.d = t; if (t > T / 2 && vs <= 0 && x.e == null) x.e = t; }
        o.t.push(t); o.vs.push(vs); o.im.push(im); if (x.c == null && t > ton && im < 0) x.c = t; im += ((Vin - vs) / Lm) * dt; }
      top += 12 * (im - i0); im = i0 - 0.5 * (Math.max(...o.im) + Math.min(...o.im)); }
    o.top = top; return (fo = o);
  }
  window.ACF.fww = fww;
  function fwWaves() {
    const o = fww(), T = FP.T, r = { t: [], v: [], i: [], p: [], g: [], h: [] }, n = o.t.length, s1 = col('--s1'), ac = col('--accent'); for (let j = Math.round(FA / 2e-9); j <= FB / 2e-9; j++) { const i = ((j % n) + n) % n, t = o.t[i]; r.t.push(j * 2e-9); r.v.push(o.vs[i]); r.i.push(o.im[i]); r.p.push(FP.Vin - o.vs[i]); r.g.push(t < FP.D * T ? 1 : 0); r.h.push(t > FP.D * T + 0.8 * FP.td && t < T - FP.td ? 1 : 0); }
    return { xlim: [FA, FB], left: 92, fs: 18, gap: 12, xticks: [[0, 't_0'], [FP.D * T, 't_1'], [o.x.b, 't_2'], [o.x.d, 't_3'], [T, 't_4']], rows: [
      { lab: 'Q_1  Q_2', h: 0.5, ylim: [-0.1, 1.1], s: [{ x: r.t, y: r.g, step: 1, width: 2.4 }, { x: r.t, y: r.h, step: 1, width: 2.4, color: s1 }] }, { lab: 'v_{DS}', h: 1.2, ylim: [-4, 108], s: [{ x: r.t, y: r.v, width: 3 }] },
      { lab: 'i_m', h: 1.1, color: ac, ylim: [-1.2, 1.2], s: [{ x: r.t, y: r.i, color: ac, width: 3.2 }] }, { lab: 'v_{pri}', h: 1.2, color: s1, ylim: [-58, 58], s: [{ x: r.t, y: r.p, color: s1, width: 3 }] }] };
  }
  const FX = fww().x;
  MODES.fwac = { c: 'fwac', waves: fwWaves, modes: [
    { why: '<p><span class="q">What happens</span>Q<sub>1</sub> is on for D·T<sub>s</sub>. The primary carries two currents: i<sub>m</sub>, which magnetizes the core, and the load current seen from the primary, I<sub>o</sub>/N.</p><p><span class="q">Where the equation comes from</span>The winding sees V<sub>in</sub>:<span class="f">L<sub>m</sub>·di<sub>m</sub>/dt = V<sub>in</sub></span><span class="f">i<sub>Q1</sub> = i<sub>m</sub> + I<sub>o</sub>/N</span></p><p><span class="q">With the numbers of the plot</span><span class="f">48 V / 60 µH = 0.8 A/µs</span>In 2.1 µs i<sub>m</sub> rises by 1.68 A, from −0.84 to <span class="v">+0.84 A</span>.</p>', st: 'on', n: 'Power transfer', eq: 'di<sub>m</sub>/dt = V<sub>in</sub>/L<sub>m</sub>, &nbsp;i<sub>Q1</sub> = i<sub>m</sub> + I<sub>o</sub>/N', x0: 0, x1: FP.D * FP.T, t: 't₀ to t₁: power transfer', cap: 'Q<sub>1</sub> on. Load current flows <b>at the same time</b> in both windings. i<sub>m</sub> rises.' },
    { why: '<p><span class="q">What happens</span>Both switches are off. The primary current charges C<sub>sw</sub>, so v<sub>DS</sub> rises. When the winding voltage reverses, the load current moves to D<sub>2</sub>.</p><p><span class="q">Where the equation comes from</span>Capacitor current = C·dv/dt:<span class="f">C<sub>sw</sub>·dv<sub>DS</sub>/dt = i<sub>m</sub> + I<sub>o</sub>/N</span>Above V<sub>in</sub> only i<sub>m</sub> is left.</p><p><span class="q">With the numbers of the plot</span>v<sub>DS</sub> rises to V<sub>in</sub> + V<sub>r</sub> = <span class="v">48 + 35 = 83 V</span>. V<sub>r</sub> is the reset voltage.</p>', st: 'up', n: 'Node rises', eq: 'C<sub>sw</sub>·dv<sub>DS</sub>/dt = i<sub>m</sub> + I<sub>o</sub>/N, then i<sub>m</sub>', x0: FP.D * FP.T, x1: FX.b, t: 't₁ to t₂: the node rises', cap: 'Q<sub>1</sub> off. The current charges C<sub>sw</sub>. The load current freewheels in D<sub>2</sub>.' },
    { why: '<p><span class="q">What happens</span>The clamp current is i<sub>m</sub> itself here. It flows into C<sub>cl</sub> through Q<sub>2</sub>. The winding voltage is negative, so the core flux falls: the core is reset.</p><p><span class="q">Where the equation comes from</span>Winding voltage = V<sub>in</sub> − v<sub>DS</sub> = −V<sub>r</sub>:<span class="f">L<sub>m</sub>·di<sub>m</sub>/dt = −V<sub>r</sub></span>Equal volt-seconds in one period give<span class="f">V<sub>r</sub> = V<sub>in</sub>·D/(1 − D)</span></p><p><span class="q">With the numbers of the plot</span><span class="f">48·0.42/0.58 = 35 V</span><span class="f">−35 V / 60 µH = −0.58 A/µs</span></p>', st: 'r1', n: 'Reset, i<sub>m</sub> &gt; 0', eq: 'di<sub>m</sub>/dt = −V<sub>r</sub>/L<sub>m</sub>, &nbsp;v<sub>DS</sub> = V<sub>in</sub> + V<sub>r</sub>', x0: FX.b, x1: FX.c, t: 't₂ to t₃: reset, first half', cap: 'i<sub>m</sub> &gt; 0 charges C<sub>cl</sub>. The winding sees <b>−V<sub>r</sub></b> and the flux falls.' },
    { why: '<p><span class="q">What happens</span>i<sub>m</sub> has passed zero. C<sub>cl</sub> now gives its charge back and drives i<sub>m</sub> negative. The charge that entered in the first half leaves in the second.</p><p><span class="q">Where the equation comes from</span>The voltage has not changed, so the slope is the same:<span class="f">L<sub>m</sub>·di<sub>m</sub>/dt = −V<sub>r</sub></span></p><p><span class="q">With the numbers of the plot</span>i<sub>m</sub> ends at about <span class="v">−0.84 A</span>, the mirror image of its positive peak.</p>', st: 'r2', n: 'Reset, i<sub>m</sub> &lt; 0', eq: 'di<sub>m</sub>/dt = −V<sub>r</sub>/L<sub>m</sub>, &nbsp;v<sub>DS</sub> = V<sub>in</sub> + V<sub>r</sub>', x0: FX.c, x1: FX.d, t: 't₂ to t₃: reset, second half', cap: 'C<sub>cl</sub> drives i<sub>m</sub> negative. The core works in <b>both directions</b>.' },
    { why: '<p><span class="q">What happens</span>Q<sub>2</sub> opens. The negative i<sub>m</sub> discharges C<sub>sw</sub>, and v<sub>DS</sub> falls before Q<sub>1</sub> turns on.</p><p><span class="q">Where the equation comes from</span>As in the rise, with a negative current:<span class="f">C<sub>sw</sub>·dv<sub>DS</sub>/dt = i<sub>m</sub> &lt; 0</span></p><p><span class="q">With the numbers of the plot</span>From 83 V down to 48 V this always works. Below V<sub>in</sub> the winding voltage turns positive and D<sub>1</sub> takes over, so the rest depends on the load.</p>', st: 'dn', n: 'Node falls', eq: 'C<sub>sw</sub>·dv<sub>DS</sub>/dt = i<sub>m</sub> &lt; 0', x0: FX.d, x1: FP.T, t: 't₃ to t₄: the node falls', cap: 'Q<sub>2</sub> off. The negative i<sub>m</sub> discharges C<sub>sw</sub>, then Q<sub>1</sub> turns on.' },
  ] };

  // ---------- labs ----------
  const V = (v) => v.toFixed(0) + ' V', sg = (v, d) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(d);
  const cIp = { id: 'i', label: 'Peak current I<sub>pk</sub>', min: 0.5, max: 4, step: 0.1, value: 2.4, fmt: (v) => v.toFixed(1) + ' A' }, cLk = { id: 'k', label: 'Leakage L<sub>k</sub>', min: 1, max: 15, step: 0.5, value: 3, fmt: (v) => v + ' µH' }, cC = { id: 'c', label: 'Node capacitance C<sub>sw</sub>', min: 50, max: 500, step: 10, value: 150, fmt: (v) => v + ' pF' };
  const cVin = { id: 'v', label: 'Input V<sub>in</sub>', min: 100, max: 370, step: 5, value: 150, fmt: (x) => x + ' V' };
  const run = (sec) => ({ live: sec || 6, over: ({ ctx, g, tau }) => K.cursor(ctx, g, g.o.xlim[0] + (g.o.xlim[1] - g.o.xlim[0]) * tau) }); // time cursor over the whole figure

  SIMS.acfspike = (host, cfg) => K.lab(host, Object.assign({
    side: 440, h: cfg.h || 560, ctl: [cIp, cLk, cC],
    ro: [{ id: 'p', label: 'Peak v<sub>DS</sub>' }, { id: 'n', label: 'Without leakage' }, { id: 'e', label: 'Energy in L<sub>k</sub>' }, { id: 'w', label: 'Power at 150 kHz' }], steps: [{ i: 2.4, k: 3, c: 150 }, { i: 2.4, k: 9, c: 150 }, { i: 1.2, k: 3, c: 150 }],
    draw({ ctx, cv, P, ro }) {
      const o = spike({ Vin: 150, NVo: 120, Lk: P.k * 1e-6, Csw: P.c * 1e-12, Ipk: P.i, T: 1.5e-6 }), T0 = -0.15e-6, ac = col('--accent'), s1 = col('--s1'), e = 0.5 * P.k * 1e-6 * P.i * P.i, x = [T0, 0].concat(o.t);
      const g = K.stack(ctx, { x: 128, y: 8, w: cv.w - 156, h: cv.h - 64 }, { xlim: [T0, 1.5e-6], fs: 19, gap: 24, xlabel: 'time after the switch turns off', xticks: [0, 0.5, 1, 1.5].map((t) => [t * 1e-6, t + ' µs']), rows: [
        { lab: '', h: 2, color: s1, ylim: [-20, 1150], yticks: [[150, 'V_{in}', 1], [270, 'V_{in}+NV<sub>o</sub>', 1], [650, '650 V', 1]], s: [{ x, y: [0, 0].concat(o.v), color: s1, width: 3.6 }] },
        { lab: 'i_{Lk}', color: ac, ylim: [-4, 4.4], s: [{ x, y: [P.i - (150 / 153e-6) * 0.15e-6, P.i].concat(o.i), color: ac, width: 3.2 }] }] });
      ctx.font = '700 19px ' + K.font; ctx.fillStyle = col('--muted'); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText('rating of a 650 V switch', g.X(1.5e-6) - 6, g.rows[0].Y(650) - 4); ctx.fillStyle = s1; ctx.textBaseline = 'middle'; K.ctext(ctx, 'v_{DS}', 114, g.rows[0].Y(980));
      ro.p(V(o.pk), o.pk > 650 ? 'warn' : ''); ro.n('270 V'); ro.e((e * 1e6).toFixed(1) + ' µJ'); ro.w((e * 150e3).toFixed(1) + ' W'); return g;
    },
  }, run(7)));

  SIMS.acfrcd = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 560, ctl: [{ id: 'u', label: 'Clamp voltage V<sub>cl</sub>', min: 130, max: 360, step: 5, value: 180, fmt: (v) => v + ' V' }, cIp, cLk],
    ro: [{ id: 'l', label: 'Loss in R<sub>cl</sub>' }, { id: 'r', label: 'Times ½L<sub>k</sub>I²f<sub>s</sub>' }, { id: 'p', label: 'Peak v<sub>DS</sub>' }, { id: 'R', label: 'R<sub>cl</sub> = V<sub>cl</sub>²/P' }], steps: [{ u: 180 }, { u: 135 }, { u: 300 }],
    draw({ ctx, cv, P, ro }) {
      const x = K.lin(124, 360, 200), W = 0.5 * P.k * 1e-6 * P.i * P.i * 150e3, f = (u) => (W * u) / (u - 120), ym = K.niceMax(W * 6), B = { x: 84, y: 20, w: cv.w - 104, h: cv.h - 84 };
      const o = K.plot(ctx, B, { xlim: [120, 360], ylim: [0, ym], xticks: [120, 160, 200, 240, 280, 320, 360], yticks: K.lin(0, ym, 6).map((v) => [v, String(+v.toFixed(2))]), xlabel: 'clamp voltage, V', ylabel: 'loss in the resistor, W', ylabelOff: 62, series: [{ x, y: x.map(f), color: col('--accent'), width: 4 }], hlines: [{ v: W, color: col('--ink'), dash: [8, 6], width: 2 }] });
      ctx.font = '700 20px ' + K.font; ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillStyle = col('--ink'); K.ctext(ctx, 'leakage energy alone, ½L_{k}I_{pk}²f_{s}', B.x + B.w - 10, o.Y(W) + 8); ctx.fillStyle = col('--muted'); K.ctext(ctx, 'left edge: V_{cl} = NV<sub>o</sub> = 120 V', B.x + B.w - 10, B.y + 12);
      ctx.fillStyle = col('--accent'); ctx.beginPath(); ctx.arc(o.X(P.u), Math.max(B.y, o.Y(f(P.u))), 10, 0, 7); ctx.fill();
      ro.l(f(P.u).toFixed(1) + ' W', f(P.u) > 3.5 * W ? 'warn' : ''); ro.r((P.u / (P.u - 120)).toFixed(1)); ro.p(V(150 + P.u)); ro.R(((P.u * P.u) / f(P.u) / 1e3).toFixed(1) + ' kΩ');
    },
  });

  // drain voltage with no clamp, RCD and active clamp, one period in steady state
  SIMS.acfcmp = (host, cfg) => K.lab(host, Object.assign({
    side: 440, h: cfg.h || 560, ctl: [{ id: 'm', type: 'seg', label: 'Clamp', options: [['none', 'none'], ['rcd', 'RCD'], ['active', 'active']], value: 'none' }, { id: 'p', label: 'Output power', min: 10, max: 80, step: 5, value: 65, fmt: (v) => v + ' W' }, Object.assign({}, cLk, { max: 6 })],
    ro: [{ id: 'v', label: 'Peak v<sub>DS</sub>' }, { id: 'z', label: 'v<sub>DS</sub> at turn-on' }, { id: 'l', label: 'Clamp resistor' }, { id: 't', label: 'Turn-on loss ½C<sub>sw</sub>V²f<sub>s</sub>' }], steps: [{ m: 'none' }, { m: 'rcd' }, { m: 'active' }],
    draw({ ctx, cv, P, ro }) {
      const o = acf({ type: P.m, P: P.p, Lk: P.k * 1e-6, Vcl: 180 }, 40), a = -0.3 * o.T, b = 0.85 * o.T, w = roll(o, a, b), s1 = col('--s1'), ac = col('--accent'), vt = o.vend, ton = o.T - o.toff, none = P.m === 'none';
      const g = K.stack(ctx, { x: 128, y: 8, w: cv.w - 150, h: cv.h - 50 }, { xlim: [a, b], fs: 19, gap: 22, xticks: [[0, 'Q_L off'], [ton, 'Q_L on']], rows: [
        { lab: '', h: 1.8, color: s1, ylim: [-20, 760], yticks: [[150, 'V_{in}', 1], [270, 'V_{in}+NV<sub>o</sub>', 1]], s: [{ x: w.t, y: w.vs, color: s1, width: 3.4 }] },
        { lab: none ? 'i_{Lk}' : 'i_{clamp}', color: ac, ylim: [-3.6, 3.8], s: [{ x: w.t, y: none ? w.ik : w.ic, color: ac, width: 3.4 }] }] });
      ctx.font = '700 19px ' + K.font; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = s1; K.ctext(ctx, 'v_{DS}', 114, g.rows[0].Y(620));
      const ok = vt < 8, W = 0.5 * o.p.Csw * vt * vt * o.p.fs; ctx.fillStyle = col(ok ? '--good' : '--bad'); ctx.beginPath(); ctx.arc(g.X(ton), g.rows[0].Y(vt), 10, 0, 7); ctx.fill(); ctx.textAlign = 'left'; ctx.fillText(ok ? 'turn-on at 0 V' : 'hard turn-on', g.X(ton) + 16, g.rows[0].Y(Math.max(60, vt)) - (ok ? 0 : 22));
      ro.v(V(o.pk), o.pk > 500 ? 'warn' : ''); ro.z(V(vt), ok ? 'good' : 'warn'); ro.l(P.m === 'rcd' ? o.Pcl.toFixed(1) + ' W' : 'none', P.m === 'rcd' ? 'warn' : P.m === 'active' ? 'good' : ''); ro.t(W < 0.02 ? '0 W' : W.toFixed(2) + ' W', ok ? 'good' : ''); return g;
    },
  }, run(7)));

  // node swing after the clamp switch opens
  SIMS.acfzvs = (host, cfg) => K.lab(host, Object.assign({
    side: 440, h: cfg.h || 640,
    ctl: [{ id: 's', type: 'seg', label: 'What drives the node', options: [['Lm', 'L<sub>m</sub>, i<sub>m</sub> &lt; 0'], ['Lk', 'L<sub>k</sub> only']], value: 'Lm' }, { id: 'i', label: 'Reverse current as Q<sub>H</sub> opens', min: 0, max: 3, step: 0.05, value: 0.3, fmt: (v) => v.toFixed(2) + ' A' }, cVin, cLk, cC, { id: 'd', label: 'Dead time', min: 20, max: 580, step: 10, value: 200, fmt: (v) => v + ' ns' }],
    ro: [{ id: 'h', label: 'Available, ½LI²' }, { id: 'n', label: 'Needed' }, { id: 'r', label: 'v<sub>DS</sub> at turn-on' }, { id: 'w', label: 'Dead-time window' }],
    steps: cfg.steps || [{ s: 'Lm', i: 0.3, v: 150, k: 3, d: 200 }, { s: 'Lm', i: 0.3, v: 370, d: 200 }, { s: 'Lm', i: 0.5, v: 370, d: 280 }, { s: 'Lk', i: 1.5, v: 150, k: 3, d: 30 }, { s: 'Lk', i: 1.5, v: 150, k: 10, d: 50 }],
    draw({ ctx, cv, P, ro }) {
      const T = 600e-9, o = swing({ src: P.s, I: P.i, Vin: P.v, NVo: 120, Lm: 150e-6, Lk: P.k * 1e-6, C: P.c * 1e-12, T }), td = P.d * 1e-9, j = Math.min(o.t.length - 1, Math.round(td / o.dt)), vt = o.v[j], ok = vt < 0.03 * P.v, s1 = col('--s1'), ac = col('--accent'), cut = o.v.map((v, q) => (q <= j ? v : 0));
      const ii = o.i.slice(); for (let q = j + 1; q < ii.length; q++) ii[q] = ii[q - 1] + (o.Vx / o.L) * o.dt; const cap = P.s === 'Lk' ? 1.2 : 3; for (let q = 0; q < ii.length; q++) if (ii[q] > cap) ii[q] = cap;
      const g = K.stack(ctx, { x: 128, y: 8, w: cv.w - 158, h: cv.h - 64 }, { xlim: [0, T], fs: 19, gap: 26, xlabel: 'time after Q_{H} turns off', bands: [{ x0: 0, x1: td, color: col(ok ? '--good' : '--accent') + '1c' }], xticks: [0, 200, 400, 600].map((t) => [t * 1e-9, t + ' ns']), rows: [
        { lab: '', h: 1.7, color: s1, ylim: [-20, 520], yticks: [[P.v, 'V_{in}', 1], [P.v + 120, 'V_{in}+NV<sub>o</sub>', 1]], s: [{ x: o.t, y: o.v, color: s1, width: 2.4, dash: [4, 5], nodot: true }, { x: o.t, y: cut, color: s1, width: 4 }] },
        { lab: 'i_{Lk}', color: ac, ylim: [-3.2, 3.2], s: [{ x: o.t, y: ii, color: ac, width: 3.4 }] }] });
      ctx.font = '700 19px ' + K.font; ctx.textBaseline = 'middle'; ctx.fillStyle = s1; ctx.textAlign = 'right'; K.ctext(ctx, 'v_{DS}', 114, g.rows[0].Y(30));
      ctx.fillStyle = col(ok ? '--good' : '--bad'); ctx.beginPath(); ctx.arc(g.X(td), g.rows[0].Y(vt), 10, 0, 7); ctx.fill(); ctx.textAlign = P.d > 380 ? 'right' : 'left'; K.ctext(ctx, 'Q_{L} turns on', g.X(td) + (P.d > 380 ? -16 : 16), g.rows[0].Y(vt) - 18);
      const uJ = (e) => (e * 1e6).toFixed(1) + ' µJ'; ro.h(uJ(o.have), o.ok ? 'good' : 'warn'); ro.n(uJ(o.need)); ro.r(ok ? '0 V: ZVS' : V(vt), ok ? 'good' : 'warn'); ro.w(o.ok ? (o.t1 * 1e9).toFixed(0) + (o.t2 == null ? ' to > 600' : ' to ' + (o.t2 * 1e9).toFixed(0)) + ' ns' : 'none'); return g;
    },
  }, run(6)));

  SIMS.acfccl = (host, cfg) => K.lab(host, Object.assign({
    side: 440, h: cfg.h || 560, ctl: [{ id: 'c', label: 'Clamp capacitor C<sub>cl</sub>', min: 1.3, max: 3.5, step: 0.05, value: 2, fmt: (v) => { const n = Math.pow(10, v); return n >= 995 ? (n / 1000).toFixed(1) + ' µF' : n.toFixed(0) + ' nF'; } }, Object.assign({}, cLk, { max: 6 })],
    ro: [{ id: 'v', label: 'Ripple of V<sub>cl</sub>' }, { id: 'p', label: 'Peak v<sub>DS</sub>' }, { id: 'f', label: 'f<sub>res</sub> / f<sub>s</sub>' }, { id: 't', label: 'Resonant period / off-time' }, { id: 's', label: 'The output diode turns off', wide: 1 }], steps: [{ c: 1.45, k: 3 }, { c: 2, k: 3 }, { c: 3, k: 3 }],
    draw({ ctx, cv, P, ro }) {
      const C = Math.pow(10, P.c) * 1e-9, o = acf({ Ccl: C, Lk: P.k * 1e-6 }, 45), a = -0.25 * o.T, b = 0.8 * o.T, w = roll(o, a, b), s1 = col('--s1'), ac = col('--accent'), fr = 1 / (2 * PI * Math.sqrt(P.k * 1e-6 * C)), off = o.T - o.toff - o.p.td2;
      const g = K.stack(ctx, { x: 128, y: 8, w: cv.w - 150, h: cv.h - 50 }, { xlim: [a, b], fs: 19, gap: 18, xticks: [[0, 'Q_L off'], [o.T - o.toff, 'Q_L on']], rows: [
        { lab: 'v_{DS}', h: 1.4, ylim: [-10, 340], s: [{ x: [a, b], y: [270, 270], nodot: true, dash: [6, 5], width: 1.6, color: col('--muted') }, { x: w.t, y: w.vs, width: 3.2 }] }, { lab: 'i_{clamp}', color: ac, h: 1.1, ylim: [-3.4, 3.4], s: [{ x: w.t, y: w.ic, color: ac, width: 3.4 }] }, { lab: 'i_{sec}', color: s1, ylim: [-1, 27], s: [{ x: w.t, y: w.is, color: s1, width: 3.4 }] }] });
      const soft = o.is[o.st.lastIndexOf(1)] === 0, dv = o.vcmax - o.vcmin; ro.v(V(dv), dv > 40 ? 'warn' : ''); ro.p(V(o.pk)); ro.f((fr / o.p.fs).toFixed(2)); ro.t((1 / fr / off).toFixed(2)); ro.s(soft ? 'softly, before Q<sub>H</sub> opens' : 'after Q<sub>H</sub> opens', soft ? 'good' : ''); return g;
    },
  }, run(7)));

  // the live time-domain simulation that replaces the empty LTspice slide
  SIMS.acflive = (host, cfg) => K.lab(host, Object.assign({
    side: 440, h: cfg.h || 650,
    ctl: [{ id: 'p', label: 'Output power', min: 2, max: 100, step: 1, value: 65, fmt: (v) => v + ' W' }, cVin, { id: 'm', label: 'Magnetizing L<sub>m</sub>', min: 80, max: 1000, step: 10, value: 150, fmt: (v) => v + ' µH' }, cLk, { id: 'd', label: 'Dead time before Q<sub>L</sub> on', min: 40, max: 500, step: 10, value: 250, fmt: (v) => v + ' ns' }],
    ro: [{ id: 'z', label: 'v<sub>DS</sub> at turn-on' }, { id: 'v', label: 'Peak v<sub>DS</sub>' }, { id: 'n', label: 'Lowest i<sub>m</sub>' }, { id: 'w', label: 'Turn-on loss' }],
    steps: cfg.steps || [{ p: 65, v: 150, m: 150, k: 3, d: 250 }, { p: 65, m: 600, k: 3, d: 250 }, { p: 65, m: 1000, k: 12, d: 80 }, { p: 30, m: 1000, k: 12, d: 80 }, { p: 10, m: 150, k: 3, d: 250 }],
    draw({ ctx, cv, P, ro }) {
      const o = acf({ P: P.p, Vin: P.v, Lm: P.m * 1e-6, Lk: P.k * 1e-6, td2: P.d * 1e-9 }, 40), a = -0.45 * o.T, b = 0.95 * o.T, w = roll(o, a, b), s1 = col('--s1'), ac = col('--accent'), s4 = col('--s4'), ton = o.T - o.toff, vt = o.vend, ok = vt < 8;
      const g = K.stack(ctx, { x: 128, y: 8, w: cv.w - 150, h: cv.h - 50 }, { xlim: [a, b], fs: 19, gap: 18, xticks: [[0, 'Q_L off'], [ton, 'Q_L on']], bands: [{ x0: ton - P.d * 1e-9, x1: ton, color: col(ok ? '--good' : '--accent') + '22' }], rows: [
        { lab: 'v_{DS}', h: 1.3, ylim: [-15, 540], s: [{ x: w.t, y: w.vs, width: 3.2 }] },
        { lab: 'i_{Lk}, i_m', h: 1.4, color: ac, ylim: [-3.8, 4.1], s: [{ x: w.t, y: w.im, color: s4, width: 3.2 }, { x: w.t, y: w.ik, color: ac, width: 3.2 }] }, { lab: 'i_{sec}', color: s1, ylim: [-1, 40], s: [{ x: w.t, y: w.is, color: s1, width: 3.4 }] }] });
      ctx.font = '700 18px ' + K.font; ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillStyle = s4; K.ctext(ctx, 'i_m', g.X(b) - 6, g.rows[1].top + 12); ctx.fillStyle = ac; K.ctext(ctx, 'i_{Lk}', g.X(b) - 40, g.rows[1].top + 12);
      ctx.fillStyle = col(ok ? '--good' : '--bad'); ctx.beginPath(); ctx.arc(g.X(ton), g.rows[0].Y(vt), 9, 0, 7); ctx.fill();
      const W = 0.5 * o.p.Csw * vt * vt * o.p.fs; ro.z(ok ? '0 V: ZVS' : V(vt), ok ? 'good' : 'warn'); ro.v(V(o.pk)); ro.n(sg(o.imv, 2) + ' A'); ro.w(W < 0.02 ? '0 W' : W.toFixed(2) + ' W'); return g;
    },
  }, run(7)));

  const D_ = (v) => 120 / (120 + v), Iav = (p, v) => p / (v * D_(v)), dI_ = (v, fs, L) => (v * D_(v)) / (fs * L);
  function eRatio(kind, P) { const v = 150, C = 150e-12; if (kind === 'Lk') { const I = Iav(P, v) + dI_(v, 150e3, 1e-3) / 2; return (12e-6 * I * I) / (C * 270 * 270); } const I = Iav(P, v) - dI_(v, 150e3, 150e-6) / 2; return I >= 0 ? 0 : (153e-6 * I * I) / (C * (150 * 150 - 120 * 120)); }
  window.ACF.eRatio = eRatio;
  // which energy is there at which load; a point runs down from full load to light load
  SIMS.acflight = function (host, cfg) {
    const cv = K.canvas(cfg.w || 940, cfg.h || 600); host.append(cv.el); let k = cfg.all ? 1 : 0, tau = 0; const s1 = () => col('--s1'), ac = () => col('--accent');
    function paint() {
      cv.clear(); const ctx = cv.ctx, x = K.lin(1, 110, 220), B = { x: 84, y: 34, w: cv.w - 104, h: cv.h - 98 }, S = [{ x, y: x.map((p) => eRatio('Lk', p)), color: ac(), width: 4 }]; if (k >= 1) S.push({ x, y: x.map((p) => eRatio('Lm', p)), color: s1(), width: 4 });
      const Y = (v) => B.y + B.h - (v / 4) * B.h; ctx.fillStyle = col('--good') + '1e'; ctx.fillRect(B.x, B.y, B.w, Y(1) - B.y);
      const o = K.plot(ctx, B, { xlim: [0, 110], ylim: [0, 4], xticks: [0, 20, 40, 60, 80, 100], yticks: [0, 1, 2, 3, 4], xlabel: 'output power, W', ylabel: 'energy available / energy needed', ylabelOff: 56, series: S, hlines: [{ v: 1, color: col('--ink'), dash: [8, 6], width: 2 }] });
      ctx.font = '700 20px ' + K.font; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = col('--good'); ctx.fillText('ZVS', B.x + 12, o.Y(1) - 18); ctx.fillStyle = ac(); ctx.textAlign = 'right'; K.ctext(ctx, 'from L_{k}: falls with load', o.X(57), o.Y(1.95)); if (k >= 1) { ctx.fillStyle = s1(); K.ctext(ctx, 'from i_{m} < 0: grows at light load', o.X(77), o.Y(3.5)); }
      if (!K.still) { const p = 100 - 95 * (tau < 0.8 ? tau / 0.8 : 1), dot = (v, c) => { const y = Math.min(4, v); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(o.X(p), o.Y(y), 11, 0, 7); ctx.fill(); ctx.fillStyle = v >= 1 ? col('--good') : col('--bad'); ctx.textAlign = 'left'; ctx.fillText(v >= 1 ? 'ZVS' : 'hard', o.X(p) + 16, o.Y(y) + (y > 3.8 ? 16 : y < 0.3 ? -14 : 0)); }; dot(eRatio('Lk', p), ac()); if (k >= 1) dot(eRatio('Lm', p), s1()); }
    }
    const L = K.loop((dt) => { tau = (tau + dt / 9) % 1; paint(); });
    K.onTheme(paint); paint(); return { steps: cfg.all ? 0 : 1, step(q) { if (!cfg.all) k = q; tau = 0; paint(); }, start() { if (!K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); } };
  };

  // fixed frequency against a controlled negative valley
  SIMS.acftm = (host, cfg) => K.lab(host, Object.assign({
    side: 440, h: cfg.h || 560, ctl: [{ id: 'm', type: 'seg', label: 'Control', options: [['f', 'fixed 150 kHz'], ['t', 'fixed valley']], value: 'f' }, { id: 'p', label: 'Output power', min: 5, max: 100, step: 1, value: 65, fmt: (v) => v + ' W' }, cVin, { id: 'n', label: 'Valley, for “fixed valley”', min: 0.05, max: 0.6, step: 0.05, value: 0.2, fmt: (v) => '−' + v.toFixed(2) + ' A' }],
    ro: [{ id: 'f', label: 'Switching frequency' }, { id: 'l', label: 'Lowest i<sub>m</sub>' }, { id: 'r', label: 'RMS of i<sub>m</sub>' }, { id: 'z', label: 'Enough for ZVS?' }], steps: [{ m: 'f', p: 65, v: 150, n: 0.2 }, { m: 'f', p: 100 }, { m: 'f', p: 15 }, { m: 't', p: 100 }, { m: 't', p: 15 }],
    draw({ ctx, cv, P, ro }) {
      const L = 150e-6, D = D_(P.v), I = Iav(P.p, P.v), d = P.m === 'f' ? dI_(P.v, 150e3, L) : 2 * (I + P.n), T = (d * L) / (P.v * D), lo = I - d / 2, hi = I + d / 2, W = 2 / 150e3, x = [], y = []; for (let t = 0; t < W + T; t += T) { x.push(t, t + D * T); y.push(lo, hi); }
      const need = Math.sqrt(Math.max(0, (150e-12 * (P.v * P.v - 14400)) / 153e-6)), ac = col('--accent'), ok = lo < 0 && -lo >= need;
      const g = K.stack(ctx, { x: 100, y: 12, w: cv.w - 130, h: cv.h - 68 }, { xlim: [0, W], fs: 19, xlabel: 'time', xticks: [0, 3.33, 6.67, 10, 13.33].map((t) => [t * 1e-6, t ? t.toFixed(1) + ' µs' : '0']), rows: [{ lab: '', ylim: [-2.2, 4.4], yticks: [[-2, '−2 A'], [0, '0'], [2, '2 A'], [4, '4 A']], s: [{ x: [0, W], y: [I, I], color: col('--muted'), width: 2, dash: [8, 6], nodot: true }, { x, y, color: ac, width: 4 }] }] });
      ctx.fillStyle = col('--good') + '26'; ctx.fillRect(g.X(0), g.rows[0].Y(-need), g.X(W) - g.X(0), g.rows[0].Y(-2.2) - g.rows[0].Y(-need)); ctx.font = '700 19px ' + K.font; ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillStyle = col('--good'); ctx.fillText('low enough for ZVS', g.X(W) - 8, g.rows[0].Y(-1.95)); ctx.fillStyle = col('--muted'); ctx.textAlign = 'left'; ctx.fillText('dashed: average, set by the load', g.X(0) + 8, g.rows[0].Y(4.15)); ctx.fillStyle = ac; ctx.textAlign = 'right'; K.ctext(ctx, 'i_m', g.X(W) - 8, g.rows[0].Y(4.15));
      ro.f((1e-3 / T).toFixed(0) + ' kHz'); ro.l(sg(lo, 2) + ' A'); ro.r(Math.sqrt(I * I + (d * d) / 12).toFixed(2) + ' A'); ro.z(ok ? 'yes' : 'no', ok ? 'good' : 'warn'); return g;
    },
  }, run(7)));

  // needed negative current against the node capacitance
  SIMS.acfwbg = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 540, ctl: [cC, Object.assign({}, cVin, { value: 370 })], ro: [{ id: 'i', label: 'Negative current needed' }, { id: 'e', label: 'Loss if hard, 150 kHz' }, { id: 'f', label: 'Loss if hard, 500 kHz' }], steps: [{ c: 300, v: 370 }, { c: 100, v: 370 }],
    draw({ ctx, cv, P, ro }) {
      const x = K.lin(10, 500, 200), I = (c) => Math.sqrt((c * 1e-12 * Math.max(0, P.v * P.v - 14400)) / 153e-6), B = { x: 84, y: 20, w: cv.w - 104, h: cv.h - 84 };
      const o = K.plot(ctx, B, { xlim: [0, 500], ylim: [0, 0.8], xticks: [0, 100, 200, 300, 400, 500], yticks: [0, 0.2, 0.4, 0.6, 0.8], xlabel: 'capacitance at the switch node, pF', ylabel: 'negative current needed, A', ylabelOff: 62, series: [{ x, y: x.map(I), color: col('--accent'), width: 4 }] });
      ctx.fillStyle = col('--accent'); ctx.beginPath(); ctx.arc(o.X(P.c), o.Y(I(P.c)), 11, 0, 7); ctx.fill(); const E = 0.5 * P.c * 1e-12 * (P.v + 120) * (P.v + 120); ro.i(I(P.c).toFixed(2) + ' A'); ro.e((E * 150e3).toFixed(1) + ' W'); ro.f((E * 500e3).toFixed(1) + ' W');
    },
  });

  // core reset of the forward converter over several periods; the core on the right fills with flux
  SIMS.fwreset = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 560, ctl: [{ id: 'm', type: 'seg', label: 'Reset by', options: [['t', 'third winding'], ['r', 'RCD'], ['a', 'active clamp']], value: 't' }, { id: 'd', label: 'Duty cycle D', min: 0.1, max: 0.75, step: 0.01, value: 0.4, fmt: (v) => v.toFixed(2) }, { id: 'k', label: 'N<sub>p</sub>/N<sub>r</sub>, or V<sub>cl</sub>/V<sub>in</sub> for RCD', min: 0.5, max: 2.5, step: 0.05, value: 1, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 'v', label: 'Peak v<sub>DS</sub>' }, { id: 'x', label: 'Largest duty' }, { id: 's', label: 'Core', wide: 1 }], text: ' ', steps: [{ m: 't', d: 0.4, k: 1 }, { m: 't', d: 0.55, k: 1 }, { m: 't', d: 0.55, k: 1.5 }, { m: 'r', d: 0.55, k: 1.5 }, { m: 'a', d: 0.55, k: 1.5 }],
    draw({ ctx, cv, P, ro }) {
      const D = P.d, act = P.m === 'a', k = act ? D / (1 - D) : P.k, NP = 5, S = 0.8, x = [], v = [], f = []; let b = act ? -D / 2 : 0, xs = null; const put = (t, vd, q) => { x.push(t); v.push(vd); f.push(q); };
      for (let n = 0; n < NP; n++) { put(n, 0, b); if (xs == null && b + D > S) xs = n + (S - b) / 1; b += D; put(n + D, 0, b); const off = 1 - D, tr = act ? off : Math.min(off, Math.max(0, b) / k); put(n + D, 1 + k, b); b -= k * tr; put(n + D + tr, 1 + k, b); if (tr < off - 1e-9) { put(n + D + tr, 1, b); put(n + 1, 1, b); } }
      const s1 = col('--s1'), ac = col('--accent'), ok = act || D <= k / (1 + k) + 1e-9;
      const g = K.stack(ctx, { x: 100, y: 12, w: cv.w - 230, h: cv.h - 60 }, { xlim: [0, NP], fs: 19, gap: 26, xticks: [0, 1, 2, 3, 4, 5].map((t) => [t, t ? t + 'T' : '0']), rows: [
        { lab: '', color: s1, ylim: [-0.15, 4.2], yticks: [[1, 'V_{in}', 1], [2, '2V_{in}', 1], [3, '3V_{in}'], [4, '4V_{in}']], s: [{ x, y: v, color: s1, width: 3.4 }] },
        { lab: 'flux', h: 1.1, color: ac, ylim: [-0.45, 1.15], fill: { x, y: f, color: ac + '1e' }, s: [{ x: [0, NP], y: [S, S], color: col('--ink'), width: 2, dash: [8, 6], nodot: true }, { x, y: f, color: ac, width: 3.6 }] }] });
      ctx.font = '700 18px ' + K.font; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillStyle = col('--ink'); ctx.fillText('saturation (example)', g.X(0) + 8, g.rows[1].Y(S) - 5); ctx.fillStyle = s1; ctx.textBaseline = 'top'; K.ctext(ctx, 'v_{DS}', g.X(0) + 8, g.rows[0].top + 2); g.f = { x, y: f }; g.S = S;
      if (xs != null && !ok) { ctx.fillStyle = col('--bad'); ctx.beginPath(); ctx.arc(g.X(xs), g.rows[1].Y(S), 9, 0, 7); ctx.fill(); }
      host.querySelector('.modecap').innerHTML = act ? 'V<sub>r</sub> adjusts itself to D·V<sub>in</sub>/(1 − D). The flux centres on zero. The ratio slider has no effect.' : P.m === 'r' ? 'R<sub>cl</sub> sets the reset voltage. The energy becomes heat.' : 'The energy returns to V<sub>in</sub>.';
      ro.v((1 + k).toFixed(2) + ' V<sub>in</sub>'); ro.x(act ? 'no fixed limit' : (k / (1 + k)).toFixed(2)); ro.s(ok ? 'resets every period' : 'flux walks up: saturation', ok ? 'good' : 'warn'); return g;
    },
    live: 8, over({ ctx, g, tau, cv }) {
      const t = 5 * tau, q = K.at(g.f, t), r = g.rows[1], x0 = cv.w - 96, w = 74, y0 = r.Y(0), full = Math.abs(q) >= g.S, h = r.Y(0) - r.Y(q); K.cursor(ctx, g, t);
      ctx.save(); ctx.fillStyle = col(full ? '--bad' : '--accent') + (full ? 'cc' : '77'); ctx.fillRect(x0, y0 - h, w, h); ctx.strokeStyle = col('--ink2'); ctx.lineWidth = 2.4; ctx.strokeRect(x0, r.Y(g.S), w, r.Y(-0.45) - r.Y(g.S)); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + w, y0); ctx.lineWidth = 1.2; ctx.stroke(); ctx.font = '700 18px ' + K.font; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillStyle = col(full ? '--bad' : '--ink2'); ctx.fillText(full ? 'saturated' : 'core', x0 + w / 2, r.Y(g.S) - 6 - (full ? Math.max(0, h - (y0 - r.Y(g.S))) : 0)); ctx.restore();
    },
  });
})();
