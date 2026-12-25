/* original.js — shows the original slides: navigation, click steps, index, speaker notes. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), B = document.body, D = B.dataset;
  const deck = $('deck'), slides = Array.from(deck.children), toc = $('toc'), notes = $('notes');
  const [W, H] = D.size.split(' ').map(Number);
  const el = (t, a, ...c) => { const e = document.createElement(t); Object.assign(e, a); e.append(...c); return e; };
  let cur = -1, step = 0, typed = '', typedT = 0, mouseT = 0, touch = null;

  function fit() {
    const h = innerHeight - (notes.classList.contains('open') ? notes.offsetHeight : 0), k = Math.min(innerWidth / W, h / H);
    deck.style.width = W * k + 'px'; deck.style.height = H * k + 'px'; deck.style.top = h / 2 + 'px';
  }
  const steps = (s) => s.querySelectorAll('img.step');
  const load = (s) => s && s.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; });
  // slide transitions of the PowerPoint file (data-tr), forward only; a morph is shown as a fade
  const TR = {
    wipe: [1000, { clipPath: ['inset(0 0 0 100%)', 'inset(0)'] }], split: [1500, { clipPath: ['inset(0 50%)', 'inset(0)'] }],
    fade: [2000, { opacity: [0, 1] }], push: [1000, { transform: ['translateY(100%)', 'none'] }, { transform: ['none', 'translateY(-100%)'] }],
  };
  let endTr = null;
  function enter(s, old) {
    if (endTr) endTr();
    const t = old && TR[s.dataset.tr]; if (!t || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const o = { duration: t[0], easing: 'ease-in-out' }, run = [s.animate(t[1], o)]; old.classList.add('under'); if (t[2]) run.push(old.animate(t[2], o));
    endTr = () => { endTr = null; run.forEach((r) => { r.onfinish = null; r.cancel(); }); old.classList.remove('under'); };
    run[0].onfinish = endTr;
  }
  function go(i, k) {
    i = Math.max(0, Math.min(slides.length - 1, i)); const s = slides[i];
    if (i !== cur) { const old = slides[cur]; if (old) old.classList.remove('active'); s.classList.add('active'); enter(s, i === cur + 1 && old); cur = i; load(s); load(slides[i + 1]); }
    step = Math.max(0, Math.min(steps(s).length, k || 0));
    steps(s).forEach((e, j) => e.classList.toggle('shown', j < step));
    count.textContent = (i + 1) + ' / ' + slides.length;
    const n = s.querySelector('aside'); notes.textContent = n ? n.textContent : 'No speaker notes on this slide.'; notes.scrollTop = 0;
    list.querySelectorAll('a').forEach((a, j) => a.classList.toggle('cur', j === cur));
    try { history.replaceState(null, '', '#' + (i + 1) + (step ? '.' + step : '')); } catch (e) { /* file:// quirk */ }
  }
  const next = () => { if (step < steps(slides[cur]).length) go(cur, step + 1); else if (cur < slides.length - 1) go(cur + 1); };
  const prev = () => { if (step) go(cur, step - 1); else if (cur) go(cur - 1, steps(slides[cur - 1]).length); };
  const index = () => toc.classList.toggle('open');
  const full = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); };

  const count = el('span', { id: 'count' }), list = el('ol');
  $('nav').append(count, el('button', { onclick: prev, title: 'Back' }, '◀'), el('button', { onclick: index }, 'Index'), el('button', { onclick: next, title: 'Next' }, '▶'));
  slides.forEach((s, i) => list.append(el('li', {}, el('a', { href: '#' + (i + 1), onclick: (e) => { e.preventDefault(); toc.classList.remove('open'); go(i); } }, s.getAttribute('aria-label')))));
  toc.append(el('h1', {}, D.topic), el('p', {}, D.author + ' · original slides'),
    el('div', { className: 'to' }, el('a', { href: '../../index.html' }, 'All decks'), D.powerlab === 'none' ? '' : el('a', { href: 'index.html' }, 'PowerLab version (animated)')), list,
    el('p', { style: 'margin-top:18px' }, 'Arrows, Space or a clicker: move · O: index · ' + (deck.querySelector('aside') ? 'N: speaker notes · ' : '') + 'F: full screen · number + Enter: jump'));

  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key, onCtl = e.target.closest && e.target.closest('a, button');
    if (onCtl && (k === 'Enter' || k === ' ')) return;
    if (toc.classList.contains('open') && !/^(o|O|Escape)$/.test(k)) return;
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ') next();
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || k === 'Backspace') prev();
    else if (k === 'Home') go(0); else if (k === 'End') go(slides.length - 1);
    else if (k === 'o' || k === 'O') index(); else if (k === 'Escape') toc.classList.remove('open');
    else if ((k === 'n' || k === 'N') && deck.querySelector('aside')) { notes.classList.toggle('open'); fit(); }
    else if (k === 'f' || k === 'F') full();
    else if (k === 'Enter' && typed) { go(+typed - 1); typed = ''; }
    else if (/^\d$/.test(k)) { typed += k; clearTimeout(typedT); typedT = setTimeout(() => { typed = ''; }, 1600); }
    else return;
    e.preventDefault();
  });
  document.addEventListener('mousemove', () => { B.classList.add('mouse'); clearTimeout(mouseT); mouseT = setTimeout(() => B.classList.remove('mouse'), 1800); });
  document.addEventListener('touchstart', (e) => { B.classList.add('mouse'); touch = e.touches.length === 1 && !toc.classList.contains('open') ? e.touches[0] : null; }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!touch) return; const x = e.changedTouches[0].clientX - touch.clientX, y = e.changedTouches[0].clientY - touch.clientY; touch = null;
    if (Math.abs(x) > 50 && Math.abs(x) > 1.5 * Math.abs(y)) { if (x < 0) next(); else prev(); }
  }, { passive: true });
  addEventListener('resize', fit);
  addEventListener('beforeprint', () => slides.forEach(load));
  const at = () => /^#(\d+)(?:\.(\d+))?$/.exec(location.hash);
  addEventListener('hashchange', () => { const m = at(); if (m) go(+m[1] - 1, +m[2] || 0); });
  fit(); const m = at(); go(m ? m[1] - 1 : 0, m ? +m[2] || 0 : 0);
})();
