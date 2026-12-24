/* DAB: circuits, waveforms and labs. Normalised units: V1 = 1, ωL = 1 → currents in V1/(ωL), power base Pmax(d = 1) = V1²/(8·fs·L). */
(function () {
  'use strict';
  const PI = Math.PI, N = 1440, PB = PI / 4;
  const col = (n) => K.css(n);

  // quasi-square wave: +1 for |θ − θc| < w/2, −1 half a period later, 0 between. inner = zero interval (rad)
  function qs(th, start, inner) { let a = (th - start) % (2 * PI); if (a < 0) a += 2 * PI; return a < PI - inner ? 1 : a < PI ? 0 : a < 2 * PI - inner ? -1 : 0; }
  // phi: outer shift between the two bridge fundamentals; z1, z2: zero intervals of each bridge
  function wave(d, phi, z1, z2) {
    const x = [], v1 = [], v2 = [], i = [0]; let a = 0; const h = (2 * PI) / N;
    for (let k = 0; k <= N; k++) { const th = k * h; x.push(th); v1.push(qs(th + 1e-9, (z1 || 0) / 2, z1 || 0)); v2.push(d * qs(th + 1e-9, phi + (z2 || 0) / 2, z2 || 0)); }
    for (let k = 0; k < N; k++) { a += (v1[k] - v2[k]) * h; i.push(a); }
    let m = 0; for (let k = 0; k < N; k++) m += i[k] / N;
    for (let k = 0; k <= N; k++) i[k] -= m;
    let p = 0, q = 0, bf = 0; for (let k = 0; k < N; k++) { const pw = v1[k] * i[k]; p += pw / N; q += (i[k] * i[k]) / N; if (pw < 0) bf -= pw / N; }
    return { x, v1, v2, i, P: p / PB, Irms: Math.sqrt(q), bf: bf / PB, pk: Math.max(...i) };
  }
  const pSPS = (d, phi) => (d * phi * (PI - phi)) / PI / PB; // P = d·φ(π−φ)/π in V1²/(ωL), over the base PB
  const i0 = (d, phi) => -0.5 * (PI * (1 - d) + 2 * d * phi), iphi = (d, phi) => 0.5 * (2 * phi - PI * (1 - d));
  const phiFor = (d, p) => { const D = PI * PI - (4 * p * PB * PI) / d; return D < 0 ? null : (PI - Math.sqrt(D)) / 2; };
  const irms = (d, phi) => { const a = i0(d, phi), b = iphi(d, phi), c = -a; return Math.sqrt((phi * (a * a + a * b + b * b) + (PI - phi) * (b * b + b * c + c * c)) / (3 * PI)); };
  window.DAB = { wave, pSPS, i0, iphi, phiFor, irms };
  const deg = (r) => (r * 180) / PI;

  // ---------------- circuits ----------------
  const bridge = [
    ['V', 'V1', 50, 235, { lab: 'V_1', side: 'left', pol: 1 }], ['V', 'V2', 880, 235, { lab: 'V_2', pol: 1 }],
    ['sw', 'T1', 170, 115, { side: 'right' }], ['sw', 'T2', 170, 355], ['sw', 'T3', 290, 115], ['sw', 'T4', 290, 355],
    ['sw', 'T5', 640, 115], ['sw', 'T6', 640, 355], ['sw', 'T7', 760, 115], ['sw', 'T8', 760, 355],
    ['L', 'L', 385, 190, { rot: -90, len: 90, lab: 'L' }], ['xf', 'T', 490, 235, { len: 90, lab: 'n : 1' }],
  ];
  const W = [
    ['V1.a', [50, 40], [290, 40], 'T3.a'], [[170, 40], 'T1.a'], ['V1.b', [50, 430], [290, 430], 'T4.b'], [[170, 430], 'T2.b'], ['T1.b', 'T2.a'], ['T3.b', 'T4.a'],
    [[170, 190], 'L.a'], ['L.b', 'Tp.a'], [[290, 280], 'Tp.b'],
    ['V2.a', [880, 40], [640, 40], 'T5.a'], [[760, 40], 'T7.a'], ['V2.b', [880, 430], [640, 430], 'T6.b'], [[760, 430], 'T8.b'], ['T5.b', 'T6.a'], ['T7.b', 'T8.a'],
    ['Ts.a', [640, 190]], ['Ts.b', [760, 280]],
  ];
  const priF = ['V1', [50, 40], [170, 40], 'T1', [170, 190], 'L', 'Tp', [290, 280], 'T4', [290, 430], [50, 430], 'V1.b'];
  const priR = ['V1.b', [50, 430], [290, 430], 'T4', [290, 280], 'Tp', 'L', [170, 190], 'T1', [170, 40], [50, 40], 'V1.a'];
  const secNegF = ['Ts', [508, 190], [640, 190], 'T6', [640, 430], [880, 430], 'V2', [880, 40], [760, 40], 'T7', [760, 280], 'Ts.b'];
  const secNegR = ['Ts.b', [760, 280], 'T7', [760, 40], [880, 40], 'V2', [880, 430], [640, 430], 'T6', [640, 190], 'Ts.a'];
  const secPosF = ['Ts.a', [640, 190], 'T5', [640, 40], [880, 40], 'V2', [880, 430], [760, 430], 'T8', [760, 280], 'Ts.b'];
  CIRCS.dab = {
    title: 'Dual active bridge', vb: '-25 10 960 445', parts: bridge, wires: W,
    dots: [[170, 40], [170, 430], [170, 190], [290, 280], [640, 190], [760, 280], [760, 40], [760, 430]],
    labels: [[335, 168, 'i_L', { cls: 'lbl' }]],
    states: {
      Ia: { on: ['T1', 'T4', 'T6', 'T7'], flow: [{ p: priR }, { p: secNegR, c: 2 }] },
      Ib: { on: ['T1', 'T4', 'T6', 'T7'], flow: [{ p: priF }, { p: secNegF, c: 2 }] },
      II: { on: ['T1', 'T4', 'T5', 'T8'], flow: [{ p: priF }, { p: secPosF, c: 2 }] },
    },
  };
  // one bridge leg with the output capacitances, for the ZVS slide
  const legFlow = (mid) => mid.concat([[330, 230], [430, 230]]);
  CIRCS.leg = {
    title: 'Bridge leg with output capacitances', vb: '40 0 420 460',
    parts: [['sw', 'S_1', 200, 115], ['sw', 'S_2', 200, 345], ['C', 'C_1', 310, 115, { len: 90, k: 0.8, lab: 'C_{oss1}' }], ['C', 'C_2', 310, 345, { len: 90, k: 0.8, lab: 'C_{oss2}' }]],
    wires: [[[90, 30], [310, 30]], [[200, 30], 'S_1.a'], ['S_1.b', 'S_2.a'], ['S_2.b', [200, 430]], [[90, 430], [310, 430]], [[310, 30], 'C_1.a'], ['C_1.b', [310, 200], [200, 200]], ['C_2.a', [310, 260], [200, 260]], ['C_2.b', [310, 430]], [[200, 230], [430, 230]]],
    dots: [[200, 30], [200, 430], [200, 200], [200, 260], [200, 230]], terms: [[430, 230, '', 'top'], [90, 30, '+V', 'left'], [90, 430, '0', 'left']],
    states: {
      a: { on: ['S_1'], flow: [[[90, 30], [200, 30], 'S_1', [200, 230], [430, 230]]] },
      b: { flow: [{ p: [[200, 30], [310, 30], 'C_1', [310, 200], [200, 200], [200, 230], [430, 230]] }, { p: [[200, 430], [310, 430], 'C_2', [310, 260], [200, 260], [200, 230], [430, 230]], c: 2 }], txt: [[395, 205, 'falls', {}]] },
      c: { flow: [[[90, 430], [200, 430], 'S_2:d', [200, 230], [430, 230]]] },
      d: { on: ['S_2'], flow: [[[90, 430], [200, 430], 'S_2', [200, 230], [430, 230]]] },
    },
  };
  CIRCS.twosrc = {
    title: 'Two sources through an inductance', vb: '0 20 560 300',
    parts: [['S', 'V1', 90, 180, { lab: 'V_1∠0', side: 'left', dx: 4 }], ['S', 'V2', 470, 180, { lab: 'V_2∠−δ' }], ['L', 'X', 280, 80, { rot: -90, len: 120, lab: 'X = ωL' }]],
    wires: [['V1.a', '|-', 'X.a'], ['X.b', '-|', 'V2.a'], ['V1.b', [90, 290], [470, 290], 'V2.b']],
    states: { p: { flow: [['V1', [90, 80], 'X', [470, 80], 'V2', [470, 290], [90, 290], 'V1.b']] } },
  };

  // ---------------- modes ----------------
  const D0 = 0.8, F0 = PI / 3, W0 = wave(D0, F0, 0, 0);
  const tz0 = -i0(D0, F0) / (1 + D0); // zero of i in interval I: i(0) + (1 + d)θ = 0
  MODES.dab = {
    c: 'dab',
    waves() {
      const w = W0, fl = { x: [], y: [] }; w.x.forEach((t, k) => { if (t <= tz0) { fl.x.push(t); fl.y.push(w.i[k]); } });
      const fl2 = { x: [], y: [] }; w.x.forEach((t, k) => { if (t >= PI && t <= PI + tz0) { fl2.x.push(t); fl2.y.push(w.i[k]); } });
      const f = col('--flow') + '88';
      return { xlim: [0, 2 * PI], left: 104, xticks: [[0, '0'], [F0, 'φ'], [PI, 'π'], [PI + F0, 'π+φ'], [2 * PI, '2π']],
        rows: [
          { lab: 'v_{AC1}', ylim: [-1.25, 1.25], s: [{ x: w.x, y: w.v1, step: 1 }] },
          { lab: 'n·v_{AC2}', ylim: [-1.25, 1.25], color: col('--s1'), s: [{ x: w.x, y: w.v2, step: 1, color: col('--s1') }] },
          { lab: 'i_L', h: 1.7, ylim: [-1.9, 1.9], color: col('--accent'), fill: [Object.assign({ color: f }, fl), Object.assign({ color: f }, fl2)], s: [{ x: w.x, y: w.i, color: col('--accent'), width: 3.4 }] }] };
    },
    modes: [
      { st: 'Ia', n: 'I, backflow', eq: 'ωL·di/dθ = V<sub>1</sub> + nV<sub>2</sub>, &nbsp;i<sub>L</sub> &lt; 0', x0: 0, x1: tz0, t: 'Interval I, first part: backflow', cap: 'The primary has switched to +V<sub>1</sub>, but i<sub>L</sub> is still negative. Energy flows <b>back into V<sub>1</sub></b> (shaded).' },
      { st: 'Ib', n: 'I, L is charged', eq: 'ωL·di/dθ = V<sub>1</sub> + nV<sub>2</sub>, &nbsp;i<sub>L</sub> &gt; 0', x0: tz0, x1: F0, t: 'Interval I, second part', cap: 'L sees <b>V<sub>1</sub> + nV<sub>2</sub></b>, so i<sub>L</sub> rises steeply. Both sources charge L.' },
      { st: 'II', n: 'II, power transfer', eq: 'ωL·di/dθ = V<sub>1</sub> − nV<sub>2</sub>', x0: F0, x1: PI, t: 'Interval II: power transfer', cap: 'The secondary switches to +V<sub>2</sub>. L sees only <b>V<sub>1</sub> − nV<sub>2</sub></b>. Power flows from V<sub>1</sub> to V<sub>2</sub>.' },
    ],
  };

  // commutation of one leg: gates and node voltage. The inductor current is constant during the short dead time, so the node falls linearly.
  MODES.dableg = {
    c: 'leg',
    waves() { const X = [0, 3, 3, 6.4, 6.4, 10]; return { xlim: [0, 10], left: 110, xticks: [[3, 'S1 off'], [6.4, 'S2 on']], rows: [
      { lab: 'gate S_1', ylim: [-0.15, 1.2], s: [{ x: X, y: [1, 1, 0, 0, 0, 0], color: col('--good') }] },
      { lab: 'gate S_2', ylim: [-0.15, 1.2], s: [{ x: X, y: [0, 0, 0, 0, 1, 1], color: col('--good') }] },
      { lab: 'v_{node}', h: 1.8, ylim: [-0.15, 1.15], color: col('--accent'), yticks: [[1, 'V'], [0, '0']], labx: 44, s: [{ x: [0, 3, 5, 10], y: [1, 1, 0, 0], color: col('--accent'), width: 3.6 }] }] }; },
    modes: [
      { st: 'a', eq: 'v<sub>node</sub> = V', x0: 0, x1: 3, t: 'S1 conducts', cap: 'The inductor current <b>leaves</b> the leg through S1.' },
      { st: 'b', eq: 'dv/dt = −i/(2C<sub>oss</sub>)', x0: 3, x1: 5, t: 'S1 turns off', cap: 'The current charges C<sub>oss1</sub> and discharges C<sub>oss2</sub>. The node voltage <b>falls</b>.' },
      { st: 'c', eq: 'v<sub>node</sub> ≈ 0', x0: 5, x1: 6.4, t: 'The node reaches 0', cap: 'The body diode of S2 takes the current and holds S2 at zero voltage.' },
      { st: 'd', eq: 'v<sub>DS2</sub> = 0 at turn-on', x0: 6.4, x1: 10, t: 'S2 turns on at zero voltage', cap: 'The current moves from the diode into the channel. <b>No turn-on loss.</b>' },
    ],
  };

  // ---------------- derivation figure ----------------
  SIMS.dabderiv = function (host, cfg) {
    const cv = K.canvas(cfg.w || 760, cfg.h || 560); host.append(cv.el);
    let k = 0;
    function paint() {
      const w = wave(0.75, PI / 4, 0, 0), F = PI / 4, a = i0(0.75, F), b = iphi(0.75, F), ac = col('--accent'), ctx = cv.ctx; cv.clear();
      const bands = k === 1 ? [{ x0: 0, x1: F, color: ac + '22' }] : k === 2 ? [{ x0: F, x1: PI, color: ac + '22' }] : k >= 4 ? [{ x0: 0, x1: PI, color: ac + '18' }] : [];
      const g = K.stack(ctx, { x: 110, y: 8, w: cv.w - 124, h: cv.h - 44 }, { xlim: [0, 2 * PI], bands, xticks: [[0, '0'], [F, 'φ'], [PI, 'π'], [PI + F, 'π+φ'], [2 * PI, '2π']], fs: 19,
        rows: [{ lab: 'v_{AC1}', ylim: [-1.2, 1.2], s: [{ x: w.x, y: w.v1, step: 1 }] }, { lab: 'n·v_{AC2}', color: col('--s1'), ylim: [-1.2, 1.2], s: [{ x: w.x, y: w.v2, step: 1, color: col('--s1') }] },
          { lab: 'i_L', color: ac, h: 2.1, ylim: [-1.5, 1.5], s: [{ x: w.x, y: w.i, color: ac, width: 3.6 }] }] });
      ctx.font = '700 19px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textBaseline = 'middle';
      const dot = (t, v, lab, dx, dy, al) => { ctx.beginPath(); ctx.arc(g.X(t), g.rows[2].Y(v), 6, 0, 7); ctx.fill(); ctx.textAlign = al; ctx.fillText(lab, g.X(t) + dx, g.rows[2].Y(v) + dy); };
      if (k >= 3) { dot(0, a, 'i(0)', 14, 8, 'left'); dot(F, b, 'i(φ)', 4, -20, 'left'); dot(PI, -a, '−i(0)', 14, -4, 'left'); }
    }
    K.onTheme(paint); paint();
    return { step(q) { k = q; paint(); } };
  };

  // ---------------- labs ----------------
  SIMS.dabpq = (host) => K.lab(host, {
    side: 440, w: 534, h: 520,
    ctl: [{ id: 'dl', label: 'Angle δ', min: 0, max: 90, step: 1, value: 20, fmt: (v) => v + '°' }, { id: 'r', label: 'V<sub>2</sub> / V<sub>1</sub>', min: 0.6, max: 1.4, step: 0.05, value: 1, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 'p', label: 'P (sending end)' }, { id: 'q', label: 'Q (sending end)' }, { id: 'q2', label: 'Q (receiving end)' }, { id: 'i', label: 'Current |I|·X/V<sub>1</sub>' }],
    text: 'In units of V<sub>1</sub>²/X.',
    steps: [{ dl: 20, r: 1 }, { dl: 60, r: 1 }, { dl: 20, r: 0.7 }],
    draw({ ctx, cv, P, ro }) {
      const d = (P.dl * PI) / 180, r = P.r, S = 290, x0 = 130, y0 = 150;
      const v2 = [r * Math.cos(d), -r * Math.sin(d)], dv = [1 - v2[0], -v2[1]], I = [dv[1], -dv[0]]; // I = (V1−V2)/(jX)
      const ar = (a, b, c, lab, dx, dy, w) => { const A = [x0 + a[0] * S, y0 - a[1] * S], B = [x0 + b[0] * S, y0 - b[1] * S], t = Math.atan2(B[1] - A[1], B[0] - A[0]); if (Math.hypot(B[0] - A[0], B[1] - A[1]) < 3) return; ctx.strokeStyle = ctx.fillStyle = col(c); ctx.lineWidth = w || 4; ctx.beginPath(); ctx.moveTo(...A); ctx.lineTo(...B); ctx.stroke(); ctx.beginPath(); ctx.moveTo(...B); ctx.lineTo(B[0] - 16 * Math.cos(t - 0.4), B[1] - 16 * Math.sin(t - 0.4)); ctx.lineTo(B[0] - 16 * Math.cos(t + 0.4), B[1] - 16 * Math.sin(t + 0.4)); ctx.fill(); ctx.font = '700 22px ' + K.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; K.ctext(ctx, lab, B[0] + dx, B[1] + dy); };
      ar([0, 0], [1, 0], '--ink', 'V_1', 30, -4); ar([0, 0], v2, '--s1', 'V_2', 6, 30); ar(v2, [1, 0], '--s4', 'jX·I', 62, 34, 3); ar([0, 0], I, '--accent', 'I', -24, -8);
      ctx.strokeStyle = col('--muted'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x0, y0, 80, 0, d); ctx.stroke(); ctx.fillStyle = col('--muted'); ctx.font = '600 20px ' + K.font; if (P.dl > 8) ctx.fillText('δ', x0 + 100 * Math.cos(d / 2), y0 + 100 * Math.sin(d / 2));
      ro.p((r * Math.sin(d)).toFixed(2)); ro.q((1 - r * Math.cos(d)).toFixed(2)); ro.q2((r * Math.cos(d) - r * r).toFixed(2)); ro.i(Math.hypot(...I).toFixed(2));
    },
  });

  SIMS.dabp = (host) => K.lab(host, {
    side: 440, h: 540,
    ctl: [{ id: 'f', label: 'Phase shift φ', min: -90, max: 90, step: 1, value: 45, fmt: (v) => v + '°' }],
    ro: [{ id: 'p', label: 'P / P<sub>max</sub>' }, { id: 'g', label: 'Gain dP/dφ (φ = 0: 100 %)' }],
    text: 'Above 90° the same power needs more current, so only the shaded range is used.',
    steps: [{ f: 45 }, { f: -45 }, { f: 90 }],
    draw({ ctx, cv, P, ro }) {
      const x = K.lin(-180, 180, 361), ex = x.map((v) => { const a = (Math.abs(v) * PI) / 180; return Math.sign(v) * 4 * a * (PI - a) / (PI * PI); }), fh = x.map((v) => (32 / (PI * PI * PI)) * Math.sin((v * PI) / 180));
      const pf = 4 * Math.abs(P.f) / 180 * (1 - Math.abs(P.f) / 180) * Math.sign(P.f);
      const o = K.plot(ctx, { x: 84, y: 40, w: cv.w - 104, h: cv.h - 104 }, { xlim: [-180, 180], ylim: [-1.15, 1.15], xticks: [-180, -90, 0, 90, 180].map((v) => [v, v + '°']), yticks: [-1, -0.5, 0, 0.5, 1], ylabel: 'P / Pmax', ylabelOff: 62, xlabel: 'phase shift φ',
        series: [{ x, y: ex, color: col('--accent'), width: 4 }, { x, y: fh, color: col('--ink'), width: 2, dash: [7, 6] }], legend: [['exact (square waves)', col('--accent')], ['fundamental only (FHA)', col('--ink'), [6, 4]]] });
      ctx.fillStyle = col('--accent') + '14'; ctx.fillRect(o.X(-90), 40, o.X(90) - o.X(-90), cv.h - 104);
      ctx.fillStyle = col('--accent'); ctx.beginPath(); ctx.arc(o.X(P.f), o.Y(pf), 10, 0, 7); ctx.fill();
      ctx.font = '700 20px ' + K.font; ctx.fillStyle = col('--ink2'); ctx.textAlign = 'center'; K.ctext(ctx, 'V_1 → V_2', o.X(62), o.Y(0.28)); K.ctext(ctx, 'V_2 → V_1', o.X(-62), o.Y(-0.2));
      ro.p(pf.toFixed(2)); ro.g(Math.round(100 * (1 - Math.abs(P.f) / 90)) + ' %');
    },
  });

  function wavesInto(ctx, box, w, xt, extra) {
    const y = Math.max(1.4, w.pk * 1.12), ac = col('--accent'), fills = []; let f = null;
    w.x.forEach((t, k) => { if (w.v1[k] * w.i[k] < 0) { (f = f || { x: [], y: [], color: col('--flow') + '88' }).x.push(t); f.y.push(w.i[k]); } else if (f) { fills.push(f); f = null; } }); if (f) fills.push(f);
    return K.stack(ctx, box, Object.assign({ xlim: [0, 2 * PI], xticks: xt, fs: 18, rows: [
      { lab: 'v_{AC1}', ylim: [-1.5, 1.5], s: [{ x: w.x, y: w.v1, step: 1 }] }, { lab: 'n·v_{AC2}', ylim: [-1.5, 1.5], color: col('--s1'), s: [{ x: w.x, y: w.v2, step: 1, color: col('--s1') }] },
      { lab: 'i_L', h: 2, ylim: [-y, y], color: ac, fill: fills, s: [{ x: w.x, y: w.i, color: ac, width: 3.4 }] }] }, extra));
  }
  const PIT = [[0, '0'], [PI, 'π'], [2 * PI, '2π']];

  SIMS.dabsps = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 560,
    ctl: [{ id: 'f', label: 'Phase shift φ', min: 2, max: 90, step: 1, value: 45, fmt: (v) => v + '°' }, { id: 'd', label: 'Voltage ratio d = nV<sub>2</sub>/V<sub>1</sub>', min: 0.5, max: 1.5, step: 0.05, value: 1, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 'p', label: 'P / P<sub>max</sub>(d = 1)' }, { id: 'r', label: 'I<sub>rms</sub> / I<sub>dc</sub>' }, { id: 'a', label: 'Primary, i(0)' }, { id: 'b', label: 'Secondary, i(φ)' }, { id: 'bf', label: 'Backflow / P', wide: 1 }],
    steps: cfg.steps || [{ f: 45, d: 1 }, { f: 45, d: 0.7 }, { f: 12, d: 0.7 }, { f: 12, d: 1.3 }],
    draw({ ctx, cv, P, ro }) {
      const F = (P.f * PI) / 180, w = wave(P.d, F, 0, 0), g = wavesInto(ctx, { x: 116, y: 8, w: cv.w - 130, h: cv.h - 46 }, w, [[0, '0'], [F, P.f > 9 ? 'φ' : ''], [PI, 'π'], [2 * PI, '2π']]);
      ro.p(w.P.toFixed(2)); ro.r((w.Irms / (w.P * PB)).toFixed(2)); const z1 = i0(P.d, F) < -1e-9, z2 = iphi(P.d, F) > 1e-9;
      ro.a(z1 ? 'ZVS' : 'hard', z1 ? 'good' : 'warn'); ro.b(z2 ? 'ZVS' : 'hard', z2 ? 'good' : 'warn'); ro.bf(Math.round((100 * w.bf) / w.P) + ' %'); return g;
    },
    live: 6, over({ ctx, g, tau }) { if (g) K.cursor(ctx, g, 2 * PI * tau); },
  });

  // same power, three voltage ratios
  SIMS.dabratio = function (host, cfg) {
    const cs = cfg.cases || [0.7, 1, 1.3], cw = Math.floor((1472 - 24 * (cs.length - 1)) / cs.length), ch = cfg.h || 430, cvs = [];
    host.classList.add('figrow'); host.style.gridTemplateColumns = `repeat(${cs.length}, 1fr)`; host.style.gap = '24px';
    cs.forEach((d, i) => { const cv = K.canvas(cw, ch); cvs.push(cv); host.append(K.h('div', i && cfg.build !== false ? { 'data-step': i } : {}, cv.el)); });
    function paint() {
      cs.forEach((d, i) => {
        const cv = cvs[i], F = phiFor(d, 0.3), w = wave(d, F, 0, 0), ctx = cv.ctx; cv.clear(); const left = i ? 14 : 96;
        const g = K.stack(ctx, { x: left, y: 40, w: cw - left - 8, h: ch - 76 }, { xlim: [0, 2 * PI], xticks: PIT, fs: 18, rows: [
          { lab: i ? '' : 'v', ylim: [-1.5, 1.5], s: [{ x: w.x, y: w.v1, step: 1 }, { x: w.x, y: w.v2, step: 1, color: col('--s1') }] },
          { lab: i ? '' : 'i_L', color: col('--accent'), h: 1.7, ylim: [-1.05, 1.05], s: [{ x: w.x, y: w.i, color: col('--accent'), width: 3.4 }] }] });
        const pt = (t, v, ok) => { ctx.fillStyle = col(ok ? '--good' : '--bad'); ctx.beginPath(); ctx.arc(g.X(t), g.rows[1].Y(v), 9, 0, 7); ctx.fill(); };
        pt(0, i0(d, F), i0(d, F) < 0); pt(F, iphi(d, F), iphi(d, F) > 0); pt(PI, -i0(d, F), i0(d, F) < 0); pt(PI + F, -iphi(d, F), iphi(d, F) > 0);
        ctx.font = '700 23px ' + K.font; ctx.fillStyle = col('--ink'); ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText('d = ' + d + '   φ = ' + deg(F).toFixed(0) + '°', left, 4);
        ctx.textAlign = 'right'; ctx.fillStyle = col('--accent'); K.ctext(ctx, 'I_{rms}/I_{dc} = ' + (irms(d, F) / (0.3 * PB)).toFixed(2), cw - 8, 4);
      });
    }
    K.onTheme(paint); paint(); return {};
  };

  // SPS / EPS / DPS / TPS at the same power. Zero intervals are found by a small search for the lowest RMS current.
  const memo = {};
  function best(s, d, p) {
    const key = s + d + p; if (memo[key]) return memo[key];
    let b = null; const Z = K.lin(0, 2.7, 28), opts = s === 'SPS' ? [[0, 0]] : s === 'EPS' ? Z.map((z) => (d < 1 ? [z, 0] : [0, z])) : s === 'DPS' ? Z.map((z) => [z, z]) : Z.flatMap((a) => Z.map((c) => [a, c]));
    for (const [a, c] of opts) { // bisection on φ for the wanted power (coarse grid is enough here)
      let lo = 0, hi = PI / 2; const pw = (f) => fastP(d, f, a, c)[0]; if (pw(hi) < p) continue;
      for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (pw(m) < p) lo = m; else hi = m; }
      const r = fastP(d, hi, a, c)[1]; if (!b || r < b.r - 1e-6) b = { r, a, c, f: hi };
    }
    return (memo[key] = b);
  }
  function fastP(d, f, a, c) { const n = 240, h = PI / n; let i = 0, s = 0, v1 = [], v2 = []; const I = [0]; for (let k = 0; k < n; k++) { const t = (k + 0.5) * h; v1.push(qs(t, a / 2, a)); v2.push(d * qs(t, f + c / 2, c)); i += (v1[k] - v2[k]) * h; I.push(i); } const o = -i / 2; let p = 0, q = 0; for (let k = 0; k < n; k++) { const m = (I[k] + I[k + 1]) / 2 + o; p += (v1[k] * m) / n; q += (m * m) / n; } return [p / PB, Math.sqrt(q)]; }
  const DESC = {
    SPS: '<b>Single phase shift.</b> Both bridges give square waves. Only the outer shift φ moves.',
    EPS: '<b>Extended phase shift.</b> A zero interval in the bridge with the higher voltage only.',
    DPS: '<b>Dual phase shift.</b> The same zero interval in both bridges.',
    TPS: '<b>Triple phase shift.</b> Two independent zero intervals plus the outer shift.',
  };
  SIMS.dabmod = (host, cfg) => {
    const L = K.lab(host, {
      side: 440, h: cfg.h || 560,
      ctl: [{ id: 's', type: 'seg', label: 'Modulation', options: ['SPS', 'EPS', 'DPS', 'TPS'].map((v) => [v, v]), value: 'SPS' }, { id: 'd', label: 'Voltage ratio d', min: 0.5, max: 1, step: 0.05, value: 0.7, fmt: (v) => v.toFixed(2) }, { id: 'p', label: 'Power P / P<sub>max</sub>(d = 1)', min: 0.05, max: 0.6, step: 0.05, value: 0.15, fmt: (v) => v.toFixed(2) }],
      ro: [{ id: 'r', label: 'I<sub>rms</sub>, relative to SPS' }, { id: 'b', label: 'Backflow / P' }], text: ' ',
      steps: [{ s: 'SPS' }, { s: 'EPS' }, { s: 'DPS' }, { s: 'TPS' }],
      draw({ ctx, cv, P, ro }) {
        host.querySelector('.modecap').innerHTML = DESC[P.s];
        const b = best(P.s, P.d, P.p), r = best('SPS', P.d, P.p);
        if (!b) { ro.r('—'); ro.b('—'); ctx.font = '600 22px ' + K.font; ctx.fillStyle = col('--muted'); ctx.fillText('This power is above the limit at this voltage ratio.', 120, 200); return; }
        const w = wave(P.d, b.f, b.a, b.c), g = wavesInto(ctx, { x: 116, y: 8, w: cv.w - 130, h: cv.h - 46 }, w, PIT);
        ro.r(r ? (b.r / r.r).toFixed(2) + ' ×' : '—', r && b.r < r.r * 0.97 ? 'good' : ''); ro.b(Math.round((100 * w.bf) / w.P) + ' %'); return g;
      },
      live: 6, over({ ctx, g, tau }) { if (g) K.cursor(ctx, g, 2 * PI * tau); },
    });
    return L;
  };

  SIMS.dabzvs = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 560,
    ctl: [{ id: 'd', label: 'Voltage ratio d', min: 0.4, max: 2, step: 0.02, value: 1, fmt: (v) => v.toFixed(2) }, { id: 'p', label: 'Power, in V<sub>1</sub>²/(8f<sub>s</sub>L)', min: 0, max: 1.5, step: 0.01, value: 0.3, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 'a', label: 'Primary bridge' }, { id: 'b', label: 'Secondary bridge' }, { id: 'f', label: 'Phase shift φ' }, { id: 'l', label: 'ZVS needs P above' }],
    steps: [{ d: 1, p: 0.3 }, { d: 0.8, p: 0.15 }, { d: 1.4, p: 0.3 }, { d: 0.8, p: 0.5 }],
    draw({ ctx, cv, P, ro }) {
      const x = K.lin(0.4, 2, 161), bd = (d) => (d < 1 ? d * (1 - d * d) : (d * d - 1) / d), B = { x: 84, y: 34, w: cv.w - 104, h: cv.h - 98 };
      const X = (v) => B.x + ((v - 0.4) / 1.6) * B.w, Y = (v) => B.y + B.h - (v / 2) * B.h, area = (lo, hi, c) => { ctx.fillStyle = c; ctx.beginPath(); x.forEach((d, i) => ctx[i ? 'lineTo' : 'moveTo'](X(d), Y(hi(d)))); x.slice().reverse().forEach((d) => ctx.lineTo(X(d), Y(lo(d)))); ctx.fill(); };
      area(bd, (d) => d, col('--good') + '2e'); area(() => 0, bd, col('--bad') + '2a');
      const o = K.plot(ctx, B, { xlim: [0.4, 2], ylim: [0, 2], xticks: [0.4, 0.6, 0.8, 1, 1.2, 1.4, 1.6, 1.8, 2], yticks: [0, 0.5, 1, 1.5, 2], ylabel: 'power', ylabelOff: 62, xlabel: 'voltage ratio d = nV₂ / V₁', series: [{ x, y: x, color: col('--ink'), width: 3 }, { x, y: x.map(bd), color: col('--bad'), width: 3 }] });
      ctx.font = '700 19px ' + K.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col('--good'); ctx.fillText('ZVS in both bridges', X(1.22), Y(0.86)); ctx.fillStyle = col('--bad'); ctx.fillText('secondary hard', X(0.62), Y(0.16)); ctx.fillText('primary hard', X(1.68), Y(0.42)); ctx.fillStyle = col('--ink'); ctx.fillText('maximum power, φ = 90°', X(1.32), Y(1.62));
      const F = phiFor(P.d, P.p), ok1 = F != null && i0(P.d, F) < -1e-6, ok2 = F != null && iphi(P.d, F) > 1e-6;
      ctx.fillStyle = col('--ink'); ctx.beginPath(); ctx.arc(X(P.d), Y(P.p), 11, 0, 7); ctx.fill(); ctx.fillStyle = col('--paper'); ctx.beginPath(); ctx.arc(X(P.d), Y(P.p), 4, 0, 7); ctx.fill();
      ro.a(F == null ? 'over limit' : ok1 ? 'ZVS' : 'hard', ok1 ? 'good' : 'warn'); ro.b(F == null ? 'over limit' : ok2 ? 'ZVS' : 'hard', ok2 ? 'good' : 'warn'); ro.f(F == null ? '—' : deg(F).toFixed(1) + '°'); ro.l(bd(P.d).toFixed(2));
    },
  });

  SIMS.dabrms = function (host, cfg) {
    const cv = K.canvas(cfg.w || 960, cfg.h || 560); host.append(cv.el); let k = 9;
    function paint() {
      cv.clear(); const ds = [[1, '--ink'], [0.8, '--s1'], [0.6, '--accent'], [1.25, '--s4']], S = [];
      ds.forEach(([d, c], j) => { if (j > k) return; const a = { x: [], y: [] }, b = { x: [], y: [] }; for (const p of K.lin(0.002, Math.min(d * 0.995, 1), 220)) { const F = phiFor(d, p); if (F == null) continue; const ok = i0(d, F) < 1e-9 && iphi(d, F) > -1e-9, y = irms(d, F) / PB; (ok ? a : b).x.push(p); (ok ? a : b).y.push(y); } if (b.x.length) S.push({ x: b.x, y: b.y, color: col(c), width: 3.4, dash: [10, 7] }); if (a.x.length) S.push({ x: a.x, y: a.y, color: col(c), width: 3.8 }); });
      const o = K.plot(cv.ctx, { x: 84, y: 38, w: cv.w - 104, h: cv.h - 102 }, { xlim: [0, 1], ylim: [0, 1.5], xticks: [0, 0.2, 0.4, 0.6, 0.8, 1], yticks: [0, 0.5, 1, 1.5], ylabel: 'RMS link current (normalised)', ylabelOff: 62, xlabel: 'P / Pmax(d = 1)', series: S, legend: ds.slice(0, k + 1).map(([d, c]) => ['d = ' + d, col(c)]) });
      cv.ctx.font = '600 18px ' + K.font; cv.ctx.fillStyle = col('--muted'); cv.ctx.textAlign = 'left'; cv.ctx.fillText('dashed: ZVS lost in one bridge', o.X(0.52), o.Y(0.14));
    }
    K.onTheme(paint); paint(); return { steps: cfg.build ? 2 : 0, step(q) { if (cfg.build) { k = q + 1; paint(); } } };
  };

  // design example: computed live from the same equations
  SIMS.dabdesign = function (host) {
    const V1 = 800, n = 2, fs = 1e5, L = (n * V1 * 400 * (PI / 4) * (3 * PI / 4)) / (2 * PI * PI * fs * 1e4), wL = 2 * PI * fs * L, I = V1 / wL, base = (V1 * V1) / (8 * fs * L);
    const row = (V2, P) => { const d = (n * V2) / V1, F = phiFor(d, P / base), a = i0(d, F) * I, b = iphi(d, F) * I, z = a < 0 && b > 0 ? (Math.min(-a, b) < 2 ? 'marginal' : 'both') : a >= 0 ? 'primary lost' : 'secondary lost'; const f = (x) => (x < 0 ? '−' : '+') + Math.abs(x).toFixed(1); return `<tr><td><b>${V2} V, ${P / 1000} kW</b></td><td class="c">${d.toFixed(2)}</td><td class="c">${deg(F).toFixed(1)}°</td><td class="c">${f(a)}</td><td class="c">${f(b)}</td><td class="c">${(irms(d, F) * I).toFixed(1)}</td><td class="${z === 'both' ? 'g' : 'r'}">${z}</td></tr>`; };
    host.innerHTML = `<table class="tb md"><tr><th>V<sub>2</sub>, P</th><th class="c">d</th><th class="c">φ</th><th class="c">i(0), A</th><th class="c">i(φ), A</th><th class="c">I<sub>rms</sub>, A</th><th>ZVS</th></tr>${[[400, 1e4], [400, 1e3], [340, 1e4], [340, 1e3], [440, 1e4], [440, 1e3]].map((r) => row(...r)).join('')}</table>`;
    host.dataset.l = L; return {};
  };
})();
