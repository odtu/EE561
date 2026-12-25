/* Single-phase PFC: circuits, waveforms and labs. After the slides of Kaan Demirkoparan.
   Running example: 230 V, 50 Hz, 3.3 kW, Vo = 400 V, fs = 65 kHz, L = 380 µH, C = 2.35 mF. Every curve is computed here. */
(function () {
  'use strict';
  const PI = Math.PI, W = 100 * PI, VP = 230 * Math.SQRT2, VO = 400, FS = 65e3, TS = 1 / FS, LB = 380e-6, CB = 2.35e-3, P0 = 3300;
  const col = (n) => K.css(n), RED = '--accent', BLU = '--s1', GRN = '--s3', ORG = '--s4', MUT = '--muted', INK = '--ink';
  const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
  const sn = (ms) => Math.sin((W * ms) / 1e3), neg = (s) => String(s).replace('-', '−');

  // ================= models =================
  // rms value of harmonic n, and the usual numbers of a current sampled over one line cycle
  function hrm(y, n) { let a = 0, b = 0; const N = y.length; for (let k = 0; k < N; k++) { const t = (2 * PI * n * (k + 0.5)) / N; a += y[k] * Math.cos(t); b += y[k] * Math.sin(t); } return (Math.hypot(a, b) * 2) / N / Math.SQRT2; }
  function meas(y) { const N = y.length; let q = 0, p = 0; for (let k = 0; k < N; k++) { q += (y[k] * y[k]) / N; p += (y[k] * VP * Math.sin((2 * PI * (k + 0.5)) / N)) / N; } const i1 = hrm(y, 1); return { p, rms: Math.sqrt(q), i1, pf: p / (230 * Math.sqrt(q)), thd: Math.sqrt(Math.max(0, q - i1 * i1)) / i1, pk: Math.max(...y) }; }
  // diode bridge with capacitor: line impedance 0.5 mH + 0.5 Ω, 1 V per diode, resistive load that draws P on average
  const RC = {};
  function rect(C, P) {
    const key = C + '/' + P; if (RC[key]) return RC[key];
    const N = 4000, dt = 0.02 / N, i = [], vc = []; let r = 9e4 / P, v = 310, x = 0, mn = 999;
    for (let c = 0; c < 40; c++) { let pv = 0; for (let k = 0; k < N; k++) { const g = VP * Math.sin((2 * PI * (k + 0.5)) / N); x = Math.max(0, x + (dt * (Math.abs(g) - v - 2 - 0.5 * x)) / 5e-4); v += (dt * (x - v / r)) / C; pv += (v * v) / r / N; if (c === 39) { i.push(g >= 0 ? x : -x); vc.push(v); mn = Math.min(mn, v); } } r *= pv / P; }
    return (RC[key] = Object.assign({ i, vc, mn }, meas(i)));
  }
  // IEC 61000-3-2, odd harmonics: class A in A, class D in mA/W (capped by class A)
  const limA = (n) => ({ 3: 2.3, 5: 1.14, 7: 0.77, 9: 0.4, 11: 0.33, 13: 0.21 }[n] || (0.15 * 15) / n);
  const limD = (n, P) => Math.min(limA(n), (({ 3: 3.4, 5: 1.9, 7: 1, 9: 0.5, 11: 0.35 }[n] || 3.85 / n) * P) / 1000);
  // boost PFC, averaged voltage loop. Load steps from P1 to P2 after 2 s; the last line cycle is steady state at P2
  const VC = {};
  function vloop(f, P1, P2) {
    const key = [f, P1, P2] + ''; if (VC[key]) return VC[key];
    const N = 1000, dt = 0.02 / N, w = 2 * PI * f, Kp = (w * CB * VO * 3) / Math.sqrt(10), Ki = (Kp * w) / 3, i = [], pc = [], vs = [], t = [], vt = []; let v = VO, x = P1, mn = 999, mx = 0;
    for (let c = 0; c < 130; c++) for (let k = 0; k < N; k++) {
      const P = c >= 100 ? P2 : P1, s = Math.sin((2 * PI * (k + 0.5)) / N), e = VO - v, u = Kp * e + x, p = Math.min(4300, Math.max(0, u)); if (p === u) x += Ki * e * dt;
      v += (dt * (p * 2 * s * s - P)) / CB / v; if (c === 129) { i.push(((p * 2) / VP) * s); pc.push(p); vs.push(v); }
      if (c >= 98 && c < 118) { if (k % 10 === 0) { t.push((c - 100) * 20 + k / 50); vt.push(v); } if (c >= 100) { mn = Math.min(mn, v); mx = Math.max(mx, v); } }
    }
    return (VC[key] = Object.assign({ i, pc, vs, t, vt, mn, mx, Kp, Ki }, meas(i)));
  }
  const gKp = (fc, L) => (2 * PI * fc * (L || LB)) / VO; // current loop gain, PI zero at fc/10
  // current loop over a line cycle, one update per switching period, one period of computing delay
  function iline(fc, ff) {
    const Kp = gKp(fc), Ki = (Kp * 2 * PI * fc) / 10, N = 650, Ip = (Math.SQRT2 * P0) / 230, t = [], il = [], du = [], kn = [], pi = [], y = []; let i = 0, x = 0, d = 1, mx = 0;
    for (let c = 0; c < 12; c++) for (let k = 0; k < N; k++) {
      const v = VP * Math.sin((PI * k) / N), e = Ip * Math.sin((PI * k) / N) - i, F = ff ? 1 - (VP * Math.abs(Math.sin((PI * (k + 1)) / N))) / VO : 0, p = Kp * e + x, u = F + p, nd = Math.min(0.97, Math.max(0, u)); if (nd === u) x += Ki * e * TS;
      i = Math.max(0, i + (TS / LB) * (v - (1 - d) * VO)); d = nd;
      if (c > 9) { y.push(c % 2 ? -i : i); if (c === 10) { const q = k / 65; t.push(q); il.push(i); du.push(nd); kn.push(F); pi.push(nd - F); if (q > 0.7 && q < 9.3) mx = Math.max(mx, Math.abs(nd - F)); } }
    }
    return Object.assign({ t, il, du, kn, pi, mx, Ip }, meas(y));
  }
  const dDCM = (P, v) => Math.sqrt(((2 * LB * P) / 52900 / TS) * (1 - v / VO)), dCCM = (v) => 1 - v / VO;
  // losses in W of the power stage, representative devices of the author at 3.3 kW and 65 kHz
  function losses(top, P, fk) {
    const I = P / 230, Ip = I * Math.SQRT2, Io = P / VO, a = (4 * VP) / VO / 3 / PI, Is = Ip * Math.sqrt(0.5 - a), f = fk / 65, wi = 0.05 * I * I, core = 5;
    if (top === 0) return [['Diode bridge', 2 * (2 / PI) * Ip, 1], ['Boost diode (SiC)', 1.5 * Io], ['MOSFET conduction', 0.04 * Is * Is], ['Switching and E_{oss}', 0.5 * VO * (2 / PI) * Ip * 40e-9 * fk * 1e3 + f], ['Inductor', wi + core]];
    return [['Slow leg', 0.02 * I * I, 1], ['Fast leg, conduction', 0.035 * I * I], ['Fast leg, switching', 4.3 * f], ['Reverse recovery', top === 2 ? 10e-6 * VO * fk * 1e3 : 0, 2], ['Inductor', wi + core]];
  }
  function design(q) {
    const w = 2 * PI * 50, Re = (q.v * q.v) / q.p, I = q.p / q.v, Ip = I * Math.SQRT2, m = (Math.SQRT2 * q.v) / q.o, fs = q.f * 1e3, dI = 0.2 * Ip, g = m >= 0.5 ? 0.25 : m * (1 - m), L0 = (q.o * g) / fs / dI, L = Math.ceil(L0 * 1e5 - 1e-9) / 1e5, dp = (q.o * m * (1 - m)) / L / fs, Vm = 0.8 * q.o;
    const Ch = (2 * q.p * q.h * 1e-3) / (q.o * q.o - Vm * Vm), Cr = q.p / w / q.o / (0.05 * q.o), C0 = Math.max(Ch, Cr), un = C0 > 9.4e-4 ? 470 : 47, n = Math.ceil((C0 * 1e6) / un - 1e-9), C = n * un * 1e-6, a = (4 * m) / 3 / PI, Io = q.p / q.o, Id = Ip * Math.sqrt(a), fi = Math.min(4e3, fs / 16.25);
    const Kp = (2 * PI * fi * L) / q.o, Kv = (2 * PI * 10 * C * q.o * 3) / Math.sqrt(10);
    return { Re, I, Ip, m, dI, L, pk: Ip + dp / 2, Pb: (q.v * q.v) / 2 / L / fs, Ch, Cr, C, n, un, pp: q.p / w / C / q.o, Is: Ip * Math.sqrt(0.5 - a), Id, Ic: Math.sqrt(Id * Id - Io * Io), Il: Io / Math.SQRT2, fi, Kp, Ki: (Kp * 2 * PI * fi) / 10, pm: 84.3 - (540 * fi) / fs, Kv, Kiv: (Kv * 2 * PI * 10) / 3 };
  }
  // conduction modes at 300 W, 230 V: numbers for the inductor current
  const CM = (() => {
    const n = 2000, Ip = (300 * Math.SQRT2) / 230, m = VP / VO, S = Array.from({ length: n }, (_, k) => Math.sin((PI * (k + 0.5)) / n)), avg = (f) => S.reduce((a, s) => a + f(s), 0) / n, cyc = (f) => Array.from({ length: 2000 }, (_, k) => { const s = Math.sin((2 * PI * (k + 0.5)) / 2000); return Math.sign(s) * f(Math.abs(s)); });
    const Lc = VO / 4 / FS / (0.2 * Ip), dI = (s) => (VP * s * (1 - m * s)) / Lc / FS, Ton = (1 - m) / 50e3, Lb = ((52900 / 300) * Ton) / 2, d = 0.17, Ld = ((d * d * TS) / 2 / 300) * avg((s) => (VP * VP * s * s) / (1 - m * s)), pk = (s) => (VP * s * d * TS) / Ld, av = (s) => (((d * d * TS) / 2 / Ld) * VP * s) / (1 - m * s);
    return [
      { n: 'CCM', L: Lc, pk: Math.max(...S.map((s) => Ip * s + dI(s) / 2)), rms: Math.sqrt(avg((s) => (Ip * s) ** 2 + dI(s) ** 2 / 12)), thd: 0, f: '65 kHz', dI, avf: (s) => Ip * s, Ip },
      { n: 'CrCM', L: Lb, pk: 2 * Ip, rms: Math.sqrt(avg((s) => ((2 * Ip * s) ** 2) / 3)), thd: 0, f: '50 … 267 kHz', Ton, avf: (s) => Ip * s, Ip },
      { n: 'DCM', L: Ld, pk: pk(1), rms: Math.sqrt(avg((s) => ((pk(s) ** 2 / 3) * d) / (1 - m * s))), thd: meas(cyc(av)).thd, f: '65 kHz', d, avf: av, pkf: pk, Ip },
    ];
  })();
  window.PFC = { meas, hrm, rect, limA, limD, vloop, iline, dDCM, dCCM, losses, design, gKp, CM };

  // ================= drawing helpers =================
  document.head.append(K.h('style', { html: 'html .slide .sch .lbl,html .slide .sch .vtxt{font-size:21px} html .slide .sch .capv{font-size:18px} html .slide .sch .lbl.sm{font-size:18px} .bdg .ah{fill:var(--ink2)} .slide .bdg .lbl{font-size:23px} .bdg .hi .box{stroke:var(--accent);stroke-width:4} .bdg .hi .wire{stroke:var(--accent);stroke-width:4.5} .bdg .hi .ah{fill:var(--accent)} .slide .bdg .hi .lbl,.slide .bdg .lbl.hi{fill:var(--accent)} .bdg .ctl{fill:none;stroke:var(--muted);stroke-width:2;stroke-dasharray:9 8} .p1 .fxr.t .fxc{padding:8px 12px 10px;flex:1 1 auto} .p1 .fxr.t .fxc .eq{font-size:24px} [data-sim="circfig"] .fig figcaption{min-height:4.1em} table.tb.cm td,table.tb.cm th{padding:5px 12px} .p1 table.tb.cm{font-size:22px} .p1 .tb.cm th{font-size:19px}' }));
  // stacked rows with a coloured title over each row; r.t = [['text','--color'], ...]
  function rows(ctx, box, o) {
    const g = K.stack(ctx, box, Object.assign({ gap: 46, fs: 20, labx: 56 }, o)); ctx.save(); ctx.font = '700 20px ' + K.font; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    o.rows.forEach((r, i) => { let x = box.x; for (const [t, c] of r.t || []) { ctx.fillStyle = col(c || INK); x += K.ctext(ctx, t, x, g.rows[i].top - 17) + 16; } });
    ctx.restore(); return g;
  }
  const note = (ctx, t, x, y, c, al, sz) => { ctx.save(); ctx.font = `700 ${sz || 19}px ${K.font}`; ctx.fillStyle = col(c || INK); ctx.textAlign = al || 'left'; ctx.textBaseline = 'middle'; const w = K.ctext(ctx, t, x, y); ctx.restore(); return w; };
  const ball = (ctx, x, y, c) => { ctx.fillStyle = col(c || RED); ctx.beginPath(); ctx.arc(x, y, 8.5, 0, 7); ctx.fill(); ctx.fillStyle = col('--paper'); ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); };
  const tk = (a, line) => a.map((v) => (Array.isArray(v) ? v : [v, neg(v), line === 0 ? 0 : 1]));
  const MS20 = tk([0, 5, 10, 15, 20], 0), MS10 = tk([0, 2.5, 5, 7.5, 10], 0), T20 = lin(0, 20, 401), T10 = lin(0, 10, 401);
  const every = (y, n) => y.filter((_, k) => k % n === 0);
  const sl = (id, label, min, max, step, value, fmt, x) => Object.assign({ id, label, min, max, step, value, fmt }, x);
  const seg = (id, label, options, value) => ({ id, type: 'seg', label, options, value });

  // ================= circuits =================
  const HD = { rot: 90, len: 100 }, HL = { rot: -90, len: 110 };
  const bridge = (xa, xb) => [['d', 'D1', xa, 145, { len: 110, lab: 'D_1' }], ['d', 'D2', xa, 355, { len: 110, lab: 'D_2' }], ['d', 'D3', xb, 145, { len: 110, lab: 'D_3' }], ['d', 'D4', xb, 355, { len: 110, lab: 'D_4' }]];
  const bwires = (xa, xb) => [['D1.a', [xa, 90], [xb, 90], 'D3.a'], ['D2.b', [xa, 410], [xb, 410], 'D4.b'], ['D1.b', 'D2.a'], ['D3.b', 'D4.a']];
  CIRCS.rect = {
    title: 'Diode bridge with capacitor', vb: '0 40 690 415',
    parts: [['S', 'Vg', 60, 250, { len: 80, lab: 'v_g', side: 'left', dx: 4 }], ['L', 'Ls', 132, 210, { rot: -90, len: 100, lab: 'L_s' }], ...bridge(230, 350), ['C', 'C', 490, 250, { side: 'left' }], ['R', 'R', 600, 250, { lab: 'Load' }]],
    wires: [['Vg.a', 'Ls.a'], ['Ls.b', [230, 210]], ['Vg.b', [350, 290]], ...bwires(230, 350), [[350, 90], [600, 90], 'R.a'], [[490, 90], 'C.a'], [[350, 410], [600, 410], 'R.b'], ['C.b', [490, 410]]],
    dots: [[230, 210], [350, 290], [350, 90], [490, 90], [350, 410], [490, 410]], labels: [[132, 246, 'i_g →', {}], [616, 96, 'v_o', { an: 'start' }]],
    states: {
      p: { flow: [['Vg', [60, 210], 'Ls', [230, 210], 'D1', [230, 90], [490, 90], 'C', [490, 410], [350, 410], 'D4', [350, 290], [60, 290], 'Vg.b'], { p: [[490, 90], [600, 90], 'R', [600, 410], [490, 410]], c: 2 }] },
      n: { flow: [['Vg', [60, 290], [350, 290], 'D3', [350, 90], [490, 90], 'C', [490, 410], [230, 410], 'D2', [230, 210], 'Ls', [60, 210]], { p: [[490, 90], [600, 90], 'R', [600, 410], [490, 410]], c: 2 }] },
      o: { flow: [{ p: ['C', [490, 90], [600, 90], 'R', [600, 410], [490, 410], 'C.b'], c: 2 }] },
    },
  };
  const bp = ['Vg', [60, 210], [170, 210], 'D1', [170, 90], 'L', [510, 90]], bpr = [[290, 410], 'D4', [290, 290], [60, 290], 'Vg.b'], bn = ['Vg', [60, 290], [290, 290], 'D3', [290, 90], 'L', [510, 90]], bnr = [[170, 410], 'D2', [170, 210], [60, 210]];
  const cl = { p: ['C', [710, 90], [800, 90], 'R', [800, 410], [710, 410], 'C.b'], c: 2 };
  CIRCS.bpfc = {
    title: 'Boost PFC rectifier', vb: '0 40 890 415',
    parts: [['S', 'Vg', 60, 250, { len: 80, lab: 'v_g', side: 'left', dx: 4 }], ...bridge(170, 290), ['L', 'L', 405, 90, HL], ['sw', 'S', 510, 250], ['d', 'D', 610, 90, HD], ['C', 'C', 710, 250, { side: 'left' }], ['R', 'R', 800, 250, { lab: 'Load' }]],
    wires: [['Vg.a', [170, 210]], ['Vg.b', [290, 290]], ...bwires(170, 290), [[290, 90], 'L.a'], ['L.b', 'D.b'], [[510, 90], 'S.a'], ['S.b', [510, 410]], ['D.a', [800, 90], 'R.a'], [[710, 90], 'C.a'], [[290, 410], [800, 410], 'R.b'], ['C.b', [710, 410]]],
    dots: [[170, 210], [290, 290], [290, 90], [510, 90], [710, 90], [290, 410], [510, 410], [710, 410]], labels: [[112, 196, 'i_g →', {}], [405, 128, 'i_L →', {}], [816, 96, 'V_o', { an: 'start' }]],
    states: {
      pon: { on: ['S'], flow: [[...bp, 'S', [510, 410], ...bpr], cl] }, pof: { flow: [[...bp, 'D', [800, 90], 'R', [800, 410], ...bpr]] },
      non: { on: ['S'], flow: [[...bn, 'S', [510, 410], ...bnr], cl] }, nof: { flow: [[...bn, 'D', [800, 90], 'R', [800, 410], ...bnr]] },
    },
  };
  const tA = ['Vg', [60, 200], 'L', [310, 200]], tAr = [[470, 430], 'S4', [470, 300], [60, 300], 'Vg.b'], tB = ['Vg', [60, 300], [470, 300], 'S3', [470, 70]], tBr = [[310, 200], 'L', [60, 200]], tl = { p: ['C', [620, 70], [710, 70], 'R', [710, 430], [620, 430], 'C.b'], c: 2 };
  CIRCS.totem = {
    title: 'Totem-pole bridgeless PFC', vb: '0 30 800 440',
    parts: [['S', 'Vg', 60, 250, { len: 100, lab: 'v_g', side: 'left', dx: 4 }], ['L', 'L', 180, 200, HL], ['sw', 'S1', 310, 125, { len: 110, lab: 'S_1', val: 'GaN' }], ['sw', 'S2', 310, 375, { len: 110, lab: 'S_2', val: 'GaN' }], ['sw', 'S3', 470, 125, { len: 110, lab: 'S_3', val: 'Si' }], ['sw', 'S4', 470, 375, { len: 110, lab: 'S_4', val: 'Si' }], ['C', 'C', 620, 250, { side: 'left' }], ['R', 'R', 710, 250, { lab: 'Load' }]],
    wires: [['Vg.a', 'L.a'], ['L.b', [310, 200]], ['Vg.b', [470, 300]], ['S1.b', 'S2.a'], ['S3.b', 'S4.a'], ['S1.a', [710, 70], 'R.a'], ['S2.b', [710, 430], 'R.b'], [[620, 70], 'C.a'], ['C.b', [620, 430]]],
    dots: [[310, 200], [470, 300], [470, 70], [470, 430], [620, 70], [620, 430]], labels: [[180, 238, 'i_L →', {}], [726, 76, 'V_o', { an: 'start' }], [310, 460, 'fast leg, 65 kHz', { cls: 'capv' }], [482, 460, 'slow leg, 50 Hz', { cls: 'capv' }]],
    states: {
      p1: { on: ['S2', 'S4'], flow: [[...tA, 'S2', [310, 430], ...tAr], tl] }, p2: { on: ['S1', 'S4'], flow: [[...tA, 'S1', [310, 70], [710, 70], 'R', [710, 430], ...tAr]] },
      n1: { on: ['S1', 'S3'], flow: [[...tB, [310, 70], 'S1', ...tBr], tl] }, n2: { on: ['S2', 'S3'], flow: [[...tB, [710, 70], 'R', [710, 430], [310, 430], 'S2', ...tBr]] },
    },
  };
  // fast leg alone, positive half cycle: the three steps of reverse recovery
  const lr = [[60, 390], 'V_in.b'], la = ['V_in', [60, 220], 'L', [270, 220]];
  CIRCS.leg = {
    title: 'Fast leg at turn-on of S2', vb: '-20 30 510 400',
    parts: [['V', 'V_in', 60, 305, { len: 90, lab: 'v_{in}', side: 'left' }], ['L', 'L', 165, 220, HL], ['sw', 'S1', 270, 140, { len: 120, lab: 'S_1' }], ['sw', 'S2', 270, 315, { len: 120, lab: 'S_2' }], ['C', 'C', 410, 230, { lab: 'V_o' }]],
    wires: [['V_in.a', [60, 220], 'L.a'], ['L.b', [270, 220]], ['S1.b', 'S2.a'], ['S1.a', [270, 70], [410, 70], 'C.a'], ['C.b', [410, 390], [60, 390], 'V_in.b'], ['S2.b', [270, 390]]], dots: [[270, 220], [270, 390]], labels: [[165, 258, 'i_L →', {}]],
    states: {
      a: { flow: [[...la, 'S1:d', [270, 70], [410, 70], 'C', [410, 390], ...lr]] },
      b: { on: ['S2'], flow: [[...la, 'S2', [270, 390], ...lr], { p: ['C', [410, 70], [270, 70], 'S1:d', [270, 220]], c: 2 }, { p: [[290, 390], [410, 390], 'C.b'], c: 2, arrow: false }], txt: [[352, 50, 'Q_{rr}', {}]] },
      c: { on: ['S2'], flow: [[...la, 'S2', [270, 390], ...lr]] },
    },
  };

  // ================= mode explorers =================
  MODES.rect = (() => {
    const R = rect(330e-6, 300), N = 4000, on = R.i.map((v) => Math.abs(v) > 0.01); let a = 0; while (!on[a]) a++; let b = a; while (on[b]) b++; const ta = a / 200, tb = b / 200, s = tb - 10, n0 = Math.round(s * 200);
    const x = [], ig = [], vo = [], vg = []; for (let k = n0; k <= n0 + N; k += 5) { const j = ((k % N) + N) % N; x.push(k / 200); ig.push(R.i[j]); vo.push(R.vc[j]); vg.push(Math.abs(VP * sn(k / 200))); }
    return {
      c: 'rect', waves: () => ({ xlim: [s, s + 20], left: 150, labx: 72, fs: 20, gap: 22, xticks: [0, 5, 10, 15].map((v) => [v, v + ' ms']), rows: [{ lab: '|v_g|, v_o', h: 1, ylim: [0, 345], yticks: [[0, '0'], [325, '325 V', 1]], s: [{ x, y: vg, color: col(BLU), width: 2.4 }, { x, y: vo, color: col(INK), width: 3.4 }] }, { lab: 'i_g', color: col(RED), h: 1.3, ylim: [-10.5, 10.5], yticks: [[-8, '−8 A', 1], [0, '0'], [8, '8 A', 1]], s: [{ x, y: ig, color: col(RED), width: 3.4 }] }] }),
      modes: [
        { st: 'o', n: 'All diodes off', eq: 'C·dv<sub>o</sub>/dt = −v<sub>o</sub>/R', x0: s, x1: ta, t: 'All diodes off', cap: '|v<sub>g</sub>| is below v<sub>o</sub>. The capacitor alone feeds the load and <b>the grid delivers nothing</b>.' },
        { st: 'p', n: 'Positive pulse', eq: 'v<sub>g</sub> − L<sub>s</sub>·di<sub>g</sub>/dt ≈ v<sub>o</sub>', x0: ta, x1: tb, t: 'Positive pulse: D1 and D4', cap: 'Near the peak the grid rises above v<sub>o</sub>. The energy for 10 ms flows in <b>' + (tb - ta).toFixed(1) + ' ms</b>.' },
        { st: 'o', n: 'All diodes off', eq: 'C·dv<sub>o</sub>/dt = −v<sub>o</sub>/R', x0: tb, x1: ta + 10, t: 'All diodes off', cap: 'The capacitor discharges again until the next peak.' },
        { st: 'n', n: 'Negative pulse', eq: '−v<sub>g</sub> + L<sub>s</sub>·di<sub>g</sub>/dt ≈ v<sub>o</sub>', x0: ta + 10, x1: tb + 10, t: 'Negative pulse: D3 and D2', cap: 'The other diode pair conducts. The capacitor is charged in the same direction.' },
      ],
    };
  })();
  // one switching period at +250 V and one at −250 V, 3.3 kW
  const V1 = 250, D1 = 1 - V1 / VO, I1 = (V1 * P0) / 52900, DI = (V1 * D1 * TS) / LB, NaNy = (o) => ({ x: [o.x[0] - 1e-6, ...o.x, o.x[o.x.length - 1] + 1e-6], y: [NaN, ...o.y, NaN] });
  const X1 = [0, D1, 1], Y1 = [I1 - DI / 2, I1 + DI / 2, I1 - DI / 2], HT = [[0, '0'], [D1, 'DT_s'], [1, 'T_s'], [1 + D1, 'T_s + DT_s'], [2, '2T_s']];
  const gate = (lab, q, c) => ({ lab, h: 0.45, ylim: [-0.1, 1.25], s: [{ x: [0, D1, D1, 1, 1, 1 + D1, 1 + D1, 2], y: [q[0], q[0], q[1], q[1], q[2], q[2], q[3], q[3]], color: col(c || INK), width: 3 }] });
  const half = (y, sg) => [NaNy({ x: X1, y }), NaNy({ x: X1.map((v) => v + 1), y: y.map((v) => v * sg) })];
  const LBL = { xlim: [0, 2], left: 100, labx: 62, fs: 20, gap: 16, xticks: HT };
  MODES.bpfc = {
    c: 'bpfc',
    waves() {
      const c = col(RED);
      return Object.assign({}, LBL, { rows: [gate('S', [1, 0, 1, 0]), { lab: 'i_L', color: c, h: 1.1, ylim: [0, 20], yticks: tk([0, [I1, I1.toFixed(1) + ' A', 1]]), s: [{ x: [...X1, 1 + D1, 2], y: [...Y1, Y1[1], Y1[2]], color: c, width: 3.6 }] },
        { lab: 'i_D', color: col(GRN), h: 0.9, ylim: [-1, 20], yticks: [[0, '0']], s: [{ x: [0, D1, D1, 1, 1, 1 + D1, 1 + D1, 2], y: [0, 0, Y1[1], Y1[2], 0, 0, Y1[1], Y1[2]], color: col(GRN), width: 3.2 }] },
        { lab: 'i_g', color: col(BLU), h: 1.6, ylim: [-20, 20], yticks: tk([[-I1, '−' + I1.toFixed(1) + ' A', 1], [0, '0'], [I1, I1.toFixed(1) + ' A', 1]]), s: half(Y1, -1).map((q) => Object.assign(q, { color: col(BLU), width: 3.6 })) }] });
    },
    modes: [
      { st: 'pon', n: 'v<sub>g</sub> &gt; 0, S on', eq: 'L·di<sub>L</sub>/dt = |v<sub>g</sub>|', x0: 0, x1: D1, t: 'Positive half, S on', cap: 'D1, L, S and D4 carry the current. The inductor charges from the grid. <b>C alone feeds the load.</b>' },
      { st: 'pof', n: 'v<sub>g</sub> &gt; 0, S off', eq: 'L·di<sub>L</sub>/dt = |v<sub>g</sub>| − V<sub>o</sub>', x0: D1, x1: 1, t: 'Positive half, S off', cap: 'The inductor pushes its current through D to the output. V<sub>o</sub> is higher than |v<sub>g</sub>|, so i<sub>L</sub> falls.' },
      { st: 'non', n: 'v<sub>g</sub> &lt; 0, S on', eq: 'L·di<sub>L</sub>/dt = |v<sub>g</sub>|', x0: 1, x1: 1 + D1, t: 'Negative half, S on', cap: 'Now D3 and D2 conduct. <b>The grid current is reversed, the inductor current is not.</b>' },
      { st: 'nof', n: 'v<sub>g</sub> &lt; 0, S off', eq: 'L·di<sub>L</sub>/dt = |v<sub>g</sub>| − V<sub>o</sub>', x0: 1 + D1, x1: 2, t: 'Negative half, S off', cap: 'The boost stage works as before. Two bridge diodes are always in the path.' },
    ],
  };
  MODES.totem = {
    c: 'totem',
    waves() {
      const c = col(RED);
      return Object.assign({}, LBL, { rows: [gate('S_1', [0, 1, 1, 0], GRN), gate('S_2', [1, 0, 0, 1], GRN), gate('S_3', [0, 0, 1, 1], BLU), gate('S_4', [1, 1, 0, 0], BLU),
        { lab: 'i_L', color: c, h: 1.9, ylim: [-20, 20], yticks: tk([[-I1, '−' + I1.toFixed(1) + ' A', 1], [0, '0'], [I1, I1.toFixed(1) + ' A', 1]]), s: half(Y1, -1).map((q) => Object.assign(q, { color: c, width: 3.6 })) }] });
    },
    modes: [
      { st: 'p1', n: 'v<sub>g</sub> &gt; 0, charge L', eq: 'L·di<sub>L</sub>/dt = v<sub>g</sub>', x0: 0, x1: D1, t: 'Positive half, S2 is the boost switch', cap: 'S2 and S4 put the grid voltage on L. S4 stays on for the whole half cycle.' },
      { st: 'p2', n: 'v<sub>g</sub> &gt; 0, feed the load', eq: 'L·di<sub>L</sub>/dt = v<sub>g</sub> − V<sub>o</sub>', x0: D1, x1: 1, t: 'Positive half, S1 replaces the diode', cap: 'The current flows <b>upwards</b> through the channel of S1 to the output.' },
      { st: 'n1', n: 'v<sub>g</sub> &lt; 0, charge L', eq: 'L·di<sub>L</sub>/dt = v<sub>g</sub>', x0: 1, x1: 1 + D1, t: 'Negative half, S1 is the boost switch', cap: 'The slow leg has changed from S4 to S3. S1 and S2 have <b>exchanged their roles</b>.' },
      { st: 'n2', n: 'v<sub>g</sub> &lt; 0, feed the load', eq: 'L·di<sub>L</sub>/dt = v<sub>g</sub> + V<sub>o</sub>', x0: 1 + D1, x1: 2, t: 'Negative half, S2 replaces the diode', cap: 'The load current keeps its direction. Only two switches are in the path, and no diode.' },
    ],
  };

  // ================= labs =================
  const cur = ({ ctx, g, tau }) => { if (g && g.box) K.cursor(ctx, g, g.o.xlim[0] + (g.o.xlim[1] - g.o.xlim[0]) * tau); };

  SIMS.pfpf = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 740, live: 9, over: cur,
    ctl: [sl('a', 'Phase angle φ<sub>1</sub>', 0, 90, 1, 0, (v) => v + '°'), sl('h', '3rd harmonic, I<sub>3</sub>/I<sub>1</sub>', 0, 100, 1, 0, (v) => v + ' %'), sl('k', '5th harmonic, I<sub>5</sub>/I<sub>1</sub>', 0, 100, 1, 0, (v) => v + ' %'), seg('m', 'Power curve', [[0, 'whole current'], [1, '3rd harmonic only']], 0)],
    ro: [{ id: 'd', label: 'cos φ<sub>1</sub>' }, { id: 'q', label: '1/√(1 + THD²)' }, { id: 'pf', label: 'Power factor' }, { id: 'p', label: 'Average power / (V·I<sub>1</sub>)' }], text: 'Peak of the voltage and of the fundamental current = 1. The harmonics have the signs of a rectifier pulse.',
    steps: cfg.steps || [{ a: 0, h: 0, k: 0, m: 0 }, { a: 60, h: 0, k: 0, m: 0 }, { a: 0, h: 80, k: 50, m: 0 }, { a: 0, h: 80, k: 50, m: 1 }],
    draw({ ctx, cv, P, ro }) {
      const a = (P.a * PI) / 180, u = (t) => (W * t) / 1e3 - a, h3 = (t) => (-P.h / 100) * Math.sin(3 * u(t)), h5 = (t) => (P.k / 100) * Math.sin(5 * u(t)), i = (t) => Math.sin(u(t)) + h3(t) + h5(t), y = T20.map(i), p = T20.map((t) => 2 * sn(t) * (P.m ? h3(t) : i(t))), avg = P.m ? 0 : Math.cos(a), th = Math.hypot(P.h, P.k) / 100, q = 1 / Math.sqrt(1 + th * th);
      const g = rows(ctx, { x: 80, y: 34, w: cv.w - 94, h: cv.h - 84 }, { xlim: [0, 20], xticks: MS20, xlabel: 'time, ms', rows: [
        { t: [['voltage', BLU], ['current', RED], ['its fundamental (dashed)', MUT]], h: 1.15, ylim: [-2.6, 2.6], yticks: tk([-2, -1, 0, 1, 2]), s: [{ x: T20, y: T20.map(sn), color: col(BLU), width: 3 }, { x: T20, y: T20.map((t) => Math.sin(u(t))), color: col(MUT), dash: [9, 7], width: 2.4, nodot: 1 }, { x: T20, y, color: col(RED), width: 3.8 }] },
        { t: [[P.m ? 'power of the 3rd harmonic alone' : 'instantaneous power v·i', ORG], ['average (dashed)', INK]], h: 1, ylim: P.m ? [-2.2, 2.2] : [-2.2, 4.8], yticks: tk([-2, 0, 2, ...(P.m ? [] : [4])]), fill: [{ x: T20, y: p, color: col(ORG) + '30' }], s: [{ x: T20, y: p, color: col(ORG), width: 3.4 }, { x: [0, 20], y: [avg, avg], color: col(INK), dash: [9, 7], width: 2.6, nodot: 1 }] }] });
      ro.d(Math.cos(a).toFixed(2)); ro.q(q.toFixed(2)); ro.pf((q * Math.cos(a)).toFixed(2), q * Math.cos(a) > 0.95 ? 'good' : 'warn'); ro.p(avg.toFixed(2)); return g;
    },
  });

  SIMS.pfiec = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 740,
    ctl: [sl('p', 'Load power P', 75, 600, 5, 300, (v) => v + ' W'), sl('c', 'Capacitor C', 100, 1000, 10, 330, (v) => v + ' µF'), seg('k', 'Limits', [['D', 'Class D'], ['A', 'Class A']], 'D')],
    ro: [{ id: 'pf', label: 'Power factor' }, { id: 't', label: 'THD of the current' }, { id: 'i', label: 'Peak current' }, { id: 'v', label: 'Lowest DC voltage' }, { id: 'r', label: 'Harmonics 3 to 13', wide: 1 }], text: 'Diode bridge with capacitor. Line impedance 0.5 mH and 0.5 Ω, 1 V per diode.',
    steps: cfg.steps || [{ p: 300, c: 330, k: 'D' }, { p: 300, c: 1000, k: 'D' }, { p: 300, c: 330, k: 'A' }, { p: 600, c: 660, k: 'A' }],
    draw({ ctx, cv, P, ro }) {
      const R = rect(P.c * 1e-6, P.p), n = [3, 5, 7, 9, 11, 13], v = n.map((q) => hrm(R.i, q)), L = n.map((q) => (P.k === 'D' ? limD(q, P.p) : limA(q))), w1 = Math.round(cv.w * 0.47), x = lin(0, 19.95, 400), im = Math.max(10, Math.ceil(R.pk / 5) * 5), Ip = (P.p * Math.SQRT2) / 230;
      rows(ctx, { x: 70, y: 34, w: w1 - 84, h: cv.h - 84 }, { xlim: [0, 20], xticks: MS20, xlabel: 'time, ms', rows: [{ t: [['|v_g|', BLU], ['v_o, V', INK]], h: 0.9, ylim: [0, 345], yticks: tk([0, 100, 200, 300]), s: [{ x, y: x.map((t) => Math.abs(VP * sn(t))), color: col(BLU), width: 2.4 }, { x, y: every(R.vc, 10), width: 3.4 }] }, { t: [['i_g, A', RED], ['needed for PF = 1', MUT]], h: 1.2, ylim: [-im * 1.05, im * 1.05], yticks: tk([-im, -im / 2, 0, im / 2, im]), s: [{ x, y: x.map((t) => Ip * sn(t)), color: col(MUT), dash: [8, 6], width: 2.4 }, { x, y: every(R.i, 10), color: col(RED), width: 3.4 }] }] });
      const B = { x: w1 + 70, y: 34, w: cv.w - w1 - 82, h: cv.h - 84 }, top = K.niceMax(Math.max(...v, L[0]) * 1.12), sw = B.w / n.length, sp = [0.05, 0.1, 0.25, 0.5, 1].find((q) => top / q <= 6.01) || 2;
      const o = K.plot(ctx, B, { xlim: [0, 6], ylim: [0, top], yticks: lin(0, Math.floor(top / sp + 1e-6) * sp, Math.floor(top / sp + 1e-6) + 1).map((q) => [q, q.toFixed(sp < 0.5 ? 2 : 1)]) });
      note(ctx, 'harmonic, A rms', B.x, 17, INK, 'left', 20); note(ctx, 'limit', B.x + B.w - 4, 17, INK, 'right', 20); ctx.fillStyle = col(INK); ctx.fillRect(B.x + B.w - 86, 15, 34, 5);
      n.forEach((q, i) => { const cx = B.x + sw * (i + 0.5), bad = v[i] > L[i]; ctx.fillStyle = col(bad ? RED : GRN); ctx.fillRect(cx - sw * 0.3, o.Y(v[i]), sw * 0.6, B.y + B.h - o.Y(v[i])); ctx.fillStyle = col(INK); ctx.fillRect(cx - sw * 0.42, o.Y(L[i]) - 2.5, sw * 0.84, 5); note(ctx, v[i].toFixed(2), cx, (Math.abs(o.Y(v[i]) - o.Y(L[i])) < 34 ? Math.min(o.Y(v[i]), o.Y(L[i])) : o.Y(v[i])) - 16, bad ? RED : GRN, 'center', 18); note(ctx, 'n = ' + q, cx, B.y + B.h + 17, MUT, 'center', 18); });
      const f = v.filter((q, i) => q > L[i]).length; ro.pf(R.pf.toFixed(2), 'warn'); ro.t((100 * R.thd).toFixed(0) + ' %', 'warn'); ro.i(R.pk.toFixed(1) + ' A'); ro.v(R.mn.toFixed(0) + ' V'); ro.r(f ? f + ' of 6 above the limit' : 'all below the limit', f ? 'warn' : 'good');
    },
  });

  SIMS.pfre = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 740, live: 9, over: cur, ctl: [sl('p', 'Power P', 100, 3300, 10, 3300, (v) => v + ' W'), sl('v', 'Line voltage', 90, 265, 5, 230, (v) => v + ' V rms')],
    ro: [{ id: 'r', label: 'R<sub>e</sub> = V<sub>rms</sub>²/P' }, { id: 'i', label: 'I<sub>rms</sub> = P/V<sub>rms</sub>' }, { id: 'k', label: 'Peak current' }, { id: 'm', label: 'Peak power' }], text: 'Ideal PFC without loss, 50 Hz.', steps: cfg.steps || [{ p: 3300, v: 230 }, { p: 1100, v: 230 }, { p: 1100, v: 115 }],
    draw({ ctx, cv, P, ro }) {
      const Ip = (Math.SQRT2 * P.p) / P.v, V = Math.SQRT2 * P.v, y = T20.map((t) => Ip * sn(t)), pw = T20.map((t) => (P.p / 1e3) * (1 - Math.cos((2 * W * t) / 1e3))), pm = K.niceMax((2 * P.p) / 1e3), im = Math.max(10, Math.ceil(Ip / 10) * 10);
      const g = rows(ctx, { x: 80, y: 34, w: cv.w - 94, h: cv.h - 84 }, { xlim: [0, 20], xticks: MS20, xlabel: 'time, ms', rows: [{ t: [['v_{in}, V', BLU]], h: 0.9, ylim: [-390, 390], yticks: tk([-300, 0, 300]), s: [{ x: T20, y: T20.map((t) => V * sn(t)), color: col(BLU), width: 3.4 }] }, { t: [['i_{in} = v_{in}/R_e, A', RED]], ylim: [-im * 1.08, im * 1.08], yticks: tk([-im, 0, im]), s: [{ x: T20, y, color: col(RED), width: 3.8 }] },
        { t: [['p_{in} = v_{in}·i_{in}, kW', ORG], ['average P (dashed)', INK]], h: 1.1, ylim: [0, pm * 1.05], yticks: tk([0, pm / 2, pm]), fill: [{ x: T20, y: pw, color: col(ORG) + '30' }], s: [{ x: T20, y: pw, color: col(ORG), width: 3.4 }, { x: [0, 20], y: [P.p / 1e3, P.p / 1e3], dash: [9, 7], width: 2.6, nodot: 1 }] }] });
      ro.r(((P.v * P.v) / P.p).toFixed(1) + ' Ω'); ro.i((P.p / P.v).toFixed(1) + ' A'); ro.k(Ip.toFixed(1) + ' A'); ro.m(((2 * P.p) / 1e3).toFixed(1) + ' kW'); return g;
    },
  });

  // buck or boost behind the bridge: where can the input current follow the line voltage?
  SIMS.pfwhy = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 740, ctl: [seg('m', 'Stage behind the bridge', [[0, 'buck'], [1, 'boost']], 0), sl('o', 'Output voltage V<sub>o</sub>', 50, 450, 5, 150, (v) => v + ' V')],
    ro: [{ id: 'c', label: 'Controlled part of the cycle' }, { id: 'p', label: 'Power factor' }, { id: 'd', label: 'Duty at the line peak', wide: 1 }], text: '230 V line, peak 325 V. Average current of a switching period; same power in all cases.', steps: cfg.steps || [{ m: 0, o: 150 }, { m: 0, o: 80 }, { m: 1, o: 400 }, { m: 1, o: 280 }],
    draw({ ctx, cv, P, ro }) {
      const ok = (v) => (P.m ? v <= P.o : v >= P.o), N = 2000, S = Array.from({ length: N }, (_, k) => Math.sin((PI * (k + 0.5)) / N)), on = S.filter((s) => ok(VP * s)), a = on.reduce((q, s) => q + s * s, 0) / N, G = P0 / (VP * VP * Math.max(a, 1e-3)), c = on.length / N, full = c > 0.999;
      const Ip = P.m ? (P0 * Math.SQRT2) / 230 : G * VP, im = P.m ? 30 : Math.max(30, Math.ceil(Ip / 10) * 10), y = T20.map((t) => { const s = sn(t); return ok(Math.abs(VP * s)) ? Ip * s : P.m ? NaN : 0; }), xl = Math.asin(Math.min(1, P.o / VP)) / W * 1e3, bad = P.m ? (P.o < VP ? [[xl, 10 - xl], [10 + xl, 20 - xl]] : []) : P.o >= VP ? [[0, 20]] : [[0, xl], [10 - xl, 10 + xl], [20 - xl, 20]];
      const s1 = []; let q = { x: [], y: [] }; T20.forEach((t, k) => { if (Number.isNaN(y[k])) { if (q.x.length) s1.push(q); q = { x: [], y: [] }; } else { q.x.push(t); q.y.push(y[k]); } }); if (q.x.length) s1.push(q);
      rows(ctx, { x: 80, y: 34, w: cv.w - 94, h: cv.h - 84 }, { xlim: [0, 20], xticks: MS20, xlabel: 'time, ms', bands: bad.map(([x0, x1]) => ({ x0, x1, color: col(RED) + '1f' })), rows: [{ t: [['|v_{in}|, V', BLU], ['V_o (dashed)', INK], [bad.length ? (P.m ? 'shaded: |v_{in}| > V_o, no control' : 'shaded: |v_{in}| < V_o, no current') : '', RED]], ylim: [0, 470], yticks: tk([0, 100, 200, 300, 400]), s: [{ x: T20, y: T20.map((t) => Math.abs(VP * sn(t))), color: col(BLU), width: 3.6 }, { x: [0, 20], y: [P.o, P.o], dash: [10, 7], width: 3 }] },
        { t: [['input current, A', RED], ['a pure sine (dashed)', MUT]], h: 1.1, ylim: [-im * 1.08, im * 1.08], yticks: tk([-im, 0, im]), s: [{ x: T20, y: T20.map((t) => ((P0 * Math.SQRT2) / 230) * sn(t)), color: col(MUT), dash: [8, 7], width: 2.4 }, ...s1.map((z) => ({ x: z.x, y: z.y, color: col(RED), width: 4 }))] }] });
      ro.c((100 * c).toFixed(0) + ' %', full ? 'good' : 'warn'); ro.p(P.m ? (full ? '1.00' : 'below 1') : c ? Math.sqrt(2 * a).toFixed(3) : 'no current', full ? 'good' : 'warn'); ro.d(P.m ? (P.o > VP ? 'D = 1 − 325/' + P.o + ' = ' + (1 - VP / P.o).toFixed(2) : 'D = 0: the diode conducts alone') : P.o < VP ? 'D = ' + P.o + '/325 = ' + (P.o / VP).toFixed(2) : 'not possible');
    },
  });

  // ripple at one instant of the half cycle (left) and over the half cycle (right)
  SIMS.pfrip = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 740, ctl: [sl('t', 'Instant in the half cycle', 0.1, 5, 0.01, 2.11, (v) => v.toFixed(2) + ' ms'), sl('v', 'Line voltage', 90, 265, 5, 230, (v) => v + ' V rms'), sl('l', 'Inductor L', 150, 800, 10, 380, (v) => v + ' µH')],
    ro: [{ id: 'v', label: '|v<sub>in</sub>| now' }, { id: 'd', label: 'Duty D now' }, { id: 'r', label: 'Ripple ΔI now' }, { id: 'm', label: 'Largest ripple' }], text: 'V<sub>o</sub> = 400 V, f<sub>s</sub> = 65 kHz. Input current 14.35 A rms in all cases.',
    steps: cfg.steps || [{ t: 2.11, v: 230, l: 380 }, { t: 5, v: 230, l: 380 }, { t: 0.4, v: 230, l: 380 }, { t: 2.11, v: 230, l: 190 }, { t: 5, v: 115, l: 380 }],
    draw({ ctx, cv, P, ro }) {
      const V = Math.SQRT2 * P.v, L = P.l * 1e-6, Ip = 20.29, r = (s) => (V * s * (1 - (V * s) / VO)) / L / FS, s0 = sn(P.t), v = V * s0, D = 1 - v / VO, dI = r(s0), av = Ip * s0, w1 = Math.round(cv.w * 0.44), mx = Math.max(...T10.map((t) => r(sn(t)))), pk = Math.max(4, Math.ceil(mx / 2) * 2);
      const lo = av - dI / 2, hi = av + dI / 2, c = av, g1 = rows(ctx, { x: 72, y: 34, w: w1 - 90, h: cv.h - 84 }, { xlim: [0, 2], xticks: [[0, '0'], [D, 'DT_s'], [1, 'T_s'], [2, '2T_s']], xlabel: 'time', rows: [
        { t: [['voltage on L, V', BLU]], h: 0.8, ylim: [-420, 420], yticks: tk([-400, -200, 0, 200, 400]), fill: [{ x: [0, D], y: [v, v], color: col(BLU) + '26' }], s: [{ x: [0, D, D, 1, 1, 1 + D, 1 + D, 2], y: [v, v, v - VO, v - VO, v, v, v - VO, v - VO], color: col(BLU), width: 3.2 }] },
        { t: [['i_L, A', RED], ['average (dashed)', MUT]], h: 1.1, ylim: [c - 5.2, c + 5.2], yticks: tk([[lo, lo.toFixed(1), 1], [hi, hi.toFixed(1), 1]]), s: [{ x: [0, 2], y: [av, av], color: col(MUT), dash: [8, 7], width: 2.4 }, { x: [0, D, 1, 1 + D, 2], y: [lo, hi, lo, hi, lo], color: col(RED), width: 4.2 }] }] });
      note(ctx, 'ΔI = ' + dI.toFixed(2) + ' A', g1.X(1.98), g1.rows[1].top + 20, RED, 'right', 21);
      const up = T10.map((t) => Ip * sn(t) + r(sn(t)) / 2), dn = T10.map((t) => Math.max(0, Ip * sn(t) - r(sn(t)) / 2)), RR = T10.map((t) => r(sn(t)));
      const g2 = rows(ctx, { x: w1 + 66, y: 34, w: cv.w - w1 - 80, h: cv.h - 84 }, { xlim: [0, 10], xticks: MS10, xlabel: 'time, ms', rows: [
        { t: [['i_L over the half cycle, A', RED]], h: 1.1, ylim: [0, 27], yticks: tk([0, 10, 20]), fill: [{ x: [...T10, ...T10.slice().reverse()], y: [...up, ...dn.slice().reverse()], color: col(RED) + '3a' }], s: [{ x: T10, y: up, color: col(RED), width: 1.6 }, { x: T10, y: dn, color: col(RED), width: 1.6 }, { x: T10, y: T10.map((t) => Ip * sn(t)), color: col(RED), width: 3.4 }] },
        { t: [['ripple ΔI, A', INK]], h: 0.9, ylim: [0, pk * 1.12], yticks: tk([0, pk / 2, pk]), s: [{ x: T10, y: RR, width: 3.6 }] }] });
      for (const t of [P.t, 10 - P.t]) { ball(ctx, g2.X(t), g2.rows[0].Y(Ip * sn(t)), RED); ball(ctx, g2.X(t), g2.rows[1].Y(dI), INK); if (t > 4.99) break; }
      ro.v(v.toFixed(0) + ' V'); ro.d(D.toFixed(2)); ro.r(dI.toFixed(2) + ' A'); ro.m(mx.toFixed(2) + ' A'); 
    },
  });

  SIMS.pfcap = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 740, ctl: [sl('c', 'Capacitor C', 0.5, 4, 0.01, 2.35, (v) => v.toFixed(2) + ' mF'), sl('p', 'Power P', 500, 3300, 50, 3300, (v) => v + ' W'), seg('w', 'Hold-up case', [[0, 'nominal'], [1, 'worst case']], 0)],
    ro: [{ id: 'r', label: 'Ripple, 100 Hz' }, { id: 'e', label: 'Energy in and out' }, { id: 'h', label: 'Hold-up to 320 V' }, { id: 'u', label: 'Share of stored energy' }], text: 'Worst case: C is 20 % low and the mains fails at the bottom of the ripple.',
    steps: cfg.steps || [{ c: 2.35, p: 3300, w: 0 }, { c: 1.31, p: 3300, w: 0 }, { c: 2.35, p: 3300, w: 1 }, { c: 3.1, p: 3300, w: 1 }],
    draw({ ctx, cv, P, ro }) {
      const C = P.c * 1e-3 * (P.w ? 0.8 : 1), pp = P.p / W / C / VO, v0 = P.w ? VO - pp / 2 : VO, th = ((C * (v0 * v0 - 320 * 320)) / 2 / P.p) * 1e3, w1 = Math.round(cv.w * 0.52), k = P.p / 1e3, pw = T20.map((t) => k * (1 - Math.cos((2 * W * t) / 1e3))), vo = T20.map((t) => VO - (pp / 2) * Math.sin((2 * W * t) / 1e3)), r = Math.max(10, Math.ceil(pp / 20) * 10 + 5);
      const g = rows(ctx, { x: 70, y: 34, w: w1 - 84, h: cv.h - 84 }, { xlim: [0, 20], xticks: MS20, xlabel: 'time, ms', rows: [{ t: [['p_{in}', ORG], ['load P, kW', INK]], ylim: [0, 7], yticks: tk([0, 2, 4, 6]), s: [{ x: T20, y: pw, color: col(ORG), width: 3.6 }, { x: [0, 20], y: [k, k], dash: [9, 7], width: 2.8 }] }, { t: [['v_o, V', BLU]], ylim: [VO - r, VO + r], yticks: tk([VO - r + 5, VO, VO + r - 5]), s: [{ x: T20, y: vo, color: col(BLU), width: 3.8 }] }] });
      const G = g.rows[0], Yb = G.Y(k), fillA = (a, b, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(g.X(a), Yb); for (const t of lin(a, b, 60)) ctx.lineTo(g.X(t), G.Y(k * (1 - Math.cos((2 * W * t) / 1e3)))); ctx.lineTo(g.X(b), Yb); ctx.fill(); }; fillA(2.5, 7.5, col(ORG) + '45'); fillA(12.5, 17.5, col(ORG) + '45'); fillA(7.5, 12.5, col(BLU) + '30'); fillA(0, 2.5, col(BLU) + '30'); fillA(17.5, 20, col(BLU) + '30');
      if (k > 2) { note(ctx, 'ΔW', g.X(5), (Yb + G.Y(2 * k)) / 2, ORG, 'center', 21); note(ctx, 'ΔW', g.X(10), (Yb + G.Y(0)) / 2, BLU, 'center', 21); }
      const x = [-5, 0, ...lin(0, 34, 200)], y = x.map((t) => (t <= 0 ? v0 : Math.sqrt(Math.max(0, v0 * v0 - (2 * P.p * t * 1e-3) / C)))), yn = x.map((t) => (t <= 0 ? VO : Math.sqrt(Math.max(0, VO * VO - (2 * P.p * t * 1e-3) / (P.c * 1e-3)))));
      const h = rows(ctx, { x: w1 + 66, y: 34, w: cv.w - w1 - 80, h: cv.h - 84 }, { xlim: [-5, 30], xticks: tk([0, 10, 20, 30], 0), xlabel: 'time after the mains fails, ms', bands: [{ x0: 0, x1: 20, color: col(GRN) + '16' }], rows: [{ t: [['v_o after a mains failure, V', BLU]], ylim: [280, 410], yticks: tk([280, 300, 320, 340, 360, 380, 400]), s: [{ x: [-5, 30], y: [320, 320], color: col(RED), dash: [9, 7], width: 3 }, ...(P.w ? [{ x, y: yn, color: col(MUT), dash: [6, 6], width: 2.6 }] : []), { x, y, color: col(BLU), width: 4.2 }] }] });
      if (th < 30) ball(ctx, h.X(th), h.rows[0].Y(320), RED); note(ctx, 'limit 320 V', h.X(-4.4), h.rows[0].Y(320) + 18, RED); note(ctx, '20 ms wanted', h.X(10), h.rows[0].Y(284), GRN, 'center');
      ro.r(pp.toFixed(1) + ' V p-p', pp > 20 ? 'warn' : ''); ro.e((P.p / W).toFixed(1) + ' J'); ro.h(th.toFixed(1) + ' ms', th >= 19.95 ? 'good' : 'warn'); ro.u(((100 * P.p) / W / (0.5 * C * VO * VO)).toFixed(1) + ' %');
    },
  });

  // ---------- block diagram of the two loops ----------
  const BLK = {
    vb: '0 20 1400 640',
    b: [['pw', 100, 90, 170, 84, 'Grid and\nbridge'], ['bst', 470, 90, 250, 84, 'Boost stage\nL, S, D'], ['cap', 850, 90, 130, 84, 'C, 400 V'], ['ld', 1230, 90, 130, 84, 'Load'], ['ff', 760, 280, 250, 62, 'Feed-forward\n1 − |v_{in}|/v_o'], ['pii', 590, 410, 180, 78, 'Current PI\nfast, 4 kHz'], ['pwm', 930, 410, 110, 66, 'PWM'], ['dv', 640, 570, 150, 78, '÷ V_{rms}²'], ['piv', 890, 570, 180, 78, 'Voltage PI\nslow, 10 Hz']],
    sum: [['si', 410, 410, '+'], ['sd', 760, 410, '+'], ['mu', 410, 570, '×'], ['sv', 1120, 570, '+']],
    l: [['pw', [[185, 90], [345, 90]]], ['pw', [[595, 90], [785, 90]]], ['pw', [[915, 90], [1165, 90]]],
      ['vi', [[240, 90], [240, 570], [388, 570]]], ['vf', [[240, 280], [635, 280]]], ['il', [[370, 132], [370, 380], [395, 394]]], ['vo', [[1120, 90], [1120, 548]]], ['vof', [[1120, 280], [885, 280]]],
      ['ref', [[1290, 570], [1142, 570]]], ['ev', [[1098, 570], [980, 570]]], ['pc', [[800, 570], [715, 570]]], ['gg', [[565, 570], [432, 570]]], ['ir', [[410, 548], [410, 432]]], ['ei', [[432, 410], [500, 410]]], ['dp', [[680, 410], [738, 410]]], ['df', [[760, 311], [760, 388]]], ['dd', [[782, 410], [875, 410]]], ['gt', [[930, 377], [930, 200], [500, 200], [500, 132]]]],
    dot: [[240, 90], [240, 280], [1120, 90], [1120, 280]],
    t: [[228, 178, '|v_{in}|', 'end', 'vi'], [358, 178, 'i_L', 'end', 'il'], [1134, 178, 'v_o', 'start', 'vo'], [1300, 577, '400 V', 'start', 'ref'], [1040, 556, 'error', 'middle', 'ev'], [757, 556, 'p_{cmd}', 'middle', 'pc'], [500, 556, 'G = 1/R_e', 'middle', 'gg'], [424, 496, 'i_{ref}', 'start', 'ir'], [710, 396, 'd_{PI}', 'middle', 'dp'], [828, 396, 'd', 'middle', 'dd'], [720, 188, 'gate of S', 'middle', 'gt'], [386, 368, '−', 'middle', 'il'], [1096, 546, '−', 'middle', 'vo'], [388, 448, '+', 'middle', 'ir'], [1150, 550, '+', 'middle', 'ref'], [1378, 650, 'digital controller', 'end', '']],
    hl: { 1: ['vi', 'il', 'vo'], 2: ['vo', 'ref', 'sv', 'ev', 'piv', 'pc'], 3: ['vi', 'mu', 'dv', 'gg', 'ir'], 4: ['il', 'si', 'ei', 'pii', 'dp', 'sd', 'dd', 'pwm', 'gt', 'ff', 'df', 'vf', 'vof'] },
    run: [[[[1120, 90], [1120, 570], [410, 570], [410, 410], [930, 410], [930, 200], [500, 200], [500, 90], [1120, 90]], 12, '--s1'], [[[370, 90], [370, 380], [410, 410], [930, 410], [930, 200], [500, 200], [500, 90], [370, 90]], 3.2, '--flow']],
  };
  SIMS.pfblk = function (host) {
    const D = BLK, sv = K.s('svg', { class: 'sch bdg', viewBox: D.vb, role: 'img', 'aria-label': 'Control of the boost PFC' }), E = {}; host.style.minHeight = 0;
    const put = (id, e) => { (E[id] = E[id] || []).push(e); sv.append(e); };
    sv.append(K.s('rect', { class: 'ctl', x: 205, y: 222, width: 1180, height: 410, rx: 10 }));
    for (const [id, p] of D.l) { const n = p.length, a = p[n - 2], b = p[n - 1], r = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / PI; put(id, K.s('g', {}, K.s('polyline', { class: 'wire', points: K.pts(p) }), K.s('path', { class: 'ah', d: 'M-15,-7.5 L0,0 L-15,7.5 Z', transform: `translate(${b[0]},${b[1]}) rotate(${r})` }))); }
    for (const [x, y] of D.dot) sv.append(K.s('circle', { class: 'dot', cx: x, cy: y, r: 5 }));
    for (const [id, x, y, w, h, t] of D.b) { const g = K.s('g', {}, K.s('rect', { class: 'box', x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 4, fill: 'var(--panel)', stroke: 'var(--ink2)', 'stroke-width': 2.4 })); t.split('\n').forEach((q, i, a) => g.append(K.stext({ class: 'lbl', x, y: y + 7 + (i - (a.length - 1) / 2) * 27, 'text-anchor': 'middle' }, q))); put(id, g); }
    for (const [id, x, y, s] of D.sum) put(id, K.s('g', {}, K.s('circle', { class: 'box', cx: x, cy: y, r: 22, fill: 'var(--panel)', stroke: 'var(--ink2)', 'stroke-width': 2.4 }), K.s('text', { class: 'lbl', x, y: y + 8, 'text-anchor': 'middle', text: s === '×' ? '×' : 'Σ' })));
    for (const [x, y, t, an, id] of D.t) put(id || '_', K.stext({ class: 'lbl', x, y, 'text-anchor': an }, t));
    host.append(sv); const ks = Object.keys(D.hl).map(Number);
    const rs = D.run.map(([p, sec, c]) => { const el = K.s('circle', { r: 10, fill: `var(${c})`, stroke: 'var(--paper)', 'stroke-width': 2.5, cx: p[0][0], cy: p[0][1] }), q = [0]; for (let i = 1; i < p.length; i++) q.push(q[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); if (!K.still) sv.append(el); return { p, q, sec, el, t: 0 }; });
    const L = K.loop((dt) => rs.forEach((r) => { r.t = (r.t + dt / r.sec) % 1; const s = r.t * r.q[r.q.length - 1]; let i = 1; while (r.q[i] < s) i++; const u = (s - r.q[i - 1]) / (r.q[i] - r.q[i - 1]); r.el.setAttribute('cx', r.p[i - 1][0] + u * (r.p[i][0] - r.p[i - 1][0])); r.el.setAttribute('cy', r.p[i - 1][1] + u * (r.p[i][1] - r.p[i - 1][1])); }));
    return { steps: Math.max(...ks), step(k) { const on = new Set(D.hl[k] || []); for (const id in E) E[id].forEach((e) => e.classList.toggle('hi', on.has(id))); }, start() { if (!K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); } };
  };

  SIMS.pfil = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 740, ctl: [sl('f', 'Design crossover f<sub>c</sub>', 1, 12, 0.5, 4, (v) => v.toFixed(1) + ' kHz')],
    ro: [{ id: 'c', label: 'Real crossover' }, { id: 'm', label: 'Phase margin' }, { id: 'p', label: 'K<sub>p</sub>, 1/A' }, { id: 'i', label: 'K<sub>i</sub>, 1/(A·s)' }, { id: 'o', label: 'Overshoot of the step', wide: 1 }], text: 'V<sub>o</sub> = 400 V, L = 380 µH, f<sub>s</sub> = 65 kHz. Dashed: phase without delay.', steps: cfg.steps || [{ f: 4 }, { f: 8 }, { f: 11 }, { f: 2 }],
    draw({ ctx, cv, P, ro }) {
      const X = K.cx, fc = P.f * 1e3, Kp = gKp(fc), Ki = (Kp * 2 * PI * fc) / 10, G = (del) => (s) => { const z = X.mul(X.add([Kp, 0], X.div([Ki, 0], s)), X.div([VO, 0], X.mul(s, [LB, 0]))), a = -s[1] * 1.5 * TS * del; return X.mul(z, [Math.cos(a), Math.sin(a)]); }, b = K.bode(G(1), 100, 30000, 400), b0 = K.bode(G(0), 100, 30000, 400), m = K.margins(b), w1 = Math.round(cv.w * 0.56), lc = Math.log10(m.fc), F = [[2, '100'], [3, '1 k'], [4, '10 k']];
      const g = rows(ctx, { x: 72, y: 34, w: w1 - 86, h: cv.h - 84 }, { xlim: [2, 4.45], xticks: F, xlabel: 'frequency, Hz', rows: [{ t: [['loop gain, dB', BLU]], ylim: [-25, 65], yticks: tk([-20, 0, 20, 40, 60]), s: [{ x: b.lf, y: b.mag, color: col(BLU), width: 3.8 }] }, { t: [['phase, degrees', RED]], ylim: [-275, -75], yticks: tk([[-270, '−270', 1], [-180, '−180', 1], [-90, '−90', 1]]), s: [{ x: b0.lf, y: b0.ph, color: col(MUT), dash: [8, 7], width: 2.6 }, { x: b.lf, y: b.ph.map((v) => Math.max(v, -280)), color: col(RED), width: 3.8 }] }] });
      const x = g.X(lc); ctx.strokeStyle = col(INK); ctx.lineWidth = 1.6; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.moveTo(x, g.rows[0].Y(0)); ctx.lineTo(x, g.rows[1].Y(-180)); ctx.stroke(); ctx.setLineDash([]); ball(ctx, x, g.rows[0].Y(0), BLU); ball(ctx, x, g.rows[1].Y(-180 + m.pm), RED);
      if (m.pm > 0) { ctx.strokeStyle = col(GRN); ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x, g.rows[1].Y(-180)); ctx.lineTo(x, g.rows[1].Y(-180 + m.pm) + 9); ctx.stroke(); } note(ctx, 'margin ' + neg(m.pm.toFixed(0)) + '°', x - 14, g.rows[1].Y(-180) + 22, m.pm > 44 ? GRN : RED, 'right', 21);
      const t = [-0.1, 0, 0], y = [10, 10, 10]; let i = 10, q = 0, d = 0, mx = 10; for (let k = 0; k < 85; k++) { const e = 12 - i, n = Kp * e + q; q += Ki * e * TS; i += (TS / LB) * VO * d; d = n; t.push((k + 1) * TS * 1e3); y.push(i); mx = Math.max(mx, i); }
      rows(ctx, { x: w1 + 62, y: 34, w: cv.w - w1 - 76, h: cv.h - 84 }, { xlim: [-0.1, 1.2], xticks: [[0, '0'], [0.5, '0.5'], [1, '1']], xlabel: 'time, ms', rows: [{ t: [['i_L after a 2 A step, A', RED]], ylim: [8.8, 15.2], yticks: tk([9, 10, 11, 12, 13, 14, 15]), s: [{ x: [-0.1, 0, 0, 1.2], y: [10, 10, 12, 12], color: col(MUT), dash: [8, 7], width: 2.6 }, { x: t, y, color: col(RED), width: 4 }] }] });
      ro.c((m.fc / 1e3).toFixed(1) + ' kHz'); ro.m(neg(m.pm.toFixed(0)) + '°', m.pm > 44 ? 'good' : 'warn'); ro.p(Kp.toFixed(4)); ro.i(Ki.toFixed(0)); ro.o(m.pm <= 0 ? 'grows, unstable' : ((100 * (mx - 12)) / 2).toFixed(0) + ' %', mx > 13 ? 'warn' : '');
    },
  });

  SIMS.pfff = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 740, live: 9, over: cur, ctl: [seg('m', 'Controller', [[0, 'PI only'], [1, 'PI + feed-forward']], 0), sl('f', 'Current loop crossover', 1, 8, 0.5, 4, (v) => v.toFixed(1) + ' kHz')],
    ro: [{ id: 't', label: 'THD, switching ripple excluded' }, { id: 'p', label: 'Power factor' }, { id: 'x', label: 'Largest share of the PI in d', wide: 1 }], text: '3.3 kW, 230 V. One value per switching period, one period of delay. The PI share is read from 0.7 to 9.3 ms.', steps: cfg.steps || [{ m: 0, f: 2 }, { m: 0, f: 4 }, { m: 1, f: 4 }],
    draw({ ctx, cv, P, ro }) {
      const r = iline(P.f * 1e3, P.m);
      const g = rows(ctx, { x: 72, y: 34, w: cv.w - 86, h: cv.h - 84 }, { xlim: [0, 10], xticks: MS10, xlabel: 'time, ms', rows: [
        { t: [['i_L', RED], ['reference (dashed), A', MUT]], h: 1.2, ylim: [0, 30], yticks: tk([0, 10, 20, 30]), s: [{ x: r.t, y: r.t.map((t) => r.Ip * sn(t)), color: col(INK), dash: [8, 7], width: 2.6, nodot: 1 }, { x: r.t, y: r.il, color: col(RED), width: 3.8 }] },
        { t: [['duty d', INK], P.m ? ['of it feed-forward (shaded)', BLU] : ['all of it from the PI (shaded)', RED]], h: 1, ylim: [0, 1.05], yticks: tk([0, 0.5, 1]), fill: [{ x: r.t, y: P.m ? r.kn : r.du, color: (P.m ? col(BLU) : col(RED)) + '35' }], s: [{ x: r.t, y: r.du, width: 3.4 }] },
        P.m ? { t: [['part of the PI, larger scale', RED]], h: 0.8, ylim: [-0.028, 0.028], yticks: tk([[-0.02, '−0.02', 1], [0, '0'], [0.02, '0.02', 1]]), s: [{ x: r.t, y: r.pi, color: col(RED), width: 3.2 }] } : { t: [['current error, reference − i_L, A', INK]], h: 0.8, ylim: [-15, 15], yticks: tk([-10, 0, 10]), s: [{ x: r.t, y: r.t.map((t, k) => r.Ip * sn(t) - r.il[k]), width: 3.2 }] }] });
      ro.t((100 * r.thd).toFixed(1) + ' %', r.thd < 0.03 ? 'good' : 'warn'); ro.p(r.pf.toFixed(3)); ro.x(P.m ? '±' + r.mx.toFixed(3) : 'the whole duty', P.m ? 'good' : 'warn'); return g;
    },
  });

  SIMS.pfsam = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 740, ctl: [sl('x', 'Sampling instant', 0, 1, 0.01, 0.5, (v) => v.toFixed(2) + ' T<sub>s</sub>'), seg('m', 'Load', [[0, '3.3 kW, CCM'], [1, '330 W, DCM']], 0)],
    ro: [{ id: 's', label: 'Sampled value' }, { id: 'a', label: 'True average' }, { id: 'e', label: 'Error' }, { id: 'k', label: 'Corrected, × t<sub>base</sub>/T<sub>s</sub>' }], text: '|v<sub>in</sub>| = 200 V, D = 0.5 in CCM. S is on around the valley of the carrier.', steps: cfg.steps || [{ x: 0.5, m: 0 }, { x: 0.75, m: 0 }, { x: 0.5, m: 1 }],
    draw({ ctx, cv, P, ro }) {
      const d = P.m ? dDCM(330, 200) : 0.5, av = (200 * (P.m ? 330 : P0)) / 52900, dI = ((200 / LB) * d) * TS, f = (x) => { const u = (((x - 0.5 + d / 2) % 1) + 1) % 1; if (P.m) return u < d ? (dI * u) / d : u < 2 * d ? dI * (2 - u / d) : 0; return u < d ? av - dI / 2 + (dI * u) / d : av + dI / 2 - (dI * (u - d)) / (1 - d); }, X = lin(0, 2, 801), y = X.map(f), v = f(P.x), e = 100 * (v / av - 1);
      const g = rows(ctx, { x: 80, y: 34, w: cv.w - 112, h: cv.h - 74 }, { xlim: [0, 2], xticks: [[0, 'peak'], [0.5, 'valley'], [1, 'peak'], [1.5, 'valley'], [2, 'peak']], bands: [0.5, 1.5].map((c) => ({ x0: c - d / 2, x1: c + d / 2, color: col(GRN) + '1c' })), rows: [
        { t: [['PWM carrier', INK], ['duty (dashed)', BLU], ['shaded: S on', GRN]], h: 0.6, ylim: [0, 1.05], yticks: tk([0, 1]), s: [{ x: [0, 0.5, 1, 1.5, 2], y: [1, 0, 1, 0, 1], width: 3 }, { x: [0, 2], y: [d, d], color: col(BLU), dash: [8, 7], width: 2.8 }] },
        { t: [['i_L, A', RED], ['true average (dashed)', MUT]], h: 1.4, ylim: P.m ? [0, 3.6] : [9.4, 15.6], yticks: tk(P.m ? [0, 1, 2, 3] : [10, 11, 12, 13, 14, 15]), s: [{ x: [0, 2], y: [av, av], color: col(MUT), dash: [9, 7], width: 2.8 }, { x: X, y, color: col(RED), width: 4 }] }] });
      for (const x of [P.x, P.x + 1]) { ctx.strokeStyle = col(BLU); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(g.X(x), g.box.y); ctx.lineTo(g.X(x), g.box.y + g.box.h); ctx.stroke(); ball(ctx, g.X(x), g.rows[1].Y(v), BLU); }
      const sh = P.m ? Math.min(1, d / 0.5) : 1; ro.s(v.toFixed(2) + ' A'); ro.a(av.toFixed(2) + ' A'); ro.e(Math.abs(e) < 0.6 ? 'none' : (e > 0 ? '+' : '−') + Math.abs(e).toFixed(0) + ' %', Math.abs(e) < 0.6 ? 'good' : 'warn'); ro.k((v * sh).toFixed(2) + ' A', Math.abs(v * sh - av) < 0.02 ? 'good' : 'warn');
    },
  });

  SIMS.pfvl = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 740, ctl: [sl('f', 'Voltage loop crossover f<sub>c</sub>', 3, 60, 1, 10, (v) => v + ' Hz')],
    ro: [{ id: 't', label: 'THD, simulated' }, { id: 'r', label: 'Rule f<sub>c</sub>/200 Hz' }, { id: 'm', label: 'Lowest v<sub>o</sub>' }, { id: 'k', label: 'K<sub>p</sub>' }], text: 'C = 2.35 mF, 3.3 kW, ideal current loop. Right: the load steps from 1.65 to 3.3 kW.', steps: cfg.steps || [{ f: 10 }, { f: 40 }, { f: 3 }, { f: 10 }],
    draw({ ctx, cv, P, ro }) {
      const r = vloop(P.f, 1650, 3300), x = lin(0, 19.9, 200), w1 = Math.round(cv.w * 0.54), i3 = r.i, a3 = (() => { let a = 0, b = 0; const N = i3.length; for (let k = 0; k < N; k++) { const t = (6 * PI * (k + 0.5)) / N; a += (i3[k] * Math.cos(t) * 2) / N; b += (i3[k] * Math.sin(t) * 2) / N; } return [a, b]; })(), pk = every(r.pc, 5).map((v) => v / 1e3);
      rows(ctx, { x: 66, y: 34, w: w1 - 80, h: cv.h - 84 }, { xlim: [0, 20], xticks: MS20, xlabel: 'time, ms', rows: [
        { t: [['v_o, V', BLU], ['reference (dashed)', MUT]], h: 0.8, ylim: [389.5, 409], yticks: tk([394, 400, 406]), s: [{ x: [0, 20], y: [400, 400], color: col(MUT), dash: [8, 7], width: 2.4 }, { x, y: every(r.vs, 5), color: col(BLU), width: 3.4 }] },
        { t: [['p_{cmd}, kW', ORG], ['load (dashed)', MUT]], h: 0.9, ylim: [1.4, 5.2], yticks: tk([2, 3.3, 5]), s: [{ x: [0, 20], y: [3.3, 3.3], color: col(MUT), dash: [8, 7], width: 2.4 }, { x, y: pk, color: col(ORG), width: 3.6 }] },
        { t: [['i_{in}', RED], ['ideal sine', MUT], ['3rd harmonic, A', INK]], h: 1.5, ylim: [-28, 28], yticks: tk([-20, 0, 20]), s: [{ x, y: x.map((t) => 20.29 * sn(t)), color: col(MUT), dash: [8, 7], width: 2.6 }, { x, y: every(r.i, 5), color: col(RED), width: 3.8 }, { x, y: x.map((t) => a3[0] * Math.cos((3 * W * t) / 1e3) + a3[1] * Math.sin((3 * W * t) / 1e3)), color: col(INK), width: 2.6 }] }] });
      const g = rows(ctx, { x: w1 + 62, y: 34, w: cv.w - w1 - 76, h: cv.h - 84 }, { xlim: [-40, 300], xticks: tk([0, 100, 200, 300], 0), xlabel: 'time after the load step, ms', rows: [{ t: [['v_o at a load step, V', BLU]], ylim: [310, 412], yticks: tk([320, 340, 360, 380, 400]), s: [{ x: [-40, 300], y: [325, 325], color: col(RED), dash: [9, 7], width: 3 }, { x: r.t, y: r.vt, color: col(BLU), width: 3.2 }] }] });
      note(ctx, 'line peak 325 V', g.X(292), g.rows[0].Y(325) + 19, RED, 'right');
      ro.t((100 * r.thd).toFixed(1) + ' %', r.thd > 0.08 ? 'warn' : 'good'); ro.r((P.f / 2).toFixed(1) + ' %'); ro.m(r.mn.toFixed(0) + ' V', r.mn < 340 ? 'warn' : r.mn > 370 ? 'good' : ''); ro.k(r.Kp.toFixed(0) + ' W/V');
    },
  });

  SIMS.pfvrms = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 740, ctl: [seg('m', 'V<sub>rms</sub>² in the reference', [[0, 'not used'], [1, 'low-pass'], [2, 'half-cycle mean']], 0), sl('v', 'Line voltage', 90, 265, 5, 230, (v) => v + ' V rms'), sl('f', 'Corner of the low-pass', 1, 40, 1, 20, (v) => v + ' Hz', { with: { m: 1 } })],
    ro: [{ id: 'p', label: 'Input power' }, { id: 't', label: 'THD of i<sub>in</sub>' }, { id: 'r', label: 'Ripple left in V<sub>rms</sub>²', wide: 1 }], text: 'Same output of the voltage PI in all cases: 1.65 kW at 230 V.', steps: cfg.steps || [{ m: 0, v: 230, f: 20 }, { m: 0, v: 265, f: 20 }, { m: 1, v: 265, f: 20 }, { m: 2, v: 265, f: 20 }],
    draw({ ctx, cv, P, ro }) {
      const a = P.m === 1 ? 1 / Math.hypot(1, 100 / P.f) : 0, th = Math.atan(100 / P.f), p = P.m ? 1650 : (1650 * P.v * P.v) / 52900, Ip = (Math.SQRT2 * p) / P.v, est = (u) => 1 - a * Math.cos(2 * u - th), Y = Array.from({ length: 2000 }, (_, k) => { const u = (2 * PI * (k + 0.5)) / 2000; return (Ip * Math.sin(u)) / est(u); }), M = meas(Y), pr = (M.p * P.v) / 230 / 1e3, w1 = Math.round(cv.w * 0.45), vx = lin(90, 265, 60), im = 28;
      const g = rows(ctx, { x: 72, y: 34, w: w1 - 86, h: cv.h - 84 }, { xlim: [90, 265], xticks: tk([90, 150, 200, 265], 0), xlabel: 'line voltage, V rms', rows: [{ t: [['input power, kW', INK]], ylim: [0, 2.4], yticks: tk([0, 0.5, 1, 1.5, 2]), s: [{ x: vx, y: vx.map((v) => (1.65 * v * v) / 52900), color: col(RED), width: P.m ? 2.4 : 4.6 }, { x: [90, 265], y: [1.65, 1.65], color: col(BLU), width: P.m ? 4.6 : 2.4 }] }] });
      note(ctx, 'without division', g.X(158), g.rows[0].Y(0.42), RED); note(ctx, 'divided by V_{rms}²', g.X(98), g.rows[0].Y(1.65) - 20, BLU); ball(ctx, g.X(P.v), g.rows[0].Y(Math.min(2.4, P.m ? 1.65 : p / 1e3)), P.m ? BLU : RED);
      const u = T20.map((t) => (W * t) / 1e3); rows(ctx, { x: w1 + 66, y: 34, w: cv.w - w1 - 80, h: cv.h - 84 }, { xlim: [0, 20], xticks: MS20, xlabel: 'time, ms', rows: [{ t: [['estimate / true V_{rms}²', BLU]], h: 0.8, ylim: [0.5, 1.5], yticks: tk([0.6, 1, 1.4]), s: P.m ? [{ x: T20, y: u.map(est), color: col(BLU), width: 3.6 }] : [] }, { t: [['i_{in}, A', RED], ['ideal sine (dashed)', MUT]], h: 1.3, ylim: [-im, im], yticks: tk([-20, 0, 20]), s: [{ x: T20, y: u.map((q) => Ip * Math.sin(q)), color: col(MUT), dash: [8, 7], width: 2.6 }, { x: T20, y: u.map((q) => (Ip * Math.sin(q)) / est(q)), color: col(RED), width: 3.8 }] }] });
      if (!P.m) note(ctx, 'not used', w1 + 66 + (cv.w - w1 - 80) / 2, 34 + (cv.h - 130) * 0.13, MUT, 'center', 21); ro.p(pr.toFixed(2) + ' kW', P.m ? 'good' : 'warn'); ro.t((100 * M.thd).toFixed(1) + ' %', M.thd > 0.03 ? 'warn' : 'good'); ro.r(P.m === 0 ? 'not measured' : P.m === 2 ? 'none' : '±' + (100 * a).toFixed(0) + ' % at 100 Hz', a > 0.05 ? 'warn' : '');
    },
  });

  SIMS.pfmode = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 600, ctl: [seg('m', 'Conduction mode', [[0, 'CCM'], [1, 'CrCM'], [2, 'DCM']], 0)],
    ro: [{ id: 'l', label: 'Inductor for 300 W' }, { id: 'k', label: 'Peak of i<sub>L</sub>' }, { id: 'r', label: 'RMS of i<sub>L</sub>' }, { id: 't', label: 'THD, average current' }, { id: 'f', label: 'Switching frequency', wide: 1 }], text: '300 W, 230 V, 400 V. Pulses drawn about 25 times too wide.', steps: cfg.steps || [{ m: 0 }, { m: 1 }, { m: 2 }],
    draw({ ctx, cv, P, ro }) {
      const q = CM[P.m], x = [0], y = [0], s = (t) => Math.max(0, sn(t)), m = VP / VO;
      if (P.m === 0) { const T0 = 0.4; for (let k = 0; k < 25; k++) { const c = (k + 0.5) * T0, d = 1 - m * s(c), r = q.dI(s(c)), a = q.Ip * s(c); x.push(k * T0 + (T0 * (1 - d)) / 2, k * T0 + (T0 * (1 + d)) / 2); y.push(Math.max(0, a - r / 2), a + r / 2); } } else if (P.m === 1) { let t = 0.05; while (t < 9.95) { const a = s(t + 0.05), T1 = 0.095 / (1 - m * a); if (t + T1 > 10) break; x.push(t, t + 0.095, t + T1); y.push(0, 2 * q.Ip * a, 0); t += T1; } } else for (let k = 0; k < 25; k++) { const T0 = 0.4, a = s((k + 0.5) * T0), on = q.d * T0; x.push(k * T0, k * T0 + on, k * T0 + on / (1 - m * a)); y.push(0, q.pkf(a), 0); }
      x.push(10); y.push(0); const top = [2.4, 4.4, 7][P.m];
      const g = rows(ctx, { x: 72, y: 34, w: cv.w - 86, h: cv.h - 84 }, { xlim: [0, 10], xticks: MS10, xlabel: 'time, ms', rows: [{ t: [['i_L, A', RED], ['its average (dashed)', INK], ['wanted sine', MUT]], h: 1.7, ylim: [0, top], yticks: tk(P.m === 0 ? [0, 1, 2] : P.m === 1 ? [0, 1, 2, 3, 4] : [0, 2, 4, 6]), fill: [{ x, y, color: col(RED) + '26' }], s: [{ x, y, color: col(RED), width: 2.4 }, { x: T10, y: T10.map((t) => q.Ip * s(t)), color: col(MUT), width: 2.4 }, { x: T10, y: T10.map((t) => q.avf(s(t))), dash: [9, 7], width: 3.4 }] }, { t: [['switching frequency, kHz', BLU]], h: 0.7, ylim: [0, 290], yticks: tk([0, 65, 267]), s: [{ x: T10, y: T10.map((t) => (P.m === 1 ? (1 - m * s(t)) / q.Ton / 1e3 : 65)), color: col(BLU), width: 3.6 }] }] }); void g;
      ro.l(q.L > 1e-3 ? (q.L * 1e3).toFixed(1) + ' mH' : (q.L * 1e6).toFixed(0) + ' µH'); ro.k(q.pk.toFixed(1) + ' A', P.m ? 'warn' : 'good'); ro.r(q.rms.toFixed(2) + ' A'); ro.t(q.thd < 1e-3 ? 'about 0' : (100 * q.thd).toFixed(0) + ' %', q.thd > 0.05 ? 'warn' : 'good'); ro.f(q.f);
    },
  });

  SIMS.pfdcm = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 740, ctl: [sl('p', 'Power P', 100, 1500, 10, 330, (v) => v + ' W'), seg('m', 'Feed-forward duty', [[0, 'CCM formula'], [1, 'smaller of the two']], 0)],
    ro: [{ id: 'w', label: 'Wanted at 200 V' }, { id: 'a', label: 'Drawn at 200 V' }, { id: 'e', label: 'Error' }, { id: 'd', label: 'Half cycle in DCM' }], text: 'L = 380 µH, f<sub>s</sub> = 65 kHz, 230 V. No PI correction, to show the feed-forward alone.', steps: cfg.steps || [{ p: 330, m: 0 }, { p: 330, m: 1 }, { p: 800, m: 1 }, { p: 1100, m: 1 }],
    draw({ ctx, cv, P, ro }) {
      const v = 200, w = (v * P.p) / 52900, dc = 0.5, dd = dDCM(P.p, v), d = P.m ? Math.min(dc, dd) : dc, ccm = w >= ((v / LB) * dc * TS) / 2 - 1e-9, pk = (v / LB) * d * TS, x = [0], y = []; let av;
      if (ccm) { av = w; y.push(w - pk / 2); for (let k = 0; k < 3; k++) { x.push(k + d, k + 1); y.push(w + pk / 2, w - pk / 2); } } else { const tb = d / (1 - v / VO); av = (pk * tb) / 2; y.push(0); for (let k = 0; k < 3; k++) { x.push(k + d, k + tb, k + 1); y.push(pk, 0, 0); } }
      const w1 = Math.round(cv.w * 0.5), top = Math.max(5, Math.ceil((w + pk / 2) / 2) * 2 + 1);
      rows(ctx, { x: 66, y: 34, w: w1 - 80, h: cv.h - 84 }, { xlim: [0, 3], xticks: [[0, '0'], [1, 'T_s'], [2, '2T_s'], [3, '3T_s']], rows: [{ t: [['i_L at |v_{in}| = 200 V, A', RED], ['wanted', INK], ['drawn', BLU]], ylim: [0, top], yticks: tk(lin(0, Math.floor(top), Math.floor(top) + 1).filter((q) => top < 7 || q % 2 === 0)), fill: [{ x, y, color: col(RED) + '26' }], s: [{ x, y, color: col(RED), width: 3.6 }, { x: [0, 3], y: [av, av], color: col(BLU), width: 4 }, { x: [0, 3], y: [w, w], dash: [9, 7], width: 3 }] }] });
      const c = T10.map((t) => dCCM(VP * sn(t))), e = T10.map((t) => dDCM(P.p, VP * sn(t))), inD = T10.map((_, k) => e[k] < c[k]), B = []; let a = null; T10.forEach((t, k) => { if (inD[k] && a == null) a = t; if ((!inD[k] || k === 400) && a != null) { B.push({ x0: a, x1: t, color: col(RED) + '18' }); a = null; } }); const sh = B.reduce((q, b) => q + b.x1 - b.x0, 0) * 10;
      const g = rows(ctx, { x: w1 + 66, y: 34, w: cv.w - w1 - 80, h: cv.h - 84 }, { xlim: [0, 10], xticks: MS10, xlabel: 'time, ms', bands: B, rows: [{ t: [['d_{CCM}', INK], ['d_{DCM}', GRN], ['used', RED], ['shaded: DCM', RED]], ylim: [0, 1.15], yticks: tk([0, 0.25, 0.5, 0.75, 1]), s: [{ x: T10, y: c.map((q, k) => (P.m ? Math.min(q, e[k]) : q)), color: col(RED) + '66', width: 11 }, { x: T10, y: c, dash: [9, 7], width: 3 }, { x: T10, y: e, color: col(GRN), width: 3 }] }] });
      const t2 = (Math.asin(200 / VP) / W) * 1e3; ball(ctx, g.X(t2), g.rows[0].Y(d), RED);
      const er = 100 * (av / w - 1); ro.w(w.toFixed(2) + ' A'); ro.a(av.toFixed(2) + ' A'); ro.e(Math.abs(er) < 0.5 ? 'none' : '+' + er.toFixed(0) + ' %', Math.abs(er) < 0.5 ? 'good' : 'warn'); ro.d(sh.toFixed(0) + ' %');
    },
  });

  SIMS.pfloss = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 740, ctl: [seg('m', 'Totem-pole fast leg', [[1, 'GaN'], [2, 'silicon']], 1), sl('p', 'Power P', 300, 3300, 50, 3300, (v) => v + ' W'), sl('f', 'Switching frequency', 40, 200, 5, 65, (v) => v + ' kHz')],
    ro: [{ id: 'a', label: 'Bridge + boost: loss' }, { id: 'b', label: 'Totem-pole: loss' }, { id: 'c', label: 'Efficiency' }, { id: 'd', label: 'Efficiency' }], text: 'Power stage only, representative device values.', steps: cfg.steps || [{ m: 1, p: 3300, f: 65 }, { m: 2, p: 3300, f: 65 }, { m: 1, p: 1000, f: 65 }, { m: 1, p: 3300, f: 130 }],
    draw({ ctx, cv, P, ro }) {
      const A = losses(0, P.p, P.f), B = losses(P.m, P.p, P.f), sum = (q) => q.reduce((a, r) => a + r[1], 0), big = P.m === 2, mx = big ? Math.max(280, B[3][1] * 1.08) : Math.max(30, Math.ceil(Math.max(...A.map((q) => q[1])) / 10) * 10 + 4), x0 = 270, W0 = cv.w - x0 - 110; let y = 8; const rh = (cv.h - 140) / 10;
      const blk = (t, Q, tot, c) => { note(ctx, t, 4, y + 14, c, 'left', 24); note(ctx, tot.toFixed(0) + ' W', cv.w - 8, y + 14, c, 'right', 26); y += 44; for (const [n, v, k] of Q) { note(ctx, n, x0 - 14, y + 20, INK, 'right', 20); const w = Math.max(3, (Math.min(v, mx) / mx) * W0); ctx.fillStyle = col(k === 2 ? (v ? RED : MUT) : k === 1 ? RED : BLU); ctx.globalAlpha = k ? 1 : 0.75; ctx.fillRect(x0, y, w, 40); ctx.globalAlpha = 1; note(ctx, v.toFixed(1) + ' W', x0 + w + 12, y + 20, INK, 'left', 20); y += rh; } y += 22; };
      blk('Diode bridge and boost stage', A, sum(A), INK); blk('Totem-pole, fast leg in ' + (big ? 'silicon' : 'GaN'), B, sum(B), big ? RED : GRN);
      const ef = (l) => ((100 * P.p) / (P.p + l)).toFixed(1) + ' %'; ro.a(sum(A).toFixed(0) + ' W'); ro.b(sum(B).toFixed(0) + ' W', sum(B) < sum(A) ? 'good' : 'warn'); ro.c(ef(sum(A))); ro.d(ef(sum(B)), sum(B) < sum(A) ? 'good' : 'warn');
    },
  });

  SIMS.pfqrr = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 260, ctl: [sl('f', 'Switching frequency', 20, 200, 5, 65, (v) => v + ' kHz'), sl('q', 'Q<sub>rr</sub> of the silicon FET', 1, 15, 0.5, 10, (v) => v + ' µC')], ro: [], text: 'Dashed: all losses of the bridge and boost stage at 3.3 kW, for comparison.', steps: cfg.steps || [{ f: 65, q: 10 }],
    draw({ ctx, cv, P }) {
      const R = [['Silicon superjunction', P.q, RED], ['SiC MOSFET, 0.1 µC', 0.1, BLU], ['GaN HEMT, no body diode', 0, GRN]].map((r) => [r[0], (r[1] * 1e-6) * VO * P.f * 1e3, r[2]]), ref = losses(0, P0, P.f).reduce((a, q) => a + q[1], 0), mx = Math.max(300, R[0][1]) * 1.02, x0 = 290, W0 = cv.w - x0 - 110, rh = (cv.h - 50) / 3;
      note(ctx, 'reverse recovery loss Q_{rr}·V_o·f_s', x0, 15, INK, 'left', 21);
      R.forEach(([n, v, c], i) => { const y = 38 + i * rh, w = Math.max(3, (v / mx) * W0); note(ctx, n, x0 - 14, y + rh * 0.38, INK, 'right', 21); ctx.fillStyle = col(c); ctx.fillRect(x0, y, w, rh * 0.76); note(ctx, (v < 10 ? v.toFixed(1) : v.toFixed(0)) + ' W', x0 + w + 12, y + rh * 0.38, c, 'left', 23); });
      const x = x0 + (ref / mx) * W0; ctx.strokeStyle = col(INK); ctx.lineWidth = 2.4; ctx.setLineDash([8, 7]); ctx.beginPath(); ctx.moveTo(x, 32); ctx.lineTo(x, cv.h - 14); ctx.stroke(); ctx.setLineDash([]); note(ctx, ref.toFixed(0) + ' W, whole bridge and boost stage', x + 12, 38 + 2.38 * rh, INK, 'left', 20);
    },
  });

  SIMS.pfdes = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 740, ctl: [sl('p', 'Output power P', 300, 3300, 100, 3300, (v) => v + ' W'), sl('v', 'Line voltage', 90, 265, 5, 230, (v) => v + ' V rms'), sl('o', 'Output voltage V<sub>o</sub>', 380, 450, 5, 400, (v) => v + ' V'), sl('f', 'Switching frequency f<sub>s</sub>', 40, 200, 5, 65, (v) => v + ' kHz'), sl('h', 'Hold-up time', 5, 30, 1, 20, (v) => v + ' ms')],
    ro: [], text: 'Ripple 20 % of the peak current. Hold-up down to 0.8 V<sub>o</sub>, ripple at most 5 % of V<sub>o</sub>. Voltage loop 10 Hz.', steps: cfg.steps || [{ p: 3300, v: 230, o: 400, f: 65, h: 20 }, { p: 3300, v: 230, o: 400, f: 130, h: 20 }, { p: 3300, v: 230, o: 400, f: 65, h: 10 }, { p: 300, v: 230, o: 400, f: 65, h: 20 }],
    draw({ ctx, cv, P }) {
      const q = design(P), C = (c) => (c >= 1e-3 ? (c * 1e3).toFixed(2) + ' mF' : (c * 1e6).toFixed(0) + ' µF'), A = (v) => v.toFixed(v < 10 ? 2 : 1) + ' A';
      const R = [['Input'], ['Emulated resistance', 'R_e = V_{rms}²/P', q.Re.toFixed(1) + ' Ω'], ['Input current, rms and peak', 'I = P/V_{rms},  î = √2·I', A(q.I) + ', ' + A(q.Ip)], ['Smallest duty', 'D_{min} = 1 − √2·V_{rms}/V_o', (1 - q.m).toFixed(2)],
        ['Inductor'], ['Ripple allowed', 'ΔI = 0.2·î', A(q.dI)], ['Inductance, rounded up', q.m >= 0.5 ? 'L = V_o/(4·f_s·ΔI)' : 'L = V_o·m(1 − m)/(f_s·ΔI)', (q.L * 1e6).toFixed(0) + ' µH'], ['Peak current at the line peak', 'î + ΔI(D_{min})/2', A(q.pk)], ['CCM at every instant above', 'V_{rms}²/(2·L·f_s)', q.Pb.toFixed(0) + ' W'],
        ['Capacitor'], ['For hold-up, for ripple', '2P·t_h/(V_o² − V_{min}²),  P/(ω·V_o·ΔV)', C(q.Ch) + ', ' + C(q.Cr)], ['Chosen', q.n + ' × ' + q.un + ' µF,  ripple P/(ω·C·V_o)', C(q.C) + ', ' + q.pp.toFixed(1) + ' V'], ['RMS current, ripple of i_L neglected', '√(I_D² − I_o²)', A(q.Ic)],
        ['Semiconductors and loops'], ['RMS current of S and D', 'î·√(½ − a),  î·√a,  a = 4m/(3π)', A(q.Is) + ', ' + A(q.Id)], ['Current loop, ' + (q.fi / 1e3).toFixed(1) + ' kHz', 'K_p = ω_c·L/V_o,  margin', q.Kp.toFixed(4) + ', ' + q.pm.toFixed(0) + '°'], ['Voltage loop, 10 Hz', 'K_p = 0.95·ω_c·C·V_o', q.Kv.toFixed(q.Kv < 10 ? 1 : 0) + ' W/V']];
      const nh = R.filter((r) => r.length === 1).length, rh = (cv.h - 8) / (R.length + nh * 0.12); let y = 4;
      for (const r of R) { if (r.length === 1) { y += rh * 0.12; note(ctx, r[0], 6, y + rh / 2, RED, 'left', 22); ctx.fillStyle = col('--ink2'); ctx.fillRect(0, y + rh - 2, cv.w, 2); y += rh; continue; } ctx.save(); ctx.textBaseline = 'middle'; ctx.fillStyle = col('--ink2'); ctx.font = '400 22px ' + K.font; ctx.textAlign = 'left'; K.ctext(ctx, r[0], 6, y + rh / 2); ctx.font = '400 22px "Cambria Math", Cambria, serif'; K.ctext(ctx, r[1], cv.w * 0.37, y + rh / 2); ctx.restore(); note(ctx, r[2], cv.w - 6, y + rh / 2, INK, 'right', 23); ctx.fillStyle = col('--grid'); ctx.fillRect(0, y + rh - 1, cv.w, 1); y += rh; }
    },
  });
})();
