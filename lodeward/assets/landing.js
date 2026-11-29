/*
 * Lodeward public site: the landing's motion. Scroll-guided camera over a canvas field, pinned scenes,
 * mask reveals, a pinned horizontal track, dot charts and a typing terminal.
 * No dependency, no network request. Under prefers-reduced-motion nothing animates: every scene is
 * drawn once in its final state. All text and data come from the page (data-* attributes), so the
 * English and Portuguese pages share this file.
 */
(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;
  if (!reduce) root.classList.add('js');
  const $ = (s) => document.querySelector(s);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const vh = () => innerHeight;
  const prog = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / (r.height - vh())); };
  const json = (el, name, fallback) => { try { return JSON.parse(el.getAttribute(name)); } catch (e) { return fallback; } };

  /* reveals when entering the screen */
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: 0.2 });
  document.querySelectorAll('.reveal,.fade,.bars').forEach((el) => io.observe(el));

  /* dot charts: one dot per answer, filled = success, hollow = abstained */
  document.querySelectorAll('.grid40').forEach((g) => {
    const ok = +g.dataset.ok, total = +(g.dataset.total || 40);
    for (let i = 0; i < total; i++) {
      const d = document.createElement('i');
      d.className = 'd' + (i < ok ? '' : ' a');
      d.style.transitionDelay = (i * 18) + 'ms';
      g.appendChild(d);
    }
  });

  /* ---------- 1 · field of memories (2D canvas, camera guided by scroll) ---------- */
  const cv = $('#field');
  const cx = cv.getContext('2d');
  let W, H, DPR, pts = [], vein = [];
  const mouse = { x: -1e4, y: -1e4, tx: 0, ty: 0, sx: 0, sy: 0 };
  const N = innerWidth < 700 ? 520 : 1100;
  let colors = null, colorAge = 0;
  function readColors() {
    const cs = getComputedStyle(root);
    colors = { dot: cs.getPropertyValue('--dot-rgb').trim(), vein: cs.getPropertyValue('--vein-rgb').trim(), veinDot: cs.getPropertyValue('--vein-dot').trim() };
  }
  function size() { DPR = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * DPR; cv.height = H * DPR; cx.setTransform(DPR, 0, 0, DPR, 0, 0); }
  function seed() {
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    pts = Array.from({ length: N }, () => ({ x: (r() * 2 - 1) * 2.4, y: (r() * 2 - 1) * 1.5, z: r() * 5, w: r() }));
    vein = Array.from({ length: 90 }, (_, i) => { const u = i / 89; return { x: -2.6 + u * 5.2, y: 0.42 * Math.sin(u * Math.PI * 1.25 + 0.4) + (r() - 0.5) * 0.06, z: 1.4 + u * 2.2 + (r() - 0.5) * 0.2, w: r() }; });
  }
  size(); seed(); readColors();
  addEventListener('resize', size);
  addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.tx = e.clientX / innerWidth - 0.5; mouse.ty = e.clientY / innerHeight - 0.5; }, { passive: true });
  const hero = $('#hero');
  const t0 = performance.now();
  function project(p, camZ, rx, ry) {
    const z = p.z - camZ; if (z <= 0.05) return null;
    const x = p.x + rx * z * 0.25, y = p.y + ry * z * 0.25, f = Math.min(W, H) * 0.9;
    return { x: W / 2 + x * f / z, y: H / 2 + y * f / z, z };
  }
  function draw(now) {
    if (++colorAge > 30) { colorAge = 0; readColors(); }
    const hp = prog(hero);
    const t = (now - t0) / 1000;
    mouse.sx += (mouse.tx - mouse.sx) * 0.05; mouse.sy += (mouse.ty - mouse.sy) * 0.05;
    const camZ = reduce ? 0 : hp * 3.2 + (t * 0.02) % 5;
    cx.clearRect(0, 0, W, H);
    const near = [];
    for (const p of pts) {
      let pz = p.z; while (pz - camZ < 0.05) pz += 5; while (pz - camZ > 5.05) pz -= 5;
      const q = project({ x: p.x, y: p.y, z: pz }, camZ, mouse.sx, mouse.sy); if (!q) continue;
      const depth = 1 - q.z / 5, a = Math.max(0, depth) * (0.35 + p.w * 0.45);
      const dm = Math.hypot(q.x - mouse.x, q.y - mouse.y), lit = dm < 140 ? 1 - dm / 140 : 0;
      cx.fillStyle = `rgba(${colors.dot},${Math.min(1, a + lit * 0.8)})`;
      const r = Math.max(0.5, 1.6 * depth + lit * 1.4);
      cx.beginPath(); cx.arc(q.x, q.y, r, 0, 6.283); cx.fill();
      if (lit > 0.15 && near.length < 40) near.push(q);
    }
    cx.lineWidth = 0.6;
    for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
      const d = Math.hypot(near[i].x - near[j].x, near[i].y - near[j].y);
      if (d < 90) { cx.strokeStyle = `rgba(${colors.dot},${0.28 * (1 - d / 90)})`; cx.beginPath(); cx.moveTo(near[i].x, near[i].y); cx.lineTo(near[j].x, near[j].y); cx.stroke(); }
    }
    /* the vein: approved lessons, aligned and brighter */
    const vq = vein.map((p) => project(p, camZ * 0.55, mouse.sx, mouse.sy)).filter(Boolean);
    const glow = 0.55 + 0.25 * Math.sin(t * 1.4);
    cx.lineWidth = 1.2; cx.strokeStyle = `rgba(${colors.vein},${0.22 * glow})`; cx.beginPath();
    vq.forEach((q, i) => (i ? cx.lineTo(q.x, q.y) : cx.moveTo(q.x, q.y))); cx.stroke();
    vq.forEach((q, i) => {
      const pulse = 0.5 + 0.5 * Math.sin(t * 2 - i * 0.18);
      cx.fillStyle = `rgba(${colors.veinDot},${0.35 + pulse * 0.55})`;
      cx.beginPath(); cx.arc(q.x, q.y, Math.max(0.8, 2.6 / q.z + pulse), 0, 6.283); cx.fill();
    });
    cv.style.opacity = 1 - clamp((hp - 0.35) / 0.4) * 0.8;
    if (!reduce) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  /* redraw once after a theme switch when nothing else animates */
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('[data-theme-toggle]')) setTimeout(() => { readColors(); if (reduce) requestAnimationFrame(draw); }, 30);
  });

  /* ---------- 2 · the path of a lesson ---------- */
  const steps = [...document.querySelectorAll('.steps li')];
  const badge = $('#lbadge'), facts = $('#lfacts'), typ = $('#ltype'), term = $('#lterm'), counts = $('#lcounts');
  const CMD = typ.dataset.cmd || '';
  const LABEL0 = badge.dataset.s0, LABEL1 = badge.dataset.s1;
  function countUp(el) {
    const end = +el.dataset.count, t1 = performance.now(), d = reduce ? 1 : 1200;
    const tick = (n) => { const k = clamp((n - t1) / d); el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  function setStep(s, sp) {
    steps.forEach((li, i) => li.classList.toggle('on', i === s));
    badge.textContent = s === 0 ? LABEL0 : LABEL1;
    badge.classList.toggle('wait', s >= 1);
    facts.classList.toggle('hide', s < 1);
    term.classList.toggle('hide', s < 2);
    counts.classList.toggle('hide', s < 3);
    typ.textContent = s < 2 ? '' : s > 2 ? CMD : CMD.slice(0, Math.round(CMD.length * clamp(sp * 1.6)));
    if (s >= 3 && !counts.dataset.done) { counts.dataset.done = '1'; counts.querySelectorAll('[data-count]').forEach(countUp); }
  }

  /* ---------- 4 · graph: cut the hubs ---------- */
  const svg = $('#graph'), NS = 'http://www.w3.org/2000/svg';
  const mk = (tag, a, parent = svg) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); parent.appendChild(e); return e; };
  const C = { x: 430, y: 320 };
  const neigh = json(svg, 'data-neigh', []);
  const hubs = json(svg, 'data-hubs', []);
  const gHub = mk('g', {}), gNb = mk('g', {});
  let rs = 11; const rr = () => (rs = (rs * 16807) % 2147483647) / 2147483647;
  const hubEls = hubs.map(([name, notes, label, ang]) => {
    const g = mk('g', { class: 'hub' }, gHub);
    const hx = C.x + Math.cos(ang) * 175, hy = C.y + Math.sin(ang) * 175;
    for (let i = 0; i < notes - 1; i++) {
      const a = ang + (rr() - 0.5) * 0.9, d = 215 + rr() * 60;
      const x = C.x + Math.cos(a) * d, y = C.y + Math.sin(a) * d;
      mk('line', { x1: hx, y1: hy, x2: x, y2: y, class: 'hub-line', 'stroke-opacity': 0.35, 'stroke-width': 0.9 }, g);
      mk('circle', { cx: x, cy: y, r: 2.6, class: 'leaf', 'fill-opacity': 0.7 }, g);
    }
    mk('line', { x1: C.x, y1: C.y, x2: hx, y2: hy, class: 'hub-line', 'stroke-width': 1.6 }, g);
    mk('circle', { cx: hx, cy: hy, r: 7, class: 'hub-node' }, g);
    const t = mk('text', { x: hx, y: hy - 14, 'text-anchor': 'middle' }, g); t.textContent = label;
    const cut = mk('line', { x1: (C.x + hx) / 2 - 12, y1: (C.y + hy) / 2 - 12, x2: (C.x + hx) / 2 + 12, y2: (C.y + hy) / 2 + 12, class: 'cut', 'stroke-width': 2.5, 'stroke-linecap': 'round', opacity: 0 }, g);
    return { g, cut };
  });
  const nbEls = neigh.map(([name, why], i) => {
    const a = Math.PI * (1.25 - i * 0.16), d = 235;
    const x = C.x + Math.cos(a) * d * 0.9, y = C.y + Math.sin(a) * d;
    const g = mk('g', {}, gNb);
    mk('line', { x1: C.x, y1: C.y, x2: x, y2: y, class: 'nb-line', 'stroke-opacity': 0.45, 'stroke-width': 1.2 }, g);
    mk('circle', { cx: x, cy: y, r: 4.5, class: 'nb-dot' }, g);
    const t = mk('text', { x: x - 10, y: y + 4, 'text-anchor': 'end' }, g); t.textContent = name;
    const w = mk('text', { x: x - 10, y: y + 20, 'text-anchor': 'end', class: 'why' }, g); w.textContent = why;
    return { g, w };
  });
  const cg = mk('g', { class: 'center' });
  mk('circle', { cx: C.x, cy: C.y, r: 10, class: 'c-dot' }, cg);
  mk('circle', { cx: C.x, cy: C.y, r: 22, fill: 'none', class: 'c-ring', 'stroke-opacity': 0.25 }, cg);
  const ct = mk('text', { x: C.x + 18, y: C.y - 16 }, cg); ct.textContent = svg.dataset.center || '';
  const foraText = $('#foratext'), outlist = $('#outlist');
  const before = foraText.dataset.before, after = foraText.dataset.after;
  let lastFora = null;
  function setGraph(p) {
    const cut = clamp((p - 0.3) / 0.25), gone = clamp((p - 0.55) / 0.2), why = clamp((p - 0.7) / 0.2);
    hubEls.forEach((h) => { h.cut.setAttribute('opacity', cut); h.g.setAttribute('opacity', 1 - gone * 0.9); });
    nbEls.forEach((n) => n.w.setAttribute('opacity', 0.2 + why * 0.8));
    outlist.style.opacity = reduce ? 1 : gone;
    const want = p < 0.5 ? 'before' : 'after';
    if (want !== lastFora) { lastFora = want; foraText.innerHTML = want === 'before' ? before : after; }
  }

  /* ---------- 5 · horizontal track ---------- */
  const track = $('#track');

  /* ---------- 7 · typing terminal ---------- */
  const pre = $('#shellpre');
  const lines = json(pre, 'data-lines', []);
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const lineHtml = (cmd, cm) => `<span class="p">$ </span>${esc(cmd)}<span class="cm">${esc(cm)}</span>`;
  function typeShell() {
    if (reduce) { pre.innerHTML = lines.map((l) => lineHtml(l[0], l[1])).join('\n'); return; }
    let li = 0, ci = 0; const out = [];
    const step = () => {
      if (li >= lines.length) return;
      const [cmd, cm] = lines[li]; ci++;
      const cur = ci >= cmd.length ? lineHtml(cmd, cm) : `<span class="p">$ </span>${esc(cmd.slice(0, ci))}<span class="cur"></span>`;
      pre.innerHTML = out.concat(cur).join('\n');
      if (ci >= cmd.length) { out.push(cur); li++; ci = 0; setTimeout(step, 380); } else setTimeout(step, 22 + Math.random() * 30);
    };
    pre.innerHTML = '';
    step();
  }
  new IntersectionObserver((es, o) => es.forEach((e) => { if (e.isIntersecting) { typeShell(); o.disconnect(); } }), { threshold: 0.4 }).observe($('#shell'));

  /* ---------- scroll loop ---------- */
  const cam = $('#caminho'), fora = $('#fora'), local = $('#local'), heroStage = hero.querySelector('.stage');
  function onScroll() {
    root.style.setProperty('--sp', clamp(scrollY / (document.documentElement.scrollHeight - vh())));
    if (reduce) { setStep(3, 1); setGraph(1); return; }
    const hp = prog(hero);
    heroStage.style.setProperty('--p', hp);
    heroStage.style.setProperty('--q', clamp((hp - 0.42) / 0.45));
    const cp = prog(cam), s = Math.min(3, Math.floor(cp * 4)), sp = cp * 4 - s;
    setStep(s, sp);
    setGraph(prog(fora));
    const lp = prog(local);
    track.style.transform = `translateX(${-lp * Math.max(0, track.scrollWidth - innerWidth)}px)`;
  }
  addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
})();
