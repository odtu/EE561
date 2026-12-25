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
  KF.dab = function (o) { // o: ff, V1 (V), qio, I1, I2 (A), ce (error of C in the filter, fraction)
    const Ts = 1e-5, C = 200e-6, n = 800, g = KF.noise(5), R = 0.09, b = Ts / C, bm = Ts / (C * (1 + (o.ce || 0))), out = { t: [], v: [], io: [], xo: [], s: [] };
    let v = 200, ib = o.I1 * (o.V1 / 400), x0 = 200, x1 = o.I1, p = 0.01, c = 0, q = 0.3, z = o.ff ? 0 : o.I1; ib = o.I1;
    for (let k = -600; k < n; k++) {
      const io = k >= 100 && k < 450 ? o.I2 : o.I1, y = v + 0.3 * g(), S = p + R, k0 = p / S, k1 = c / S, nu = y - x0;
      x0 += k0 * nu; x1 += k1 * nu; [p, c, q] = [p - k0 * p, c - k0 * c, q - k1 * c];
      const e = 200 - x0; z += 150 * Ts * e; const req = Math.max(-24, Math.min(24, (o.ff ? x1 : 0) + 0.3 * e + z)), del = (req * o.V1) / 400;
      if (k >= 0) { out.t.push(k * 1e-2); out.v.push(v); out.io.push(io); out.xo.push(x1); out.s.push(Math.sqrt(q)); }
      ib += (del - ib) / 3; // bridge lag of 20 µs, implicit step of 10 µs
      v += b * (ib - io); x0 += bm * (req - x1); [p, c, q] = [p - 2 * bm * c + bm * bm * q + 1e-4, c - bm * q, q + o.qio]; out.K = [k0, k1];
    }
    out.dip = 200 - Math.min(...out.v); out.pk = Math.max(...out.v) - 200; return out;
  };

  // ================= models added for the full lecture =================
  // ---- sampling the RL circuit: exact (zero-order hold) against forward Euler
  KF.plant = function (Ts, T) {
    const r = 2, L = 0.02, e = KF.rl(r, L, Ts), E = { a: 1 - (r * Ts) / L, b: Ts / L }, o = { tk: [], u: [], x: [], z: [], e, E };
    // the voltage changes only at a sample, so that both versions see the same input
    let x = 0, z = 0, m = 0; const n = Math.floor(T / Ts + 1e-9), ks = Math.round(0.05 / Ts); let c = 0; o.t2 = []; o.i2 = [];
    for (let k = 0; k <= n; k++) { const u = k < ks ? 10 : 4; o.tk.push(k * Ts); o.u.push(u); o.x.push(x); o.z.push(z); m = Math.max(m, Math.abs(x - z)); for (let j = 0; j < 20; j++) { o.t2.push((k + j / 20) * Ts); o.i2.push(c * Math.exp((-r * j * Ts) / 20 / L) + (u / r) * (1 - Math.exp((-r * j * Ts) / 20 / L))); } c = x = e.a * x + e.b * u; z = E.a * z + E.b * u; }
    o.err = m; return o;
  };
  // ---- 70 equally plausible models: standard deviations 7 % in r, 10 % in L, 0.3 V in u
  KF.models = function (N) {
    const g = KF.noise(31), n = 61, M = []; for (let j = 0; j < N; j++) { const r = 2 * (1 + 0.07 * g()), L = 0.02 * (1 + 0.1 * g()), u = 10 + 0.3 * g(); M.push(Array.from({ length: n }, (_, k) => (u / r) * (1 - Math.exp((-r * k * 1e-3) / L)))); }
    const sd = Array.from({ length: n }, (_, k) => { const m = M.reduce((s, q) => s + q[k], 0) / N; return Math.sqrt(M.reduce((s, q) => s + (q[k] - m) ** 2, 0) / N); }), a = Math.exp(-0.1), Pi = sd[n - 1] ** 2, Q = Pi * (1 - a * a), nom = Array.from({ length: n }, (_, k) => 5 * (1 - Math.exp(-k / 10)));
    const sp = [0]; let P = 0; for (let k = 1; k < n; k++) { P = a * a * P + Q; sp.push(Math.sqrt(P)); } return { M, sd, sp, Q, nom };
  };
  // ---- covariance recursion of the scalar filter from a given start
  KF.cov = function (a, Q, R, P0, n) { const o = { x: [], s: [], K: [] }; let P = P0; for (let k = 0; k < n; k++) { const K0 = P / (P + R); o.x.push(k, k); o.s.push(Math.sqrt(P)); P *= 1 - K0; o.s.push(Math.sqrt(P)); o.K.push(K0); P = a * a * P + Q; } return o; };
  // ---- possible worlds (i, e): coarse sampling a = 0.8, b = 0.1 so that the tilt is visible
  KF.W = { a: 0.8, b: 0.1, u: 10, Qi: 0.002, Qe: 0.04, sR: 0.1, i: 3, e: 4 };
  KF.kf2 = { // [i, e], P = [p, c, q]
    pred(s, w) { const [i, e] = s.m, [p, c, q] = s.P, { a, b, u, Qi, Qe } = w; return { m: [a * i + b * (u - e), e], P: [a * a * p - 2 * a * b * c + b * b * q + Qi, a * c - b * q, q + Qe] }; },
    upd(s, y, R) { const [p, c, q] = s.P, S = p + R, nu = y - s.m[0]; return { m: [s.m[0] + (p / S) * nu, s.m[1] + (c / S) * nu], P: [p - (p * p) / S, c - (p * c) / S, q - (c * c) / S], K: [p / S, c / S] }; },
  };
  KF.worlds = function (N) {
    const w = KF.W, g = KF.noise(12), h = KF.noise(77), un = () => { const x = h(); return 0.5 * (1 + Math.sign(x) * Math.sqrt(1 - Math.exp((-2 * x * x) / PI))); }, R = w.sR * w.sR;
    let A = Array.from({ length: N }, () => [3 + 0.15 * g(), 1 + 3 * g()]), kf = { m: [3, 1], P: [0.0225, 0, 9] }; const st = [{ d: A, kf }], se = [3]; let y = 0;
    const sd = (B, W) => { let s = 0, m = 0, v = 0; B.forEach((q, j) => { const z = W ? W[j] : 1; s += z; m += z * q[1]; }); m /= s; B.forEach((q, j) => { v += (W ? W[j] : 1) * (q[1] - m) ** 2; }); return Math.sqrt(v / s); };
    for (let k = 0; k < 8; k++) {
      const B = A.map((q) => [w.a * q[0] + w.b * (w.u - q[1]) + Math.sqrt(w.Qi) * g(), q[1] + Math.sqrt(w.Qe) * g()]), pr = KF.kf2.pred(kf, w);
      y = k ? w.i + w.sR * g() : 3.0; // the first reading is the 3.0 A of the lecture
      const W = B.map((q) => Math.exp(-0.5 * ((y - q[0]) / w.sR) ** 2)); kf = KF.kf2.upd(pr, y, R); se.push(Math.sqrt(kf.P[2]));
      const sum = W.reduce((p, q) => p + q, 0), C = []; let c = W[0] / sum, j = 0; const u0 = un() / N; for (let m = 0; m < N; m++) { while (c < u0 + m / N && j < N - 1) c += W[++j] / sum; C.push(B[j]); }
      if (!k) st.push({ d: B, from: A, kf: pr, y }, { d: B, W, kf: pr, y, sd: sd(B, W) }, { d: C, kf, y }); A = C;
      if (k === 7) st.push({ d: C, kf, y });
    }
    st.forEach((q) => { if (!q.sd) q.sd = sd(q.d); }); return { st, se };
  };
  // ---- back-EMF of a PMSM seen by two random-walk filters, one per axis
  KF.lag = function (f, noisy, T, qe) {
    const { rs, Ls, psi, Ts, si } = KF.M, a = 1 - (Ts * rs) / Ls, b = Ts / Ls, w = 2 * PI * f, g = KF.noise(5), iq = 2, n = Math.round((T || 0.3) / Ts), Q = qe || 4e-4, o = { t: [], ea: [], xa: [], th: [], er: [], E: w * psi, m: [] };
    const X = [[0, 0], [0, 0]], P = [[1, 0, 100], [1, 0, 100]]; let th = 0;
    for (let k = 0; k < n; k++) {
      // exact mean voltage over the step, so that the filter sees the right volt-seconds
      const m = th + (w * Ts) / 2, h = (w * Ts) / 2, sc = h ? Math.sin(h) / h : 1, t1 = th + w * Ts, i0 = [-iq * Math.sin(th), iq * Math.cos(th)], i1 = [-iq * Math.sin(t1), iq * Math.cos(t1)], e = [-w * psi * Math.sin(m) * sc, w * psi * Math.cos(m) * sc], u = [0, 1].map((j) => rs * iq * (j ? Math.cos(m) : -Math.sin(m)) * sc + (Ls * (i1[j] - i0[j])) / Ts + e[j]);
      for (let j = 0; j < 2; j++) { const x = X[j], [p, c, q] = P[j], p0 = a * a * p - 2 * a * b * c + b * b * q + 4e-4, c0 = a * c - b * q, q0 = q + Q, S = p0 + si * si, xp = a * x[0] + b * (u[j] - x[1]), nu = i1[j] + (noisy ? si * g() : 0) - xp; x[0] = xp + (p0 / S) * nu; x[1] += (c0 / S) * nu; P[j] = [p0 - (p0 * p0) / S, c0 - (p0 * c0) / S, q0 - (c0 * c0) / S]; }
      th = t1; const er = f ? wrap(Math.atan2(-X[0][1], X[1][1]) - th) : 0;
      o.t.push((k + 1) * Ts); o.ea.push(-w * psi * Math.sin(th)); o.xa.push(X[0][1]); o.th.push(th); o.er.push((er * 180) / PI); o.m.push([X[0][1], X[1][1]]);
    }
    const s = o.er.slice(n >> 1); o.lag = s.reduce((x, y) => x + y, 0) / s.length; o.sd = Math.sqrt(s.reduce((x, y) => x + (y - o.lag) ** 2, 0) / s.length); return o;
  };
  // ---- induction machine, stationary frame, x = [ia, ib, psi_a, psi_b, w]; ideal field-oriented current control drives the true machine
  const I = (KF.I = { rs: 2.3, rr: 3.1, Lm: 0.098, Ls: 0.102, Lr: 0.1, psi: 0.3, Ts: 1e-4, si: 0.03 });
  const imc = (rr) => { const tr = I.Lr / rr, sg = 1 - (I.Lm * I.Lm) / (I.Ls * I.Lr), sL = sg * I.Ls, kr = I.Lm / I.Lr; return { tr, sL, kr, A1: -(I.rs / sL + (kr * I.Lm) / (tr * sL)), A2: kr / (sL * tr), A3: kr / sL, A4: 1 / sL }; };
  KF.imc = imc;
  const mm = (A, B, n) => { const C = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const v = A[i * n + k]; if (v) for (let j = 0; j < n; j++) C[i * n + j] += v * B[k * n + j]; } return C; };
  const mt = (A, B, n) => { const C = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let v = 0; for (let k = 0; k < n; k++) v += A[i * n + k] * B[j * n + k]; C[i * n + j] = v; } return C; };
  const upd2 = (x, P, n, y, R) => { for (let m = 0; m < 2; m++) { const S = P[m * n + m] + R, nu = y ? y[m] - x[m] : 0, k = [], row = []; for (let i = 0; i < n; i++) { k.push(P[i * n + m] / S); row.push(P[m * n + i]); } for (let i = 0; i < n; i++) { x[i] += k[i] * nu; for (let j = 0; j < n; j++) P[i * n + j] -= k[i] * row[j]; } } };
  const imJac = (e, x) => { const F = new Float64Array(25), T = I.Ts, w = x[4]; for (let i = 0; i < 5; i++) F[6 * i] = 1; F[0] += T * e.A1; F[2] = T * e.A2; F[3] = T * e.A3 * w; F[4] = T * e.A3 * x[3]; F[6] += T * e.A1; F[7] = -T * e.A3 * w; F[8] = T * e.A2; F[9] = -T * e.A3 * x[2]; F[10] = (T * I.Lm) / e.tr; F[12] -= T / e.tr; F[13] = -T * w; F[14] = -T * x[3]; F[16] = (T * I.Lm) / e.tr; F[17] = T * w; F[18] -= T / e.tr; F[19] = T * x[2]; return F; };
  KF.im = function (o) { // o: rre (fraction), still (standstill without load, filter starts at 40 rad/s), T (s)
    const T = I.Ts, n = Math.round(o.T / T), c = imc(I.rr), e = imc(I.rr * (1 + (o.rre || 0))), g = KF.noise(19), id = I.psi / I.Lm, out = { t: [], w: [], x: [], s: [], we: [], xe: [], psi: [], ps: [], thR: [], thF: [], thE: [] };
    let w = o.still ? 0 : 60, iq = o.still ? 0 : 1, th = 0, tr = 2, pa = I.psi, pb = 0; const x = [id, iq, 0.9 * I.psi, 0, o.still ? 40 : 60]; let P = new Float64Array(25); P[0] = P[6] = P[12] = P[18] = 0.01; P[24] = o.still ? 100 : 1;
    const cmd = (t) => { if (o.still) return [0, 0]; const ph = t % 1.2, v = ph < 0.45 ? 60 : ph < 0.6 ? 60 - 800 * (ph - 0.45) : ph < 1.05 ? -60 : -60 + 800 * (ph - 1.05); return [v, (v >= 0 ? 1 : -1) * ((ph >= 0.3 && ph < 0.45) || (ph >= 0.9 && ph < 1.05) ? 4 : 1)]; };
    for (let k = 0; k < n; k++) {
      const [wc, qc] = cmd(k * T), dw = Math.max(-2500 * T, Math.min(2500 * T, wc - w)), dq = (qc - iq) / 0.003, we = w + (I.rr * iq * I.Lm) / (I.Lr * I.psi), s = Math.sin(th), q = Math.cos(th), ia = q * id - s * iq, ib = s * id + q * iq;
      const da = -s * dq - we * ib, db = q * dq + we * ia, pda = (I.Lm / c.tr) * ia - pa / c.tr - w * pb, pdb = (I.Lm / c.tr) * ib - pb / c.tr + w * pa, ua = I.rs * ia + c.sL * da + c.kr * pda, ub = I.rs * ib + c.sL * db + c.kr * pdb;
      pa += T * pda; pb += T * pdb; th += we * T; tr += w * T; w += dw; iq += dq * T; const s1 = Math.sin(th), q1 = Math.cos(th), y = [q1 * id - s1 * iq + I.si * g(), s1 * id + q1 * iq + I.si * g()];
      const F = imJac(e, x), v = x[4], X = [x[0] + T * (e.A1 * x[0] + e.A2 * x[2] + e.A3 * v * x[3] + e.A4 * ua), x[1] + T * (e.A1 * x[1] - e.A3 * v * x[2] + e.A2 * x[3] + e.A4 * ub), x[2] + T * ((I.Lm / e.tr) * x[0] - x[2] / e.tr - v * x[3]), x[3] + T * ((I.Lm / e.tr) * x[1] - x[3] / e.tr + v * x[2])];
      for (let i = 0; i < 4; i++) x[i] = X[i]; P = mt(mm(F, P, 5), F, 5); P[0] += 1e-4; P[6] += 1e-4; P[12] += 1e-8; P[18] += 1e-8; P[24] += 2; upd2(x, P, 5, y, I.si * I.si);
      if (k % 10 === 9) { const ph = Math.atan2(x[3], x[2]), pm = Math.hypot(x[2], x[3]), qh = -x[0] * Math.sin(ph) + x[1] * Math.cos(ph); out.t.push((k + 1) * T); out.w.push(w); out.x.push(x[4]); out.s.push(Math.sqrt(P[24])); out.we.push(we); out.xe.push(x[4] + (I.rr * (1 + (o.rre || 0)) * I.Lm * qh) / (I.Lr * Math.max(0.01, pm))); out.psi.push(Math.hypot(pa, pb)); out.ps.push(pm); out.thR.push(tr); out.thF.push(Math.atan2(pb, pa)); out.thE.push(ph); }
    }
    return out;
  };
  // ---- how certain can the filter be? covariance along the true trajectory, 1 s after the start
  KF.sigPM = function (f) {
    const n = 4, m = KF.M, Q = [4e-4, 4e-4, 0.5, 1e-6], w = 2 * PI * f; let P = new Float64Array(16), th = 0, s = 0, N = 10000, c = 0; P[0] = P[5] = 0.01; P[10] = 400; P[15] = 0.01;
    for (let k = 0; k < N; k++) { const F = Float64Array.from([].concat(...KF.jac([0, 0, w, th], m.rs))); P = mt(mm(F, P, n), F, n); for (let i = 0; i < n; i++) P[5 * i] += Q[i]; upd2([0, 0, 0, 0], P, n, null, m.si * m.si); th += w * m.Ts; if (k >= 0.8 * N) { s += P[15]; c++; } }
    return (Math.sqrt(s / c) * 180) / PI;
  };
  KF.sigIM = function (f) { // no load: field frequency = rotor frequency
    const e = imc(I.rr), w = 2 * PI * f; let P = new Float64Array(25), th = 0, s = 0, N = 10000, c = 0; P[0] = P[6] = P[12] = P[18] = 0.01; P[24] = 100;
    for (let k = 0; k < N; k++) { const F = imJac(e, [0, 0, I.psi * Math.cos(th), I.psi * Math.sin(th), w]); P = mt(mm(F, P, 5), F, 5); P[0] += 1e-4; P[6] += 1e-4; P[12] += 1e-8; P[18] += 1e-8; P[24] += 2; upd2([0, 0, 0, 0, 0], P, 5, null, I.si * I.si); th += w * I.Ts; if (k >= 0.8 * N) { s += P[24]; c++; } }
    return Math.sqrt(s / c);
  };
  // ---- low-pass, fixed-gain observer and Kalman filter on the same samples
  const CP = (KF.C = { Q: 0.0025, R: 0.16 });
  KF.comp = function (K0, N, keep) { // plant: RL with process noise, model exact
    const { a, b } = KF.rl(2, 0.02, 1e-3), g = KF.noise(63), o = { i: [], y: [], lp: [], ob: [] }; let i = 0, l = 0, x = 0, el = 0, eo = 0, c = 0;
    for (let k = 0; k < N; k++) { const u = Math.floor(k / 60) % 2 ? 4 : 10, y = i + Math.sqrt(CP.R) * g(); l += K0 * (y - l); x += K0 * (y - x); if (k >= 60) { el += (l - i) ** 2; eo += (x - i) ** 2; c++; } if (keep && k < keep) { o.i.push(i); o.y.push(y); o.lp.push(l); o.ob.push(x); } i = a * i + b * u + Math.sqrt(CP.Q) * g(); x = a * x + b * u; }
    o.el = Math.sqrt(el / c); o.eo = Math.sqrt(eo / c); return o;
  };
  // samples until the estimated load current has covered 90 % of a step (no noise, settled gain)
  KF.dabt = function (G) { const b = 0.05; let v = 0, i = 0, y = 0, n = 0; while (i < 0.9 && n < 900) { y -= b; v -= b * i; const nu = y - v; v += G[0] * nu; i += G[1] * nu; n++; } return n; };
  KF.dabn = (q) => { const o = KF.dab({ ff: true, V1: 400, qio: q, I1: 4, I2: 4 }); return rms(o.xo.map((v) => v - 4)); };
  KF.macs = (n, m) => ({ x: n * n + 2 * n * m, P: 2 * n * n * n, K: m * (n * n + 2 * n) }); // dense matrices, m sensors updated one after the other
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
  // =====================================================================  figures of the full lecture
  const memo = {}, once = (k, f) => memo[k] || (memo[k] = f());
  const line = (ctx, bx, X, Y, x, y, c, w, d, al) => { ctx.save(); ctx.beginPath(); ctx.rect(bx.x, bx.y - 2, bx.w, bx.h + 4); ctx.clip(); ctx.strokeStyle = c; ctx.lineWidth = w; ctx.globalAlpha = al || 1; ctx.setLineDash(d || []); ctx.lineJoin = 'round'; ctx.beginPath(); y.forEach((v, i) => (i ? ctx.lineTo(X(x[i]), Y(v)) : ctx.moveTo(X(x[i]), Y(v)))); ctx.stroke(); ctx.restore(); };
  const arrow = (ctx, x0, y0, x1, y1, c, w, d) => { const a = Math.atan2(y1 - y0, x1 - x0), n = 10 + 2 * w; if (Math.hypot(x1 - x0, y1 - y0) < n) { dot(ctx, x0, y0, c, 6); return; } ctx.save(); ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = w; ctx.setLineDash(d || []); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - 0.7 * n * Math.cos(a), y1 - 0.7 * n * Math.sin(a)); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - n * Math.cos(a - 0.4), y1 - n * Math.sin(a - 0.4)); ctx.lineTo(x1 - n * Math.cos(a + 0.4), y1 - n * Math.sin(a + 0.4)); ctx.fill(); ctx.restore(); };
  const minus = (s) => String(s).replace('-', '−');

  // ---------------- the plant and its sampling ----------------
  CIRCS.kfadc = {
    title: 'RL circuit with a current sensor', vb: '0 40 470 420',
    parts: [['V', 'u', 70, 270, { side: 'right', pol: 1 }], ['R', 'r', 150, 110, { rot: -90, len: 90, val: '2 Ω' }], ['L', 'L', 265, 110, { rot: -90, len: 90, val: '20 mH' }], ['box', 'S', 335, 260, { w: 104, h: 74, lab: 'sensor\nADC' }]],
    wires: [['u.a', [70, 110], 'r.a'], ['r.b', 'L.a'], ['L.b', [335, 110], [335, 223]], [[335, 297], [335, 420], [70, 420], 'u.b'], [[387, 260], [420, 260]]],
    terms: [[420, 260, 'y_k', 'top']], labels: [[208, 162, 'i →', { cls: 'lbl' }]],
    states: { on: { flow: [['u', [70, 110], 'r', 'L', [335, 110], [335, 223]], { p: [[335, 297], [335, 420], [70, 420], 'u.b'], arrow: false }] } },
  };
  SIMS.kfplant = (host, cfg) => K.lab(host, {
    side: cfg.side || 330, w: cfg.w || 710, h: cfg.h || 560,
    ctl: [{ id: 'T', label: 'Sampling period T<sub>s</sub>', min: 0.5, max: 25, step: 0.5, value: 1, fmt: (v) => v + ' ms' }],
    ro: [{ id: 'a', label: 'a, exact' }, { id: 'e', label: 'a, Euler' }, { id: 'b', label: 'b, exact' }, { id: 'c', label: 'b, Euler' }, { id: 'm', label: 'Largest error of Euler', wide: 1 }],
    text: 'Time constant τ = L/r = 10 ms.',
    steps: [{ T: 1 }, { T: 5 }, { T: 22 }],
    draw({ ctx, cv, P, ro }) {
      const o = KF.plant(P.T * 1e-3, 0.1), ms = (q) => q.map((v) => v * 1e3), w = cv.w - 70, b1 = { x: 56, y: 36, w, h: 110 }, b2 = { x: 56, y: 206, w, h: cv.h - 272 }, xt = [0, 20, 40, 60, 80, 100];
      const p = K.plot(ctx, b1, { xlim: [0, 100], ylim: [0, 12], xticks: xt.map((v) => [v, '']), yticks: [0, 5, 10], title: 'Voltage u (V), constant between two samples', series: [{ x: ms(o.tk).concat(100), y: o.u.concat(o.u[o.u.length - 1]), step: 1, color: col('--ink'), width: 3 }] });
      const g = K.plot(ctx, b2, { xlim: [0, 100], ylim: [-2, 12], xticks: xt, yticks: [0, 2, 4, 6, 8, 10, 12], xlabel: 'time (ms)', title: 'Current i (A)' });
      line(ctx, b2, g.X, g.Y, ms(o.t2), o.i2, col('--ink'), 2.8); line(ctx, b2, g.X, g.Y, ms(o.tk), o.z, col('--accent'), 2, [6, 6]);
      ctx.save(); ctx.beginPath(); ctx.rect(b2.x - 8, b2.y, b2.w + 16, b2.h); ctx.clip(); const r = P.T < 2 ? 4.5 : 7; o.z.forEach((v, k) => dot(ctx, g.X(o.tk[k] * 1e3), g.Y(v), col('--accent'), r)); o.x.forEach((v, k) => dot(ctx, g.X(o.tk[k] * 1e3), g.Y(v), col('--s1'), r)); ctx.restore();
      legend(ctx, [['circuit', col('--ink')], ['exact', col('--s1'), 'dot'], ['Euler', col('--accent'), 'dot']], cv.w - 360, b2.y - 16);
      ro.a(o.e.a.toFixed(3)); ro.e(minus(o.E.a.toFixed(3)), Math.abs(o.E.a) >= 1 ? 'warn' : ''); ro.b(o.e.b.toFixed(3)); ro.c(o.E.b.toFixed(3)); ro.m(Math.abs(o.E.a) >= 1 ? 'unstable, |a| > 1' : o.err.toFixed(2) + ' A', o.err < 0.15 ? 'good' : 'warn'); return { o, b1, b2, p, g };
    },
    live: 10, over({ ctx, g: q, tau }) { const u = now(tau); if (u >= 1) return; const x = 100 * u, at = (t, y) => { let j = 0; while (j < t.length - 1 && t[j + 1] * 1e3 <= x) j++; return y[j]; }; reveal(ctx, q.b1, q.p.X, x, [[q.p.Y(at(q.o.tk, q.o.u)), col('--ink'), 7]]); reveal(ctx, q.b2, q.g.X, x, [[q.g.Y(at(q.o.t2, q.o.i2)), col('--ink'), 7]]); },
  });

  // ---------------- two imperfect sources ----------------
  SIMS.kfsrc = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 560,
    ctl: [{ id: 'v', label: 'Show', type: 'seg', options: [[0, 'Samples'], [1, '+ truth'], [2, 'Model']], value: 0 }, { id: 's', label: 'Sensor noise √R', min: 0.05, max: 0.6, step: 0.01, value: 0.25, fmt: (v) => (+v).toFixed(2) + ' A' }],
    ro: [{ id: 'm', label: 'Mean error' }, { id: 'd', label: 'σ of the error' }, { id: 'w', label: 'What it means', wide: 1 }],
    steps: [{ v: 0, s: 0.25 }, { v: 1, s: 0.25 }, { v: 1, s: 0.5 }, { v: 2, s: 0.25 }],
    draw({ ctx, cv, P, ro }) {
      const hw = 210, w = cv.w - hw - 100, H = cv.h - 106, A = col('--s4'), B = col('--muted'), k = col('--ink');
      if (P.v < 2) {
        const z = once('src', () => { const g = KF.noise(11), { a, b } = KF.rl(2, 0.02, 1e-3), i = [], v = []; let x = 0; for (let j = 0; j < 260; j++) { i.push(x); v.push(g()); x = a * x + b * (j < 130 ? 10 : 4); } const all = v.slice(); while (all.length < 4000) all.push(g()); return { i, v, all, t: K.lin(0, 259, 260) }; });
        const bx = { x: 56, y: 40, w, h: H }, p = K.plot(ctx, bx, { xlim: [0, 259], ylim: [-1, 7], xticks: [0, 50, 100, 150, 200, 250], yticks: [0, 2, 4, 6], xlabel: 'time (ms)' }), y = z.i.map((v, j) => v + P.s * z.v[j]);
        ctx.save(); ctx.beginPath(); ctx.rect(bx.x, bx.y, w, H); ctx.clip(); ctx.globalAlpha = P.v ? 0.55 : 0.9; y.forEach((v, j) => dot(ctx, p.X(j), p.Y(v), B, 4)); ctx.globalAlpha = 1; ctx.restore();
        if (P.v) line(ctx, bx, p.X, p.Y, z.t, z.i, k, 3, [9, 7]);
        legend(ctx, P.v ? [['samples y', B, 'dot'], ['true current i', k, [9, 7]]] : [['samples y: all the controller gets', B, 'dot']], 56, 18);
        if (P.v) {
          const nb = 30, h = new Array(nb).fill(0), e = z.all.map((v) => v * P.s); e.forEach((v) => { const j = Math.floor(((v + 1.8) / 3.6) * nb); if (j >= 0 && j < nb) h[j]++; });
          const q = { x: cv.w - hw - 10, y: 40, w: hw, h: H }, my = 1.12 * gs(0, 0, P.s), g = K.plot(ctx, q, { xlim: [0, my], ylim: [-1.8, 1.8], yticks: [-1, 0, 1], title: 'Error y − i (A)' });
          ctx.fillStyle = B + '77'; h.forEach((c, j) => { const d = c / e.length / (3.6 / nb), y0 = -1.8 + (3.6 * j) / nb; ctx.fillRect(q.x + 1, g.Y(y0 + 3.6 / nb) + 1, (d / my) * hw, H / nb - 2); }); const yy = K.lin(-1.8, 1.8, 160); line(ctx, q, g.X, g.Y, yy.map((v) => gs(v, 0, P.s)), yy, k, 3);
          const m = e.reduce((a, b) => a + b, 0) / e.length; ro.m(minus((Math.abs(m) < 0.005 ? 0 : m).toFixed(2)) + ' A', 'good'); ro.d(rms(e).toFixed(2) + ' A'); ro.w('unbiased, but noisy');
        } else { ro.m('?'); ro.d('?'); ro.w('where is the current?'); }
        return { bx, p, y, i: z.i, n: 259, v: P.v };
      }
      const z = once('mod', () => KF.models(70)), t = K.lin(0, 60, 61), bx = { x: 56, y: 40, w, h: H * 0.62 }, p = K.plot(ctx, bx, { xlim: [0, 60], ylim: [0, 6.5], xticks: [0, 10, 20, 30, 40, 50, 60].map((v) => [v, '']), yticks: [0, 2, 4, 6] });
      z.M.forEach((q) => line(ctx, bx, p.X, p.Y, t, q, A, 1.6, null, 0.4)); line(ctx, bx, p.X, p.Y, t, z.nom, k, 4); legend(ctx, [['70 plausible models', A + '88'], ['nominal model', k]], 56, 18);
      const b2 = { x: 56, y: 40 + H * 0.62 + 44, w, h: H * 0.38 - 44 }, q2 = K.plot(ctx, b2, { xlim: [0, 60], ylim: [0, 0.6], xticks: [0, 10, 20, 30, 40, 50, 60], yticks: [0, 0.2, 0.4, 0.6], xlabel: 'time after a 10 V step (ms)', title: 'Spread σ (A)' }); line(ctx, b2, q2.X, q2.Y, t, z.sd, A, 3.6); line(ctx, b2, q2.X, q2.Y, t, z.sp, col('--s1'), 3, [9, 7]);
      legend(ctx, [['of the models', A], ['√P from Q', col('--s1'), [9, 7]]], 56 + w - 330, b2.y - 16);
      const q = { x: cv.w - hw - 10, y: bx.y, w: hw, h: bx.h }, s = z.sd[60], mm0 = z.M.reduce((a, b) => a + b[60], 0) / 70, g = K.plot(ctx, q, { xlim: [0, 1.15 * gs(0, 0, s)], ylim: [0, 6.5], title: 'At 60 ms' }), yy = K.lin(0, 6.5, 200); line(ctx, q, g.X, g.Y, yy.map((v) => gs(v, mm0, s)), yy, A, 3.4); z.M.forEach((m, j) => dot(ctx, q.x + 10 + ((j * 37) % 50), g.Y(m[60]), A, 3));
      ro.m(minus((mm0 - 5).toFixed(2)) + ' A'); ro.d(s.toFixed(2) + ' A'); ro.w('smooth, but uncertain'); return { bx, p, z, n: 60, v: 2, b2, q2, t };
    },
    live: 12, over({ ctx, g: q, tau }) { const u = now(tau); if (u >= 1) return; const i = Math.floor(q.n * u); if (q.v < 2) reveal(ctx, q.bx, q.p.X, i, [[q.p.Y(q.y[i]), col('--muted'), 7]].concat(q.v ? [[q.p.Y(q.i[i]), col('--ink'), 7]] : [])); else { reveal(ctx, q.bx, q.p.X, i, [[q.p.Y(q.z.nom[i]), col('--s4')]]); reveal(ctx, q.b2, q.q2.X, i, [[q.q2.Y(q.z.sd[i]), col('--s4')], [q.q2.Y(q.z.sp[i]), col('--s1'), 6]]); } },
  });

  // ---------------- covariance and gain settle ----------------
  SIMS.kfcov = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 560,
    ctl: [{ id: 'p', label: 'Uncertainty at the start √P<sub>0</sub>', min: 0, max: 2, step: 0.05, value: 2, fmt: (v) => (+v).toFixed(2) + ' A' }, { id: 'q', label: 'Q', min: -5, max: 0, step: 0.1, value: -2, fmt: (v) => expo(+v) + ' A²' }, { id: 's', label: 'Sensor noise √R', min: 0.05, max: 0.8, step: 0.01, value: 0.4, fmt: (v) => (+v).toFixed(2) + ' A' }],
    ro: [{ id: 'k', label: 'Settled gain K' }, { id: 'x', label: 'Settled √P' }, { id: 'n', label: 'K within 5 % after' }, { id: 't', label: 'Filter time constant' }],
    text: 'Same model as before, a = 0.891. No sample is used anywhere in this figure.',
    steps: [{ p: 2, q: -2, s: 0.4 }, { p: 0, q: -2, s: 0.4 }, { p: 2, q: -1, s: 0.4 }],
    draw({ ctx, cv, P, ro }) {
      const a = KF.rl(2.2, 0.019, 1e-3).a, Q = Math.pow(10, P.q), R = P.s * P.s, n = 31, o = KF.cov(a, Q, R, P.p * P.p, n), S = KF.steady(a, Q, R), b = col('--s1'), A = col('--s4'), w = cv.w - 90, h = (cv.h - 150) / 2, xt = [0, 5, 10, 15, 20, 25, 30], ym = P.p > 0.8 ? 2.1 : Math.max(0.35, 1.25 * Math.sqrt(S.Pm), 1.1 * P.p);
      const b1 = { x: 72, y: 40, w, h }, g = K.plot(ctx, b1, { xlim: [0, 30], ylim: [0, ym], xticks: xt.map((v) => [v, '']), yticks: ym > 1.5 ? [0, 0.5, 1, 1.5, 2] : ym > 0.7 ? [0, 0.2, 0.4, 0.6, 0.8] : [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6].filter((v) => v <= ym), title: 'Uncertainty √P (A)' });
      line(ctx, b1, g.X, g.Y, [0, 30], [Math.sqrt(S.P), Math.sqrt(S.P)], col('--muted'), 2, [5, 6]); line(ctx, b1, g.X, g.Y, o.x, o.s, col('--ink'), 2.6); ctx.save(); ctx.beginPath(); ctx.rect(b1.x - 9, b1.y, w + 18, h + 9); ctx.clip(); o.s.forEach((v, i) => dot(ctx, g.X(o.x[i]), g.Y(v), i % 2 ? b : A, 6)); ctx.restore(); legend(ctx, [['predicted', A, 'dot'], ['corrected', b, 'dot']], 72 + w - 270, 18);
      const b2 = { x: 72, y: 40 + h + 46, w, h }, q = K.plot(ctx, b2, { xlim: [0, 30], ylim: [0, 1.05], xticks: xt, yticks: [0, 0.25, 0.5, 0.75, 1], xlabel: 'sample', title: 'Gain K' }); line(ctx, b2, q.X, q.Y, [0, 30], [S.K, S.K], col('--muted'), 2, [5, 6]); const x = K.lin(0, 30, 31); line(ctx, b2, q.X, q.Y, x, o.K, b, 3); o.K.forEach((v, i) => dot(ctx, q.X(i), q.Y(v), b, 6)); txt(ctx, 'settled K = ' + S.K.toFixed(2), b2.x + w - 14, q.Y(S.K) - 18, col('--ink2'), 'right', 19);
      const L = KF.cov(a, Q, R, P.p * P.p, 400).K; let m = 399; while (m > 0 && Math.abs(L[m - 1] / S.K - 1) < 0.05) m--; ro.k(S.K.toFixed(3)); ro.x((1000 * Math.sqrt(S.P)).toFixed(0) + ' mA'); ro.n(m + ' samples'); ro.t((-1 / Math.log(a * (1 - S.K))).toFixed(1) + ' ms'); return { b1, g, b2, q, o };
    },
    live: 9, over({ ctx, g: z, tau }) { const u = now(tau); if (u >= 1) return; const i = Math.floor(30 * u); reveal(ctx, z.b1, z.g.X, i, [[z.g.Y(z.o.s[2 * i + 1]), col('--s1')]]); reveal(ctx, z.b2, z.q.X, i, [[z.q.Y(z.o.K[i]), col('--s1')]]); },
  });

  // ---------------- possible worlds ----------------
  const ell = (ctx, g, s, c, w, fill) => { const [p, q, r] = s.P, x = [], y = [], a = Math.sqrt(p), b = q / a, d = Math.sqrt(Math.max(0, r - b * b)); for (let k = 0; k <= 80; k++) { const t = (2 * PI * k) / 80; x.push(s.m[0] + 2 * a * Math.cos(t)); y.push(s.m[1] + 2 * (b * Math.cos(t) + d * Math.sin(t))); } ctx.beginPath(); x.forEach((v, k) => (k ? ctx.lineTo(g.X(v), g.Y(y[k])) : ctx.moveTo(g.X(v), g.Y(y[k])))); if (fill) { ctx.fillStyle = c + '1c'; ctx.fill(); } ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); dot(ctx, g.X(s.m[0]), g.Y(s.m[1]), c, 8); };
  SIMS.kfcloud = (host, cfg) => K.lab(host, {
    side: 330, h: cfg.h || 560,
    ctl: [{ id: 'k', label: 'Stage', type: 'seg', options: [[0, 'Start'], [1, 'Predict'], [2, 'Read'], [3, 'Keep'], [4, '8 ×']], value: 0 }],
    ro: [{ id: 'i', label: 'Best guess of i' }, { id: 'e', label: 'Best guess of e' }, { id: 's', label: 'Spread of e in the dots' }, { id: 'p', label: 'σ<sub>e</sub> of the filter' }],
    text: 'Real circuit: 3.0 A and 4.0 V. Here T<sub>s</sub> is long (a = 0.8, b = 0.1 A/V) so that the tilt is visible.',
    steps: [{ k: 0 }, { k: 1 }, { k: 2 }, { k: 3 }, { k: 4 }],
    draw({ ctx, cv, P, ro }) {
      const z = once('worlds', () => KF.worlds(700)), s = z.st[P.k], A = col('--s4'), b = col('--s1'), k = col('--ink'), hw = 300, bx = { x: 66, y: 40, w: cv.w - hw - 150, h: cv.h - 106 };
      const g = K.plot(ctx, bx, { xlim: [2, 4.6], ylim: [-9, 11], xticks: [2, 2.5, 3, 3.5, 4, 4.5], yticks: [-8, -4, 0, 4, 8], xlabel: 'current i (A), measured', title: 'Voltage e (V), never measured' });
      const q = { x: cv.w - hw - 12, y: 40, w: hw, h: cv.h - 106 }, n = Math.max(1, P.k === 4 ? 9 : P.k === 3 ? 2 : 1), x = K.lin(0, 8, 9).slice(0, n), G = K.plot(ctx, q, { xlim: [-0.3, 8.3], ylim: [0, 3.3], xticks: [0, 2, 4, 6, 8], yticks: [0, 1, 2, 3], xlabel: 'samples used', title: 'Filter: σ_e (V)'.replace('_e', ' of e') });
      if (n > 1) line(ctx, q, G.X, G.Y, x, z.se.slice(0, n), b, 3); x.forEach((v, i) => dot(ctx, G.X(v), G.Y(z.se[i]), b, 6));
      ro.i(s.kf.m[0].toFixed(2) + ' A'); ro.e(s.kf.m[1].toFixed(1) + ' V', Math.abs(s.kf.m[1] - 4) < 1 ? 'good' : ''); ro.s(s.sd.toFixed(1) + ' V'); ro.p(Math.sqrt((P.k === 2 ? s.kf : s.kf).P[2]).toFixed(1) + ' V');
      const all = { s, A, b, k, bx, g, st: P.k }; if (K.still) cloud(ctx, all, 1); return all;
    },
    live: 9, over({ ctx, g: q, tau }) { cloud(ctx, q, K.calm && !tau ? 1 : Math.min(1, tau * 5)); },
  });
  function cloud(ctx, { s, A, b, k, bx, g, st }, u) {
    u = u * u * (3 - 2 * u); ctx.save(); ctx.beginPath(); ctx.rect(bx.x, bx.y, bx.w, bx.h); ctx.clip();
    if (st === 2) { ctx.globalAlpha = u; ctx.fillStyle = col('--muted') + '2a'; ctx.fillRect(g.X(s.y - 0.2), bx.y, g.X(s.y + 0.2) - g.X(s.y - 0.2), bx.h); ctx.strokeStyle = col('--muted'); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(g.X(s.y), bx.y); ctx.lineTo(g.X(s.y), bx.y + bx.h); ctx.stroke(); }
    s.d.forEach((q, j) => { const f = st === 1 ? s.from[j] : q, x = f[0] + (q[0] - f[0]) * u, y = f[1] + (q[1] - f[1]) * u; if (st === 2) { ctx.globalAlpha = 0.45 - 0.33 * u; dot(ctx, g.X(x), g.Y(y), A, 3.2); if (s.W[j] > 0.03) { ctx.globalAlpha = u * s.W[j]; dot(ctx, g.X(x), g.Y(y), b, 3.8); } } else { ctx.globalAlpha = 0.45; dot(ctx, g.X(x), g.Y(y), st > 2 ? b : A, 3.4); } });
    ctx.globalAlpha = st === 1 ? u : 1; ell(ctx, g, s.kf, st > 2 ? b : A, 3.4); ctx.globalAlpha = 1; ctx.restore();
    const X = g.X(3), Y = g.Y(4); ctx.fillStyle = k; ctx.strokeStyle = col('--paper'); ctx.lineWidth = 3; ctx.beginPath(); for (let j = 0; j < 10; j++) { const r = j % 2 ? 7 : 15, t = -PI / 2 + (j * PI) / 5; ctx.lineTo(X + r * Math.cos(t), Y + r * Math.sin(t)); } ctx.closePath(); ctx.stroke(); ctx.fill();
    legend(ctx, [['mean and 2σ of the filter', st > 2 ? b : A]], bx.x + bx.w - 290, 18); txt(ctx, '★ real circuit', bx.x + bx.w - 14, bx.y + 22, k, 'right', 19); if (st === 2) txt(ctx, 'reading 3.0 A', g.X(s.y) + 14, bx.y + bx.h - 20, col('--ink2'), 'left', 19);
  }

  // ---------------- new guess = old guess + slope x surprise ----------------
  SIMS.kfjoint = (host, cfg) => K.lab(host, {
    side: 300, w: cfg.w || 560, h: cfg.h || 560,
    ctl: [{ id: 'y', label: 'Reading y', min: 2.4, max: 4.2, step: 0.02, value: 3.3, fmt: (v) => (+v).toFixed(2) + ' A' }, { id: 'r', label: 'Correlation ρ', min: -0.95, max: 0.95, step: 0.01, value: -0.88, fmt: (v) => minus((+v).toFixed(2)) }],
    ro: [{ id: 's', label: 'Surprise' }, { id: 'k', label: 'Slope = gain' }, { id: 'n', label: 'New guess of e', wide: 1 }, { id: 'd', label: 'σ<sub>e</sub>: before → after', wide: 1 }],
    steps: [{ y: 3.3, r: -0.88 }, { y: 3, r: -0.88 }, { y: 3.7, r: -0.88 }, { y: 3.7, r: 0 }],
    draw({ ctx, cv, P, ro }) {
      const mx = 1, sx = 3.01, my = 3.3, sy = 0.341, z = once('jz', () => { const g = KF.noise(17); return Array.from({ length: 600 }, () => [g(), g()]); }), sl = (P.r * sx) / sy, c = Math.sqrt(1 - P.r * P.r), e = mx + sl * (P.y - my), A = col('--s4'), b = col('--s1'), k = col('--ink'), bx = { x: 52, y: 40, w: cv.w - 64, h: cv.h - 106 };
      const g = K.plot(ctx, bx, { xlim: [2.2, 4.4], ylim: [-9, 11], xticks: [2.5, 3, 3.5, 4], yticks: [-8, -4, 0, 4, 8], xlabel: 'reading y (A)', title: 'Voltage e (V)' }); ctx.save(); ctx.beginPath(); ctx.rect(bx.x, bx.y, bx.w, bx.h); ctx.clip();
      z.forEach((q) => { const y = my + sy * q[0], hit = Math.abs(y - P.y) < 0.03; ctx.globalAlpha = hit ? 1 : 0.3; dot(ctx, g.X(y), g.Y(mx + sx * (P.r * q[0] + c * q[1])), hit ? b : A, hit ? 4.6 : 3); }); ctx.globalAlpha = 1; ell(ctx, g, { m: [my, mx], P: [sy * sy, P.r * sx * sy, sx * sx] }, A, 2.4);
      ctx.strokeStyle = b; ctx.lineWidth = 2.6; ctx.setLineDash([10, 7]); ctx.beginPath(); ctx.moveTo(g.X(2.2), g.Y(mx + sl * (2.2 - my))); ctx.lineTo(g.X(4.4), g.Y(mx + sl * (4.4 - my))); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = col('--muted'); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(g.X(P.y), bx.y); ctx.lineTo(g.X(P.y), bx.y + bx.h); ctx.stroke();
      if (Math.abs(P.y - my) > 0.01) { ctx.strokeStyle = k; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(g.X(my), g.Y(mx)); ctx.lineTo(g.X(P.y), g.Y(mx)); ctx.lineTo(g.X(P.y), g.Y(e)); ctx.stroke(); }
      const s = sx * c, yy = K.lin(e - 3 * s, e + 3 * s, 60); ctx.fillStyle = b + '33'; ctx.strokeStyle = b; ctx.lineWidth = 2.6; ctx.beginPath(); yy.forEach((v, i) => ctx[i ? 'lineTo' : 'moveTo'](g.X(P.y) + 70 * Math.exp((-(v - e) * (v - e)) / (2 * s * s)), g.Y(v))); ctx.fill(); ctx.stroke(); dot(ctx, g.X(P.y), g.Y(e), b, 9); ctx.restore();
      ro.s(minus((P.y - my).toFixed(2)) + ' A'); ro.k(minus((Math.abs(sl) < 0.05 ? 0 : sl).toFixed(1)) + ' V/A'); ro.n('1.0 V → ' + minus(e.toFixed(1)) + ' V'); ro.d('3.0 V → ' + s.toFixed(1) + ' V', s < 2 ? 'good' : 'warn');
    },
  });

  // ---------------- three plants with one structure ----------------
  const rlc = (r, L, u, e, t) => ({ title: t, vb: '0 40 400 400', parts: [['V', 'u', 70, 270, { side: 'right', pol: 1, lab: u }], ['R', 'r', 150, 110, { rot: -90, len: 90, lab: r }], ['L', 'L', 265, 110, { rot: -90, len: 90, lab: L }], ['V', 'e', 335, 270, { side: 'left', pol: 1, dx: 4, lab: e }]], wires: CIRCS.kfrl.wires, labels: [[208, 158, 'i →', { cls: 'lbl' }]], states: CIRCS.kfrl.states });
  CIRCS.kfpm = rlc('r_s', 'L_s', 'u_α', 'e_α', 'PMSM, one axis'); CIRCS.kfim = rlc('r_s', 'σL_s', 'u_α', 'e_α', 'Induction machine, one axis'); CIRCS.kfany = rlc('r', 'L', 'u', 'e', 'RL circuit');
  CIRCS.kfout = {
    title: 'DAB output side, averaged', vb: '0 40 400 400',
    parts: [['I', 'ib', 70, 270, { rot: 180, lab: 'i_b(φ)' }], ['C', 'C', 215, 270, { lab: 'C' }], ['I', 'io', 335, 270, { lab: 'i_o', side: 'left' }]],
    wires: [['ib.b', [70, 110], [335, 110], 'io.a'], [[215, 110], 'C.a'], ['C.b', [215, 420]], ['ib.a', [70, 420], [335, 420], 'io.b']], dots: [[215, 110], [215, 420]], labels: [[215, 92, 'v_2: measured', { cls: 'lbl' }]],
    states: { on: { flow: [['ib', [70, 110], [335, 110], 'io', [335, 420], [70, 420], 'ib.a'], { p: [[215, 110], 'C', [215, 420]], c: 2, arrow: false }] } },
  };

  // ---------------- a random walk lags behind a rotating back-EMF ----------------
  SIMS.kflag = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 560,
    ctl: [{ id: 'f', label: 'Speed (electrical)', min: 1, max: 50, step: 1, value: 10, fmt: (v) => v + ' Hz' }, { id: 'q', label: '√Q<sub>e</sub>, change per sample', min: -2.3, max: 0, step: 0.05, value: -1.7, fmt: (v) => Math.pow(10, +v).toFixed(3) + ' V' }],
    ro: [{ id: 'e', label: 'Back-EMF ωψ<sub>m</sub>' }, { id: 'c', label: 'Change per sample' }, { id: 'l', label: 'Mean angle error' }, { id: 's', label: 'Noise of the angle, σ' }],
    text: 'Two filters, one per axis. 0.6 Ω, 2.5 mH, 0.08 Wb, 100 µs, 50 mA noise.',
    steps: [{ f: 10, q: -1.7 }, { f: 45, q: -1.7 }, { f: 45, q: -0.7 }],
    draw({ ctx, cv, P, ro }) {
      const Q = Math.pow(10, 2 * P.q), N = KF.lag(P.f, 1, 0.3, Q), b = col('--s1'), k = col('--ink'), D = 400, w = cv.w - D - 76, h = (cv.h - 150) / 2, x0 = D + 60, a0 = Math.round(N.t.length - 1000), t = K.lin(0, 100, 1001), ea = N.ea.slice(a0 - 1), xa = N.xa.slice(a0 - 1), ym = 1.15 * Math.max(3, N.E);
      const b1 = { x: x0, y: 40, w, h }, yt = ym > 20 ? [-20, -10, 0, 10, 20] : ym > 8 ? [-10, -5, 0, 5, 10] : [-3, 0, 3], g = K.plot(ctx, b1, { xlim: [0, 100], ylim: [-ym, ym], xticks: [0, 20, 40, 60, 80, 100], yticks: yt.filter((v) => Math.abs(v) <= ym), title: 'e_α (V), after settling'.replace('_α', 'α') }); txt(ctx, 'time (ms)', x0 + w, 40 + h + 38, col('--muted'), 'right', 17);
      line(ctx, b1, g.X, g.Y, t, xa, b, 3.4); line(ctx, b1, g.X, g.Y, t, ea, k, 2.8, [9, 7]); legend(ctx, [['true', k, [9, 7]], ['filter', b]], x0 + w - 180, 18);
      const F = [1, 3, 5, 8, 12, 16, 20, 25, 30, 35, 40, 45, 50], c = once('lag' + P.q.toFixed(2), () => F.map((f) => -KF.lag(f, 0, 0.2, Q).lag)), b2 = { x: x0, y: 40 + h + 72, w, h: h - 28 }, q = K.plot(ctx, b2, { xlim: [0, 50], ylim: [0, 50], xticks: [0, 10, 20, 30, 40, 50], yticks: [0, 15, 30, 45], xlabel: 'speed (Hz)', title: 'Lag of the angle (°)' }); line(ctx, b2, q.X, q.Y, F, c, b, 3.4); dot(ctx, q.X(P.f), q.Y(-N.lag), b, 10);
      ro.e(N.E.toFixed(1) + ' V'); ro.c((2 * PI * P.f * 1e-4 * N.E).toFixed(2) + ' V'); ro.l(minus(N.lag.toFixed(1)) + '°', Math.abs(N.lag) < 5 ? 'good' : 'warn'); ro.s(N.sd.toFixed(1) + '°');
      const o = { N, b1, g, ea, xa, D, b, k, cy: cv.h / 2, w: 2 * PI * P.f, sc: 165 / Math.max(3, N.E) }; plane(ctx, o, 1000); return Object.assign(o, { cvw: cv.w });
    },
    live: 14, over({ ctx, g: o, tau }) { const u = now(tau); if (u >= 1) return; const i = Math.floor(1000 * u); ctx.fillStyle = col('--paper'); ctx.fillRect(0, 0, o.D, 2 * o.cy); plane(ctx, o, i); reveal(ctx, o.b1, o.g.X, i / 10, [[o.g.Y(o.ea[i]), o.k, 7], [o.g.Y(o.xa[i]), o.b]]); },
  });
  function plane(ctx, o, i) {
    const j = o.N.t.length - 1001 + i, cx = o.D / 2, cy = o.cy, th = o.N.th[j], m = o.N.m[j], E = o.N.E, R = E * o.sc; ctx.save(); ctx.strokeStyle = col('--line'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx - 190, cy); ctx.lineTo(cx + 190, cy); ctx.moveTo(cx, cy - 190); ctx.lineTo(cx, cy + 190); ctx.stroke(); ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke(); ctx.restore();
    arrow(ctx, cx, cy, cx - R * Math.sin(th), cy - R * Math.cos(th), o.k, 5); arrow(ctx, cx, cy, cx + m[0] * o.sc, cy - m[1] * o.sc, o.b, 5); txt(ctx, 'e_α', cx + 186, cy + 22, col('--muted'), 'right', 19); txt(ctx, 'e_β', cx + 12, cy - 182, col('--muted'), 'left', 19); txt(ctx, 'Back-EMF vector', cx, cy - 226, o.k, 'center', 20); legend(ctx, [['true', o.k], ['filter', o.b]], cx - 100, cy + 222);
  }

  // ---------------- induction machine ----------------
  function dialIM(ctx, D, o, i, lost) {
    const { x: cx, y: cy, R } = D, b = col('--s1'), k = col('--ink'), rr = R * 0.7, sl = o.we[i] - o.w[i]; ctx.save(); ctx.strokeStyle = col('--line'); ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke(); ctx.strokeStyle = col('--muted'); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 7); ctx.stroke();
    for (let j = 0; j < 16; j++) { const a = o.thR[i] + (j * PI) / 8, x = cx + rr * 0.86 * Math.cos(a), y = cy - rr * 0.86 * Math.sin(a), v = (sl / 45) * Math.sin(a - o.thF[i]); ctx.lineWidth = 1.6; ctx.strokeStyle = k; ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.stroke(); if (v > 0.06) dot(ctx, x, y, k, 2 + 3 * Math.min(1, v)); else if (v < -0.06) { const d = 2 + 3 * Math.min(1, -v); ctx.beginPath(); ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d); ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d); ctx.stroke(); } }
    const m = o.thR[i], P = (r, a) => [cx + r * Math.cos(a), cy - r * Math.sin(a)]; ctx.fillStyle = k; ctx.beginPath(); ctx.moveTo(...P(rr * 1.28, m)); ctx.lineTo(...P(rr * 1.03, m - 0.12)); ctx.lineTo(...P(rr * 1.03, m + 0.12)); ctx.fill();
    const t = P(R * 0.95 * (o.psi[i] / I.psi), o.thF[i]), e = P(Math.max(26, R * 0.82 * (o.ps[i] / I.psi)), o.thE[i]); arrow(ctx, cx, cy, t[0], t[1], k, 5); arrow(ctx, cx, cy, e[0], e[1], b, 5); ctx.restore();
  }
  SIMS.kfim = (host, cfg) => K.lab(host, {
    side: 420, h: cfg.h || 560,
    ctl: [{ id: 'm', label: 'Operation', type: 'seg', options: [[0, 'Speed and load steps'], [1, 'Standstill']], value: 0 }, { id: 'r', label: 'Error of r<sub>r</sub> in the filter', min: -40, max: 40, step: 5, value: 0, fmt: (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + ' %' }],
    ro: [{ id: 'a', label: 'Field, true / filter' }, { id: 'b', label: 'Slip, true / filter' }, { id: 'c', label: 'Rotor speed, true / filter', wide: 1 }],
    text: '2.3 Ω, 3.1 Ω, L<sub>m</sub> 98 mH, 0.3 Wb, 100 µs, 30 mA noise. Speeds in electrical rad/s.',
    steps: [{ m: 0, r: 0 }, { m: 0, r: 30 }, { m: 1, r: 0 }],
    draw({ ctx, cv, P, ro }) {
      const o = once('im' + P.m + P.r, () => KF.im({ rre: P.r / 100, still: P.m, T: P.m ? 2 : 1.2 })), t = o.t.map((v) => v * 1e3), T = P.m ? 2000 : 1200, b = col('--s1'), k = col('--ink'), w = cv.w - 390, h = (cv.h - 146) / 2, y2 = 40 + h + 46, xt = (P.m ? [0, 500, 1000, 1500, 2000] : [0, 300, 600, 900, 1200]), e = o.x.map((v, i) => v - o.w[i]);
      const b1 = { x: 80, y: 40, w, h }, g1 = K.plot(ctx, b1, { xlim: [0, T], ylim: P.m ? [-30, 270] : [-90, 90], xticks: xt.map((v) => [v, '']), yticks: P.m ? [0, 100, 200] : [-60, 0, 60], title: 'Rotor speed (rad/s)', legend: [['true', k, [9, 7]], ['EKF', b]] }); line(ctx, b1, g1.X, g1.Y, t, o.x, b, 3); line(ctx, b1, g1.X, g1.Y, t, o.w, k, 2.6, [9, 7]);
      const bx = { x: 80, y: y2, w, h }, g = K.plot(ctx, bx, { xlim: [0, T], ylim: P.m ? [-30, 270] : [-24, 24], xticks: xt, yticks: P.m ? [0, 100, 200] : [-20, -10, 0, 10, 20], xlabel: 'time (ms)', title: 'Speed error (rad/s), band ±2σ' }); band(ctx, g.X, g.Y, t, e, o.s, b + '2e', [bx.x, bx.y, w, h]); line(ctx, bx, g.X, g.Y, t, e, b, 3);
      const m = (q) => { const a = P.m ? 1900 : 370, z = P.m ? 2000 : 440, s = q.filter((_, i) => t[i] > a && t[i] < z); return s.reduce((x, y) => x + y, 0) / s.length; }, F = [m(o.we), m(o.xe), m(o.w), m(o.x)], n = (v) => minus((Math.abs(v) < 0.5 ? 0 : v).toFixed(0)), ok = Math.abs(F[3] - F[2]) < 2;
      ro.a(n(F[0]) + ' / ' + n(F[1])); ro.b(n(F[0] - F[2]) + ' / ' + n(F[1] - F[3]), ok ? '' : 'warn'); ro.c(n(F[2]) + ' / ' + n(F[3]) + (P.m ? ' at 2 s' : ' at 4 A'), ok ? 'good' : 'warn');
      if (!P.m) for (const [a, z, I0] of [[300, 450, '4 A'], [900, 1050, '−4 A']]) { ctx.fillStyle = col('--muted') + '22'; ctx.fillRect(g.X(a), bx.y, g.X(z) - g.X(a), h); txt(ctx, 'load ' + I0, (g.X(a) + g.X(z)) / 2, bx.y + h - 18, col('--muted'), 'center', 17); }
      const D = { x: cv.w - 145, y: 215, R: 118 }; txt(ctx, 'Rotor flux, slowed down', D.x, 54, k, 'center', 19); legend(ctx, [['true', k], ['EKF', b]], D.x - 90, 366); txt(ctx, 'length = flux', D.x, 398, col('--muted'), 'center', 18); txt(ctx, '⊙ ⊗ rotor bar current', D.x, 426, col('--muted'), 'center', 18); txt(ctx, '▲ mark on the rotor', D.x, 454, col('--muted'), 'center', 18);
      if (K.still) dialIM(ctx, D, o, P.m ? t.length - 1 : 400); return { o, t, e, b1, g1, bx, g, D };
    },
    live: 26, over({ ctx, g: q, tau }) { const u = now(tau), o = q.o, i = Math.round((q.t.length - 1) * u); dialIM(ctx, q.D, o, i); if (u >= 1) return; reveal(ctx, q.b1, q.g1.X, q.t[i], [[q.g1.Y(o.w[i]), col('--ink'), 7], [q.g1.Y(o.x[i]), col('--s1')]]); reveal(ctx, q.bx, q.g.X, q.t[i], [[q.g.Y(q.e[i]), col('--s1')]]); },
  });

  // ---------------- blind spots ----------------
  SIMS.kfblind = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 560,
    ctl: [{ id: 'm', label: 'Machine', type: 'seg', options: [[0, 'PMSM'], [1, 'Induction machine']], value: 0 }, { id: 'f', label: 'Rotor / field frequency', min: 0, max: 20, step: 0.2, value: 10, fmt: (v) => (+v).toFixed(1) + ' Hz' }],
    ro: [{ id: 'e', label: 'Back-EMF' }, { id: 'd', label: '1° moves next i by' }, { id: 's', label: 'σ of the filter after 1 s', wide: 1 }],
    steps: [{ m: 0, f: 10 }, { m: 0, f: 0 }, { m: 1, f: 5 }, { m: 1, f: 0 }],
    draw({ ctx, cv, P, ro }) {
      const im = P.m, w = 2 * PI * P.f, E = im ? (I.Lm / I.Lr) * w * I.psi : w * M.psi, D = 470, x0 = D + 100, pw = cv.w - x0 - 14, F = [0.05, 0.07, 0.1, 0.14, 0.2, 0.3, 0.5, 0.8, 1.3, 2, 5, 10, 20], fn = im ? KF.sigIM : KF.sigPM, c = once('sig' + im, () => F.map(fn)), s0 = once('sz' + im, () => fn(0)), lf = F.map(Math.log10), v = P.f === 0 ? s0 : once('s' + im + P.f, () => fn(P.f)), b = col('--s1'), ym = 10;
      const bx = { x: x0, y: 40, w: pw, h: cv.h - 106 }, g = K.plot(ctx, bx, { xlim: [-1.62, 1.31], ylim: [0, ym], xticks: [[-1.55, '0'], [-1, '0.1'], [0, '1'], [1, '10']], yticks: [0, 2, 4, 6, 8, 10], xlabel: im ? 'field frequency (Hz), no load' : 'rotor frequency (Hz)', title: im ? 'σ of the speed after 1 s (rad/s)' : 'σ of the angle after 1 s (°)', series: [{ x: lf, y: c, color: b, width: 3.6 }] });
      dot(ctx, g.X(-1.55), g.Y(s0), col('--accent'), 7); txt(ctx, 'grows without limit', g.X(-1.55) + 16, g.Y(s0) - 18, col('--accent'), 'left', 19); const X = P.f < 0.02 ? -1.55 : Math.max(-1.55, Math.log10(P.f)); dot(ctx, g.X(X), g.Y(v), b, 10);
      ro.e(E.toFixed(1) + ' V', E < 0.5 ? 'warn' : ''); const d = ((im ? I.Ts / imc(I.rr).sL : M.Ts / M.Ls) * E * PI) / 180; ro.d((1000 * d).toFixed(1) + ' mA', d < 1e-4 ? 'warn' : ''); ro.s(P.f === 0 ? (im ? 'speed' : 'angle') + ' not observable' : im ? v.toFixed(1) + ' rad/s' : v.toFixed(1) + '°', P.f === 0 ? 'warn' : 'good');
      const o = { im, w, E, D, cy: cv.h / 2, f: P.f }; if (K.still) emf(ctx, o, 0.5); return o;
    },
    live: 12, over({ ctx, g: o, tau }) { emf(ctx, o, 0.5 + 2 * PI * Math.round(o.f) * 0.3 * tau * (o.f ? 1 : 0)); },
  });
  function emf(ctx, o, th) {
    const cx = o.D / 2, cy = o.cy, k = col('--ink'), a = col('--accent'), R = 195, sc = R / (o.im ? 32 : 11), P = (r, t) => [cx + r * Math.cos(t), cy - r * Math.sin(t)]; ctx.save(); ctx.strokeStyle = col('--line'); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx - 215, cy); ctx.lineTo(cx + 215, cy); ctx.moveTo(cx, cy - 215); ctx.lineTo(cx, cy + 215); ctx.stroke(); if (o.E > 0.3) { ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(cx, cy, Math.min(1.1 * R, o.E * sc), 0, 7); ctx.stroke(); } ctx.restore();
    if (o.im && !o.f) for (const w of [30, 60, 100]) { const x = w * imc(I.rr).tr, m = 1 / Math.sqrt(1 + x * x), t = th + Math.atan(x), p = P(R * m, t), q = P(R * m + 12, t); arrow(ctx, cx, cy, p[0], p[1], col('--muted'), 3.4, [7, 6]); txt(ctx, w + ' rad/s', q[0] + (w > 30 ? -14 : 6), q[1] + (w > 30 ? 4 : -8), col('--muted'), w > 30 ? 'right' : 'left', 18); }
    const f = P(o.im ? R : R * 0.75, th), q = P((o.im ? R : R * 0.75) + 34, th), z0 = o.im && !o.f; if (z0) { q[0] = f[0] - 6; q[1] = f[1] - 24; } arrow(ctx, cx, cy, f[0], f[1], k, 5); txt(ctx, o.im ? (o.f ? 'ψ_r' : 'ψ_r at 0 rad/s') : 'rotor θ', q[0], q[1], k, 'center', 20);
    if (o.E * sc > 24) { const e = P(o.E * sc, th + PI / 2), l = P(o.E * sc + 20, th + PI / 2); arrow(ctx, cx, cy, e[0], e[1], a, 5); txt(ctx, 'e', l[0], l[1], a, 'center', 22); } else { dot(ctx, cx, cy, a, 8); txt(ctx, 'e = ' + o.E.toFixed(1) + ' V', cx + 14, cy + 24, a, 'left', 20); }
    txt(ctx, o.im ? (o.f ? 'e follows the turning flux' : 'All of these give the same DC currents') : o.f ? 'e turns with the rotor, 90° ahead' : 'e has no direction', cx, cy - 250, k, 'center', 20);
  }

  // ---------------- dual active bridge ----------------
  const DB = (KF.D = { V1: 400, V2: 200, n: 2, f: 1e5, L: 40e-6, C: 200e-6, Io: 12 }), dk = (DB.n * DB.V1) / (2 * PI * PI * DB.f * DB.L), ph0 = (PI - Math.sqrt(PI * PI - (4 * DB.Io) / dk)) / 2, tph = (ph0 / (2 * PI) / DB.f) * 1e6, Ipk = (DB.V1 * tph * 1e-6) / DB.L; // here n·V2 = V1, so i_L is flat outside the delay
  Object.assign(DB, { phi: ph0, tph, Ipk });
  const L1 = ['V1', [50, 40], [170, 40], 'T1', [170, 190], 'L', 'Tp', [290, 280], 'T4', [290, 430], [50, 430], 'V1.b'], L1r = ['V1.b', [50, 430], [290, 430], 'T4', [290, 280], 'Tp', 'L', [170, 190], 'T1', [170, 40], [50, 40], 'V1.a'], cl = { p: ['C', [850, 40], [945, 40], 'I_o', [945, 430], [850, 430], 'C.b'], c: 3 };
  CIRCS.kfdabc = {
    title: 'Dual active bridge with output capacitor and load', vb: '-25 10 1040 445',
    parts: [['V', 'V1', 50, 235, { lab: 'V_1', side: 'left', pol: 1 }], ['sw', 'T1', 170, 115], ['sw', 'T2', 170, 355], ['sw', 'T3', 290, 115], ['sw', 'T4', 290, 355], ['sw', 'T5', 640, 115], ['sw', 'T6', 640, 355], ['sw', 'T7', 760, 115], ['sw', 'T8', 760, 355], ['L', 'L', 385, 190, { rot: -90, len: 90 }], ['xf', 'T', 490, 235, { len: 90, lab: 'n : 1' }], ['C', 'C', 850, 235, { lab: 'C' }], ['I', 'I_o', 945, 235, { lab: 'i_o' }]],
    wires: [['V1.a', [50, 40], [290, 40], 'T3.a'], [[170, 40], 'T1.a'], ['V1.b', [50, 430], [290, 430], 'T4.b'], [[170, 430], 'T2.b'], ['T1.b', 'T2.a'], ['T3.b', 'T4.a'], [[170, 190], 'L.a'], ['L.b', 'Tp.a'], [[290, 280], 'Tp.b'], ['I_o.a', [945, 40], [640, 40], 'T5.a'], [[760, 40], 'T7.a'], ['I_o.b', [945, 430], [640, 430], 'T6.b'], [[760, 430], 'T8.b'], ['T5.b', 'T6.a'], ['T7.b', 'T8.a'], ['Ts.a', [640, 190]], ['Ts.b', [760, 280]], [[850, 40], 'C.a'], ['C.b', [850, 430]]],
    dots: [[170, 40], [170, 430], [170, 190], [290, 280], [640, 190], [760, 280], [760, 40], [760, 430], [850, 40], [850, 430]], labels: [[335, 168, 'i_L', { cls: 'lbl' }], [806, 28, 'i_b →', { cls: 'lbl' }], [962, 34, 'v_2', { cls: 'lbl', an: 'start' }]],
    states: {
      a: { on: ['T1', 'T4', 'T6', 'T7'], flow: [{ p: L1r }, { p: ['Ts.b', [760, 280], 'T7', [760, 40], [945, 40], 'I_o', [945, 430], [640, 430], 'T6', [640, 190], 'Ts.a'], c: 2 }] },
      b: { on: ['T1', 'T4', 'T6', 'T7'], flow: [{ p: L1 }, { p: ['Ts', [508, 190], [640, 190], 'T6', [640, 430], [850, 430], 'C', [850, 40], [760, 40], 'T7', [760, 280], 'Ts.b'], c: 2 }, cl] },
      c: { on: ['T1', 'T4', 'T5', 'T8'], flow: [{ p: L1 }, { p: ['Ts.a', [640, 190], 'T5', [640, 40], [945, 40], 'I_o', [945, 430], [760, 430], 'T8', [760, 280], 'Ts.b'], c: 2 }] },
    },
  };
  MODES.kfdabm = {
    c: 'kfdabc',
    waves() {
      const t = tph, x = [-0.6, 0, t, 5, 5.6], iL = [-Ipk, -Ipk, Ipk, Ipk, Ipk * (1 - 1.2 / t)], b = col('--s1'), Ib = DB.n * Ipk, V = [-1.35, 1.35];
      return { xlim: [-0.6, 5.6], left: 118, labx: 58, xticks: [[0, '0'], [t, 'φ'], [5, 'T_s/2']], rows: [
        { lab: 'v_{AC1}', ylim: V, yticks: [[1, '400 V']], s: [{ x: [-0.6, 0, 5, 5.6], y: [-1, 1, -1, -1], step: 1 }] },
        { lab: 'n·v_{AC2}', ylim: V, yticks: [[1, '400 V']], color: b, s: [{ x: [-0.6, t, 5.6], y: [-1, 1, 1], step: 1, color: b }] },
        { lab: 'i_L', h: 1.3, ylim: [-10, 10], yticks: [[Ipk, '7.0 A'], [-Ipk, '−7.0 A']], color: col('--accent'), s: [{ x, y: iL, color: col('--accent'), width: 3.4 }] },
        { lab: 'i_b', h: 1.5, ylim: [-18, 18], yticks: [[Ib, '13.9 A'], [0, '0']], color: b, s: [{ x: [-0.6, 0, t, t, 5, 5.6], y: [Ib, Ib, -Ib, Ib, Ib, Ib * (1 - 1.2 / t)], color: b, width: 3.4 }, { x: [-0.6, 5.6], y: [12, 12], color: col('--s3'), width: 2.6, dash: [8, 6], nodot: 1 }] }] };
    },
    modes: [
      { st: 'a', n: 'I, first half', eq: 'L·di<sub>L</sub>/dt = V<sub>1</sub> + nv<sub>2</sub>, &nbsp;i<sub>L</sub> &lt; 0', x0: 0, x1: tph / 2, t: 'Bridge 1 has switched, i<sub>L</sub> is still negative', cap: 'L sees <b>800 V</b>. The falling current still reaches the output. C adds what is missing.' },
      { st: 'b', n: 'I, second half', eq: 'L·di<sub>L</sub>/dt = V<sub>1</sub> + nv<sub>2</sub>, &nbsp;i<sub>L</sub> &gt; 0', x0: tph / 2, x1: tph, t: 'i<sub>L</sub> has changed its sign', cap: 'Bridge 2 now draws current <b>out of C</b>. C also feeds the load.' },
      { st: 'c', n: 'II, power transfer', eq: 'L·di<sub>L</sub>/dt = V<sub>1</sub> − nv<sub>2</sub> = 0', x0: tph, x1: 5, t: 'Bridge 2 has followed', cap: 'No voltage across L: i<sub>L</sub> stays at 7 A. The output gets <b>13.9 A</b>: 12 A for the load, 1.9 A for C.' },
    ],
  };

  // ---------------- low-pass, observer, Kalman ----------------
  SIMS.kfcomp = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 560,
    ctl: [{ id: 'k', label: 'Gain, the same for both', min: -2, max: 0, step: 0.02, value: -1.2, fmt: (v) => Math.pow(10, +v).toFixed(3) }],
    ro: [{ id: 'l', label: 'Error, low-pass' }, { id: 'o', label: 'Error, observer' }, { id: 'k', label: 'Kalman gain from Q and R', wide: 1 }],
    text: 'RL circuit, 1 ms. √R = 0.4 A, √Q = 0.05 A, exact model.',
    steps: [{ k: -1.2 }, { k: -0.4 }],
    draw({ ctx, cv, P, ro }) {
      const k = Math.pow(10, P.k), o = KF.comp(k, 6000, 180), A = col('--accent'), b = col('--s1'), n = col('--ink'), t = K.lin(0, 179, 180), w = cv.w - 84, H1 = Math.round((cv.h - 160) * 0.54), bx = { x: 66, y: 40, w, h: H1 }, S = once('ks', () => KF.steady(KF.rl(2, 0.02, 1e-3).a, KF.C.Q, KF.C.R)), G = K.lin(-2, 0, 41), c = once('cmp', () => G.map((v) => KF.comp(Math.pow(10, v), 6000)));
      const g = K.plot(ctx, bx, { xlim: [0, 179], ylim: [0, 6.5], xticks: [0, 30, 60, 90, 120, 150], yticks: [0, 2, 4, 6] }); txt(ctx, 'time (ms)', bx.x + w, bx.y + H1 + 38, col('--muted'), 'right', 17); ctx.save(); ctx.beginPath(); ctx.rect(bx.x, bx.y, w, H1); ctx.clip(); ctx.globalAlpha = 0.45; o.y.forEach((v, i) => dot(ctx, g.X(i), g.Y(v), col('--muted'), 3.4)); ctx.restore(); line(ctx, bx, g.X, g.Y, t, o.lp, A, 3.2); line(ctx, bx, g.X, g.Y, t, o.ob, b, 3.6); line(ctx, bx, g.X, g.Y, t, o.i, n, 2.4, [9, 7]); legend(ctx, [['samples', col('--muted'), 'dot'], ['true', n, [9, 7]], ['low-pass', A], ['observer', b]], 66, 18);
      const b2 = { x: 66, y: 40 + H1 + 82, w, h: cv.h - H1 - 186 }, q = K.plot(ctx, b2, { xlim: [-2, 0], ylim: [0, 1], xticks: [[-2, '0.01'], [-1.523, '0.03'], [-1, '0.1'], [-0.523, '0.3'], [0, '1']], yticks: [0, 0.25, 0.5, 0.75, 1], xlabel: 'gain', title: 'RMS error (A)' }); line(ctx, b2, q.X, q.Y, G, c.map((z) => z.el), A, 3.4); line(ctx, b2, q.X, q.Y, G, c.map((z) => z.eo), b, 3.6);
      const kx = Math.log10(S.K); ctx.strokeStyle = col('--s3'); ctx.lineWidth = 2.6; ctx.setLineDash([7, 6]); ctx.beginPath(); ctx.moveTo(q.X(kx), b2.y); ctx.lineTo(q.X(kx), b2.y + b2.h); ctx.stroke(); ctx.setLineDash([]); txt(ctx, 'Kalman gain', q.X(kx) - 10, q.Y(0.45), col('--s3'), 'right', 19); dot(ctx, q.X(P.k), q.Y(Math.min(1, o.el)), A, 9); dot(ctx, q.X(P.k), q.Y(o.eo), b, 9);
      ro.l(o.el.toFixed(2) + ' A', o.el < 0.3 ? '' : 'warn'); ro.o(o.eo.toFixed(2) + ' A', o.eo < 0.12 ? 'good' : ''); ro.k('K = ' + S.K.toFixed(3)); return { o, bx, g };
    },
    live: 12, over({ ctx, g: q, tau }) { const u = now(tau); if (u >= 1) return; const i = Math.floor(179 * u), Y = q.g.Y, o = q.o; reveal(ctx, q.bx, q.g.X, i, [[Y(o.i[i]), col('--ink'), 6], [Y(o.lp[i]), col('--accent')], [Y(o.ob[i]), col('--s1')]]); },
  });

  // ---------------- cost on a microcontroller ----------------
  SIMS.kfcost = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 560,
    ctl: [{ id: 'f', label: 'Processor clock', min: 50, max: 400, step: 10, value: 100, fmt: (v) => v + ' MHz' }, { id: 'c', label: 'Cycles per multiply-add', min: 1, max: 10, step: 1, value: 4, fmt: (v) => v }],
    ro: [{ id: 'a', label: 'DAB, fixed K' }, { id: 'b', label: 'DAB, P online' }, { id: 'p', label: 'PMSM, EKF' }, { id: 'i', label: 'Induction m., EKF' }],
    text: 'Dense matrices. Loads, stores and loops are inside the cycles per multiply-add (an assumption). sin, cos and ADC are not counted.',
    steps: [{ f: 100, c: 4 }, { f: 200, c: 4 }],
    draw({ ctx, cv, P, ro }) {
      const R = [['DAB, fixed K', '2 states, 100 kHz', 2, 1, 1e5, 0], ['DAB, P online', '2 states, 100 kHz', 2, 1, 1e5, 1], ['PMSM, EKF', '4 states, 10 kHz', 4, 2, 1e4, 1], ['Induction machine, EKF', '5 states, 10 kHz', 5, 2, 1e4, 1]], C = [col('--s1'), col('--s4'), col('--s2')], x0 = 270, w = cv.w - x0 - 160, hh = (cv.h - 120) / 4, ids = ['a', 'b', 'p', 'i'], mx = 25;
      legend(ctx, [['state', C[0]], ['P⁻ = FPFᵀ + Q', C[1]], ['gain and update of P', C[2]]], x0, 20); const X = (v) => x0 + (v / mx) * w; ctx.strokeStyle = col('--grid'); for (const v of [0, 5, 10, 15, 20, 25]) { ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(v), 44); ctx.lineTo(X(v), cv.h - 66); ctx.stroke(); txt(ctx, v + ' %', X(v), cv.h - 48, col('--muted'), 'center', 18); } txt(ctx, 'share of the sampling period', x0 + w, cv.h - 20, col('--muted'), 'right', 18);
      R.forEach(([n, d, s, m, f, on], j) => { const q = KF.macs(s, m), v = on ? [q.x, q.P, q.K] : [q.x], tot = v.reduce((a, b) => a + b, 0), k = (100 * P.c * f) / (P.f * 1e6), y = 52 + j * hh, us = (tot * P.c) / P.f; let x = 0; ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, w + 4, cv.h); ctx.clip(); v.forEach((a, i) => { ctx.fillStyle = C[i]; ctx.fillRect(X(x), y + 16, X(x + a * k) - X(x), hh - 44); x += a * k; }); ctx.restore(); txt(ctx, n, x0 - 16, y + hh / 2 - 18, col('--ink'), 'right', 21); txt(ctx, d, x0 - 16, y + hh / 2 + 10, col('--muted'), 'right', 18); txt(ctx, tot + ' multiply-adds', Math.min(X(x), x0 + w) + 12, y + hh / 2 - 18, col('--ink'), 'left', 19); txt(ctx, us.toFixed(us < 1 ? 2 : 1) + ' µs', Math.min(X(x), x0 + w) + 12, y + hh / 2 + 10, col('--muted'), 'left', 19); ro[ids[j]](x.toFixed(0) + ' %', x < 15 ? 'good' : 'warn'); });
    },
  });

  // ---------------- worked design ----------------
  SIMS.kfdesign = (host, cfg) => K.lab(host, {
    side: 300, w: cfg.w || 620, h: cfg.h || 560,
    ctl: [{ id: 'q', label: '√Q<sub>io</sub>, per sample', min: -2, max: 0.5, step: 0.05, value: -0.75, fmt: (v) => Math.pow(10, +v).toFixed(2) + ' A' }],
    ro: [{ id: 'k', label: 'K<sub>1</sub>' }, { id: 'l', label: 'K<sub>2</sub>' }, { id: 'd', label: 'Dip at 4 → 12 A', wide: 1 }, { id: 'n', label: 'Noise in î<sub>o</sub>, rms', wide: 1 }],
    steps: [{ q: -1.75 }, { q: 0.25 }, { q: -0.75 }],
    draw({ ctx, cv, P, ro }) {
      const Q = Math.pow(10, 2 * P.q), G = K.lin(-2, 0.5, 26), c = once('des', () => G.map((v) => { const q = Math.pow(10, 2 * v); return [KF.dab({ ff: true, V1: 400, qio: q, I1: 4, I2: 12 }).dip, KF.dabn(q)]; })), o = KF.dab({ ff: true, V1: 400, qio: Q, I1: 4, I2: 12 }), s = KF.dabn(Q), b = col('--s1'), A = col('--accent'), w = cv.w - 70, h = (cv.h - 150) / 2, xt = [[-2, '0.01'], [-1.523, '0.03'], [-1, '0.1'], [-0.523, '0.3'], [0, '1'], [0.477, '3']], ok = 'rgba(46,125,50,.13)';
      const b1 = { x: 56, y: 40, w, h }, g = K.plot(ctx, b1, { xlim: [-2, 0.5], ylim: [0, 16], xticks: xt.map((v) => [v[0], '']), yticks: [0, 5, 10, 15], title: 'Voltage dip (V), limit 5 V', bands: [{ y0: 0, y1: 5, color: ok }] }); line(ctx, b1, g.X, g.Y, G, c.map((v) => v[0]), A, 3.6); dot(ctx, g.X(P.q), g.Y(o.dip), A, 10);
      const b2 = { x: 56, y: 40 + h + 46, w, h }, q = K.plot(ctx, b2, { xlim: [-2, 0.5], ylim: [0, 2.5], xticks: xt, yticks: [0, 0.5, 1, 1.5, 2, 2.5], xlabel: '√Q of the load current, per sample (A)', title: 'Noise of the estimate (A), limit 0.5 A', bands: [{ y0: 0, y1: 0.5, color: ok }] }); line(ctx, b2, q.X, q.Y, G, c.map((v) => v[1]), b, 3.6); dot(ctx, q.X(P.q), q.Y(Math.min(2.5, s)), b, 10);
      ro.k(o.K[0].toFixed(2)); ro.l(minus(o.K[1].toFixed(2)) + ' A/V'); ro.d(o.dip.toFixed(1) + ' V', o.dip < 5 ? 'good' : 'warn'); ro.n(s.toFixed(2) + ' A', s < 0.5 ? 'good' : 'warn');
    },
  });
})();
