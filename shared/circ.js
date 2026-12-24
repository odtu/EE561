/* circ.js — circuits, stacked waveforms, mode-by-mode explorers and slider labs for the EE561 course decks.
   Depends on kit.js (K). A deck registers its content in CIRCS / MODES / SIMS from its own sims.js.

   ---- circuits ----
   CIRCS.name = {
     vb: '0 0 900 520',
     parts: [ ['sw','S1',x,y,{...}], ['d','D1',x,y], ['L','L',x,y], ['C','C_o',x,y], ['R','R',x,y], ['V','V_in',x,y],
              ['I','I_o',x,y], ['xf','T',x,y,{...}], ['box','ctl',x,y,{w,h,lab}] ],
     wires: [ ['S1.b','-|','L.a'], [[x,y],[x,y]] ],      // points, 'part.a' / 'part.b' terminals, elbows '-|' or '|-'
     dots: [ [x,y], 'S1.b' ],  terms: [[x,y,'label','right|left|top|bottom']],
     labels: [ [x,y,'v_{AB}', {cls:'vtxt', an:'middle'}] ],
     states: { name: { on:['S1'], flow:[ ['V_in.a',[x,y],'S1',...] , {p:[...], c:2, arrow:false} ], dim:['L4'], txt:[[x,y,'0 V',{...}]] } },
   }
   Every two-terminal part is vertical: a = top, b = bottom. rot:-90 → a left, b right. rot:90 → a right, b left.
   A diode conducts b → a (anode b, cathode a). Horizontal diode with its anode on the left: rot:90.
   options: rot, len (terminal to terminal, default 120), k (symbol scale), lab, val (second line), side ('right'|'left'|'top'|'bottom'), sym ('mos'|'igbt'|'ideal')
   In a flow, 'S1' goes through the channel, 'S1:d' through its body diode. A name such as 'C_o' is drawn with a subscript. */
(function () {
  'use strict';
  const { h, s } = K;
  // ---------- motion: off with ?static (checks, printing); loops do not start by themselves with prefers-reduced-motion ----------
  K.still = /[?&]static/.test(location.search);
  K.calm = K.still || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  K.tween = function (sec, fn, done) { // fn(0..1, eased); returns cancel()
    if (K.calm) { fn(1); if (done) done(); return () => {}; }
    let t = 0; const L = K.loop((dt) => { t += dt; const u = Math.min(1, t / sec); fn(ease(u)); if (u >= 1) { L.stop(); if (done) done(); } }); L.start(); return () => L.stop();
  };
  // value of a sampled curve at x (step curves hold the previous sample)
  K.at = function (q, x) { const X = q.x; if (x <= X[0]) return q.y[0]; let a = 0, b = X.length - 1; if (x >= X[b]) return q.y[b]; while (b - a > 1) { const m = (a + b) >> 1; if (X[m] <= x) a = m; else b = m; } return q.step ? q.y[a] : q.y[a] + ((x - X[a]) / (X[b] - X[a] || 1)) * (q.y[b] - q.y[a]); };
  // time cursor with a dot on every curve of a K.stack figure: g = the value K.stack returned
  K.cursor = function (ctx, g, x) {
    const px = g.X(x), top = g.box.y, bot = g.box.y + g.box.h;
    ctx.save(); ctx.strokeStyle = K.css('--accent'); ctx.lineWidth = 2; ctx.globalAlpha = 0.75; ctx.beginPath(); ctx.moveTo(px, top); ctx.lineTo(px, bot); ctx.stroke(); ctx.globalAlpha = 1;
    g.o.rows.forEach((r, i) => r.s.forEach((q) => { if (q.nodot || !q.x.length) return; const y = g.rows[i].Y(K.at(q, x)); if (y < g.rows[i].top - 4 || y > g.rows[i].top + g.rows[i].h + 4) return; ctx.fillStyle = q.color || K.css('--ink'); ctx.beginPath(); ctx.arc(px, y, 7, 0, 7); ctx.fill(); ctx.fillStyle = K.css('--paper'); ctx.beginPath(); ctx.arc(px, y, 2.6, 0, 7); ctx.fill(); }));
    ctx.restore();
  };
  // keep the finished drawing so that a moving overlay costs one image copy per frame
  function layer(cv) { const c = document.createElement('canvas'); c.width = cv.el.width; c.height = cv.el.height; return { save() { const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(cv.el, 0, 0); }, restore() { cv.clear(); cv.ctx.drawImage(c, 0, 0, cv.w, cv.h); } }; }
  const CIRCS = (window.CIRCS = window.CIRCS || {});
  const MODES = (window.MODES = window.MODES || {});
  const SIMS = window.SIMS;

  // ---------- text with subscripts: "V_dc", "C_{oss}", "i_{L}(t)" ----------
  function parse(str) {
    const out = []; let i = 0, buf = '';
    str = String(str);
    while (i < str.length) {
      if (str[i] === '_' && i + 1 < str.length) {
        if (buf) out.push([buf, 0]); buf = '';
        if (str[i + 1] === '{') { const j = str.indexOf('}', i); out.push([str.slice(i + 2, j), 1]); i = j + 1; }
        else { const m = /^[A-Za-z0-9+−]+/.exec(str.slice(i + 1)); const t = m ? m[0] : str[i + 1]; out.push([t, 1]); i += 1 + t.length; }
      } else buf += str[i++];
    }
    if (buf) out.push([buf, 0]);
    return out;
  }
  K.stext = function (attrs, str) {
    const t = s('text', attrs); let down = false;
    for (const [tx, sub] of parse(str)) {
      const a = { text: tx };
      if (sub && !down) { a.dy = '0.28em'; } else if (!sub && down) a.dy = '-0.2em';
      if (sub) a['font-size'] = '72%';
      t.append(s('tspan', a)); down = !!sub;
    }
    return t;
  };
  // canvas version; honours ctx.textAlign left/center/right
  K.ctext = function (ctx, str, x, y) {
    const f = ctx.font, m = /(\d+(?:\.\d+)?)px/.exec(f), px = +m[1], small = f.replace(m[0], (px * 0.74).toFixed(1) + 'px');
    const segs = parse(str); let w = 0;
    for (const sg of segs) { ctx.font = sg[1] ? small : f; sg[2] = ctx.measureText(sg[0]).width; w += sg[2]; }
    const al = ctx.textAlign; let cx = al === 'center' ? x - w / 2 : al === 'right' || al === 'end' ? x - w : x;
    ctx.textAlign = 'left';
    for (const sg of segs) { ctx.font = sg[1] ? small : f; ctx.fillText(sg[0], cx, y + (sg[1] ? px * 0.26 : 0)); cx += sg[2]; }
    ctx.font = f; ctx.textAlign = al;
    return w;
  };

  K.shtml = (str) => parse(str).map(([x, sub]) => (sub ? '<sub>' + x + '</sub>' : x)).join('');

  // ---------- symbols, drawn vertically around (0,0); H = half length in symbol units ----------
  const coil = (H, n, dir) => { // n half-turns of radius r
    const r = 9, L = n * r; let d = `M0,${-H} V${-L}`;
    for (let i = 0; i < n; i++) d += ` a${r},${r} 0 0 ${dir > 0 ? 1 : 0} 0,${2 * r}`;
    return d + ` V${H}`;
  };
  const SYM = {
    mos: (H) => [
      ['path', { class: 'body', d: `M0,${-H} V-15 H-12` }], ['path', { class: 'body', d: `M0,${H} V15 H-12 M0,15 V0 H-12` }],
      ['path', { class: 'body chan', d: 'M-12,-21 V-9 M-12,-6 V6 M-12,9 V21' }], ['path', { class: 'arrow', d: 'M-11,0 L-3,-4 V4 Z' }],
      ['path', { class: 'body', d: 'M-19,-16 V16 M-19,0 H-31' }], ['circle', { class: 'gate', cx: -37, cy: 0, r: 6 }],
      ['path', { class: 'dio', d: 'M0,-36 H24 V36 H0' }], ['path', { class: 'dtri', d: 'M14,8 H34 L24,-8 Z' }], ['path', { class: 'dio', d: 'M13,-8 H35' }]],
    igbt: (H) => [
      ['path', { class: 'body', d: `M0,${-H} V-26 L-12,-15` }], ['path', { class: 'body chan', d: 'M-12,-19 V19' }],
      ['path', { class: 'body', d: `M-12,15 L0,26 V${H}` }], ['path', { class: 'arrow', d: 'M-1.4,24.7 L-9.3,22.9 L-3.9,17 Z' }],
      ['path', { class: 'body', d: 'M-21,-15 V15 M-21,0 H-31' }], ['circle', { class: 'gate', cx: -37, cy: 0, r: 6 }],
      ['path', { class: 'dio', d: 'M0,-42 H24 V42 H0' }], ['path', { class: 'dtri', d: 'M14,8 H34 L24,-8 Z' }], ['path', { class: 'dio', d: 'M13,-8 H35' }]],
    ideal: (H) => [
      ['path', { class: 'body', d: `M0,${-H} V-20 M0,${H} V20` }], ['path', { class: 'body chan open', d: 'M0,20 L-18,-16' }], ['path', { class: 'body chan closed', d: 'M0,20 V-20' }],
      ['circle', { class: 'gate', cx: 0, cy: -20, r: 4 }], ['circle', { class: 'gate', cx: 0, cy: 20, r: 4 }]],
  };
  const PART = {
    d: (H) => [['path', { class: 'dio', d: `M0,${-H} V${H}` }], ['path', { class: 'dtri', d: 'M-12,10 H12 L0,-10 Z' }], ['path', { class: 'dio', d: 'M-13,-10 H13' }]],
    L: (H, o) => [['path', { class: 'part', d: coil(H, o.turns || 4, o.flip ? -1 : 1) }]],
    C: (H) => [['path', { class: 'part', d: `M0,${-H} V-6 M0,6 V${H}` }], ['path', { class: 'part', style: 'stroke-width:4', d: 'M-19,-6 H19 M-19,6 H19' }]],
    R: (H) => [['path', { class: 'part', d: `M0,${-H} V-27 M0,27 V${H} M-10,-27 H10 V27 H-10 Z` }]],
    V: (H) => [['path', { class: 'part', d: `M0,${-H} V-8 M0,8 V${H}` }], ['path', { class: 'part', style: 'stroke-width:3', d: 'M-22,-8 H22' }], ['path', { class: 'part', style: 'stroke-width:5', d: 'M-12,8 H12' }]],
    S: (H) => [['path', { class: 'part', d: `M0,${-H} V-22 M0,22 V${H}` }], ['circle', { class: 'part', cx: 0, cy: 0, r: 22 }], ['path', { class: 'part', style: 'stroke-width:2', d: 'M-12,0 q6,-13 12,0 t12,0' }]],
    I: (H) => [['path', { class: 'part', d: `M0,${-H} V-22 M0,22 V${H}` }], ['circle', { class: 'part', cx: 0, cy: 0, r: 22 }], ['path', { class: 'part', style: 'stroke-width:2.4', d: 'M0,-12 V10 M-6,3 L0,11 L6,3' }]],
  };
  const ROUTE = {
    mos: (H) => [[0, -H], [0, -15], [-12, -15], [-12, 15], [0, 15], [0, H]],
    igbt: (H) => [[0, -H], [0, -26], [-12, -15], [-12, 15], [0, 26], [0, H]],
    body: (H) => [[0, H], [0, 36], [24, 36], [24, -36], [0, -36], [0, -H]],
  };

  function place(p, pt) { // symbol units → drawing
    const a = (p.rot * Math.PI) / 180, x = pt[0] * p.k, y = pt[1] * p.k;
    return [p.x + x * Math.cos(a) - y * Math.sin(a), p.y + x * Math.sin(a) + y * Math.cos(a)];
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  function build(T) {
    if (T._built) return T;
    const P = (T.P = {}); T.list = []; T.cores = [];
    const add = (kind, id, x, y, o) => {
      const p = Object.assign({ kind, id, x, y, rot: 0, len: 120, k: 1, lab: id, side: null, sym: 'mos' }, o || {});
      p.H = p.len / 2 / p.k; p.a = place(p, [0, -p.H]); p.b = place(p, [0, p.H]);
      P[id] = p; T.list.push(p); return p;
    };
    for (const [kind, id, x, y, o] of T.parts) {
      if (kind === 'xf') { // transformer: primary Tp, secondary Ts (or Ts1/Ts2 centre-tapped); o.n1/o.n2 labels, o.dot:[p,s] 'a'|'b'
        const q = Object.assign({ gap: 56, len: 120, ct: 0, ctp: 0, lab: '', dot: ['a', 'a'] }, o || {});
        const xl = x - q.gap / 2, xr = x + q.gap / 2;
        const side = (id0, xx, ct, flip, lab, sd) => {
          if (ct) { add('L', id0 + '1', xx, y - q.len / 4, { len: q.len / 2, turns: 3, flip, k: 0.9, lab: lab || '', side: sd }); add('L', id0 + '2', xx, y + q.len / 4, { len: q.len / 2, turns: 3, flip, k: 0.9, lab: '', side: sd }); }
          else add('L', id0, xx, y, { len: q.len, turns: q.turns || 5, flip, lab: lab || '', side: sd });
        };
        side(id + 'p', xl, q.ctp, false, q.n1, 'left'); side(id + 's', xr, q.ct, true, q.n2, 'right');
        const hh = (q.ct || q.ctp ? q.len / 2 : 46) - 2;
        T.cores.push({ x, y, hh, lab: q.lab });
        const dotAt = (w, end, dx) => { const p = P[w]; const e = end === 'a' ? p.y - Math.min(p.len / 2 - 6, 40) : p.y + Math.min(p.len / 2 - 6, 40); T.cores.push({ dot: [p.x + dx, e] }); };
        if (q.dot) {
          if (q.ctp) { dotAt(id + 'p1', q.dot[0], -14); dotAt(id + 'p2', q.dot[0], -14); } else dotAt(id + 'p', q.dot[0], -14);
          if (q.ct) { dotAt(id + 's1', q.dot[1], 14); dotAt(id + 's2', q.dot[1], 14); } else dotAt(id + 's', q.dot[1], 14);
        }
      } else add(kind, id, x, y, o);
    }
    T.pt = (v) => {
      if (Array.isArray(v)) return v;
      const m = /^(.*)\.([ab])$/.exec(v);
      if (!m || !P[m[1]]) throw new Error('circ: unknown terminal ' + v);
      return P[m[1]][m[2]];
    };
    T.line = (arr) => {
      const out = []; let el = null;
      for (const v of arr) {
        if (v === '-|' || v === '|-') { el = v; continue; }
        const q = T.pt(v), pr = out[out.length - 1];
        if (el && pr) { out.push(el === '-|' ? [q[0], pr[1]] : [pr[0], q[1]]); el = null; }
        out.push(q);
      }
      return out;
    };
    T.route = (arr) => { // flow: points, terminals, elbows and parts
      const out = [], use = []; let el = null;
      const items = arr.map((v) => {
        if (v === '-|' || v === '|-') return v;
        if (Array.isArray(v)) return [v];
        if (/\.[ab]$/.test(v)) return [T.pt(v)];
        const [id, how] = v.split(':'), p = P[id];
        if (!p) throw new Error('circ: unknown part ' + id);
        use.push([id, how || '']);
        let r;
        if (p.kind === 'sw') r = how === 'd' ? ROUTE.body(p.H) : p.sym === 'ideal' ? [[0, -p.H], [0, p.H]] : ROUTE[p.sym](p.H);
        else r = [[0, p.kind === 'd' ? p.H : -p.H], [0, p.kind === 'd' ? -p.H : p.H]];
        r = r.map((q) => place(p, q)); r._free = true; return r;
      });
      items.forEach((it, i) => {
        if (it === '-|' || it === '|-') { el = it; return; }
        let r = it; const pr = out[out.length - 1];
        if (r._free) {
          if (pr) { if (dist(pr, r[r.length - 1]) < dist(pr, r[0])) r = r.slice().reverse(); }
          else { let nx = items[i + 1]; if (typeof nx === 'string') nx = items[i + 2]; if (nx) { const d = (q) => Math.min(dist(q, nx[0]), dist(q, nx[nx.length - 1])); if (d(r[0]) < d(r[r.length - 1])) r = r.slice().reverse(); } }
        }
        if (el && pr) { out.push(el === '-|' ? [r[0][0], pr[1]] : [pr[0], r[0][1]]); el = null; }
        out.push(...r);
      });
      return { pts: out, use };
    };
    T._built = true;
    return T;
  }

  function labelPos(p) {
    const v = Math.abs(p.rot) % 180 === 0, k = p.k;
    const half = p.kind === 'sw' ? (p.sym === 'ideal' ? 14 : 40) : p.kind === 'V' || p.kind === 'S' || p.kind === 'I' ? 28 : p.kind === 'C' ? 25 : p.kind === 'd' ? 19 : p.kind === 'R' ? 17 : p.kind === 'box' ? 0 : 20;
    const side = p.side || (v ? 'right' : 'top');
    const gate = p.kind === 'sw' && p.sym !== 'ideal' ? 50 : half;
    if (side === 'right') return { x: p.x + half * k, y: p.y + 6, an: 'start', dy: 20 };
    if (side === 'left') return { x: p.x - gate * k, y: p.y + 6, an: 'end', dy: 20 };
    if (side === 'top') return { x: p.x, y: p.y - (half + 8) * k, an: 'middle', dy: -20 };
    return { x: p.x, y: p.y + (half + 20) * k, an: 'middle', dy: 20 };
  }

  /* draw(circuit) → { el, set(stateName) } */
  function draw(T, opt) {
    if (typeof T === 'string') { if (!CIRCS[T]) throw new Error('circ: no circuit ' + T); T = CIRCS[T]; }
    build(T); opt = opt || {};
    const svg = s('svg', { class: 'sch', viewBox: opt.vb || T.vb, role: 'img', 'aria-label': T.title || 'circuit' });
    const gW = s('g'), gG = s('g'), gD = s('g'), gF = s('g'), gT = s('g'), gS = s('g');
    svg.append(gW, gG, gD, gF, gT, gS);
    for (const w of T.wires || []) gW.append(s('polyline', { class: 'wire', points: K.pts(T.line(w)) }));
    for (const d of T.dots || []) { const q = T.pt(d); gW.append(s('circle', { class: 'dot', cx: q[0], cy: q[1], r: 4.5 })); }
    for (const c of T.cores) {
      if (c.dot) gW.append(s('circle', { class: 'dot', cx: c.dot[0], cy: c.dot[1], r: 4 }));
      else { gW.append(s('path', { class: 'core', d: `M${c.x - 5},${c.y - c.hh} V${c.y + c.hh} M${c.x + 5},${c.y - c.hh} V${c.y + c.hh}` })); if (c.lab) gT.append(K.stext({ class: 'lbl', x: c.x, y: c.y - c.hh - 12, 'text-anchor': 'middle' }, c.lab)); }
    }
    for (const t of T.terms || []) {
      gT.append(s('circle', { class: 'term', cx: t[0], cy: t[1], r: 6 }));
      if (t[2]) { const sd = t[3] || 'right', off = { right: [13, 6, 'start'], left: [-13, 6, 'end'], top: [0, -14, 'middle'], bottom: [0, 26, 'middle'] }[sd]; gT.append(K.stext({ class: 'lbl', x: t[0] + off[0], y: t[1] + off[1], 'text-anchor': off[2] }, t[2])); }
    }
    const els = {};
    for (const p of T.list) {
      if (p.kind === 'box') {
        const w = p.w || 120, hh = p.h || 60, g = s('g', {}, s('rect', { class: 'box', x: p.x - w / 2, y: p.y - hh / 2, width: w, height: hh, rx: 4 }));
        String(p.lab).split('\n').forEach((ln, i, a) => g.append(K.stext({ class: 'lbl', x: p.x, y: p.y + 6 + (i - (a.length - 1) / 2) * 21, 'text-anchor': 'middle' }, ln)));
        gD.append(g); els[p.id] = { g, p }; continue;
      }
      const isDev = p.kind === 'sw' || p.kind === 'd';
      const g = s('g', { class: isDev ? 'dev ' + (p.kind === 'd' ? 'diode' : 'sw ' + p.sym) : 'pt', transform: `translate(${p.x},${p.y}) rotate(${p.rot}) scale(${p.k})` });
      for (const [tag, at] of p.kind === 'sw' ? SYM[p.sym](p.H) : PART[p.kind](p.H, p)) g.append(s(tag, at));
      gD.append(g);
      const L = labelPos(p), tg = s('g');
      if (p.lab) tg.append(K.stext({ class: 'lbl', x: L.x + (p.dx || 0), y: L.y + (p.dy || 0) - (p.val && L.dy > 0 && (p.side || 'right') !== 'bottom' ? 8 : 0), 'text-anchor': L.an }, p.lab));
      if (p.val) tg.append(K.stext({ class: 'capv', x: L.x + (p.dx || 0), y: L.y + (p.dy || 0) + (L.dy > 0 ? L.dy - 8 : L.dy), 'text-anchor': L.an }, p.val));
      gT.append(tg);
      if (p.pol) { const q = place(p, [-26, -16]); gT.append(s('text', { class: 'lbl sm', x: q[0], y: q[1] + 5, 'text-anchor': 'middle', text: '+' })); }
      els[p.id] = { g, p, tg };
    }
    for (const [x, y, t, o] of T.labels || []) gT.append(K.stext({ class: (o && o.cls) || 'lbl', x, y, 'text-anchor': (o && o.an) || 'middle' }, t));

    let cur = null;
    function set(name) {
      cur = name;
      const st = (name && T.states && T.states[name]) || {};
      if (name && !(T.states && T.states[name])) throw new Error('circ: no state ' + name);
      gG.replaceChildren(); gF.replaceChildren(); gS.replaceChildren();
      const used = new Map();
      for (let f of st.flow || []) {
        if (Array.isArray(f)) f = { p: f };
        const { pts, use } = T.route(f.p), c = f.c && f.c > 1 ? ' f' + f.c : '';
        use.forEach(([id, how]) => used.set(id, how));
        gG.append(s('polyline', { class: 'flow-glow' + c, points: K.pts(pts) }));
        gF.append(s('polyline', { class: 'flow' + c, points: K.pts(pts) }));
        if (f.arrow !== false) { // an arrow on the longest straight segment
          let bi = 0, bl = -1;
          for (let i = 1; i < pts.length; i++) { const l = dist(pts[i - 1], pts[i]); if (l > bl) { bl = l; bi = i; } }
          const a = pts[bi - 1], b = pts[bi], r = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
          gF.append(s('path', { class: 'iarrow' + c, d: 'M-10,-9 L12,0 L-10,9 Z', transform: `translate(${(a[0] + b[0]) / 2},${(a[1] + b[1]) / 2}) rotate(${r})` }));
        }
      }
      const on = new Set(st.on || []), dim = new Set(st.dim || []), act = new Set(st.act || []);
      for (const id in els) {
        const { g, p, tg } = els[id];
        if (p.kind === 'sw') { g.classList.toggle('on', on.has(id)); g.classList.toggle('csw', used.has(id) && used.get(id) !== 'd'); g.classList.toggle('cd', used.get(id) === 'd'); }
        else if (p.kind === 'd') g.classList.toggle('cd', used.has(id));
        else if (p.kind !== 'box') g.querySelectorAll('.part').forEach((q) => q.classList.toggle('act', used.has(id) || act.has(id)));
        g.classList.toggle('dim', dim.has(id)); if (tg) tg.classList.toggle('dim', dim.has(id));
      }
      for (const [x, y, t, o] of st.txt || []) gS.append(K.stext({ class: (o && o.cls) || 'vtxt', x, y, 'text-anchor': (o && o.an) || 'middle' }, t));
      return st;
    }
    set(opt.state || null);
    return { el: svg, set, get state() { return cur; }, T };
  }
  window.CIRC = { draw, build };

  /* Switching-state table read from the circuit: one row per state, 1/0 per switch, the devices that carry current, and an optional relation.
     rows: [{ st:'stateName', t:'label', eq:'html' , k:step, g:{S1:'1 → 0'} }]   (g: a gate that changes inside the interval; also a field of a mode)   returns { el, mark(i) } */
  K.states = function (T, rows, head) {
    if (typeof T === 'string') T = CIRCS[T]; build(T);
    const sw = T.list.filter((p) => p.kind === 'sw'), nm = (p) => K.shtml(p.lab || p.id), hasEq = rows.some((q) => q.eq);
    const tb = h('table', { class: 'states' });
    tb.append(h('tr', { html: `<th>${head || 'Switching state'}</th>` + sw.map((p) => `<th class="c">${nm(p)}</th>`).join('') + '<th>Conducting</th>' + (hasEq ? '<th>Relation</th>' : '') }));
    const trs = rows.map((q) => {
      const st = T.states[q.st]; if (!st) throw new Error('states: no state ' + q.st);
      const on = new Set(st.on || []), use = new Map();
      for (const f of st.flow || []) T.route(Array.isArray(f) ? f : f.p).use.forEach(([id, how]) => { const p = T.P[id]; if (p.kind === 'sw' || p.kind === 'd') use.set(id, how); });
      const cd = [...use].sort((x, y) => T.list.indexOf(T.P[x[0]]) - T.list.indexOf(T.P[y[0]])).map(([id, how]) => nm(T.P[id]) + (how === 'd' ? ' (diode)' : '')).join(', ') || '–';
      const tr = h('tr', { html: `<td class="st">${q.t}</td>` + sw.map((p) => (q.g && q.g[p.id] ? `<td class="c g1">${q.g[p.id]}</td>` : `<td class="c ${on.has(p.id) ? 'g1' : 'g0'}">${on.has(p.id) ? 1 : 0}</td>`)).join('') + `<td>${cd}</td>` + (hasEq ? `<td class="rel">${q.eq || ''}</td>` : '') });
      tb.append(tr); return tr;
    });
    return { el: tb, mark(i) { trs.forEach((r, j) => r.classList.toggle('cur', j === i)); } };
  };
  // the strip under the figure
  const strip = (host) => { const s0 = host.closest('.slide'); let f = s0.querySelector(':scope > .fx'); if (!f) { f = h('div', { class: 'fx' }); s0.querySelector('.body').after(f); } return f; };
  /* data-sim="states" data-config='{"c":"dab","rows":[{"st":"II","t":"...","eq":"...","k":1}]}'  inside a .fx strip */
  SIMS.states = function (host, cfg) { const t = K.states(cfg.c, cfg.rows, cfg.head); host.append(t.el); return { step(k) { let j = -1; cfg.rows.forEach((q, i) => { if (q.k != null && q.k <= k) j = i; }); t.mark(j); } }; };

  const LEG = () => h('div', { class: 'schleg', html: '<span><i class="lg-gate"></i>gate signal on</span><span><i class="lg-cond"></i>carries current</span><span><i class="lg-idle"></i>no current</span><span><i class="lg-flow"></i>current path</span>' });

  /* data-sim="circ" data-config='{"c":"dab","state":"I","steps":{"0":"I","1":"II"},"legend":true}' */
  SIMS.circ = function (host, cfg) {
    host.classList.add('sim', 'sim-col'); host.style.display = 'flex'; host.style.minHeight = '0';
    const c = draw(cfg.c, { state: cfg.state, vb: cfg.vb });
    host.append(c.el); if (cfg.legend) host.append(LEG());
    const ks = Object.keys(cfg.steps || {}).map(Number).sort((a, b) => a - b);
    return { steps: ks.length ? ks[ks.length - 1] : 0, step(k) { let v = cfg.state || null; for (const q of ks) if (q <= k) v = cfg.steps[q]; c.set(v); } };
  };

  /* data-sim="circfig": a row of the same circuit in several states, each with a caption
     data-config='{"c":"buck","figs":[{"state":"on","cap":"..."},{"state":"off","cap":"...","step":1}]}'  (a fig may name its own "c") */
  SIMS.circfig = function (host, cfg) {
    host.classList.add('figrow'); host.style.gridTemplateColumns = `repeat(${cfg.cols || cfg.figs.length}, minmax(0, 1fr))`; host.style.height = '100%'; host.style.minHeight = '0';
    for (const f of cfg.figs) host.append(h('figure', Object.assign({ class: 'fig' }, f.step ? { 'data-step': f.step } : {}), draw(f.c || cfg.c, { state: f.state, vb: f.vb || cfg.vb }).el, f.cap ? h('figcaption', { html: f.cap }) : null));
    return { steps: Math.max(0, ...cfg.figs.map((f) => f.step || 0)) };
  };

  // ---------- stacked waveforms ----------
  /* K.stack(ctx, {x,y,w,h}, { xlim, xticks:[[v,'t_0']], bands:[{x0,x1,color}], cursor, gap,
       rows:[{ lab:'v_{AB}', ylim:[..], h:1 (weight), yticks:[[v,'+V']], s:[{x:[],y:[],color,width,dash,step}], fill:{x,y,color} , note }] }) → {X, rows:[{Y}]} */
  K.stack = function (ctx, box, o) {
    const { x, y, w, h: H } = box, [x0, x1] = o.xlim, X = (v) => x + ((v - x0) / (x1 - x0)) * w;
    const gap = o.gap == null ? 14 : o.gap, tot = o.rows.reduce((a, r) => a + (r.h || 1), 0), avail = H - gap * (o.rows.length - 1);
    const line = K.css('--line'), muted = K.css('--muted'), ink = K.css('--ink'), grid = K.css('--grid'), fs = o.fs || 17, res = [];
    ctx.save(); ctx.lineJoin = 'round';
    for (const b of o.bands || []) { ctx.fillStyle = b.color || 'rgba(207,10,44,.10)'; ctx.fillRect(X(b.x0), y, X(b.x1) - X(b.x0), H); }
    let yy = y;
    for (const r of o.rows) {
      const rh = (avail * (r.h || 1)) / tot, top = yy, [a, b] = r.ylim, Y = (v) => top + rh - ((v - a) / (b - a)) * rh;
      ctx.strokeStyle = grid; ctx.lineWidth = 1;
      for (const t of o.xticks || []) { ctx.beginPath(); ctx.moveTo(X(t[0]), top); ctx.lineTo(X(t[0]), top + rh); ctx.stroke(); }
      if (a <= 0 && b >= 0) { ctx.strokeStyle = line; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, Y(0)); ctx.lineTo(x + w, Y(0)); ctx.stroke(); }
      ctx.font = `600 ${fs - 3}px ${K.font}`; ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      for (const t of r.yticks || []) { K.ctext(ctx, t[1], x - 8, Y(t[0])); if (t[2]) { ctx.strokeStyle = line; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(x, Y(t[0])); ctx.lineTo(x + w, Y(t[0])); ctx.stroke(); ctx.setLineDash([]); } }
      ctx.save(); ctx.beginPath(); ctx.rect(x - 2, top - 3, w + 4, rh + 6); ctx.clip();
      for (const f of [].concat(r.fill || [])) { ctx.fillStyle = f.color; ctx.beginPath(); ctx.moveTo(X(f.x[0]), Y(0)); f.x.forEach((v, i) => ctx.lineTo(X(v), Y(f.y[i]))); ctx.lineTo(X(f.x[f.x.length - 1]), Y(0)); ctx.closePath(); ctx.fill(); }
      for (const q of r.s) {
        ctx.strokeStyle = q.color || ink; ctx.lineWidth = q.width || 2.8; ctx.setLineDash(q.dash || []); ctx.beginPath();
        for (let i = 0; i < q.x.length; i++) { const px = X(q.x[i]), py = Y(q.y[i]); if (!i) ctx.moveTo(px, py); else { if (q.step) ctx.lineTo(px, Y(q.y[i - 1])); ctx.lineTo(px, py); } }
        ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.restore();
      ctx.font = `700 ${fs}px ${K.font}`; ctx.fillStyle = r.color || ink; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      if (r.lab) K.ctext(ctx, r.lab, x - (r.yticks && r.yticks.length ? (o.labx || 70) : 14), top + rh / 2);
      res.push({ Y, top, h: rh }); yy += rh + gap;
    }
    ctx.font = `600 ${fs - 2}px ${K.font}`; ctx.fillStyle = muted; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const t of o.xticks || []) if (t[1]) K.ctext(ctx, t[1], X(t[0]), y + H + 7);
    if (o.xlabel) { ctx.textAlign = 'right'; K.ctext(ctx, o.xlabel, x + w, y + H + 28); }
    if (o.cursor != null) { ctx.strokeStyle = K.css('--accent'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(o.cursor), y); ctx.lineTo(X(o.cursor), y + H); ctx.stroke(); }
    ctx.restore();
    return { X, rows: res, o, box };
  };

  /* mode-by-mode explorer: circuit left, waveforms with the active interval shaded right, caption below the waveforms
     MODES.name = { c:'psfb', waves(){ return stack options without bands }, modes:[{ st:'m0', x0, x1, t:'Mode 0', cap:'...' }] }
     data-sim="modes" data-config='{"m":"psfb","from":0,"to":3,"schW":760,"wh":430}'   one click per mode */
  SIMS.modes = function (host, cfg) {
    const M = MODES[cfg.m]; if (!M) throw new Error('modes: no ' + cfg.m);
    const list = M.modes.slice(cfg.from || 0, cfg.to == null ? undefined : cfg.to + 1), schW = cfg.schW || 740, ww = 1472 - schW - 30;
    host.classList.add('sim'); host.style.gridTemplateColumns = `${schW}px 1fr`; host.style.gap = '30px';
    const c = draw(M.c), cv = K.canvas(ww, cfg.wh || 430), cap = h('div', { class: 'modecap' });
    host.append(h('div', { class: 'sim-col' }, c.el, LEG()), h('div', { class: 'sim-col' }, cv.el, cap));
    const short = (q) => q.n || q.t.replace(/<[^>]+>/g, '');
    const tab = cfg.table === false || M.table === false ? null : K.states(M.c, list.map((q) => ({ st: q.st, t: short(q), eq: q.eq, g: q.g })), 'Interval'); if (tab) strip(host).prepend(tab.el);
    let k = 0, geo = null, wv = null, all = false, held = false, tm = 0, shown = -1; const lay = layer(cv);
    function paint(m) {
      const acc = K.css('--accent'), o = Object.assign({}, wv || (wv = M.waves()));
      o.bands = (o.bands || []).concat([{ x0: m.x0, x1: m.x1, color: acc + '26' }]);
      cv.clear(); geo = K.stack(cv.ctx, { x: o.left || 96, y: 10, w: ww - (o.left || 96) - 12, h: cv.h - 44 }, o); lay.save();
    }
    /* a mode may carry  why:'html'  (where its equation comes from, with numbers): it is shown in the explanation column while the interval is active.
       One text size is chosen for all intervals of the slide, so that the text does not jump. */
    const ex = (host.closest('.slide') || {})._ex, why = ex && list.every((q) => q.why); let sized = false;
    const page = (m) => `<p class="wt">${m.t}</p>${m.why}`;
    function explain(m) {
      if (!why) return;
      if (!sized) { sized = true; ex._fit = true; let f = 25; for (const q of list) { ex.innerHTML = page(q); ex.style.fontSize = f + 'px'; while (f > 17 && ex.scrollHeight > ex.clientHeight + 1) { f -= 0.5; ex.style.fontSize = f + 'px'; } } }
      ex.innerHTML = page(m);
    }
    function show(i) { shown = i; if (tab) tab.mark(i); const m = list[i]; explain(m); c.set(m.st); cap.innerHTML = `<span class="mt">${m.t}</span>${why ? '' : m.cap}`; if (why) cap.style.minHeight = 0; paint(m); }
    // each interval lasts long enough to be seen: its width sets the time only between these limits
    const span = list.reduce((s, m) => s + (m.x1 - m.x0), 0) || 1, dur = list.map((m) => Math.min(4.5, Math.max(1.8, (12 * (m.x1 - m.x0)) / span)));
    const L = K.loop((dt) => {
      tm += dt; const i = shown;
      if (tm >= dur[i]) { tm = 0; if (all) { show((i + 1) % list.length); } }
      const m = list[shown]; lay.restore(); K.cursor(cv.ctx, geo, m.x0 + (m.x1 - m.x0) * Math.min(1, tm / dur[shown]));
    });
    const btn = K.btn('▶ Play the cycle', () => { if (all) { all = false; step(k = shown); } else { all = true; held = false; tm = 0; L.start(); } lab(); }, 'play');
    function lab() { btn.innerHTML = all ? '■ Stop' : '▶ Play the cycle'; btn.classList.toggle('on', all); }
    host.querySelector('.schleg').append(btn);
    function step(q) { k = Math.min(q, list.length - 1); all = false; tm = 0; lab(); show(k); if (!K.calm && !held) L.start(); }
    K.onTheme(() => { wv = null; if (shown >= 0) paint(list[shown]); });
    return { steps: list.length - 1, step, start() { if (!K.calm && shown >= 0) L.start(); }, stop() { L.stop(); all = false; held = false; lab(); },
      toggle() { if (L.on) { L.stop(); held = true; } else { held = false; L.start(); } }, reset() { btn.click(); } };
  };

  /* "what do the symbols mean": the circuit on the left shows one quantity at a time, the list on the right explains it. One click per entry.
     SYMBOLS.name = { c:'circuit', items:[{ st:'state', s:'i_m' (html), n:'name', d:'meaning', v:'value in the example' }] } */
  const SYMBOLS = (window.SYMBOLS = window.SYMBOLS || {});
  SIMS.symbols = function (host, cfg) {
    const Q = SYMBOLS[cfg.m]; if (!Q) throw new Error('symbols: no ' + cfg.m);
    host.classList.add('sim'); host.style.gridTemplateColumns = `${cfg.schW || 760}px 1fr`; host.style.gap = '34px';
    const c = draw(Q.c), rows = Q.items.map((q) => h('div', { class: 'symrow' }, h('b', { html: q.s }), h('div', { html: `<strong>${q.n}</strong> ${q.d}${q.v ? `<em>${q.v}</em>` : ''}` })));
    rows.forEach((e, i) => e.addEventListener('click', () => show(i)));
    host.append(h('div', { class: 'sim-col symfig' }, c.el), h('div', { class: 'symlist' }, rows));
    function show(i) { c.set(Q.items[i].st || null); rows.forEach((e, j) => e.classList.toggle('on', j === i)); }
    return { steps: rows.length - 1, step(k) { show(Math.min(k, rows.length - 1)); } };
  };
  // dimension line with arrowheads between x0 and x1 (pixels) and a label in the middle
  K.dim = function (ctx, x0, x1, y, lab, color) {
    ctx.save(); ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 2.2; ctx.font = '700 20px ' + K.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.moveTo(x0, y - 9); ctx.lineTo(x0, y + 9); ctx.moveTo(x1, y - 9); ctx.lineTo(x1, y + 9); ctx.stroke();
    if (x1 - x0 > 26) for (const [x, d] of [[x0, 1], [x1, -1]]) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 11 * d, y - 6); ctx.lineTo(x + 11 * d, y + 6); ctx.fill(); }
    K.ctext(ctx, lab, (x0 + x1) / 2, y - 19); ctx.restore();
  };

  /* slider lab: K.lab(host, { side:420, w, h, ctl:[{id,label,min,max,step,value,fmt} | {id,label,type:'seg',options:[[v,'t']],value}],
       ro:[{id,label}], text:'html under the controls', steps:[{id:value}], draw({ctx,cv,P,ro,css}) }) → return it from a SIMS entry
     Motion is built in: presets glide, and the ▶ of a slider sweeps it over its range (play:false on a control removes the ▶).
     For a moving overlay add  over({ctx,cv,P,ro,css,g,tau})  and live:seconds. tau runs 0..1 in a loop; g is what draw() returned,
     so with g = K.stack(...) a time cursor is  over: ({ctx,g,tau}) => K.cursor(ctx, g, x0 + (x1 - x0) * tau).  P pauses it.
     ro.id(text, 'good'|'warn'|'') sets a readout. */
  K.lab = function (host, o) {
    const side = o.side || 420, w = o.w || 1472 - side - 34, hh = o.h || 600;
    host.classList.add('sim'); host.style.gridTemplateColumns = `${side}px 1fr`; host.style.gap = '34px';
    const cv = K.canvas(w, hh), P = {}, C = {}, ro = {};
    const col = h('div', { class: 'lab-side' });
    // with:{id:value} on a slider: moving it also sets another control, so that the slider always has an effect
    const along = (c) => { for (const id in c.with || {}) if (P[id] !== c.with[id]) { P[id] = c.with[id]; C[id].set(c.with[id]); } };
    for (const c of o.ctl || []) {
      P[c.id] = c.value;
      C[c.id] = c.type === 'seg' ? K.seg({ label: c.label, options: c.options, value: c.value, onChange: (v) => { P[c.id] = v; paint(); } })
        : K.slider({ label: c.label, min: c.min, max: c.max, step: c.step, value: c.value, fmt: c.fmt, onInput: (v) => { P[c.id] = v; along(c); paint(); } });
      if (c.type !== 'seg' && c.play !== false) { const b = h('button', { type: 'button', class: 'sweep', title: 'Sweep this slider', 'aria-label': 'Sweep ' + c.id }, '▶'); b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); b.blur(); sweep(c, b); }); C[c.id].el.append(b); C[c.id].btn = b; C[c.id].input.addEventListener('pointerdown', () => halt()); }
      col.append(C[c.id].el);
    }
    if (o.ro && o.ro.length) {
      const g = h('div', { class: 'ro-grid', style: { gridTemplateColumns: o.ro.length > 1 ? '1fr 1fr' : '1fr' } });
      for (const r of o.ro) { const q = K.readout(r.label); if (r.wide) q.el.style.gridColumn = '1 / -1'; g.append(q.el); ro[r.id] = (t, cls) => { q.set(t); q.el.classList.toggle('good', cls === 'good'); q.el.classList.toggle('warn', cls === 'warn'); }; }
      col.append(g);
    }
    if (o.text) col.append(h('div', { class: 'modecap', style: { minHeight: 0 }, html: o.text }));
    host.append(col, h('div', { class: 'sim-col' }, cv.el));
    let g = null, tau = 0, cancel = null, sw = null, first = true, target = null; const lay = o.over ? layer(cv) : null;
    const args = () => ({ ctx: cv.ctx, cv, P, ro, css: K.css, g, tau });
    function paint() { cv.clear(); g = o.draw(args()); if (lay) { lay.save(); if (!K.still) o.over(args()); } }
    const snap = (c, v) => { const s0 = +c.step; const q = s0 ? c.min + Math.round((v - c.min) / s0) * s0 : v; return Math.min(c.max, Math.max(c.min, +q.toFixed(9))); };
    const spec = {}; for (const c of o.ctl || []) spec[c.id] = c;
    function halt() { if (sw) { sw.L.stop(); sw.b.textContent = '▶'; sw = null; } if (cancel) { cancel(); cancel = null; if (target) { for (const id in target) P[id] = target[id]; target = null; } } }
    function sweep(c, b) {
      const again = sw && sw.b === b; halt(); if (again) return;
      let u = Math.acos(1 - (2 * (P[c.id] - c.min)) / (c.max - c.min || 1)); // start from where the slider is
      sw = { b, L: K.loop((dt) => { u += (dt * Math.PI) / 5; const v = snap(c, c.min + ((c.max - c.min) * (1 - Math.cos(u))) / 2); if (v !== P[c.id]) { P[c.id] = v; C[c.id].set(v); along(c); paint(); } }) };
      b.textContent = '■'; sw.L.start();
    }
    const Lv = o.over ? K.loop((dt) => { tau = (tau + dt / (o.live || 6)) % 1; lay.restore(); o.over(args()); }) : null;
    K.onTheme(paint); paint();
    const st = o.steps || [];
    return {
      steps: Math.max(0, st.length - 1), P,
      step(k) {
        const q = st[Math.min(k, st.length - 1)]; if (!q) return; halt();
        const from = {}, mv = [];
        for (const id in q) { if (!first && spec[id] && spec[id].type !== 'seg' && P[id] !== q[id]) { from[id] = P[id]; mv.push(id); } else { P[id] = q[id]; C[id].set(q[id]); } }
        first = false; if (!mv.length) { paint(); return; }
        target = q;
        cancel = K.tween(0.7, (u) => { for (const id of mv) { P[id] = u >= 1 ? q[id] : snap(spec[id], from[id] + (q[id] - from[id]) * u); C[id].set(P[id]); } paint(); }, () => { cancel = null; target = null; });
      },
      start() { if (Lv && !K.calm) Lv.start(); }, stop() { halt(); if (Lv) Lv.stop(); },
      toggle() { if (Lv) { if (Lv.on) Lv.stop(); else Lv.start(); } else { const b = host.querySelector('.sweep'); if (b) b.click(); } },
    };
  };

  // small numeric helpers shared by the decks
  K.lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
  K.cx = { // complex numbers as [re, im]
    add: (a, b) => [a[0] + b[0], a[1] + b[1]], mul: (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]],
    div: (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; },
    abs: (a) => Math.hypot(a[0], a[1]), arg: (a) => Math.atan2(a[1], a[0]),
  };
  /* Bode of fn(s:[re,im]) → complex: K.bode(fn, f0, f1, n) → {f, lf, mag (dB), ph (deg, unwrapped)} */
  K.bode = function (fn, f0, f1, n) {
    const lf = K.lin(Math.log10(f0), Math.log10(f1), n || 400), f = lf.map((v) => Math.pow(10, v)), mag = [], ph = []; let last = null, off = 0;
    for (const q of f) { const g = fn([0, 2 * Math.PI * q]); mag.push(20 * Math.log10(K.cx.abs(g))); let p = (K.cx.arg(g) * 180) / Math.PI + off; if (last != null) { while (p - last > 180) { p -= 360; off -= 360; } while (p - last < -180) { p += 360; off += 360; } } ph.push(p); last = p; }
    return { f, lf, mag, ph };
  };
  /* gain crossover and margins from a bode() result of the loop gain */
  K.margins = function (b) {
    const at = (arr, i, v) => b.lf[i - 1] + ((v - arr[i - 1]) / (arr[i] - arr[i - 1])) * (b.lf[i] - b.lf[i - 1]);
    let fc = null, pm = null, f180 = null, gm = null;
    for (let i = 1; i < b.f.length; i++) {
      if (b.mag[i - 1] >= 0 && b.mag[i] < 0) { const l = at(b.mag, i, 0), t = (l - b.lf[i - 1]) / (b.lf[i] - b.lf[i - 1]); fc = Math.pow(10, l); pm = 180 + b.ph[i - 1] + t * (b.ph[i] - b.ph[i - 1]); }
      if (gm == null && b.ph[i - 1] >= -180 && b.ph[i] < -180) { const l = at(b.ph, i, -180), t = (l - b.lf[i - 1]) / (b.lf[i] - b.lf[i - 1]); f180 = Math.pow(10, l); gm = -(b.mag[i - 1] + t * (b.mag[i] - b.mag[i - 1])); }
    }
    return { fc, pm, f180, gm };
  };
})();
