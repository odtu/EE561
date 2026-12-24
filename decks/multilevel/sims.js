/* Multilevel converters, short version: labs on carrier PWM, zero-sequence injection, capacitor balancing, grid current and the cascaded H-bridge.
   The models follow the talks of M. A. Evlice (sim-mod.js, sim-om.js, sim-ctl.js, sim-grid.js) and E. Topaloğlu Kurmaç; the leg simulations
   (sim-leg.js) are a copy from the talk of S. İdacı, and the level selector follows its sim-intro.js. V_dc = 800 V, so V_dc/2 = 400 V. */
(function () {
  'use strict';
  const { h, s } = K, PI = Math.PI, TAU = 2 * PI, col = (n) => K.css(n), N = 4096, VH = 400;
  const PH3 = () => ['--accent', '--s1', '--s3'].map(col);
  const tri = (x) => { x -= Math.floor(x); return x < 0.5 ? 2 * x : 2 - 2 * x; }; // 0 → 1 → 0
  const thd = (y) => K.thd(K.harmonics(y));
  const DEG = [0, 60, 120, 180, 240, 300, 360].map((v) => [v, v + '°']), X = Array.from({ length: N + 1 }, (_, k) => (360 * k) / N);
  const wrap = (y) => { const a = Array.from(y); a.push(a[0]); return a; };

  // a finished drawing kept aside, so that a moving overlay costs one image copy per frame
  function keep(cv) { const c = document.createElement('canvas'); c.width = cv.el.width; c.height = cv.el.height; return { save() { const q = c.getContext('2d'); q.clearRect(0, 0, c.width, c.height); q.drawImage(cv.el, 0, 0); }, restore() { cv.clear(); cv.ctx.drawImage(c, 0, 0, cv.w, cv.h); } }; }

  // ---------------- 2, 3 and 5 levels: an ideal selector and the PWM voltage it makes, in slow motion ----------------
  SIMS.mllevels = function (host) {
    const CW = 440, cards = [2, 3, 5].map((n) => {
      const y = leg(n, 0.9, 15, 'PD', 0), cv = K.canvas(CW, 400), svg = s('svg', { class: 'sch', viewBox: '0 0 440 210', style: 'height:210px;flex:none' });
      const lv = Array.from({ length: n }, (_, j) => 190 - (170 * j) / (n - 1)), w = (p) => svg.append(s('polyline', { class: 'wire', points: K.pts(p) }));
      for (let j = 0; j < n - 1; j++) { const a = lv[j + 1], b = lv[j], c = (a + b) / 2; w([[120, a], [120, c - 5]]); w([[120, c + 5], [120, b]]); svg.append(s('path', { d: `M102,${c - 5} H138 M102,${c + 5} H138`, stroke: 'var(--ink2)', 'stroke-width': 4 })); }
      const dot = lv.map((q, j) => { w([[120, q], [250, q]]); const v = Math.round(-400 + (800 * j) / (n - 1)), d = s('circle', { cx: 250, cy: q, r: 6, fill: 'var(--ink2)' }); svg.append(d, s('text', { class: 'lbl', x: 90, y: q + 6, 'text-anchor': 'end', text: (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) })); return d; });
      const arm = s('line', { x1: 320, y1: 105, x2: 256, y2: lv[0], stroke: 'var(--accent)', 'stroke-width': 5, 'stroke-linecap': 'round' }); svg.append(arm, s('circle', { cx: 320, cy: 105, r: 6, fill: 'var(--accent)' })); w([[320, 105], [370, 105]]); svg.append(s('circle', { class: 'term', cx: 377, cy: 105, r: 6 }), K.stext({ class: 'lbl', x: 377, y: 136, 'text-anchor': 'middle' }, 'v_{aO}'));
      host.append(h('figure', { class: 'fig lvl' }, h('div', { class: 'lvh' }, n + ' levels'), svg, cv.el, h('figcaption', { html: `steps of <b>${Math.round(800 / (n - 1))} V</b> · THD <b>${Math.round(100 * thd(y))} %</b>` })));
      return { n, y, cv, lay: keep(cv), lv, dot, arm, j: -1, g: null };
    });
    host.classList.add('figrow'); host.style.gridTemplateColumns = 'repeat(3, 1fr)'; let t = 70;
    function pose() { for (const c of cards) { const v = c.y[Math.min(N - 1, Math.floor((t / 360) * N))], j = Math.round(((v + 400) / 800) * (c.n - 1)); if (j !== c.j) { c.j = j; c.arm.setAttribute('y2', c.lv[j]); c.dot.forEach((d, q) => d.setAttribute('fill', q === j ? 'var(--accent)' : 'var(--ink2)')); } } }
    function draw() {
      for (const c of cards) { c.cv.clear(); c.g = K.stack(c.cv.ctx, { x: 66, y: 6, w: CW - 80, h: 356 }, { xlim: [0, 360], xticks: [[0, '0'], [180, '180°'], [360, '']], fs: 18, rows: [{ ylim: [-440, 440], yticks: [[400, '400 V'], [0, '0'], [-400, '−400']], s: [{ x: X, y: X.map((d) => 360 * Math.sin((d * PI) / 180)), color: col('--accent'), width: 2.4, dash: [7, 5] }, { x: X, y: wrap(c.y), step: 1, width: 2 }] }] }); c.lay.save(); }
      pose();
    }
    const L = K.loop((dt) => { t = (t + dt * 18) % 360; pose(); for (const c of cards) { c.lay.restore(); K.cursor(c.cv.ctx, c.g, t); } });
    K.onTheme(draw); draw();
    return { start() { if (!K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); } };
  };

  // ---------------- carrier PWM ----------------
  // n − 1 stacked carriers of height 2/(n − 1); PD: all in phase, POD: the lower half mirrored
  function carriers(n, mf, arr, x) { const c = []; for (let j = 0; j < n - 1; j++) { const t = tri(mf * x), low = j < (n - 1) / 2; c.push(-1 + (2 * (j + (arr === 'POD' && low && n > 2 ? 1 - t : t))) / (n - 1)); } return c; }
  function leg(n, m, mf, arr, ph) { const y = new Float64Array(N); for (let k = 0; k < N; k++) { const r = m * Math.sin(TAU * (k / N - ph / 3)); let l = 0; for (const c of carriers(n, mf, arr, k / N)) if (r > c) l++; y[k] = (-1 + (2 * l) / (n - 1)) * VH; } return y; }
  SIMS.mlpwm = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 620,
    ctl: [{ id: 'n', type: 'seg', label: 'Levels', options: [[2, '2'], [3, '3'], [5, '5']], value: 2 }, { id: 'a', type: 'seg', label: 'Carriers, lower half', options: [['PD', 'PD, in phase'], ['POD', 'POD, mirrored']], value: 'PD' }, { id: 'm', label: 'Modulation index m', min: 0.1, max: 1, step: 0.05, value: 0.9, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 's', label: 'Voltage step' }, { id: 'v', label: 'Fundamental, phase' }, { id: 'j', label: 'THD of v<sub>aO</sub>' }, { id: 't', label: 'THD of v<sub>ab</sub>' }],
    steps: [{ n: 2, a: 'PD' }, { n: 3, a: 'PD' }, { n: 3, a: 'POD' }, { n: 5, a: 'PD' }], live: 14, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau),
    draw({ ctx, cv, P, ro }) {
      const mf = 15, a = leg(P.n, P.m, mf, P.a, 0), b = leg(P.n, P.m, mf, P.a, 1), ab = a.map((v, k) => v - b[k]), cs = Array.from({ length: P.n - 1 }, () => []), xs = [], st = 800 / (P.n - 1);
      for (let k = 0; k <= mf * 2; k++) { xs.push((360 * k) / (2 * mf)); carriers(P.n, mf, P.a, (k + 1e-9) / (2 * mf)).forEach((c, j) => cs[j].push(c)); }
      const lv = (V, q) => { const o = []; for (let v = -V; v <= V + 1; v += q) o.push([v, (v < 0 ? '−' : '') + Math.abs(v)]); return o; };
      const g = K.stack(ctx, { x: 124, y: 6, w: cv.w - 138, h: cv.h - 42 }, { xlim: [0, 360], xticks: DEG, labx: 70, fs: 18, rows: [
        { lab: 'r, c', h: 1.15, ylim: [-1.08, 1.08], yticks: [[1, '1'], [-1, '−1']], s: cs.map((y) => ({ x: xs, y, color: col('--off'), width: 1.6, nodot: true })).concat([{ x: X, y: X.map((d) => P.m * Math.sin((d * PI) / 180)), color: col('--accent'), width: 3.6 }]) },
        { lab: 'v_{aO}', ylim: [-450, 450], yticks: lv(400, P.n === 5 ? 400 : st), s: [{ x: X, y: wrap(a), step: 1, width: 2.2 }] },
        { lab: 'v_{ab}', h: 1.25, color: col('--s1'), ylim: [-880, 880], yticks: lv(800, 800), s: [{ x: X, y: wrap(ab), step: 1, width: 2.2, color: col('--s1') }] }] });
      ro.s(Math.round(st) + ' V'); ro.v(Math.round(K.harmonics(a)[1]) + ' V'); ro.t((100 * thd(ab)).toFixed(0) + ' %'); ro.j((100 * thd(a)).toFixed(0) + ' %'); return g;
    },
  });

  // ---------------- overmodulation and injection, switching-period averages ----------------
  function refs(m, kind) { // three references, offset and clipped averages, in units of V_dc/2
    const r = [[], [], []], z = [], c = [[], [], []]; let pk = 0;
    for (let k = 0; k < N; k++) { const v = [0, 1, 2].map((x) => m * Math.sin(TAU * (k / N - x / 3))), o = kind === 'mm' ? -(Math.max(...v) + Math.min(...v)) / 2 : kind === 'h3' ? (m / 6) * Math.sin((3 * TAU * k) / N) : 0; z.push(o); v.forEach((q, x) => { const w = q + o; pk = Math.max(pk, Math.abs(w)); r[x].push(w); c[x].push(K.clamp(w, -1, 1)); }); }
    return { r, z, c, pk };
  }
  SIMS.mlinj = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 620,
    ctl: [{ id: 'k', type: 'seg', label: 'Offset r<sub>0</sub>', options: [['none', 'none'], ['mm', 'min-max'], ['h3', '3rd harmonic']], value: 'none' }, { id: 'm', label: 'Modulation index m', min: 0.5, max: 2, step: 0.005, value: 1, fmt: (v) => v.toFixed(3) }],
    ro: [{ id: 'v', label: 'Phase fundamental' }, { id: 'w', label: 'Asked for' }, { id: 'p', label: 'Peak of |r|' }, { id: 't', label: 'Low-order THD, v<sub>ab</sub>' }],
    text: 'Limit: |r| ≤ 1 (on-time 0 to 100 %).',
    steps: [{ k: 'none', m: 1 }, { k: 'none', m: 1.3 }, { k: 'none', m: 1.15 }, { k: 'mm', m: 1.15 }], live: 9, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau),
    draw({ ctx, cv, P, ro }) {
      const q = refs(P.m, P.k), C = PH3(), clip = q.pk > 1.0005, ab = Float64Array.from(q.c[0], (v, k) => (v - q.c[1][k]) * VH), id = q.r[0].map((v, k) => (v - q.r[1][k]) * VH);
      const top = Math.max(1.3, P.m * 1.05), red = col('--bad');
      const g = K.stack(ctx, { x: 124, y: 6, w: cv.w - 138, h: cv.h - 42 }, { xlim: [0, 360], xticks: DEG, labx: 70, fs: 18, rows: [
        { lab: 'r', h: 1.7, ylim: [-top, top], yticks: [[1, '1', 1], [-1, '−1', 1]], s: [{ x: X, y: wrap(q.z), color: col('--muted'), width: 2.4, dash: [8, 5] }].concat([2, 1, 0].flatMap((x) => (clip ? [{ x: X, y: wrap(q.r[x]), color: C[x], width: 1.6, dash: [6, 5] }] : []).concat([{ x: X, y: wrap(q.c[x]), color: C[x], width: x ? 2.6 : 4 }]))) },
        { lab: 'v_{ab}', h: 1.1, ylim: [-900, 900], yticks: [[800, '800 V'], [-800, '−800']], s: (clip ? [{ x: X, y: wrap(id), color: col('--off'), width: 2, dash: [6, 5] }] : []).concat([{ x: X, y: wrap(ab), width: 3 }]) }] });
      const a = K.harmonics(Float64Array.from(q.c[0], (v) => v * VH)), t = thd(ab);
      ro.v(Math.round(a[1]) + ' V', clip ? '' : 'good'); ro.w(Math.round(P.m * VH) + ' V'); ro.p(q.pk.toFixed(2), clip ? 'warn' : 'good'); ro.t((100 * t).toFixed(1) + ' %', t > 0.002 ? 'warn' : 'good'); return g;
    },
  });

  // ---------------- balancing ----------------
  /* neutral point: a leg sits at O for 1 − |r| of the period; i_O (out of O) = Σ(1 − |r_x|)·i_x and C·d(v_C1 − v_C2)/dt = i_O.
     flying capacitor: 0 V for 1 − |r| of the period; state 10 charges with +i_a, state 01 with −i_a. */
  function npSim(on, bleed) {
    const C = 4.7e-3, I = 50, m = 0.8, dt = 5e-5, n = 4000, x = [], v1 = [], v2 = [], r0 = []; let dv = 40, it = 0;
    for (let k = 0; k <= n; k++) {
      const t = k * dt; let z = 0; if (on && t >= 0.04) { const u = 0.0015 * dv + it; z = K.clamp(u, -0.2, 0.2); if (z === u) it += 0.03 * dv * dt; }
      let io = 0; for (let p = 0; p < 3; p++) { const w = Math.sin(TAU * (50 * t - p / 3)); io += (1 - Math.min(1, Math.abs(m * w + z))) * I * w; }
      if (k % 4 === 0) { x.push(t * 1000); v1.push(400 + dv / 2); v2.push(400 - dv / 2); r0.push(z); }
      dv += ((io - bleed) / C) * dt;
    }
    return { x, v1, v2, r0 };
  }
  function fcSim(on) {
    const C = 1e-3, I = 50, m = 0.8, Ts = 2e-4, n = 200, x = [], v = [], st = []; let vf = 340;
    for (let k = 0; k <= n; k++) {
      const t = k * Ts, w = Math.sin(TAU * 50 * t), i = I * w, q = on && t >= 0.01 ? (i * (400 - vf) > 0 ? 1 : -1) : k % 2 ? -1 : 1;
      x.push(t * 1000); v.push(vf); st.push(q); vf += (q * i * (1 - m * Math.abs(w)) * Ts) / C;
    }
    return { x, v, st };
  }
  SIMS.mlbal = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 600,
    ctl: [{ id: 'c', type: 'seg', label: 'Capacitor', options: [['np', 'NPC midpoint'], ['fc', 'flying capacitor']], value: 'np' }, { id: 'o', type: 'seg', label: 'Balancing', options: [[0, 'off'], [1, 'on']], value: 0 }, { id: 'b', label: 'Leakage of C<sub>1</sub> (NPC)', min: 0, max: 3, step: 0.5, value: 0, fmt: (v) => v.toFixed(1) + ' A' }],
    text: ' ',
    steps: [{ c: 'np', o: 0 }, { c: 'np', o: 1 }, { c: 'fc', o: 0 }, { c: 'fc', o: 1 }], live: 8,
    over({ ctx, g, tau }) { // the part not reached yet stays pale; the last quarter holds the finished plot
      const [a, b] = g.o.xlim, x = a + (b - a) * Math.min(1, tau / 0.75), X0 = g.X(x); if (tau > 0.75) return;
      ctx.save(); ctx.globalAlpha = 0.82; ctx.fillStyle = col('--paper'); ctx.fillRect(X0, g.box.y - 4, g.box.x + g.box.w - X0 + 8, g.box.h + 8); ctx.restore(); K.cursor(ctx, g, x);
    },
    draw({ ctx, cv, P }) {
      const box = { x: 124, y: 8, w: cv.w - 138, h: cv.h - 60 }, cap = host.querySelector('.modecap'), ac = col('--accent'), b = col('--s1');
      if (P.c === 'np') {
        const q = npSim(P.o, P.b);
        cap.innerHTML = P.o ? 'On at 40 ms: a PI controller turns v<sub>C1</sub> − v<sub>C2</sub> into the offset <b>r<sub>0</sub></b>. The 150 Hz ripple stays.' : 'C<sub>1</sub> starts 40 V above C<sub>2</sub>. Nothing pulls it back.';
        const g = K.stack(ctx, box, { xlim: [0, 200], xticks: [0, 40, 80, 120, 160, 200].map((v) => [v, v + '']), xlabel: 'time, ms', labx: 76, fs: 18, rows: [
          { lab: 'v_C', h: 2, ylim: [355, 445], yticks: [[440, '440'], [420, '420'], [400, '400 V', 1], [380, '380'], [360, '360']], s: [{ x: q.x, y: q.v1, color: ac, width: 3.4 }, { x: q.x, y: q.v2, color: b, width: 3.4 }] },
          { lab: 'r_0', ylim: [-0.08, 0.08], yticks: [[0.05, '0.05'], [-0.05, '−0.05']], s: [{ x: q.x, y: q.r0, width: 3 }] }] });
        ctx.font = '700 20px ' + K.font; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillStyle = ac; K.ctext(ctx, 'v_{C1}', g.X(3), g.rows[0].Y(428)); ctx.fillStyle = b; K.ctext(ctx, 'v_{C2}', g.X(3), g.rows[0].Y(362)); return g;
      } else {
        const q = fcSim(P.o);
        cap.innerHTML = P.o ? 'On at 10 ms: too low, take the state that <b>charges</b>; too high, the one that discharges.' : 'States 10 and 01 in turn: the 60 V error <b>stays</b>.';
        return K.stack(ctx, box, { xlim: [0, 40], xticks: [0, 10, 20, 30, 40].map((v) => [v, v + '']), xlabel: 'time, ms', labx: 76, fs: 18, rows: [
          { lab: 'v_{fc}', h: 2, ylim: [320, 420], yticks: [[400, '400 V', 1], [340, '340']], s: [{ x: q.x, y: q.v, color: ac, width: 3.4 }] },
          { lab: 'state', ylim: [-1.3, 1.3], yticks: [[1, '10'], [-1, '01']], s: [{ x: q.x, y: q.st, step: 1, width: 1.8 }] }] });
      }
    },
  });

  // ---------------- grid current: phasors ----------------
  const E = (400 * Math.SQRT2) / Math.sqrt(3), XL = TAU * 50 * 2e-3;
  function flow(d, a) { const V = E * a, v = [V * Math.cos(d), V * Math.sin(d)], dv = [v[0] - E, v[1]], i = [dv[1] / XL, -dv[0] / XL]; return { v, i, P: 1.5 * E * i[0], Q: -1.5 * E * i[1], I: Math.hypot(...i) }; } // I = (V − E)/(jX)
  SIMS.mlgrid = (host, cfg) => K.lab(host, {
    side: 300, w: 380, h: cfg.h || 500,
    ctl: [{ id: 'd', label: 'Angle δ', min: -5, max: 5, step: 0.5, value: 0, fmt: (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '°' }, { id: 'a', label: 'Size V / E', min: 0.9, max: 1.1, step: 0.01, value: 1, fmt: (v) => v.toFixed(2) }],
    ro: [{ id: 'p', label: 'P to the grid', wide: 1 }, { id: 'q', label: 'Q to the grid', wide: 1 }, { id: 'i', label: 'Peak current', wide: 1 }],
    steps: [{ d: 0, a: 1 }, { d: 3, a: 1 }, { d: 0, a: 1.05 }], live: 6, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau),
    draw({ ctx, cv, P, ro }) {
      const f = flow((P.d * PI) / 180, P.a), x = [], e = [], v = [], i = [], f1 = (q) => (q > 0.05 ? '+' : q < -0.05 ? '−' : '') + Math.abs(q).toFixed(1);
      for (let k = 0; k <= 360; k += 2) { const t = (k * PI) / 180, w = (z) => z[0] * Math.cos(t) - z[1] * Math.sin(t); x.push(k); e.push(E * Math.cos(t)); v.push(w(f.v)); i.push(w(f.i)); }
      const dif = v.map((q, k) => q - e[k]);
      const g = K.stack(ctx, { x: 76, y: 6, w: cv.w - 84, h: cv.h - 40 }, { xlim: [0, 360], xticks: [[0, '0'], [180, '180°'], [360, '']], labx: 40, fs: 18, rows: [
        { lab: 'v, e', ylim: [-370, 370], h: 1.3, s: [{ x, y: v, color: col('--accent'), width: 4 }, { x, y: e, color: col('--s1'), width: 2.6, dash: [9, 6] }] },
        { lab: 'v − e', ylim: [-50, 50], s: [{ x, y: dif, width: 3 }] },
        { lab: 'i', color: col('--s3'), ylim: [-90, 90], s: [{ x, y: i, color: col('--s3'), width: 3.4 }] }] });
      ro.p(f1(f.P / 1000) + ' kW', Math.abs(f.P) > 500 ? 'good' : ''); ro.q(f1(f.Q / 1000) + ' kvar'); ro.i(f.I.toFixed(0) + ' A'); return g;
    },
  });
  // control structure, one block group per step
  SIMS.mlctl = function (host) {
    const svg = s('svg', { class: 'sch', viewBox: '0 0 720 470', role: 'img', 'aria-label': 'Grid-following control structure' }), G = [0, 1, 2, 3].map(() => s('g', { style: 'transition:opacity .3s' }));
    const box = (g, x, y, w, hh, t, acc) => { const q = s('g', {}, s('rect', { class: 'box', x: x - w / 2, y: y - hh / 2, width: w, height: hh, rx: 4, style: acc ? 'stroke:var(--accent);stroke-width:3' : '' })); t.split('\n').forEach((l, i, a) => q.append(K.stext({ class: 'lbl', x, y: y + 6 + (i - (a.length - 1) / 2) * 22, 'text-anchor': 'middle' }, l))); G[g].append(q); };
    const ar = (g, pts) => { const n = pts.length, a = pts[n - 2], b = pts[n - 1], t = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / PI; G[g].append(s('polyline', { class: 'wire', points: K.pts(pts) }), s('path', { d: 'M-12,-6 L0,0 L-12,6 Z', fill: 'var(--ink2)', transform: `translate(${b[0]},${b[1]}) rotate(${t})` })); };
    const tx = (g, x, y, t, an) => G[g].append(K.stext({ class: 'vtxt', x, y, 'text-anchor': an || 'middle' }, t));
    box(0, 360, 60, 170, 64, 'converter\n+ filter'); box(0, 620, 60, 110, 64, 'grid'); ar(0, [[445, 60], [565, 60]]); tx(0, 505, 48, 'i_{abc}');
    box(0, 610, 190, 170, 64, 'PLL,\nabc → dq'); ar(0, [[505, 60], [505, 176], [525, 176]]); ar(0, [[620, 92], [620, 158]]); tx(0, 630, 130, 'e_{abc}', 'start');
    box(1, 500, 330, 150, 64, 'current PIs\nd and q', 1); ar(1, [[610, 222], [610, 330], [575, 330]]); tx(1, 620, 290, 'i_d, i_q', 'start');
    box(1, 270, 330, 130, 64, 'dq → abc'); ar(1, [[425, 330], [335, 330]]); tx(1, 380, 318, 'v_{dq}*');
    box(1, 100, 190, 150, 64, 'PD carriers'); ar(1, [[205, 330], [100, 330], [100, 222]]); tx(1, 150, 318, 'r_{abc}'); ar(1, [[100, 158], [100, 60], [275, 60]]); tx(1, 180, 48, 'gates');
    box(2, 330, 440, 170, 50, 'DC-voltage PI', 1); ar(2, [[415, 440], [500, 440], [500, 362]]); tx(2, 510, 420, 'i_d*', 'start'); ar(2, [[185, 440], [245, 440]]); tx(2, 174, 446, 'v_{dc}', 'end');
    box(3, 330, 190, 170, 64, 'midpoint PI,\nmin-max', 1); ar(3, [[245, 190], [175, 190]]); tx(3, 211, 178, 'r_0'); ar(3, [[330, 92], [330, 158]]); tx(3, 340, 132, 'v_{C1} − v_{C2}', 'start');
    svg.append(...G); host.append(svg); host.style.minHeight = '0'; svg.style.height = '100%'; svg.style.display = 'block';
    return { steps: 3, step(k) { G.forEach((g, i) => (g.style.opacity = i <= k ? 1 : 0.12)); } };
  };

  // ---------------- cascaded H-bridge: one phase, two cells ----------------
  const parts = [], wires = [], dots = [], Y0 = [20, 262], cellx = { E: 70, A: 200, B: 330, o: 440 };
  Y0.forEach((y, q) => {
    const n = q + 1, sw = (id, x, yy, o) => parts.push(['sw', id + n, x, yy, Object.assign({ len: 80, k: 0.72, sym: 'igbt', lab: id }, o || {})]);
    parts.push(['V', 'E' + n, cellx.E, y + 103, { len: 80, lab: 'E', side: 'left' }]);
    sw('S_1', cellx.A, y + 40); sw('S_4', cellx.A, y + 166); sw('S_3', cellx.B, y + 40); sw('S_2', cellx.B, y + 166);
    wires.push([[cellx.B, y], [cellx.E, y], `E${n}.a`], [[cellx.B, y + 206], [cellx.E, y + 206], `E${n}.b`], [`S_1${n}.b`, `S_4${n}.a`], [`S_3${n}.b`, `S_2${n}.a`]);
    dots.push([cellx.A, y], [cellx.A, y + 206], [cellx.A, y + 92], [cellx.B, y + 114]);
  });
  const yA = Y0.map((y) => y + 92), yB = Y0.map((y) => y + 114), xo = cellx.o;
  wires.push([[cellx.A, yA[0]], [xo, yA[0]]], [[cellx.B, yB[0]], [xo, yB[0]], [xo, yA[1]], [cellx.A, yA[1]]], [[cellx.B, yB[1]], [xo, yB[1]]]);
  // cell states for i > 0 (current leaves at A and returns at B)
  const CELL = {
    p: { v: 1, on: ['S_1', 'S_2'], path: (n, y) => [[cellx.B, y + 114], 'S_2' + n, [cellx.B, y + 206], [cellx.E, y + 206], 'E' + n, [cellx.E, y], [cellx.A, y], 'S_1' + n, [cellx.A, y + 92]] },
    z: { v: 0, on: ['S_1', 'S_3'], path: (n, y) => [[cellx.B, y + 114], 'S_3' + n + ':d', [cellx.B, y], [cellx.A, y], 'S_1' + n, [cellx.A, y + 92]] },
    y: { v: 0, on: ['S_2', 'S_4'], path: (n, y) => [[cellx.B, y + 114], 'S_2' + n, [cellx.B, y + 206], [cellx.A, y + 206], 'S_4' + n + ':d', [cellx.A, y + 92]] },
    n: { v: -1, on: ['S_3', 'S_4'], path: (n, y) => [[cellx.B, y + 114], 'S_3' + n + ':d', [cellx.B, y], [cellx.E, y], 'E' + n, [cellx.E, y + 206], [cellx.A, y + 206], 'S_4' + n + ':d', [cellx.A, y + 92]] },
  };
  const states = {}, list = [];
  for (const a in CELL) for (const b in CELL) {
    states[a + b] = { on: CELL[a].on.map((q) => q + 1).concat(CELL[b].on.map((q) => q + 2)),
      flow: [[[xo, yB[1]], ...CELL[b].path(2, Y0[1]), [xo, yA[1]], [xo, yB[0]], ...CELL[a].path(1, Y0[0]), [xo, yA[0]]]] };
    // i < 0: the same path backwards; every IGBT current moves to the diode beside it and back
    const back = states[a + b].flow[0].slice().reverse().map((q) => (typeof q === 'string' && q[0] === 'S' ? (q.endsWith(':d') ? q.slice(0, -2) : q + ':d') : q)), tx = (t) => [[xo + 14, 246, t, { an: 'start' }]];
    states[a + b + '-'] = { on: states[a + b].on, flow: [back], txt: tx('i < 0') }; states[a + b].txt = tx('i > 0');
    list.push({ id: a + b, v: CELL[a].v + CELL[b].v, h: [CELL[a].v, CELL[b].v] });
  }
  CIRCS.chb = { title: 'One phase of a five-level cascaded H-bridge', vb: '10 6 480 476', parts, wires, dots, terms: [[xo, yA[0], 'A', 'right'], [xo, yB[1], 'N', 'right']], states };
  const fE = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + (v ? (Math.abs(v) > 1 ? Math.abs(v) : '') + 'E' : '0');
  function pwm2() { // leg signals S1 = (r > c), S3 = (r < −c) of each cell → state letters
    const id = [], v = new Float64Array(N);
    for (let k = 0; k < N; k++) { const r = 0.8 * Math.sin((TAU * k) / N); let w = '', t = 0; for (let q = 0; q < 2; q++) { const c = 2 * tri((3 * k) / N + q / 4 + 0.25) - 1, a = r > c, b = r < -c; w += a ? (b ? 'z' : 'p') : b ? 'n' : 'y'; t += (a ? 1 : 0) - (b ? 1 : 0); } id.push(w); v[k] = t; }
    return { id, v };
  }
  SIMS.chbcell = function (host) {
    const c = CIRC.draw('chb'), LV = [2, 1, 0, -1, -2], P = { v: 2, id: 'pp', sg: '' };
    host.classList.add('sim'); host.style.gridTemplateColumns = '620px 1fr'; host.style.gap = '40px';
    const seg = K.seg({ label: 'Phase voltage v<sub>AN</sub>', options: LV.map((v) => [v, fE(v)]), value: 2, onChange: (v) => { P.v = v; P.id = list.find((q) => q.v === v).id; halt(); } });
    const red = h('div'), r1 = K.readout('Cell 1, v<sub>H1</sub>'), r2 = K.readout('Cell 2, v<sub>H2</sub>'), cnt = h('div'), cv = K.canvas(770, 150), btn = K.btn('▶ Run PWM', () => { if (R.on) halt(); else { t = 0; R.start(); lab(); } }, 'play'); btn.style.margin = '0';
    // slow PWM: two phase-shifted cells, m = 0.8, three carrier periods, current in phase with the voltage
    const W2 = pwm2(), lay = keep(cv); let g = null, t = 0;
    const lab = () => { btn.innerHTML = R.on ? '■ Stop' : '▶ Run PWM'; btn.classList.toggle('on', R.on); };
    const R = K.loop((dt) => { t = (t + dt * 18) % 360; const k = Math.min(N - 1, Math.floor((t / 360) * N)), id = W2.id[k], sg = t < 180 ? '' : '-'; if (P.id !== id || P.sg !== sg) { P.id = id; P.sg = sg; P.v = W2.v[k]; paint(); } lay.restore(); K.cursor(cv.ctx, g, t); });
    function halt() { R.stop(); lab(); P.sg = ''; paint(); wave(); }
    function wave() { cv.clear(); g = K.stack(cv.ctx, { x: 80, y: 4, w: 676, h: 112 }, { xlim: [0, 360], xticks: DEG, labx: 44, fs: 18, rows: [{ lab: 'v_{AN}', ylim: [-2.3, 2.3], yticks: [[2, '2E'], [-2, '−2E']], s: [{ x: X, y: wrap(W2.v), step: 1, width: 2.6 }] }] }); lay.save(); }
    K.onTheme(wave);
    host.append(h('div', { class: 'sim-col' }, c.el), h('div', { class: 'lab-side', style: { justifyContent: 'center', gap: '22px' } }, seg.el, red, h('div', { class: 'ro-grid', style: { gridTemplateColumns: '1fr 1fr' } }, r1.el, r2.el), cnt, h('div', {}, btn), cv.el));
    function paint() {
      const same = list.filter((q) => q.v === P.v), cur = list.find((q) => q.id === P.id); c.set(P.id + P.sg); seg.set(P.v);
      red.replaceChildren(K.seg({ label: `States that give ${fE(P.v)}: ${same.length}`, options: same.map((q, i) => [q.id, String(i + 1)]), value: P.id, onChange: (v) => { P.id = v; halt(); } }).el);
      const rows = host.closest('.slide').querySelectorAll('[data-cell]'); rows.forEach((r) => r.classList.toggle('cur', P.id.includes(r.dataset.cell)));
      r1.set(fE(cur.h[0])); r2.set(fE(cur.h[1]));
      cnt.innerHTML = `<table class="tb md"><tr><th>v<sub>AN</sub></th>${LV.map((v) => `<th class="c">${fE(v)}</th>`).join('')}</tr><tr><td>states</td>${LV.map((v) => `<td class="c"${v === P.v ? ' style="background:var(--accent-soft)"' : ''}><b>${list.filter((q) => q.v === v).length}</b></td>`).join('')}</tr></table>`;
    }
    const st = [[2, 'pp'], [1, 'pz'], [1, 'zp'], [0, 'zz'], [0, 'pn']]; paint(); wave();
    return { steps: st.length - 1, step(k) { [P.v, P.id] = st[Math.min(k, st.length - 1)]; halt(); }, stop() { if (R.on) halt(); }, toggle() { btn.click(); } };
  };

  // ---------------- cascaded H-bridge PWM, three cells ----------------
  /* PS: every cell unipolar with its own carrier pair, shifted by 360°/(2H); LS: 2H in-phase bands, cell 1 the outermost.
     Same average device frequency f_dev: PS carriers at f_dev, LS carriers at 2H·f_dev. Cell output in units of E. */
  function chb(kind, H, m, md, ph) {
    const cells = Array.from({ length: H }, () => new Int8Array(N)), v = new Float64Array(N), mf = kind === 'PS' ? md : 2 * H * md;
    for (let k = 0; k < N; k++) {
      const x = k / N, r = m * Math.sin(TAU * (x - ph / 3)); let t = 0;
      for (let q = 0; q < H; q++) {
        let o;
        if (kind === 'PS') { const c = 2 * tri(mf * x + q / (2 * H) + 0.25) - 1; o = (r > c ? 1 : 0) - (r < -c ? 1 : 0); }
        else { const c = tri(mf * x), lo = (H - 1 - q) / H; o = r > lo + c / H ? 1 : r < -lo - (1 - c) / H ? -1 : 0; }
        cells[q][k] = o; t += o;
      }
      v[k] = t;
    }
    return { cells, v, mf };
  }
  SIMS.chbpwm = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 620,
    ctl: [{ id: 'k', type: 'seg', label: 'Carriers', options: [['PS', 'phase-shifted'], ['LS', 'level-shifted']], value: 'PS' }, { id: 'm', label: 'Modulation index m<sub>a</sub>', min: 0.3, max: 1, step: 0.05, value: 0.8, fmt: (v) => v.toFixed(2) }, { id: 'f', label: 'Device frequency f<sub>dev</sub>/f<sub>1</sub>', min: 3, max: 12, step: 1, value: 3, fmt: (v) => String(v) }],
    ro: [{ id: 'g', label: 'First harmonic group' }, { id: 't', label: 'THD of v<sub>AB</sub>' }, { id: 'c', label: 'Conduction, cells 1 / 2 / 3', wide: 1 }],
    steps: [{ k: 'PS', f: 3 }, { k: 'PS', f: 10 }, { k: 'LS', f: 10 }, { k: 'LS', f: 3 }], live: 14, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau),
    draw({ ctx, cv, P, ro }) {
      const H = 3, a = chb(P.k, H, P.m, P.f, 0), b = chb(P.k, H, P.m, P.f, 1), C = PH3(), M = a.mf, xs = [], cs = [];
      const ns = Math.min(1440, M * 48); for (let k = 0; k <= ns; k++) xs.push((360 * k) / ns);
      if (P.k === 'PS') for (let q = 0; q < H; q++) for (const sg of [1, -1]) cs.push({ x: xs, y: xs.map((d) => sg * (2 * tri((M * d) / 360 + q / (2 * H) + 0.25) - 1)), color: C[q], width: 1.4, nodot: true, dash: sg < 0 ? [5, 4] : [] });
      else for (let q = 0; q < H; q++) for (const sg of [1, -1]) cs.push({ x: xs, y: xs.map((d) => { const c = tri((M * d) / 360), lo = (H - 1 - q) / H; return sg > 0 ? lo + c / H : -lo - (1 - c) / H; }), color: C[q], width: 1.2, nodot: true });
      const ref = { x: X, y: X.map((d) => P.m * Math.sin((d * PI) / 180)), width: 3.6 }, L = 118;
      const g = K.stack(ctx, { x: L, y: 6, w: cv.w - L - 12, h: 450 }, { xlim: [0, 360], xticks: DEG, labx: 60, gap: 10, fs: 18, rows: [
        { lab: 'v_m, v_{cr}', h: 2, ylim: [-1.06, 1.06], s: cs.concat([ref]) }].concat([0, 1, 2].map((q) => ({ lab: 'v_{H' + (q + 1) + '}', h: 0.7, color: C[q], ylim: [-1.2, 1.2], s: [{ x: X, y: wrap(a.cells[q]), step: 1, width: 2, color: C[q] }] })), [
        { lab: 'v_{AN}', h: 1.6, ylim: [-3.3, 3.3], yticks: [[3, '3E'], [-3, '−3E']], s: [{ x: X, y: wrap(a.v), step: 1, width: 2.4 }] }]) });
      const am = K.harmonics(a.v), nh = 100, vals = []; for (let k = 1; k <= nh; k++) vals.push((100 * am[k]) / am[1]);
      const yb = 516, hb = cv.h - yb - 52; K.bars(ctx, { x: L, y: yb, w: cv.w - L - 12, h: hb }, { n: nh, ylim: [0, 20], yticks: [[0, '0'], [20, '20 %']], labels: vals.map((_, k) => ((k + 1) % 20 ? '' : String(k + 1))), maxBar: 8, fill: 0.8, stack: [{ values: vals, color: (i) => (i ? col('--accent') : col('--ink')) }], title: '', xlabel: 'harmonic order of vAN' });
      const share = a.cells.map((c) => { let o = 0; for (const q of c) if (q) o++; return Math.round((100 * o) / N); });
      ro.g(2 * H * P.f + ' f<sub>1</sub>'); ro.t((100 * thd(Float64Array.from(a.v, (q, k) => q - b.v[k]))).toFixed(1) + ' %'); ro.c(share.map((q) => q + ' %').join(' / '), Math.max(...share) - Math.min(...share) > 15 ? 'warn' : 'good'); return g;
    },
  });

  // ---------------- equal and unequal DC voltages ----------------
  const DC = { '111': [1, 1, 1], '12': [1, 2], '13': [1, 3] };
  function ladder(E) { // states per level, both zero states of every cell counted
    let m = new Map([[0, 1]]); for (const e of E) { const n = new Map(); for (const [v, c] of m) for (const [d, w] of [[e, 1], [0, 2], [-e, 1]]) n.set(v + d, (n.get(v + d) || 0) + c * w); m = n; }
    return [...m].sort((a, b) => a[0] - b[0]);
  }
  SIMS.chbdc = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 580,
    ctl: [{ id: 'k', type: 'seg', label: 'DC voltages of the cells', options: [['111', 'E, E, E'], ['12', 'E, 2E'], ['13', 'E, 3E']], value: '111' }],
    ro: [{ id: 'c', label: 'Cells per phase' }, { id: 'l', label: 'Levels' }, { id: 's', label: 'Switching states' }, { id: 'z', label: 'Ways to make 0' }], text: ' ',
    steps: [{ k: '111' }, { k: '12' }, { k: '13' }], live: 10,
    over({ ctx, cv, g, tau }) { // the staircase now, and its level in the count below
      K.cursor(ctx, g, 360 * tau); const q = g.o.rows[0].s[1], j = g.lv.indexOf(K.at(q, 360 * tau)), n = g.lv.length, sl = (cv.w - 114) / n; if (j < 0) return;
      ctx.save(); ctx.strokeStyle = col('--accent'); ctx.lineWidth = 3; ctx.strokeRect(100 + sl * (j + 0.5) - 38, 426, 76, cv.h - 422 - 60 + 24); ctx.restore();
    },
    draw({ ctx, cv, P, ro }) {
      const L = ladder(DC[P.k]), n = L.length, top = L[n - 1][0], tot = L.reduce((a, q) => a + q[1], 0), z = L.find((q) => q[0] === 0)[1], y = X.map((d) => Math.round(0.98 * top * Math.sin((d * PI) / 180)));
      host.querySelector('.modecap').innerHTML = { 111: 'Identical cells: modular, and many redundant states.', 12: 'Seven levels from two cells. The cells are no longer interchangeable.', 13: 'Nine levels from two cells, with the least redundancy.' }[P.k];
      const g = K.stack(ctx, { x: 100, y: 6, w: cv.w - 114, h: 330 }, { xlim: [0, 360], xticks: DEG, labx: 60, fs: 18, rows: [{ lab: 'v_{AN}', ylim: [-top - 0.4, top + 0.4], yticks: [[top, top + 'E'], [-top, '−' + top + 'E']], s: [{ x: X, y: X.map((d) => 0.98 * top * Math.sin((d * PI) / 180)), color: col('--muted'), width: 2, dash: [7, 6] }, { x: X, y, step: 1, color: col('--accent'), width: 3.4 }] }] });
      K.bars(ctx, { x: 100, y: 422, w: cv.w - 114, h: cv.h - 422 - 60 }, { n, ylim: [0, 22], yticks: [[0, '0'], [10, '10'], [20, '20']], labels: L.map((q) => fE(q[0])), top: L.map((q) => String(q[1])), maxBar: 56, stack: [{ values: L.map((q) => q[1]), color: col('--s1') }], title: 'Switching states per level' });
      ro.c(String(DC[P.k].length)); ro.l(String(n), 'good'); ro.s(String(tot)); ro.z(String(z)); g.lv = L.map((q) => q[0]); return g;
    },
  });
  window.ML = { leg, refs, npSim, fcSim, flow, chb, ladder, thd };
})();
