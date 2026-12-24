/* Vienna rectifier: circuits and labs. Example of the source talk: 400 V, 50 Hz grid, 10 kW, V_dc = 800 V, L = 500 µH, f_sw = 50 kHz.
   Sign convention: i_x flows from the grid into the leg; u_xM is the leg voltage to the midpoint M; i_M flows into M. */
(function () {
  'use strict';
  const { h } = K, PI = Math.PI, VM = (400 * Math.SQRT2) / Math.sqrt(3), W = 2 * PI * 50, col = (n) => K.css(n);
  const PH = [0, 1, 2], cosx = (th, x) => Math.cos(th - (2 * PI * x) / 3), IPK = (P) => (2 * P) / (3 * VM);
  const pm = (v, d) => (v > 0.5 * 10 ** -(d || 0) ? '+' : v < -0.5 * 10 ** -(d || 0) ? '−' : '') + Math.abs(v).toFixed(d || 0);

  document.head.append(h('style', null, '.sch .dev.ideal.csw .gate{stroke:var(--on)}'
    + '.vtab{border-collapse:collapse;font:600 21px/1.2 var(--font);color:var(--ink2);width:100%}.vtab th,.vtab td{padding:7px 6px;text-align:center;border-bottom:1px solid var(--line)}.vtab th{font-size:18px;color:var(--muted)}.vtab td:first-child{font-weight:700}'));

  // ---------------- circuits ----------------
  const LX = [310, 400, 490], LY = [170, 240, 310], NM = ['a', 'b', 'c'], XS = 590, XM = 660, XC = 730;
  const parts = [['C', 'C_1', XC, 145, { len: 100 }], ['C', 'C_2', XC, 335, { len: 100 }], ['R', 'load', 830, 240, { len: 120 }]];
  const wires = [[[LX[0], 50], [830, 50], 'load.a'], [[LX[0], 430], [830, 430], 'load.b'], [[XC, 50], 'C_1.a'], ['C_1.b', 'C_2.a'], ['C_2.b', [XC, 430]], [[XM, 170], [XM, 310]], [[XM, 240], [XC, 240]], [[40, 170], [40, 310]]];
  const dots = [[XC, 50], [XC, 430], [XC, 240], [XM, 240], [40, 240]];
  PH.forEach((k) => {
    const n = NM[k], x = LX[k], y = LY[k];
    parts.push(['S', 'v' + n, 90, y, { rot: -90, len: 60, lab: '' }], ['L', 'L' + n, 200, y, { rot: -90, len: 90, lab: 'L' }],
      ['d', 'P' + n, x, 105, { len: 80, lab: k ? '' : 'D+' }], ['d', 'N' + n, x, 375, { len: 80, lab: k ? '' : 'D−' }], ['sw', 'S_' + n, XS, y, { rot: -90, len: 80, sym: 'ideal' }]);
    wires.push([[40, y], 'v' + n + '.a'], ['v' + n + '.b', 'L' + n + '.a'], ['L' + n + '.b', 'S_' + n + '.a'], ['S_' + n + '.b', [XM, y]], [[x, 50], 'P' + n + '.a'], ['P' + n + '.b', 'N' + n + '.a'], ['N' + n + '.b', [x, 430]]);
    dots.push([x, y]); if (k) dots.push([x, 50], [x, 430]);
  });
  const labels = [[24, 246, 'n', { cls: 'lbl', an: 'end' }], [XC + 14, 246, 'M', { an: 'start' }], [846, 56, 'P', { an: 'start' }], [846, 436, 'N', { an: 'start' }]].concat(PH.map((k) => [136, LY[k] - 10, 'v_' + NM[k]]), PH.map((k) => [LX[k] + 16, LY[k] - 9, NM[k], { an: 'start' }]));
  // every combination of current signs and switches: 'pnn010' = signs of i_a i_b i_c, then S_a S_b S_c
  const states = {};
  for (const sg of ['pnn', 'ppn', 'npn', 'npp', 'nnp', 'pnp']) for (let q = 0; q < 8; q++) {
    const S = [(q >> 2) & 1, (q >> 1) & 1, q & 1];
    states[sg + S.join('')] = {
      on: PH.filter((k) => S[k]).map((k) => 'S_' + NM[k]),
      flow: PH.map((k) => {
        const n = NM[k], x = LX[k], y = LY[k], pos = sg[k] === 'p', inn = [[40, 240], [40, y], 'v' + n, 'L' + n], seg = k === 1 ? inn.slice(1) : inn;
        const p = S[k] ? seg.concat(['S_' + n, [XM, y], [XM, 240], [XC, 240]]) : pos ? seg.concat([[x, y], 'P' + n, [x, 50], [XC, 50]]) : [[XC, 430], [x, 430], 'N' + n, [x, y], 'L' + n, 'v' + n, [40, y], [40, 240]];
        return { p: S[k] && !pos ? p.slice().reverse() : p, c: k + 1 };
      }),
    };
  }
  CIRCS.vienna = { title: 'Three-phase Vienna rectifier', vb: '4 26 878 420', parts, wires, dots, labels, states };

  const lx = 200, ly = 230;
  CIRCS.vleg = {
    title: 'One leg of the Vienna rectifier', vb: '6 24 436 408',
    parts: [['L', 'L', 105, ly, { rot: -90, len: 90 }], ['d', 'D+', lx, 125, { len: 100, side: 'left' }], ['d', 'D−', lx, 335, { len: 100, side: 'left' }], ['sw', 'S_a', 300, ly, { rot: -90, len: 90, sym: 'ideal' }], ['C', 'C_1', 400, 135, { len: 100 }], ['C', 'C_2', 400, 325, { len: 100 }]],
    wires: [[[30, ly], 'L.a'], ['L.b', 'S_a.a'], ['S_a.b', [400, ly]], ['D+.a', [lx, 40], [400, 40], 'C_1.a'], ['D+.b', 'D−.a'], ['C_1.b', 'C_2.a'], ['C_2.b', [400, 420], [lx, 420], 'D−.b']],
    dots: [[lx, ly], [400, ly]], terms: [[30, ly, 'v_a', 'top']],
    labels: [[lx + 14, ly - 12, 'a', { an: 'start' }], [418, ly + 6, 'M', { an: 'start' }], [418, 46, 'P', { an: 'start' }], [418, 426, 'N', { an: 'start' }]],
    states: {
      on: { on: ['S_a'], flow: [[[30, ly], 'L', [lx, ly], 'S_a', [400, ly]]] },
      pos: { flow: [[[30, ly], 'L', [lx, ly], 'D+', [lx, 40], [400, 40], 'C_1', [400, ly]]] },
      onneg: { on: ['S_a'], flow: [[[400, ly], 'S_a', [lx, ly], 'L', [30, ly]]] },
      neg: { flow: [[[400, ly], 'C_2', [400, 420], [lx, 420], 'D−', [lx, ly], 'L', [30, ly]]] },
    },
  };

  // the leg with everything the symbols need: grid neutral n on the left, midpoint M on the right, no wire between them
  const sy = 230, xa = 285, xm = 480, SF = [[50, sy], 'v_a', 'L', [xa, sy]], T = (x, y, t, o) => [x, y, t, o || {}], G = { an: 'start' };
  CIRCS.vsym = {
    title: 'One leg with all quantities', vb: '6 12 622 470',
    parts: [['S', 'v_a', 105, sy, { rot: -90, len: 70, lab: 'v_a' }], ['L', 'L', 205, sy, { rot: -90, len: 90 }], ['d', 'D+', xa, 125, { len: 100, side: 'left' }], ['d', 'D−', xa, 335, { len: 100, side: 'left' }],
      ['sw', 'S_a', 385, sy, { rot: -90, len: 90, sym: 'ideal', lab: '' }], ['C', 'C_1', xm, 135, { len: 100, side: 'left' }], ['C', 'C_2', xm, 325, { len: 100, side: 'left' }], ['R', 'load', 560, sy, { len: 120 }]],
    wires: [[[50, sy], 'v_a.a'], ['v_a.b', 'L.a'], ['L.b', 'S_a.a'], ['S_a.b', [xm, sy]], ['D+.a', [xa, 40], [560, 40], 'load.a'], ['D+.b', 'D−.a'], [[xm, 40], 'C_1.a'], ['C_1.b', 'C_2.a'], ['C_2.b', [xm, 420]], ['D−.b', [xa, 420], [560, 420], 'load.b'], [[50, sy], [50, 400]]],
    dots: [[50, sy], [xa, sy], [xm, sy], [xm, 40], [xm, 420]], terms: [[50, 400, 'phases b, c', 'bottom']],
    labels: [[36, sy + 6, 'n', { an: 'end' }], [xa + 12, sy + 26, 'a', G], [xm + 14, sy + 6, 'M', G], [574, 46, 'P', G], [574, 426, 'N', G], [385, 266, 'S_a', {}]],
    states: {
      va: { act: ['v_a'], txt: [T(66, 192, '−'), T(146, 192, '+')] },
      ia: { flow: [{ p: SF }], txt: [T(205, 176, 'i_a')] },
      sa: { on: ['S_a'], txt: [T(382, 200, 'S_a = 1: closed')] },
      vdc: { act: ['C_1', 'C_2'], txt: [T(506, 102, '+', G), T(506, 141, 'v_{C1}', G), T(506, 184, '−', G), T(506, 292, '+', G), T(506, 331, 'v_{C2}', G), T(506, 374, '−', G)] },
      mn: { txt: [T(50, 206, 'n'), T(xm + 14, 206, 'M', G), T(200, 462, 'no wire between n and M')] },
      uam: { txt: [T(306, 212, '+'), T(385, 206, 'u_{aM}'), T(462, 212, '−')] },
      umn: { txt: [T(64, 292, '−', G), T(168, 292, 'u_{Mn}: n to M'), T(466, 290, '+', { an: 'end' })] },
      uan: { txt: [T(64, 292, '−', G), T(168, 292, 'u_{an}: n to a'), T(270, 262, '+', { an: 'end' })] },
      im: { on: ['S_a'], flow: [{ p: SF.concat(['S_a', [xm, sy]]) }], txt: [T(385, 200, 'i_M')] },
    },
  };
  // the switch to M: two MOSFETs with a common source, or one MOSFET inside a diode bridge
  CIRCS.vsw2 = {
    title: 'Two MOSFETs, common source', vb: '10 60 460 220',
    parts: [['sw', 'Q1', 150, 170, { rot: -90, len: 120, dy: -6 }], ['sw', 'Q2', 330, 170, { rot: 90, len: 120, side: 'bottom', dy: 24 }]],
    wires: [[[50, 170], 'Q1.a'], ['Q1.b', 'Q2.b'], ['Q2.a', [430, 170]]], dots: [[240, 170]], terms: [[50, 170, 'a', 'top'], [430, 170, 'M', 'top']], labels: [[240, 200, 'S', {}]],
    states: { pos: { on: ['Q1', 'Q2'], flow: [[[50, 170], 'Q1', 'Q2', [430, 170]]] }, neg: { on: ['Q1', 'Q2'], flow: [[[430, 170], 'Q2', 'Q1', [50, 170]]] }, off: {} },
  };
  CIRCS.vsw1 = {
    title: 'Diode bridge with one MOSFET', vb: '10 20 460 320',
    parts: [['d', 'D1', 120, 110, { len: 100, side: 'left' }], ['d', 'D2', 120, 250, { len: 100, side: 'left' }], ['sw', 'Q', 240, 180, { side: 'right', len: 120 }], ['d', 'D3', 370, 110, { len: 100 }], ['d', 'D4', 370, 250, { len: 100 }]],
    wires: [[[50, 180], [120, 180]], ['D1.b', 'D2.a'], ['D3.b', 'D4.a'], [[370, 180], [440, 180]], ['D1.a', [120, 40], [370, 40], 'D3.a'], ['D2.b', [120, 320], [370, 320], 'D4.b'], [[240, 40], 'Q.a'], ['Q.b', [240, 320]]],
    dots: [[120, 180], [370, 180], [240, 40], [240, 320]], terms: [[50, 180, 'a', 'top'], [440, 180, 'M', 'top']],
    states: { pos: { on: ['Q'], flow: [[[50, 180], [120, 180], 'D1', [120, 40], [240, 40], 'Q', [240, 320], [370, 320], 'D4', [370, 180], [440, 180]]] }, neg: { on: ['Q'], flow: [[[440, 180], [370, 180], 'D3', [370, 40], [240, 40], 'Q', [240, 320], [120, 320], 'D2', [120, 180], [50, 180]]] }, off: {} },
  };
  // a gate error in three kinds of leg
  const dc = [['C', 'C_1', 330, 135, { len: 100 }], ['C', 'C_2', 330, 325, { len: 100 }]], PN = [[348, 46, 'P', { an: 'start' }], [348, 426, 'N', { an: 'start' }]];
  CIRCS.vst2 = { title: 'Two-level leg', vb: '10 20 390 420', parts: [['sw', 'S1', 170, 135, { len: 100 }], ['sw', 'S2', 170, 325, { len: 100 }], ['C', 'C', 330, 230, { len: 120 }]],
    wires: [['S1.a', [170, 40], [330, 40], 'C.a'], ['S1.b', 'S2.a'], ['S2.b', [170, 420], [330, 420], 'C.b'], [[60, 230], [170, 230]]], dots: [[170, 230]], terms: [[60, 230, 'from L', 'top']], labels: PN,
    states: { bad: { on: ['S1', 'S2'], flow: [[[330, 170], [330, 40], [170, 40], 'S1', 'S2', [170, 420], [330, 420], 'C', [330, 170]]] } } };
  CIRCS.vstt = { title: 'T-type leg', vb: '10 20 390 420', parts: [['sw', 'S1', 170, 135, { len: 100 }], ['sw', 'S4', 170, 325, { len: 100 }], ['sw', 'S', 250, 230, { rot: -90, len: 90, sym: 'ideal' }]].concat(dc),
    wires: [['S1.a', [170, 40], [330, 40], 'C_1.a'], ['S1.b', 'S4.a'], ['S4.b', [170, 420], [330, 420], 'C_2.b'], ['C_1.b', 'C_2.a'], [[60, 230], 'S.a'], ['S.b', [330, 230]]], dots: [[170, 230], [330, 230]], terms: [[60, 230, 'from L', 'top']], labels: PN.concat([[348, 236, 'M', { an: 'start' }]]),
    states: { bad: { on: ['S1', 'S'], flow: [[[330, 230], 'C_1', [330, 40], [170, 40], 'S1', [170, 230], 'S', [330, 230]]] } } };
  CIRCS.vstv = { title: 'Vienna leg', vb: '10 20 390 420', parts: [['d', 'D+', 170, 135, { len: 100 }], ['d', 'D−', 170, 325, { len: 100 }], ['sw', 'S', 250, 230, { rot: -90, len: 90, sym: 'ideal' }]].concat(dc),
    wires: [['D+.a', [170, 40], [330, 40], 'C_1.a'], ['D+.b', 'D−.a'], ['D−.b', [170, 420], [330, 420], 'C_2.b'], ['C_1.b', 'C_2.a'], [[60, 230], 'S.a'], ['S.b', [330, 230]]], dots: [[170, 230], [330, 230]], terms: [[60, 230, 'from L', 'top']], labels: PN.concat([[348, 236, 'M', { an: 'start' }]]),
    states: { bad: { on: ['S'], flow: [[[60, 230], [170, 230], 'S', [330, 230]]] } } };
  // power chain
  const bx = [[90, 'grid\n400 V, 50 Hz'], [360, 'EMI filter'], [630, 'Vienna PFC\nthree-level boost'], [900, 'split DC link\n650–800 V'], [1170, 'isolated DC/DC'], [1400, 'load']];
  CIRCS.vchain = { title: 'Power chain', vb: '0 0 1472 80', parts: bx.map(([x, t], i) => ['box', 'b' + i, x, 40, { w: i === 5 ? 110 : 180, h: 66, lab: t }]), wires: bx.slice(1).map((b, i) => [[bx[i][0] + 90, 40], [b[0] - (i === 4 ? 55 : 90), 40]]),
    states: { p: { flow: bx.slice(1).map((b, i) => [[bx[i][0] + 92, 40], [b[0] - (i === 4 ? 57 : 92), 40]]) } } };

  SYMBOLS.vienna = { c: 'vsym', items: [
    { st: 'va', s: 'v<sub>a</sub>', n: 'Grid phase voltage.', d: 'Measured from the grid neutral n. A sine that the converter cannot change.', v: '327 V peak; +315 V at ωt = 15°' },
    { st: 'ia', s: 'i<sub>a</sub>', n: 'Phase current.', d: 'Through L. Positive: from the grid into the leg. An inductor current cannot jump.', v: '20.4 A peak at 10 kW; +19.7 A at 15°' },
    { st: 'sa', s: 'S<sub>a</sub>', n: 'Switch state.', d: '1: closed, node a is tied to M. 0: open, a diode must carry i<sub>a</sub>.' },
    { st: 'vdc', s: 'V<sub>dc</sub>', n: 'DC-link voltage,', d: 'v<sub>C1</sub> + v<sub>C2</sub>. Two equal capacitors split it, and M is their common point.', v: '800 V = 400 V + 400 V' },
    { st: 'mn', s: 'n, M', n: 'Two reference points.', d: 'v<sub>a</sub> is known from n, the leg voltage from M. No wire joins them, so M moves against n.' },
    { st: 'uam', s: 'u<sub>aM</sub>', n: 'Leg voltage.', d: 'From M to node a. Set by S<sub>a</sub> and by the sign of i<sub>a</sub>.', v: '+400, 0 or −400 V' },
    { st: 'umn', s: 'u<sub>Mn</sub>', n: 'Midpoint voltage.', d: 'From n to M. The mean of the three leg voltages with a minus sign.', v: '−133 V when only leg a is at P' },
    { st: 'uan', s: 'u<sub>an</sub>', n: 'Converter phase voltage.', d: 'From n to a: u<sub>aM</sub> + u<sub>Mn</sub>. L sees v<sub>a</sub> − u<sub>an</sub>.', v: '400 − 133 = +267 V in the same state' },
    { st: 'im', s: 'i<sub>M</sub>', n: 'Midpoint current.', d: 'Sum of the currents of all legs with S = 1, positive into M. It unbalances C<sub>1</sub> and C<sub>2</sub>.' },
  ] };

  /* one switching period for each current sign, at the instant with v_a = ±200 V. At 10 kW the current is then 20.4 A · 200/327 = 12.5 A.
     V_dc/2 = 400 V, L = 500 µH, T_s = 20 µs, S on for half the period.
     S on: L·di/dt = v_a. S off: L·di/dt = v_a − u_aM. Ripple 200 V · 10 µs / 500 µH = 4 A around ±12.5 A. */
  MODES.vleg = {
    c: 'vleg',
    waves() {
      // two separate curves, plus a hairline over both that carries the cursor dot
      const two = (p, q, o) => [{ ...o, x: [0, 10, 20], y: p, nodot: true }, { ...o, x: [24, 34, 44], y: q, nodot: true }, { ...o, x: [0, 10, 20, 24, 34, 44], y: p.concat(q), width: 0.01 }];
      const g = col('--good'), a = col('--accent'), y = [[400, '400 V'], [0, '0'], [-400, '−400']];
      return { left: 128, labx: 80, fs: 18, xlim: [0, 44], xticks: [[0, '0'], [10, '10'], [20, '20 µs'], [24, '0'], [34, '10'], [44, '20']], rows: [
        { lab: 'S_a', h: 0.5, color: g, ylim: [-0.15, 1.15], yticks: [[1, 'on'], [0, 'off']], s: two([1, 0, 0], [1, 0, 0], { step: 1, color: g }) },
        { lab: 'u_{aM}', ylim: [-450, 450], yticks: y, s: two([0, 400, 400], [0, -400, -400], { step: 1 }) },
        { lab: 'i_a', h: 1.4, color: a, ylim: [-17, 17], yticks: [[14.5, '14.5 A'], [10.5, '10.5'], [-10.5, '−10.5'], [-14.5, '−14.5']], s: two([10.5, 14.5, 10.5], [-10.5, -14.5, -10.5], { color: a, width: 3.6 }) }] };
    },
    modes: [
      { why: '<p><span class="q">What happens</span>S<sub>a</sub> is closed. Node a has the potential of M, so u<sub>aM</sub> = 0. The current runs through L and S<sub>a</sub> into M. Both diodes block 400 V.</p><p><span class="q">Where the equation comes from</span>Go around the loop n → v<sub>a</sub> → L → a → M. For this one-leg view M is taken at the potential of n (u<sub>Mn</sub> = 0):<span class="f">v<sub>a</sub> = L·di<sub>a</sub>/dt + u<sub>aM</sub></span>With u<sub>aM</sub> = 0 the whole grid voltage lies on L.</p><p><span class="q">With the numbers of the plot</span><span class="f">200 V / 500 µH = 0.4 A/µs</span>In 10 µs i<sub>a</sub> rises by 4 A, from 10.5 to <span class="v">14.5 A</span>.</p>', st: 'on', x0: 0, x1: 10, t: 'S on, i<sub>a</sub> > 0', n: 'S on, i<sub>a</sub> &gt; 0', eq: 'u<sub>aM</sub> = 0, &nbsp;L·di<sub>a</sub>/dt = v<sub>a</sub>', cap: 'u<sub>aM</sub> = 0. The grid voltage charges L, so i<sub>a</sub> <b>rises</b>.' },
      { why: '<p><span class="q">What happens</span>S<sub>a</sub> opens. i<sub>a</sub> cannot stop, because L holds it. It lifts node a until D+ conducts to P. No gate signal does this: the direction of the current chooses the diode.</p><p><span class="q">Where the equation comes from</span>D+ ties a to P, and P is v<sub>C1</sub> = 400 V above M. The same loop gives<span class="f">L·di<sub>a</sub>/dt = v<sub>a</sub> − V<sub>dc</sub>/2</span>This is negative, because the DC link is higher than the grid: a boost stage.</p><p><span class="q">With the numbers of the plot</span><span class="f">(200 − 400) V / 500 µH</span><span class="f">= −0.4 A/µs</span>i<sub>a</sub> falls back to <span class="v">10.5 A</span> in 10 µs. Grid and L together charge C<sub>1</sub>.</p>', st: 'pos', x0: 10, x1: 20, t: 'S off, i<sub>a</sub> > 0', n: 'S off, i<sub>a</sub> &gt; 0', eq: 'u<sub>aM</sub> = +V<sub>dc</sub>/2, &nbsp;L·di<sub>a</sub>/dt = v<sub>a</sub> − V<sub>dc</sub>/2', cap: 'i<sub>a</sub> takes D+: u<sub>aM</sub> = <b>+V<sub>dc</sub>/2</b>. L gives its energy to C<sub>1</sub>.' },
      { why: '<p><span class="q">What happens</span>Half a grid period later v<sub>a</sub> and i<sub>a</sub> are negative. S<sub>a</sub> is closed again. The current now runs from M to a. This is why the switch must conduct in both directions.</p><p><span class="q">Where the equation comes from</span>The same loop and the same u<sub>aM</sub> = 0:<span class="f">L·di<sub>a</sub>/dt = v<sub>a</sub></span>v<sub>a</sub> is negative, so i<sub>a</sub> becomes more negative.</p><p><span class="q">With the numbers of the plot</span><span class="f">−200 V / 500 µH = −0.4 A/µs</span>i<sub>a</sub> goes from −10.5 to <span class="v">−14.5 A</span>. Its size grows as before.</p>', st: 'onneg', x0: 24, x1: 34, t: 'S on, i<sub>a</sub> < 0', n: 'S on, i<sub>a</sub> &lt; 0', eq: 'u<sub>aM</sub> = 0, &nbsp;L·di<sub>a</sub>/dt = v<sub>a</sub>', cap: 'The same switch, the other direction. |i<sub>a</sub>| rises again.' },
      { why: '<p><span class="q">What happens</span>S<sub>a</sub> opens. The current still flows from the converter to the grid terminal. It pulls node a down until D− conducts from N.</p><p><span class="q">Where the equation comes from</span>D− ties a to N, and N is v<sub>C2</sub> = 400 V below M, so u<sub>aM</sub> = −V<sub>dc</sub>/2:<span class="f">L·di<sub>a</sub>/dt = v<sub>a</sub> + V<sub>dc</sub>/2</span></p><p><span class="q">With the numbers of the plot</span><span class="f">(−200 + 400) V / 500 µH</span><span class="f">= +0.4 A/µs</span>i<sub>a</sub> returns to <span class="v">−10.5 A</span>. This time C<sub>2</sub> is charged.</p>', st: 'neg', x0: 34, x1: 44, t: 'S off, i<sub>a</sub> < 0', n: 'S off, i<sub>a</sub> &lt; 0', eq: 'u<sub>aM</sub> = −V<sub>dc</sub>/2, &nbsp;L·di<sub>a</sub>/dt = v<sub>a</sub> + V<sub>dc</sub>/2', cap: 'i<sub>a</sub> takes D−: u<sub>aM</sub> = <b>−V<sub>dc</sub>/2</b>. L gives its energy to C<sub>2</sub>.' },
    ],
  };

  // a finished drawing kept aside, so that a moving overlay costs one image copy per frame
  function keep(cv) { const c = document.createElement('canvas'); c.width = cv.el.width; c.height = cv.el.height; return { save() { const q = c.getContext('2d'); q.clearRect(0, 0, c.width, c.height); q.drawImage(cv.el, 0, 0); }, restore() { cv.clear(); cv.ctx.drawImage(c, 0, 0, cv.w, cv.h); } }; }

  // the whole circuit in slow motion: one grid period with 12 carrier periods, min-max offset, in-phase carriers, V_dc = 800 V
  SIMS.vrun = function (host) {
    const c = CIRC.draw('vienna'), cv = K.canvas(1034, 150), lay = keep(cv); let t = 0, g = null, last = '';
    host.classList.add('sim', 'sim-col'); host.style.display = 'flex'; host.append(c.el, cv.el);
    function state(d) {
      const a = (d * PI) / 180 + 1e-6, v = PH.map((x) => (VM * cosx(a, x)) / 400), u0 = -(Math.max(...v) + Math.min(...v)) / 2, tri = Math.abs(((((d / 30) % 1) + 1) % 1) * 2 - 1);
      return v.map((q) => (q > 0 ? 'p' : 'n')).join('') + v.map((q) => { const u = q + u0; return u > 0 ? (u > tri ? 0 : 1) : -u > 1 - tri ? 0 : 1; }).join('');
    }
    function show() { const q = K.still ? 'pnn011' : state(t); if (q !== last) { last = q; c.set(q); } }
    function draw() {
      const x = K.lin(0, 360, 181), C = ['--flow', '--s1', '--s3'].map(col); cv.clear();
      g = K.stack(cv.ctx, { x: 70, y: 4, w: 950, h: 114 }, { xlim: [0, 360], xticks: [0, 60, 120, 180, 240, 300, 360].map((v) => [v, v + '°']), fs: 18, rows: [{ lab: 'i', ylim: [-1.2, 1.2], s: PH.map((k) => ({ x, y: x.map((d) => cosx((d * PI) / 180, k)), color: C[k], width: 3 })) }] });
      lay.save(); if (!K.still) K.cursor(cv.ctx, g, t);
    }
    const L = K.loop((dt) => { t = (t + dt * 10) % 360; show(); lay.restore(); K.cursor(cv.ctx, g, t); });
    K.onTheme(draw); draw(); show();
    return { start() { if (!K.calm) L.start(); }, stop() { L.stop(); }, toggle() { if (L.on) L.stop(); else L.start(); }, reset() { t = 0; show(); } };
  };

  // ---------------- three-phase state explorer ----------------
  function legs(th, S, P, V) {
    const i = PH.map((x) => IPK(P) * cosx(th, x)), s = i.map((v) => (v >= 0 ? 1 : -1)), u = PH.map((x) => (S[x] ? 0 : (s[x] * V) / 2)), un = -(u[0] + u[1] + u[2]) / 3;
    return { i, s, u, un, iM: PH.reduce((a, x) => a + (S[x] ? i[x] : 0), 0), iP: PH.reduce((a, x) => a + (!S[x] && s[x] > 0 ? i[x] : 0), 0) };
  }
  SIMS.vstates = function (host, cfg) {
    const c = CIRC.draw('vienna'), P = { th: 15, S: [0, 1, 1] }, caps = cfg.view === 'caps';
    host.classList.add('sim'); host.style.gridTemplateColumns = '990px 1fr'; host.style.gap = '26px';
    const th = K.slider({ label: 'Grid angle ωt', min: 0, max: 355, step: 5, value: 15, fmt: (v) => Math.round(v) + '°', onInput: (v) => { P.th = v; paint(); } });
    const seg = PH.map((k) => K.seg({ label: `S<sub>${NM[k]}</sub>`, options: [[0, 'off'], [1, 'on']], value: P.S[k], onChange: (v) => { P.S[k] = v; again(); paint(); } }));
    const tab = h('div'), im = K.readout('Current into M'), un = K.readout('u<sub>Mn</sub>'), cap = h('div', { class: 'modecap', style: { minHeight: 0 } }), cv = K.canvas(450, 130), rot = K.btn('▶ Turn the grid', () => { if (R.on) R.stop(); else R.start(); lab(); }, 'play');
    let drift = 1, cur = null; const lab = () => { rot.innerHTML = R.on ? '■ Stop' : '▶ Turn the grid'; rot.classList.toggle('on', R.on); };
    host.append(h('div', { class: 'sim-col' }, c.el), h('div', { class: 'lab-side', style: { justifyContent: 'center' } }, th.el, h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '10px' } }, seg.map((q) => q.el)), tab, caps ? null : h('div', { class: 'ro-grid', style: { gridTemplateColumns: '1fr 1fr' } }, im.el, un.el), cap, cv.el));
    th.el.append(rot); rot.style.gridColumn = '1 / -1'; rot.style.justifySelf = 'start'; rot.style.margin = '2px 0 0';
    rot.addEventListener('click', (e) => e.preventDefault());
    function paint() {
      const r = legs(((P.th + 0.01) * PI) / 180, P.S, 1e4, 800);
      c.set(r.s.map((v) => (v > 0 ? 'p' : 'n')).join('') + P.S.join(''));
      tab.innerHTML = `<table class="vtab"><tr><th></th><th>i, A</th><th>u<sub>xM</sub>, V</th><th>u<sub>xn</sub>, V</th></tr>${PH.map((x) => `<tr><td style="color:var(${['--flow', '--s1', '--s3'][x]})">${NM[x]}</td><td>${pm(r.i[x], 1)}</td><td>${pm(r.u[x])}</td><td>${pm(r.u[x] + r.un)}</td></tr>`).join('')}</table>`;
      im.set(pm(r.iM, 1) + ' A'); un.set(pm(r.un) + ' V');
      // all eight states for the present current signs
      const box = host.closest('.slide').querySelector('[data-vtab]'), ch = (q, x) => (q ? '0' : r.s[x] > 0 ? '+' : '−');
      const row = (q) => { const S = [(q >> 2) & 1, (q >> 1) & 1, q & 1], z = legs(((P.th + 0.01) * PI) / 180, S, 1e4, 800); return `<tr${S.join() === P.S.join() ? ' class="cur"' : ''}>${S.map((v) => `<td class="c g${v}">${v}</td>`).join('')}<td class="c">${S.map(ch).join(' ')}</td><td>${PH.map((x) => pm(z.u[x] + z.un)).join(' / ')}</td><td>${pm(z.un)}</td><td>${pm(z.iM, 1)}</td><td>${Math.abs(z.iM) < 0.05 ? 'none' : z.iM > 0 ? 'falls' : 'rises'}</td></tr>`; };
      const hd = '<tr><th class="c">S<sub>a</sub></th><th class="c">S<sub>b</sub></th><th class="c">S<sub>c</sub></th><th class="c">Levels</th><th>u<sub>an</sub> / u<sub>bn</sub> / u<sub>cn</sub>, V</th><th>u<sub>Mn</sub>, V</th><th>i<sub>M</sub>, A</th><th>v<sub>C1</sub></th></tr>';
      if (box) box.innerHTML = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:32px"><table class="states">${hd}${[0, 1, 2, 3].map(row).join('')}</table><table class="states">${hd}${[4, 5, 6, 7].map(row).join('')}</table></div>`;
      cur = r;
      if (caps) { // P delivers i_P, N takes back i_N; the load draws I = P/V_dc = 12.5 A
        const iN = PH.reduce((q, x) => q - (!P.S[x] && r.s[x] < 0 ? r.i[x] : 0), 0), I = 12.5; cur = { c1: r.iP - I, c2: iN - I, iM: r.iM };
        const w = (n, v, d) => `<tr><td style="text-align:left">${n}</td><td>${pm(v, 1)} A</td><td style="text-align:left;font-weight:400">${d}</td></tr>`;
        tab.innerHTML = `<table class="vtab">${w('i<sub>P</sub>', r.iP, 'S off, i &gt; 0')}${w('i<sub>N</sub>', iN, 'S off, i &lt; 0')}${w('i<sub>M</sub>', r.iM, 'S on')}${w('i<sub>C1</sub>', cur.c1, 'i<sub>P</sub> − 12.5 A')}${w('i<sub>C2</sub>', cur.c2, 'i<sub>N</sub> − 12.5 A')}</table>`;
      }
      meter();
      if (caps) { const up = (q) => (q > 0.05 ? 'charged' : q < -0.05 ? 'discharged' : 'unchanged'); cap.innerHTML = `C<sub>1</sub> is <b>${up(cur.c1)}</b>, C<sub>2</sub> is <b>${up(cur.c2)}</b>.`; return; }
      cap.innerHTML = Math.abs(r.iM) < 0.05 ? 'No current into M: C<sub>1</sub> and C<sub>2</sub> stay balanced.' : r.iM > 0 ? 'v<sub>C2</sub> <b>rises</b>, v<sub>C1</sub> <b>falls</b>.' : 'v<sub>C1</sub> <b>rises</b>, v<sub>C2</sub> <b>falls</b>.';
    }
    // the state held for 20 µs with C = 100 µF each: v_C1 and v_C2 move apart by i_M·t/C in total
    function meter() {
      const A = col('--accent'), B = col('--s1'), t = 20 * drift, k = (t * 1e-6) / 100e-6, d1 = caps ? cur.c1 * k : (-cur.iM * k) / 2, d2 = caps ? cur.c2 * k : (cur.iM * k) / 2, M = caps ? 3 : 2.4; cv.clear();
      K.stack(cv.ctx, { x: 74, y: 4, w: 326, h: 96 }, { xlim: [0, 20], xticks: [[0, '0'], [10, '10'], [20, '20 µs']], fs: 17, rows: [{ ylim: [-M, M], yticks: [[2, '402 V'], [0, '400'], [-2, '398']], s: [{ x: [0, t], y: [0, d1], color: A, width: 3.6 }, { x: [0, t], y: [0, d2], color: B, width: 3.6 }] }] });
      const q = cv.ctx; q.font = '700 17px ' + K.font; q.textAlign = 'left'; q.textBaseline = 'middle'; const Y = (v) => 52 - (v / M) * 48, tie = Math.abs(d1 - d2) < 0.36 * M ? 0.19 * M * (d1 >= d2 ? 1 : -1) : 0, mid = (d1 + d2) / 2, y1 = tie ? mid + tie : d1, y2 = tie ? mid - tie : d2; q.fillStyle = A; K.ctext(q, 'v_{C1}', 80 + (t / 20) * 326, Y(y1)); q.fillStyle = B; K.ctext(q, 'v_{C2}', 80 + (t / 20) * 326, Y(y2));
    }
    const D = K.loop((dt) => { drift += dt / 2.2; if (drift >= 1) { drift = 1; D.stop(); } meter(); });
    const again = () => { if (K.calm) { drift = 1; meter(); } else { drift = 0; D.start(); } };
    const R = K.loop((dt) => { P.th = (P.th + dt * 24) % 360; th.set(P.th); paint(); });
    K.onTheme(() => meter());
    const st = cfg.steps || [{ th: 15, S: [0, 1, 1] }, { th: 15, S: [1, 0, 0] }, { th: 15, S: [0, 0, 0] }, { th: 15, S: [1, 1, 1] }];
    paint();
    return { steps: st.length - 1, step(k) { const q = st[Math.min(k, st.length - 1)]; P.th = q.th; P.S = q.S.slice(); th.set(q.th); seg.forEach((g, x) => g.set(P.S[x])); R.stop(); lab(); again(); paint(); }, stop() { R.stop(); D.stop(); drift = 1; lab(); }, toggle() { rot.click(); } };
  };

  // ---------------- switched three-phase simulation ----------------
  // Ideal devices. Current control: u* = v − L·di*/dt + k·(i − i*), min-max offset; a leg can only make a voltage with the sign of its current.
  function simulate(P, L, fsw) {
    const Ts = 1 / fsw, per = Math.round(0.02 * fsw), sub = 20, dt = Ts / sub, V = 400, Ip = IPK(P), k = (0.35 * L) / Ts, settle = Math.round(per / 4);
    const n = per * sub, ia = new Float64Array(n), ua = new Float64Array(n), i = new Float64Array(3), v = new Float64Array(3), u = new Float64Array(3), r = new Float64Array(3), d = new Float64Array(3), off = new Float64Array(3), neg = [false, false, false];
    const C = [1, -0.5, -0.5], D = [0, Math.sqrt(3) / 2, -Math.sqrt(3) / 2]; // cos(ωt − 2πx/3) = C·cos ωt + D·sin ωt
    for (let x = 0; x < 3; x++) i[x] = Ip * (settle % per ? C[x] * Math.cos(W * settle * -Ts) + D[x] * Math.sin(W * settle * -Ts) : C[x]);
    for (let q = -settle; q < per; q++) {
      const t0 = q * Ts, c0 = Math.cos(W * t0), s0 = Math.sin(W * t0), cm = Math.cos(W * (t0 + Ts / 2)), sm = Math.sin(W * (t0 + Ts / 2));
      for (let x = 0; x < 3; x++) r[x] = VM * (C[x] * cm + D[x] * sm) + L * W * Ip * (C[x] * sm - D[x] * cm) + k * (i[x] - Ip * (C[x] * c0 + D[x] * s0));
      const u0 = -(Math.max(r[0], r[1], r[2]) + Math.min(r[0], r[1], r[2])) / 2;
      for (let x = 0; x < 3; x++) { const w = r[x] + u0; neg[x] = w < 0; d[x] = w * i[x] > 0 ? Math.min(1, Math.abs(w) / V) : 0; } // share of the period with S off
      for (let j = 0; j < sub; j++) {
        const c = Math.cos(W * (t0 + (j + 0.5) * dt)), s = Math.sin(W * (t0 + (j + 0.5) * dt)), a = Math.abs((2 * j) / sub - 1), b = Math.abs((2 * (j + 1)) / sub - 1), lo = Math.min(a, b), w = Math.abs(b - a); let fl = -1;
        for (let x = 0; x < 3; x++) { // in-phase carriers (PD): the lower half sees the inverted triangle; off = share of this sub-step with S off
          v[x] = VM * (C[x] * c + D[x] * s);
          const l = neg[x] ? 1 - lo - w : lo, o = (l + w - 1 + d[x]) / w; off[x] = o < 0 ? 0 : o > 1 ? 1 : o;
          u[x] = i[x] > 0 ? off[x] * V : i[x] < 0 ? -off[x] * V : 0; if (i[x] === 0 && off[x] > 0.5) fl = x;
        }
        if (fl >= 0) { // current at zero with S off: the leg floats until a diode turns on
          const p = (fl + 1) % 3, m = (fl + 2) % 3, node = v[fl] - (v[p] + v[m] - u[p] - u[m]) / 2;
          u[fl] = node > V ? V : node < -V ? -V : node;
        }
        const un = -(u[0] + u[1] + u[2]) / 3; let e = 0, nz = 0;
        for (let x = 0; x < 3; x++) { const p = i[x], z = p + ((v[x] - u[x] - un) / L) * dt; i[x] = (off[x] > 0.5 && p * z < 0) || (x === fl && Math.abs(z) < 1e-9) ? 0 : z; e += i[x]; if (i[x] !== 0) nz++; }
        if (nz) for (let x = 0; x < 3; x++) if (i[x] !== 0) i[x] -= e / nz;
        if (q >= 0) { ia[q * sub + j] = i[0]; ua[q * sub + j] = u[0]; }
      }
    }
    return { ia, ua, n };
  }
  // amplitude of harmonic m of a wave that spans one period
  function harm(y, m) { let a = 0, b = 0; const n = y.length, c = Math.cos((2 * PI * m) / n), s = Math.sin((2 * PI * m) / n); let p = 1, q = 0; for (let j = 0; j < n; j++) { a += y[j] * p; b += y[j] * q; const r = p * c - q * s; q = p * s + q * c; p = r; } return (2 * Math.hypot(a, b)) / n; }
  function thd40(y) { let s = 0; const a = harm(y, 1); for (let m = 2; m <= 40; m++) s += harm(y, m) ** 2; return Math.sqrt(s) / a; }
  // ripple of phase a: largest peak-to-peak deviation from the sine inside one switching period
  function ripple(r, P, per) { const sub = r.n / per, Ip = IPK(P); let m = 0; for (let q = 0; q < per; q++) { let a = 1e9, b = -1e9; for (let j = 0; j < sub; j++) { const e = r.ia[q * sub + j] - Ip * Math.cos((2 * PI * (q * sub + j + 1)) / r.n); if (e < a) a = e; if (e > b) b = e; } if (b - a > m) m = b - a; } return m; }

  SIMS.vinput = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 560,
    ctl: [{ id: 't', type: 'seg', label: 'Front end', options: [['d', 'diode bridge'], ['v', 'Vienna']], value: 'd' }, { id: 'P', label: 'Power', min: 1, max: 10, step: 0.5, value: 10, fmt: (v) => v + ' kW' }, { id: 'f', label: 'f<sub>sw</sub> (Vienna)', min: 20, max: 70, step: 5, value: 50, fmt: (v) => v + ' kHz', with: { t: 'v' } }],
    ro: [{ id: 'thd', label: 'THD of i<sub>a</sub>' }, { id: 'pf', label: 'Power factor' }, { id: 'v', label: 'V<sub>dc</sub>', wide: 1 }],
    text: 'L = 500 µH, ideal devices. Vienna: THD up to the 40th harmonic.', live: 9, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau),
    steps: cfg.steps || [{ t: 'd', P: 10, f: 50 }, { t: 'v', P: 10, f: 50 }, { t: 'v', P: 1, f: 50 }],
    draw({ ctx, cv, P, ro }) {
      const Pw = P.P * 1000, N = 1440, x = [], y = [], va = [], ux = [], uy = [], ax = [], ay = []; let thd;
      const Ip = IPK(Pw);
      if (P.t === 'd') { // large DC choke: 120° blocks; the bridge mean voltage sets the DC current
        const Id = Pw / ((3 * Math.sqrt(3) * VM) / PI);
        for (let q = 0; q <= N; q++) { const d = (360 * q) / N, c = Math.cos((d * PI) / 180); x.push(d); va.push(VM * c); y.push(Math.abs(c) < 0.5 ? 0 : Math.sign(c) * Id); }
        thd = Math.sqrt((PI * PI) / 9 - 1); ro.thd((100 * thd).toFixed(0) + ' %', 'warn'); ro.pf((3 / PI).toFixed(3), 'warn'); ro.v('540 V, not regulated');
      } else {
        const r = simulate(Pw, 5e-4, P.f * 1000), st = Math.max(1, Math.floor(r.n / 5000));
        for (let q = 0; q < r.n; q += st) { const d = (360 * q) / r.n; x.push(d); y.push(r.ia[q]); va.push(VM * Math.cos((d * PI) / 180)); }
        let last = null; for (let q = 0; q < r.n; q++) { const z = Math.abs(r.ua[q]) > 200 ? Math.sign(r.ua[q]) * 400 : 0; if (z !== last) { ux.push((360 * q) / r.n); uy.push(z); last = z; } } ux.push(360); uy.push(last);
        const pr = 20; for (let q = 0; q < r.n; q += pr) { let m = 0; for (let j = 0; j < pr; j++) m += r.ua[q + j] / pr; ax.push((360 * (q + pr / 2)) / r.n); ay.push(m); }
        thd = thd40(r.ia); let p = 0, s = 0; for (let q = 0; q < r.n; q++) { p += (VM * Math.cos((2 * PI * (q + 1)) / r.n) * r.ia[q]) / r.n; s += (r.ia[q] * r.ia[q]) / r.n; }
        ro.thd((100 * thd).toFixed(1) + ' %', thd < 0.05 ? 'good' : 'warn'); ro.pf((p / ((VM / Math.SQRT2) * Math.sqrt(s))).toFixed(3), 'good'); ro.v('800 V, regulated');
      }
      const ym = Math.max(1.45 * Ip, 1.1 * Math.max(...y.map(Math.abs))), a = Math.round(Ip), rows = [
        { lab: 'v_a', ylim: [-380, 380], yticks: [[327, '327 V'], [-327, '−327']], s: [{ x, y: va, color: col('--s1') }] },
        { lab: 'i_a', h: 1.6, color: col('--accent'), ylim: [-ym, ym], yticks: [[a, a + ' A'], [-a, '−' + a]], s: [{ x, y, color: col('--accent'), width: 2.6 }].concat(P.t === 'd' ? [{ x, y: x.map((d) => Ip * Math.cos((d * PI) / 180)), color: col('--muted'), width: 2, dash: [8, 6] }] : []) }];
      if (P.t === 'v') rows.push({ lab: 'u_{aM}', ylim: [-460, 460], yticks: [[400, '400 V'], [0, '0'], [-400, '−400']], s: [{ x: ux, y: uy, step: 1, width: 0.8, color: col('--off'), nodot: true }, { x: ax, y: ay, width: 3 }] });
      return K.stack(ctx, { x: 128, y: 8, w: cv.w - 142, h: cv.h - 50 }, { xlim: [0, 360], xticks: [0, 60, 120, 180, 240, 300, 360].map((v) => [v, v + '°']), labx: 78, fs: 18, rows });
    },
  });

  // ---------------- one leg: ripple of N levels ----------------
  // step = V/(N−1); inside a step the position δ gives Δi = step·δ(1−δ)/(L·f)
  const pos = (u, V, n) => { const st = V / (n - 1), z = (u + V / 2) / st, k = Math.min(n - 2, Math.floor(z + 1e-9)); return { st, lo: -V / 2 + k * st, d: z - k }; };
  const di = (u, V, n, L, f) => { const p = pos(u, V, n); return (p.st * p.d * (1 - p.d)) / (L * f); };
  SIMS.vripple = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 560,
    ctl: [{ id: 'u', label: 'Leg reference u*', min: 0, max: 400, step: 10, value: 200, fmt: (v) => v + ' V' }, { id: 'L', label: 'Inductance L', min: 200, max: 1000, step: 20, value: 500, fmt: (v) => v + ' µH' }, { id: 'f', label: 'f<sub>sw</sub>', min: 20, max: 100, step: 5, value: 50, fmt: (v) => v + ' kHz' }],
    ro: [{ id: 'a', label: 'Two-level, worst case' }, { id: 'b', label: 'Vienna, worst case' }, { id: 'c', label: 'Two-level, at u*' }, { id: 'd', label: 'Vienna, at u*' }],
    steps: [{ u: 0 }, { u: 200 }], live: 6, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 3 * tau),
    draw({ ctx, cv, P, ro }) {
      const V = 800, L = P.L * 1e-6, f = P.f * 1e3, big = V / (4 * L * f), ym = K.niceMax(big * 1.05), c2 = col('--ink'), c3 = col('--accent'), x0 = 92, w = cv.w - x0 - 12;
      const T = 3 / f, wave = (n) => { const p = pos(P.u, V, n), M = 1200, x = [], u = [], y = []; let i = 0; for (let q = 0; q <= M; q++) { const t = (3 * q) / M, z = Math.abs(2 * (t - Math.floor(t)) - 1); const hi = z > 1 - p.d - 1e-12 && p.d > 0, v = p.lo + (hi ? p.st : 0); x.push(t); u.push(v); y.push(i); i += ((P.u - v) / L) * (T / M); } const m = (Math.max(...y) + Math.min(...y)) / 2; return { x, u, y: y.map((q) => q - m) }; };
      const a = wave(2), b = wave(3), yh = Math.max(1, ym / 2);
      const g = K.stack(ctx, { x: x0 + 20, y: 6, w: w - 20, h: 300 }, { xlim: [0, 3], xticks: [[0, '0'], [1, 'T_s'], [2, '2T_s'], [3, '3T_s']], labx: 70, rows: [
        { lab: 'u_{aM}', ylim: [-470, 470], yticks: [[400, '400'], [-400, '−400']], s: [{ x: a.x, y: a.u, step: 1, color: c2, width: 2.2 }, { x: b.x, y: b.u, step: 1, color: c3, width: 3.4 }] },
        { lab: 'Δi', ylim: [-yh, yh], yticks: [[yh * 0.8, (yh * 0.8).toFixed(1) + ' A'], [-yh * 0.8, '−' + (yh * 0.8).toFixed(1)]], s: [{ x: a.x, y: a.y, color: c2, width: 2.2 }, { x: b.x, y: b.y, color: c3, width: 3.4 }] }] });
      const xs = K.lin(-400, 400, 321), o = K.plot(ctx, { x: x0, y: 384, w, h: cv.h - 384 - 58 }, { xlim: [-400, 400], ylim: [0, ym], xticks: [-400, -200, 0, 200, 400].map((v) => [v, (v < 0 ? '−' : '') + Math.abs(v)]), yticks: [0, 0.4 * ym, 0.8 * ym].map((v) => [v, v ? +v.toFixed(1) + ' A' : '']), xlabel: 'leg reference u*, V', title: 'Peak-to-peak ripple',
        series: [{ x: xs, y: xs.map((u) => di(u, V, 2, L, f)), color: c2, width: 3 }, { x: xs, y: xs.map((u) => di(u, V, 3, L, f)), color: c3, width: 3.6 }], legend: [['two-level', c2], ['Vienna', c3]] });
      [[2, c2], [3, c3]].forEach(([n, c]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(o.X(P.u), o.Y(di(P.u, V, n, L, f)), 8, 0, 7); ctx.fill(); });
      ro.a(big.toFixed(1) + ' A'); ro.b((big / 2).toFixed(1) + ' A', 'good'); ro.c(di(P.u, V, 2, L, f).toFixed(1) + ' A'); ro.d(di(P.u, V, 3, L, f).toFixed(1) + ' A'); return g;
    },
  });

  // ---------------- zero sequence ----------------
  const OFF = {
    none: () => 0,
    mm: (v) => -(Math.max(...v) + Math.min(...v)) / 2,
    bal: (v) => -v.reduce((s, x) => s + x * Math.abs(x), 0) / v.reduce((s, x) => s + Math.abs(x), 0), // unity power factor: i_x ∝ v_x
    dp: (v, H) => { for (const k of [0, 1, 2].sort((a, b) => Math.abs(v[b]) - Math.abs(v[a]))) { const u0 = Math.sign(v[k]) * H - v[k]; if (v.every((x) => Math.abs(x + u0) <= H + 1e-6 && (x + u0) * Math.sign(x) >= -1e-6)) return u0; } return 0; },
  };
  const VMIN = { none: 2 * VM, mm: Math.sqrt(3) * VM, bal: 592.9, dp: Math.sqrt(3) * VM };
  const ODESC = { none: 'Plain sine references.', mm: 'u<sub>0</sub> = −(max + min)/2 centres the three references.', bal: 'u<sub>0</sub> = −Σv<sub>x</sub>|i<sub>x</sub>| / Σ|i<sub>x</sub>| makes the average current into M zero.', dp: 'One leg is parked on its rail: ⅓ fewer switchings.' };
  function zero(kind, V, P) {
    const x = [], u = [[], [], []], z = [], im = [], H = V / 2, Ip = IPK(P); let sw = 0, all = 0; // loss of a commutation taken proportional to |i|
    for (let d = 0; d <= 360; d += 1) { const v = PH.map((k) => VM * cosx((d * PI) / 180 + 1e-7, k)), u0 = OFF[kind](v, H); x.push(d); z.push(u0); let s = 0; PH.forEach((k) => { u[k].push(v[k] + u0); all += Math.abs(v[k]); if (Math.abs(v[k] + u0) < H - 1e-3) sw += Math.abs(v[k]); s += (1 - Math.min(1, Math.abs(v[k] + u0) / H)) * (v[k] / VM) * Ip; }); im.push(s); }
    return { x, u, z, im, loss: sw / all, pk: Math.max(...im.map(Math.abs)), mx: Math.max(...u.flat().map(Math.abs)) };
  }
  SIMS.vzero = (host, cfg) => K.lab(host, {
    side: 450, h: cfg.h || 560,
    ctl: [{ id: 'k', type: 'seg', label: 'Offset u<sub>0</sub>', options: [['none', 'none'], ['mm', 'min-max'], ['bal', 'balance'], ['dp', 'clamp']].filter((q) => !cfg.kinds || cfg.kinds.includes(q[0])), value: 'none' }, { id: 'V', label: 'DC-link voltage', min: 540, max: 850, step: 2, value: 800, fmt: (v) => v + ' V' }],
    ro: [{ id: 'm', label: 'V<sub>dc</sub> needed' }, { id: 's', label: 'At this V<sub>dc</sub>' }, { id: 'i', label: 'Peak of average i<sub>M</sub>' }, { id: 'w', label: 'Switching loss' }], text: ' ',
    steps: cfg.steps || [{ k: 'none', V: 800 }, { k: 'none', V: 600 }, { k: 'mm', V: 600 }, { k: 'bal', V: 800 }, { k: 'dp', V: 800 }], live: 9, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 360 * tau),
    draw({ ctx, cv, P, ro }) {
      const r = zero(P.k, P.V, 1e4), H = P.V / 2, bad = P.V < VMIN[P.k] - 0.5, C = ['--flow', '--s1', '--s3'].map(col), red = col('--bad');
      host.querySelector('.modecap').innerHTML = ODESC[P.k];
      const cl = { x: [0, 360], width: 2.4, dash: [10, 6], nodot: true, color: bad ? red : col('--muted') };
      const g = K.stack(ctx, { x: 132, y: 8, w: cv.w - 146, h: cv.h - 50 }, { xlim: [0, 360], xticks: [0, 60, 120, 180, 240, 300, 360].map((v) => [v, v + '°']), labx: 84, fs: 18, rows: [
        { lab: 'u_{xM}*', h: 2.2, ylim: [-450, 450], yticks: [[H, '+V_{dc}/2'], [-H, '−V_{dc}/2']], s: PH.map((k) => ({ x: r.x, y: r.u[k], color: C[k], width: 3.4 })).concat([{ ...cl, y: [H, H] }, { ...cl, y: [-H, -H] }]) },
        { lab: 'u_0', ylim: [-260, 260], yticks: [[200, '200 V'], [-200, '−200']], s: [{ x: r.x, y: r.z, width: 3 }] },
        { lab: 'i_M', color: col('--accent'), ylim: [-18, 18], yticks: [[12, '12 A'], [-12, '−12']], s: bad ? [] : [{ x: r.x, y: r.im, color: col('--accent'), width: 3.4 }] }] });
      ro.m(Math.round(VMIN[P.k]) + ' V'); ro.s(bad ? 'clips' : 'fits', bad ? 'warn' : 'good'); ro.i(bad ? '—' : r.pk.toFixed(1) + ' A', !bad && r.pk < 0.05 ? 'good' : ''); ro.w(bad ? '—' : Math.round(100 * r.loss) + ' %', !bad && r.loss < 0.9 ? 'good' : ''); return g;
    },
  });
  // ---------------- duty: how the gate signal sets the average leg voltage ----------------
  // time zero = turn-on of S. S is on while the carrier is above |u*|/(V_dc/2). v_a = u*, so i_a returns to its start value.
  SIMS.vduty = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 700,
    ctl: [{ id: 'u', label: 'Wanted average u*', min: -320, max: 320, step: 10, value: 200, fmt: (v) => pm(v) + ' V' }],
    ro: [{ id: 'a', label: 'S on: t<sub>on</sub>' }, { id: 'b', label: 'S off: t<sub>off</sub>' }, { id: 'c', label: 'd<sub>on</sub> = t<sub>on</sub>/T<sub>s</sub>' }, { id: 'd', label: 'd<sub>off</sub> = t<sub>off</sub>/T<sub>s</sub>' }, { id: 'm', label: 'Average of u<sub>aM</sub>', wide: 1 }],
    text: 'V<sub>dc</sub>/2 = 400 V, f<sub>sw</sub> = 50 kHz, so T<sub>s</sub> = 1/f<sub>sw</sub> = 20 µs.',
    steps: [{ u: 200 }, { u: 320 }, { u: 80 }, { u: -200 }], live: 8, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 2 * tau),
    draw({ ctx, cv, P, ro }) {
      const m = Math.abs(P.u) / 400, on = 1 - m, sg = P.u < 0 ? -1 : 1, ac = col('--accent'), gr = col('--good'), b = col('--s1'), s4 = col('--s4'), I0 = (IPK(1e4) * P.u) / VM, half = (Math.abs(P.u) * on * 20) / 500 / 2;
      const x = K.lin(0, 2, 401), tri = x.map((t) => { let q = t - on / 2; q -= Math.floor(q + 0.5); return 1 - 2 * Math.abs(q); }), st = [0, on, 1, 1 + on, 2];
      const g = K.stack(ctx, { x: 140, y: 8, w: cv.w - 154, h: cv.h - 46 }, { xlim: [0, 2], fs: 19, labx: 84, gap: 16, bands: [{ x0: 0, x1: on, color: gr + '1c' }], xticks: [[0, '0'], [on, on > 0.12 && on < 0.88 ? 't_{on}' : ''], [1, 'T_s'], [1 + on, ''], [2, '2T_s']], rows: [
        { lab: 'carrier', h: 1, ylim: [-0.06, 1.1], yticks: [[1, '1'], [m, m > 0.12 && m < 0.88 ? m.toFixed(2) : ''], [0, '0']], s: [{ x, y: tri, color: col('--muted'), width: 2.4 }, { x: [0, 2], y: [m, m], color: ac, width: 3 }] },
        { lab: 'S_a', h: 1.05, color: gr, ylim: [-0.1, 2.2], yticks: [[1, 'on'], [0, 'off']], s: [{ x: st, y: on >= 1 ? [1, 1, 1, 1, 1] : [1, 0, 1, 0, 0], step: 1, color: gr, width: 3 }] },
        { lab: 'u_{aM}', h: 1.5, color: b, ylim: [-460, 460], yticks: [[400, '+400 V'], [0, '0'], [-400, '−400 V']], s: [{ x: st, y: [0, 400 * sg, 0, 400 * sg, 400 * sg], step: 1, color: b, width: 3 }, { x: [0, 2], y: [P.u, P.u], color: ac, width: 3, dash: [9, 6] }] },
        { lab: 'i_a', h: 1.2, color: s4, ylim: [-24, 24], yticks: [[20, '20 A'], [0, '0'], [-20, '−20']], s: [{ x: st, y: [I0 - sg * half, I0 + sg * half, I0 - sg * half, I0 + sg * half, I0 - sg * half], color: s4, width: 3.2 }] }] });
      if (on > 0.03) K.dim(ctx, g.X(0), g.X(on), g.rows[1].Y(1.35), on > 0.24 ? 't_{on} = d_{on}·T_s' : on > 0.08 ? 't_{on}' : '', gr); if (m > 0.03) K.dim(ctx, g.X(on), g.X(1), g.rows[1].Y(1.35), m > 0.24 ? 't_{off} = d_{off}·T_s' : m > 0.08 ? 't_{off}' : '', b);
      ctx.font = '700 19px ' + K.font; ctx.fillStyle = ac; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; K.ctext(ctx, '|u*| / (V_{dc}/2)', g.X(2) - 6, g.rows[0].Y(m) - 5); const far = P.u > 230; if (far) ctx.textBaseline = 'top'; K.ctext(ctx, 'average = u*', g.X(1) - 8, g.rows[2].Y(P.u) + (far ? 7 : -6)); ctx.textBaseline = 'middle';
      ro.a((on * 20).toFixed(1) + ' µs'); ro.b((m * 20).toFixed(1) + ' µs'); ro.c(on.toFixed(2)); ro.d(m.toFixed(2)); ro.m(`${m.toFixed(2)} · (${pm(400 * sg)} V) = ${pm(P.u)} V`); return g;
    },
  });

  // ---------------- two reference points: the DC link slides against the three phase voltages ----------------
  SIMS.vfloat = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 690,
    ctl: [{ id: 'u', label: 'Offset u<sub>0</sub> on all three legs', min: -160, max: 160, step: 1, value: 0, fmt: (v) => pm(v) + ' V' }, { id: 'V', label: 'DC-link voltage V<sub>dc</sub>', min: 540, max: 850, step: 10, value: 800, fmt: (v) => v + ' V' }, { id: 'th', label: 'Grid angle ωt', min: 0, max: 360, step: 2, value: 0, fmt: (v) => v + '°' }],
    ro: [{ id: 'a', label: 'Largest |u*|' }, { id: 'h', label: 'Limit V<sub>dc</sub>/2' }, { id: 'm', label: 'u<sub>Mn</sub> = −u<sub>0</sub>' }, { id: 'l', label: 'u<sub>aM</sub>* − u<sub>bM</sub>*' }],
    text: ' ', steps: [{ u: 0, V: 800, th: 0 }, { u: 0, V: 600, th: 0 }, { u: -82, V: 600, th: 0 }],
    draw({ ctx, cv, P, ro }) {
      const v = PH.map((k) => VM * cosx((P.th * PI) / 180, k)), H = P.V / 2, mx = Math.max(...v.map((q) => Math.abs(q + P.u))), ok = mx <= H + 0.5, C = ['--flow', '--s1', '--s3'].map(col), ac = col('--accent'), ink = col('--ink'), mu = col('--muted'), w = (cv.w - 60) / 2;
      const panel = (x0, title, mid, dots, nY) => { // mid = potential of M on this scale
        const Y = (q) => 60 + (cv.h - 90) / 2 - (q / 600) * ((cv.h - 90) / 2), xa = x0 + 60, xb = x0 + w - 96;
        ctx.font = '700 22px ' + K.font; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = ink; K.ctext(ctx, title, x0 + 4, 20);
        ctx.fillStyle = (ok ? col('--good') : ac) + '1e'; ctx.fillRect(xa, Y(mid + H), xb - xa, Y(mid - H) - Y(mid + H));
        const ln = (q, c, t, d) => { ctx.strokeStyle = c; ctx.lineWidth = 2.6; ctx.setLineDash(d || []); ctx.beginPath(); ctx.moveTo(xa, Y(q)); ctx.lineTo(xb, Y(q)); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = c; ctx.font = '700 19px ' + K.font; ctx.textAlign = 'left'; K.ctext(ctx, t, xb + 8, Y(q)); };
        ln(mid + H, ink, 'P ' + pm(mid + H)); ln(mid - H, ink, 'N ' + pm(mid - H)); ln(mid, ink, 'M ' + pm(mid)); if (Math.abs(nY - mid) > 22) ln(nY, mu, 'n ' + pm(nY), [7, 6]); else { ctx.fillStyle = mu; ctx.font = '700 19px ' + K.font; ctx.textAlign = 'right'; ctx.fillText('n', xa - 8, Y(nY)); }
        dots.forEach((q, k) => { const x = xa + ((k + 0.5) * (xb - xa)) / 3, out = Math.abs(q - mid) > H + 0.5; ctx.strokeStyle = C[k]; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x, Y(nY)); ctx.lineTo(x, Y(q)); ctx.stroke(); ctx.fillStyle = out ? ac : C[k]; ctx.beginPath(); ctx.arc(x, Y(q), 10, 0, 7); ctx.fill(); ctx.font = '700 20px ' + K.font; ctx.textAlign = 'left'; ctx.fillStyle = out ? ac : ink; ctx.fillText(NM[k] + ' ' + pm(q), x + 14, Y(q) + (q >= nY ? 20 : -20) * (out ? -1 : 1)); });
      };
      panel(0, 'measured from n: only M, P, N move', -P.u, v, 0); panel(w + 60, 'measured from M: the legs must reach', 0, v.map((q) => q + P.u), P.u);
      host.querySelector('.modecap').innerHTML = ok ? 'All three points lie inside the DC link: <b>possible</b>.' : 'A point lies outside the DC link: this leg <b>cannot</b> make its voltage.';
      ro.a(Math.round(mx) + ' V', ok ? 'good' : 'warn'); ro.h(H + ' V'); ro.m(pm(-P.u) + ' V'); ro.l(pm(v[0] - v[1]) + ' V');
    },
  });

  // ---------------- space vectors ----------------
  const vec = (s) => [(400 * (2 * s[0] - s[1] - s[2])) / 3, (400 * (s[1] - s[2])) / Math.sqrt(3)], ALL = []; for (const a of [1, 0, -1]) for (const b of [1, 0, -1]) for (const c of [1, 0, -1]) ALL.push([a, b, c]);
  const code = (s) => s.map((q) => (q > 0 ? '+' : q < 0 ? '−' : '0')).join('');
  function nearest(th) { // the allowed states and the three around the reference (grid voltage, unity power factor)
    const sg = PH.map((k) => (cosx(th, k) >= 0 ? 1 : -1)), ok = ALL.filter((s) => s.every((q, k) => q === 0 || q === sg[k])), r = [VM * Math.cos(th), VM * Math.sin(th)], pts = []; let best = null;
    for (const s of ok) { const p = vec(s), o = pts.find((q) => Math.hypot(q.p[0] - p[0], q.p[1] - p[1]) < 1); if (o) o.s.push(s); else pts.push({ p, s: [s] }); }
    const side = 800 / 3 + 1;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) for (let k = j + 1; k < pts.length; k++) {
      const [A, B, C] = [pts[i].p, pts[j].p, pts[k].p], d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]); if (d(A, B) > side || d(B, C) > side || d(A, C) > side) continue;
      const D = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]), u = ((r[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (r[1] - A[1])) / D, w = ((B[0] - A[0]) * (r[1] - A[1]) - (r[0] - A[0]) * (B[1] - A[1])) / D, m = Math.min(1 - u - w, u, w);
      if (!best || m > best.m) best = { m, t: [pts[i], pts[j], pts[k]], d: [1 - u - w, u, w] };
    }
    return { sg, ok, pts, r, best };
  }
  SIMS.vsv = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 700,
    ctl: [{ id: 'th', label: 'Grid angle ωt', min: 0, max: 360, step: 1, value: 15, fmt: (v) => v + '°' }], ro: [{ id: 's', label: 'Signs of i<sub>a</sub>, i<sub>b</sub>, i<sub>c</sub>' }, { id: 'n', label: 'Allowed states' }], text: ' ',
    steps: [{ th: 5 }, { th: 25 }, { th: 100 }],
    draw({ ctx, cv, P, ro }) {
      const q = nearest(((P.th + 0.01) * PI) / 180), cx = cv.w / 2, cy = cv.h / 2, S = 312 / 533.4, X = (p) => cx + p[0] * S * 1.0, Y = (p) => cy - p[1] * S, ac = col('--accent'), b = col('--s1'), mu = col('--off');
      const poly = (L, c, f, w) => { ctx.beginPath(); L.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](X(p), Y(p))); ctx.closePath(); if (f) { ctx.fillStyle = f; ctx.fill(); } if (c) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); } };
      const hex = (R) => Array.from({ length: 6 }, (_, k) => [R * Math.cos((k * PI) / 3), R * Math.sin((k * PI) / 3)]);
      poly(hex(1600 / 3), mu, null, 1.6); poly(hex(800 / 3), mu, null, 1.2);
      const ring = q.pts.map((p) => p.p), m = [ring.reduce((a, p) => a + p[0], 0) / 7, ring.reduce((a, p) => a + p[1], 0) / 7], rim = ring.filter((p) => Math.hypot(p[0] - m[0], p[1] - m[1]) > 50).sort((a, c) => Math.atan2(a[1] - m[1], a[0] - m[0]) - Math.atan2(c[1] - m[1], c[0] - m[0]));
      poly(rim, b, b + '14', 2); poly(q.best.t.map((p) => p.p), ac, ac + '26', 2.4);
      for (const s of ALL) { const p = vec(s); ctx.fillStyle = mu; ctx.beginPath(); ctx.arc(X(p), Y(p), 6, 0, 7); ctx.fill(); }
      ctx.font = '700 19px ' + K.font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lab = [];
      for (const p of q.pts) { ctx.fillStyle = b; ctx.beginPath(); ctx.arc(X(p.p), Y(p.p), 9, 0, 7); ctx.fill(); ctx.fillStyle = col('--ink'); const t = p.s.map(code).join('  '), wd = ctx.measureText(t).width, lx = Math.min(cv.w - wd / 2 - 4, Math.max(wd / 2 + 4, X(p.p))), ly = Y(p.p) + (p.p[1] < -1 ? 23 : -22); lab.push([t, lx, ly]); }
      ctx.strokeStyle = ctx.fillStyle = ac; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(X(q.r), Y(q.r)); ctx.stroke(); ctx.beginPath(); ctx.arc(X(q.r), Y(q.r), 8, 0, 7); ctx.fill();
      ctx.lineJoin = 'round'; for (const [t, x, y] of lab) { ctx.strokeStyle = col('--paper'); ctx.lineWidth = 6; ctx.strokeText(t, x, y); ctx.fillStyle = col('--ink'); ctx.fillText(t, x, y); }
      ro.s(q.sg.map((z) => (z > 0 ? '+' : '−')).join(' ')); ro.n('8 of 27');
      host.querySelector('.modecap').innerHTML = `<b>Shares of T<sub>s</sub></b><br>${q.best.t.map((p, k) => `${p.s.map(code).join(' or ')}: <b>${Math.round(100 * q.best.d[k])} %</b>`).join('<br>')}`;
    },
  });

  // ---------------- current control of one leg: a power step at v_a = 200 V ----------------
  // u* = v_a + k·(L/T_s)·(i_a − i*), limited to 0 … 400 V; sampled at the start of a period, S on in the middle of the period
  function ctl(k, n) {
    const Ts = 20, L = 500, x = [], i = [], u = [], g = [], ref = [], sub = 40; let y = 6.25;
    for (let q = 0; q < n; q++) { const r = q < 3 ? 6.25 : 12.5, us = K.clamp(200 + ((k * L) / Ts) * (y - r), 0, 400), off = us / 400;
      for (let j = 0; j < sub; j++) { const t = (j + 0.5) / sub, S = Math.abs(t - 0.5) < (1 - off) / 2; x.push(q * Ts + (j * Ts) / sub); i.push(y); u.push(us); g.push(S ? 1 : 0); ref.push(r); const a = Math.max(0, Math.min((j + 1) / sub, 0.5 + (1 - off) / 2) - Math.max(j / sub, 0.5 - (1 - off) / 2)) * sub; y += ((200 - 400 * (1 - a)) * Ts) / sub / L; } }
    x.push(n * Ts); i.push(y); u.push(u[u.length - 1]); g.push(g[g.length - 1]); ref.push(12.5); return { x, i, u, g, ref };
  }
  SIMS.vctl = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 700,
    ctl: [{ id: 'k', label: 'Controller gain k', min: 0.1, max: 1.8, step: 0.05, value: 0.35, fmt: (v) => v.toFixed(2) }], ro: [{ id: 'g', label: 'Gain k·L/T<sub>s</sub>' }, { id: 'e', label: 'Error left per period' }],
    text: 'At t = 60 µs the reference i* steps from 6.25 to 12.5 A (5 → 10 kW). v<sub>a</sub> = 200 V.', steps: [{ k: 0.35 }, { k: 1 }, { k: 1.8 }], live: 9, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 400 * tau),
    draw({ ctx, cv, P, ro }) {
      const r = ctl(P.k, 20), ac = col('--accent'), b = col('--s1'), gr = col('--good');
      const g = K.stack(ctx, { x: 130, y: 8, w: cv.w - 144, h: cv.h - 66 }, { xlim: [0, 400], fs: 18, labx: 80, xticks: [0, 100, 200, 300, 400].map((v) => [v, v + '']), xlabel: 'time, µs', rows: [
        { lab: 'i_a', h: 1.8, color: ac, ylim: [0, 20], yticks: [[12.5, '12.5 A'], [6.25, '6.25']], s: [{ x: r.x, y: r.ref, step: 1, color: col('--ink'), width: 2.4, dash: [8, 6] }, { x: r.x, y: r.i, color: ac, width: 3 }] },
        { lab: 'u*', h: 1.3, color: b, ylim: [-20, 420], yticks: [[400, '400 V'], [200, 'v_a = 200', 1], [0, '0']], s: [{ x: r.x, y: r.u, step: 1, color: b, width: 3 }] },
        { lab: 'S_a', h: 0.5, color: gr, ylim: [-0.1, 1.1], yticks: [[1, 'on'], [0, 'off']], s: [{ x: r.x, y: r.g, step: 1, color: gr, width: 2 }] }] });
      ro.g((P.k * 25).toFixed(1) + ' V/A'); ro.e(Math.round(100 * (1 - P.k)) + ' %', Math.abs(1 - P.k) < 0.7 ? 'good' : 'warn'); return g;
    },
  });

  // ---------------- light load: around a zero crossing ----------------
  SIMS.vlight = (host, cfg) => K.lab(host, {
    side: 430, h: cfg.h || 690,
    ctl: [{ id: 'P', label: 'Power', min: 1, max: 10, step: 0.5, value: 1, fmt: (v) => v + ' kW' }, { id: 'L', label: 'Inductance L', min: 500, max: 1500, step: 50, value: 500, fmt: (v) => v + ' µH' }],
    ro: [{ id: 'i', label: 'Peak current Î' }, { id: 'd', label: 'Ripple Δi near 90°' }, { id: 'a', label: 'Ripple reaches zero within' }, { id: 't', label: 'THD, to the 40th' }], text: 'f<sub>sw</sub> = 50 kHz, V<sub>dc</sub> = 800 V, ideal devices.',
    steps: [{ P: 10, L: 500 }, { P: 1, L: 500 }, { P: 1, L: 1000 }], live: 9, over: ({ ctx, g, tau }) => K.cursor(ctx, g, 60 + 60 * tau),
    draw({ ctx, cv, P, ro }) {
      const L = P.L * 1e-6, r = simulate(P.P * 1000, L, 5e4), Ip = IPK(P.P * 1000), a = Math.round(r.n / 6), x = [], y = [], ux = [], uy = [], sx = K.lin(60, 120, 61); let last = null;
      for (let q = a; q <= 2 * a; q++) { const d = (360 * q) / r.n; x.push(d); y.push(r.ia[q]); const z = r.ua[q]; if (last === null || Math.abs(z - last) > 1) { ux.push(d); uy.push(z); last = z; } } ux.push(120); uy.push(last);
      const di0 = (1.5 * 500) / P.L, w = Math.asin(Math.min(1, di0 / 2 / Ip)) / (PI / 180), ym = Math.max(2.2, 0.62 * Ip), bnd = w < 30 ? [{ x0: 90 - w, x1: 90 + w, color: col('--accent') + '18' }] : [{ x0: 60, x1: 120, color: col('--accent') + '18' }];
      const g = K.stack(ctx, { x: 128, y: 8, w: cv.w - 142, h: cv.h - 50 }, { xlim: [60, 120], bands: bnd, labx: 78, fs: 18, xticks: [60, 70, 80, 90, 100, 110, 120].map((v) => [v, v + '°']), rows: [
        { lab: 'i_a', h: 1.6, color: col('--accent'), ylim: [-ym, ym], yticks: [[Math.round(ym * 0.7), Math.round(ym * 0.7) + ' A'], [0, '0'], [-Math.round(ym * 0.7), '−' + Math.round(ym * 0.7)]], s: [{ x, y, color: col('--accent'), width: 1.8 }, { x: sx, y: sx.map((d) => Ip * Math.cos((d * PI) / 180)), color: col('--ink'), width: 2.4, dash: [8, 6] }] },
        { lab: 'u_{aM}', ylim: [-460, 460], yticks: [[400, '400 V'], [0, '0'], [-400, '−400']], s: [{ x: ux, y: uy, step: 1, width: 1.2, color: col('--s1') }] }] });
      const t = thd40(r.ia); ro.i(Ip.toFixed(1) + ' A'); ro.d('≈ ' + di0.toFixed(1) + ' A'); ro.a('± ' + w.toFixed(0) + '°', w > 10 ? 'warn' : 'good'); ro.t((100 * t).toFixed(1) + ' %'); return g;
    },
  });

  // ---------------- operating points of a leg in the plane of current and leg voltage ----------------
  SIMS.vplane = function (host) {
    const cv = K.canvas(330, 560); host.append(cv.el);
    function paint() {
      const c = cv.ctx, X = (i) => 160 + i * 125, Y = (u) => 270 - u * 190, g = col('--good'), b = col('--bad'), k = col('--ink'); cv.clear();
      c.fillStyle = g + '1c'; c.fillRect(X(0), Y(1.25), 145, 237); c.fillRect(X(-1.16), Y(0), 145, 237); c.fillStyle = b + '16'; c.fillRect(X(-1.16), Y(1.25), 145, 237); c.fillRect(X(0), Y(0), 145, 237);
      c.strokeStyle = k; c.lineWidth = 2; c.beginPath(); c.moveTo(X(-1.2), Y(0)); c.lineTo(X(1.2), Y(0)); c.moveTo(X(0), Y(1.28)); c.lineTo(X(0), Y(-1.28)); c.stroke();
      c.strokeStyle = g; c.lineWidth = 7; c.lineCap = 'round'; for (const [a, d, u] of [[0.06, 1.05, 1], [-1.05, -0.06, -1], [-1.05, 1.05, 0]]) { c.beginPath(); c.moveTo(X(a), Y(u)); c.lineTo(X(d), Y(u)); c.stroke(); }
      c.font = '700 18px ' + K.font; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = g; c.fillText('S off, D+', X(0.56), Y(0.86)); c.fillText('S off, D−', X(-0.56), Y(-0.86)); c.fillText('S on', X(0.62), Y(0.1)); c.fillStyle = b; c.fillText('not possible', X(-0.58), Y(0.62)); c.fillText('not possible', X(0.58), Y(-0.62));
      c.fillStyle = k; c.textAlign = 'left'; K.ctext(c, 'u_{aM}', X(0) + 8, Y(1.34)); c.textAlign = 'right'; K.ctext(c, 'i_a', X(1.3), Y(-0.1)); c.textAlign = 'right'; K.ctext(c, '+V_{dc}/2', X(-0.05), Y(1)); c.textAlign = 'left'; K.ctext(c, '−V_{dc}/2', X(0.05), Y(-1));
    }
    K.onTheme(paint); paint(); return {};
  };
  window.VIENNA = { nearest, vec, code, ctl, simulate, thd40, ripple, di, zero, legs, VM, IPK };
})();
