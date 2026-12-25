/* EMI/EMC and MIL-STD-461: circuits, limits and labs. SI units inside, levels in dB above 1 µV, 1 µA, 1 pT or 1 µV/m (RMS).
   Example converter of the whole deck: buck, 28 V to 12 V, 10 A, 100 kHz, D = 3/7, edges 20 ns, C_in = 10 µF, C_p = 100 pF from the switch node to the chassis. */
(function () {
  'use strict';
  const PI = Math.PI, MU0 = 4e-7 * PI, C0 = 299792458, col = (n) => K.css(n), h = K.h;
  const cx = K.cx, add = (...a) => a.reduce((p, q) => [p[0] + q[0], p[1] + q[1]]), par = (a, b) => cx.div(cx.mul(a, b), cx.add(a, b)), re = (r) => [r, 0], jw = (f, L) => [0, 2 * PI * f * L], jc = (f, C) => [0, -1 / (2 * PI * f * C)];
  const dB = (v) => 20 * Math.log10(Math.max(v, 1e-30)), dBu = (v) => dB(v * 1e6), inv = (d) => Math.pow(10, d / 20) * 1e-6;
  const EX = { V: 28, Vo: 12, I: 10, D: 3 / 7, fs: 1e5, tr: 20e-9, Cin: 10e-6, Cp: 100e-12 };

  // ---------------- limits, read from the figures of the standard on the source slides: [f, level], straight lines on a log-f axis ----------------
  const LIM = {
    ceDC: [[30, 95], [2600, 95], [20e3, 66]],
    ceLo: [[60, 120], [1920, 90], [20e3, 70]], ceHi: [[120, 90], [1920, 90], [20e3, 70]],
    cs1: [[30, 136], [5e3, 136], [150e3, 106.5]], cs2: [[30, 126], [5e3, 126], [150e3, 96.5]],
    reA: [[30, 180], [100e3, 110]], reN: [[30, 160], [450, 114], [30e3, 76], [100e3, 76]],
    rsA: [[30, 180], [60, 180], [100e3, 116]], rsN: [[30, 170], [60, 170], [400, 160], [2e3, 117], [100e3, 110]],
    shA: [[10e3, 70], [100e6, 36], [18e9, 82]], shB: [[10e3, 90], [100e6, 56], [18e9, 102]],
    suI: [[10e3, 88], [0.8e6, 50], [100e6, 50], [18e9, 95]], suE: [[10e3, 60], [2e6, 24], [100e6, 24], [18e9, 69]],
  };
  const lim = (id, f) => { const L = LIM[id]; if (f < L[0][0] * 0.96 || f > L[L.length - 1][0] * 1.001) return null; if (f <= L[0][0]) return L[0][1]; for (let i = 1; i < L.length; i++) if (f <= L[i][0] * 1.001) return L[i - 1][1] + ((L[i][1] - L[i - 1][1]) * Math.log(f / L[i - 1][0])) / Math.log(L[i][0] / L[i - 1][0]); return null; };
  const relaxDC = (I) => (I > 3 ? Math.min(35, 20 * Math.log10(I / 3)) : 0), relaxAC = (I) => (I > 1 ? 20 * Math.log10(I) : 0);

  // ---------------- models ----------------
  const sinc = (x) => (Math.abs(x) < 1e-9 ? 1 : Math.sin(x) / x);
  // harmonic n of a trapezoid of height A, duty D (at half height), equal edges tr: peak value
  const trap = (n, A, D, fs, tr) => 2 * A * D * Math.abs(sinc(n * PI * D) * sinc(n * PI * tr * fs));
  const trapEnv = (f, A, D, fs, tr) => 2 * A * D * Math.min(1, (fs / (PI * D * f))) * Math.min(1, 1 / (PI * tr * f));
  // LISN of the source figure: 50 µH, 8 µF + 5 Ω at the source side (source open), 0.25 µF + (1 kΩ || 50 Ω) at the EUT side
  const lisnZ = (f) => par(add(jw(f, 50e-6), re(5), jc(f, 8e-6)), add(jc(f, 0.25e-6), re(50000 / 1050)));
  const lisnPort = (f) => 1 / Math.hypot(1, 1 / (2 * PI * f * 0.25e-6 * (50000 / 1050)));
  // differential mode: harmonic current i of the switch, C_in, series L (half of it with R2 across), X capacitor, two LISNs in series. Returns volts per ampere at ONE LISN
  function dmZ(f, q) {
    const Zl = cx.mul(re(2), lisnZ(f)), Zi = q.real ? add(jc(f, EX.Cin), re(5e-3), jw(f, 5e-9)) : jc(f, EX.Cin);
    if (!q.L) return cx.abs(par(Zi, Zl)) / 2;
    const h1 = q.real ? par(jw(f, q.L / 2), jc(f, 20e-12)) : jw(f, q.L / 2), h2 = q.R2 ? par(h1, re(q.R2)) : h1, Zs = cx.add(h1, h2), Zx = q.real ? add(jc(f, q.Cx), re(10e-3), jw(f, 10e-9)) : jc(f, q.Cx), Zb = par(Zx, Zl);
    return cx.abs(cx.div(cx.mul(Zi, Zb), add(Zi, Zs, Zb))) / 2;
  }
  // common mode: v_sw behind C_p, Y capacitors 2·C_Y at the converter, choke L_CM, two LISNs in parallel. Returns volts at each LISN per volt of v_sw
  function cmH(f, q) {
    const Zl = cx.mul(re(0.5), lisnZ(f)), Zp = jc(f, EX.Cp);
    if (!q.L) return cx.abs(cx.div(Zl, cx.add(Zp, Zl)));
    const Zc = q.real ? par(jw(f, q.L), jc(f, 20e-12)) : jw(f, q.L), Zy = q.real ? add(jc(f, 2 * q.Cy), re(10e-3), jw(f, 10e-9)) : jc(f, 2 * q.Cy), Zq = cx.add(Zc, Zl), Za = par(Zy, Zq);
    return cx.abs(cx.div(cx.mul(cx.div(Za, cx.add(Zp, Za)), Zl), Zq));
  }
  // buck, averaged model: line-to-output with and without the loop
  const BK = { L: 22e-6, C: 220e-6, rc: 5e-3, R: 1.2 };
  const bH = (f) => { const s = [0, 2 * PI * f], s2 = cx.mul(s, s), { L, C, rc, R } = BK; return cx.div(add(re(1), cx.mul(s, re(rc * C))), add(re(1), cx.mul(s, re(L / R + rc * C)), cx.mul(s2, re(L * C * (1 + rc / R))))); };
  const bT0 = (f) => { const s = [0, 2 * PI * f], w0 = 1 / Math.sqrt(BK.L * BK.C), wp = 2 * PI * 50e3, z = cx.add(re(1), cx.mul(s, re(1 / w0))), p = cx.add(re(1), cx.mul(s, re(1 / wp))); return cx.mul(cx.div(cx.mul(z, z), cx.mul(s, cx.mul(p, p))), bH(f)); };
  const bT = (f, fc) => cx.mul(re(1 / cx.abs(bT0(fc))), bT0(f));
  const audio = (f, fc) => EX.D * cx.abs(fc ? cx.div(bH(f), cx.add(re(1), bT(f, fc))) : bH(f));
  // input filter L_f, C_in, optional R_d + C_d in parallel; output impedance and bus step with a constant power load
  const FI = { L: 22e-6, C: 10e-6, r: 20e-3, n: 4 }; FI.Z0 = Math.sqrt(FI.L / FI.C); FI.Rd = FI.Z0 * Math.sqrt(((2 + FI.n) * (4 + 3 * FI.n)) / (2 * FI.n * FI.n * (4 + FI.n)));
  const zout = (f, d) => { let z = par(cx.add(re(FI.r), jw(f, FI.L)), jc(f, FI.C)); if (d) z = par(z, cx.add(re(FI.Rd), jc(f, FI.n * FI.C))); return cx.abs(z); };
  function dip(P, d, T, V1) { // bus 28 V → V1 at 50 µs; below 16 V the converter is at its duty limit and acts as a resistor
    const dt = 1e-7, N = Math.round(T / dt), Vm = 16, load = (v) => (v > Vm ? P / v : (P * v) / (Vm * Vm)); let i = P / 28, v = 28 - i * FI.r, vd = v; const x = [0], y = [v], ii = [i];
    const F = (vb, i, v, vd) => { const id = d ? (v - vd) / FI.Rd : 0; return [(vb - FI.r * i - v) / FI.L, (i - load(v) - id) / FI.C, d ? id / (FI.n * FI.C) : 0]; };
    for (let k = 0; k < N; k++) { const vb = k * dt < 50e-6 ? 28 : V1, a = F(vb, i, v, vd), b = F(vb, i + (a[0] * dt) / 2, v + (a[1] * dt) / 2, vd + (a[2] * dt) / 2); i += b[0] * dt; v += b[1] * dt; vd += b[2] * dt; if (k % 10 === 9) { x.push((k + 1) * dt); y.push(v); ii.push(i); } }
    return { x, y, i: ii };
  }
  // circular loop: field on the axis, and the flux function r·A_φ whose contours are the field lines
  const loopB = (I, a, z) => (MU0 * I * a * a) / (2 * Math.pow(a * a + z * z, 1.5));
  function ellip(m) { let a = 1, b = Math.sqrt(1 - m), c = Math.sqrt(m), s = (c * c) / 2, p = 1; for (let i = 0; i < 12 && Math.abs(c) > 1e-12; i++) { const an = (a + b) / 2; c = (a - b) / 2; b = Math.sqrt(a * b); a = an; p *= 2; s += (p * c * c) / 2; } const Kk = PI / (2 * a); return [Kk, Kk * (1 - s)]; }
  const psi = (I, a, r, z) => { if (r < 1e-9) return 0; const q = (a + r) * (a + r) + z * z, m = Math.min(0.9999999, (4 * a * r) / q), [Kk, E] = ellip(m); return ((MU0 * I) / (2 * PI)) * Math.sqrt(q) * ((1 - m / 2) * Kk - E); };
  // wire of length l and radius r; flat strap of width w and thickness t (low-frequency self inductance)
  const Lwire = (l, r) => 2e-7 * l * (Math.log((2 * l) / r) - 0.75), Lstrap = (l, w, t) => 2e-7 * l * (Math.log((2 * l) / (w + t)) + 0.5 + (0.2235 * (w + t)) / l);
  // cable with a common mode current in free space, distance 1 m: V/m per ampere. Short: uniform current; long: half-wave dipole, 60 Ω
  const cable = (f, l) => Math.min((MU0 / 2) * f * l, 60);
  const icm = (f, tr, Cp) => (trapEnv(f, EX.V, EX.D, EX.fs, tr) / Math.SQRT2) * 2 * PI * f * Cp;
  // shielding effectiveness of flat layers against a loop at distance r: chain matrices, wave impedance ωμ0r
  const MAT = { al: { s: 3.5e7, m: 1 }, st: { s: 5.8e6, m: 1000 } }, skin = (f, M) => 1 / Math.sqrt(PI * f * MU0 * M.m * M.s);
  const csinh = ([a, b]) => [Math.sinh(a) * Math.cos(b), Math.cosh(a) * Math.sin(b)], ccosh = ([a, b]) => [Math.cosh(a) * Math.cos(b), Math.sinh(a) * Math.sin(b)];
  function SE(f, layers, r) {
    let M = [re(1), re(0), re(0), re(1)]; const w = 2 * PI * f;
    for (const [m, t] of layers) {
      let N; if (m === 'air') N = [re(1), [0, w * MU0 * t], [0, w * 8.854e-12 * t], re(1)];
      else { const d = skin(f, MAT[m]), g = [t / d, t / d], e = [1 / (MAT[m].s * d), 1 / (MAT[m].s * d)], S = csinh(g), Q = ccosh(g); N = [Q, cx.mul(e, S), cx.div(S, e), Q]; }
      M = [cx.add(cx.mul(M[0], N[0]), cx.mul(M[1], N[2])), cx.add(cx.mul(M[0], N[1]), cx.mul(M[1], N[3])), cx.add(cx.mul(M[2], N[0]), cx.mul(M[3], N[2])), cx.add(cx.mul(M[2], N[1]), cx.mul(M[3], N[3]))];
    }
    const Z = [0, w * MU0 * r]; return dB(cx.abs(add(M[0], cx.div(M[1], Z), cx.mul(M[2], Z), M[3])) / 2);
  }
  window.EMC = { EX, LIM, lim, relaxDC, relaxAC, trap, trapEnv, lisnZ, lisnPort, dmZ, cmH, bH, bT, audio, FI, zout, dip, loopB, psi, Lwire, Lstrap, cable, icm, SE, skin, MAT, dBu, dB, inv };

  // ================ drawing helpers ================
  const mi = (s) => String(s).replace(/-/g, '−'), f1 = (v) => mi(v.toFixed(1)), f0 = (v) => mi(v.toFixed(0)), sg = (v, n) => mi(String(+v.toPrecision(n || 3)));
  const eng = (v, u) => { const a = Math.abs(v), q = a === 0 ? [1, ''] : a >= 1e9 ? [1e9, 'G'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'k'] : a >= 0.9995 ? [1, ''] : a >= 0.9995e-3 ? [1e-3, 'm'] : a >= 0.9995e-6 ? [1e-6, 'µ'] : a >= 0.9995e-9 ? [1e-9, 'n'] : [1e-12, 'p']; return sg(v / q[0]) + ' ' + q[1] + u; };
  const fHz = (f) => eng(f, 'Hz'), dec = (f) => (f >= 1e9 ? f / 1e9 + 'G' : f >= 1e6 ? f / 1e6 + 'M' : f >= 1e3 ? f / 1e3 + 'k' : f + '');
  const LF = (id, label, a, b, v, o) => Object.assign({ id, label, min: Math.floor(Math.log10(a) * 100 + 1e-6) / 100, max: Math.log10(b), step: 0.01, value: Math.log10(v), fmt: (q) => eng(+Math.pow(10, q).toPrecision(2), 'Hz') }, o), lg = Math.log10;
  const logs = (a, b, n) => K.lin(lg(a), lg(b), n || 300).map((v) => Math.pow(10, v));
  // plot on a logarithmic frequency axis; series use f instead of x
  function LP(ctx, B, o) {
    const [a, b] = o.f, T = []; ctx.save(); ctx.strokeStyle = col('--grid'); ctx.lineWidth = 1;
    for (let d = Math.floor(lg(a)); d <= Math.ceil(lg(b)); d++) for (let m = 1; m < 10; m++) { const f = m * Math.pow(10, d); if (f < a * 0.999 || f > b * 1.001) continue; if (m === 1) T.push([d, d >= 1 || d === 0 ? dec(f) : f + '']); else { const x = B.x + ((lg(f) - lg(a)) / (lg(b) - lg(a))) * B.w; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(x, B.y); ctx.lineTo(x, B.y + B.h); ctx.stroke(); } }
    ctx.restore();
    const g = K.plot(ctx, B, Object.assign({ xlabel: 'frequency, Hz' }, o, { xlim: [lg(a), lg(b)], xticks: T, series: (o.series || []).map((s) => Object.assign({}, s, { x: s.f.map(lg) })) }));
    return { X: (f) => g.X(lg(f)), Y: g.Y, B };
  }
  const limS = (id, up, c, w, o) => Object.assign({ f: LIM[id].map((p) => p[0]), y: LIM[id].map((p) => p[1] + (up || 0)), color: c || col('--accent'), width: w || 4 }, o);
  function sticks(ctx, g, f, y, c, w) { const { B } = g; ctx.save(); ctx.beginPath(); ctx.rect(B.x, B.y, B.w, B.h); ctx.clip(); ctx.fillStyle = c; f.forEach((q, i) => { const v = Math.max(B.y, g.Y(y[i])); ctx.fillRect(g.X(q) - w / 2, v, w, B.y + B.h - v); }); ctx.restore(); }
  const dot = (ctx, x, y, c, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r || 9, 0, 7); ctx.fill(); };
  const txt = (ctx, s, x, y, c, al, px, w) => { ctx.font = (w || 700) + ' ' + (px || 19) + 'px ' + K.font; ctx.fillStyle = c || col('--ink'); ctx.textAlign = al || 'left'; ctx.textBaseline = 'middle'; K.ctext(ctx, s, x, y); };
  const tk = (a, b, d) => { const r = []; for (let v = a; v <= b + 1e-9; v += d) r.push([v, mi(v)]); return r; };
  // a slider lab with a circuit above the controls: C = {c, h, st:[state of step 0, 1, …]}
  const labC = (host, o, C) => { const r = K.lab(host, o), c = CIRC.draw(C.c, { state: C.st[0] }), b = h('div', { style: { height: C.h + 'px', flex: 'none' } }, c.el), s0 = r.step; host.querySelector('.lab-side').prepend(b); r.step = (k) => { c.set(C.st[Math.min(k, C.st.length - 1)]); s0(k); }; return r; };

  // ================ circuits ================
  const H = { rot: -90 }, HH = (o) => Object.assign({ rot: -90, len: 100 }, o);
  CIRCS.emipath = {
    title: 'Buck converter behind two LISNs, with a stray capacitance to the chassis', vb: '-14 40 850 470',
    parts: [['V', 'V_in', 40, 230, { side: 'right', dx: -4, dy: 44 }], ['L', 'La', 135, 90, HH({ lab: '50 µH' })], ['L', 'Lb', 135, 370, HH({ lab: '50 µH' })], ['R', 'Ra', 235, 160, { len: 140, lab: '50 Ω' }], ['R', 'Rb', 235, 300, { len: 140, lab: '50 Ω' }],
      ['C', 'C_in', 385, 230, {}], ['sw', 'S_1', 500, 160, { len: 140, side: 'left' }], ['sw', 'S_2', 500, 300, { len: 140, side: 'left' }], ['C', 'C_p', 570, 440, { len: 80 }], ['L', 'L', 660, 230, HH({})], ['R', 'R', 780, 300, { len: 140 }]],
    wires: [['V_in.a', [40, 90], 'La.a'], ['V_in.b', [40, 370], 'Lb.a'], ['La.b', [500, 90]], ['Lb.b', [780, 370]], [[235, 230], [305, 230], [305, 480], [570, 480]], [[385, 90], 'C_in.a'], ['C_in.b', [385, 370]], [[500, 230], 'L.a'], ['L.b', [780, 230]], [[570, 230], [570, 400]], [[305, 480], [780, 480]]],
    dots: [[235, 90], [235, 370], [385, 90], [385, 370], [500, 230], [570, 230], [500, 370], [235, 230], [570, 480]],
    labels: [[222, 78, 'v_a', { an: 'end', cls: 'vtxt' }], [222, 358, 'v_b', { an: 'end', cls: 'vtxt' }], [776, 470, 'chassis', { an: 'end' }], [584, 214, 'v_{sw}', { an: 'start', cls: 'vtxt' }]],
    states: {
      dm: { on: ['S_1'], flow: [{ p: ['Rb', 'Ra', [235, 90], [500, 90], 'S_1', [500, 230], 'L', [780, 230], 'R', [780, 370], [235, 370], 'Rb.b'] }, { p: ['C_in', [385, 90], [500, 90]], c: 3 }] },
      cm: { on: ['S_1'], flow: [{ p: [[500, 90], 'S_1', [500, 230], [570, 230], [570, 400], 'C_p', [570, 480], [305, 480], [305, 230], [235, 230], 'Ra', [235, 90], [500, 90]], c: 2 }, { p: [[235, 230], 'Rb', [235, 370], [385, 370], 'C_in', [385, 90]], c: 2 }] },
    },
  };
  CIRCS.emipath.states.both = { on: ['S_1'], flow: CIRCS.emipath.states.dm.flow.slice(0, 1).concat(CIRCS.emipath.states.cm.flow) };
  CIRCS.lisn = {
    title: 'LISN', vb: '-34 34 700 400',
    parts: [['V', 'V_s', 50, 240, { side: 'left', dx: 0 }], ['C', 'C1', 150, 160, { lab: '8 µF', len: 140 }], ['R', 'R1', 150, 320, { lab: '5 Ω', len: 140 }], ['L', 'L1', 270, 90, HH({ lab: '50 µH', len: 120 })], ['C', 'C2', 380, 160, { lab: '0.25 µF', len: 140 }], ['R', 'R2', 380, 325, { lab: '1 kΩ', len: 130 }], ['R', 'Rm', 490, 325, { lab: '50 Ω', len: 130 }], ['box', 'EUT', 605, 240, { w: 100, h: 130, lab: 'EUT' }]],
    wires: [['V_s.a', [50, 90], 'L1.a'], ['L1.b', [605, 90], [605, 175]], ['V_s.b', [50, 390], [605, 390], [605, 305]], ['C1.b', 'R1.a'], ['C2.b', 'R2.a'], [[380, 260], [490, 260]]], dots: ['C1.a', 'R1.b', 'C2.a', 'R2.a', 'R2.b', 'Rm.b'],
    labels: [[490, 418, 'receiver', {}], [50, 418, 'power source', { an: 'middle' }], [270, 418, 'chassis', {}]],
    states: {
      pow: { flow: [['V_s', [50, 90], 'L1', [605, 90], [605, 175]], [[605, 305], [605, 390], [50, 390], 'V_s.b']] },
      noise: { flow: [{ p: [[605, 175], [605, 90], [380, 90], 'C2', [380, 260], [490, 260], 'Rm', [605, 390], [605, 305]], c: 2 }] },
      ext: { flow: [{ p: ['V_s', [50, 90], [150, 90], 'C1', 'R1', [50, 390], 'V_s.b'], c: 3 }] },
    },
  };
  const Bx = (id, x, y, w, hh, lab) => ['box', id, x, y, { w, h: hh, lab }];
  CIRCS.ce101m = {
    title: 'CE101 measurement setup', vb: '0 24 700 440',
    parts: [Bx('t1', 150, 52, 74, 34, '50 Ω'), Bx('l1', 150, 130, 100, 64, 'LISN'), Bx('l2', 150, 250, 100, 64, 'LISN'), Bx('t2', 150, 328, 74, 34, '50 Ω'), Bx('pr', 310, 130, 84, 54, 'current\nprobe'), Bx('eut', 610, 190, 130, 190, 'EUT'), Bx('rx', 310, 400, 150, 60, 'Measurement\nreceiver'), Bx('dr', 520, 400, 140, 60, 'Data\nrecorder')],
    wires: [[[40, 130], [545, 130]], [[40, 250], [545, 250]], [[150, 69], [150, 98]], [[150, 282], [150, 311]], [[150, 162], [150, 218]], [[310, 157], [310, 370]], [[385, 400], [450, 400]]],
    terms: [[40, 130, 'power', 'top'], [40, 250, 'leads', 'bottom']], labels: [[234, 112, '5 cm', { cls: 'vtxt' }], [160, 196, 'chassis', { an: 'start', cls: 'lbl sm' }], [450, 118, 'noise current', { cls: 'vtxt' }]],
    states: { m: { flow: [[[545, 130], [352, 130]], [[268, 130], [200, 130]], [[150, 162], [150, 218]], [[200, 250], [545, 250]], { p: [[310, 157], [310, 370]], c: 2, arrow: true }] } },
  };
  CIRCS.ce101c = {
    title: 'CE101 measurement system check', vb: '0 24 700 440',
    parts: [Bx('sg', 400, 62, 180, 50, 'Signal generator'), Bx('am', 400, 150, 180, 56, 'Amplifier'), ['R', 'R', 340, 290, { len: 120 }], Bx('os', 130, 290, 160, 130, 'Oscilloscope'), Bx('pr', 400, 405, 84, 50, 'current\nprobe'), Bx('rx', 600, 330, 150, 60, 'Measurement\nreceiver'), Bx('dr', 600, 220, 150, 60, 'Data\nrecorder')],
    wires: [[[340, 87], [340, 122]], [[460, 87], [460, 122]], [[340, 178], 'R.a'], ['R.b', [340, 405], [460, 405], [460, 178]], [[210, 230], [340, 230]], [[210, 350], [340, 350]], [[400, 430], [400, 452], [600, 452], [600, 360]], [[600, 300], [600, 250]]], dots: ['R.a', 'R.b'],
    states: { c: { flow: [[[340, 178], 'R', [340, 405], [358, 405]], { p: [[442, 405], [460, 405], [460, 178]] }, { p: [[400, 430], [400, 452], [600, 452], [600, 360]], c: 2 }] } },
  };
  CIRCS.emifil = {
    title: 'EMI filter with CM and DM parts, after the source slide', vb: '10 6 1200 424',
    parts: [['C', 'C_1', 120, 210, { len: 120 }], ['R', 'R_1', 205, 210, { len: 120 }], ['L', 'L1a', 310, 90, HH({ lab: 'L_1', side: 'bottom', dy: 6 })], ['L', 'L1b', 310, 330, HH({ lab: '' })], ['L', 'L_3', 450, 90, HH({ side: 'bottom', dy: 6 })], ['R', 'R_2', 450, 34, HH({ side: 'bottom', dy: -8 })], ['L', 'L_2', 450, 330, HH({})],
      ['C', 'C_3', 570, 150, { len: 120 }], ['C', 'C_2', 570, 270, { len: 120 }], ['L', 'L4a', 740, 90, HH({ lab: 'L_4', side: 'bottom', dy: 6 })], ['L', 'L4b', 740, 330, HH({ lab: '' })], ['C', 'C_4', 840, 150, { len: 120 }], ['C', 'C_5', 840, 270, { len: 120 }], ['C', 'C_6', 985, 210, { len: 120 }], Bx('conv', 1120, 210, 120, 280, 'Converter')],
    wires: [[[40, 90], 'L1a.a'], [[40, 330], 'L1b.a'], ['L1a.b', 'L_3.a'], ['L1b.b', 'L_2.a'], [[400, 90], [400, 34]], [[500, 34], [500, 90]], ['L_3.b', 'L4a.a'], ['L_2.b', 'L4b.a'], ['L4a.b', [1060, 90]], ['L4b.b', [1060, 330]], [[120, 90], 'C_1.a'], ['C_1.b', [120, 330]], [[205, 90], 'R_1.a'], ['R_1.b', [205, 330]], [[985, 90], 'C_6.a'], ['C_6.b', [985, 330]], [[570, 210], [640, 210], [640, 405]], [[840, 210], [910, 210], [910, 405]], [[600, 405], [1120, 405], [1120, 350]]],
    dots: [[120, 90], [120, 330], [205, 90], [205, 330], [570, 90], [570, 330], [840, 90], [840, 330], [985, 90], [985, 330], [570, 210], [840, 210], [640, 405], [910, 405], [400, 90], [500, 90]],
    terms: [[40, 90], [40, 330]], labels: [[40, 216, 'line', {}], [268, 112, '●', { cls: 'vtxt' }], [268, 352, '●', { cls: 'vtxt' }], [698, 112, '●', { cls: 'vtxt' }], [698, 352, '●', { cls: 'vtxt' }], [310, 216, 'CM choke', {}], [740, 216, 'CM choke', {}], [776, 386, 'chassis', {}]],
    states: {
      dm: { flow: [[[1060, 90], [985, 90], 'C_6', [985, 330], [1060, 330]], { p: [[985, 90], 'L4a', 'L_3', 'L1a', [120, 90], 'C_1', [120, 330], 'L1b', 'L_2', 'L4b', [985, 330]], c: 3 }] },
      cm: { flow: [{ p: [[1060, 90], [840, 90], 'C_4', [840, 210], [910, 210], [910, 405], [1120, 405], [1120, 350]], c: 2 }, { p: [[1060, 330], [840, 330], 'C_5', [840, 210]], c: 2 }, { p: [[840, 90], 'L4a', [570, 90], 'C_3', [570, 210], [640, 210], [640, 405], [910, 405]], c: 3 }, { p: [[840, 330], 'L4b', [570, 330], 'C_2', [570, 210]], c: 3 }] },
    },
  };
  CIRCS.frw = {
    title: 'Inductive load with a freewheeling diode', vb: '0 40 560 420',
    parts: [['V', 'V', 80, 250, { side: 'left', pol: 1 }], ['L', 'L', 250, 140, { len: 100 }], ['R', 'R', 250, 240, { len: 100 }], ['sw', 'S', 250, 365, { len: 130, side: 'right' }], ['d', 'D', 400, 190, { len: 120 }], ['C', 'C_s', 400, 365, { len: 90 }]],
    wires: [['V.a', [80, 90], [400, 90], 'D.a'], ['V.b', [80, 430], [400, 430], 'C_s.b'], [[250, 290], 'S.a'], [[250, 290], [400, 290], 'D.b'], [[400, 290], 'C_s.a']], dots: [[250, 90], [250, 290], [400, 290], [250, 430]], labels: [[232, 312, 'v_S', { an: 'end', cls: 'vtxt' }]],
    states: { on: { on: ['S'], flow: [['V', [80, 90], [250, 90], 'L', 'R', 'S', [250, 430], [80, 430], 'V.b']] }, off: { flow: [{ p: ['L', 'R', [250, 290], [400, 290], 'D', [400, 90], [250, 90], 'L.a'], c: 2 }] }, idle: {} },
  };
  CIRCS.cs101 = {
    title: 'CS101 signal injection', vb: '0 10 800 420',
    parts: [Bx('lisn', 105, 270, 80, 240, 'LISN'), ['C', 'Cb', 215, 270, { lab: '10 µF', len: 120 }], ['L', 'Ns', 340, 180, HH({ lab: '', len: 120 })], ['L', 'Np', 340, 95, HH({ lab: '', len: 120, flip: true })], Bx('amp', 560, 66, 170, 74, 'Generator +\npower amplifier'), Bx('osc', 560, 270, 140, 74, 'Oscilloscope'), Bx('eut', 720, 270, 100, 240, 'EUT')],
    wires: [[[30, 180], 'Ns.a'], ['Ns.b', [670, 180]], [[30, 360], [670, 360]], [[215, 180], 'Cb.a'], ['Cb.b', [215, 360]], ['Np.b', [475, 95]], ['Np.a', [280, 42], [475, 42]], [[560, 180], [560, 233]], [[560, 307], [560, 360]], [[292, 134], [388, 134]], [[292, 142], [388, 142]]],
    dots: [[215, 180], [215, 360], [560, 180], [560, 360]], terms: [[30, 180, 'bus', 'top'], [30, 360]], labels: [[340, 216, 'coupling transformer', {}]],
    states: { dc: { flow: [{ p: [[30, 180], [65, 180]], arrow: false }, [[145, 180], 'Ns', [670, 180]], [[670, 360], [145, 360]], { p: [[65, 360], [30, 360]], arrow: false }] }, inj: { flow: [{ p: [[215, 180], 'Ns', [670, 180]], c: 2 }, { p: [[670, 360], [215, 360], 'Cb', [215, 180]], c: 2 }] } },
  };
  CIRCS.rs101 = {
    title: 'RS101 setup', vb: '0 14 620 300',
    parts: [Bx('src', 90, 110, 130, 90, 'Signal\nsource'), Bx('pr', 215, 135, 70, 44, 'probe'), Bx('lp', 330, 110, 18, 130, ''), Bx('eut', 500, 110, 130, 130, 'EUT'), Bx('rx', 215, 262, 150, 50, 'Receiver')], wires: [[[155, 85], [321, 85]], [[155, 135], [321, 135]], [[215, 157], [215, 237]]],
    labels: [[330, 34, 'radiating loop', {}], [387, 204, '5 cm', { cls: 'vtxt' }], [387, 116, 'B →', { cls: 'vtxt' }]], states: { s: { flow: [{ p: [[155, 85], [321, 85]] }, { p: [[321, 135], [250, 135]] }, { p: [[180, 135], [155, 135]], arrow: false }] } },
  };
  const chas = (iso) => ({
    title: iso ? 'Chassis current outside the signal loop' : 'Chassis current inside the signal loop', vb: '0 40 700 420',
    parts: [Bx('A', 140, 150, 150, 130, 'Converter'), Bx('B', 560, 150, 150, 130, iso ? 'Isolated\nreceiver' : 'Receiver'), ['R', 'Z_g', 350, 180, HH({ side: 'bottom', dy: 4 })], ['R', 'Z_ch', 350, 330, HH({ lab: 'Z_{ch}' })], ['I', 'I_n', 350, 415, { rot: 90, len: 100, side: 'top' }]],
    wires: [[[215, 115], [485, 115]], [[215, 180], 'Z_g.a'], ['Z_g.b', [485, 180]], [[140, 215], [140, 330], 'Z_ch.a'], ['Z_ch.b', [560, 330]], [[560, 330], [560, iso ? 270 : 215]], [[140, 330], [140, 415], 'I_n.b'], ['I_n.a', [560, 415], [560, 330]]].concat(iso ? [[[545, 270], [575, 270]], [[545, 254], [575, 254]], [[560, 254], [560, 215]]] : []),
    dots: [[140, 330], [560, 330]], labels: [[350, 104, 'signal', {}], [200, 372, 'chassis', {}], [350, 164, 'signal return', {}]].concat(iso ? [[588, 268, 'open', { an: 'start', cls: 'vtxt' }]] : []),
    states: { s: { flow: [{ p: ['I_n', [560, 415], [560, 330], 'Z_ch', [140, 330], [140, 415], 'I_n.b'], c: 2 }].concat(iso ? [] : [{ p: [[560, 330], [560, 215]], arrow: false }, { p: [[485, 180], 'Z_g', [215, 180]] }, { p: [[140, 215], [140, 330]], arrow: false }]) } },
  });
  CIRCS.chA = chas(false); CIRCS.chB = chas(true);

  // ================ map of the 19 requirements ================
  const REQ = { CE101: 'Audio frequency currents, power leads', CE102: 'Radio frequency potentials, power leads', CE106: 'Antenna port', CS101: 'Power leads', CS103: 'Antenna port, intermodulation', CS104: 'Antenna port, rejection of undesired signals', CS105: 'Antenna port, cross-modulation', CS109: 'Structure current', CS114: 'Bulk cable injection', CS115: 'Bulk cable injection, impulse', CS116: 'Damped sinusoidal transients', CS117: 'Lightning induced transients', CS118: 'Personnel borne electrostatic discharge', RE101: 'Magnetic field', RE102: 'Electric field', RE103: 'Antenna spurious and harmonic outputs', RS101: 'Magnetic field', RS103: 'Electric field', RS105: 'Transient electromagnetic field' };
  const PLAT = { 'Surface ships': 'AALASSSLASALSAALLAL', Submarines: 'AALASSSLASASSAALLAL', 'Aircraft, Army': 'AALASSSSAAALAAALAAL', 'Aircraft, Navy': 'LALASSSSAAALALALLAL', 'Aircraft, Air Force': 'SALASSSSAAALASALSAS', 'Space systems': 'SALASSSSAAALSSALSAS', 'Ground, Army': 'SALASSSSAAASASALLAS', 'Ground, Navy': 'SALASSSSAAASASALLAL', 'Ground, Air Force': 'SALASSSSAAASASALSAS' };
  const LECT = ['CE101', 'CE102', 'CS101', 'RE101', 'RE102', 'RS101'];
  SIMS.emmap = function (host, cfg) {
    host.style.cssText += 'display:flex;flex-direction:column;gap:18px;height:100%';
    const names = Object.keys(PLAT), ids = Object.keys(REQ), chip = {}, seg = K.seg({ options: names.map((n) => [n, n]), value: names[0], onChange: (v) => paint(v, false) });
    const fam = [['CE', 'Conducted emission', 'out on cables'], ['CS', 'Conducted susceptibility', 'in on cables'], ['RE', 'Radiated emission', 'out as a field'], ['RS', 'Radiated susceptibility', 'in as a field']];
    const grid = h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1.9fr', gap: '18px', flex: '1', minHeight: 0 } });
    for (const [k, t, d] of fam) {
      const my = ids.filter((q) => q.startsWith(k)), box = h('div', { style: { display: 'grid', gridTemplateColumns: k[1] === 'S' && k[0] === 'C' ? '1fr 1fr' : '1fr', gap: '8px 12px', alignContent: 'start' } });
      for (const q of my) box.append((chip[q] = h('div', { style: { display: 'grid', gridTemplateColumns: '88px 1fr 30px', gap: '8px', alignItems: 'center', border: '2px solid var(--line)', borderRadius: '4px', padding: '9px 12px', minHeight: '56px', fontSize: '21px', lineHeight: '1.15', color: 'var(--ink2)', transition: 'all .3s' } }, h('b', null, q), h('span', null, REQ[q]), h('b', { style: { textAlign: 'center' } }))));
      grid.append(h('div', { class: 'card', style: { display: 'flex', flexDirection: 'column', gap: '10px', padding: '14px 18px' } }, h('div', { style: { fontSize: '25px', color: 'var(--ink)' }, html: `<b style="color:var(${k[1] === 'E' ? '--s1' : '--accent'});font-size:32px">${k}</b> &nbsp;<b>${t}</b><span style="color:var(--muted);font-size:21px"> · ${d}</span>` }), box));
    }
    const cnt = h('div', { style: { fontSize: '22px', color: 'var(--ink2)' } });
    host.append(seg.el, grid, cnt);
    function paint(p, only) {
      const s = PLAT[p]; seg.set(p);
      ids.forEach((q, i) => { const v = s[i], e = chip[q], off = only && !LECT.includes(q); e.lastChild.textContent = v; e.style.borderColor = off ? 'var(--line)' : v === 'A' ? 'var(--accent)' : v === 'L' ? 'var(--s4)' : 'var(--line)'; e.style.background = v === 'A' && !off ? 'color-mix(in srgb, var(--accent) 9%, transparent)' : 'transparent'; e.style.opacity = off ? 0.28 : v === 'S' && !only ? 0.55 : 1; e.lastChild.style.color = v === 'A' ? 'var(--accent)' : v === 'L' ? 'var(--s4)' : 'var(--muted)'; });
      const n = (c) => s.split(c).length - 1; cnt.innerHTML = `<b>${p}:</b> &nbsp;<b style="color:var(--accent)">A</b> applicable: ${n('A')} &nbsp;·&nbsp; <b style="color:var(--s4)">L</b> limited, see the section of the test: ${n('L')} &nbsp;·&nbsp; <b>S</b> only if the procurement documents ask for it: ${n('S')}`;
    }
    const st = [[0, 0], [4, 0], [6, 0], [0, 1]];
    return { steps: 3, step(k) { paint(names[st[k][0]], !!st[k][1]); } };
  };

  // ================ noise source: trapezoid and its spectrum ================
  SIMS.emtrap = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 800, ctl: [{ id: 'fs', label: 'Switching frequency f<sub>s</sub>', min: 20, max: 500, step: 5, value: 100, fmt: (v) => v + ' kHz' }, { id: 'd', label: 'Duty D', min: 0.05, max: 0.95, step: 0.01, value: 0.43, fmt: (v) => v.toFixed(2) }, { id: 'tr', label: 'Edge time t<sub>r</sub>', min: 5, max: 200, step: 1, value: 20, fmt: (v) => v + ' ns' }],
    ro: [{ id: 'a', label: 'First corner f<sub>1</sub>' }, { id: 'b', label: 'Second corner f<sub>2</sub>' }, { id: 'h', label: 'Fundamental' }, { id: 'e', label: 'Envelope at 30 MHz' }], text: 'Switch node voltage, 28 V high.', steps: [{ fs: 100, d: 0.43, tr: 20 }, { fs: 100, d: 0.43, tr: 100 }, { fs: 300, d: 0.43, tr: 20 }],
    draw({ ctx, cv, P, ro }) {
      const fs = P.fs * 1e3, tr = P.tr * 1e-9, T = 1 / fs, W = 20e-6, x = [0], y = [0]; for (let k = 0; k * T < W; k++) { const a = k * T; x.push(a + 1e-12, a + tr, a + P.d * T, a + P.d * T + tr); y.push(0, 28, 28, 0); } x.push(W); y.push(0);
      K.stack(ctx, { x: 92, y: 10, w: cv.w - 112, h: 104 }, { xlim: [0, W], fs: 19, xticks: [0, 5e-6, 10e-6, 15e-6, 20e-6].map((v) => [v, (v * 1e6).toFixed(0) + (v ? ' µs' : '')]), rows: [{ lab: 'v_{sw}', ylim: [-2, 31], s: [{ x, y, color: col('--s1'), width: 3 }] }] });
      const B = { x: 92, y: 190, w: cv.w - 112, h: cv.h - 254 }, F = [1e4, 1e8], fn = [], yn = []; for (let n = 1; n * fs <= F[1]; n++) { fn.push(n * fs); yn.push(dBu(trap(n, 28, P.d, fs, tr) / Math.SQRT2)); }
      const c1 = fs / (PI * P.d), c2 = 1 / (PI * tr), ef = logs(1e4, 1e8, 400), g = LP(ctx, B, { f: F, ylim: [20, 160], yticks: tk(20, 160, 20), ylabel: 'level, dBµV', ylabelOff: 66, legend: [['harmonics', col('--s1')], ['envelope', col('--accent')]] });
      sticks(ctx, g, fn, yn, col('--s1'), 2.4);
      LP(ctx, B, { f: F, ylim: [20, 160], series: [{ f: ef, y: ef.map((f) => dBu(trapEnv(f, 28, P.d, fs, tr) / Math.SQRT2)), color: col('--accent'), width: 3.6 }] });
      const env = (f) => dBu(trapEnv(f, 28, P.d, fs, tr) / Math.SQRT2);
      for (const [f, s] of [[c1, 'f_1'], [c2, 'f_2']]) if (f < 1e8) { dot(ctx, g.X(f), g.Y(env(f)), col('--accent'), 8); txt(ctx, s, g.X(f) + 6, g.Y(env(f)) - 22, col('--accent'), 'left', 21); }
      const mid = (a, b) => Math.sqrt(a * b); txt(ctx, '−20 dB/dec', g.X(mid(c1, c2)) + 12, g.Y(env(mid(c1, c2))) - 20, col('--muted')); if (c2 < 3e7) txt(ctx, '−40 dB/dec', Math.min(g.X(mid(c2, 1e8)) + 10, B.x + B.w - 106), g.Y(env(mid(c2, 1e8))) - 20, col('--muted'));
      ro.a(fHz(c1)); ro.b(fHz(c2)); ro.h(f0(yn[0]) + ' dBµV'); ro.e(f0(env(3e7)) + ' dBµV', env(3e7) < 80 ? 'good' : 'warn');
    },
  });

  // ================ DM and CM paths with the two LISN voltages ================
  SIMS.empath = function (host, cfg) {
    const hh = cfg.h || 780, W = 1472 - 850 - 26; host.classList.add('sim'); host.style.gridTemplateColumns = '850px 1fr'; host.style.gap = '26px';
    const c = CIRC.draw('emipath', { state: 'dm' }), cv = K.canvas(W, hh); host.append(h('div', { class: 'sim-col' }, c.el, h('div', { class: 'schleg', html: '<span style="color:var(--flow)">● differential mode</span><span style="color:var(--s1)">● common mode</span><span style="color:var(--s3)">● stays in the input capacitor</span>' })), h('div', { class: 'sim-col' }, cv.el));
    // one period, computed: C_in ripple (source current constant) and the C_p current through 25 Ω
    const T = 1e-5, tr = EX.tr, D = EX.D, Ii = D * EX.I, t = [], dm = [], cm = []; let q = 0, vc = 0; { const N = 25000, dt = T / N, RC = 25 * EX.Cp; const a = [], b = []; for (let k = 0; k <= N; k++) { const u = k * dt, on = u >= tr / 2 && u < D * T + tr / 2, dv = u < tr ? EX.V / tr : u >= D * T && u < D * T + tr ? -EX.V / tr : 0; a.push(q); b.push(-vc); q += ((Ii - (on ? EX.I : 0)) / EX.Cin) * dt; vc += dt * dv; vc *= Math.exp(-dt / RC); } const m = a.reduce((p, r) => p + r, 0) / a.length; for (let k = 0; k <= N; k += 5) { t.push(k * dt); dm.push((a[k] - m) / 2); cm.push(b[k]); } }
    let k = 0;
    function paint() {
      cv.clear(); const u = k === 1 ? 0 : 1, w = k === 0 ? 0 : 1, va = dm.map((v, i) => u * v + w * cm[i]), vb = dm.map((v, i) => -u * v + w * cm[i]), Y = { ylim: [-4, 4], yticks: [[-3, '−3 V'], [0, '0'], [3, '3 V']] };
      const O = col('--s4'), B = col('--s1');
      K.stack(cv.ctx, { x: 150, y: 10, w: W - 166, h: hh - 60 }, { xlim: [0, T], gap: 22, fs: 19, labx: 62, xticks: [[0, '0'], [D * T, 'DT_s'], [T, 'T_s']], rows: [Object.assign({ lab: 'v_a', s: [{ x: t, y: va, width: 2.6 }] }, Y), Object.assign({ lab: 'v_b', s: [{ x: t, y: vb, width: 2.6 }] }, Y), Object.assign({ lab: 'v_{DM}', color: O, s: [{ x: t, y: va.map((v, i) => (v - vb[i]) / 2), color: O, width: 3 }] }, Y), Object.assign({ lab: 'v_{CM}', color: B, s: [{ x: t, y: va.map((v, i) => (v + vb[i]) / 2), color: B, width: 3 }] }, Y)] });
    }
    K.onTheme(paint);
    return { steps: 2, step(q0) { k = q0; c.set(['dm', 'cm', 'both'][k]); paint(); } };
  };

  // ================ LISN ================
  SIMS.emlisn = (host, cfg) => labC(host, {
    side: 640, h: cfg.h || 800, ctl: [LF('f', 'Frequency', 10, 1e7, 100)], ro: [{ id: 'z', label: 'Impedance seen by the EUT' }, { id: 'p', label: 'Share of the voltage at the port' }],
    steps: [{ f: 2 }, { f: 5.7 }, { f: 5.7 }],
    draw({ ctx, cv, P, ro }) {
      const F = [10, 1e7], B = { x: 86, y: 40, w: cv.w - 106, h: cv.h - 104 }, f = logs(10, 1e7, 500), z = f.map((q) => lg(cx.abs(lisnZ(q)))), q = Math.pow(10, P.f), Z = cx.abs(lisnZ(q));
      const R = [[1e4, 5.3], [2e4, 7.4], [3e4, 10], [5e4, 15.5], [1e5, 26], [2e5, 36.5], [5e5, 45], [1e6, 47], [1e7, 48]], hi = logs(1e4, 1e7, 100);
      const g = LP(ctx, B, { f: F, ylim: [-0.7, 4], yticks: [[0, '1'], [1, '10'], [2, '100'], [3, '1k'], [4, '10k']], ylabel: '|Z|, Ω', ylabelOff: 62, series: [{ f: hi, y: hi.map((v) => lg(1.2 * cx.abs(lisnZ(v)))), color: col('--accent'), width: 1.6, dash: [7, 6] }, { f: hi, y: hi.map((v) => lg(0.8 * cx.abs(lisnZ(v)))), color: col('--accent'), width: 1.6, dash: [7, 6] }, { f, y: z, color: col('--accent'), width: 4 }], legend: [['computed', col('--accent')], ['±20 %', col('--accent'), [7, 6]]] });
      for (const [a, b] of R) { ctx.strokeStyle = col('--ink'); ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(g.X(a), g.Y(lg(b)), 7, 0, 7); ctx.stroke(); }
      txt(ctx, '○ read from the figure of the standard', B.x + B.w - 12, B.y + 22, col('--ink2'), 'right', 18, 600); dot(ctx, g.X(q), g.Y(lg(Z)), col('--s1'), 9);
      ro.z(eng(Z, 'Ω')); ro.p((100 * lisnPort(q)).toFixed(0) + ' %', lisnPort(q) > 0.95 ? 'good' : '');
    },
  }, { c: 'lisn', h: 420, st: ['pow', 'noise', 'ext'] });

  // ================ CE101 on a DC bus ================
  SIMS.emce1 = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 800, ctl: [{ id: 'i', label: 'Input current', min: 1, max: 40, step: 0.1, value: 4.3, fmt: (v) => v.toFixed(1) + ' A' }, { id: 'm', label: 'Load pulsation, ±', min: 1, max: 50, step: 1, value: 20, fmt: (v) => v + ' %' }, LF('p', 'Pulse frequency', 30, 5000, 1000), LF('c', 'Corner of the input filter', 100, 30000, 10000)],
    ro: [{ id: 'l', label: 'Limit at the pulse frequency' }, { id: 'v', label: 'Level there' }, { id: 'r', label: 'Relaxation, 20 log(I/3 A)' }, { id: 'w', label: 'Worst margin' }],
    steps: [{ i: 4.3, m: 20, p: 3, c: 4 }, { i: 4.3, m: 20, p: 3, c: lg(200) }, { i: 4.3, m: 2, p: 3, c: 4 }],
    draw({ ctx, cv, P, ro }) {
      const F = [10, 5e5], B = { x: 86, y: 40, w: cv.w - 106, h: cv.h - 104 }, fp = Math.pow(10, P.p), fc = Math.pow(10, P.c), rl = relaxDC(P.i), flt = (f) => 1 / Math.hypot(1 - (f / fc) ** 2, 1.4 * (f / fc)), fn = [], y = []; let w = [1e9, 0];
      for (let n = 1; n * fp <= 2e4; n += 2) { const v = dBu(((P.i * P.m) / 100) * (4 / (PI * n)) / Math.SQRT2 * flt(n * fp)); fn.push(n * fp); y.push(v); const l = lim('ceDC', n * fp) + rl; if (l - v < w[0]) w = [l - v, n * fp]; }
      const g = LP(ctx, B, { f: F, ylim: [40, 150], yticks: tk(40, 150, 10), ylabel: 'input current, dBµA', ylabelOff: 62, series: [limS('ceDC', rl)].concat(rl > 0 ? [limS('ceDC', 0, null, 2, { dash: [8, 7] })] : []), legend: [['harmonics of the pulsed load', col('--s1')], ['limit', col('--accent')]].concat(rl > 0 ? [['≤ 3 A', col('--accent'), [8, 7]]] : []) });
      ctx.fillStyle = col('--muted') + '1c'; ctx.fillRect(g.X(2e4), B.y, B.x + B.w - g.X(2e4), B.h); txt(ctx, 'outside CE101', (g.X(2e4) + B.x + B.w) / 2, B.y + 20, col('--muted'), 'center', 17);
      sticks(ctx, g, fn, y, col('--s1'), 5); const I1 = trap(1, P.i / EX.D, EX.D, EX.fs, EX.tr) / Math.SQRT2; sticks(ctx, g, [1e5], [dBu(I1)], col('--muted'), 7); txt(ctx, 'f_s', g.X(1e5) + 10, g.Y(dBu(I1)) - 6, col('--muted'));
      ro.l(f1(lim('ceDC', fp) + rl) + ' dBµA'); ro.v(f1(y[0]) + ' dBµA'); ro.r(f1(rl) + ' dB'); ro.w((w[0] >= 0 ? '+' : '') + f1(w[0]) + ' dB', w[0] >= 0 ? 'good' : 'warn');
    },
  });
  // ================ CE101 on a 60 Hz bus ================
  SIMS.emce2 = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 800, ctl: [{ id: 'k', type: 'seg', label: 'Rectifier, flat DC current', options: [[2, '1-phase'], [6, '6-pulse'], [12, '12-pulse']], value: 6 }, { id: 'p', type: 'seg', label: 'Input power', options: [[0, '&lt; 1 kVA'], [1, '≥ 1 kVA']], value: 1 }, { id: 'i', label: 'Fundamental current', min: 1, max: 50, step: 0.5, value: 10, fmt: (v) => v + ' A' }],
    ro: [{ id: 'r', label: 'Relaxation, 20 log(I<sub>1</sub>)' }, { id: 'h', label: 'Worst harmonic' }, { id: 'w', label: 'Worst margin' }, { id: 'l', label: 'Limit / fundamental there' }], steps: [{ k: 6, p: 1, i: 10 }, { k: 12, p: 1, i: 10 }, { k: 2, p: 0, i: 5 }],
    draw({ ctx, cv, P, ro }) {
      const F = [30, 3e4], B = { x: 86, y: 40, w: cv.w - 106, h: cv.h - 104 }, id = P.p ? 'ceHi' : 'ceLo', rl = relaxAC(P.i), fn = [], y = []; let w = [1e9, 0];
      for (let n = 2; n * 60 <= 2e4; n++) { if (!(P.k === 2 ? n % 2 === 1 : n % P.k === 1 || n % P.k === P.k - 1)) continue; const v = dBu(P.i / n); fn.push(n * 60); y.push(v); const l = lim(id, n * 60) + rl; if (l - v < w[0] - 0.02) w = [l - v, n]; }
      const g = LP(ctx, B, { f: F, ylim: [60, 160], yticks: tk(60, 160, 10), ylabel: 'input current, dBµA', ylabelOff: 62, series: [limS(id, rl), limS(P.p ? 'ceLo' : 'ceHi', rl, col('--muted'), 2, { dash: [8, 7] })], legend: [['fundamental', col('--off')], ['harmonics', col('--s1')], ['limit', col('--accent')], ['other power class', col('--muted'), [8, 7]]] });
      sticks(ctx, g, [60], [dBu(P.i)], col('--off'), 8); sticks(ctx, g, fn, y, col('--s1'), 4);
      const l = lim(id, w[1] * 60); ro.r(f1(rl) + ' dB'); ro.h(w[1] + ', at ' + fHz(w[1] * 60)); ro.w((w[0] >= 0 ? '+' : '') + f1(w[0]) + ' dB', w[0] >= -0.2 ? 'good' : 'warn'); ro.l(((100 * inv(l)) / (P.i > 1 ? 1 : P.i)).toFixed(1) + ' %');
    },
  });

  // ================ filter: attenuation curves ================
  const FC = [{ id: 'l', label: 'DM inductance L<sub>2</sub> + L<sub>3</sub>', min: 5, max: 150, step: 1, value: 22, fmt: (v) => v + ' µH' }, { id: 'x', label: 'X capacitor', min: 0.5, max: 20, step: 0.1, value: 2.2, fmt: (v) => v.toFixed(1) + ' µF' }, { id: 'm', label: 'CM choke', min: 0.2, max: 5, step: 0.1, value: 1, fmt: (v) => v.toFixed(1) + ' mH' }, { id: 'y', label: 'Y capacitor, each', min: 1, max: 50, step: 1, value: 10, fmt: (v) => v + ' nF' }];
  const qd = (P, real) => ({ L: P.l * 1e-6, Cx: P.x * 1e-6, R2: P.r || 0, real }), qc = (P, real) => ({ L: P.m * 1e-3, Cy: P.y * 1e-9, real });
  SIMS.emfil = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 800, ctl: FC.concat([{ id: 'r', type: 'seg', label: 'Damping R<sub>2</sub> across L<sub>3</sub>', options: [[0, 'none'], [10, '10 Ω']], value: 0 }, { id: 'q', type: 'seg', label: 'Parts', options: [[0, 'ideal'], [1, 'with parasitics']], value: 0 }]),
    ro: [{ id: 'a', label: 'DM at 100 kHz' }, { id: 'b', label: 'CM at 100 kHz' }, { id: 'c', label: 'DM at 10 MHz' }, { id: 'd', label: 'CM at 10 MHz' }],
    steps: [{ l: 22, x: 2.2, m: 1, y: 10, r: 0, q: 0 }, { l: 22, x: 2.2, m: 1, y: 10, r: 10, q: 0 }, { l: 22, x: 2.2, m: 1, y: 10, r: 10, q: 1 }],
    draw({ ctx, cv, P, ro }) {
      const F = [1e4, 3e7], B = { x: 86, y: 40, w: cv.w - 106, h: cv.h - 104 }, f = logs(1e4, 3e7, 700), rl = !!P.q, D = (q) => dB(dmZ(q, { real: rl }) / dmZ(q, qd(P, rl))), C = (q) => dB(cmH(q, { real: rl }) / cmH(q, qc(P, rl)));
      const g = LP(ctx, B, { f: F, ylim: [-150, 40], yticks: tk(-140, 40, 20), ylabel: 'voltage at the LISN, with / without filter, dB', ylabelOff: 66, series: [{ f: [1e4, 3e7], y: [0, 0], color: col('--ink2'), width: 1.6 }, { f, y: f.map((q) => -D(q)), color: col('--s4'), width: 4 }, { f, y: f.map((q) => -C(q)), color: col('--s1'), width: 4 }], legend: [['DM', col('--s4')], ['CM', col('--s1')]] });
      dot(ctx, g.X(1e5), g.Y(-D(1e5)), col('--s4')); dot(ctx, g.X(1e5), g.Y(-C(1e5)), col('--s1')); ctx.strokeStyle = col('--muted'); ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(g.X(1e5), B.y); ctx.lineTo(g.X(1e5), B.y + B.h); ctx.stroke(); ctx.setLineDash([]); txt(ctx, 'f_s', g.X(1e5) + 8, B.y + B.h - 18, col('--muted'));
      ro.a(f0(-D(1e5)) + ' dB'); ro.b(f0(-C(1e5)) + ' dB'); ro.c(f0(-D(1e7)) + ' dB'); ro.d(f0(-C(1e7)) + ' dB');
    },
  });

  // ================ freewheeling diode ================
  const FW = { V: 28, L: 10e-3, R: 14, Vd: 0.7, ton: 3e-3, Cs: 1e-9 }; FW.tau = FW.L / FW.R; FW.I = (FW.V / FW.R) * (1 - Math.exp(-FW.ton / FW.tau)); FW.tz = FW.tau * Math.log(1 + (FW.I * FW.R) / FW.Vd); FW.pk = FW.I * Math.sqrt(FW.L / FW.Cs); window.EMC.FW = FW;
  MODES.frw = {
    c: 'frw',
    waves() {
      const x = K.lin(0, 6.6e-3, 1321), off = (t) => Math.max(0, -FW.Vd / FW.R + (FW.I + FW.Vd / FW.R) * Math.exp(-(t - FW.ton) / FW.tau)), i = x.map((t) => (t < FW.ton ? (FW.V / FW.R) * (1 - Math.exp(-t / FW.tau)) : off(t))), v = x.map((t, k) => (t < FW.ton ? 0 : i[k] > 0 ? FW.V + FW.Vd : FW.V)), id = x.map((t, k) => (t < FW.ton ? 0 : i[k]));
      return { xlim: [0, 6.6e-3], left: 128, labx: 64, fs: 18, gap: 20, xticks: [[0, '0'], [FW.ton, '3 ms'], [FW.ton + FW.tz, '5.6 ms']], rows: [{ lab: 'S', h: 0.45, ylim: [-0.1, 1.2], s: [{ x, y: x.map((t) => (t < FW.ton ? 1 : 0)), step: 1, width: 3 }] }, { lab: 'i_L', ylim: [0, 2.3], yticks: [[2, '2 A', 1]], s: [{ x, y: i, color: col('--accent'), width: 3.2 }] }, { lab: 'i_D', ylim: [0, 2.3], yticks: [[2, '2 A', 1]], s: [{ x, y: id, color: col('--s1'), width: 3.2 }] }, { lab: 'v_S', h: 1.2, ylim: [-2, 42], yticks: [[0, '0'], [28, '28 V', 1]], s: [{ x, y: v, color: col('--ink'), width: 3.2 }, { x: [FW.ton, FW.ton + 1e-6, FW.ton + 2e-5], y: [0, 60, 60], color: col('--muted'), width: 2.4, dash: [7, 6], nodot: 1 }] }] };
    },
    modes: [
      { st: 'on', n: 'Switch on', eq: 'L·di/dt = V − R·i', x0: 0, x1: FW.ton, t: 'Switch on', cap: 'The current rises to 2 A. The coil stores ½LI² = 19 mJ.' },
      { st: 'off', n: 'Freewheeling', eq: 'L·di/dt = −V<sub>D</sub> − R·i, &nbsp;v<sub>S</sub> = V + V<sub>D</sub>', x0: FW.ton, x1: FW.ton + FW.tz, t: 'Switch off, the diode conducts', cap: 'The coil current keeps flowing through D. The switch sees only <b>28.7 V</b>.' },
      { st: 'idle', n: 'Idle', eq: 'i = 0, &nbsp;v<sub>S</sub> = V', x0: FW.ton + FW.tz, x1: 6.6e-3, t: 'No current', cap: 'The energy is gone, mostly as heat in R.' },
    ],
  };

  // ================ CS101: injection setup and limits ================
  SIMS.emcs = (host, cfg) => labC(host, {
    side: 780, h: cfg.h || 800, ctl: [{ id: 'v', type: 'seg', label: 'Nominal bus voltage', options: [[1, 'above 28 V'], [2, '28 V or below']], value: 1 }, LF('f', 'Test frequency', 30, 150e3, 1000)], ro: [{ id: 'u', label: 'Voltage at the EUT, RMS' }, { id: 'p', label: 'Power that this voltage gives in 0.5 Ω' }], steps: [{ v: 1, f: 3 }, { v: 1, f: 3 }, { v: 2, f: 3 }, { v: 2, f: lg(150e3) }],
    draw({ ctx, cv, P, ro }) {
      const F = [10, 1e6], B = { x: 86, y: 40, w: cv.w - 104, h: cv.h - 104 }, id = 'cs' + P.v, q = Math.pow(10, P.f), L = lim(id, q), U = inv(L);
      const g = LP(ctx, B, { f: F, ylim: [80, 150], yticks: tk(80, 150, 10), ylabel: 'injected voltage, dBµV', ylabelOff: 62, series: [limS('cs1', 0, P.v === 1 ? col('--accent') : col('--muted'), P.v === 1 ? 5 : 2.4), limS('cs2', 0, P.v === 2 ? col('--accent') : col('--muted'), P.v === 2 ? 5 : 2.4)], legend: [['limit in use', col('--accent')], ['other curve', col('--muted')]] });
      txt(ctx, 'above 28 V', g.X(40), g.Y(136) - 18, P.v === 1 ? col('--accent') : col('--muted'), 'left', 18); txt(ctx, '28 V or below', g.X(40), g.Y(126) - 18, P.v === 2 ? col('--accent') : col('--muted'), 'left', 18); dot(ctx, g.X(q), g.Y(L), col('--s1'));
      ro.u(eng(U, 'V') + ' &nbsp;(' + f1(L) + ' dBµV)'); ro.p(eng((U * U) / 0.5, 'W'));
    },
  }, { c: 'cs101', h: 400, st: ['dc', 'inj', 'inj', 'inj'] });

  // ================ audio susceptibility ================
  SIMS.emaud = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 800, ctl: [{ id: 'm', type: 'seg', label: 'Voltage loop', options: [[0, 'open'], [1, 'closed']], value: 0 }, { id: 'c', label: 'Crossover of the loop', min: 2, max: 20, step: 0.5, value: 10, fmt: (v) => v + ' kHz', with: { m: 1 } }, LF('f', 'Injected frequency', 30, 5e4, 1000)],
    ro: [{ id: 'i', label: 'Injected' }, { id: 'o', label: 'Output, peak to peak' }, { id: 'w', label: 'Worst output' }, { id: 'a', label: 'at' }], text: 'Target: 1 % of 12 V, 120 mV peak to peak.', steps: [{ m: 0, c: 10, f: 3 }, { m: 1, c: 10, f: 3 }, { m: 1, c: 10, f: lg(3470) }, { m: 1, c: 20, f: lg(2570) }],
    draw({ ctx, cv, P, ro }) {
      const F = [30, 5e4], B = { x: 86, y: 40, w: cv.w - 106, h: cv.h - 104 }, f = logs(30, 5e4, 500), fc = P.m ? P.c * 1e3 : 0, out = (q, c) => dBu(inv(lim('cs2', q)) * audio(q, c)), y = f.map((q) => out(q, fc)), q = Math.pow(10, P.f), pp = (d) => inv(d) * 2 * Math.SQRT2; let w = 0; y.forEach((v, i) => { if (v > y[w]) w = i; });
      const tg = dBu(0.12 / 2 / Math.SQRT2), g = LP(ctx, B, { f: F, ylim: [40, 145], yticks: tk(40, 140, 20), ylabel: 'level, dBµV', ylabelOff: 62, series: [limS('cs2', 0, col('--accent'), 3.4), { f, y: f.map((v) => out(v, 0)), color: col('--muted'), width: P.m ? 2.2 : 4.6 }].concat(P.m ? [{ f, y, color: col('--s1'), width: 4.6 }] : []).concat([{ f: F, y: [tg, tg], color: col('--s3'), width: 2.4, dash: [9, 7] }]), legend: [['injected, CS101', col('--accent')], ['output, open loop', col('--muted')]].concat(P.m ? [['closed loop', col('--s1')]] : []).concat([['target', col('--s3'), [9, 7]]]) });
      dot(ctx, g.X(q), g.Y(lim('cs2', q)), col('--accent')); dot(ctx, g.X(q), g.Y(out(q, fc)), P.m ? col('--s1') : col('--muted'));
      ro.i(eng(inv(lim('cs2', q)), 'V') + ' RMS'); ro.o(eng(pp(out(q, fc)), 'V'), pp(out(q, fc)) > 0.12 ? 'warn' : 'good'); ro.w(eng(pp(y[w]), 'V'), pp(y[w]) > 0.12 ? 'warn' : 'good'); ro.a(fHz(f[w]));
    },
  });

  // ================ constant power load on an input filter ================
  SIMS.emneg = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 800, ctl: [{ id: 'p', label: 'Converter power', min: 2, max: 240, step: 1, value: 120, fmt: (v) => v + ' W' }, { id: 'd', type: 'seg', label: 'Damping branch R<sub>d</sub>, C<sub>d</sub>', options: [[0, 'none'], [1, '0.9 Ω + 40 µF']], value: 0 }],
    ro: [{ id: 'r', label: 'Input resistance' }, { id: 'z', label: 'Peak of Z<sub>out</sub>' }, { id: 's', label: 'After the bus step', wide: 1 }], text: 'L<sub>f</sub> = 22 µH with 20 mΩ, C<sub>in</sub> = 10 µF. The bus steps from 28 V to 26 V.', steps: [{ p: 120, d: 0 }, { p: 5, d: 0 }, { p: 120, d: 1 }],
    draw({ ctx, cv, P, ro }) {
      const w1 = Math.round(cv.w * 0.47), F = [1e3, 1e5], B = { x: 84, y: 40, w: w1 - 100, h: cv.h - 104 }, f = logs(1e3, 1e5, 500), z = f.map((q) => zout(q, P.d)), rn = 784 / P.p, pk = Math.max(...logs(1e3, 1e5, 6000).map((q) => zout(q, P.d)));
      LP(ctx, B, { f: F, ylim: [-1.6, 2.6], yticks: [[-1, '0.1'], [0, '1'], [1, '10'], [2, '100']], ylabel: 'impedance, Ω', ylabelOff: 60, series: [{ f, y: z.map(lg), color: col('--s1'), width: 4 }, { f: F, y: [lg(rn), lg(rn)], color: col('--accent'), width: 3.4 }], legend: [['Z_out of the filter'.replace('_', ' '), col('--s1')], ['V²/P', col('--accent')]] });
      const D = dip(P.p, P.d, 1.2e-3, 26), hi = Math.max(...D.y), g = K.plot(ctx, { x: w1 + 74, y: 40, w: cv.w - w1 - 90, h: cv.h - 104 }, { xlim: [0, 1.2], ylim: hi > 36 ? [0, 60] : [20, 32], xticks: [0, 0.2, 0.4, 0.6, 0.8, 1], yticks: hi > 36 ? tk(0, 60, 10) : tk(20, 32, 2), ylabel: 'converter input voltage, V', ylabelOff: 52, xlabel: 'time, ms', series: [{ x: D.x.map((t) => t * 1e3), y: D.y, color: col('--ink'), width: 3 }] }); void g;
      const E = D.y.slice(-300), sw = Math.max(...E) - Math.min(...E), E0 = D.y.slice(-600, -300), sw0 = Math.max(...E0) - Math.min(...E0); ro.r(mi('-' + rn.toFixed(1)) + ' Ω'); ro.z(eng(pk, 'Ω'), pk < rn ? 'good' : 'warn'); ro.s(sw > 20 ? 'oscillates' : sw < sw0 || sw < 0.05 ? 'settles' : 'the oscillation grows', sw > sw0 && sw > 0.05 ? 'warn' : 'good');
    },
  });

  // ================ twisted pair ================
  SIMS.emtwist = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 800, ctl: [{ id: 'n', label: 'Twists per metre', min: 0, max: 60, step: 1, value: 0, fmt: (v) => (v ? v + '' : 'straight') }, { id: 's', label: 'Spacing of the wires', min: 1, max: 20, step: 0.5, value: 5, fmt: (v) => v + ' mm' }, LF('f', 'Frequency', 30, 1e5, 1e5), { id: 'w', type: 'seg', label: 'Field: RS101 limit', options: [['rsN', 'Navy'], ['rsA', 'Army']], value: 'rsN' }],
    ro: [{ id: 'a', label: 'Net area' }, { id: 'v', label: 'Induced voltage' }, { id: 'r', label: 'Against straight wires', wide: 1 }], text: 'Pair of 1 m in a uniform field, normal to it.', steps: [{ n: 0, s: 5, f: 5, w: 'rsN' }, { n: 10, s: 5, f: 5, w: 'rsN' }, { n: 50, s: 5, f: 5, w: 'rsN' }],
    draw({ ctx, cv, P, ro }) {
      const s = P.s * 1e-3, a0 = s, a = P.n ? s / (2 * PI * P.n) : a0, x0 = 40, w = cv.w - 80, ym = 150, am = 34 + P.s * 3, N = 1400, sh = 0.4 + 0; // 40 cm of the pair are drawn
      txt(ctx, '40 cm of the pair, spacing not to scale', x0, 22, col('--muted'), 'left', 18, 600); const ph = (x) => (P.n ? Math.cos(2 * PI * P.n * x) : 1);
      for (const [sg0, c] of [[1, col('--accent') + '38'], [-1, col('--s1') + '38']]) { ctx.fillStyle = c; ctx.beginPath(); for (let i = 0; i <= N; i++) { const u = i / N, p = ph(u * sh), v = p * sg0 > 0 ? p : 0; ctx.lineTo(x0 + u * w, ym - am * Math.abs(v)); } for (let i = N; i >= 0; i--) { const u = i / N, p = ph(u * sh), v = p * sg0 > 0 ? p : 0; ctx.lineTo(x0 + u * w, ym + am * Math.abs(v)); } ctx.fill(); }
      for (const [q, c] of [[1, col('--ink')], [-1, col('--muted')]]) { ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.beginPath(); for (let i = 0; i <= N; i++) { const u = i / N; ctx.lineTo(x0 + u * w, ym - q * am * ph(u * sh)); } ctx.stroke(); }
      txt(ctx, 'red area: +ωB·A,  blue area: −ωB·A. Neighbours cancel.', x0, 278, col('--ink2'), 'left', 19, 600);
      const F = [30, 1e5], B = { x: 86, y: 340, w: cv.w - 106, h: cv.h - 404 }, f = logs(30, 1e5, 300), V = (q, A) => 2 * PI * q * inv(lim(P.w, q)) * 1e-6 * A, q = Math.pow(10, P.f), g = LP(ctx, B, { f: F, ylim: [-20, 70], yticks: tk(-20, 60, 20), ylabel: 'induced voltage, dBµV', ylabelOff: 62, series: [{ f, y: f.map((v) => dBu(V(v, a0))), color: col('--muted'), width: 3 }, { f, y: f.map((v) => dBu(V(v, a))), color: col('--s1'), width: 4.4 }], legend: [['straight', col('--muted')], ['this pair', col('--s1')]] });
      dot(ctx, g.X(q), g.Y(dBu(V(q, a))), col('--s1')); ro.a(sg(a * 1e4) + ' cm²'); ro.v(eng(V(q, a), 'V'), P.n ? 'good' : 'warn'); ro.r(P.n ? f1(dB(a / a0)) + ' dB, worst case' : 'reference');
    },
  });

  // ================ shield termination ================
  SIMS.empig = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 800, ctl: [{ id: 'l', label: 'Pigtail length', min: 5, max: 150, step: 1, value: 50, fmt: (v) => v + ' mm' }, { id: 'i', label: 'Shield current', min: 1, max: 100, step: 1, value: 10, fmt: (v) => v + ' mA' }, LF('f', 'Frequency', 1e4, 1e8, 1e7)], ro: [{ id: 'n', label: 'Pigtail inductance' }, { id: 'z', label: 'Its impedance' }, { id: 'v', label: 'Voltage, pigtail' }, { id: 'c', label: 'Voltage, 360° clamp' }], text: 'Clamp: 2.5 mΩ contact resistance, assumed.', steps: [{ l: 50, i: 10, f: 7 }, { l: 10, i: 10, f: 7 }, { l: 50, i: 10, f: 5 }],
    draw({ ctx, cv, P, ro }) {
      const sk = (x, pig) => { // sketch: cable with braid entering a metal wall
        const y = 128, W = x + 330; txt(ctx, pig ? 'pigtail' : '360° clamp in the backshell', x, 22, pig ? col('--accent') : col('--s3'), 'left', 21);
        ctx.fillStyle = col('--line'); ctx.fillRect(W, 44, 16, 60); ctx.fillRect(W, 152, 16, 60); ctx.fillStyle = col('--off'); ctx.fillRect(x, y - 30, pig ? 190 : 330, 60); ctx.strokeStyle = col('--paper'); ctx.lineWidth = 1.4; for (let i = 0; i < (pig ? 190 : 330); i += 14) { ctx.beginPath(); ctx.moveTo(x + i, y - 30); ctx.lineTo(x + Math.min(i + 40, pig ? 190 : 330), y + 30); ctx.stroke(); }
        ctx.strokeStyle = col('--s1'); ctx.lineWidth = 5; for (const d of [-9, 9]) { ctx.beginPath(); ctx.moveTo(pig ? x + 190 : W, y + d); ctx.lineTo(W + 70, y + d); ctx.stroke(); }
        if (pig) { const e = P.l / 150; ctx.strokeStyle = col('--accent'); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x + 184, y + 28); ctx.bezierCurveTo(x + 210, y + 40 + 60 * e, W - 60, y + 50 + 60 * e, W, y + 62); ctx.stroke(); txt(ctx, 'i_{sh}', x + 250, y + 66 + 22 * e, col('--accent')); } else { ctx.fillStyle = col('--s3'); ctx.fillRect(W - 26, y - 38, 34, 14); ctx.fillRect(W - 26, y + 24, 34, 14); }
      };
      sk(50, true); sk(cv.w / 2 + 40, false);
      const F = [1e4, 1e8], B = { x: 86, y: 280, w: cv.w - 106, h: cv.h - 344 }, f = logs(1e4, 1e8, 200), L = Lwire(P.l * 1e-3, 0.5e-3), q = Math.pow(10, P.f), Z = (v) => 2 * PI * v * L, g = LP(ctx, B, { f: F, ylim: [-3.4, 2], yticks: [[-3, '1 m'], [-2, '10 m'], [-1, '0.1'], [0, '1'], [1, '10'], [2, '100']], ylabel: 'impedance of the bond, Ω', ylabelOff: 62, series: [{ f, y: f.map((v) => lg(Z(v))), color: col('--accent'), width: 4 }, { f, y: f.map(() => lg(2.5e-3)), color: col('--s3'), width: 4 }], legend: [['pigtail', col('--accent')], ['360° clamp', col('--s3')]] });
      dot(ctx, g.X(q), g.Y(lg(Z(q))), col('--accent')); dot(ctx, g.X(q), g.Y(lg(2.5e-3)), col('--s3')); ro.n((L * 1e9).toFixed(0) + ' nH'); ro.z(eng(Z(q), 'Ω')); ro.v(eng(Z(q) * P.i * 1e-3, 'V'), 'warn'); ro.c(eng(2.5e-3 * P.i * 1e-3, 'V'), 'good');
    },
  });

  // ================ RE101: field of a current loop ================
  function lines(ctx, ox, oy, sc, a, zmax, rmax, z0) { // field lines = contours of the flux function, marching squares; axis horizontal
    const nz = 150, nr = 80, Z = (i) => -z0 + ((zmax + z0) * i) / nz, R = (j) => (rmax * j) / nr, G = []; for (let i = 0; i <= nz; i++) { G.push([]); for (let j = 0; j <= nr; j++) G[i].push(psi(1, a, R(j), Z(i))); }
    const seg = [], far = []; for (let k = 0; k < 9; k++) far.push(psi(1, a, a * Math.pow(1.45, k + 0.8), 0));
    for (const v of far) for (let i = 0; i < nz; i++) for (let j = 0; j < nr; j++) { const c = [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]], p = [[Z(i), R(j)], [Z(i + 1), R(j)], [Z(i + 1), R(j + 1)], [Z(i), R(j + 1)]], e = []; for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; if ((c[k] - v) * (c[m] - v) < 0) { const t = (v - c[k]) / (c[m] - c[k]); e.push([p[k][0] + t * (p[m][0] - p[k][0]), p[k][1] + t * (p[m][1] - p[k][1])]); } } if (e.length === 2) seg.push(e); }
    ctx.strokeStyle = col('--s1'); ctx.lineWidth = 2; ctx.globalAlpha = 0.75; ctx.beginPath(); for (const [p, q] of seg) for (const m of [1, -1]) { ctx.moveTo(ox + p[0] * sc, oy - m * p[1] * sc); ctx.lineTo(ox + q[0] * sc, oy - m * q[1] * sc); } ctx.stroke(); ctx.globalAlpha = 1;
  }
  SIMS.emloop = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 800, ctl: [{ id: 'a', label: 'Loop radius', min: 3, max: 30, step: 0.5, value: 10, fmt: (v) => v + ' mm' }, { id: 'i', label: 'Loop current, RMS', min: 0.1, max: 10, step: 0.1, value: 4.4, fmt: (v) => v.toFixed(1) + ' A' }, { id: 'z', label: 'Distance to the pick-up loop', min: 7, max: 15, step: 0.5, value: 7, fmt: (v) => v + ' cm' }, LF('f', 'Frequency', 1e3, 1e5, 1e5)],
    ro: [{ id: 'b', label: 'Field on the axis' }, { id: 'd', label: 'Level' }, { id: 'n', label: 'Margin, Navy' }, { id: 'm', label: 'Margin, Army' }], steps: [{ a: 10, i: 4.4, z: 7, f: 5 }, { a: 4, i: 4.4, z: 7, f: 5 }, { a: 4, i: 4.4, z: 12, f: 5 }],
    draw({ ctx, cv, P, ro }) {
      const w1 = 540, a = P.a * 1e-3, z = P.z * 1e-2, sc = 2350, ox = 130, oy = cv.h / 2 + 4; ctx.save(); ctx.beginPath(); ctx.rect(0, 40, w1, cv.h - 50); ctx.clip(); lines(ctx, ox, oy, sc, a, 0.176, 0.13, 0.056); ctx.restore();
      ctx.strokeStyle = col('--line'); ctx.lineWidth = 1.4; ctx.setLineDash([10, 6]); ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(w1, oy); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = col('--accent'); ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(ox, oy - a * sc); ctx.lineTo(ox, oy + a * sc); ctx.stroke(); dot(ctx, ox, oy - a * sc, col('--accent'), 7); dot(ctx, ox, oy + a * sc, col('--accent'), 7);
      const xf = ox + z * sc, es = xf - 0.07 * sc; ctx.strokeStyle = col('--muted'); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(es, 60); ctx.lineTo(es, cv.h - 20); ctx.stroke(); ctx.fillStyle = col('--ink'); ctx.fillRect(xf - 5, oy - 92, 10, 184);
      txt(ctx, 'loop in the converter', 4, 24, col('--accent'), 'left', 18); txt(ctx, 'EUT wall', es + 10, cv.h - 34, col('--muted'), 'left', 18); txt(ctx, 'pick-up loop', Math.min(xf, w1 - 58), oy + 112, col('--ink'), 'center', 18); K.dim(ctx, es, xf, 78, '7 cm', col('--ink'));
      const F = [30, 1e5], B = { x: w1 + 84, y: 40, w: cv.w - w1 - 104, h: cv.h - 104 }, b = loopB(P.i, a, z), L = dB(b * 1e12), q = Math.pow(10, P.f), g = LP(ctx, B, { f: F, ylim: [60, 190], yticks: tk(60, 190, 10), ylabel: 'magnetic field, dBpT', ylabelOff: 62, series: [limS('reN', 0, col('--accent')), limS('reA', 0, col('--s4'))], legend: [['Navy', col('--accent')], ['Army', col('--s4')], ['loop', col('--s1')]] });
      dot(ctx, g.X(q), Math.max(B.y, g.Y(L)), col('--s1'), 10); const mg = (id) => lim(id, q) - L, t = (v) => (v >= 0 ? '+' : '') + f0(v) + ' dB'; ro.b(eng(b, 'T')); ro.d(f0(L) + ' dBpT'); ro.n(t(mg('reN')), mg('reN') >= 0 ? 'good' : 'warn'); ro.m(t(mg('reA')), mg('reA') >= 0 ? 'good' : 'warn');
    },
  });

  // ================ RS101 ================
  SIMS.emrs = (host, cfg) => labC(host, {
    side: 600, h: cfg.h || 800, ctl: [{ id: 'w', type: 'seg', label: 'Limit', options: [['rsA', 'Army'], ['rsN', 'Navy']], value: 'rsA' }, { id: 'a', label: 'Area of the loop in the EUT', min: 0.5, max: 50, step: 0.5, value: 10, fmt: (v) => v + ' cm²' }, LF('f', 'Frequency', 30, 1e5, 1e3)], ro: [{ id: 'b', label: 'Applied field' }, { id: 'v', label: 'Induced voltage, RMS' }, { id: 'e', label: 'Read by a 1 mΩ current shunt as', wide: 1 }], steps: [{ w: 'rsA', a: 10, f: 3 }, { w: 'rsN', a: 10, f: lg(400) }, { w: 'rsA', a: 1, f: 3 }],
    draw({ ctx, cv, P, ro }) {
      const F = [10, 1e5], hh = (cv.h - 150) / 2, f = logs(30, 1e5, 400), Bf = (id, q) => inv(lim(id, q)) * 1e-6, V = (id, q) => 2 * PI * q * Bf(id, q) * P.a * 1e-4, q = Math.pow(10, P.f), o = P.w === 'rsA' ? 'rsN' : 'rsA', c = (id) => (id === P.w ? col('--accent') : col('--muted'));
      const g = LP(ctx, { x: 86, y: 40, w: cv.w - 106, h: hh }, { f: F, ylim: [100, 190], yticks: tk(100, 180, 20), xlabel: '', ylabel: 'field, dBpT', ylabelOff: 62, series: [limS(o, 0, c(o), 2.4), limS(P.w, 0, c(P.w), 4.6)], legend: [['limit in use', col('--accent')], ['other limit', col('--muted')]] });
      const g2 = LP(ctx, { x: 86, y: 40 + hh + 50, w: cv.w - 106, h: hh }, { f: F, ylim: [0, 4], yticks: [[0, '1 µ'], [1, '10 µ'], [2, '100 µ'], [3, '1 m'], [4, '10 m']], ylabel: 'induced voltage, V', ylabelOff: 62, series: [{ f, y: f.map((v) => lg(V(o, v) * 1e6)), color: c(o), width: 2.4 }, { f, y: f.map((v) => lg(V(P.w, v) * 1e6)), color: c(P.w), width: 4.6 }] });
      dot(ctx, g.X(q), g.Y(lim(P.w, q)), col('--s1')); dot(ctx, g2.X(q), g2.Y(lg(V(P.w, q) * 1e6)), col('--s1')); ro.b(eng(Bf(P.w, q), 'T')); ro.v(eng(V(P.w, q), 'V')); ro.e(eng(V(P.w, q) / 1e-3, 'A'), 'warn');
    },
  }, { c: 'rs101', h: 290, st: ['s', 's', 's'] });

  // ================ RE102 ================
  const RP = { shA: 'ship, above deck', shB: 'ship, below deck', suI: 'submarine, inside', suE: 'submarine, outside' };
  SIMS.emre = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 800, ctl: [{ id: 'w', type: 'seg', label: 'Limit, ship', options: [['shA', 'above deck'], ['shB', 'below deck']], value: 'shA' }, { id: 't', label: 'Edge time t<sub>r</sub>', min: 5, max: 200, step: 1, value: 20, fmt: (v) => v + ' ns' }, { id: 's', label: 'CM filter and cable shield', min: 0, max: 70, step: 1, value: 0, fmt: (v) => v + ' dB' }],
    ro: [{ id: 'i', label: 'CM current at 100 MHz' }, { id: 'a', label: 'Allowed at 100 MHz' }, { id: 'w', label: 'Worst margin' }, { id: 'f', label: 'at' }], text: 'Cable of 2 m, antenna at 1 m, estimate for 30 MHz to 1 GHz.', steps: [{ w: 'shA', t: 20, s: 0 }, { w: 'shA', t: 100, s: 0 }, { w: 'shA', t: 20, s: 52 }, { w: 'shB', t: 20, s: 32 }],
    draw({ ctx, cv, P, ro }) {
      const F = [1e4, 1e11], S = { x: 86, y: 8, w: cv.w - 106, h: 124 }, B = { x: 86, y: 176, w: cv.w - 106, h: cv.h - 240 }, X = (f) => B.x + ((lg(f) - 4) / 7) * B.w;
      const bands = [[1e4, 3e7, 'rod', '--s1'], [3e7, 2e8, 'biconical', '--s3'], [2e8, 18e9, 'double ridge horn', '--s4']];
      for (const [a, b, n, c] of bands) {
        const x0 = X(a), x1 = X(b), m = (x0 + x1) / 2, y = S.y + 62; ctx.fillStyle = col(c) + '20'; ctx.fillRect(x0 + 2, S.y, x1 - x0 - 4, S.h); txt(ctx, n, m, S.y + S.h - 16, col(c), 'center', n === 'biconical' ? 17 : 19); ctx.strokeStyle = col(c); ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.beginPath();
        if (n === 'rod') { ctx.moveTo(m, S.y + 8); ctx.lineTo(m, y + 14); ctx.moveTo(m - 46, y + 22); ctx.lineTo(m + 46, y + 22); ctx.rect(m - 16, y + 12, 32, 10); } else if (n === 'biconical') for (const s of [1, -1]) { ctx.moveTo(m, y - 8); ctx.lineTo(m - 18, y - 8 - s * 34); ctx.lineTo(m - 9, y - 8 - s * 42); ctx.lineTo(m + 9, y - 8 - s * 42); ctx.lineTo(m + 18, y - 8 - s * 34); ctx.lineTo(m, y - 8); } else { ctx.moveTo(m - 40, y - 46); ctx.lineTo(m + 26, y - 20); ctx.lineTo(m + 46, y - 20); ctx.lineTo(m + 46, y + 2); ctx.lineTo(m + 26, y + 2); ctx.lineTo(m - 40, y + 28); ctx.closePath(); }
        ctx.stroke();
      }
      const f = logs(3e7, 1e9, 260), E = (q) => dBu(icm(q, P.t * 1e-9, EX.Cp) * cable(q, 2)) - P.s, ids = Object.keys(RP); let w = [1e9, 0]; for (const q of f) { const m = lim(P.w, q) - E(q); if (m < w[0]) w = [m, q]; }
      const g = LP(ctx, B, { f: F, ylim: [10, 110], yticks: tk(10, 110, 10), ylabel: 'electric field at 1 m, dBµV/m', ylabelOff: 62, series: ids.filter((i) => i !== P.w).map((i) => limS(i, 0, col('--off'), 2.4, i[1] === 'u' ? { dash: [9, 6] } : {})).concat([limS(P.w, 0, col('--accent'), 5), { f, y: f.map(E), color: col('--s1'), width: 4.6 }]), legend: [['limit in use', col('--accent')], ['other ship limit', col('--off')], ['submarine', col('--off'), [9, 6]], ['cable emission', col('--s1')]] }); void g;
      ro.i(eng(icm(1e8, P.t * 1e-9, EX.Cp) / Math.pow(10, P.s / 20), 'A')); ro.a(eng(inv(lim(P.w, 1e8)) / cable(1e8, 2), 'A')); ro.w((w[0] >= 0 ? '+' : '') + f1(w[0]) + ' dB', w[0] >= 0 ? 'good' : 'warn'); ro.f(fHz(w[1]));
    },
  });

  // ================ shielding ================
  const stackOf = (m, t) => (m === 'al' ? [['al', t]] : m === 'st' ? [['st', t]] : m === 'aa' ? [['al', t / 2], ['air', 5e-3], ['al', t / 2]] : [['al', t / 2], ['air', 5e-3], ['st', t / 2]]);
  SIMS.emsh = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 800, ctl: [{ id: 'm', type: 'seg', label: 'Wall', options: [['al', 'Al'], ['st', 'steel'], ['aa', 'Al | Al'], ['as', 'Al | steel']], value: 'al' }, { id: 't', label: 'Metal thickness, total', min: 0.2, max: 3, step: 0.1, value: 1, fmt: (v) => v.toFixed(1) + ' mm' }, LF('f', 'Frequency', 60, 1e6, 1e5)], ro: [{ id: 's', label: 'Shielding at f' }, { id: 'o', label: 'at 60 Hz' }, { id: 'd', label: 'Skin depth, aluminium' }, { id: 'e', label: 'Skin depth, steel' }], text: 'Source loop 10 cm from the wall. Two layers have a gap of 5 mm. Steel: µ<sub>r</sub> = 1000, assumed.', steps: [{ m: 'al', t: 1, f: 5 }, { m: 'aa', t: 1, f: 5 }, { m: 'al', t: 1, f: lg(60) }, { m: 'as', t: 1, f: lg(60) }],
    draw({ ctx, cv, P, ro }) {
      const F = [30, 1e6], f = logs(30, 1e6, 220), t = P.t * 1e-3, q = Math.pow(10, P.f), ty = ['al', 'st', 'aa', 'as'], CC = { al: '--s1', st: '--s4', aa: '--s3', as: '--accent' }, NM = { al: 'aluminium', st: 'steel', aa: 'Al | gap | Al', as: 'Al | gap | steel' };
      // wall sketch with the field behind each layer
      const x0 = 150, k = 26; txt(ctx, 'source', 40, 66, col('--ink2'), 'left', 18); ctx.strokeStyle = col('--accent'); ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(66, 116, 12, 34, 0, 0, 7); ctx.stroke(); let x = x0; for (const [m, d] of stackOf(P.m, t)) { const w = m === 'air' ? 90 : d * 1e3 * k + 8; if (m !== 'air') { ctx.fillStyle = col(m === 'al' ? '--lvL' : '--s4'); ctx.globalAlpha = 0.8; ctx.fillRect(x, 36, w, 160); ctx.globalAlpha = 1; } else txt(ctx, 'gap', x + w / 2, 180, col('--muted'), 'center', 17); x += w; }
      const s = SE(q, stackOf(P.m, t), 0.1), ar = (xa, xb, lw, c) => { ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(xa, 116); ctx.lineTo(xb, 116); ctx.stroke(); ctx.beginPath(); ctx.moveTo(xb + 16, 116); ctx.lineTo(xb, 106); ctx.lineTo(xb, 126); ctx.fill(); }; ar(90, x0 - 22, 8, col('--accent')); ar(x + 14, x + 90, Math.max(1, 8 * Math.pow(10, -s / 40)), col('--accent')); txt(ctx, 'field × ' + (s > 100 ? '< 0.00001' : sg(Math.pow(10, -s / 20), 2)), x + 122, 116, col('--ink'), 'left', 24);
      const B = { x: 86, y: 262, w: cv.w - 106, h: cv.h - 326 }, g = LP(ctx, B, { f: F, ylim: [0, 120], yticks: tk(0, 120, 20), ylabel: 'magnetic shielding, dB', ylabelOff: 62, series: ty.filter((i) => i !== P.m).concat([P.m]).map((i) => ({ f, y: f.map((v) => Math.min(200, SE(v, stackOf(i, t), 0.1))), color: col(CC[i]), width: i === P.m ? 5 : 2.2, alpha: i === P.m ? 1 : 0.55 })), legend: ty.map((i) => [NM[i], col(CC[i])]) });
      if (s <= 120) dot(ctx, g.X(q), g.Y(s), col(CC[P.m]), 10); const z = SE(60, stackOf(P.m, t), 0.1); ro.s(s > 100 ? '> 100 dB' : f0(s) + ' dB', s > 40 ? 'good' : s < 10 ? 'warn' : ''); ro.o(f1(z) + ' dB', z < 10 ? 'warn' : ''); ro.d(eng(skin(q, MAT.al), 'm')); ro.e(eng(skin(q, MAT.st), 'm'));
    },
  });

  // ================ worked example: noise at the LISN, before and after the filter ================
  SIMS.emex = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 800, ctl: [{ id: 'k', type: 'seg', label: 'Filter fitted', options: [[0, 'none'], [1, 'DM'], [2, 'DM + CM']], value: 0 }, { id: 'g', label: 'Design target', min: 50, max: 100, step: 1, value: 70, fmt: (v) => v + ' dBµV' }].concat(FC.map((c, i) => Object.assign({}, c, { value: [100, 10, 2, 22][i], play: false }))),
    ro: [{ id: 'w', label: 'Worst margin' }, { id: 'f', label: 'at' }, { id: 'd', label: 'DM at 100 kHz' }, { id: 'c', label: 'CM at 1 MHz' }], steps: [{ k: 0, g: 70, l: 100, x: 10, m: 2, y: 22 }, { k: 1, g: 70, l: 100, x: 10, m: 2, y: 22 }, { k: 2, g: 70, l: 100, x: 10, m: 2, y: 22 }],
    draw({ ctx, cv, P, ro }) {
      const F = [5e4, 1e7], B = { x: 86, y: 40, w: cv.w - 106, h: cv.h - 104 }, a = P.k > 0 ? qd({ l: P.l, x: P.x, r: 22 }, true) : { real: true }, b = P.k > 1 ? qc(P, true) : { real: true }, fn = [], d = [], c = []; let w = [1e9, 0];
      for (let n = 1; n <= 100; n++) { const f = n * EX.fs, vd = (trap(n, EX.I, EX.D, EX.fs, EX.tr) / Math.SQRT2) * dmZ(f, a), vc = (trap(n, EX.V, EX.D, EX.fs, EX.tr) / Math.SQRT2) * cmH(f, b); fn.push(f); d.push(dBu(vd)); c.push(dBu(vc)); const m = P.g - dBu(vd + vc); if (m < w[0]) w = [m, f]; }
      const g = LP(ctx, B, { f: F, ylim: [0, 120], yticks: tk(0, 120, 10), ylabel: 'voltage at each LISN, dBµV', ylabelOff: 62, series: [{ f: F, y: [P.g, P.g], color: col('--accent'), width: 4 }], legend: [['DM', col('--s4')], ['CM', col('--s1')], ['target', col('--accent')]] });
      ctx.save(); ctx.beginPath(); ctx.rect(B.x, B.y, B.w, B.h); ctx.clip(); fn.forEach((f, i) => { const x = g.X(f), wd = i < 12 ? 7 : 3; for (const [v, k, dx] of [[d[i], '--s4', -wd / 2], [c[i], '--s1', wd / 2]]) { if (v <= 0) continue; ctx.fillStyle = col(k); ctx.fillRect(x + dx - wd / 2, g.Y(v), wd, B.y + B.h - g.Y(v)); } }); ctx.restore();
      ro.w((w[0] >= 0 ? '+' : '') + f1(w[0]) + ' dB', w[0] >= 6 ? 'good' : w[0] >= 0 ? '' : 'warn'); ro.f(fHz(w[1])); ro.d(f0(d[0]) + ' dBµV'); ro.c(f0(c[9]) + ' dBµV');
    },
  });

})();
