/* Kalman Filtering — figures and labs. Needs kit.js + circ.js. window.KF holds the filters, so node can test them. */
(function () {
  'use strict';
  const KF = {}, PI = Math.PI;
  // repeatable random numbers (linear congruential generator + Box-Muller)
  KF.noise = function (seed) { let s = seed % 2147483647; const u = () => (s = (s * 48271) % 2147483647) / 2147483647; for (let i = 0; i < 20; i++) u(); return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * PI * u()); };
  const rms = (a) => Math.sqrt(a.reduce((x, y) => x + y * y, 0) / a.length);
  KF.rms = rms;
  KF.rl = (r, L, Ts) => { const a = Math.exp((-r * Ts) / L); return { a, b: (1 - a) / r }; };
  // steady state of the scalar filter: predicted variance Pm, gain K, updated variance P
  KF.steady = function (a, Q, R) { const c = R * (1 - a * a) - Q, Pm = 0.5 * (-c + Math.sqrt(c * c + 4 * Q * R)); return { Pm, K: Pm / (Pm + R), P: (Pm * R) / (Pm + R) }; };

  // ---- scalar filter on the RL circuit: the model is wrong by +10 % in r and -5 % in L
  KF.scalar = function (Q, sig, N) {
    const n = N || 220, T = KF.rl(2, 0.02, 1e-3), M = KF.rl(2.2, 0.019, 1e-3), g = KF.noise(41), o = { k: [], i: [], y: [], m: [], x: [], s: [] }, R = sig * sig;
    let i = 0, m = 0, x = 3, P = 4;
    for (let k = 0; k < n; k++) {
      const u = Math.floor(k / 55) % 2 ? 4 : 10, y = i + sig * g(), K = P / (P + R);
      x += K * (y - x); P *= 1 - K; o.k.push(k); o.i.push(i); o.y.push(y); o.m.push(m); o.x.push(x); o.s.push(Math.sqrt(P)); o.K = K;
      i = T.a * i + T.b * u; m = M.a * m + M.b * u; x = M.a * x + M.b * u; P = M.a * M.a * P + Q;
    }
    o.ey = rms(o.y.map((v, j) => v - o.i[j]).slice(10)); o.em = rms(o.m.map((v, j) => v - o.i[j]).slice(10)); o.ex = rms(o.x.map((v, j) => v - o.i[j]).slice(10));
    return o;
  };

  // ---- tuning test: random process x+ = a x + w, filter assumes Q = c Q0
  const TA = 0.95, TQ = 0.01, TR = 0.04; KF.T = { a: TA, Q: TQ, R: TR };
  KF.mse = function (c) { const q = KF.steady(TA, c * TQ, TR), g = 1 - q.K; return (g * g * TQ + q.K * q.K * TR) / (1 - g * g * TA * TA); };
  KF.innov = function (c, N) {
    const g = KF.noise(97), q = KF.steady(TA, c * TQ, TR), S = Math.sqrt(q.Pm + TR), v = [], e = []; let x = 0, h = 0;
    for (let k = 0; k < N; k++) { const y = x + Math.sqrt(TR) * g(), nu = y - h; h += q.K * nu; if (k >= 20) { v.push(nu / S); e.push(h - x); } x = TA * x + Math.sqrt(TQ) * g(); h *= TA; }
    let c0 = 0, c1 = 0; for (let k = 0; k < v.length; k++) { c0 += v[k] * v[k]; if (k) c1 += v[k] * v[k - 1]; }
    return { v, in: v.filter((z) => Math.abs(z) < 2).length / v.length, r1: c1 / c0, sd: Math.sqrt(c0 / v.length), e: rms(e), K: q.K };
  };

  // ---- two states: current i (measured), voltage e (not measured)
  KF.two = function (qe, N) {
    const n = N || 420, { a, b } = KF.rl(2, 0.02, 1e-3), g = KF.noise(23), sv = 0.2, R = sv * sv, qi = 4e-4, o = { k: [], i: [], y: [], xi: [], e: [], xe: [], s: [] };
    let i = 0, x0 = 0, x1 = 0, p = 1, c = 0, q = 9;
    for (let k = 0; k < n; k++) {
      const e = (k < 90 ? 0 : k < 220 ? 2.5 : k < 320 ? -1.5 : 1) + 0.4 * Math.sin((2 * PI * k) / 260), u = Math.floor(k / 70) % 2 ? 6 : 11, y = i + sv * g(), S = p + R, k0 = p / S, k1 = c / S, nu = y - x0;
      x0 += k0 * nu; x1 += k1 * nu; [p, c, q] = [p - k0 * p, c - k0 * c, q - k1 * c];
      o.k.push(k); o.i.push(i); o.y.push(y); o.xi.push(x0); o.e.push(e); o.xe.push(x1); o.s.push(Math.sqrt(q)); o.K = [k0, k1];
      i = a * i + b * (u - e); x0 = a * x0 + b * (u - x1);
      [p, c, q] = [a * a * p - 2 * a * b * c + b * b * q + qi, a * c - b * q, q + qe * qe];
    }
    o.er = rms(o.xe.map((v, j) => v - o.e[j]).slice(30)); return o;
  };

  // ---- PMSM, stationary frame, x = [ia, ib, w, th], forward Euler in the filter
  const M = (KF.M = { rs: 0.6, Ls: 2.5e-3, psi: 0.08, Ts: 1e-4, si: 0.05 });
  const wrap = (v) => v - 2 * PI * Math.floor((v + PI) / (2 * PI));
  KF.f = function (x, ua, ub, rs) { const k = M.Ts / M.Ls, s = Math.sin(x[3]), c = Math.cos(x[3]); return [x[0] + k * (ua - rs * x[0] + x[2] * M.psi * s), x[1] + k * (ub - rs * x[1] - x[2] * M.psi * c), x[2], x[3] + M.Ts * x[2]]; };
  KF.jac = function (x, rs) { const k = M.Ts / M.Ls, s = Math.sin(x[3]), c = Math.cos(x[3]), d = 1 - k * rs; return [[d, 0, k * M.psi * s, k * x[2] * M.psi * c], [0, d, -k * M.psi * c, k * x[2] * M.psi * s], [0, 0, 1, 0], [0, 0, M.Ts, 1]]; };
  KF.pmsm = function (o) { // o: f (Hz electrical), iq (A), rse (fraction), T (s), th0 (rad, initial error)
    const n = Math.round(o.T / M.Ts), g = KF.noise(12), rs = M.rs * (1 + (o.rse || 0)), R = M.si * M.si, Q = [4e-4, 4e-4, 0.5, 1e-6], out = { t: [], w: [], wt: [], th: [], e: [], s: [] }, dip = Math.min(7.2, o.f / 2);
    let th = 0; const x = [0, o.iq, 0, o.th0], P = new Float64Array(16), A = new Float64Array(16), Fm = new Float64Array(16), Kg = [0, 0, 0, 0], row = [0, 0, 0, 0];
    P[0] = P[5] = 0.01; P[10] = o.pw || 1e4; P[15] = 2; if (o.Q) for (let i = 0; i < 4; i++) Q[i] = o.Q[i];
    for (let k = 0; k < n; k++) {
      // true machine, constant torque current, exact current vector at both ends of the step
      // speed: a dip of up to 7 Hz between 40 and 100 ms (at most 1500 rad/s²)
      const w = 2 * PI * (o.f - dip * Math.max(0, 1 - Math.abs(k * M.Ts - 0.07) / 0.03)), s = Math.sin(th), c = Math.cos(th), t1 = th + w * M.Ts, mid = th + (w * M.Ts) / 2, sm = Math.sin(mid), cm = Math.cos(mid), h = (w * M.Ts) / 2, sc = h ? Math.sin(h) / h : 1;
      const ia1 = -o.iq * Math.sin(t1), ib1 = o.iq * Math.cos(t1);
      const ua = M.rs * -o.iq * sm * sc + (M.Ls * (ia1 + o.iq * s)) / M.Ts - w * M.psi * sm * sc, ub = M.rs * o.iq * cm * sc + (M.Ls * (ib1 - o.iq * c)) / M.Ts + w * M.psi * cm * sc;
      th = wrap(t1);
      const J = KF.jac(x, rs), xn = KF.f(x, ua, ub, rs);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) Fm[4 * i + j] = J[i][j];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let v = 0; for (let m = 0; m < 4; m++) v += Fm[4 * i + m] * P[4 * m + j]; A[4 * i + j] = v; }
      for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) { let v = 0; for (let m = 0; m < 4; m++) v += A[4 * i + m] * Fm[4 * j + m]; P[4 * i + j] = v; } P[5 * i] += Q[i]; x[i] = xn[i]; }
      for (let m = 0; m < 2; m++) { // the two noises are independent: update one sensor at a time
        const S = P[5 * m] + R, nu = (m ? ib1 : ia1) + M.si * g() - x[m];
        for (let i = 0; i < 4; i++) { Kg[i] = P[4 * i + m] / S; row[i] = P[4 * m + i]; }
        for (let i = 0; i < 4; i++) { x[i] += Kg[i] * nu; for (let j = 0; j < 4; j++) P[4 * i + j] -= Kg[i] * row[j]; }
      }
      x[3] = wrap(x[3]);
      out.t.push((k + 1) * M.Ts); out.w.push(x[2] / (2 * PI)); out.wt.push(w / (2 * PI)); out.th.push(th); out.e.push((wrap(x[3] - th) * 180) / PI); out.s.push((Math.sqrt(P[15]) * 180) / PI);
    }
    const h = Math.floor(n / 2); out.er = rms(out.e.slice(h)); out.we = rms(out.w.slice(h).map((v) => v - o.f)); return out;
  };

  // ---- DAB output side, averaged: C dv/dt = ib - io, x = [v, io], y = v
  KF.dab = function (o) { // o: ff, V1 (V), qio, I1, I2 (A)
    const Ts = 1e-5, C = 200e-6, n = 800, g = KF.noise(5), R = 0.09, b = Ts / C, out = { t: [], v: [], io: [], xo: [], s: [] };
    let v = 200, ib = o.I1 * (o.V1 / 400), x0 = 200, x1 = o.I1, p = 0.01, c = 0, q = 0.3, z = o.ff ? 0 : o.I1; ib = o.I1;
    for (let k = -600; k < n; k++) {
      const io = k >= 100 && k < 450 ? o.I2 : o.I1, y = v + 0.3 * g(), S = p + R, k0 = p / S, k1 = c / S, nu = y - x0;
      x0 += k0 * nu; x1 += k1 * nu; [p, c, q] = [p - k0 * p, c - k0 * c, q - k1 * c];
      const e = 200 - x0; z += 150 * Ts * e; const req = Math.max(-24, Math.min(24, (o.ff ? x1 : 0) + 0.3 * e + z)), del = (req * o.V1) / 400;
      if (k >= 0) { out.t.push(k * 1e-2); out.v.push(v); out.io.push(io); out.xo.push(x1); out.s.push(Math.sqrt(q)); }
      ib += (del - ib) / 3; // bridge lag of 20 µs, implicit step of 10 µs
      v += b * (ib - io); x0 += b * (req - x1); [p, c, q] = [p - 2 * b * c + b * b * q + 1e-4, c - b * q, q + o.qio]; out.K = [k0, k1];
    }
    out.dip = 200 - Math.min(...out.v); out.pk = Math.max(...out.v) - 200; return out;
  };
  if (typeof module !== 'undefined') { module.exports = KF; return; }
  window.KF = KF;

  const col = K.css, F = (px) => `700 ${px}px ${K.font}`, txt = (ctx, t, x, y, c, al, px) => { ctx.font = F(px || 20); ctx.fillStyle = c || col('--ink'); ctx.textAlign = al || 'left'; ctx.textBaseline = 'middle'; K.ctext(ctx, t, x, y); };
  const dot = (ctx, x, y, c, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r || 8, 0, 7); ctx.fill(); };
  const band = (ctx, X, Y, x, y, s, c, clip) => { ctx.save(); if (clip) { ctx.beginPath(); ctx.rect(...clip); ctx.clip(); } ctx.fillStyle = c; ctx.beginPath(); x.forEach((v, i) => (i ? ctx.lineTo(X(v), Y(y[i] + 2 * s[i])) : ctx.moveTo(X(v), Y(y[i] + 2 * s[i])))); for (let i = x.length - 1; i >= 0; i--) ctx.lineTo(X(x[i]), Y(y[i] - 2 * s[i])); ctx.fill(); ctx.restore(); };
  const legend = (ctx, items, x, y) => { for (const [t, c, kind] of items) { if (kind === 'dot') dot(ctx, x + 12, y, c, 5); else { ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.setLineDash(kind || []); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 26, y); ctx.stroke(); ctx.setLineDash([]); } txt(ctx, t, x + 34, y, col('--ink2'), 'left', 19); x += 60 + ctx.measureText(t).width; } };
  // time passes: hide what has not happened yet and put a dot on every curve. One loop, then a short hold with everything visible.
  const now = (tau) => (K.calm && !tau ? 1 : Math.min(1, tau / 0.9));
  const reveal = (ctx, bx, X, x, heads) => { ctx.save(); const px = X(x); ctx.globalAlpha = 0.74; ctx.fillStyle = col('--paper'); ctx.fillRect(px, bx.y + 1, bx.x + bx.w - px - 1, bx.h - 2); ctx.globalAlpha = 0.75; ctx.strokeStyle = col('--accent'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, bx.y); ctx.lineTo(px, bx.y + bx.h); ctx.stroke(); ctx.globalAlpha = 1; for (const [y, c, rr] of heads) if (y > bx.y - 4 && y < bx.y + bx.h + 4) dot(ctx, px, y, c, rr || 8); ctx.restore(); };
  const gs = (x, m, s) => Math.exp((-(x - m) * (x - m)) / (2 * s * s)) / (s * Math.sqrt(2 * PI));

  // ---------------- 1. two opinions ----------------
  SIMS.kfgauss = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 560,
    ctl: [{ id: 'm', label: 'Model uncertainty √P⁻', min: 0.1, max: 1.2, step: 0.02, value: 0.5, fmt: (v) => (+v).toFixed(2) + ' A' }, { id: 's', label: 'Sensor noise √R', min: 0.1, max: 1.2, step: 0.02, value: 0.5, fmt: (v) => (+v).toFixed(2) + ' A' }],
    ro: [{ id: 'k', label: 'Gain K' }, { id: 'x', label: 'Estimate' }, { id: 'p', label: 'Uncertainty √P', wide: 1 }],
    text: 'Model says 4.0 A, sensor reads 5.2 A.',
    steps: [{ m: 0.5, s: 0.5 }, { m: 0.5, s: 1.1 }, { m: 1.1, s: 0.3 }],
    draw({ ctx, cv, P, ro }) {
      const k = (P.m * P.m) / (P.m * P.m + P.s * P.s), xh = 4 + k * 1.2, sp = P.m * Math.sqrt(1 - k), x = K.lin(1.5, 7.5, 500), ym = Math.max(1, 1.12 * gs(0, 0, sp)), A = col('--s4'), B = col('--muted'), C = col('--s1');
      const o = K.plot(ctx, { x: 24, y: 44, w: cv.w - 40, h: cv.h - 112 }, { xlim: [1.5, 7.5], ylim: [0, ym], xticks: [2, 3, 4, 5, 6, 7], xlabel: 'current (A)', series: [{ x, y: x.map((v) => gs(v, 4, P.m)), color: A, width: 3.6 }, { x, y: x.map((v) => gs(v, 5.2, P.s)), color: B, width: 3.6 }, { x, y: x.map((v) => gs(v, xh, sp)), color: C, width: 5 }] });
      ctx.fillStyle = C + '26'; ctx.beginPath(); ctx.moveTo(o.X(1.5), o.Y(0)); x.forEach((v) => ctx.lineTo(o.X(v), o.Y(gs(v, xh, sp)))); ctx.lineTo(o.X(7.5), o.Y(0)); ctx.fill();
      ctx.strokeStyle = C; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(o.X(xh), o.Y(0)); ctx.lineTo(o.X(xh), o.Y(gs(xh, xh, sp))); ctx.stroke(); ctx.setLineDash([]);
      legend(ctx, [['model', A], ['sensor', B], ['combined', C]], 24, 20); ro.k(k.toFixed(2)); ro.x(xh.toFixed(2) + ' A'); ro.p(sp.toFixed(2) + ' A, below both', 'good');
    },
  });

  // ---------------- 2. predict and correct ----------------
  SIMS.kfloop = function (host, cfg) {
    const cv = K.canvas(cfg.w || 780, cfg.h || 600), root = host.closest('.slide'), a = 0.9, Q = 0.12, R = 0.35, y = [1.9, 3.5, 2.6, 3.9, 3.5, 4.1, 3.9, 4.4], ph = [];
    let x = 1, P = 1.2; // b u = 0.45 pulls the state towards 4.5
    y.forEach((z, k) => { ph.push({ k, m: x, s: Math.sqrt(P), x: k - 0.14, z }); const G = P / (P + R); x += G * (z - x); P *= 1 - G; ph.push({ k, m: x, s: Math.sqrt(P), x: k + 0.14, z, c: 1 }); x = a * x + 0.45; P = a * a * P + Q; });
    const N = ph.length - 1, cards = [...root.querySelectorAll('[data-kf]')]; let pos = 2, u = 1, t = 0, end = 2, both = false;
    host.append(cv.el);
    function paint() { // everything up to phase pos; the last bar moves from the phase before it (u = 0..1)
      const ctx = cv.ctx, am = col('--s4'), b = col('--s1'); cv.clear();
      const xt = y.map((_, k) => k), o = K.plot(ctx, { x: 66, y: 44, w: cv.w - 80, h: 390 }, { xlim: [-0.4, 7.7], ylim: [-1.6, 6.4], xticks: xt.map((k) => [k, '']), yticks: [0, 2, 4, 6], ylabel: 'state x', ylabelOff: 44 }), q = K.plot(ctx, { x: 66, y: 462, w: cv.w - 80, h: cv.h - 524 }, { xlim: [-0.4, 7.7], ylim: [0, 1.25], xticks: xt.map((k) => [k, String(k + 1)]), yticks: [0, 0.5, 1], ylabel: '√P', ylabelOff: 44, xlabel: 'sample' });
      const L = []; for (let i = 0; i <= pos; i++) {
        let p = ph[i]; if (i === pos && i && u < 1) { const r = ph[i - 1], f = (n) => r[n] + (p[n] - r[n]) * u; p = Object.assign({}, p, { m: f('m'), s: f('s'), x: f('x') }); }
        const c = p.c ? b : am; ctx.strokeStyle = c + '66'; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(o.X(p.x), o.Y(p.m - 2 * p.s)); ctx.lineTo(o.X(p.x), o.Y(p.m + 2 * p.s)); ctx.stroke(); dot(ctx, o.X(p.x), o.Y(p.m), c, 8);
        if (p.c) { const px = o.X(p.k), py = o.Y(p.z); ctx.strokeStyle = col('--ink'); ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(px - 8, py - 8); ctx.lineTo(px + 8, py + 8); ctx.moveTo(px + 8, py - 8); ctx.lineTo(px - 8, py + 8); ctx.stroke(); }
        L.push([p.x, p.s, c]);
      }
      ctx.strokeStyle = col('--ink'); ctx.lineWidth = 3; ctx.beginPath(); L.forEach((v, i) => (i ? ctx.lineTo(q.X(v[0]), q.Y(v[1])) : ctx.moveTo(q.X(v[0]), q.Y(v[1])))); ctx.stroke(); L.forEach((v) => dot(ctx, q.X(v[0]), q.Y(v[1]), v[2], 6));
      legend(ctx, [['predicted ±2σ', am], ['corrected ±2σ', b]], 66, 20); txt(ctx, '× sample', 66 + 420, 20, col('--ink'), 'left', 19);
      cards.forEach((e) => { e.style.opacity = both || +e.dataset.kf === pos % 2 ? 1 : 0.35; });
    }
    const L = K.loop((dt) => { t += dt / 0.65; if (t >= 1.25) { if (pos >= end) { fin(); return; } t = 0; pos++; } u = Math.min(1, t); u = u * u * (3 - 2 * u); paint(); });
    const btn = K.btn('▶ Play the samples', () => { if (L.on) fin(); else run(0, N); }, 'play'); const slot = root.querySelector('[data-kfbtn]'); if (slot) slot.append(btn);
    const lab = () => { btn.innerHTML = L.on ? '■ Stop' : '▶ Play the samples'; btn.classList.toggle('on', L.on); };
    function fin() { L.stop(); pos = end; u = 1; both = end === N; paint(); lab(); }
    function run(from, to) { L.stop(); end = to; pos = from; t = 0; u = from ? 0 : 1; both = false; L.start(); lab(); }
    K.onTheme(paint);
    return { steps: 2, step(k) { end = k === 2 ? N : k + 2; if (K.calm) fin(); else run(k === 2 ? 4 : k + 2, end); }, stop() { fin(); }, toggle() { btn.click(); } };
  };

  // ---------------- 3. scalar filter ----------------
  const expo = (v) => { const e = Math.floor(v + 1e-9), m = Math.pow(10, v - e); return m.toFixed(1) + '·10<sup>' + String(e).replace('-', '−') + '</sup>'; };
  SIMS.kfscalar = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 560,
    ctl: [{ id: 'q', label: 'Q, distrust of the model', min: -6, max: 0, step: 0.1, value: -2, fmt: (v) => expo(+v) + ' A²' }, { id: 's', label: 'Sensor noise √R', min: 0.05, max: 0.8, step: 0.01, value: 0.4, fmt: (v) => (+v).toFixed(2) + ' A' }],
    ro: [{ id: 'x', label: 'Error, Kalman' }, { id: 'k', label: 'Settled gain K' }, { id: 'y', label: 'Error, sensor' }, { id: 'm', label: 'Error, model alone' }],
    text: 'RL circuit, 1 kHz sampling. The model uses r + 10 % and L − 5 %.',
    steps: [{ q: -2, s: 0.4 }, { q: -6, s: 0.4 }, { q: 0, s: 0.4 }],
    draw({ ctx, cv, P, ro }) {
      const o = KF.scalar(Math.pow(10, P.q), P.s), b = col('--s1'), bx = { x: 56, y: 40, w: cv.w - 72, h: cv.h - 106 }, g = K.plot(ctx, bx, { xlim: [0, 219], ylim: [-1, 6.5], xticks: [0, 50, 100, 150, 200], yticks: [0, 2, 4, 6], xlabel: 'time (ms)', ylabel: 'current (A)', ylabelOff: 40 });
      ctx.globalAlpha = 0.5; ctx.save(); ctx.beginPath(); ctx.rect(bx.x, bx.y, bx.w, bx.h); ctx.clip(); o.y.forEach((v, i) => dot(ctx, g.X(i), g.Y(v), col('--muted'), 3.6)); ctx.restore(); ctx.globalAlpha = 1;
      band(ctx, g.X, g.Y, o.k, o.x, o.s, b + '2e', [bx.x, bx.y, bx.w, bx.h]);
      const ln = (y, c, w, d) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.setLineDash(d || []); ctx.beginPath(); y.forEach((v, i) => (i ? ctx.lineTo(g.X(i), g.Y(v)) : ctx.moveTo(g.X(i), g.Y(v)))); ctx.stroke(); ctx.setLineDash([]); };
      ln(o.m, col('--s4'), 2.6, [4, 4]); ln(o.i, col('--ink'), 2.6, [9, 7]); ln(o.x, b, 3.8);
      legend(ctx, [['samples', col('--muted'), 'dot'], ['true', col('--ink'), [9, 7]], ['model alone', col('--s4'), [4, 4]], ['Kalman ±2σ', b]], 56, 18);
      ro.x((o.ex * 1000).toFixed(0) + ' mA', o.ex < Math.min(o.ey, o.em) ? 'good' : 'warn'); ro.y((o.ey * 1000).toFixed(0) + ' mA'); ro.m((o.em * 1000).toFixed(0) + ' mA'); ro.k(o.K < 0.001 ? '&lt; 0.001' : o.K < 0.01 ? o.K.toFixed(4) : o.K.toFixed(2)); return { bx, g, o };
    },
    live: 14, over({ ctx, g: q, tau }) { const u = now(tau); if (u >= 1) return; const i = Math.floor(219 * u), Y = q.g.Y, o = q.o; reveal(ctx, q.bx, q.g.X, i, [[Y(o.m[i]), col('--s4'), 6], [Y(o.i[i]), col('--ink'), 7], [Y(o.y[i]), col('--muted'), 7], [Y(o.x[i]), col('--s1'), 9]]); },
  });

  // ---------------- 4. tuning ----------------
  SIMS.kftune = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 560,
    ctl: [{ id: 'c', label: 'Q in the filter / true Q', min: -3, max: 3, step: 0.1, value: 0, fmt: (v) => { const c = Math.pow(10, +v); return c < 0.095 ? c.toFixed(3) : c < 9.5 ? c.toFixed(1) : c.toFixed(0); } }],
    ro: [{ id: 'i', label: 'Inside ±2σ (95 % is right)' }, { id: 'r', label: 'Correlation with last ν' }, { id: 'k', label: 'Gain K' }, { id: 'v', label: 'Verdict' }],
    text: 'ν = y − Hx̂<sup>−</sup>, divided by its predicted σ = √S.',
    steps: [{ c: 0 }, { c: -2 }, { c: 2 }],
    draw({ ctx, cv, P, ro }) {
      const c = Math.pow(10, P.c), o = KF.innov(c, 2020), a = col('--accent'), b = col('--s1'), n = 200, w = cv.w - 84, okI = o.in > 0.93 && o.in < 0.97, okR = Math.abs(o.r1) < 0.08, x = K.lin(-3, 3, 121), e = x.map((v) => Math.sqrt(KF.mse(Math.pow(10, v)))), H1 = Math.round((cv.h - 170) * 0.55), y2 = 40 + H1 + 58;
      const bx = { x: 70, y: 40, w, h: H1 }, g = K.plot(ctx, bx, { xlim: [0, n - 1], ylim: [-5, 5], yticks: [-4, -2, 0, 2, 4], xticks: [], title: 'Innovation ν/σ, first 200 samples', bands: [{ y0: -2, y1: 2, color: col('--good') + '1f' }], series: [{ x: K.lin(0, n - 1, n), y: o.v.slice(0, n), color: okI && okR ? b : a, width: 2.4 }] });
      const q = K.plot(ctx, { x: 70, y: y2, w, h: cv.h - y2 - 64 }, { xlim: [-3, 3], ylim: [0.08, 0.34], xticks: [[-3, '0.001'], [-2, '0.01'], [-1, '0.1'], [0, '1'], [1, '10'], [2, '100'], [3, '1000']], yticks: [0.1, 0.2, 0.3], xlabel: 'Q in the filter / true Q', title: 'RMS error of the estimate', series: [{ x, y: e, color: col('--ink'), width: 3.6 }] });
      dot(ctx, q.X(P.c), q.Y(Math.sqrt(KF.mse(c))), okI && okR ? b : a, 10); txt(ctx, 'late', q.X(-2.4), q.Y(0.105), col('--muted')); txt(ctx, 'noisy', q.X(2.4), q.Y(0.105), col('--muted'), 'right');
      ro.i((100 * o.in).toFixed(0) + ' %', okI ? 'good' : 'warn'); ro.r((Math.abs(o.r1) < 0.005 ? '0.00' : o.r1.toFixed(2)).replace('-', '−'), okR ? 'good' : 'warn'); ro.k(o.K.toFixed(3)); ro.v(okI && okR ? 'honest' : P.c < 0 ? 'Q too small' : 'Q too large', okI && okR ? 'good' : 'warn'); return { bx, g, v: o.v };
    },
    live: 12, over({ ctx, g: q, tau }) { const u = now(tau); if (u >= 1) return; const i = Math.floor(199 * u), z = q.v[i]; reveal(ctx, q.bx, q.g.X, i, [[q.g.Y(z), Math.abs(z) > 2 ? col('--accent') : col('--s1')]]); },
  });

  // ---------------- 5. a voltage nobody measures ----------------
  CIRCS.kfrl = {
    title: 'RL circuit with an unknown voltage e', vb: '0 40 400 420',
    parts: [['V', 'u', 70, 270, { side: 'right', pol: 1 }], ['R', 'r', 150, 110, { rot: -90, len: 90 }], ['L', 'L', 265, 110, { rot: -90, len: 90 }], ['V', 'e', 335, 270, { side: 'left', pol: 1, dx: 4 }]],
    wires: [['u.a', [70, 110], 'r.a'], ['r.b', 'L.a'], ['L.b', [335, 110], 'e.a'], ['u.b', [70, 420], [335, 420], 'e.b']],
    labels: [[208, 158, 'i: measured', { cls: 'lbl' }], [322, 330, 'never measured', { cls: 'vtxt', an: 'end' }]],
    states: { on: { flow: [['u', [70, 110], 'r', 'L', [335, 110], 'e', [335, 420], [70, 420], 'u.b']] } },
  };
  SIMS.kftwo = (host, cfg) => K.lab(host, {
    side: 330, w: 710, h: cfg.h || 560,
    ctl: [{ id: 'q', label: '√Q<sub>e</sub>, change per sample', min: -2.5, max: 0.5, step: 0.05, value: -0.6, fmt: (v) => Math.pow(10, +v).toFixed(3) + ' V' }],
    ro: [{ id: 'e', label: 'RMS error in e', wide: 1 }],
    steps: [{ q: -0.6 }, { q: -2.3 }, { q: 0.4 }],
    draw({ ctx, cv, P, ro }) {
      const o = KF.two(Math.pow(10, P.q)), b = col('--s1'), k = col('--ink'), w = cv.w - 76, h = (cv.h - 140) / 2, y2 = 40 + h + 42;
      const g = K.plot(ctx, { x: 60, y: 40, w, h }, { xlim: [0, 419], ylim: [-1, 7], xticks: [0, 100, 200, 300, 400].map((v) => [v, '']), yticks: [0, 2, 4, 6], title: 'Current i (A): measured' }); ctx.globalAlpha = 0.5; o.y.forEach((v, i) => dot(ctx, g.X(i), g.Y(v), col('--muted'), 3)); ctx.globalAlpha = 1;
      const bx = { x: 60, y: y2, w, h }, q = K.plot(ctx, bx, { xlim: [0, 419], ylim: [-5, 6], xticks: [0, 100, 200, 300, 400], yticks: [-4, -2, 0, 2, 4], xlabel: 'time (ms)', title: 'Voltage e (V): estimated' });
      band(ctx, q.X, q.Y, o.k, o.xe, o.s, b + '2e', [bx.x, bx.y, w, h]); ctx.save(); ctx.beginPath(); ctx.rect(bx.x, bx.y, w, h); ctx.clip();
      const ln = (y, c, wd, d) => { ctx.strokeStyle = c; ctx.lineWidth = wd; ctx.setLineDash(d || []); ctx.beginPath(); y.forEach((v, i) => (i ? ctx.lineTo(q.X(i), q.Y(v)) : ctx.moveTo(q.X(i), q.Y(v)))); ctx.stroke(); ctx.setLineDash([]); };
      ln(o.xe, b, 3.4); ln(o.e, k, 2.8, [9, 7]); ctx.restore(); legend(ctx, [['true', k, [9, 7]], ['Kalman ±2σ', b]], cv.w - 290, y2 - 16); ro.e(o.er.toFixed(2) + ' V', o.er < 0.7 ? 'good' : 'warn'); return { g, q, bx, b1: { x: 60, y: 40, w, h }, o };
    },
    live: 14, over({ ctx, g: z, tau }) { const u = now(tau); if (u >= 1) return; const i = Math.floor(419 * u), o = z.o; reveal(ctx, z.b1, z.g.X, i, [[z.g.Y(o.y[i]), col('--muted'), 7]]); reveal(ctx, z.bx, z.q.X, i, [[z.q.Y(o.e[i]), col('--ink'), 7], [z.q.Y(o.xe[i]), col('--s1'), 9]]); },
  });

  // ---------------- 6. EKF: tangent instead of the curve ----------------
  SIMS.kfekf = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 560,
    ctl: [{ id: 's', label: 'Angle uncertainty σ<sub>θ</sub>', min: 2, max: 100, step: 1, value: 12, fmt: (v) => v + '°' }, { id: 'f', label: 'Speed (electrical)', min: 0, max: 100, step: 1, value: 60, fmt: (v) => v + ' Hz' }],
    ro: [{ id: 'e', label: 'Back-EMF ωψ<sub>m</sub>' }, { id: 'd', label: '1° moves next i by' }, { id: 'v', label: 'With 50 mA of sensor noise', wide: 1 }],
    text: 'PMSM: ψ<sub>m</sub> = 0.08 Wb, L<sub>s</sub> = 2.5 mH, T<sub>s</sub> = 100 µs.',
    steps: [{ s: 12, f: 60 }, { s: 90, f: 60 }, { s: 12, f: 3 }],
    draw({ ctx, cv, P, ro }) {
      const g = KF.noise(8), w = 2 * PI * P.f, E = w * M.psi, st = (P.s * PI) / 180, th = 0.62, S = Math.min(cv.h / 2 - 34, 270) / 52, cx = cv.w / 2 - 90, cy = cv.h / 2 + 4, a = col('--accent'), b = col('--s1');
      ctx.strokeStyle = col('--line'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx - 330, cy); ctx.lineTo(cx + 330, cy); ctx.moveTo(cx, 12); ctx.lineTo(cx, cv.h - 12); ctx.stroke(); txt(ctx, 'e_α (V)', cx + 340, cy, col('--muted'), 'left'); txt(ctx, 'e_β (V)', cx + 12, 20, col('--muted'));
      ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(cx, cy, E * S, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      const sw = 0.03 * w + 6, pt = (t, r) => [cx - r * M.psi * Math.sin(t) * S, cy - r * M.psi * Math.cos(t) * S]; // e = w psi [-sin, cos], beta upwards
      let mx = 0, my = 0; const N = 500; ctx.globalAlpha = 0.45; for (let i = 0; i < N; i++) { const q = pt(th + st * g(), w + sw * g()); mx += q[0] / N; my += q[1] / N; dot(ctx, q[0], q[1], col('--muted'), 3.4); } ctx.globalAlpha = 1;
      // 2-sigma ellipse J P J^T: tangential E*st, radial psi*sw
      const c = pt(th, w), ang = Math.atan2(c[1] - cy, c[0] - cx); ctx.strokeStyle = b; ctx.lineWidth = 4; ctx.fillStyle = b + '1f'; ctx.beginPath(); ctx.ellipse(c[0], c[1], 2 * M.psi * sw * S, 2 * E * st * S, P.f ? ang : 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = col('--ink'); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(...c); ctx.stroke(); dot(ctx, c[0], c[1], b, 9); dot(ctx, mx, my, a, 9);
      legend(ctx, [['EKF mean and 2σ', b, 'dot'], ['true mean', a, 'dot']], cv.w - 390, cv.h - 26);
      const d = ((M.Ts / M.Ls) * E * PI) / 180; ro.e(E.toFixed(1) + ' V'); ro.d((1000 * d).toFixed(1) + ' mA'); ro.v(P.f === 0 ? 'angle not visible' : 'noise is ' + (0.05 / d).toFixed(1) + ' × the 1° signal', d < 0.005 ? 'warn' : 'good');
    },
  });

  // ---------------- 7. sensorless PMSM ----------------
  // two-pole rotor seen from the front: true angle, estimate and its ±2σ wedge
  function dial(ctx, cx, cy, R, th, e, s) {
    const b = col('--s1'), h = th + (e * PI) / 180, w = Math.min(PI, (2 * s * PI) / 180), ar = (a, c, lw, L) => { const x = cx + L * Math.cos(a), y = cy - L * Math.sin(a), A = -a; ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x - 14 * Math.cos(A), y - 14 * Math.sin(A)); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 22 * Math.cos(A - 0.4), y - 22 * Math.sin(A - 0.4)); ctx.lineTo(x - 22 * Math.cos(A + 0.4), y - 22 * Math.sin(A + 0.4)); ctx.fill(); };
    ctx.save(); ctx.strokeStyle = col('--line'); ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    ctx.fillStyle = b + '33'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R - 8, -h - w, -h + w); ctx.fill();
    ctx.translate(cx, cy); ctx.rotate(-th); ctx.fillStyle = col('--accent') + '55'; ctx.fillRect(0, -16, R * 0.5, 32); ctx.fillStyle = b + '55'; ctx.fillRect(-R * 0.5, -16, R * 0.5, 32); ctx.rotate(th); ctx.translate(-cx, -cy);
    ar(th, col('--ink'), 5, R - 10); ar(h, b, 5, R - 26); ctx.restore();
  }
  SIMS.kfpmsm = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 560,
    ctl: [{ id: 'f', label: 'Speed (electrical)', min: 0, max: 100, step: 1, value: 50, fmt: (v) => v + ' Hz' }, { id: 'r', label: 'Error of r<sub>s</sub> in the filter', min: -30, max: 30, step: 5, value: 0, fmt: (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + ' %' }, { id: 'h', label: 'Angle error at the start', min: 0, max: 180, step: 5, value: 60, fmt: (v) => v + '°' }],
    ro: [{ id: 'e', label: 'Angle error, rms' }, { id: 'w', label: 'Speed error, rms' }, { id: 'v', label: 'Result, last 0.1 s', wide: 1 }],
    text: 'Filter starts at zero speed. Load i<sub>q</sub> = 5 A.',
    steps: [{ f: 50, r: 0, h: 60 }, { f: 3, r: 30, h: 60 }, { f: 0, r: 0, h: 60 }, { f: 75, r: 0, h: 90 }],
    draw({ ctx, cv, P, ro }) {
      const o = KF.pmsm({ f: P.f, iq: 5, rse: P.r / 100, T: 0.2, th0: (P.h * PI) / 180 }), b = col('--s1'), k = col('--ink'), t = o.t.map((v) => v * 1000), w = cv.w - 390, h = (cv.h - 146) / 2, y2 = 40 + h + 46, ym = Math.max(20, P.f + 20), y0 = P.h > 60 ? -70 : -20;
      const b1 = { x: 80, y: 40, w, h }, g1 = K.plot(ctx, b1, { xlim: [0, 200], ylim: [y0, ym], xticks: [0, 50, 100, 150, 200].map((v) => [v, '']), yticks: [-60, -40, -20, 0, 20, 40, 60, 80, 100, 120].filter((v) => v >= y0 && v <= ym), title: 'Speed (Hz)', legend: [['true', k, [9, 7]], ['EKF', b]], series: [{ x: t, y: o.w, color: b, width: 3.2 }, { x: t, y: o.wt, color: k, width: 2.6, dash: [9, 7] }] });
      const bx = { x: 80, y: y2, w, h }, g = K.plot(ctx, bx, { xlim: [0, 200], ylim: [-180, 180], xticks: [0, 50, 100, 150, 200], yticks: [-180, -90, 0, 90, 180], xlabel: 'time (ms)', title: 'Angle error (°), band ±2σ' }); band(ctx, g.X, g.Y, t, o.e, o.s, b + '2e', [bx.x, bx.y, w, h]);
      ctx.save(); ctx.beginPath(); ctx.rect(bx.x, bx.y, w, h); ctx.clip(); ctx.strokeStyle = b; ctx.lineWidth = 3.2; ctx.beginPath(); o.e.forEach((v, i) => (i && Math.abs(v - o.e[i - 1]) < 180 ? ctx.lineTo(g.X(t[i]), g.Y(v)) : ctx.moveTo(g.X(t[i]), g.Y(v)))); ctx.stroke(); ctx.restore();
      const ok = o.er < 5; ro.e(o.er.toFixed(1) + '°', ok ? 'good' : 'warn'); ro.w(o.we.toFixed(1) + ' Hz', ok ? 'good' : 'warn'); ro.v(ok ? 'locked on' : P.f === 0 ? 'no information on θ' : o.er < 20 ? 'biased' : o.we > 10 ? 'locked on a wrong angle' : 'angle not usable', ok ? 'good' : 'warn');
      const D = { x: cv.w - 145, y: 215, R: 118 }; txt(ctx, 'Rotor angle, slowed down', D.x, 54, col('--ink'), 'center', 19); legend(ctx, [['true', col('--ink')]], D.x - 118, 366); legend(ctx, [['EKF ±2σ', b]], D.x - 20, 366);
      if (K.still) { const n = o.t.length - 1; dial(ctx, D.x, D.y, D.R, o.th[n], o.e[n], o.s[n]); } return { o, t, b1, g1, bx, g, D };
    },
    live: 20, over({ ctx, g: q, tau }) {
      const u = now(tau), o = q.o, n = o.t.length - 1, i = Math.round(n * u); dial(ctx, q.D.x, q.D.y, q.D.R, o.th[i], o.e[i], o.s[i]); if (u >= 1) return;
      reveal(ctx, q.b1, q.g1.X, q.t[i], [[q.g1.Y(o.wt[i]), col('--ink'), 7], [q.g1.Y(o.w[i]), col('--s1')]]); reveal(ctx, q.bx, q.g.X, q.t[i], [[q.g.Y(o.e[i]), col('--s1')]]);
    },
  });

  // ---------------- 8. DAB load current ----------------
  SIMS.kfdab = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 560,
    ctl: [{ id: 'I', label: 'Load step from 4 A to', min: 5, max: 16, step: 1, value: 12, fmt: (v) => v + ' A' }, { id: 'V', label: 'Real input voltage (model: 400 V)', type: 'seg', options: [[400, '400 V'], [360, '360 V']], value: 400 }, { id: 'q', label: 'Q of the load current', min: -4, max: 0, step: 0.1, value: -1.5, fmt: (v) => expo(+v) + ' A²' }],
    ro: [{ id: 'a', label: 'Dip, PI alone' }, { id: 'b', label: 'Dip, PI + estimate' }, { id: 'e', label: 'Settled estimate at the high load', wide: 1 }],
    steps: [{ I: 12, V: 400, q: -1.5 }, { I: 12, V: 360, q: -1.5 }, { I: 12, V: 400, q: -3.5 }],
    draw({ ctx, cv, P, ro }) {
      const c = { V1: P.V, qio: Math.pow(10, P.q), I1: 4, I2: P.I }, A = KF.dab(Object.assign({ ff: false }, c)), B = KF.dab(Object.assign({ ff: true }, c)), a = col('--accent'), b = col('--s1'), k = col('--ink'), w = cv.w - 100, h = (cv.h - 146) / 2, y2 = 40 + h + 46, xt = [0, 2, 4, 6, 8];
      const b1 = { x: 80, y: 40, w, h }, g1 = K.plot(ctx, b1, { xlim: [0, 8], ylim: [165, 235], xticks: xt.map((v) => [v, '']), yticks: [170, 185, 200, 215, 230], title: 'Output voltage (V)', legend: [['PI alone', a], ['PI + estimate', b]], series: [{ x: A.t, y: A.v, color: a, width: 3.2 }, { x: B.t, y: B.v, color: b, width: 3.6 }] });
      const bx = { x: 80, y: y2, w, h }, g = K.plot(ctx, bx, { xlim: [0, 8], ylim: [0, 20], xticks: xt, yticks: [0, 5, 10, 15, 20], xlabel: 'time (ms)', title: 'Load current (A)', legend: [['true', k, [9, 7]], ['Kalman ±2σ', b]] }); band(ctx, g.X, g.Y, B.t, B.xo, B.s, b + '2e', [bx.x, bx.y, w, h]);
      K.plot(ctx, bx, { xlim: [0, 8], ylim: [0, 20], series: [{ x: B.t, y: B.xo, color: b, width: 3.4 }, { x: B.t, y: B.io, color: k, width: 2.6, dash: [9, 7] }] });
      ro.a(A.dip.toFixed(1) + ' V', 'warn'); ro.b(B.dip.toFixed(1) + ' V', B.dip < 0.5 * A.dip ? 'good' : 'warn'); const s = B.xo.slice(350, 449); ro.e((s.reduce((x, y) => x + y, 0) / s.length).toFixed(1) + ' A, true ' + P.I + ' A'); return { A, B, b1, g1, bx, g };
    },
    live: 14, over({ ctx, g: q, tau }) { const u = now(tau); if (u >= 1) return; const i = Math.floor(799 * u), x = q.B.t[i]; reveal(ctx, q.b1, q.g1.X, x, [[q.g1.Y(q.A.v[i]), col('--accent')], [q.g1.Y(q.B.v[i]), col('--s1')]]); reveal(ctx, q.bx, q.g.X, x, [[q.g.Y(q.B.io[i]), col('--ink'), 7], [q.g.Y(q.B.xo[i]), col('--s1')]]); },
  });
})();
