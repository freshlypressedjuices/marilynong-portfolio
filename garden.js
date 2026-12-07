/*
  garden.js — the ASCII lily garden
  ---------------------------------
  How it works, in three steps every frame:
  1. SCENE: draw the garden into a grid of cells. Each cell gets a brightness (0..1)
     and a colour. Petals are real 3D shapes, lit from the top left, so one side
     of a petal is brighter than the other.
  2. CHARACTERS: each cell's brightness picks a character. Faint cells get light
     marks like . and ' and bright cells get dense ones like # and @.
  3. GLOW: in dark mode, a blurred copy is added on top so the lilies glow.

  Each lily grows in stages: the stem shoots up, leaves unfurl as the stem passes
  them, a green bud swells, takes on its colour, then the petals open and curl back.

  Planting: the seed falls down the page into the garden, then the lilies grow from where it lands.
  Scroll back up to the starting page and the garden resets, so it can be planted again.

  Hover a lily: stem and flower sway gently together. Click it: its section opens.
  The bloom technique is inspired by arimecoa's "ASCII lily bouquet".
*/
(() => {
  'use strict';

  /* ================= 1. Settings you can change ================= */

  // One lily per section (Experience has two: one per tab).
  // id: the section it opens; tab: which tab inside that section (optional).
  // x: -1 (far left) to 1 (far right). y: 0 (top) to 1 (bottom). size: petal length, as a share of the garden height.
  // axis: which way the flower faces in 3D: [left/right, up/down, towards you].
  const LILIES = [
    { id: 'skills',     label: 'Skills',     x: -0.42, y: 0.22, size: 0.17,  axis: [-0.42, -0.62, 0.66], pal: 'yellow' },
    { id: 'contact',    label: 'Contact',    x: 0.44,  y: 0.20, size: 0.17,  axis: [0.44, -0.64, 0.63],  pal: 'orange' },
    { id: 'experience', tab: 'internships', label: 'Internships', x: -0.66, y: 0.60, size: 0.2, axis: [-0.62, -0.22, 0.75], pal: 'red' },
    { id: 'experience', tab: 'hackathons',  label: 'Hackathons',  x: 0.3,   y: 0.68, size: 0.17, axis: [0.45, -0.1, 0.88],  pal: 'coral' },
    { id: 'projects',   label: 'Projects',   x: 0.68,  y: 0.57, size: 0.2,   axis: [0.62, -0.18, 0.76],  pal: 'violet' },
    { id: 'about',      label: 'About me',   x: 0,     y: 0.43, size: 0.24,  axis: [-0.06, -0.4, 0.91], pal: 'pink' },
  ];
  // Extra open lilies that fill out the bouquet. They bloom but aren't clickable.
  const DECOR = [
    { x: -0.2,  y: 0.3,  size: 0.12,  axis: [-0.4, -0.7, 0.6],    pal: 'white' },
    { x: 0.22,  y: 0.29, size: 0.12,  axis: [0.4, -0.72, 0.58],   pal: 'coral' },
    { x: -0.88, y: 0.32, size: 0.11,  axis: [-0.8, -0.45, 0.4],   pal: 'pink' },
    { x: 0.9,   y: 0.3,  size: 0.11,  axis: [0.8, -0.45, 0.42],   pal: 'yellow' },
    { x: -0.34, y: 0.8,  size: 0.15,  axis: [-0.55, 0.05, 0.83],  pal: 'orange' },
    { x: 0.62,  y: 0.92, size: 0.14,  axis: [0.55, 0.05, 0.83],   pal: 'white' },
    { x: 0.02,  y: 0.86, size: 0.14,  axis: [0.02, -0.2, 0.98],   pal: 'coral' },
    { x: -0.9,  y: 0.84, size: 0.13,  axis: [-0.8, 0.12, 0.58],   pal: 'yellow' },
    { x: 0.92,  y: 0.84, size: 0.13,  axis: [0.8, 0.12, 0.58],    pal: 'red' },
    // more to fill the gaps
    { x: -0.64, y: 0.04, size: 0.12,  axis: [-0.5, -0.75, 0.45],  pal: 'orange' },
    { x: 0.7,   y: 0.03, size: 0.12,  axis: [0.5, -0.75, 0.45],   pal: 'pink' },
    { x: 0.0,   y: 0.12, size: 0.12,  axis: [0.05, -0.8, 0.6],    pal: 'yellow' },
    { x: -0.88, y: 0.58, size: 0.13,  axis: [-0.8, -0.2, 0.55],   pal: 'violet' },
    { x: 0.96,  y: 0.58, size: 0.12,  axis: [0.8, -0.2, 0.55],    pal: 'white' },
    { x: -0.24, y: 0.58, size: 0.13,  axis: [-0.3, -0.25, 0.9],   pal: 'yellow' },
    { x: -0.58, y: 0.94, size: 0.14,  axis: [-0.5, 0.1, 0.85],    pal: 'pink' },
    { x: 0.06,  y: 0.98, size: 0.12,  axis: [0.1, 0.1, 0.95],     pal: 'red' },
    { x: -0.12, y: 0.78, size: 0.11,  axis: [-0.2, -0.3, 0.92],   pal: 'violet' },
  ];
  // A few buds that never open, just for the look of the bouquet
  const BUDS = [
    { x: -0.14, y: 0.1,  size: 0.06,  axis: [-0.3, -0.95, 0.1], pal: 'pink',   ripe: 0.8 },
    { x: 0.16,  y: 0.07, size: 0.055, axis: [0.35, -0.93, 0.1], pal: 'red',    ripe: 0.1 },
    { x: 0.82,  y: 0.32, size: 0.05,  axis: [0.8, -0.55, 0.2],  pal: 'orange', ripe: 0.5 },
    { x: -0.66, y: 0.12, size: 0.055, axis: [-0.6, -0.8, 0.15], pal: 'violet', ripe: 0.6 },
    { x: 0.6,   y: 0.06, size: 0.05,  axis: [0.5, -0.86, 0.1],  pal: 'pink',   ripe: 0.0 },
    { x: -0.52, y: 0.5,  size: 0.05,  axis: [-0.7, -0.6, 0.3],  pal: 'red',    ripe: 0.0 },
    { x: 0.5,   y: 0.46, size: 0.05,  axis: [0.7, -0.62, 0.3],  pal: 'yellow', ripe: 0.9 },
  ];
  // the flowers sit in the top part of the garden; below that you see the stems gathering like a bouquet
  const FLOWER_TOP = 0.04, FLOWER_SPAN = 0.72;
  // when a section is open, the stems gather into a vase: where it sits (share of the garden height) and its glaze
  const VASE_TOP = 0.58, VASE_BOTTOM = 0.985, VASE_WIDTH = 0.11, VASE_SECONDS = 0.6;
  const VASE_DARK = [0.50, 0.14, 0.30], VASE_LIGHT = [1.00, 0.72, 0.84], VASE_BAND = [1.00, 0.90, 0.80];
  const GROW_ORDER = [5, 2, 4, 3, 0, 1];   // which lily starts first (indexes into LILIES)
  const STAGGER = 0.28;                 // seconds between lilies starting
  const STEM_SECONDS = 1.1;             // how long a stem takes to grow
  const SWAY_AMOUNT = 0.05;             // hover sway: how far (radians)
  const SWAY_SPEED = 1.3;               // hover sway: how fast
  const BREEZE = 0.012;                 // tiny sway all the time
  const GLOW = 0.55;                    // dark mode glow strength (0 = off)
  const FPS = 30;

  // Colours, as [red, green, blue] from 0 to 1
  const PALETTES = {
    pink:   { deep: [0.60, 0.05, 0.30], mid: [0.95, 0.34, 0.60], tip: [1.00, 0.86, 0.92], spots: 10 },
    red:    { deep: [0.34, 0.02, 0.06], mid: [0.78, 0.06, 0.14], tip: [0.96, 0.32, 0.36], spots: 8 },
    violet: { deep: [0.38, 0.16, 0.68], mid: [0.68, 0.50, 1.00], tip: [0.92, 0.86, 1.00], spots: 6 },
    yellow: { deep: [0.86, 0.46, 0.04], mid: [1.00, 0.80, 0.20], tip: [1.00, 0.95, 0.62], spots: 4 },
    orange: { deep: [0.78, 0.24, 0.03], mid: [1.00, 0.50, 0.10], tip: [1.00, 0.74, 0.36], spots: 14 },
    white:  { deep: [0.62, 0.80, 0.40], mid: [0.96, 0.96, 0.92], tip: [1.00, 1.00, 0.98], spots: 0 },
    coral:  { deep: [0.88, 0.30, 0.22], mid: [1.00, 0.55, 0.45], tip: [1.00, 0.84, 0.74], spots: 5 },
  };
  const STEM = [0.30, 0.56, 0.26], BUD = [0.52, 0.72, 0.36], STAMEN = [0.80, 0.62, 0.45], ANTHER = [0.85, 0.38, 0.10];
  const LEAF_DARK = [0.10, 0.36, 0.14], LEAF_LIGHT = [0.42, 0.74, 0.34], LEAF_UNDER = [0.48, 0.68, 0.52];

  // Characters from faint to dense
  const BUCKETS = [".'`", ",:;-~", "=+!|/\\<>()", "ivxnrcsz", "aeoumwCOQX", "#%&8B", "@$M"];
  const LEVELS = [0.07, 0.16, 0.3, 0.45, 0.6, 0.75, 0.9];

  /* ================= 2. Small maths helpers ================= */
  const TAU = Math.PI * 2, rad = d => d * Math.PI / 180;
  const clamp = (x, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeOut = x => 1 - Math.pow(1 - clamp(x), 3);
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = v => scale(v, 1 / (Math.hypot(v[0], v[1], v[2]) || 1));
  const blend = (a, b, k) => { k = clamp(k); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
  const LIGHT = unit([-0.45, -0.6, 0.66]);   // light comes from the top left
  function hash(a, b, c) {                   // the same inputs always give the same "random" number
    let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return (h ^ (h >>> 16)) >>> 0;
  }
  const rand = k => hash(k, 911, 37) / 4294967296;

  /* ================= 3. Page elements and state ================= */
  const root = document.documentElement;
  const canvas = document.getElementById('garden');
  const ctx = canvas.getContext('2d');
  const tagsEl = document.getElementById('tags');
  const panel = document.getElementById('panel');
  const gate = document.getElementById('gate');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const darkQuery = matchMedia('(prefers-color-scheme: dark)');
  const currentMode = () => root.dataset.theme || (darkQuery.matches ? 'dark' : 'light');

  const state = LILIES.map(() => ({ hov: 0, seen: false }));
  // sound effects live in sounds.js; this is a safe shortcut if that file didn't load
  const sfx = (name, arg, gap) => { if (window.GardenSound) GardenSound.play(name, arg, gap); };
  const chimed = new Set();   // lilies that have opened this planting (the first one plays the strum)
  let started = false, dropping = false, plantTime = 0, hovered = -1;
  const mouse = { x: null, y: null };        // in grid units

  // grid and drawing buffers (made in build())
  let ROWS = 0, COLS = 0, N = 0, CW = 6, CH = 12, boxW = 0, boxH = 0, fit = 1;
  let lum, rgb, masks = [], START = [], COUNT = [], img, px32, ascii, actx, glows = [];
  const FONT_PX = 10;

  /* ================= 4. Build the grid (on load and resize) ================= */
  function makeMasks(font) {
    const chars = BUCKETS.join('');
    START = []; COUNT = BUCKETS.map(b => b.length);
    BUCKETS.reduce((s, b, k) => { START[k] = s; return s + b.length; }, 0);
    masks = [...chars].map(ch => {
      const g = document.createElement('canvas'); g.width = CW; g.height = CH;
      const gx = g.getContext('2d');
      gx.font = font; gx.textBaseline = 'top'; gx.fillStyle = '#fff'; gx.fillText(ch, 0, 0);
      const d = gx.getImageData(0, 0, CW, CH).data, m = new Uint8Array(CW * CH);
      for (let k = 0; k < m.length; k++) m[k] = d[k * 4 + 3];
      return m;
    });
  }
  let maskKey = '';
  function build(force) {
    const box = { width: canvas.clientWidth, height: canvas.clientHeight };   // layout size (ignores the shrink)
    if (!box.width || !box.height) return;
    boxW = box.width; boxH = box.height;

    const font = `600 ${FONT_PX}px "IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace`;   // a heavier weight reads better small
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = font;
    CW = Math.max(1, Math.round(probe.measureText('M').width));
    CH = Math.round(FONT_PX * 1.15);

    // aim for characters about 5px tall on screen, like a fine embroidery
    ROWS = Math.round(clamp(boxH / 5.2, 90, 170));
    COLS = Math.round(ROWS * CH / CW * boxW / boxH);
    N = ROWS * COLS;
    fit = Math.min(1, (COLS / 4) / (ROWS * 0.55));   // shrink flowers on narrow screens

    canvas.width = COLS * CW;
    canvas.height = ROWS * CH;
    lum = new Float32Array(N);
    rgb = new Float32Array(N * 3);

    // pre-draw every character once, keeping only its shape (alpha). Only redone when the font changes,
    // so the garden can be rebuilt every frame while it slides beside the panel.
    const key = CW + 'x' + CH + (document.fonts ? document.fonts.status : '');
    if (force === true || key !== maskKey) { maskKey = key; makeMasks(font); }

    ascii = document.createElement('canvas');
    ascii = document.createElement('canvas'); ascii.width = canvas.width; ascii.height = canvas.height;
    actx = ascii.getContext('2d');
    img = actx.createImageData(canvas.width, canvas.height);
    px32 = new Uint32Array(img.data.buffer);
    glows = [2, 4, 8].map(s => { const g = document.createElement('canvas'); g.width = Math.ceil(canvas.width / s); g.height = Math.ceil(canvas.height / s); return g; });

    layout();
    lastDraw = -1e9;
  }

  // grid <-> world. World units: 1 = one row; x is 0 in the middle.
  const colOf = x => x * 2 + COLS / 2;
  const xOf = c => (c + 0.5 - COLS / 2) * 0.5;

  /* ================= 5. Layout: stems, leaves, flower positions ================= */
  let plants = [];
  function curve(p0, p1, bulge, n) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L, out = [];
    for (let k = 0; k < n; k++) {
      const s = k / (n - 1), b = bulge * Math.sin(Math.PI * s);
      out.push([p0[0] + dx * s + nx * b, p0[1] + dy * s + ny * b]);
    }
    return out;
  }
  let vaseR = 0, placedAt = -1;
  // with a section open, the vase bouquet is centred in the space right of the panel,
  // shrunk only if it's wider than that space
  function fitVase() {
    let span = vaseR * 1.3;
    for (const p of plants) span = Math.max(span, Math.abs(p.vase.pos[0]) + p.size * 1.1);
    const share = Math.min(1, (2 * span) / (COLS * 0.5));      // bouquet width as a share of the garden width
    const W = boxW, room = W - panel.offsetWidth - 32;
    root.style.setProperty('--shrink', String(clamp(room / (share * W), 0.3, 1)));
    root.style.setProperty('--shift', panel.offsetWidth / 2 + 'px');
  }
  function layout() {
    const half = COLS / 4, ground = ROWS + 14;
    const H = Math.min(half, ROWS);     // how wide the bouquet is when it's in the vase
    vaseR = H * VASE_WIDTH;
    placedAt = -1;
    const make = (o, i, isBud, decor = false) => {
      const pos = [o.x * half, (FLOWER_TOP + o.y * FLOWER_SPAN) * ROWS];
      const base = [pos[0] * 0.12, ground];
      const bulge = ROWS * 0.016 * Math.sign(o.x || 1) * (i % 2 ? 1 : -0.6);
      // in the vase: flowers gather closer together (low ones most), stems meet inside the vase
      // in the vase: flowers gather closer together (low ones most), stems meet just inside the neck
      const vx = o.x * H * 0.55 * (1 - 0.5 * o.y);
      const vase = { pos: [vx, (0.03 + o.y * 0.5) * ROWS], base: [vx * 0.03, (VASE_TOP + 0.08) * ROWS] };
      const p = { o, isBud, i, pos, base, path: curve(base, pos, bulge, 16), size: o.size * ROWS * fit, leaves: [], decor,
        full: { pos, base }, vase, bulge };
      if (!isBud) {
        const big = o.size > 0.14;
        const fracs = big ? [0.42, 0.56, 0.7] : [0.6, 0.74];
        p.leaves = fracs.map((fr, j) => {
          const sd = i * 31 + j * 7 + 3, side = (i + j) % 2 ? 1 : -1;
          return {
            frac: fr + (rand(sd) - 0.5) * 0.05, side,
            spread: rad(28 + rand(sd + 1) * 28),
            len: ROWS * (0.2 - j * 0.025) * (0.8 + rand(sd + 2) * 0.4) * (big ? 1 : 0.75) * fit,
            wid: ROWS * (0.019 + rand(sd + 3) * 0.007) * fit,
            droop: rad(25 + rand(sd + 4) * 40),
            twist: 1 + rand(sd + 5) * 2.4, phase: rand(sd + 6) * TAU,
          };
        });
      }
      return p;
    };
    plants = [
      ...BUDS.map((b, i) => make(b, i + 10, true)),
      ...DECOR.map((d, i) => make(d, i + 30, false, true)),
      ...LILIES.map((l, i) => make(l, i, false)),
    ];
    // when each plant starts growing (seconds after the seed is planted)
    fitVase();
    plants.forEach(p => {
      p.start = p.isBud ? 0.5 + (p.i - 10) * 0.2 : p.decor ? 0.4 + (p.i - 30) * 0.15 : 0.25 + GROW_ORDER.indexOf(p.i) * STAGGER;
    });
  }

  /* ================= 6. Painting into the grid ================= */
  function setCell(i, l, c) { lum[i] = l; const j = i * 3; rgb[j] = c[0]; rgb[j + 1] = c[1]; rgb[j + 2] = c[2]; }

  // Paint a tapering stroke along a list of points.
  // For every cell inside it, fn(cell, along 0..1, across -1..1, row, col) decides its brightness and colour.
  function brush(pts, widths, fn) {
    const n = pts.length;
    if (n < 2) return;
    const segs = [];
    let ymin = 1e9, ymax = -1e9, wmax = 0;
    for (let s = 0; s < n - 1; s++) {
      const ax = pts[s][0], ay = pts[s][1], dx = pts[s + 1][0] - ax, dy = pts[s + 1][1] - ay;
      segs.push({ ax, ay, dx, dy, inv: 1 / (dx * dx + dy * dy + 1e-9), w0: widths[s], dw: widths[s + 1] - widths[s] });
      ymin = Math.min(ymin, ay, ay + dy); ymax = Math.max(ymax, ay, ay + dy);
      wmax = Math.max(wmax, widths[s], widths[s + 1]);
    }
    const r0 = Math.max(0, Math.floor(ymin - wmax - 1)), r1 = Math.min(ROWS, Math.ceil(ymax + wmax + 1));
    for (let r = r0; r < r1; r++) {
      const py = r + 0.5;
      // only look at the columns this stroke can reach on this row
      let x0 = 1e9, x1 = -1e9;
      for (const g of segs) {
        const pw = Math.max(g.w0, g.w0 + g.dw) + 1;
        if (py < Math.min(g.ay, g.ay + g.dy) - pw || py > Math.max(g.ay, g.ay + g.dy) + pw) continue;
        x0 = Math.min(x0, Math.min(g.ax, g.ax + g.dx) - pw);
        x1 = Math.max(x1, Math.max(g.ax, g.ax + g.dx) + pw);
      }
      if (x0 > x1) continue;
      const c0 = Math.max(0, Math.floor(colOf(x0))), c1 = Math.min(COLS, Math.ceil(colOf(x1)));
      for (let c = c0; c < c1; c++) {
        const pxw = xOf(c);
        let best = 1, bs = -1, bu = 0;
        for (let s = 0; s < segs.length; s++) {
          const g = segs[s], qx = pxw - g.ax, qy = py - g.ay;
          const u = clamp((qx * g.dx + qy * g.dy) * g.inv);
          const ex = qx - g.dx * u, ey = qy - g.dy * u;
          const w = Math.max(1e-3, g.w0 + g.dw * u);
          const q2 = (ex * ex + ey * ey) / (w * w);
          if (q2 < best) { best = q2; bs = s; bu = u; }
        }
        if (bs < 0) continue;
        const g = segs[bs];
        const side = Math.sign(g.dx * (py - g.ay) - g.dy * (pxw - g.ax)) || 1;
        fn(r * COLS + c, (bs + bu) / (n - 1), Math.sqrt(best) * side, r, c);
      }
    }
  }

  function stem(pts, w0, w1) {
    const n = pts.length;
    const widths = pts.map((_, k) => w0 + (w1 - w0) * k / (n - 1));
    const dark = scale(STEM, 0.6), lite = scale(STEM, 1.25);
    brush(pts, widths, (i, a, q) => setCell(i, 0.42 + 0.35 * (1 - Math.abs(q)) - 0.18 * q, blend(dark, lite, 0.5 - 0.5 * q)));
  }

  function leaf(start, stemAng, L, unfurl) {
    if (unfurl <= 0.01) return;
    const n = 12, len = L.len * (0.3 + 0.7 * unfurl), wid = L.wid * (0.4 + 0.6 * unfurl);
    const ang0 = stemAng + L.side * L.spread * unfurl;           // opens away from the stem
    const dir = Math.cos(ang0) >= 0 ? 1 : -1;
    const pts = [], widths = [];
    let x = start[0], y = start[1];
    for (let k = 0; k < n; k++) {
      const a = k / (n - 1);
      pts.push([x, y]);
      const tw = Math.cos(L.twist * a + L.phase);                 // the leaf twists, so it looks wider and narrower
      widths.push(Math.max(0.06, wid * Math.sin(Math.PI * Math.pow(a, 0.5)) * (0.25 + 0.75 * Math.abs(tw))));
      const ang = ang0 + dir * L.droop * Math.pow(a, 1.6) * unfurl;   // and droops under its own weight
      x += Math.cos(ang) * len / (n - 1); y += Math.sin(ang) * len / (n - 1);
    }
    brush(pts, widths, (i, a, q) => {
      const aq = Math.abs(q), back = Math.cos(L.twist * a + L.phase) < 0;
      const lit = (q > 0) !== back ? 1 : 0;                       // folded like a V: one half catches the light
      let l = 0.42 + 0.28 * lit + 0.22 * Math.pow(1 - aq, 0.7);
      if (aq < 0.08) l = back ? 0.78 : 0.34;                      // midrib
      l *= 0.8 + 0.2 * clamp(a * 6);
      const c = back ? blend(scale(LEAF_UNDER, 0.8), LEAF_UNDER, 1 - aq) : blend(LEAF_DARK, LEAF_LIGHT, 0.3 + 0.45 * lit + 0.25 * (1 - aq));
      setCell(i, clamp(l), c);
    });
  }

  // One lily in 3D: six petals around an axis, opened by `open` (0 = bud, 1 = fully open)
  function lily(center, axis, size, open, ripe, seed, pal, bright) {
    if (size < 0.5) return;
    const a3 = unit(axis), ref = Math.abs(a3[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const u3 = unit(cross(a3, ref)), v3 = cross(a3, u3), c3 = [center[0], center[1], 0];
    const budCol = scale(BUD, 0.9);
    const petals = [];
    for (let k = 0; k < 6; k++) {
      const inner = k % 2 === 1, phi = rad(15) + k * Math.PI / 3;
      const radial = add(scale(u3, Math.cos(phi)), scale(v3, Math.sin(phi)));
      const tangent = cross(a3, radial);
      const tilt = rad(6 + (inner ? 68 : 76) * open);             // how far the petal leans out
      const curl = rad(48) * Math.pow(Math.max(open, 0), 1.5);     // tips curl back as it opens
      const len = size * (inner ? 0.94 : 1), wid = size * (inner ? 0.26 : 0.2), n = 9;
      const pts3 = [], widths = [];
      let p = add(c3, scale(radial, size * 0.04));
      for (let s = 0; s < n; s++) {
        const a = s / (n - 1);
        pts3.push(p);
        widths.push(wid * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(a, 0.999), 0.65)), 0.85));
        const th = tilt + curl * a * a;
        p = add(p, scale(add(scale(a3, Math.cos(th)), scale(radial, Math.sin(th))), len / (n - 1)));
      }
      const along = unit([pts3[4][0] - pts3[0][0], pts3[4][1] - pts3[0][1], pts3[4][2] - pts3[0][2]]);
      const normal = unit(cross(along, tangent));
      const sideways = Math.hypot(tangent[0], tangent[1]);         // petals seen edge-on look thinner
      petals.push({
        depth: pts3.reduce((s, q) => s + q[2], 0) / n,
        pts: pts3.map(q => [q[0], q[1]]),
        widths: widths.map(w => Math.max(w * Math.max(sideways, 0.3), 0.08)),
        normal, back: normal[2] < 0, seed: seed * 10 + k,
      });
    }
    petals.sort((a, b) => a.depth - b.depth);                      // far petals first, near petals on top
    for (const pt of petals) {
      const light = 0.35 + 0.65 * Math.max(0, dot(scale(pt.normal, pt.back ? -1 : 1), LIGHT));
      brush(pt.pts, pt.widths, (i, a, q, r, c) => {
        const aq = Math.abs(q);
        let l = light * (0.62 + 0.38 * Math.pow(1 - aq, 0.6)) * (pt.back ? 0.8 : 1);
        l *= 0.75 + 0.35 * clamp(a * 2);                            // darker at the base
        if (aq < 0.1) l *= 0.65;                                    // groove down the middle
        let col = blend(pal.deep, pal.mid, a * 2.4);
        col = blend(col, pal.tip, (a - 0.55) * 1.8 + (aq - 0.7) * 1.6);
        col = blend(col, [1, 1, 1], (light - 0.8) * 1.5 * (1 - aq) * 0.6);   // a little shine where the light hits
        col = blend(budCol, col, ripe * clamp(0.3 + a * 1.5) + ripe * 0.3);   // unripe buds are green
        if (a > 0.08 && a < 0.4 && open > 0.4 && hash(c, r, pt.seed) % 100 < pal.spots) l = 0.2;   // freckles
        setCell(i, clamp(l * bright), col);
      });
    }
    // stamens and anthers appear as it opens
    const show = smooth(0.35, 0.85, open);
    if (show <= 0) return;
    const sw = ROWS / 150;
    for (let k = 0; k < 7; k++) {
      const pistil = k === 6, phi = k * TAU / 6 + 0.3;
      const radial = add(scale(u3, Math.cos(phi)), scale(v3, Math.sin(phi)));
      const th = pistil ? 0 : rad(28) * open;
      const d3 = add(scale(a3, Math.cos(th)), scale(radial, Math.sin(th)));
      const ln = size * (pistil ? 0.62 : 0.55) * show;
      const mid = add(add(c3, scale(d3, ln * 0.5)), scale(radial, pistil ? 0 : 0.4)), tip = add(c3, scale(d3, ln));
      brush([[c3[0], c3[1]], [mid[0], mid[1]], [tip[0], tip[1]]], [0.22 * sw, 0.18 * sw, 0.15 * sw], i => setCell(i, 0.55 * bright, STAMEN));
      if (!pistil) brush([[tip[0] - d3[0] * 0.9 * sw, tip[1] - d3[1] * 0.9 * sw], [tip[0] + d3[0] * 0.4 * sw, tip[1] + d3[1] * 0.4 * sw]],
        [0.55 * sw, 0.55 * sw], i => setCell(i, 0.9 * bright, ANTHER));
    }
  }

  /* ================= 7. The scene at time t ================= */
  function rotateAround(p, o, ang) {
    const dx = p[0] - o[0], dy = p[1] - o[1], c = Math.cos(ang), s = Math.sin(ang);
    return [o[0] + dx * c - dy * s, o[1] + dx * s + dy * c];
  }
  const heads = LILIES.map(() => ({ x: 0, y: 0, size: 0, open: 0 }));

  function scene(t, time) {
    lum.fill(0);
    const dark = currentMode() === 'dark';
    // fireflies drifting up at night
    if (dark) {
      const off = Math.floor(time * 3);
      for (let k = 0; k < N; k += 7) if (hash(k, off, 5) % 1000 < 3) setCell(k, 0.32, [1, 0.8, 0.4]);
    }
    if (!started) return;

    // move every plant between its full-screen spot and its spot in the vase
    const v = smooth(0, 1, vaseP);
    if (v !== placedAt) {
      placedAt = v;
      const mix = (a, b) => [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v];
      for (const p of plants) {
        p.pos = mix(p.full.pos, p.vase.pos);
        p.base = mix(p.full.base, p.vase.base);
        p.path = curve(p.base, p.pos, p.bulge * (1 - 0.6 * v), 16);
      }
    }

    const sw = ROWS / 150;
    for (const p of plants) {
      const tl = t - p.start;
      if (tl <= 0) continue;
      const li = p.isBud || p.decor ? -1 : p.i;
      const s = li >= 0 ? state[li] : null;

      // sway: a tiny breeze, plus a fuller sway while hovered (s.hov fades in and out)
      let ang = reduceMotion ? 0 : BREEZE * (0.6 * Math.sin(time * 0.45 + p.i) + 0.4 * Math.sin(time * 0.8 + p.i * 2));
      if (s && !reduceMotion) ang += Math.sin(time * SWAY_SPEED + p.i * 2) * SWAY_AMOUNT * s.hov;
      const bend = (pt, k) => rotateAround(pt, p.base, ang * Math.pow(k, 1.3));

      // stem
      const grow = easeOut(tl / STEM_SECONDS);
      const n = Math.max(2, Math.round(16 * grow));
      const stemPts = [];
      for (let k = 0; k < n; k++) {
        const f = (k / (n - 1)) * grow, fi = f * (p.path.length - 1), k0 = Math.min(p.path.length - 2, Math.floor(fi)), u = fi - k0;
        const a = p.path[k0], b = p.path[k0 + 1];
        stemPts.push(bend([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], f));
      }
      // leaves unfurl once the stem has grown past them
      for (const L of p.leaves) {
        const fi = L.frac * (p.path.length - 1), k0 = Math.floor(fi), u = fi - k0;
        const a = p.path[k0], b = p.path[k0 + 1];
        const at = bend([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], L.frac);
        const stemAng = Math.atan2(b[1] - a[1], b[0] - a[0]) + ang * L.frac;
        leaf(at, stemAng, L, smooth(L.frac, L.frac + 0.3, grow));
      }
      stem(stemPts, (p.isBud ? 0.7 : 0.85) * sw, (p.isBud ? 0.45 : 0.5) * sw);

      // flower: swell as a green bud, colour in, then open
      const tf = tl - STEM_SECONDS;
      if (tf <= 0) continue;
      const head = bend(p.pos, 1);
      const axis = (() => { const c = Math.cos(ang), sn = Math.sin(ang), a = p.o.axis; return [a[0] * c - a[1] * sn, a[0] * sn + a[1] * c, a[2]]; })();
      const swell = smooth(0, 0.6, tf);
      if (p.isBud) {
        lily(head, axis, p.size * (0.4 + 0.6 * swell), 0.04 + 0.02 * Math.sin(time * 0.9 + p.i), p.o.ripe * swell, 90 + p.i, PALETTES[p.o.pal], 0.9);
        continue;
      }
      const ripe = smooth(0.4, 1.5, tf);
      const opening = smooth(1.0, 2.7, tf);
      const breathe = reduceMotion ? 0 : 0.07 * (0.5 - 0.5 * Math.cos(TAU * (tf - 3) / 7 + p.i * 0.9)) * smooth(2.7, 4, tf);
      const open = opening * (1 - breathe);
      const size = p.size * (0.35 + 0.65 * swell) * (0.5 + 0.5 * Math.max(open, ripe * 0.6));
      const bright = s ? (s.seen ? 1 : 0.94) + 0.12 * s.hov : 0.85;
      lily(head, axis, size, open, ripe, p.i * 7 + 3, PALETTES[p.o.pal], bright);
      if (!s) continue;
      if (open > 0.5 && !chimed.has(p.i)) {                       // the first lily to open: the tune stops, one harp strum
        if (!chimed.size && tf < 4) { if (window.GardenSound) GardenSound.stopMelody(); sfx('bloom'); }
        chimed.add(p.i);
      }
      Object.assign(heads[li], { x: head[0], y: head[1], size, open });
    }
    vase(v);
  }

  // The vase: a rounded ceramic shape lit from the top left. It rises from below as the stems gather,
  // and is drawn over the stems so they disappear inside it.
  function vase(v) {
    if (v < 0.01) return;
    const top = VASE_TOP * ROWS, height = (VASE_BOTTOM - VASE_TOP) * ROWS;
    const lift = (1 - v) * (height + 8);                       // starts below the screen and rises
    // a tall, slim shape: flared lip, narrow neck, gentle belly low down, then the foot
    const radius = t => t < 0.12 ? vaseR * (1 - 0.25 * smooth(0, 0.12, t))
      : vaseR * (0.75 + 0.35 * Math.pow(Math.sin(Math.PI * Math.pow((t - 0.12) / 0.88, 1.4)), 1.5));
    const r0 = Math.max(0, Math.floor(top + lift)), r1 = Math.min(ROWS, Math.ceil(top + lift + height));
    for (let r = r0; r < r1; r++) {
      const t = (r + 0.5 - top - lift) / height;
      if (t < 0 || t > 1) continue;
      const rad = radius(t);
      const c0 = Math.max(0, Math.floor(colOf(-rad))), c1 = Math.min(COLS, Math.ceil(colOf(rad)));
      for (let c = c0; c < c1; c++) {
        const nx = xOf(c) / rad;
        if (nx < -1 || nx > 1) continue;
        const nz = Math.sqrt(1 - nx * nx);
        let l = 0.3 + 0.55 * Math.max(0, -0.6 * nx + 0.75 * nz) * (1 - 0.25 * t);
        let col = blend(VASE_DARK, VASE_LIGHT, l);
        if (nx > -0.6 && nx < -0.42 && t > 0.15 && t < 0.85) l += 0.22;            // shine
        if (t > 0.16 && t < 0.19) { col = VASE_BAND; l = 0.5 + 0.3 * nz; }         // painted band below the neck
        if (t < 0.025) { l = 0.78; col = VASE_LIGHT; }                              // rim
        setCell(r * COLS + c, clamp(l), col);
      }
    }
  }

  /* ================= 8. Grid -> characters -> canvas ================= */
  function draw(frame) {
    const dark = currentMode() === 'dark';
    const W = canvas.width;
    px32.fill(0);
    const flicker = reduceMotion ? 0 : Math.floor(frame / 3);    // characters shimmer a little
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c, L = lum[i];
      if (L < LEVELS[0]) continue;
      let level = 0;
      while (level < LEVELS.length - 1 && L >= LEVELS[level + 1]) level++;
      const m = masks[START[level] + hash(r, c, flicker) % COUNT[level]];
      const j = i * 3;
      let R, G, B;
      if (dark) {
        const k = (0.45 + 0.75 * L) * 1.5;
        R = rgb[j] * k; G = rgb[j + 1] * k; B = rgb[j + 2] * k;
      } else {
        // on cream: keep each colour's hue but darken it like ink, so pale petal tips still show.
        // brighter parts of the petal become darker, denser ink, like shading on paper.
        const y = 0.3 * rgb[j] + 0.59 * rgb[j + 1] + 0.11 * rgb[j + 2] + 1e-3;
        const k = Math.min(1.1, (0.52 - 0.22 * L) / y);
        R = rgb[j] * k; G = rgb[j + 1] * k; B = rgb[j + 2] * k;
      }
      const pr = Math.min(255, 255 * R) | 0, pg = Math.min(255, 255 * G) | 0, pb = Math.min(255, 255 * B) | 0;
      let o = r * CH * W + c * CW, mi = 0;
      for (let y = 0; y < CH; y++, o += W) {
        for (let x = 0; x < CW; x++, mi++) {
          const v = m[mi];
          if (v) px32[o + x] = (v << 24) | (pb << 16) | (pg << 8) | pr;
        }
      }
    }
    actx.putImageData(img, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(ascii, 0, 0);
    if (dark && GLOW > 0) {
      let src = ascii;
      for (const g of glows) {
        const gx = g.getContext('2d');
        gx.imageSmoothingEnabled = true;
        gx.clearRect(0, 0, g.width, g.height);
        gx.drawImage(src, 0, 0, g.width, g.height);
        src = g;
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = GLOW;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(glows[2], 0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
  }

  /* ================= 9. Tags (the clickable labels under each lily) ================= */
  let tagHover = -1;
  const tagEls = LILIES.map((L, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tag'; b.textContent = L.label; b.dataset.open = L.id;
    if (L.tab) b.dataset.tab = L.tab;
    b.addEventListener('pointerenter', () => { tagHover = i; });
    b.addEventListener('pointerleave', () => { tagHover = -1; });
    b.addEventListener('focus', () => { tagHover = i; });
    b.addEventListener('blur', () => { tagHover = -1; });
    tagsEl.appendChild(b);
    return b;
  });
  const TAG_COLORS = {
    light: { pink: '#B8325F', red: '#A3192A', violet: '#5E3BA6', yellow: '#9A6A04', orange: '#B4500F', coral: '#B8473A' },
    dark:  { pink: '#FF9EBD', red: '#FF6A70', violet: '#C3A7FF', yellow: '#FFD45E', orange: '#FFB06A', coral: '#FF9C8A' },
  };
  function colorTags() {
    const set = TAG_COLORS[currentMode()];
    tagEls.forEach((t, i) => t.style.setProperty('--c', set[LILIES[i].pal]));
  }

  /* ================= 10. Animation loop ================= */
  let lastDraw = -1e9, vaseP = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    const cw = canvas.clientWidth, chh = canvas.clientHeight;
    if (cw && chh && (cw !== boxW || chh !== boxH)) build();
    // gather into / spread out of the vase
    const vaseTarget = document.body.classList.contains('panel-open') ? 1 : 0;
    const dt = Math.min(0.1, (now - (tick.last || now)) / 1000); tick.last = now;
    vaseP = reduceMotion ? vaseTarget : vaseP + clamp(vaseTarget - vaseP, -dt / VASE_SECONDS, dt / VASE_SECONDS);
    if (!ROWS) return;
    const time = now / 1000;

    // hover: which lily is the cursor over?
    let h = tagHover;
    if (h < 0 && mouse.x !== null) {
      let best = Infinity;
      heads.forEach((hd, i) => {
        if (hd.open < 0.5) return;
        const d = Math.hypot(mouse.x - hd.x, mouse.y - hd.y);
        if (d < hd.size * 0.9 && d < best) { best = d; h = i; }
      });
    }
    if (h !== hovered) {
      if (h >= 0) sfx('rustle', 0, 0.25);
      hovered = h;
      canvas.style.cursor = h >= 0 ? 'pointer' : '';
      tagEls.forEach((t, i) => t.classList.toggle('hot', i === h));
    }
    state.forEach((s, i) => { s.hov += ((i === hovered ? 1 : 0) - s.hov) * 0.04; });

    if (now - lastDraw >= 1000 / FPS - 2) {
      lastDraw = now;
      const t = started ? (now - plantTime) / 1000 : 0;
      scene(t, time);
      draw(Math.floor(time * FPS));
      // keep each tag under its lily
      tagEls.forEach((tg, i) => {
        const hd = heads[i];
        const x = colOf(hd.x) / COLS * boxW, y = (hd.y + hd.size * 0.95) / ROWS * boxH;
        tg.style.transform = `translate(${x}px, ${y}px) translateX(-50%)`;
        tg.classList.toggle('on', hd.open > 0.85);
      });
    }
  }

  /* ================= 11. Pointer ================= */
  function toGrid(e) {
    const box = canvas.getBoundingClientRect();
    const mx = e.clientX - box.left, my = e.clientY - box.top;
    if (mx < -40 || my < -40 || mx > box.width + 40 || my > box.height + 40) return null;
    return { x: xOf(mx / box.width * COLS - 0.5), y: my / box.height * ROWS };
  }
  window.addEventListener('pointermove', e => { const g = toGrid(e); mouse.x = g ? g.x : null; mouse.y = g ? g.y : null; }, { passive: true });
  document.addEventListener('pointerleave', () => { mouse.x = mouse.y = null; });
  canvas.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') mouse.x = mouse.y = null; });
  canvas.addEventListener('click', e => {
    const g = toGrid(e);
    if (!g) return;
    let hit = -1, best = Infinity;
    heads.forEach((hd, i) => {
      const d = Math.hypot(g.x - hd.x, g.y - hd.y);
      if (hd.open > 0.3 && d < hd.size * 0.9 && d < best) { best = d; hit = i; }
    });
    if (hit >= 0) openSection(LILIES[hit].id, LILIES[hit].tab);
    else if (panel.classList.contains('open')) closePanel();
  });

  /* ================= 12. Section panel ================= */
  const navButtons = [...document.querySelectorAll('.nav [data-open]')];
  let lastFocus = null;
  // switch tabs inside a section (e.g. Experience: Internships / Hackathons)
  function showTab(sec, tab) {
    const tabs = [...sec.querySelectorAll('[role="tab"]')];
    if (!tabs.length) return null;
    if (!tabs.some(t => t.dataset.tab === tab)) tab = tabs[0].dataset.tab;
    tabs.forEach(t => { const on = t.dataset.tab === tab; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    sec.querySelectorAll('[role="tabpanel"]').forEach(p => { p.hidden = p.dataset.tab !== tab; });
    const i = LILIES.findIndex(l => l.id === sec.id && l.tab === tab);
    if (i >= 0) { state[i].seen = true; tagEls[i].classList.add('seen'); }
    return tab;
  }
  panel.addEventListener('click', e => {
    const t = e.target.closest('[role="tab"]');
    if (t) showTab(t.closest('.sec'), t.dataset.tab);
  });
  panel.addEventListener('keydown', e => {           // left/right arrows move between tabs
    const t = e.target.closest('[role="tab"]');
    if (!t || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const tabs = [...t.parentElement.querySelectorAll('[role="tab"]')];
    const next = tabs[(tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    showTab(t.closest('.sec'), next.dataset.tab); next.focus();
  });
  function openSection(id, tab) {
    const sec = document.getElementById(id);
    if (!sec || !sec.classList.contains('sec')) return;
    lastFocus = document.activeElement;
    panel.querySelectorAll('.sec').forEach(s => { s.hidden = s !== sec; });
    if (!started) plant('instant');
    else if (scrollY < gate.offsetHeight - 2) scrollToGarden(true);   // bring the whole garden into view
    const wasOpen = panel.classList.contains('open');
    if (!wasOpen) sfx('whooshIn');                 // gathering into the vase
    panel.classList.add('open');
    setGardenSide(true);
    panel.setAttribute('aria-hidden', 'false');
    panel.inert = false;
    panel.scrollTop = 0;
    navButtons.forEach(b => b.setAttribute('aria-current', String(b.dataset.open === id)));
    if (!showTab(sec, tab)) {
      const i = LILIES.findIndex(l => l.id === id);
      if (i >= 0) { state[i].seen = true; tagEls[i].classList.add('seen'); }
    }
    try { history.replaceState(null, '', '#' + id); } catch (e) {}
    setTimeout(() => sec.querySelector('h2').focus({ preventScroll: true }), 60);
  }
  function closePanel() {
    if (panel.classList.contains('open')) sfx('whooshOut');
    panel.classList.remove('open');
    setGardenSide(false);
    panel.setAttribute('aria-hidden', 'true');
    panel.inert = true;
    navButtons.forEach(b => b.setAttribute('aria-current', 'false'));
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
  }
  panel.inert = true;
  document.addEventListener('click', e => {
    const opener = e.target.closest('[data-open]');
    if (opener) { e.preventDefault(); openSection(opener.dataset.open, opener.dataset.tab); }
  });
  document.getElementById('close').addEventListener('click', closePanel);
  document.getElementById('home').addEventListener('click', e => { e.preventDefault(); closePanel(); scrollToGarden(true); });

  // the garden fills the screen under the top bar. When a section opens on the left, the bouquet gathers
  // into a vase and shrinks into the space right of the panel; it spreads back out when the panel closes.
  const bar = document.querySelector('.bar');
  const gardenSection = document.getElementById('gardenSection');
  function sizeBar() {
    root.style.setProperty('--bar', bar.offsetHeight + 'px');
  }
  addEventListener('resize', sizeBar);
  sizeBar();
  // panel open: the stems gather into a vase (vaseP in the animation loop) while CSS shrinks the garden to the right
  function setGardenSide(open) {
    document.body.classList.toggle('panel-open', open);
  }
  function scrollToGarden(smooth) {
    window.scrollTo({ top: gate.offsetHeight, behavior: smooth && !reduceMotion ? 'smooth' : 'instant' });
  }

  /* ================= 13. Starting page: plant the seed ================= */
  const plantBtn = document.getElementById('plant');
  const seedArt = document.getElementById('seedArt');
  function grow(instant) {
    started = true;
    chimed.clear();
    // a little melody while the stems grow, sped up to end just before the first lily opens (open > 0.5 at ~1.85s)
    if (!instant && !reduceMotion) sfx('grow', Math.min(...plants.filter(p => !p.isBud && !p.decor).map(p => p.start)) + STEM_SECONDS + 1.85);
    updateNight();
    plantedAt = performance.now();
    plantTime = performance.now() - (instant || reduceMotion ? 30000 : 0);
  }
  // mode: 'seed' = drop the seed then grow, 'grow' = just grow, 'instant' = fully grown straight away
  function plant(mode) {
    if (dropping) return;
    if (started) {
      if (mode !== 'seed') return;
      reset();                       // planting again from the starting page: clear the old garden first
    }
    if (mode !== 'instant') sfx('entrance');       // the garden opening up
    if (mode !== 'seed' || reduceMotion) {
      grow(mode === 'instant');
      if (mode === 'instant' || mode === 'seed') scrollToGarden(mode === 'seed');
      return;
    }
    dropping = true;
    // a copy of the seed falls from the button to the bottom middle of the screen, where the stems come up,
    // while the page scrolls down to the garden
    const from = seedArt.getBoundingClientRect();
    const seed = document.createElement('pre');
    seed.className = 'falling-seed';
    seed.textContent = seedArt.textContent;
    seed.setAttribute('aria-hidden', 'true');
    document.body.appendChild(seed);
    plantBtn.classList.add('planted');
    const toX = innerWidth / 2 - from.width / 2, toY = innerHeight - from.height * 0.7;
    const anim = seed.animate([
      { transform: `translate(${from.left}px, ${from.top}px) rotate(0deg)`, opacity: 1 },
      { transform: `translate(${from.left + (toX - from.left) * 0.4}px, ${from.top - 30}px) rotate(-12deg)`, opacity: 1, offset: 0.2, easing: 'ease-in' },
      { transform: `translate(${toX}px, ${toY}px) rotate(8deg)`, opacity: 1, offset: 0.85 },
      { transform: `translate(${toX}px, ${toY + 14}px) rotate(0deg) scale(.7)`, opacity: 0 },
    ], { duration: 1300, easing: 'cubic-bezier(.45, 0, .8, .6)', fill: 'forwards' });
    setTimeout(() => scrollToGarden(true), 200);
    anim.onfinish = () => {
      seed.remove();
      sfx('plip');                                 // the seed lands
      dropping = false;
      grow(false);
    };
  }
  // back on the starting page: clear the garden so it can be planted again
  let plantedAt = 0;
  function reset() {
    started = false;
    updateNight();
    if (panel.classList.contains('open')) closePanel();
    heads.forEach(hd => Object.assign(hd, { size: 0, open: 0 }));
    plantBtn.classList.remove('planted');
  }
  // checked on every scroll: back near the top clears the garden, scrolled down without planting grows it
  const gateInView = () => scrollY < gate.offsetHeight * 0.5;
  function onScroll() {
    if (dropping) return;
    if (started && scrollY < gate.offsetHeight * 0.3 && performance.now() - plantedAt > 1500) reset();
    else if (!started && scrollY > gate.offsetHeight * 0.6) plant('grow');
  }
  addEventListener('scroll', onScroll, { passive: true });
  plantBtn.addEventListener('click', () => plant('seed'));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && panel.classList.contains('open')) closePanel();
    // Enter plants the seed, unless it's pressing some other button or link
    else if (e.key === 'Enter' && gateInView() && !dropping && !e.target.closest('a, button:not(#plant), input, textarea')) {
      e.preventDefault(); plant('seed');
    }
  });
  function typeHello() {
    const el = document.getElementById('hello');
    const text = el.textContent;
    if (reduceMotion) return;
    el.textContent = '';
    const caret = document.createElement('span');
    caret.className = 'caret';
    el.appendChild(caret);
    let n = 0;
    const step = () => {
      if (started || n >= text.length) return;
      caret.before(text[n++]);
      setTimeout(step, 70 + Math.random() * 70);
    };
    setTimeout(step, 350);
  }

  /* ================= 14. Sun / moon toggle ================= */
  const themeBtn = document.getElementById('theme');
  function syncTheme() {
    themeBtn.setAttribute('aria-label', currentMode() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    colorTags();
    updateNight();
  }
  // crickets and wind play while the garden is grown and it's dark mode
  function updateNight() {
    if (window.GardenSound) GardenSound.setNight(started && currentMode() === 'dark');
  }
  // the speaker button: sound on/off (remembered for next time)
  const soundBtn = document.getElementById('sound');
  function syncSound() {
    const off = !!(window.GardenSound && GardenSound.muted);
    soundBtn.setAttribute('aria-pressed', String(off));
    soundBtn.setAttribute('aria-label', off ? 'Turn sounds on' : 'Mute sounds');
  }
  soundBtn.addEventListener('click', () => {
    if (!window.GardenSound) return;
    GardenSound.setMuted(!GardenSound.muted);
    syncSound();
  });
  if (!window.GardenSound) soundBtn.hidden = true;
  syncSound();
  themeBtn.addEventListener('click', () => {
    const next = currentMode() === 'dark' ? 'light' : 'dark';
    // matching the device again? then just follow the device
    if (next === (darkQuery.matches ? 'dark' : 'light')) delete root.dataset.theme;
    else root.dataset.theme = next;
    syncTheme();
  });
  // the device switched light/dark: follow it (and the toggle shows the new mode)
  darkQuery.addEventListener('change', () => { delete root.dataset.theme; syncTheme(); });

  /* ================= 15. Go ================= */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';   // we choose where the page starts
  syncTheme();
  build();
  if (document.fonts) document.fonts.ready.then(() => build(true));

  const fromHash = location.hash.slice(1);
  if (fromHash && document.getElementById(fromHash)?.classList.contains('sec')) { plant('instant'); openSection(fromHash); }
  else { typeHello(); plantBtn.focus({ preventScroll: true }); }
  requestAnimationFrame(tick);
})();
