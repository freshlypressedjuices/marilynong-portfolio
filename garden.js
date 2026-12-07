/*
  garden.js — the ASCII lily garden
  ---------------------------------
  Every lily, stem and leaf is a set of characters ("particles") drawn on a <canvas>.
  Each frame we work out where every character should be (its target), then let it
  spring towards that spot. That spring is what makes the flowers wobble and settle.

  - Hover a lily: the whole stem and flower sway gently, and its tag lights up.
  - Optional: set SWIRL to true and characters swirl around the cursor
    (same maths as the ConnectSphere particle sphere).
  - Click a lily (or its tag, or the menu): its section slides in.
*/
(() => {
  'use strict';

  /* ---------- 1. The lilies: one per section. Edit labels, colours or positions here. ---------- */
  // x, y = where the flower head sits, as a fraction of the garden box (0 = left/top, 1 = right/bottom)
  // size = how big the flower is; spin = how the petals are turned
  const LILIES = [
    { id: 'skills',     label: 'Skills',     x: 0.27, y: 0.15, size: 0.66, spin: 0.85, light: '#B07C06', dark: '#FFD45E' },
    { id: 'contact',    label: 'Contact',    x: 0.73, y: 0.13, size: 0.66, spin: 0.05, light: '#C85A16', dark: '#FFB06A' },
    { id: 'experience', label: 'Experience', x: 0.19, y: 0.53, size: 0.82, spin: 0.55, light: '#B5222F', dark: '#FF5D63' },
    { id: 'projects',   label: 'Projects',   x: 0.81, y: 0.50, size: 0.86, spin: 0.30, light: '#6A43B0', dark: '#C3A7FF' },
    { id: 'about',      label: 'About me',   x: 0.50, y: 0.33, size: 1.00, spin: 0.15, light: '#D2416E', dark: '#FF9EBD' },
  ];
  const GROW_ORDER = [1, 3, 0, 4, 2];       // stagger: which lily starts growing first
  const GROW_MS = 2600;                     // how long one lily takes to grow and bloom

  // Hover sway: how far (radians) and how fast a hovered lily sways
  const SWAY_AMOUNT = 0.045;
  const SWAY_SPEED = 1.3;

  // Swirl around the cursor (ConnectSphere maths). Off for now: set to true to bring it back.
  const SWIRL = false;
  const INFLUENCE_RADIUS = 150;
  const SWIRL_RADIANS = 1.1;
  const PUSH_PX = 30;
  const MOUSE_EASE = 0.2;

  const COLORS = {
    light: { bg: '#FAF6EC', stem: '#4E7B3A', leaf: '#5E8A47', anther: '#7A3F12', ground: '#8BA477' },
    dark:  { bg: '#0E1411', stem: '#5FAF4E', leaf: '#77C463', anther: '#FFDDA0', ground: '#3D5A39' },
  };
  const RAMP = '.:-=+*#%@';

  /* ---------- 2. Set-up ---------- */
  const root = document.documentElement;
  const canvas = document.getElementById('garden');
  const ctx = canvas.getContext('2d');
  const tagsEl = document.getElementById('tags');
  const panel = document.getElementById('panel');
  const gate = document.getElementById('gate');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const darkQuery = matchMedia('(prefers-color-scheme: dark)');

  let W = 0, H = 0, dpr = 1, fontPx = 12, cellW = 7.4, cellH = 12;
  let parts = [], stars = [], geo = [], palette = null, mode = 'light';
  let started = false, hovered = -1;
  const mouse = { x: 0, y: 0, rawX: null, rawY: null };
  const state = LILIES.map(() => ({ ang: 0, vel: 0, lift: 0, hov: 0, grow: 0, start: null, seen: false }));

  const clamp01 = v => Math.max(0, Math.min(1, v));
  const ease = t => 1 - Math.pow(1 - t, 3);
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

  /* ---------- 3. Colours for the current mode ---------- */
  function currentMode() {
    return root.dataset.theme || (darkQuery.matches ? 'dark' : 'light');
  }
  const hexToRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;

  // 6 shades per colour: light, faint characters -> strong, dense characters
  function shades(hex, dark) {
    const c = hexToRgb(hex), bg = hexToRgb(COLORS[dark ? 'dark' : 'light'].bg);
    const end = dark ? [255, 255, 255] : [25, 15, 15];
    return [0, 1, 2, 3, 4, 5].map(b => {
      const t = b / 5;
      return rgb(t < 0.6 ? mix(bg, c, 0.5 + (t / 0.6) * 0.5) : mix(c, end, ((t - 0.6) / 0.4) * (dark ? 0.35 : 0.3)));
    });
  }
  function buildPalette() {
    mode = currentMode();
    const dark = mode === 'dark', C = COLORS[mode];
    palette = {
      lily: LILIES.map(l => shades(dark ? l.dark : l.light, dark)),
      stem: shades(C.stem, dark), leaf: shades(C.leaf, dark),
      anther: C.anther, ground: C.ground,
    };
    tagsEl.querySelectorAll('.tag').forEach((t, i) => t.style.setProperty('--c', dark ? LILIES[i].dark : LILIES[i].light));
  }

  /* ---------- 4. Build the shapes (runs on load and whenever the garden resizes) ---------- */
  function stemPointRest(g, s) {
    // quadratic curve from the root up to the flower head
    const a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, c = s * s;
    return { x: a * g.rx + b * g.cx + c * g.hx, y: a * g.ry + b * g.cy + c * g.hy };
  }

  function build() {
    const box = canvas.getBoundingClientRect();
    W = box.width; H = box.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    fontPx = W < 480 ? 8.5 : W < 760 ? 10 : 11.5;
    cellW = fontPx * 0.52;                                   // characters overlap a little so the petals look filled in
    cellH = fontPx * 0.78;
    const base = Math.min(W * 0.22, H * 0.21);
    const rootY = H - cellH * 1.5;
    parts = [];

    geo = LILIES.map((L, i) => {
      const hx = W * L.x, hy = H * L.y;
      const rx = W * 0.5 + (L.x - 0.5) * W * 0.16;
      return { rx, ry: rootY, hx, hy, cx: rx + (hx - rx) * 0.18, cy: hy + (rootY - hy) * 0.38, R: base * L.size };
    });

    // ground: a soft strip of grass along the bottom
    for (let x = cellW; x < W - cellW; x += cellW) {
      for (let row = 0; row < 2; row++) {
        const r = hash(x, row);
        if (r < (row ? 0.35 : 0.7)) {
          parts.push({ kind: 'ground', i: -1, lx: x, ly: H - cellH * (0.6 + row), ch: ",.'`;"[Math.floor(r * 50) % 5], b: 2, u: 0 });
        }
      }
    }

    LILIES.forEach((L, i) => {
      const g = geo[i];
      // stem
      const len = Math.hypot(g.hx - g.rx, g.hy - g.ry) * 1.05;
      const steps = Math.ceil(len / (cellH * 0.7));
      for (let k = 0; k <= steps; k++) {
        const s = k / steps;
        if (s > 0.9) break;                                   // the flower covers the top of the stem
        const p = stemPointRest(g, s), q = stemPointRest(g, Math.min(1, s + 0.02));
        const tilt = Math.atan2(q.x - p.x, p.y - q.y);
        const ch = Math.abs(tilt) < 0.25 ? '|' : tilt > 0 ? '/' : '\\';
        parts.push({ kind: 'stem', i, s, lx: 0, ly: 0, ch, b: 4, u: s });
        if (L.size > 0.8) parts.push({ kind: 'stem', i, s, lx: cellW * (tilt > 0 ? 1 : -1) * 0.7, ly: 0, ch, b: 2, u: s });
      }
      // two leaves on each stem
      [0.3, 0.52].forEach((s0, n) => {
        const side = (n + i) % 2 ? 1 : -1;
        const p = stemPointRest(g, s0), q = stemPointRest(g, s0 + 0.02);
        const up = Math.atan2(q.y - p.y, q.x - p.x);
        const dir = up + side * 0.95;
        const leafLen = g.R * 0.85;
        const reach = Math.ceil(leafLen / cellW) + 2;
        for (let gy = -reach; gy <= reach; gy++) for (let gx = -reach; gx <= reach; gx++) {
          const dx = gx * cellW, dy = gy * cellH;
          const u = dx * Math.cos(dir) + dy * Math.sin(dir);
          const v = -dx * Math.sin(dir) + dy * Math.cos(dir);
          if (u <= 0 || u > leafLen) continue;
          const f = u / leafLen;
          const centre = side * leafLen * 0.18 * f * f;          // leaves droop at the tip
          const w = leafLen * 0.13 * Math.sin(Math.PI * Math.pow(f, 0.8));
          const off = Math.abs(v - centre);
          if (off > w) continue;
          const d = 1 - off / w * 0.7;
          // leaf characters follow the leaf's direction, so it reads like a blade of grass
          const ang = Math.atan2(Math.sin(dir), Math.cos(dir) * 0.6);
          const deg = ((ang * 180 / Math.PI) % 180 + 180) % 180;
          const ch = deg < 22 || deg > 158 ? '-' : deg < 68 ? '\\' : deg < 112 ? '|' : '/';
          parts.push({ kind: 'leaf', i, s: s0, lx: dx, ly: dy, ch, b: Math.round(d * 5), u: s0 + 0.12 * f });
        }
      });
    });

    // flowers: smaller ones first so the big centre lily is drawn on top
    const order = LILIES.map((_, i) => i).sort((a, b) => LILIES[a].size - LILIES[b].size);
    order.forEach(i => {
      const L = LILIES[i], g = geo[i], R = g.R;
      const reachX = Math.ceil(R * 1.1 / cellW), reachY = Math.ceil(R * 1.0 / cellH);
      for (let gy = -reachY; gy <= reachY; gy++) for (let gx = -reachX; gx <= reachX; gx++) {
        const dx = gx * cellW, dy = gy * cellH;
        const ux = dx, uy = dy / 0.84;                         // squash a little: we see the lily from slightly above
        let best = 0, bestU = 1, rib = false;
        for (let k = 0; k < 6; k++) {
          const a = L.spin + k * Math.PI / 3;
          const petalLen = R * (k % 2 ? 0.9 : 1);               // inner and outer petals
          const u = ux * Math.cos(a) + uy * Math.sin(a);
          const v = -ux * Math.sin(a) + uy * Math.cos(a);
          if (u <= 0 || u > petalLen) continue;
          const f = u / petalLen;
          const curl = petalLen * 0.1 * Math.pow(f, 2.5) * (k % 2 ? 1 : -1);   // petal tips curl back
          const w = petalLen * 0.33 * Math.sin(Math.PI * Math.pow(f, 0.65));
          const off = Math.abs(v - curl);
          if (off > w) continue;
          let d = 1 - off / w * 0.55 - f * 0.12;
          const isRib = off < cellW * 0.5 && f > 0.15 && f < 0.8;
          if (isRib) d = Math.max(d, 0.97);
          if (d > best) { best = d; bestU = f; rib = isRib; }
        }
        if (best <= 0) continue;
        let ch = RAMP[Math.min(8, Math.floor(best * 8))], b = Math.round(best * 4);
        if (rib) { b = 5; }
        if (!rib && bestU < 0.45 && hash(gx + i * 31, gy) < 0.07) { ch = 'o'; b = 5; } // freckles
        parts.push({ kind: 'petal', i, lx: dx, ly: dy, ch, b, u: bestU });
      }
      // stamens: six thin filaments ending in anthers
      for (let k = 0; k < 6; k++) {
        const a = L.spin + Math.PI / 6 + k * Math.PI / 3;
        const sLen = R * 0.55;
        for (let t = cellW * 1.2; t < sLen; t += cellW * 0.9) {
          parts.push({ kind: 'stamen', i, lx: Math.cos(a) * t, ly: Math.sin(a) * t * 0.84, ch: '.', b: 5, u: t / sLen * 0.6 });
        }
        parts.push({ kind: 'anther', i, lx: Math.cos(a) * sLen, ly: Math.sin(a) * sLen * 0.84, ch: 'o', b: 5, u: 0.7 });
      }
      parts.push({ kind: 'anther', i, lx: 0, ly: 0, ch: '*', b: 5, u: 0 });
    });

    // night sky
    stars = Array.from({ length: Math.round(W * H / 9000) }, (_, k) => ({
      x: hash(k, 1) * W, y: hash(k, 2) * H * 0.85, ph: hash(k, 3) * 6.28, ch: hash(k, 4) < 0.15 ? '+' : '.',
    }));
  }

  /* ---------- 5. Where things are right now (with sway) ---------- */
  function stemPoint(i, s) {
    const g = geo[i], p = stemPointRest(g, s);
    const a = state[i].ang * Math.pow(s, 1.3);               // the stem bends more near the top
    const dx = p.x - g.rx, dy = p.y - g.ry;
    return { x: g.rx + dx * Math.cos(a) - dy * Math.sin(a), y: g.ry + dx * Math.sin(a) + dy * Math.cos(a), a };
  }
  function headPoint(i) {
    const p = stemPoint(i, 1);
    return { x: p.x, y: p.y + state[i].lift, a: state[i].ang };
  }

  /* ---------- 6. Tags (the clickable labels under each lily) ---------- */
  LILIES.forEach((L, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tag';
    b.textContent = L.label;
    b.dataset.open = L.id;
    b.addEventListener('pointerenter', () => { tagHover = i; });
    b.addEventListener('pointerleave', () => { tagHover = -1; });
    b.addEventListener('focus', () => { tagHover = i; });
    b.addEventListener('blur', () => { tagHover = -1; });
    tagsEl.appendChild(b);
  });
  let tagHover = -1;
  const tagEls = [...tagsEl.children];

  /* ---------- 7. Every frame ---------- */
  function frame(now) {
    requestAnimationFrame(frame);
    if (!W) return;
    const time = now / 1000;

    if (mouse.rawX !== null) {
      mouse.x += (mouse.rawX - mouse.x) * MOUSE_EASE;
      mouse.y += (mouse.rawY - mouse.y) * MOUSE_EASE;
    }
    const swirlOn = SWIRL && mouse.rawX !== null && !reduceMotion;

    // which lily is under the cursor?
    let h = tagHover;
    if (h < 0 && mouse.rawX !== null) {
      let best = Infinity;
      geo.forEach((g, i) => {
        const p = headPoint(i), d = Math.hypot(mouse.rawX - p.x, mouse.rawY - p.y);
        if (d < g.R * 0.95 && d < best && state[i].grow > 0.7) { best = d; h = i; }
      });
    }
    if (h !== hovered) {
      hovered = h;
      canvas.style.cursor = h >= 0 ? 'pointer' : '';
      tagEls.forEach((t, i) => t.classList.toggle('hot', i === h));
    }

    // update each lily: growth, sway, lift
    state.forEach((s, i) => {
      if (s.start !== null) s.grow = reduceMotion ? 1 : clamp01((now - s.start) / GROW_MS);
      // a slow breeze all the time, and a fuller sway while hovered;
      // s.hov fades in and out, so the sway starts and stops smoothly
      s.hov += ((i === hovered ? 1 : 0) - s.hov) * 0.04;
      const breeze = reduceMotion ? 0 : Math.sin(time * 0.6 + i * 1.3) * 0.01;
      const sway = reduceMotion ? 0 : Math.sin(time * SWAY_SPEED + i * 2) * SWAY_AMOUNT * s.hov;
      s.ang += (breeze + sway - s.ang) * 0.05;
      s.lift += ((i === hovered && !reduceMotion ? -4 : 0) - s.lift) * 0.04;
    });

    const dark = mode === 'dark';
    ctx.clearRect(0, 0, W, H);
    ctx.font = `${fontPx}px "IBM Plex Mono", ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (dark) {
      ctx.fillStyle = '#EEEDE6';
      stars.forEach(st => {
        ctx.globalAlpha = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(time * 1.3 + st.ph));
        ctx.fillText(st.ch, st.x, st.y);
      });
    }
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';

    // where each lily head is this frame
    const heads = geo.map((_, i) => headPoint(i));
    const blooms = state.map(s => ease(clamp01((s.grow - 0.5) / 0.5)));
    const stemGrow = state.map(s => ease(clamp01(s.grow / 0.55)));

    let lastStyle = '';
    for (const p of parts) {
      let tx, ty;
      if (p.kind === 'ground') {
        if (!started) { p.px = undefined; continue; }
        tx = p.lx; ty = p.ly;
      } else if (p.kind === 'stem' || p.kind === 'leaf') {
        if (stemGrow[p.i] < p.u) { p.px = undefined; continue; }
        const sp = stemPoint(p.i, p.s);
        const leafScale = p.kind === 'leaf' ? clamp01((stemGrow[p.i] - p.s) / 0.25) : 1;
        const lx = p.lx * leafScale, ly = p.ly * leafScale;
        tx = sp.x + lx * Math.cos(sp.a) - ly * Math.sin(sp.a);
        ty = sp.y + lx * Math.sin(sp.a) + ly * Math.cos(sp.a);
      } else {
        const bloom = blooms[p.i];
        if (bloom <= 0 || p.u > bloom * 1.05) { p.px = undefined; continue; }
        const scale = 0.35 + 0.65 * bloom, hd = heads[p.i], a = hd.a;   // the flower turns with its stem
        const lx = p.lx * scale, ly = p.ly * scale;
        tx = hd.x + lx * Math.cos(a) - ly * Math.sin(a);
        ty = hd.y + lx * Math.sin(a) + ly * Math.cos(a);
      }

      // swirl around the cursor (from the ConnectSphere sphere)
      if (swirlOn) {
        const dx = tx - mouse.x, dy = ty - mouse.y, dist = Math.hypot(dx, dy);
        if (dist < INFLUENCE_RADIUS) {
          const t = 1 - dist / INFLUENCE_RADIUS;
          const falloff = t * t * (3 - 2 * t);
          const sw = falloff * SWIRL_RADIANS, c = Math.cos(sw), s = Math.sin(sw);
          const ndx = dx * c - dy * s, ndy = dx * s + dy * c;
          const len = Math.max(dist, 0.001), push = falloff * PUSH_PX;
          tx = mouse.x + ndx + (ndx / len) * push;
          ty = mouse.y + ndy + (ndy / len) * push;
        }
      }

      // spring towards the target, so characters wobble back into place
      // (without the swirl, characters sit exactly on their target, so the whole lily moves as one piece)
      if (p.px === undefined || reduceMotion || !SWIRL) { p.px = tx; p.py = ty; p.vx = 0; p.vy = 0; }
      else {
        p.vx = (p.vx + (tx - p.px) * 0.16) * 0.74;
        p.vy = (p.vy + (ty - p.py) * 0.16) * 0.74;
        p.px += p.vx; p.py += p.vy;
      }

      let style, alpha = 1;
      if (p.kind === 'ground') { style = palette.ground; alpha = 0.7; }
      else if (p.kind === 'stem') style = palette.stem[p.b];
      else if (p.kind === 'leaf') style = palette.leaf[p.b];
      else if (p.kind === 'anther') style = palette.anther;
      else if (p.kind === 'stamen') style = palette.stem[4];
      else {
        style = palette.lily[p.i][p.b];
        const s = state[p.i];
        alpha = (s.seen ? 0.95 : 0.85) + 0.15 * s.hov;
      }
      if (style !== lastStyle) { ctx.fillStyle = style; lastStyle = style; }
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.fillText(p.ch, p.px, p.py);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // keep each tag under its lily
    tagEls.forEach((t, i) => {
      const hd = heads[i];
      t.style.transform = `translate(${hd.x}px, ${hd.y + geo[i].R * 0.86}px) translateX(-50%)`;
      t.classList.toggle('on', blooms[i] > 0.85);
    });
  }

  /* ---------- 8. Pointer: swirl, hover, click ---------- */
  function setPointer(e) {
    const box = canvas.getBoundingClientRect();
    mouse.rawX = e.clientX - box.left;
    mouse.rawY = e.clientY - box.top;
    if (mouse.rawX < -40 || mouse.rawY < -40 || mouse.rawX > W + 40 || mouse.rawY > H + 40) { mouse.rawX = mouse.rawY = null; return; }
  }
  window.addEventListener('pointermove', setPointer, { passive: true });
  window.addEventListener('pointerdown', setPointer, { passive: true });
  document.addEventListener('pointerleave', () => { mouse.rawX = mouse.rawY = null; });
  canvas.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') mouse.rawX = mouse.rawY = null; });

  canvas.addEventListener('click', e => {
    const box = canvas.getBoundingClientRect();
    const x = e.clientX - box.left, y = e.clientY - box.top;
    let hit = -1, best = Infinity;
    geo.forEach((g, i) => {
      const p = headPoint(i), d = Math.hypot(x - p.x, y - p.y);
      if (d < g.R * 0.95 && d < best) { best = d; hit = i; }
    });
    if (hit >= 0) openSection(LILIES[hit].id);
    else if (panel.classList.contains('open')) closePanel();
  });

  /* ---------- 9. Section panel ---------- */
  const navButtons = [...document.querySelectorAll('.nav [data-open]')];
  let lastFocus = null;

  function openSection(id) {
    const sec = document.getElementById(id);
    if (!sec || !sec.classList.contains('sec')) return;
    if (!started) plant(true);
    lastFocus = document.activeElement;
    panel.querySelectorAll('.sec').forEach(s => { s.hidden = s !== sec; });
    panel.classList.add('open');
    panel.setAttribute('aria-hidden', 'false');
    panel.inert = false;
    panel.scrollTop = 0;
    navButtons.forEach(b => b.setAttribute('aria-current', String(b.dataset.open === id)));
    const i = LILIES.findIndex(l => l.id === id);
    if (i >= 0) {
      state[i].seen = true;
      tagEls[i].classList.add('seen');
    }
    try { history.replaceState(null, '', '#' + id); } catch (e) {}
    setTimeout(() => sec.querySelector('h2').focus({ preventScroll: true }), 60);
  }
  function closePanel() {
    panel.classList.remove('open');
    panel.setAttribute('aria-hidden', 'true');
    panel.inert = true;
    navButtons.forEach(b => b.setAttribute('aria-current', 'false'));
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  }
  panel.inert = true;

  document.addEventListener('click', e => {
    const opener = e.target.closest('[data-open]');
    if (opener) { e.preventDefault(); openSection(opener.dataset.open); }
  });
  document.getElementById('close').addEventListener('click', closePanel);
  document.getElementById('home').addEventListener('click', e => { e.preventDefault(); closePanel(); window.scrollTo({ top: 0 }); });

  /* ---------- 10. Starting page: plant the seed ---------- */
  function plant(instant) {
    if (started) return;
    started = true;
    gate.classList.add('gone');
    document.body.classList.remove('gated');
    setTimeout(() => { gate.hidden = true; }, 750);
    const now = performance.now();
    GROW_ORDER.forEach((i, k) => {
      state[i].start = instant || reduceMotion ? now - GROW_MS : now + 450 + k * 320;
    });
    try { sessionStorage.setItem('planted', '1'); } catch (e) {}
  }
  document.getElementById('plant').addEventListener('click', () => plant(false));
  document.getElementById('skip').addEventListener('click', () => plant(true));

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && panel.classList.contains('open')) closePanel();
    else if (e.key === 'Enter' && !started && e.target.id !== 'skip') { e.preventDefault(); plant(false); }
  });

  // type out "Hi, I'm Marilyn."
  function typeHello() {
    const el = document.getElementById('hello');
    const text = el.textContent;
    if (reduceMotion) return;
    el.textContent = '';
    const caret = document.createElement('span');
    caret.className = 'caret';
    el.appendChild(caret);
    let n = 0;
    const tick = () => {
      if (started || n >= text.length) return;
      caret.before(text[n++]);
      setTimeout(tick, 70 + Math.random() * 70);
    };
    setTimeout(tick, 350);
  }

  /* ---------- 11. Sun / moon toggle ---------- */
  const themeBtn = document.getElementById('theme');
  function syncThemeButton() {
    themeBtn.setAttribute('aria-label', currentMode() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  }
  themeBtn.addEventListener('click', () => {
    const next = currentMode() === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (e) {}
    buildPalette(); syncThemeButton();
  });
  darkQuery.addEventListener('change', () => {
    // if the device switches mode and the visitor never chose, follow the device
    let saved = null;
    try { saved = localStorage.getItem('theme'); } catch (e) {}
    if (!saved) { delete root.dataset.theme; buildPalette(); syncThemeButton(); }
  });

  /* ---------- 12. Go ---------- */
  buildPalette();
  syncThemeButton();
  build();
  new ResizeObserver(() => build()).observe(canvas);
  if (document.fonts) document.fonts.ready.then(() => build());

  const fromHash = location.hash.slice(1);
  let planted = false;
  try { planted = sessionStorage.getItem('planted') === '1'; } catch (e) {}
  if (fromHash && document.getElementById(fromHash)?.classList.contains('sec')) {
    plant(true); openSection(fromHash);
  } else if (planted) {
    plant(true);
  } else {
    typeHello();
    document.getElementById('plant').focus({ preventScroll: true });
  }
  requestAnimationFrame(frame);
})();
