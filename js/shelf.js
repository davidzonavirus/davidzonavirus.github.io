/* =========================================================
   ASCII bookshelf for learning.html.

   1. Draws a wooden bookcase at low resolution on a hidden canvas:
      one shelf per link in <nav class="shelf-index"> (Classes, Hardware,
      Software, Enrichment). Each shelf page's <article class="entry">s go
      first; the rest of each shelf is filled with books.
   2. Re-renders that picture as colored characters on the page:
      '|' for spine edges, '-' for bands, and a density ramp for fill.
   3. Each shelf's name is set into the board beneath it: [ HARDWARE ].

   Hover a book to see it; click any book to open its shelf's page
   (your entries jump straight to their write-up).
   A book's look comes from its title, so it never changes once added.
   ========================================================= */
(function () {
  const root = document.querySelector('.bookcase');
  if (!root) return;
  // One shelf per link in <nav class="shelf-index">; each link is that shelf's page.
  const links = [...document.querySelectorAll('.shelf-index a')];
  if (!links.length) { root.remove(); return; }

  // ---- Scene sizes, in art pixels (1 art px = S CSS px) ----
  const S = 2, MAXW = 880;
  const POST = 9, CORNICE = 12, BASE = 16, COMP = 66, BOARD = 10;
  // ---- ASCII cell, in CSS px (must be multiples of S) ----
  const CW = 6, CH = 10;
  const RAMP = ' .:-=+*#%@';
  const FONT = 'bold 10px "Cascadia Mono", Consolas, Menlo, ui-monospace, monospace';

  const CLOTH = {
    vellum:  ['#eadfc8', '#ddd0b4', '#cdbb98', '#f1e7d3', '#d6c3a0', '#bfa47e'],
    leather: ['#6c3b28', '#84502f', '#8a2420', '#9e322a', '#4a2a1e', '#7a4430', '#6a3024'],
    cloth:   ['#46685a', '#577a62', '#365a4c', '#8d3028', '#566a52'],
  };
  const GOLD = '#d2a54c', RIBBON = '#e7a83a';

  // ---- Helpers ----
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    return `rgb(${Math.round((t - r) * p + r)},${Math.round((t - g) * p + g)},${Math.round((t - b) * p + b)})`;
  }
  const text = (el, sel) => ((el.querySelector(sel) || {}).textContent || '').trim();

  function makeBook(key, extra) {
    const h = hash(key);
    const roll = (h >>> 11) % 100;
    const style = roll < 46 ? 'vellum' : roll < 86 ? 'leather' : 'cloth';
    const list = CLOTH[style];
    return Object.assign({
      h, style, color: list[(h >>> 17) % list.length],
      w: 10 + (h % 9), ht: 42 + ((h >>> 5) % 17),
    }, extra);
  }

  // ---- Shelves, and the entries on each shelf's page ----
  const shelves = links.map(a => ({ name: a.textContent.trim(), href: a.getAttribute('href'), items: [] }));

  // Read each shelf page; every <article class="entry"> becomes a book.
  // (Needs the site to be served over http, which GitHub Pages and the dev server do.
  //  If a page can't be read, that shelf is just filled.)
  function loadItems() {
    const seen = {};
    return Promise.all(shelves.map(s =>
      fetch(s.href)
        .then(r => r.ok ? r.text() : '')
        .then(html => {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          s.items = [...doc.querySelectorAll('article.entry')].map(el => {
            const code = text(el, '.entry-code');
            const title = [code, text(el, '.entry-title')].filter(Boolean).join(' ') || 'Untitled';
            const author = text(el, '.by');
            const key = title + '|' + author;
            seen[key] = (seen[key] || 0) + 1;
            return makeBook(key + '#' + seen[key], {
              title, author, id: el.id, real: true,
              fav: el.classList.contains('fav'),
              reading: el.classList.contains('reading'),
            });
          });
        })
        .catch(() => {})
    ));
  }

  // ---- DOM ----
  root.innerHTML = '<canvas></canvas><p class="case-readout"></p>';
  const canvas = root.querySelector('canvas');
  const out = canvas.getContext('2d');
  const readout = root.querySelector('.case-readout');
  const IDLE = 'Hover over a book. Click one to open its shelf.';
  readout.textContent = IDLE;

  const scene = document.createElement('canvas');
  const ctx = scene.getContext('2d', { willReadFrequently: true });

  let artW = 0, artH = 0, inner = 0, rows = [], hits = [], hover = null, cols = 0, lines = 0;

  // ---- Layout: fill every shelf edge to edge ----
  function layout() {
    inner = artW - POST * 2;
    rows = [];
    const usable = inner - 4;
    shelves.forEach(s => {
      let row = { shelf: s, items: [], x: 2 };
      const place = b => {
        if (row.x + b.w > usable + 2 && row.items.length) { rows.push(row); row = { shelf: s, items: [], x: 2 }; }
        row.items.push({ b, w: b.w, h: Math.min(b.ht, COMP - 7) });
        row.x += b.w;
      };
      s.items.forEach(place);
      for (let k = 0; usable + 2 - row.x >= 10; k++) {
        const f = makeBook(`fill|${s.name}|${k}`, { real: false, shelf: s });
        f.w = Math.min(f.w, usable + 2 - row.x);
        place(f);
      }
      row.last = true;
      rows.push(row);
    });
    // widen a few books so each row ends exactly at the wall, then set x positions
    rows.forEach(row => {
      let left = usable + 2 - row.items.reduce((n, it) => n + it.w, 0) - 2;
      for (let j = 0; left > 0 && row.items.length; j++, left--) row.items[(j * 7) % row.items.length].w++;
      let x = 2;
      row.items.forEach(it => { it.x = x; x += it.w; });
    });
    artH = CORNICE + rows.length * (COMP + BOARD) - BOARD + BASE;
  }

  // ---- Scene drawing (hidden canvas) ----
  const fill = (c, x, y, w, h) => { if (w > 0 && h > 0) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); } };

  function spine(x, y, w, h, b, lit) {
    const c = b.color, v = b.h >>> 23;
    fill(c, x, y, w, h);
    fill(shade(c, .2), x, y, 1, h);
    fill(shade(c, -.3), x + w - 2, y, 1, h);
    fill(shade(c, -.6), x + w - 1, y, 1, h);
    if (b.style === 'vellum') {
      const py = y + Math.round(h * (0.1 + (v % 3) * 0.04)), ph = 7 + (v % 3);
      fill(v % 4 === 0 ? '#7a2a22' : '#2a1d17', x + 2, py, w - 4, ph);
      fill('#f0e2c6', x + 3, py + (ph >> 1), Math.max(2, w - 7), 1);
      fill(shade(c, -.4), x + 3, py + ph + 5, w - 7, 1);
      if (v % 2) fill(shade(c, -.4), x + 3, py + ph + 9, w - 9, 1);
      if (v % 5 === 1) fill('#2a1d17', x + 2, y + h - 13, w - 4, 5);
    } else if (b.style === 'leather') {
      [0.1, 0.28, 0.46, 0.64, 0.82].forEach(f => {
        const by = y + Math.round(h * f);
        fill(shade(c, .35), x + 1, by, w - 2, 1);
        fill(shade(c, -.5), x + 1, by + 1, w - 2, 1);
      });
      const ly = y + Math.round(h * 0.1) + 3, lh = Math.round(h * 0.18) - 4;
      fill(v % 3 === 0 ? '#1c120d' : '#b03a2e', x + 2, ly, w - 4, lh);
      fill('#e6c88c', x + 3, ly + (lh >> 1), w - 6, 1);
    } else {
      [0.07, 0.1, 0.9, 0.93].forEach(f => fill(GOLD, x + 1, y + Math.round(h * f), w - 2, 1));
      const ly = y + Math.round(h * 0.18);
      fill('#1c120d', x + 2, ly, w - 4, 6);
      fill(GOLD, x + 3, ly + 2, w - 6, 1);
    }
    if (b.reading) {
      const rx = x + (w >> 1) - 1;
      fill(RIBBON, rx, y - 8, 3, 9);
    }
    if (lit) fill('rgba(255,240,215,.38)', x, y, w, h);
  }

  function bands(y, colors) { colors.forEach((c, i) => fill(c, 0, y + i, artW, 1)); }

  function drawScene() {
    const rand = rng(11);
    ctx.clearRect(0, 0, artW, artH);
    hits = [];

    const bodyH = artH - CORNICE - BASE;
    fill('#24140e', POST, CORNICE, inner, bodyH);
    for (let x = POST; x < POST + inner; x++) {
      if (rand() < 0.3) fill('rgba(0,0,0,.35)', x, CORNICE, 1, bodyH);
    }

    rows.forEach((row, i) => {
      const top = CORNICE + i * (COMP + BOARD), bot = top + COMP;
      for (let k = 0; k < 5; k++) fill(`rgba(0,0,0,${0.5 - k * 0.1})`, POST, top + k, inner, 1);
      row.items.forEach(it => {
        const lit = hover && hover.b === it.b;
        const x = POST + it.x, y = bot - it.h - (lit ? 2 : 0);
        spine(x, y, it.w, it.h, it.b, lit);
        hits.push({ it, row, x, y: bot - it.h, w: it.w, h: it.h });
      });
      if (i < rows.length - 1) {
        ['#c08a62', '#9a6848', '#8a5a3e', '#7a4b33', '#74462f', '#6e4430', '#5e3a28', '#4e2f20', '#3a2318', '#1e110b']
          .forEach((c, k) => fill(c, POST - 1, bot + k, inner + 2, 1));
      }
    });

    const post = ['#2e1b12', '#5a3626', '#7a4b33', '#9a6848', '#b07d5a', '#9a6848', '#7a4b33', '#5e3a28', '#3a2318'];
    post.forEach((c, k) => { fill(c, k, 0, 1, artH); fill(c, artW - 1 - k, 0, 1, artH); });
    bands(0, ['#3a2318', '#b07d5a', '#c08a62', '#9a6848', '#6e4430', '#3a2318',
              '#8a5a3e', '#a8765a', '#7a4b33', '#5a3626', '#3a2318', '#1e110b']);
    bands(artH - BASE, ['#1e110b', '#9a6848', '#c08a62', '#a8765a', '#8a5a3e', '#7a4b33', '#74462f', '#6e4430',
                        '#74462f', '#6e4430', '#5e3a28', '#3a2318', '#9a6848', '#6e4430', '#4e2f20', '#2e1b12']);
  }

  // ---- ASCII pass ----
  function render() {
    drawScene();
    const d = ctx.getImageData(0, 0, artW, artH).data;
    const cw = CW / S, ch = CH / S;              // cell size in art px (3 x 5)
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(cols * CW * dpr)) {
      canvas.width = Math.round(cols * CW * dpr);
      canvas.height = Math.round(lines * CH * dpr);
      canvas.style.width = cols * CW + 'px';
      canvas.style.height = lines * CH + 'px';
    }
    out.setTransform(dpr, 0, 0, dpr, 0, 0);
    out.clearRect(0, 0, cols * CW, lines * CH);
    out.font = FONT;
    out.textBaseline = 'top';

    const lum = i => (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;

    for (let cy = 0; cy < lines; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const x0 = cx * cw, y0 = cy * ch;
        let r = 0, g = 0, b = 0, n = 0, L = 0, R = 0, T = 0, B = 0;
        for (let y = 0; y < ch; y++) {
          for (let x = 0; x < cw; x++) {
            const i = ((y0 + y) * artW + (x0 + x)) * 4;
            if (!d[i + 3]) continue;
            r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
            const l = lum(i);
            if (x === 0) L += l; if (x === cw - 1) R += l;
            if (y < 2) T += l; if (y >= ch - 2) B += l;
          }
        }
        if (!n) continue;
        r /= n; g /= n; b /= n;
        const lv = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const gx = (R - L) / ch, gy = (B - T) / (cw * 2);

        let c;
        if (Math.abs(gx) > 0.16 && Math.abs(gx) >= Math.abs(gy)) c = '|';
        else if (Math.abs(gy) > 0.16) c = gy > 0 ? '_' : '-';
        else c = RAMP[Math.min(RAMP.length - 1, Math.floor(Math.pow(lv, 0.75) * RAMP.length))];
        if (c === ' ') c = '.';

        const k = 1.35;
        out.fillStyle = `rgb(${Math.min(255, r * k) | 0},${Math.min(255, g * k) | 0},${Math.min(255, b * k) | 0})`;
        out.fillText(c, cx * CW, cy * CH);
      }
    }

    // Shelf names, set into the board under each shelf
    rows.forEach((row, i) => {
      if (!row.last) return;
      const boardMid = i < rows.length - 1
        ? CORNICE + i * (COMP + BOARD) + COMP + BOARD / 2
        : artH - BASE / 2;
      const ly = Math.floor((boardMid * S) / CH);
      const label = `[ ${row.shelf.name.toUpperCase()} ]`;
      const lx = Math.floor((cols - label.length) / 2);
      out.fillStyle = '#1a0e09';
      out.fillRect(lx * CW - 2, ly * CH, label.length * CW + 4, CH);
      out.fillStyle = (hover && hover.row.shelf === row.shelf) ? '#f3c66a' : '#e9dcc3';
      for (let j = 0; j < label.length; j++) out.fillText(label[j], (lx + j) * CW, ly * CH);
    });
  }

  // ---- Build / resize ----
  function build() {
    const avail = Math.min(root.clientWidth, MAXW);
    const w = Math.floor(avail / CW) * (CW / S);   // whole ASCII columns
    if (w === artW || w < 60) return;
    artW = w;
    layout();
    // round height to whole ASCII rows
    artH = Math.ceil(artH / (CH / S)) * (CH / S);
    scene.width = artW; scene.height = artH;
    cols = (artW * S) / CW; lines = (artH * S) / CH;
    canvas.width = 0;                               // force resize in render()
    render();
  }

  // ---- Interaction ----
  function at(e) {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width * artW, y = (e.clientY - r.top) / r.height * artH;
    for (const h of hits) if (x >= h.x && x < h.x + h.w && y >= h.y - 2 && y < h.y + h.h) return h;
    return null;
  }
  function show(hit) {
    const same = (hover && hover.b) === (hit && hit.it.b);
    if (same) return;
    hover = hit ? { b: hit.it.b, row: hit.row } : null;
    canvas.style.cursor = hit ? 'pointer' : 'default';
    if (hit) {
      const b = hit.it.b, shelf = hit.row.shelf.name;
      readout.textContent = b.real
        ? [b.title, b.author, b.fav && 'favorite', b.reading && 'reading now', shelf].filter(Boolean).join(' · ')
        : `${shelf} · click to open`;
      readout.classList.add('on');
    } else {
      readout.textContent = IDLE;
      readout.classList.remove('on');
    }
    render();
  }
  canvas.addEventListener('mousemove', e => show(at(e)));
  canvas.addEventListener('mouseleave', () => show(null));
  canvas.addEventListener('click', e => {
    const hit = at(e);
    if (!hit) return;
    show(hit);
    const b = hit.it.b;
    const to = hit.row.shelf.href + (b.real && b.id ? '#' + b.id : '');
    // same exit fade as links (js/nav.js)
    document.documentElement.classList.add('leaving');
    setTimeout(() => { window.location.href = to; }, 160);
  });

  // Draw once, after the shelf pages have been read (so the books never reshuffle),
  // then fade the case in. If reading is slow, draw anyway after a moment.
  let ready = false, t;
  function go() {
    if (ready) return;
    ready = true;
    artW = 0; build();
    root.classList.add('is-ready');
  }
  Promise.all([loadItems(), document.fonts ? document.fonts.ready : null])
    .then(() => { if (ready) { artW = 0; build(); } else go(); }, go);
  setTimeout(go, 900);
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    if (!ready) return;
    clearTimeout(t); t = setTimeout(build, 80);
  }).observe(root);
})();
