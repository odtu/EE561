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

  // ---------------- equations of the full deck ----------------
  // complex Bessel functions J0, J1 by power series, z = [re, im]
  const cm = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], cd = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  MG.bes = function (n, z) { const q = cm(z, z).map((v) => -v / 4); let t = n ? [z[0] / 2, z[1] / 2] : [1, 0], s = t.slice(); for (let k = 1; k < 90; k++) { t = cm(t, q).map((v) => v / (k * (k + n))); s[0] += t[0]; s[1] += t[1]; } return s; };
  // round wire alone, x = radius / skin depth: Rac/Rdc, and |J(r)| / |J(surface)| at r = u·radius
  MG.round = function (x) { if (x < 0.02) return 1; const z = [x, -x], g = cd(MG.bes(0, z), MG.bes(1, z)); return cm(z, g)[0] / 2; };
  MG.roundJ = (u, x) => { const a = MG.bes(0, [u * x, -u * x]), b = MG.bes(0, [x, -x]); return Math.hypot(...a) / Math.hypot(...b); };
  // flat strip alone, x = thickness / skin depth: field on both faces, so each half is one Dowell layer
  MG.strip = (x) => MG.dowell(x / 2, 1);
  MG.stripJ = (u, x) => { const c = (v) => Math.cosh(2 * v) + Math.cos(2 * v); return Math.sqrt(c((u * x) / 2) / c(x / 2)); }; // u = −1..1 across the thickness
  /* stacked winding of a 1:1 transformer: seq = 'PPPPSSSS', h layer thickness, hi insulation between P and S, b breadth, mlt (all m), n turns per winding.
     The mmf is found from Ampère's law, the leakage inductance from the stored energy ½ L I² = ∫ ½ µ0 H² dV. */
  MG.leak = function (seq, q) {
    const L = seq.length / 2, st = 1 / L, seg = []; let x = 0, F = 0, W = 0, nc = 0, m = 0, best = 0;
    for (let i = 0; i < seq.length; i++) {
      if (i && seq[i] !== seq[i - 1]) { seg.push({ k: 'i', x0: x, x1: x + q.hi, f0: F, f1: F }); W += F * F * q.hi; x += q.hi; nc++; }
      const F1 = F + (seq[i] === 'P' ? st : -st); seg.push({ k: seq[i], x0: x, x1: x + q.h, f0: F, f1: F1 }); W += (q.h * (F * F + F * F1 + F1 * F1)) / 3; x += q.h; F = F1;
      best = Math.max(best, Math.abs(F));
    }
    m = Math.round(best * L); // layers between zero field and the highest field
    return { seg, w: x, Fmax: best, m, L: (MU0 * q.n * q.n * q.mlt * W) / q.b, C: (nc * 8.854e-12 * q.er * q.mlt * q.b) / q.hi, nc };
  };
  // window of possible turns of an inductor: saturation gives the lowest n, copper loss the highest
  MG.window = function (c, q) { const Im = q.I * (1 + q.rip), Ir2 = q.I * q.I * (1 + (q.rip * q.rip) / 3), rho = q.rho || RHO; return { lo: (q.L * Im * 1e4) / (q.B * c[1]), hi: Math.sqrt((q.P * q.Ku * c[2]) / (rho * c[3] * Ir2)), pcu: (n) => (rho * n * n * c[3] * Ir2) / (q.Ku * c[2]), b: (n) => (q.L * Im * 1e4) / (n * c[1]) }; };
  // iGSE: loss of a waveform divided by the loss of a sine with the same peak and frequency. Pieces: [duration/T, ΔB/(2·peak)]
  const ICOS = (a) => { let s = 0; const N = 2000; for (let i = 0; i < N; i++) s += Math.pow(Math.abs(Math.cos((2 * Math.PI * (i + 0.5)) / N)), a); return (s * 2 * Math.PI) / N; };
  MG.igk = (a) => Math.pow(2 * Math.PI, a - 1) * ICOS(a);
  MG.rel = (pc, a) => pc.reduce((s, [t, d]) => s + (d ? Math.pow(Math.abs(2 * d), a) * Math.pow(t, 1 - a) : 0), 0) / MG.igk(a);
  MG.wave = (k, D, a) => (k === 'sin' ? 1 : MG.rel(k === 'tri' ? [[D, 1], [1 - D, 1]] : [[D, 1], [0.5 - D, 0], [D, 1], [0.5 - D, 0]], a));
  // full bridge of Erickson 12.3.2, transformer data
  MG.FB = { lam: 800e-6, I: 14.4, Ku: 0.25, K: 7.6, b: 2.6 };
  MG.fb = function (c, n) { const q = MG.FB, B = (q.lam * 1e4) / (2 * n * c[1]); return { B, fe: MG.pfe(B, c, q.b, q.K), cu: MG.pcu(B, c, q.lam, q.I, q.Ku) }; };
  // square-wave current in one foil turn: copper loss over the loss of the same RMS current at DC (odd harmonics to 49)
  MG.sq = function (h, f, two) { let s = 0, w = 0; for (let n = 1; n < 50; n += 2) { const a = 8 / (Math.PI * Math.PI * n * n), x = h / MG.skin(n * f); s += a * (two ? MG.strip(x) : MG.dowell(x, 1)); w += a; } return s / w; };
  // Ćuk secondary: one turn, 20 A RMS, foil breadth b mm
  MG.sec = (h, two, b) => ((400 * RHO * 4.42) / ((b / 10) * (h / 10))) * MG.sq(h, 2e5, two);
  // pot core dd/hh in mm: outer surface, and McLyman's natural-convection estimate
  MG.surf = (name) => { const d = +name.slice(0, 2) / 10, h = +name.slice(2) / 10; return Math.PI * d * h + (Math.PI * d * d) / 2; };
  MG.rise = (P, A) => 450 * Math.pow(P / A, 0.826);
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
    ctl: [{ id: 'L', label: 'Inductance L', min: 20, max: 1000, step: 10, value: 200, fmt: (v) => v + ' µH' }, { id: 'I', label: 'DC current (ripple ±10 %)', min: 1, max: 20, step: 0.5, value: 5, fmt: (v) => v + ' A' }, { id: 'B', label: 'B<sub>max</sub>', min: 0.1, max: 0.4, step: 0.01, value: 0.25, fmt: (v) => (+v).toFixed(2) + ' T' }, { id: 'P', label: 'Allowed copper loss', min: 0.2, max: 5, step: 0.1, value: 1, fmt: (v) => (+v).toFixed(1) + ' W' }].concat(cfg.hot ? [{ id: 't', label: 'Copper temperature', type: 'seg', options: [[25, '25 °C'], [100, '100 °C']], value: 25 }] : []),
    ro: [{ id: 'c', label: 'Smallest core' }, { id: 'n', label: 'Turns' }, { id: 'g', label: 'Air gap' }, { id: 'd', label: 'Wire diameter' }, { id: 'p', label: 'Copper loss' }, { id: 'b', label: 'Peak B' }],
    steps: cfg.steps || [{ L: 200, I: 5, B: 0.25, P: 1 }, { L: 200, I: 10, B: 0.25, P: 1 }, { L: 200, I: 10, B: 0.35, P: 1 }],
    draw({ ctx, cv, P, ro }) {
      const q = MG.inductor({ L: P.L * 1e-6, I: P.I, rip: 0.1, B: P.B, P: P.P, Ku: 0.5, rho: P.t === 100 ? 2.3e-6 : RHO });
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
      path(ctx, [[o.X(Bo), o.Y(0)], [o.X(Bo), o.Y(1)]], col('--good'), 2.4, [8, 6]); txt(ctx, 'optimum', o.X(Bo) - 10, o.Y(0.94), col('--good'), 'right');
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

  // =====================================================================  full deck: circuits and mode explorers
  const CIRCS = window.CIRCS, MODES = window.MODES, H90 = (o) => Object.assign({ rot: 90, len: 110 }, o), HL = (o) => Object.assign({ rot: -90, len: 110 }, o);
  CIRCS.mgfly = {
    title: 'CCM flyback converter with its transformer model', vb: '-20 30 800 420',
    parts: [['V', 'V_g', 70, 240, { side: 'left', dx: 2, val: '200 V' }], ['L', 'L_M', 215, 170, { side: 'left' }], ['xf', 'T', 350, 170, { gap: 64, len: 120, lab: '59 : 9', dot: ['a', 'b'] }], ['sw', 'Q_1', 318, 340],
      ['d', 'D_1', 480, 80, H90()], ['C', 'C', 600, 170], ['R', 'R', 700, 170, { val: '4 Ω' }]],
    wires: [['V_g.a', [70, 80], [318, 80], 'Tp.a'], [[215, 80], 'L_M.a'], ['L_M.b', [215, 260], [318, 260]], ['Tp.b', 'Q_1.a'], ['V_g.b', [70, 420], [318, 420], 'Q_1.b'], ['Ts.a', [382, 80], 'D_1.b'], ['D_1.a', [700, 80], 'R.a'], [[600, 80], 'C.a'], ['Ts.b', [382, 260], [700, 260], 'R.b'], ['C.b', [600, 260]]],
    dots: [[215, 80], [318, 260], [600, 80], [600, 260]], labels: [[742, 86, '20 V', { cls: 'lbl' }]],
    states: {
      on: { on: ['Q_1'], flow: [['V_g', [70, 80], [215, 80], 'L_M', [215, 260], [318, 260], 'Q_1', [318, 420], [70, 420], 'V_g.b'], { p: ['C', [600, 80], [700, 80], 'R', [700, 260], [600, 260], 'C.b'], c: 2 }], txt: [[262, 140, '+', {}], [262, 176, '200 V', {}], [262, 214, '−', {}]] },
      off: { flow: [['L_M', [215, 260], [318, 260], 'Tp', [318, 80], [215, 80], 'L_M.a'], { p: ['Ts', [382, 80], 'D_1', [700, 80], 'R', [700, 260], [382, 260], 'Ts.b'], c: 2 }], txt: [[262, 140, '−', {}], [262, 176, '133 V', {}], [262, 214, '+', {}]] },
    },
  };
  MODES.mgfly = { c: 'mgfly',
    waves() {
      const a = col('--accent'), s = col('--s1'), f = col('--flow');
      return { left: 130, labx: 72, xlim: [0, 1], xticks: [[0, '0'], [0.4, 'DT_s'], [1, 'T_s']], rows: [
        { lab: 'v_M', ylim: [-170, 240], yticks: [[200, '200 V'], [-133, '−133 V']], color: s, s: [{ x: [0, 0.4, 0.4, 1], y: [200, 200, -400 / 3, -400 / 3], color: s }], fill: [{ x: [0, 0.4], y: [200, 200], color: s + '30' }, { x: [0.4, 1], y: [-400 / 3, -400 / 3], color: s + '30' }] },
        { lab: 'i_M', ylim: [0, 1.7], yticks: [[1, '1.0 A', 1], [1.5, '1.5 A', 1]], color: f, s: [{ x: [0, 0.4, 1], y: [1, 1.5, 1], color: f }] },
        { lab: 'i_D', ylim: [0, 11.5], yticks: [[0, '0'], [10, '10 A', 1]], s: [{ x: [0, 0.4, 0.4, 1], y: [0, 0, 10, 20 / 3], color: s }] },
        { lab: 'B', h: 1.2, ylim: [0, 0.46], yticks: [[0.166, '0.17 T', 1], [0.249, '0.25 T', 1], [0.4, 'B_{sat}', 1]], color: a, s: [{ x: [0, 0.4, 1], y: [0.1659, 0.2488, 0.1659], color: a, width: 3.6 }] }] };
    },
    modes: [{ st: 'on', x0: 0, x1: 0.4, t: 'Q<sub>1</sub> on: the core is charged', n: 'Q₁ on', eq: 'v<sub>M</sub> = V<sub>g</sub>', cap: 'i<sub>M</sub> rises from 1.0 to 1.5 A. The secondary diode blocks.' }, { st: 'off', x0: 0.4, x1: 1, t: 'Q<sub>1</sub> off: the gap energy goes to the load', n: 'Q₁ off', eq: 'v<sub>M</sub> = −V n<sub>1</sub>/n<sub>2</sub>', cap: 'i<sub>M</sub> flows through the transformer. The diode takes i<sub>M</sub> · n<sub>1</sub>/n<sub>2</sub>.' }],
  };
  CIRCS.mgcuk = {
    title: 'Isolated Ćuk converter', vb: '-30 30 1040 420',
    parts: [['V', 'V_g', 60, 240, { side: 'left', dx: 2, val: '25 V' }], ['L', 'L_1', 160, 80, HL()], ['sw', 'Q_1', 250, 240], ['C', 'C_1', 345, 80, HL({ len: 100 })], ['xf', 'T', 470, 240, { gap: 64, len: 120, lab: '5 : 1', dot: ['a', 'b'] }], ['C', 'C_2', 595, 80, HL({ len: 100 })],
      ['d', 'D_1', 690, 240], ['L', 'L_2', 785, 80, HL()], ['C', 'C', 870, 240], ['R', 'R', 950, 240]],
    wires: [['V_g.a', [60, 80], 'L_1.a'], ['L_1.b', 'C_1.a'], [[250, 80], 'Q_1.a'], ['C_1.b', [438, 80], 'Tp.a'], ['Tp.b', [438, 400], [60, 400], 'V_g.b'], ['Q_1.b', [250, 400]], ['Ts.a', [502, 80], 'C_2.a'], ['C_2.b', 'L_2.a'], [[690, 80], 'D_1.a'], ['D_1.b', [690, 400]], ['L_2.b', [950, 80], 'R.a'], [[870, 80], 'C.a'], ['C.b', [870, 400]], ['Ts.b', [502, 400], [950, 400], 'R.b']],
    dots: [[250, 80], [250, 400], [690, 80], [690, 400], [870, 80], [870, 400]], labels: [[345, 126, '+ 25 V −', { cls: 'lbl sm' }], [595, 126, '− 5 V +', { cls: 'lbl sm' }], [962, 62, '5 V, 20 A', { cls: 'lbl', an: 'middle' }]],
    states: {
      on: { on: ['Q_1'], flow: [[[60, 400], 'V_g', [60, 80], 'L_1', [250, 80]], { p: [[250, 400], [60, 400]] }, { p: ['C_1', [250, 80], 'Q_1', [250, 400], [438, 400], 'Tp', [438, 80], 'C_1.b'], c: 3 }, { p: ['Ts', [502, 80], 'C_2', [690, 80], 'L_2', [950, 80], 'R', [950, 400], [502, 400], 'Ts.b'], c: 2 }], txt: [[304, 282, '8 A', {}], [424, 304, '+', { an: 'end' }], [426, 246, '25 V', { an: 'end' }], [424, 190, '−', { an: 'end' }]] },
      off: { flow: [['V_g', [60, 80], 'L_1', 'C_1', [438, 80], 'Tp', [438, 400], [60, 400], 'V_g.b'], { p: ['D_1', [690, 80], 'C_2', [502, 80], 'Ts', [502, 400], [690, 400], 'D_1.b'], c: 2 }, { p: [[690, 80], 'L_2', [950, 80], 'R', [950, 400], [690, 400]], c: 3 }], txt: [[655, 246, '40 A', {}], [424, 304, '−', { an: 'end' }], [426, 246, '25 V', { an: 'end' }], [424, 190, '+', { an: 'end' }]] },
    },
  };
  MODES.mgcuk = { c: 'mgcuk',
    waves() {
      const a = col('--accent'), s = col('--s1'), g = col('--s3'), sq = (v) => ({ x: [0, 0.5, 0.5, 1], y: [v, v, -v, -v] }), B = 62.5e-2 / (2 * 5 * 0.635);
      return { left: 130, labx: 72, xlim: [0, 1], xticks: [[0, '0'], [0.5, 'DT_s'], [1, 'T_s']], rows: [
        { lab: 'v_1', h: 1.3, ylim: [-32, 32], yticks: [[25, '25 V'], [-25, '−25 V']], color: s, s: [Object.assign(sq(25), { color: s })], fill: { x: [0, 0.5], y: [25, 25], color: s + '44' } },
        { lab: 'i_1', ylim: [-5.2, 5.2], yticks: [[4, '4 A'], [-4, '−4 A']], color: g, s: [Object.assign(sq(4), { color: g })] },
        { lab: 'i_2', ylim: [-26, 26], yticks: [[20, '20 A'], [-20, '−20 A']], color: s, s: [Object.assign(sq(20), { color: s })] },
        { lab: 'B', h: 1.3, ylim: [-0.13, 0.13], yticks: [[B, '0.098 T', 1], [-B, '−0.098 T', 1]], color: a, s: [{ x: [0, 0.5, 1], y: [-B, B, -B], color: a, width: 3.6 }] }] };
    },
    modes: [{ st: 'on', x0: 0, x1: 0.5, t: 'Q<sub>1</sub> on: C<sub>1</sub> drives the primary', n: 'Q₁ on', eq: 'v<sub>1</sub> = V<sub>C1</sub> = 25 V', cap: 'The shaded area is λ<sub>1</sub> = 25 V · 2.5 µs = 62.5 V·µs. B rises by 2ΔB.' }, { st: 'off', x0: 0.5, x1: 1, t: 'Q<sub>1</sub> off: the input current flows in the primary', n: 'Q₁ off', eq: 'v<sub>1</sub> = −5 V<sub>C2</sub> = −25 V', cap: 'The same area with the other sign. B returns, no DC flux.' }],
  };

  // ---------------- shared drawing: an EE core in cross-section with flux ----------------
  const CORE = '#8a97a8', COP = '#c9803a';
  function eeCore(ctx, x0, y0, W, H, gap, cols) {
    const t = W * 0.135, lx = x0 + W / 2 - t; ctx.fillStyle = CORE; ctx.fillRect(x0, y0, W, t); ctx.fillRect(x0, y0 + H - t, W, t); ctx.fillRect(x0, y0, t, H); ctx.fillRect(x0 + W - t, y0, t, H); ctx.fillRect(lx, y0, 2 * t, H);
    if (gap) { ctx.fillStyle = col('--paper'); ctx.fillRect(lx - 1, y0 + H / 2 - gap / 2, 2 * t + 2, gap); }
    (cols || []).forEach((c, j) => { for (let r = 0; r < 7; r++) for (const s of [-1, 1]) dot(ctx, x0 + W / 2 + s * (t + 18 + j * 26), y0 + t + 26 + (r * (H - 2 * t - 52)) / 6, c, 10); });
    return { t, c: x0 + W / 2, x0, y0, W, H };
  }
  function eeFlux(ctx, g, b, off) { // b −1..1: strength and direction
    const m = g.t / 2, y1 = g.y0 + m, y2 = g.y0 + g.H - m; ctx.save(); ctx.globalAlpha = Math.min(1, Math.abs(b)); ctx.lineDashOffset = -off * Math.sign(b);
    for (const s of [-1, 1]) path(ctx, [[g.c + s * 11, y2], [g.c + s * 11, y1], [g.c + s * (g.W / 2 - m), y1], [g.c + s * (g.W / 2 - m), y2], [g.c + s * 11, y2]], col('--flow'), 6, [14, 9]); ctx.restore();
  }

  // ---------------- current sets the flux, or volt-seconds do ----------------
  SIMS.mgjobs = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 640,
    ctl: [{ id: 'k', label: 'Component', type: 'seg', options: [['L', 'Inductor'], ['T', 'Transformer']], value: 'L' }, { id: 'p', label: 'Load', min: 20, max: 100, step: 5, value: 100, fmt: (v) => v + ' %' }, { id: 'f', label: 'Frequency, relative to nominal', min: 0.5, max: 2, step: 0.05, value: 1, fmt: (v) => (+v).toFixed(2) + ' ×' }],
    ro: [{ id: 'd', label: 'B<sub>dc</sub>' }, { id: 'a', label: 'ΔB (peak AC)' }, { id: 'w', label: 'B is set by', wide: 1 }],
    text: 'Inductor: buck 40 V to 20 V, 5 A, 200 µH, 50 kHz, EE40, 35 turns. Transformer: 25 V to 5 V, 20 A, 200 kHz, 2213 pot core, 5 : 1 turns.',
    steps: [{ k: 'L', p: 100, f: 1 }, { k: 'L', p: 50, f: 1 }, { k: 'T', p: 100, f: 1 }, { k: 'T', p: 50, f: 1 }, { k: 'T', p: 50, f: 0.5 }],
    draw({ ctx, cv, P, ro }) {
      const L = P.k === 'L', a = col('--accent'), s = col('--s1'), f = col('--flow'), q = P.p / 100, T = 1 / P.f;
      const core = eeCore(ctx, 10, cv.h / 2 - 190, 300, 380, L ? 16 : 0, L ? [COP, COP] : [COP, s]);
      txt(ctx, L ? 'gap: stores the energy' : 'no gap: energy passes through', 160, cv.h / 2 + 222, col('--muted'), 'center', 19);
      const sq = (v, w) => ({ x: [0, 0.5, 0.5, 1, 1, 1.5, 1.5, 2], y: [v, v, w, w, v, v, w, w] });
      let rows, B0, dB;
      if (L) {
        const I = 5 * q, di = 0.5 * T, kb = (200e-6 * 1e4) / (35 * 1.27); B0 = kb * I; dB = kb * di; const tr = (m, d) => ({ x: [0, 0.5, 1, 1.5, 2], y: [m - d, m + d, m - d, m + d, m - d] });
        rows = [{ lab: 'v_L', ylim: [-30, 30], yticks: [[20, '20 V'], [-20, '−20 V']], color: s, s: [Object.assign(sq(20, -20), { color: s })] }, { lab: 'i_L', ylim: [0, 6.6], yticks: [[0, '0'], [2.5, '2.5 A', 1], [5, '5 A', 1]], color: COP, s: [Object.assign(tr(I, di), { color: COP, width: 3.4 })] },
          { lab: 'B', h: 1.4, ylim: [-0.14, 0.44], yticks: [[0, '0'], [0.1, '0.1 T'], [0.2, '0.2 T'], [0.4, 'B_{sat}', 1]], color: a, s: [Object.assign(tr(B0, dB), { color: a, width: 4 })] }];
      } else {
        const lam = 62.5e-6 * T; B0 = 0; dB = (lam * 1e4) / (2 * 5 * 0.635);
        rows = [{ lab: 'v_1', ylim: [-37, 37], yticks: [[25, '25 V'], [-25, '−25 V']], color: s, s: [Object.assign(sq(25, -25), { color: s })], fill: { x: [0, 0.5], y: [25, 25], color: s + '40' } }, { lab: 'i_1', ylim: [-5.5, 5.5], yticks: [[4, '4 A', 1], [-4, '−4 A', 1]], color: COP, s: [Object.assign(sq(4 * q, -4 * q), { color: COP, width: 3.4 })] },
          { lab: 'B', h: 1.4, ylim: [-0.24, 0.44], yticks: [[-0.2, '−0.2 T'], [0, '0'], [0.2, '0.2 T'], [0.4, 'B_{sat}', 1]], color: a, s: [{ x: [0, 0.5, 1, 1.5, 2], y: [-dB, dB, -dB, dB, -dB], color: a, width: 4 }] }];
      }
      const g = K.stack(ctx, { x: 470, y: 14, w: cv.w - 484, h: cv.h - 74 }, { xlim: [0, 2], fs: 20, gap: 22, labx: 76, xticks: [[0, '0'], [0.5, 'T_s/2'], [1, 'T_s'], [2, '2T_s']], rows });
      ro.d(B0.toFixed(3) + ' T'); ro.a(dB.toFixed(3) + ' T'); ro.w(L ? 'the current: B = L i / (n A<sub>c</sub>)' : 'the volt-seconds'); g.core = core; g.b = rows[2].s[0]; return g;
    },
    live: 5, over({ ctx, g, tau }) { const b = K.at(g.b, 2 * tau); eeFlux(ctx, g.core, K.clamp(b / 0.12, -1, 1), 60 * tau); K.cursor(ctx, g, 2 * tau); },
  });

  // ---------------- core materials: frequency range against Bsat (values of the author) ----------------
  const MAT = [['Silicon steel', 50, 5e3, 1.5, 2, 'top'], ['Amorphous, Fe-based', 400, 5e4, 1.46, 1.54, 'topr'], ['Nanocrystalline', 1e3, 1.5e5, 1.16, 1.24, 'left'], ['Powder: MPP, Kool Mµ, Fe', 5e3, 5e5, 0.7, 1.5, 'right'], ['MnZn ferrite', 2e4, 2e6, 0.35, 0.5, 'left'], ['NiZn ferrite', 1e6, 1e8, 0.25, 0.4, 'low']];
  const fHz = (f) => (f >= 1e6 ? +(f / 1e6).toPrecision(2) + ' MHz' : f >= 1e3 ? +(f / 1e3).toPrecision(2) + ' kHz' : +f.toPrecision(2) + ' Hz');
  SIMS.mgmat = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 640,
    ctl: [{ id: 'f', label: 'Switching frequency', min: 1.3, max: 8, step: 0.05, value: 1.7, fmt: (v) => fHz(10 ** v) }, { id: 't', label: 'Ferrite temperature', type: 'seg', options: [[25, '25 °C'], [100, '100 °C']], value: 25 }],
    ro: [{ id: 'c', label: 'Highest B<sub>sat</sub> in range', wide: 1 }, { id: 'n', label: 'Materials in range', wide: 1 }],
    text: 'Approximate ranges. They move with lamination thickness, grade and flux swing.',
    steps: [{ f: 1.7, t: 25 }, { f: 4.4, t: 25 }, { f: 5.3, t: 25 }, { f: 5.3, t: 100 }],
    draw({ ctx, cv, P, ro }) {
      const a = col('--accent'), F = 10 ** P.f, o = K.plot(ctx, { x: 80, y: 20, w: cv.w - 100, h: cv.h - 90 }, { xlim: [1, 8], ylim: [0, 2.2], xticks: [[1, '10 Hz'], [2, '100 Hz'], [3, '1 kHz'], [4, '10 kHz'], [5, '100 kHz'], [6, '1 MHz'], [7, '10 MHz'], [8, '100 MHz']], yticks: [0, 0.5, 1, 1.5, 2], xlabel: 'typical operating frequency', ylabel: 'saturation flux density (T)' });
      const L = Math.log10, m = MAT.map((q) => (q[0] === 'MnZn ferrite' && P.t === 100 ? [q[0], q[1], q[2], 0.35, 0.4, q[5]] : q)), inR = m.filter((q) => F >= q[1] && F <= q[2]);
      for (const q of m) {
        const on = inR.includes(q), x0 = o.X(L(q[1])), x1 = o.X(L(q[2])), y0 = o.Y(q[4]), y1 = o.Y(q[3]), c = on ? a : col('--muted');
        ctx.fillStyle = c; ctx.globalAlpha = on ? 0.24 : 0.13; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.globalAlpha = 1; ctx.strokeStyle = c; ctx.lineWidth = on ? 3 : 1.6; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
        const tc = on ? a : col('--ink2'); if (q[5] === 'top') txt(ctx, q[0], x0 + 12, y0 - 16, tc, 'left', 19); else if (q[5] === 'topr') txt(ctx, q[0], o.X(3.75), y0 - 16, tc, 'left', 19); else if (q[5] === 'low') txt(ctx, q[0], x0 + 4, y1 + 18, tc, 'left', 19); else if (q[5] === 'left') txt(ctx, q[0], x0 - 12, (y0 + y1) / 2, tc, 'right', 19); else txt(ctx, q[0], x1 + 12, y0 + 22, tc, 'left', 19);
      }
      path(ctx, [[o.X(P.f), o.Y(0)], [o.X(P.f), o.Y(2.2)]], col('--ink'), 2.6, [8, 6]);
      const b = inR.slice().sort((x, y) => y[4] - x[4])[0]; ro.c(b ? b[0].split(':')[0].split(',')[0] + ', ' + (b[4] - b[3] < 0.09 && b[4] > 1 ? '≈ ' + ((b[3] + b[4]) / 2).toFixed(1) : b[3] + '–' + b[4]) + ' T' : 'none'); const sh = { Silicon: 'Si steel', Amorphous: 'amorph.', Nanocrystalline: 'nano', Powder: 'powder' }; ro.n(inR.map((q) => { const w = q[0].split(/[ ,:]/)[0]; return sh[w] || w; }).join(', ') || 'none');
    },
  });

  // ---------------- core shapes: small outline drawings (sketches, not to scale) ----------------
  SIMS.mgshape = function (host, cfg) {
    const s = K.s, g = s('svg', { viewBox: '0 0 120 76', style: 'display:block;width:112px;height:71px', role: 'img', 'aria-label': cfg.k + ' core' }), F = '#8a97a8', R = (x, y, w, h, f) => s('rect', { x, y, width: w, height: h, fill: f || F }), O = (cx, cy, r, f) => s('circle', { cx, cy, r, fill: f || F }), pp = 'var(--paper)';
    const cu = (x, y, w, h) => R(x, y, w, h, COP), k = cfg.k;
    if (k === 'EE') g.append(R(18, 4, 84, 68), R(32, 16, 16, 44, pp), R(72, 16, 16, 44, pp), cu(35, 18, 11, 40), cu(74, 18, 11, 40), s('path', { d: 'M18,38 H32 M48,38 H72 M88,38 H102', stroke: pp, 'stroke-width': 1.6 }));
    if (k === 'U') g.append(R(18, 4, 84, 68), R(36, 20, 48, 36, pp), cu(39, 22, 9, 32), cu(72, 22, 9, 32), s('path', { d: 'M18,38 H36 M84,38 H102', stroke: pp, 'stroke-width': 1.6 }));
    if (k === 'ETD') g.append(R(12, 12, 96, 52), O(60, 38, 25, COP), O(60, 38, 15), R(27, 12, 66, 1, F), s('path', { d: 'M28,12 A41,41 0 0 0 28,64 M92,12 A41,41 0 0 1 92,64', fill: 'none', stroke: pp, 'stroke-width': 3 }));
    if (k === 'PQ') g.append(s('path', { d: 'M22,8 H98 L88,24 V52 L98,68 H22 L32,52 V24 Z', fill: F }), O(60, 38, 25, COP), O(60, 38, 15));
    if (k === 'Pot') g.append(O(60, 38, 35), O(60, 38, 26, pp), O(60, 38, 24, COP), O(60, 38, 14), O(60, 38, 4, pp), R(54, 1, 12, 13, pp), R(54, 62, 12, 13, pp));
    if (k === 'Toroid') { g.append(O(60, 38, 33), O(60, 38, 17, pp)); for (let i = 0; i < 14; i++) { const t = (i * 2 * Math.PI) / 14; g.append(s('line', { x1: 60 + 14 * Math.cos(t), y1: 38 + 14 * Math.sin(t), x2: 60 + 36 * Math.cos(t), y2: 38 + 36 * Math.sin(t), stroke: COP, 'stroke-width': 4, 'stroke-linecap': 'round' })); } }
    if (k === 'Planar') g.append(R(8, 22, 104, 32), R(22, 30, 26, 16, pp), R(72, 30, 26, 16, pp), ...[31, 36, 41].flatMap((y) => [cu(24, y, 22, 2.6), cu(74, y, 22, 2.6)]));
    host.append(g); return {};
  };

  // ---------------- four conductors of 1 mm²: current density from the exact one-dimensional solutions ----------------
  SIMS.mgwire = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 400,
    ctl: [{ id: 'f', label: 'Frequency', min: 1, max: 3, step: 0.02, value: 1.3, fmt: (v) => (10 ** v).toFixed(0) + ' kHz' }, { id: 's', label: 'Litz strand diameter', min: 0.05, max: 0.4, step: 0.01, value: 0.1, fmt: (v) => (+v).toFixed(2) + ' mm' }, { id: 'h', label: 'Foil thickness', min: 0.05, max: 0.6, step: 0.01, value: 0.1, fmt: (v) => (+v).toFixed(2) + ' mm' }],
    ro: [{ id: 'd', label: 'Skin depth δ (25 °C)' }, { id: 'r', label: 'Round wire, d/δ' }],
    text: 'Each conductor has 1 mm² of copper and is alone.',
    steps: [{ f: 1.3, s: 0.1, h: 0.1 }, { f: 2, s: 0.1, h: 0.1 }, { f: 3, s: 0.1, h: 0.1 }, { f: 3, s: 0.3, h: 0.4 }],
    draw({ ctx, cv, P, ro }) {
      const f = 10 ** P.f * 1e3, d = MG.skin(f), a = 1 / Math.sqrt(Math.PI), pw = cv.w / 4, cy = 172, sc = 176, a1 = col('--accent');
      const shade = (v) => { ctx.fillStyle = '#f0dcc4'; ctx.globalAlpha = 1; return `rgba(207,10,44,${(0.08 + 0.92 * Math.min(1, v)).toFixed(3)})`; };
      const ring = (cx, y, r, x) => { const N = 26; for (let i = N; i > 0; i--) { const u = (i - 0.5) / N; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, y, (r * i) / N, 0, 7); ctx.fill(); ctx.fillStyle = shade(MG.roundJ(u, x)); ctx.beginPath(); ctx.arc(cx, y, (r * i) / N, 0, 7); ctx.fill(); } ctx.strokeStyle = col('--ink2'); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(cx, y, r, 0, 7); ctx.stroke(); };
      const plate = (x0, w, y, t, x) => { const N = 30; for (let i = 0; i < N; i++) { const u = (2 * (i + 0.5)) / N - 1; ctx.fillStyle = '#fff'; ctx.fillRect(x0, y - t / 2 + (t * i) / N, w, t / N + 0.6); ctx.fillStyle = shade(MG.stripJ(u, x)); ctx.fillRect(x0, y - t / 2 + (t * i) / N, w, t / N + 0.6); } ctx.strokeStyle = col('--ink2'); ctx.lineWidth = 1.4; ctx.strokeRect(x0, y - t / 2, w, t); };
      const lab = (i, t, u, F) => { const x = pw * (i + 0.5); txt(ctx, t, x, 24, col('--ink'), 'center', 23); txt(ctx, u, x, cv.h - 66, col('--muted'), 'center', 18); txt(ctx, 'R_{ac} / R_{dc} = ' + F.toFixed(2), x, cv.h - 28, F > 1.25 ? a1 : col('--good'), 'center', 24); };
      ring(pw / 2, cy, a * sc, a / d); lab(0, 'Round wire', 'd = 1.13 mm', MG.round(a / d));
      // litz: hexagonal bundle with the right number of strands, drawn at the same scale as the wire
      const ns = Math.max(3, Math.round(1 / (Math.PI * P.s * P.s / 4))), rs = (P.s / 2) * sc, pt = []; for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) { const x = (i + (j & 1) / 2) * 2.2 * rs, y = j * 1.905 * rs; pt.push([x, y, Math.hypot(x, y)]); }
      pt.sort((p, q) => p[2] - q[2]).slice(0, ns).forEach((q) => { if (rs < 9) { ctx.fillStyle = shade(1 / MG.round(P.s / 2 / d)); ctx.beginPath(); ctx.arc(pw * 1.5 + q[0], cy + q[1], rs, 0, 7); ctx.fill(); ctx.strokeStyle = col('--ink2'); ctx.lineWidth = 0.6; ctx.stroke(); } else ring(pw * 1.5 + q[0], cy + q[1], rs, P.s / 2 / d); }); lab(1, 'Litz wire', ns + ' strands of ' + P.s.toFixed(2) + ' mm', MG.round(P.s / 2 / d));
      plate(pw * 2.5 - 105, 210, cy, P.h * sc, P.h / d); lab(2, 'Foil', P.h.toFixed(2) + ' mm × ' + (1 / P.h).toFixed(1) + ' mm', MG.strip(P.h / d));
      for (const s of [-1, 1]) { ctx.fillStyle = '#7fa58a55'; ctx.fillRect(pw * 3.5 - 105, cy + s * 36 - 18, 210, 36); } ctx.fillStyle = '#7fa58a55'; ctx.fillRect(pw * 3.5 - 105, cy - 18, 210, 36); plate(pw * 3.5 - 90, 180, cy, 0.07 * sc, 0.07 / d); lab(3, 'PCB trace', '70 µm × 14.3 mm', MG.strip(0.07 / d));
      for (const x of [pw * 2.5, pw * 3.5]) txt(ctx, 'width cut', x, cy + 92, col('--muted'), 'center', 16);
      const y = cy + 122, xs = 14; K.dim(ctx, xs, xs + Math.max(2, d * sc), y, 'δ', col('--s1')); // skin depth at the drawing scale
      ro.d(d.toFixed(3) + ' mm'); ro.r((2 * a / d).toFixed(1), (2 * a) / d > 2 ? 'warn' : 'good');
    },
  });

  // ---------------- interleaving: mmf, leakage inductance, capacitance ----------------
  const SEQ = { PS: 'PPPPSSSS', PSP: 'PPSSSSPP', FULL: 'PSPSPSPS' }, LK = { h: 0.2e-3, b: 0.02, mlt: 0.066, n: 24, er: 3 };
  SIMS.mgleak = (host, cfg) => K.lab(host, {
    side: 410, h: cfg.h || 640,
    ctl: [{ id: 'a', label: 'Arrangement', type: 'seg', options: [['PS', 'P-S'], ['PSP', 'P-S-P'], ['FULL', 'every layer']], value: 'PS' }, { id: 'hi', label: 'Insulation between P and S', min: 0.1, max: 2, step: 0.05, value: 0.3, fmt: (v) => (+v).toFixed(2) + ' mm' }],
    ro: [{ id: 'm', label: 'Layers m to the peak mmf' }, { id: 'r', label: 'R<sub>ac</sub>/R<sub>dc</sub>, 100 kHz' }, { id: 'l', label: 'Leakage inductance' }, { id: 'c', label: 'P-S capacitance' }],
    text: '1 : 1 transformer, 24 turns per winding in 4 layers of 0.2 mm copper, 20 mm winding width, 66 mm mean turn, ε<sub>r</sub> = 3.',
    steps: [{ a: 'PS', hi: 0.3 }, { a: 'PSP', hi: 0.3 }, { a: 'FULL', hi: 0.3 }, { a: 'PS', hi: 2 }],
    draw({ ctx, cv, P, ro }) {
      const hi = P.hi * 1e-3, q = MG.leak(SEQ[P.a], Object.assign({ hi }, LK)), ref = MG.leak(SEQ.PS, Object.assign({ hi }, LK)), Fr = MG.dowell(0.2 / MG.skin(1e5), q.m), F0 = MG.dowell(0.2 / MG.skin(1e5), 4);
      const a = col('--accent'), s = col('--s1'), W = 560, x0 = 80, sc = W / q.w, X = (v) => x0 + v * sc, top = 62, hh = cv.h * 0.4, my = cv.h - 60, mh = (cv.h - 60 - (top + hh + 60)) / 1.5, Y = (f) => my - (f + 0.5) * mh;
      txt(ctx, 'Winding window, cut through the layers', x0, 24);
      for (const g of q.seg) { const w = (g.x1 - g.x0) * sc; if (g.k === 'i') { ctx.fillStyle = col('--grid'); ctx.fillRect(X(g.x0), top, w, hh); } else { ctx.fillStyle = g.k === 'P' ? a : s; ctx.globalAlpha = 0.85; ctx.fillRect(X(g.x0) + 1, top, w - 2, hh); ctx.globalAlpha = 1; if (w > 18) { txt(ctx, g.k, X(g.x0) + w / 2, top + hh / 2 - 14, '#fff', 'center', 20); txt(ctx, g.k === 'P' ? '⊙' : '⊗', X(g.x0) + w / 2, top + hh / 2 + 16, '#fff', 'center', 20); } } }
      txt(ctx, 'mmf across the window (share of n I)', x0, Y(1) - 24);
      for (const v of [-0.5, 0, 0.5, 1]) { path(ctx, [[x0, Y(v)], [x0 + W, Y(v)]], v ? col('--grid') : col('--line'), v ? 1 : 2); txt(ctx, v === 0 ? '0' : v === 1 ? 'n I' : v === 0.5 ? '½' : '−½', x0 - 12, Y(v), col('--muted'), 'right', 17); }
      const pts = [[X(0), Y(0)]]; for (const g of q.seg) pts.push([X(g.x0), Y(g.f0)], [X(g.x1), Y(g.f1)]);
      ctx.fillStyle = col('--flow') + '33'; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.lineTo(X(q.w), Y(0)); ctx.fill(); path(ctx, pts, col('--ink'), 4);
      // relative bars
      const bx = 700, bw = cv.w - bx - 70, rows = [['copper loss, 100 kHz', Fr / F0, a], ['leakage inductance', q.L / ref.L, col('--ink2')], ['P-S capacitance', q.C / ref.C, s]]; txt(ctx, 'Relative to P-S', bx, 24);
      rows.forEach(([t, v, c], i) => { const y = 90 + (i * (cv.h - 130)) / 3; txt(ctx, t, bx, y, col('--ink2'), 'left', 20); ctx.fillStyle = col('--grid'); ctx.fillRect(bx, y + 22, bw, 40); ctx.fillStyle = c; ctx.fillRect(bx, y + 22, (bw * Math.min(v, 2)) / 2, 40); path(ctx, [[bx + bw / 2, y + 14], [bx + bw / 2, y + 70]], col('--ink'), 2, [5, 4]); txt(ctx, v.toFixed(2) + (v > 2 ? ' →' : ''), bx + bw + 8, y + 42, c, 'left', 20); });
      ro.m(String(q.m)); ro.r(Fr.toFixed(2), Fr > 2 ? 'warn' : 'good'); ro.l((q.L * 1e6).toFixed(2) + ' µH'); ro.c((q.C * 1e12).toFixed(0) + ' pF');
      return { q, X, Y, x0 };
    },
    live: 4, over({ ctx, g, tau }) { const k = 0.75 + 0.25 * Math.cos(2 * Math.PI * tau), p = [[g.X(0), g.Y(0)]]; for (const s of g.q.seg) p.push([g.X(s.x0), g.Y(k * s.f0)], [g.X(s.x1), g.Y(k * s.f1)]); path(ctx, p, col('--flow'), 3, [8, 6]); },
  });

  // ---------------- inductor: is there a possible number of turns? ----------------
  SIMS.mgcon = (host, cfg) => K.lab(host, {
    side: 410, h: cfg.h || 640,
    ctl: [{ id: 'c', label: 'Core', type: 'seg', options: ['EE22', 'EE30', 'EE40', 'EE50'].map((v) => [v, v]), value: 'EE30' }, { id: 'n', label: 'Turns n', min: 10, max: 60, step: 1, value: 41, fmt: (v) => v }, { id: 'P', label: 'Allowed copper loss', min: 0.5, max: 4, step: 0.1, value: 1, fmt: (v) => (+v).toFixed(1) + ' W' }],
    ro: [{ id: 'b', label: 'Peak B' }, { id: 'p', label: 'Copper loss' }, { id: 'w', label: 'Possible turns', wide: 1 }, { id: 'k', label: 'K<sub>g</sub> of core / required', wide: 1 }],
    text: 'L = 200 µH, 5 A ± 0.5 A, B<sub>max</sub> = 0.25 T, K<sub>u</sub> = 0.5, copper at 25 °C.',
    steps: [{ c: 'EE30', n: 41, P: 1 }, { c: 'EE30', n: 28, P: 1 }, { c: 'EE40', n: 35, P: 1 }, { c: 'EE30', n: 41, P: 2.2 }],
    draw({ ctx, cv, P, ro }) {
      const c = MG.EE.find((q) => q[0] === P.c), S = { L: 200e-6, I: 5, rip: 0.1, B: 0.25, P: P.P, Ku: 0.5 }, w = MG.window(c, S), x = K.lin(10, 60, 260), a = col('--accent'), s = col('--s1'), lo = Math.ceil(w.lo), hi = Math.floor(w.hi), ok = lo <= hi;
      const o = K.plot(ctx, { x: 78, y: 36, w: cv.w - 94, h: cv.h - 104 }, { xlim: [10, 60], ylim: [0, 2.5], xticks: [10, 20, 30, 40, 50, 60], yticks: [0, 0.5, 1, 1.5, 2, 2.5], xlabel: 'turns n', ylabel: 'value / limit', legend: [['peak B / B max', a], ['copper loss / budget', s]], series: [{ x, y: x.map((n) => w.b(n) / 0.25), color: a, width: 4 }, { x, y: x.map((n) => w.pcu(n) / P.P), color: s, width: 4 }], hlines: [{ v: 1, color: col('--ink'), width: 2.4, dash: [9, 6] }] });
      txt(ctx, 'limit', o.X(10) + 10, o.Y(1) - 16);
      const L = Math.max(10, w.lo), H = Math.min(60, w.hi); if (H > L) { ctx.fillStyle = col('--good') + '2e'; ctx.fillRect(o.X(L), o.Y(2.5), o.X(H) - o.X(L), o.Y(0) - o.Y(2.5)); txt(ctx, 'both limits kept', (o.X(L) + o.X(H)) / 2, o.Y(2.3), col('--good'), 'center'); } else { ctx.fillStyle = a + '14'; const h1 = Math.max(10, w.hi), l1 = Math.min(60, w.lo); ctx.fillRect(o.X(h1), o.Y(2.5), o.X(l1) - o.X(h1), o.Y(0) - o.Y(2.5)); txt(ctx, 'no solution', (o.X(h1) + o.X(l1)) / 2, o.Y(2.3), a, 'center'); }
      path(ctx, [[o.X(P.n), o.Y(0)], [o.X(P.n), o.Y(2.5)]], col('--muted'), 2); for (const [v, k] of [[w.b(P.n) / 0.25, a], [w.pcu(P.n) / P.P, s]]) if (v <= 2.5) dot(ctx, o.X(P.n), o.Y(v), k, 10);
      ro.b(w.b(P.n).toFixed(3) + ' T', w.b(P.n) > 0.25 ? 'warn' : 'good'); ro.p(w.pcu(P.n).toFixed(2) + ' W', w.pcu(P.n) > P.P ? 'warn' : 'good'); ro.w(ok ? lo + ' to ' + hi : 'none: ≥ ' + lo + ' and ≤ ' + hi, ok ? 'good' : 'warn'); const r = (w.hi / w.lo) ** 2; ro.k(r.toFixed(2), r >= 1 ? 'good' : 'warn');
    },
  });

  // ---------------- transformer: the best frequency ----------------
  const BOOK = [['25k', 42], ['50k', 36], ['100k', 26], ['200k', 22], ['250k', 18], ['400k', 18], ['500k', 22], ['1M', 26]], K200 = MG.kgfeNeed(2.6, 24.7, 62.5e-6, 8, 0.5, 0.25);
  SIMS.mgfreq = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 640,
    ctl: [{ id: 'f', label: 'Switching frequency', min: 1.4, max: 3.2, step: 0.01, value: 2.3, fmt: (v) => +(10 ** v).toPrecision(2) + ' kHz' }, { id: 'a', label: 'Loss exponent α, K<sub>fe</sub> ∝ f<sup>α</sup>', min: 1.2, max: 3.6, step: 0.1, value: 1.5, fmt: (v) => (+v).toFixed(1) }],
    ro: [{ id: 'l', label: 'Volt-seconds λ<sub>1</sub>' }, { id: 'k', label: 'K<sub>fe</sub>' }, { id: 'g', label: 'Required K<sub>gfe</sub>' }, { id: 'c', label: 'Pot core' }],
    text: 'Ćuk transformer, 100 W, loss budget 0.25 W. Model: β = 2.6 and K<sub>fe</sub> = 24.7 at 200 kHz.',
    steps: [{ f: 2.3, a: 1.5 }, { f: 2.6, a: 1.5 }, { f: 2.6, a: 2.6 }, { f: 3, a: 3.2 }],
    draw({ ctx, cv, P, ro }) {
      const a = col('--accent'), w1 = 440, h = cv.h - 110;
      K.bars(ctx, { x: 50, y: 40, w: w1 - 50, h }, { n: 8, ylim: [0, 48], yticks: [0, 10, 20, 30, 40], labels: BOOK.map((q) => q[0]), top: BOOK.map((q) => q[1] + ''), maxBar: 40, stack: [{ values: BOOK.map((q) => q[1]), color: (i) => (i === 4 || i === 5 ? a : a + '55') }], title: 'Book result: core diameter (mm)', xlabel: 'switching frequency (Hz)' });
      const lx = K.lin(1.4, 3.2, 120), need = (l, al) => K200 * Math.pow(10 ** l / 200, 2 * (al / 2.6 - 1)), L = Math.log10, x0 = w1 + 100, o = K.plot(ctx, { x: x0, y: 40, w: cv.w - x0 - 70, h }, { xlim: [1.4, 3.2], ylim: [-3.3, -1.5], xticks: [[L(50), '50k'], [2, '100k'], [L(200), '200k'], [L(500), '500k'], [3, '1M']], yticks: [[-3, '0.001'], [L(0.003), '0.003'], [-2, '0.01'], [L(0.03), '0.03']], xlabel: 'switching frequency (Hz)', series: [1.5, 2.6, 3.2].filter((q) => Math.abs(q - P.a) > 0.05).map((q) => ({ x: lx, y: lx.map((v) => L(need(v, q))), color: col('--off'), width: 2.4, dash: [7, 6] })).concat([{ x: lx, y: lx.map((v) => L(need(v, P.a))), color: a, width: 4.4 }]) });
      txt(ctx, 'Model: required K_{gfe}', x0, 22, col('--ink'), 'left', 19);
      for (const c of MG.POT) { const y = o.Y(L(MG.kgfe(c, 2.6))); path(ctx, [[o.X(3.2), y], [o.X(3.2) + 10, y]], col('--ink2'), 2); txt(ctx, c[0], o.X(3.2) + 14, y, col('--ink2'), 'left', 17); }
      txt(ctx, 'α = 1.5', o.X(1.74), o.Y(L(need(1.6, 1.5))), col('--muted'), 'left', 17); txt(ctx, 'α = β = 2.6', o.X(1.47), o.Y(L(K200)) - 14, col('--muted'), 'left', 17); txt(ctx, 'α = 3.2', o.X(1.47), o.Y(L(need(1.47, 3.2))) + 26, col('--muted'), 'left', 17);
      const F = +(10 ** P.f).toPrecision(2), v = need(L(F), P.a), c = MG.POT.find((q) => MG.kgfe(q, 2.6) >= v); dot(ctx, o.X(L(F)), o.Y(L(v)), a, 11);
      ro.l((12500 / F).toFixed(1) + ' V·µs'); ro.k((24.7 * Math.pow(F / 200, P.a)).toFixed(0)); ro.g(v.toFixed(4)); ro.c(c ? c[0] : 'larger', c ? 'good' : 'warn');
    },
  });

  // ---------------- whole turns ----------------
  SIMS.mgint = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 640,
    ctl: [{ id: 'c', label: 'Core', type: 'seg', options: ['EE40', 'EE50', 'EE60'].map((v) => [v, v]), value: 'EE40' }, { id: 'n', label: 'Primary turns n<sub>1</sub>', min: 6, max: 46, step: 0.1, value: 13.8, fmt: (v) => (+v).toFixed(1) }],
    ro: [{ id: 's', label: 'Secondary n<sub>2</sub> = n<sub>1</sub>/22' }, { id: 'b', label: 'ΔB' }, { id: 'f', label: 'Core loss' }, { id: 'u', label: 'Copper loss' }, { id: 't', label: 'Total loss, budget 4 W', wide: 1 }],
    text: 'Full bridge, 160 V to 5 V / 100 A, 22 : 1. λ<sub>1</sub> = 800 V·µs, I<sub>tot</sub> = 14.4 A, K<sub>fe</sub> = 7.6, β = 2.6, K<sub>u</sub> = 0.25.',
    steps: [{ c: 'EE40', n: 13.8 }, { c: 'EE40', n: 22 }, { c: 'EE50', n: 22 }],
    draw({ ctx, cv, P, ro }) {
      const c = MG.EE.find((q) => q[0] === P.c), x = K.lin(6, 46, 260), v = x.map((n) => MG.fb(c, n)), a = col('--accent'), s = col('--s1'), k = col('--ink'), q = MG.fb(c, P.n), T = q.fe + q.cu, whole = Math.abs(P.n / 22 - Math.round(P.n / 22)) < 0.003 && P.n > 20;
      const o = K.plot(ctx, { x: 70, y: 36, w: cv.w - 86, h: cv.h - 104 }, { xlim: [6, 46], ylim: [0, 14], xticks: [10, 20, 30, 40], yticks: [0, 2, 4, 6, 8, 10, 12, 14], xlabel: 'primary turns n₁', ylabel: 'loss (W)', ylabelOff: 46, legend: [['core', a], ['copper', s], ['total', k]], hlines: [{ v: 4, color: col('--good'), width: 2.4, dash: [9, 6] }], series: [{ x, y: v.map((z) => z.fe), color: a, width: 3.4 }, { x, y: v.map((z) => z.cu), color: s, width: 3.4 }, { x, y: v.map((z) => z.fe + z.cu), color: k, width: 4.4 }] });
      txt(ctx, 'budget 4 W', o.X(43), o.Y(4) + 18, col('--good'), 'right');
      for (const [n, t] of [[22, '1 turn'], [44, '2 turns']]) { path(ctx, [[o.X(n), o.Y(0)], [o.X(n), o.Y(14)]], col('--ink2'), 2.4, [4, 6]); txt(ctx, 'n_2 = ' + t, o.X(n) + (n > 40 ? -10 : 10), o.Y(1.5), col('--ink2'), n > 40 ? 'right' : 'left', 19); }
      if (T <= 14) dot(ctx, o.X(P.n), o.Y(T), whole ? (T > 4.15 ? a : col('--good')) : col('--muted'), 12);
      ro.s((P.n / 22).toFixed(2), whole ? 'good' : 'warn'); ro.b(q.B.toFixed(3) + ' T'); ro.f(q.fe.toFixed(2) + ' W'); ro.u(q.cu.toFixed(2) + ' W'); ro.t(T.toFixed(1) + ' W' + (whole ? '' : ', cannot be wound'), whole && T < 4.15 ? 'good' : 'warn');
    },
  });

  // ---------------- core loss of one waveform against a sine, iGSE ----------------
  SIMS.mgwave = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 640,
    ctl: [{ id: 'k', label: 'Flux waveform', type: 'seg', options: [['sin', 'Sine'], ['tri', 'Triangle'], ['3l', 'Three-level']], value: 'sin' }, { id: 'D', label: 'Pulse width / period', min: 0.05, max: 0.5, step: 0.01, value: 0.5, fmt: (v) => (+v).toFixed(2) }, { id: 'a', label: 'Frequency exponent α', min: 1.1, max: 1.9, step: 0.05, value: 1.5, fmt: (v) => (+v).toFixed(2) }],
    ro: [{ id: 's', label: 'Steinmetz (sine)' }, { id: 'i', label: 'iGSE' }, { id: 'p', label: 'Peak loss density / average', wide: 1 }],
    text: 'Same peak flux density and same frequency in all cases. Loss is relative to the sine.',
    steps: [{ k: 'sin', D: 0.5, a: 1.5 }, { k: 'tri', D: 0.5, a: 1.5 }, { k: 'tri', D: 0.1, a: 1.5 }, { k: '3l', D: 0.2, a: 1.5 }],
    draw({ ctx, cv, P, ro }) {
      const a = col('--accent'), s = col('--s1'), D = P.D, c = MG.igk(P.a), x = K.lin(0, 1, 401), w = 600;
      const pc = P.k === 'tri' ? [[D, 2 / D], [1 - D, -2 / (1 - D)]] : [[D, 2 / D], [0.5 - D, 0], [D, -2 / D], [0.5 - D, 0]], X = [], V = [], B = [[], []], p = []; let t = 0, b = -1;
      if (P.k === 'sin') for (const u of x) { const q = 2 * Math.PI * u; X.push(u); V.push(2 * Math.PI * Math.sin(q)); B[0].push(u); B[1].push(-Math.cos(q)); p.push(Math.pow(Math.abs(V[V.length - 1]), P.a) / c); }
      else { B[0].push(0); B[1].push(-1); for (const [d, r] of pc) { if (d < 1e-9) continue; X.push(t, t + d); V.push(r, r); const z = Math.pow(Math.abs(r), P.a) / c; p.push(z, z); t += d; b += r * d; B[0].push(t); B[1].push(b); } }
      const vm = Math.max(...V.map(Math.abs)), pm = Math.max(...p), R = MG.wave(P.k, D, P.a);
      const g = K.stack(ctx, { x: 86, y: 14, w: w - 96, h: cv.h - 74 }, { xlim: [0, 1], fs: 20, gap: 20, labx: 60, xticks: [[0, '0'], [0.5, 'T/2'], [1, 'T']], rows: [
        { lab: 'v', ylim: [-1.15 * vm, 1.15 * vm], color: s, s: [{ x: X, y: V, color: s, width: 3.2 }] }, { lab: 'B', h: 1.1, ylim: [-1.2, 1.2], color: a, s: [{ x: B[0], y: B[1], color: a, width: 4 }] }, { lab: 'p(t)', ylim: [0, 1.15 * pm], s: [{ x: X, y: p, color: col('--ink'), width: 3 }], fill: { x: X, y: p, color: col('--flow') + '55' } }] });
      const cs = [['sine', 'sin', 0.5], ['triangle\nD = 0.5', 'tri', 0.5], ['triangle\nD = ' + D.toFixed(2), 'tri', D], ['three-level\nD = ' + D.toFixed(2), '3l', D]], x0 = w + 80, bw = cv.w - x0 - 10, y0 = 46, hh = cv.h - 140, ym = 3, Y = (v) => y0 + hh * (1 - v / ym);
      txt(ctx, 'Core loss / loss with a sine', x0 - 40, 20); for (let v = 0; v <= ym; v += 0.5) { path(ctx, [[x0, Y(v)], [x0 + bw, Y(v)]], col('--grid'), 1); txt(ctx, v.toFixed(1), x0 - 8, Y(v), col('--muted'), 'right', 17); }
      const cur = P.k === 'sin' ? 0 : P.k === 'tri' ? (D === 0.5 ? 1 : 2) : 3;
      cs.forEach(([t, k, d], i) => { const v = MG.wave(k, d, P.a), sl = bw / 4, cx = x0 + sl * (i + 0.5); ctx.fillStyle = i === cur ? a : col('--line'); ctx.fillRect(cx - sl * 0.32, Y(Math.min(ym, v)), sl * 0.64, Y(0) - Y(Math.min(ym, v))); if (v < 1) txt(ctx, v.toFixed(2), cx, Y(v) + 20, i === cur ? '#fff' : col('--ink2'), 'center', 19); else txt(ctx, v.toFixed(2), cx, Y(Math.min(ym, v)) - 16, i === cur ? a : col('--ink2'), 'center', 19); t.split('\n').forEach((q, j) => txt(ctx, q, cx, Y(0) + 20 + j * 22, col('--ink2'), 'center', 16)); });
      path(ctx, [[x0, Y(1)], [x0 + bw, Y(1)]], s, 2.6, [8, 6]);
      ro.s('1.00'); ro.i(R.toFixed(2) + ' ×', R > 1.1 ? 'warn' : 'good'); ro.p((pm / R).toFixed(1)); return g;
    },
    live: 5, over({ ctx, g, tau }) { K.cursor(ctx, g, tau); },
  });

  // ---------------- what iGSE does not see ----------------
  SIMS.mglimit = function (host, cfg) {
    host.classList.add('sim'); const cv = K.canvas(1472, cfg.h || 400), ctx = cv.ctx; host.append(cv.el); let k = 0;
    function draw() {
      cv.clear(); const a = col('--accent'), s = col('--s1'), f = col('--flow'), w = 580, D = 0.3, z = 0.2, pw = Math.pow(2 / D, 1.5) / MG.igk(1.5), pt = Math.pow(4, 1.5) / MG.igk(1.5);
      txt(ctx, '1. Zero-voltage intervals', 100, 18, k === 1 ? a : col('--ink'), 'left', 22);
      K.stack(ctx, { x: 100, y: 40, w, h: cv.h - 80 }, { xlim: [0, 1], fs: 19, gap: 14, xticks: [[0, '0'], [0.5, 'T/2'], [1, 'T']], bands: k === 1 ? [{ x0: D, x1: D + z, color: a + '22' }, { x0: 0.5 + D, x1: 1, color: a + '22' }] : [], rows: [
        { lab: 'v', ylim: [-1.2, 1.2], color: s, s: [{ x: [0, D, D, 0.5, 0.5, 0.5 + D, 0.5 + D, 1], y: [1, 1, 0, 0, -1, -1, 0, 0], color: s }] }, { lab: 'B', ylim: [-1.3, 1.3], color: a, s: [{ x: [0, D, 0.5, 0.5 + D, 1], y: [-1, 1, 1, -1, -1], color: a, width: 3.6 }] },
        { lab: 'p_{iGSE}', ylim: [0, 1.3 * pw], s: [{ x: [0, D, D, 0.5, 0.5, 0.5 + D, 0.5 + D, 1], y: [pw, pw, 0, 0, pw, pw, 0, 0], color: col('--ink') }], fill: { x: [0, D, D, 0.5, 0.5, 0.5 + D, 0.5 + D, 1], y: [pw, pw, 0, 0, pw, pw, 0, 0], color: f + '55' } }] });
      if (k === 1) { txt(ctx, 'iGSE: 0', 100 + w * (D + z / 2), cv.h - 62, a, 'center', 19); txt(ctx, 'iGSE: 0', 100 + w * (0.5 + D + z / 2), cv.h - 62, a, 'center', 19); }
      const x0 = 850; txt(ctx, '2. DC bias, same ripple', x0, 18, k === 2 ? a : col('--ink'), 'left', 22); const tr = (m) => ({ x: [0, 0.5, 1], y: [m - 0.03, m + 0.03, m - 0.03] });
      K.stack(ctx, { x: x0, y: 40, w: 600, h: cv.h - 80 }, { xlim: [0, 1], fs: 19, gap: 14, xticks: [[0, '0'], [0.5, 'T/2'], [1, 'T']], bands: k === 2 ? [{ x0: 0, x1: 1, color: a + '14' }] : [], rows: [
        { lab: 'B', h: 2, ylim: [-0.06, 0.44], yticks: [[0, '0'], [0.2, '0.2 T'], [0.4, 'B_{sat}', 1]], color: a, s: [Object.assign(tr(0), { color: s, width: 3.6 }), Object.assign(tr(0.22), { color: a, width: 3.6 })] }, { lab: 'p_{iGSE}', ylim: [0, 1.6 * pt], s: [{ x: [0, 1], y: [pt, pt], color: s, width: 6 }, { x: [0, 1], y: [pt, pt], color: a, width: 3, dash: [12, 12] }] }] });
      txt(ctx, 'no bias', x0 + 590, 40 + (cv.h - 94) * 0.52, s, 'right', 19); txt(ctx, '0.22 T bias', x0 + 590, 40 + (cv.h - 94) * 0.23, a, 'right', 19);
    }
    K.onTheme(draw); draw(); return { steps: 2, step(q) { k = q; draw(); } };
  };

  // ---------------- check of the Ćuk transformer: harmonics in the copper, then temperature ----------------
  SIMS.mgcheck = (host, cfg) => K.lab(host, {
    side: 400, h: cfg.h || 640,
    ctl: [{ id: 'h', label: 'Secondary foil thickness', min: 0.05, max: 1, step: 0.01, value: 0.93, fmt: (v) => (+v).toFixed(2) + ' mm' }, { id: 't', label: 'Arrangement', type: 'seg', options: [[0, 'P-S'], [1, 'P-S-P']], value: 0 }],
    ro: [{ id: 'd', label: 'Secondary, DC formula' }, { id: 'a', label: 'Secondary, with AC effects' }, { id: 's', label: 'Total loss' }, { id: 'r', label: 'Temperature rise' }],
    text: '2213, 5 : 1, 200 kHz. Core 0.119 W, primary 0.041 W (thin strands). Foil 8 mm wide, 20 A square wave.',
    steps: [{ h: 0.93, t: 0 }, { h: 0.2, t: 0 }, { h: 0.5, t: 1 }],
    draw({ ctx, cv, P, ro }) {
      const a = col('--accent'), s = col('--s1'), x = K.lin(0.05, 1, 96), dc = (h) => (400 * RHO * 4.42) / (0.8 * h / 10), sec = MG.sec(P.h, !!P.t, 8), tot = 0.119 + 0.041 + sec, A = MG.surf('2213'), dT = MG.rise(tot, A);
      const o = K.plot(ctx, { x: 74, y: 40, w: 460, h: cv.h - 110 }, { xlim: [0, 1], ylim: [0, 0.6], xticks: [0, 0.25, 0.5, 0.75, 1], yticks: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6], xlabel: 'foil thickness (mm)', title: 'Secondary copper loss (W)', series: [{ x, y: x.map(dc), color: col('--muted'), width: 3, dash: [8, 6] }, { x, y: x.map((h) => MG.sec(h, false, 8)), color: P.t ? col('--off') : a, width: P.t ? 3 : 4.4 }, { x, y: x.map((h) => MG.sec(h, true, 8)), color: P.t ? a : col('--off'), width: P.t ? 4.4 : 3 }] });
      txt(ctx, 'P-S', o.X(0.66), o.Y(MG.sec(0.66, false, 8)) - 18, P.t ? col('--muted') : a, 'right'); txt(ctx, 'P-S-P', o.X(0.66), o.Y(MG.sec(0.66, true, 8)) + 20, P.t ? a : col('--muted'), 'right'); txt(ctx, 'DC formula', o.X(0.98), o.Y(dc(0.98)) + 18, col('--muted'), 'right', 18); if (sec < 0.6) dot(ctx, o.X(P.h), o.Y(sec), a, 11);
      const x0 = 634, p = K.lin(0.01, 1, 100), q = K.plot(ctx, { x: x0, y: 40, w: cv.w - x0 - 70, h: cv.h - 110 }, { xlim: [0, 1], ylim: [0, 60], xticks: [0, 0.25, 0.5, 0.75, 1], yticks: [0, 10, 20, 30, 40, 50, 60], xlabel: 'total loss (W)', title: 'Temperature rise (K)', series: MG.POT.map((c) => ({ x: p, y: p.map((v) => MG.rise(v, MG.surf(c[0]))), color: c[0] === '2213' ? a : col('--off'), width: c[0] === '2213' ? 4.4 : 2.6 })), hlines: [{ v: 40, color: col('--ink2'), width: 2, dash: [8, 6] }] });
      for (const c of MG.POT) { const v = MG.rise(1, MG.surf(c[0])); if (v < 60) txt(ctx, c[0], q.X(1) + 8, q.Y(v), c[0] === '2213' ? a : col('--muted'), 'left', 18); else txt(ctx, c[0], q.X(0.86), q.Y(57), col('--muted'), 'right', 18); }
      path(ctx, [[q.X(0.25), q.Y(0)], [q.X(0.25), q.Y(60)]], s, 2, [4, 6]); txt(ctx, 'budget', q.X(0.25) + 8, q.Y(50), s, 'left', 18); dot(ctx, q.X(tot), q.Y(dT), a, 11);
      ro.d(dc(P.h).toFixed(3) + ' W'); ro.a(sec.toFixed(3) + ' W', sec > 0.2 ? 'warn' : ''); ro.s(tot.toFixed(2) + ' W', tot > 0.25 ? 'warn' : 'good'); ro.r(dT.toFixed(0) + ' K', dT > 40 ? 'warn' : 'good');
    },
  });
})();
