/* Magnetic Design — figures and labs. Needs kit.js + circ.js. window.MG holds the equations, so node can test them.
   Units as in Erickson: cm for core data, T, A, W; the 1e8 factors convert. Core data: Erickson and Maksimović, App. B. */
(function () {
  'use strict';
  const MG = {}, MU0 = 4e-7 * Math.PI, RHO = 1.724e-6; // ohm·cm, copper at 25 °C
  // name, Ac cm², WA cm², MLT cm, lm cm
  MG.EE = [['EE12', 0.14, 0.085, 2.28, 2.7], ['EE16', 0.19, 0.19, 3.4, 3.45], ['EE19', 0.23, 0.284, 3.69, 3.94], ['EE22', 0.41, 0.196, 3.99, 3.96], ['EE30', 1.09, 0.476, 6.6, 5.77], ['EE40', 1.27, 1.1, 8.5, 7.7], ['EE50', 2.26, 1.78, 10, 9.58], ['EE60', 2.47, 2.89, 12.8, 11], ['EE70', 3.24, 6.75, 14, 18]];
  MG.POT = [['1811', 0.433, 0.187, 3.71, 2.6], ['2213', 0.635, 0.297, 4.42, 3.15], ['2616', 0.948, 0.406, 5.28, 3.75], ['3019', 1.38, 0.587, 6.2, 4.5], ['3622', 2.02, 0.748, 7.42, 5.3]];
  MG.kg = (c) => (c[1] * c[1] * c[2]) / c[3];
  MG.uB = (b) => Math.pow(Math.pow(b / 2, -b / (b + 2)) + Math.pow(b / 2, 2 / (b + 2)), -(b + 2) / b);
  MG.kgfe = (c, b) => ((c[2] * Math.pow(c[1], (2 * (b - 1)) / b)) / (c[3] * Math.pow(c[4], 2 / b))) * MG.uB(b);
  MG.kgNeed = (L, Im, B, R, Ku, rho) => ((rho || RHO) * L * L * Im * Im * 1e8) / (B * B * R * Ku);
  MG.inductor = function (q) { // L H, I A, rip fraction, B T, P W, Ku, rho
    const Im = q.I * (1 + q.rip), Ir = q.I * Math.sqrt(1 + (q.rip * q.rip) / 3), R = q.P / (Ir * Ir), need = MG.kgNeed(q.L, Im, q.B, R, q.Ku, q.rho), c = MG.EE.find((k) => MG.kg(k) >= need);
    if (!c) return { need, c: null };
    const n = Math.ceil((q.L * Im * 1e4) / (q.B * c[1])), g = ((MU0 * c[1] * 1e-4 * n * n) / q.L) * 1e3, Aw = (q.Ku * c[2]) / n;
    return { need, c, n, g, Aw, d: 20 * Math.sqrt(Aw / Math.PI), P: ((q.rho || RHO) * n * c[3] / Aw) * Ir * Ir, Bpk: (q.L * Im * 1e4) / (n * c[1]) };
  };
  // transformer losses against peak ac flux density: lam V·s, I A, Kfe W/(T^b cm³)
  MG.pfe = (B, c, b, K) => K * Math.pow(B, b) * c[1] * c[4];
  MG.pcu = (B, c, lam, I, Ku) => ((RHO * lam * lam * I * I) / (4 * Ku)) * (c[3] / (c[2] * c[1] * c[1])) * (1e8 / (B * B));
  MG.bopt = (c, b, K, lam, I, Ku) => Math.pow((1e8 * RHO * lam * lam * I * I * c[3]) / (2 * Ku * c[2] * Math.pow(c[1], 3) * c[4] * b * K), 1 / (b + 2));
  MG.kgfeNeed = (b, K, lam, I, Ku, P) => ((RHO * lam * lam * I * I * Math.pow(K, 2 / b)) / (4 * Ku * Math.pow(P, (b + 2) / b))) * 1e8;
  MG.igse = (D, a) => (Math.pow(D, 1 - a) + Math.pow(1 - D, 1 - a)) / Math.pow(2, a);
  // Dowell: D = thickness / skin depth, m layers
  MG.dowell = function (D, m) {
    if (D < 1e-3) return 1;
    const c2 = Math.cosh(2 * D) - Math.cos(2 * D), c1 = Math.cosh(D) + Math.cos(D);
    return D * ((Math.sinh(2 * D) + Math.sin(2 * D)) / c2 + ((2 * (m * m - 1)) / 3) * ((Math.sinh(D) - Math.sin(D)) / c1));
  };
  MG.skin = (f) => Math.sqrt((RHO * 1e-2) / (Math.PI * f * MU0)) * 1e3; // mm
  MG.fringe = (lg, k, a, G) => 1 + ((lg / k) / a) * Math.log((2 * G * k) / lg);
  if (typeof module !== 'undefined') { module.exports = MG; return; }
  window.MG = MG;

  const col = K.css, F = (px) => `700 ${px}px ${K.font}`, txt = (ctx, t, x, y, c, al, px) => { ctx.font = F(px || 20); ctx.fillStyle = c || col('--ink'); ctx.textAlign = al || 'left'; ctx.textBaseline = 'middle'; K.ctext(ctx, t, x, y); };
  const axes = (ctx, x0, y0, x1, y1, x2, y2) => { ctx.strokeStyle = col('--line'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x1, y0); ctx.lineTo(x2, y0); ctx.moveTo(x0, y1); ctx.lineTo(x0, y2); ctx.stroke(); };
  const path = (ctx, p, c, w, dash) => { ctx.strokeStyle = c; ctx.lineWidth = w || 3; ctx.setLineDash(dash || []); ctx.lineJoin = 'round'; ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.stroke(); ctx.setLineDash([]); };
  const dot = (ctx, x, y, c, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r || 8, 0, 7); ctx.fill(); };

  // ---------------- 1. saturation or loss ----------------
  const BS = 0.4, BLIM = 0.35, KFE = 24.7, BETA = 2.6, PLIM = 100;
  const bLoss = Math.pow(PLIM / 1000 / KFE, 1 / BETA);
  SIMS.mgbh = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 560,
    ctl: [{ id: 'b0', label: 'DC flux density B<sub>dc</sub>', min: 0, max: 0.3, step: 0.01, value: 0.22, fmt: (v) => (+v).toFixed(2) + ' T' }, { id: 'd', label: 'AC flux density ΔB (peak)', min: 0.01, max: 0.3, step: 0.01, value: 0.03, fmt: (v) => (+v).toFixed(2) + ' T' }],
    ro: [{ id: 'b', label: 'Peak B' }, { id: 'p', label: 'Core loss' }, { id: 'v', label: 'First limit reached', wide: 1 }],
    text: 'Ferrite at 200 kHz, B<sub>sat</sub> = 0.4 T. Limits: 0.35 T and 100 mW/cm³.',
    steps: [{ b0: 0.22, d: 0.03 }, { b0: 0, d: 0.12 }, { b0: 0.2, d: 0.2 }],
    draw({ ctx, cv, P, ro }) {
      const a = col('--accent'), s1 = col('--s1'), pk = P.b0 + P.d, pl = 1000 * KFE * Math.pow(P.d, BETA), us = pk / BLIM, ul = pl / PLIM;
      // B-H sketch
      const cx = 235, cy = cv.h / 2, sy = (cv.h / 2 - 40) / 0.45, sx = 62, Hof = (b) => Math.atanh(K.clamp(b / BS, -0.9985, 0.9985));
      axes(ctx, cx, cy, 14, 24, 456, cv.h - 16); txt(ctx, 'B', cx + 14, 26, col('--muted')); txt(ctx, 'H', 448, cy + 20, col('--muted'), 'right');
      for (const v of [BS, -BS]) path(ctx, [[14, cy - v * sy], [456, cy - v * sy]], col('--muted'), 1.6, [6, 6]);
      txt(ctx, 'B_{sat}', 24, cy - BS * sy + 18, col('--muted'));
      const an = K.lin(-0.998, 0.998, 200).map((q) => [cx + sx * Hof(q * BS), cy - q * BS * sy]); path(ctx, an, col('--off'), 3);
      const lp = K.lin(0, 2 * Math.PI, 160).map((t) => { const b = P.b0 + P.d * Math.sin(t); return [cx + sx * (Hof(b) - 0.9 * P.d * Math.cos(t)), cy - K.clamp(b, -0.43, 0.43) * sy]; });
      ctx.fillStyle = a + '30'; ctx.beginPath(); lp.forEach((q, i) => (i ? ctx.lineTo(...q) : ctx.moveTo(...q))); ctx.fill(); path(ctx, lp, a, 3.6);
      txt(ctx, 'loop area = loss per cycle', cx + 20, cv.h - 26, a);
      // limit map
      const x0 = 560, y0 = 36, w = cv.w - x0 - 16, h = cv.h - 104, o = K.plot(ctx, { x: x0, y: y0, w, h }, { xlim: [0, 0.3], ylim: [0, 0.4], xticks: [0, 0.1, 0.2, 0.3], yticks: [0, 0.1, 0.2, 0.3, 0.4], xlabel: 'ΔB (T)', ylabel: 'B dc (T)', ylabelOff: 52 });
      ctx.fillStyle = s1 + '22'; ctx.beginPath(); ctx.moveTo(o.X(0), o.Y(BLIM)); ctx.lineTo(o.X(0.3), o.Y(0.05)); ctx.lineTo(o.X(0.3), o.Y(0.4)); ctx.lineTo(o.X(0), o.Y(0.4)); ctx.fill();
      ctx.fillStyle = a + '22'; ctx.fillRect(o.X(bLoss), o.Y(0.4), o.X(0.3) - o.X(bLoss), h);
      path(ctx, [[o.X(0), o.Y(BLIM)], [o.X(0.3), o.Y(0.05)]], s1, 3); path(ctx, [[o.X(bLoss), o.Y(0)], [o.X(bLoss), o.Y(0.4)]], a, 3);
      txt(ctx, 'saturation', o.X(0.012), o.Y(0.38), s1); txt(ctx, 'loss', o.X(0.3) - 12, o.Y(0.025), a, 'right'); txt(ctx, 'usable', o.X(0.03), o.Y(0.1), col('--good'));
      dot(ctx, o.X(P.d), o.Y(P.b0), col('--ink'), 10);
      ro.b(pk.toFixed(2) + ' T', us > 1 ? 'warn' : 'good'); ro.p(pl.toFixed(pl < 10 ? 1 : 0) + ' mW/cm³', ul > 1 ? 'warn' : 'good');
      ro.v(us > ul ? 'saturation → K<sub>g</sub>' : 'core loss → K<sub>gfe</sub>'); return { lp, o, b0: P.b0, d: P.d, cx, cy, sy };
    },
    live: 4, over({ ctx, g, tau }) { // the working point runs around the loop once per switching period
      const n = g.lp.length - 1, i = Math.round(n * tau), q = g.lp[i]; path(ctx, [[g.cx, q[1]], q], col('--ink2'), 2, [5, 5]); dot(ctx, q[0], q[1], col('--ink'), 9); dot(ctx, g.cx, q[1], col('--muted'), 5);
    },
  });

  // ---------------- 2. air gap ----------------
  const GP = { n: 59, A: 1.09e-4, lm: 57.7e-3, mur: 2000 };
  MG.gap = function (lg) { const le = lg * 1e-3 + GP.lm / GP.mur; return { L: (MU0 * GP.n * GP.n * GP.A) / le, Isat: (BLIM * le) / (MU0 * GP.n), share: (lg * 1e-3) / le }; };
  SIMS.mggap = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 560,
    ctl: [{ id: 'g', label: 'Air gap ℓ<sub>g</sub>', min: 0, max: 1.5, step: 0.02, value: 0.44, fmt: (v) => (+v).toFixed(2) + ' mm' }, { id: 'I', label: 'Current', min: 0, max: 4, step: 0.05, value: 1.5, fmt: (v) => (+v).toFixed(2) + ' A' }],
    ro: [{ id: 'L', label: 'Inductance' }, { id: 's', label: 'Current at 0.35 T' }, { id: 'e', label: 'Energy at 0.35 T' }, { id: 'f', label: 'Energy in the gap' }],
    text: 'EE30 ferrite, 59 turns, µ<sub>r</sub> = 2000.',
    steps: [{ g: 0, I: 1.5 }, { g: 0.44, I: 1.5 }, { g: 1.2, I: 3 }],
    draw({ ctx, cv, P, ro }) {
      const q = MG.gap(P.g), a = col('--accent'), core = '#8a97a8', x0 = 30, W = 250, H = 330, y0 = (cv.h - H) / 2 - 10, t = 34, gp = Math.max(P.g ? 5 : 0, P.g * 22);
      ctx.fillStyle = core; ctx.fillRect(x0, y0, W, t); ctx.fillRect(x0, y0 + H - t, W, t); ctx.fillRect(x0, y0, t, H); ctx.fillRect(x0 + W - t, y0, t, H);
      const lx = x0 + W / 2 - t, yc = y0 + H / 2; ctx.fillRect(lx, y0, 2 * t, H); if (gp) { ctx.fillStyle = col('--paper'); ctx.fillRect(lx - 1, yc - gp / 2, 2 * t + 2, gp); }
      for (let r = 0; r < 7; r++) for (const s of [-1, 1]) dot(ctx, lx + t + s * (t + 24), y0 + 66 + (r * (H - 132)) / 6, '#c9803a', 11);
      if (gp) txt(ctx, 'ℓ_g', lx + t, yc - gp / 2 - 18, '#fff', 'center');
      const o = K.plot(ctx, { x: 380, y: 36, w: cv.w - 396, h: cv.h - 104 }, { xlim: [0, 4], ylim: [0, 0.5], xticks: [0, 1, 2, 3, 4], yticks: [0, 0.1, 0.2, 0.3, 0.4, 0.5], xlabel: 'current (A)', ylabel: 'flux density B (T)' });
      ctx.fillStyle = a + '18'; ctx.fillRect(o.X(0), o.Y(0.5), o.X(4) - o.X(0), o.Y(BLIM) - o.Y(0.5)); txt(ctx, 'saturation', o.X(4) - 10, o.Y(0.47), a, 'right');
      const curve = (g) => { const k = BLIM / MG.gap(g).Isat; return K.lin(0, 4, 300).map((i) => [o.X(i), o.Y(Math.min(k * i, BLIM + 0.04 * (1 - Math.exp(-Math.max(0, k * i - BLIM) / 0.04))))]); };
      if (P.g) path(ctx, curve(0), col('--off'), 3, [7, 6]); path(ctx, curve(P.g), col('--ink'), 4);
      const k = BLIM / q.Isat, sat = P.I > q.Isat, b = Math.min(k * P.I, BLIM + 0.04 * (1 - Math.exp(-Math.max(0, k * P.I - BLIM) / 0.04)));
      dot(ctx, o.X(P.I), o.Y(b), sat ? a : col('--good'), 10); if (P.g) txt(ctx, 'no gap', o.X(0.32), o.Y(0.3), col('--muted'));
      ro.L((q.L * 1e3).toFixed(q.L < 9.95e-3 ? 2 : 1) + ' mH'); ro.s(q.Isat.toFixed(2) + ' A', sat ? 'warn' : 'good'); ro.e((0.5e3 * q.L * q.Isat * q.Isat).toFixed(2) + ' mJ'); ro.f((100 * q.share).toFixed(0) + ' %'); return { o, k, I: P.I, lx, t, x0, y0, W, H };
    },
    live: 4, over({ ctx, g, tau }) { // current 0 → I → 0: B follows, and the flux in the core with it
      const i = g.I * 0.5 * (1 - Math.cos(2 * Math.PI * tau)), b = Math.min(g.k * i, BLIM + 0.04 * (1 - Math.exp(-Math.max(0, g.k * i - BLIM) / 0.04))), m = g.t / 2, c = g.x0 + g.W / 2, y1 = g.y0 + m, y2 = g.y0 + g.H - m;
      ctx.globalAlpha = Math.min(1, b / BLIM); for (const s of [-1, 1]) path(ctx, [[c + s * 9, y2], [c + s * 9, y1], [c + s * (g.W / 2 - m), y1], [c + s * (g.W / 2 - m), y2], [c + s * 9, y2]], col('--flow'), 5, [14, 9]); ctx.globalAlpha = 1;
      dot(ctx, g.o.X(i), g.o.Y(b), col('--ink'), 7);
    },
  });

  // ---------------- core bar chart on a log scale ----------------
  function bars(ctx, b, cores, val, need, pick, unit) {
    const v = cores.map(val), all = v.concat([need]), lo = Math.floor(Math.log10(Math.min(...all)) - 0.15), hi = Math.ceil(Math.log10(Math.max(...all)) + 0.02), Y = (q) => b.y + b.h * (1 - (Math.log10(q) - lo) / (hi - lo)), sl = b.w / cores.length;
    ctx.strokeStyle = col('--grid'); ctx.lineWidth = 1;
    for (let e = lo; e <= hi; e++) { ctx.beginPath(); ctx.moveTo(b.x, Y(10 ** e)); ctx.lineTo(b.x + b.w, Y(10 ** e)); ctx.stroke(); txt(ctx, String(+(10 ** e).toPrecision(1)), b.x - 10, Y(10 ** e), col('--muted'), 'right', 17); }
    cores.forEach((c, i) => { ctx.fillStyle = c === pick ? col('--accent') : v[i] >= need ? col('--accent') + '44' : col('--line'); ctx.fillRect(b.x + sl * (i + 0.17), Y(v[i]), sl * 0.66, b.y + b.h - Y(v[i])); txt(ctx, c[0], b.x + sl * (i + 0.5), b.y + b.h + 18, c === pick ? col('--accent') : col('--ink2'), 'center', 18); });
    path(ctx, [[b.x, Y(need)], [b.x + b.w, Y(need)]], col('--ink'), 2.6, [9, 6]); txt(ctx, 'required ' + need.toPrecision(2) + ' ' + unit, b.x + 8, Y(need) - 16, col('--ink'));
  }

  // ---------------- 3. Kg ----------------
  SIMS.mgkg = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 560,
    ctl: [{ id: 'L', label: 'Inductance L', min: 20, max: 1000, step: 10, value: 200, fmt: (v) => v + ' µH' }, { id: 'I', label: 'DC current (ripple ±10 %)', min: 1, max: 20, step: 0.5, value: 5, fmt: (v) => v + ' A' }, { id: 'B', label: 'B<sub>max</sub>', min: 0.1, max: 0.4, step: 0.01, value: 0.25, fmt: (v) => (+v).toFixed(2) + ' T' }, { id: 'P', label: 'Allowed copper loss', min: 0.2, max: 5, step: 0.1, value: 1, fmt: (v) => (+v).toFixed(1) + ' W' }],
    ro: [{ id: 'c', label: 'Smallest core' }, { id: 'n', label: 'Turns' }, { id: 'g', label: 'Air gap' }, { id: 'd', label: 'Wire diameter' }, { id: 'p', label: 'Copper loss' }, { id: 'b', label: 'Peak B' }],
    steps: [{ L: 200, I: 5, B: 0.25, P: 1 }, { L: 200, I: 10, B: 0.25, P: 1 }, { L: 200, I: 10, B: 0.35, P: 1 }],
    draw({ ctx, cv, P, ro }) {
      const q = MG.inductor({ L: P.L * 1e-6, I: P.I, rip: 0.1, B: P.B, P: P.P, Ku: 0.5 });
      txt(ctx, 'K_g of each core (cm⁵), log scale', 84, 16); bars(ctx, { x: 84, y: 40, w: cv.w - 96, h: cv.h - 84 }, MG.EE, MG.kg, q.need, q.c, 'cm⁵');
      if (!q.c) { ro.c('none here', 'warn'); ['n', 'g', 'd', 'p', 'b'].forEach((k) => ro[k]('–')); return; }
      ro.c(q.c[0], 'good'); ro.n(String(q.n)); ro.g(q.g.toFixed(2) + ' mm'); ro.d(q.d.toFixed(2) + ' mm'); ro.p(q.P.toFixed(2) + ' W'); ro.b(q.Bpk.toFixed(3) + ' T');
    },
  });

  // ---------------- 4. optimum flux swing ----------------
  const LAM = 62.5e-6, IT = 8, KU = 0.5, KF = 24.7;
  SIMS.mgopt = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 560,
    ctl: [{ id: 'n', label: 'Primary turns n<sub>1</sub>', min: 2, max: 15, step: 1, value: 5, fmt: (v) => v }, { id: 'b', label: 'Loss exponent β', min: 2, max: 3, step: 0.1, value: 2.6, fmt: (v) => (+v).toFixed(1) }],
    ro: [{ id: 'd', label: 'ΔB' }, { id: 't', label: 'Total loss' }, { id: 'f', label: 'Core loss' }, { id: 'c', label: 'Copper loss' }, { id: 'o', label: 'Optimum ΔB and n<sub>1</sub>', wide: 1 }],
    text: '2213 pot core, 200 kHz, λ<sub>1</sub> = 62.5 V·µs, I<sub>tot</sub> = 8 A.',
    steps: [{ n: 3, b: 2.6 }, { n: 12, b: 2.6 }, { n: 5, b: 2.6 }],
    draw({ ctx, cv, P, ro }) {
      const c = MG.POT[1], x = K.lin(0.02, 0.26, 240), a = col('--accent'), s = col('--s1'), k = col('--ink'), fe = (B) => MG.pfe(B, c, P.b, KF), cu = (B) => MG.pcu(B, c, LAM, IT, KU), B = (LAM * 1e4) / (2 * P.n * c[1]), Bo = MG.bopt(c, P.b, KF, LAM, IT, KU);
      const o = K.plot(ctx, { x: 74, y: 36, w: cv.w - 90, h: cv.h - 104 }, { xlim: [0, 0.26], ylim: [0, 1], xticks: [0, 0.05, 0.1, 0.15, 0.2, 0.25], yticks: [0, 0.25, 0.5, 0.75, 1], xlabel: 'peak ac flux density ΔB (T)', ylabel: 'loss (W)', legend: [['core', a], ['copper', s], ['total', k]],
        series: [{ x, y: x.map(fe), color: a, width: 3.4 }, { x, y: x.map(cu), color: s, width: 3.4 }, { x, y: x.map((v) => fe(v) + cu(v)), color: k, width: 4.4 }] });
      path(ctx, [[o.X(Bo), o.Y(0)], [o.X(Bo), o.Y(1)]], col('--good'), 2.4, [8, 6]); txt(ctx, 'optimum', o.X(Bo) + 10, o.Y(0.94), col('--good'));
      if (B < 0.26) { path(ctx, [[o.X(B), o.Y(0)], [o.X(B), o.Y(1)]], col('--muted'), 2); [[fe(B), a], [cu(B), s], [fe(B) + cu(B), k]].forEach(([v, q]) => { if (v <= 1) dot(ctx, o.X(B), o.Y(v), q, 8); }); }
      const T = fe(B) + cu(B), To = fe(Bo) + cu(Bo); ro.d(B.toFixed(3) + ' T'); ro.f(fe(B).toFixed(3) + ' W'); ro.c(cu(B).toFixed(3) + ' W'); ro.t(T.toFixed(3) + ' W', T < 1.1 * To ? 'good' : 'warn'); ro.o(Bo.toFixed(3) + ' T, ' + ((LAM * 1e4) / (2 * Bo * c[1])).toFixed(1) + ' turns');
    },
  });

  // ---------------- 5. Kgfe ----------------
  SIMS.mgkgfe = (host, cfg) => K.lab(host, {
    side: 440, h: cfg.h || 560,
    ctl: [{ id: 'l', label: 'Volt-seconds λ<sub>1</sub>', min: 20, max: 200, step: 2.5, value: 62.5, fmt: (v) => v + ' V·µs' }, { id: 'I', label: 'Total rms current I<sub>tot</sub>', min: 2, max: 20, step: 0.5, value: 8, fmt: (v) => v + ' A' }, { id: 'P', label: 'Allowed total loss', min: 0.1, max: 2, step: 0.05, value: 0.25, fmt: (v) => (+v).toFixed(2) + ' W' }, { id: 'k', label: 'K<sub>fe</sub>, W/(T<sup>β</sup>cm³)', min: 5, max: 100, step: 0.1, value: 24.7, fmt: (v) => (+v).toFixed(1) }],
    ro: [{ id: 'c', label: 'Smallest core' }, { id: 'd', label: 'Optimum ΔB' }, { id: 'n', label: 'Turns n<sub>1</sub>' }, { id: 'p', label: 'Loss at optimum' }],
    steps: [{ l: 62.5, I: 8, P: 0.25, k: 24.7 }, { l: 125, I: 8, P: 0.25, k: 24.7 }, { l: 125, I: 8, P: 0.5, k: 24.7 }],
    draw({ ctx, cv, P, ro }) {
      const b = 2.6, lam = P.l * 1e-6, need = MG.kgfeNeed(b, P.k, lam, P.I, KU, P.P), c = MG.POT.find((q) => MG.kgfe(q, b) >= need);
      txt(ctx, 'K_{gfe} of each pot core, β = 2.6, log scale', 84, 16); bars(ctx, { x: 84, y: 40, w: cv.w - 96, h: cv.h - 84 }, MG.POT, (q) => MG.kgfe(q, b), need, c, '');
      if (!c) { ro.c('none here', 'warn'); ['d', 'n', 'p'].forEach((k) => ro[k]('–')); return; }
      const B = MG.bopt(c, b, P.k, lam, P.I, KU); ro.c(c[0], 'good'); ro.d(B.toFixed(3) + ' T', B > 0.35 ? 'warn' : ''); ro.n(((lam * 1e4) / (2 * B * c[1])).toFixed(1)); ro.p((MG.pfe(B, c, b, P.k) + MG.pcu(B, c, lam, P.I, KU)).toFixed(2) + ' W');
    },
  });

  // ---------------- 6. PWM excitation ----------------
  SIMS.mgigse = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 560,
    ctl: [{ id: 'D', label: 'Duty ratio D', min: 0.05, max: 0.95, step: 0.01, value: 0.5, fmt: (v) => (+v).toFixed(2) }, { id: 'a', label: 'Frequency exponent α', min: 1.1, max: 1.9, step: 0.05, value: 1.5, fmt: (v) => (+v).toFixed(2) }],
    ro: [{ id: 'm', label: 'Loss, relative to D = 0.5' }, { id: 'f', label: 'Fast edge acts like' }],
    text: 'Same ΔB and same f<sub>s</sub>: a sine-wave formula would give no change.',
    steps: [{ D: 0.5, a: 1.5 }, { D: 0.2, a: 1.5 }, { D: 0.08, a: 1.5 }],
    draw({ ctx, cv, P, ro }) {
      const a = col('--accent'), D = P.D, r = D / (1 - D), k = 1 / Math.max(1, r), w = 480;
      const g = K.stack(ctx, { x: 60, y: 14, w: w - 70, h: cv.h - 74 }, { xlim: [0, 2], fs: 20, xticks: [[0, '0'], [1, 'T'], [2, '2T']], rows: [
        { lab: 'v', ylim: [-1.15, 1.15], color: col('--s1'), s: [{ x: [0, 0, D, D, 1, 1, 1 + D, 1 + D, 2], y: [0, k, k, -r * k, -r * k, k, k, -r * k, -r * k], color: col('--s1'), width: 3 }] },
        { lab: 'B', h: 1.5, ylim: [-1.2, 1.2], color: a, s: [{ x: [0, D, 1, 1 + D, 2], y: [-1, 1, -1, 1, -1], color: a, width: 4 }] }] });
      const x = K.lin(0.05, 0.95, 181), o = K.plot(ctx, { x: w + 60, y: 36, w: cv.w - w - 76, h: cv.h - 104 }, { xlim: [0, 1], ylim: [0, 4], xticks: [0, 0.25, 0.5, 0.75, 1], yticks: [0, 1, 2, 3, 4], xlabel: 'duty ratio D', title: 'Core loss / loss at D = 0.5', series: [{ x, y: x.map((d) => MG.igse(d, P.a)), color: a, width: 4 }] });
      dot(ctx, o.X(D), o.Y(MG.igse(D, P.a)), a, 10); ro.m(MG.igse(D, P.a).toFixed(2) + ' ×'); ro.f((1 / (2 * Math.min(D, 1 - D))).toFixed(1) + ' f<sub>s</sub>'); return g;
    },
    live: 6, over({ ctx, g, tau }) { K.cursor(ctx, g, 2 * tau); },
  });

  // ---------------- 7. Dowell ----------------
  SIMS.mgdowell = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 560,
    ctl: [{ id: 'f', label: 'Frequency', min: 20, max: 1000, step: 10, value: 100, fmt: (v) => v + ' kHz' }, { id: 'h', label: 'Foil thickness h', min: 0.02, max: 1, step: 0.01, value: 0.2, fmt: (v) => (+v).toFixed(2) + ' mm' }, { id: 'm', label: 'Layers m', type: 'seg', options: [[1, '1'], [2, '2'], [4, '4'], [8, '8']], value: 4 }],
    ro: [{ id: 'd', label: 'Skin depth δ' }, { id: 'x', label: 'h / δ' }, { id: 'r', label: 'R<sub>ac</sub> / R<sub>dc</sub>' }, { id: 'o', label: 'Best thickness' }],
    steps: [{ f: 100, h: 0.2, m: 4 }, { f: 100, h: 0.4, m: 4 }, { f: 100, h: 0.4, m: 2 }],
    draw({ ctx, cv, P, ro }) {
      const d = MG.skin(P.f * 1e3), X = P.h / d, g = (D, m) => MG.dowell(D, m) / D, lx = K.lin(-1, 1, 260), a = col('--accent'), L10 = Math.log10;
      const o = K.plot(ctx, { x: 84, y: 40, w: cv.w - 150, h: cv.h - 108 }, { xlim: [-1, 1], ylim: [-0.3, 2], xticks: [[-1, '0.1'], [L10(0.2), '0.2'], [L10(0.5), '0.5'], [0, '1'], [L10(2), '2'], [L10(5), '5'], [1, '10']], yticks: [[L10(0.5), '0.5'], [0, '1'], [L10(2), '2'], [L10(5), '5'], [1, '10'], [L10(50), '50'], [2, '100']], xlabel: 'thickness / skin depth, h/δ', title: 'AC resistance, relative to the DC value of a foil with h = δ',
        series: [1, 2, 4, 8].map((m) => ({ x: lx, y: lx.map((v) => L10(g(10 ** v, m))), color: m === P.m ? a : col('--off'), width: m === P.m ? 4.6 : 2.6 })) });
      for (const m of [1, 2, 4, 8]) txt(ctx, 'm = ' + m, o.X(1) + 8, o.Y(Math.min(1.97, L10(g(10, m)))), m === P.m ? a : col('--muted'), 'left', 18);
      let bx = 0, bv = 1e9; for (let v = -1; v <= 1; v += 0.004) { const q = g(10 ** v, P.m); if (q < bv) { bv = q; bx = 10 ** v; } }
      dot(ctx, o.X(L10(bx)), o.Y(L10(bv)), col('--good'), 8); if (X >= 0.1 && X <= 10) dot(ctx, o.X(L10(X)), o.Y(L10(g(X, P.m))), a, 11);
      const Fr = MG.dowell(X, P.m); ro.d(d.toFixed(3) + ' mm'); ro.x(X.toFixed(2)); ro.r(Fr.toFixed(2), Fr > 2 ? 'warn' : 'good'); ro.o((bx * d).toFixed(2) + ' mm');
    },
  });

  // ---------------- 8. fringing ----------------
  SIMS.mgfr = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 560,
    ctl: [{ id: 'g', label: 'Total gap', min: 0.2, max: 4, step: 0.1, value: 2, fmt: (v) => (+v).toFixed(1) + ' mm' }, { id: 'k', label: 'Gap sections', type: 'seg', options: [1, 2, 3, 4, 5, 6].map((v) => [v, String(v)]), value: 1 }],
    ro: [{ id: 'F', label: 'Fringing factor F' }, { id: 'l', label: 'L above the simple formula' }, { id: 's', label: 'Gap per section' }, { id: 'd', label: 'Keep-out (about 1 gap)' }],
    text: 'Centre leg 15 mm wide, window 30 mm high.',
    steps: [{ g: 2, k: 1 }, { g: 2, k: 4 }],
    draw({ ctx, cv, P, ro }) {
      const s = P.g / P.k, a = col('--accent'), core = '#8a97a8', H = cv.h - 120, y0 = 60, sc = H / 30, xl = 330, lw = 15 * sc * 0.62;
      ctx.fillStyle = core; ctx.fillRect(20, y0 - 40, xl + lw - 20, 40); ctx.fillRect(20, y0 + H, xl + lw - 20, 40); ctx.fillRect(20, y0, 40, H);
      const gp = s * sc, seg = (H - gp * P.k) / (P.k + 1), gs = []; let y = y0;
      for (let i = 0; i <= P.k; i++) { ctx.fillStyle = core; ctx.fillRect(xl, y, lw, seg); y += seg; if (i < P.k) { gs.push(y + gp / 2); y += gp; } }
      for (let r = 0; r < 10; r++) for (let c = 0; c < 6; c++) { const px = xl - 26 - c * 38, py = y0 + 22 + (r * (H - 44)) / 9; let h = 0; for (const q of gs) h = Math.max(h, gp / Math.max(8, Math.hypot(xl - px, q - py))); dot(ctx, px, py, '#e6c9a8', 12); if (h > 0.25) { ctx.globalAlpha = Math.min(1, h); dot(ctx, px, py, a, 12); ctx.globalAlpha = 1; } }
      for (const q of gs) for (let m = 1; m <= 3; m++) { const R = gp * (0.5 + 0.55 * m); ctx.globalAlpha = 1.1 - 0.28 * m; ctx.strokeStyle = a; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(xl, q, R * 0.8, R, 0, Math.PI / 2, (3 * Math.PI) / 2); ctx.stroke(); ctx.globalAlpha = 1; }
      const n = 6, f = K.lin(1, n, n).map((k) => MG.fringe(P.g, k, 15, 30)), x0 = xl + lw + 90, w = cv.w - x0 - 12, ym = Math.max(1.6, Math.ceil(f[0] * 5) / 5), hh = cv.h - 130, Y = (v) => 60 + hh * (1 - (v - 1) / (ym - 1));
      txt(ctx, 'F against the number of gap sections', x0 - 46, 22); for (let v = 1; v <= ym + 0.01; v += 0.2) { path(ctx, [[x0, Y(v)], [x0 + w, Y(v)]], col('--grid'), 1); txt(ctx, v.toFixed(1), x0 - 8, Y(v), col('--muted'), 'right', 17); }
      f.forEach((v, i) => { const sl = w / n; ctx.fillStyle = i + 1 === P.k ? a : col('--line'); ctx.fillRect(x0 + sl * (i + 0.18), Y(v), sl * 0.64, Y(1) - Y(v)); txt(ctx, String(i + 1), x0 + sl * (i + 0.5), Y(1) + 20, col('--ink2'), 'center', 18); });
      const v = f[P.k - 1]; ro.F(v.toFixed(2), v > 1.2 ? 'warn' : 'good'); ro.l('+' + ((v - 1) * 100).toFixed(0) + ' %'); ro.s(s.toFixed(2) + ' mm'); ro.d(s.toFixed(1) + ' mm');
    },
  });
})();
