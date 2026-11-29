/* =========================================================
   ASCII star chart for projects.html.

   Every project card (.proj-grid .card) becomes a star ( * ) with
   its name beside it; the star and name are one real link.
   Projects that share a first tag form a constellation, joined with
   - / \ | lines and named in capitals. Mars rises in the corner.

   Shown when [ constellation ] is picked (or the URL ends in #constellation);
   [ normal ] shows the cards. Narrow screens get an ASCII tree instead.
   Hover a project to light up its constellation and read about it.
   ========================================================= */
(function () {
  const mount = document.querySelector('.starmap');
  const grid = document.querySelector('.proj-grid');
  const toggle = document.querySelector('.view-toggle');
  if (!mount || !grid) return;
  const cards = [...grid.querySelectorAll('.card')];

  const NICE = { ml: 'ML', ai: 'AI', web: 'Web', cad: 'CAD', pcb: 'PCB', ui: 'UI' };
  const label = t => NICE[t] || t.charAt(0).toUpperCase() + t.slice(1);
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const txt = (el, sel) => { const n = el.querySelector(sel); return n ? n.textContent.trim().replace(/\s+/g, ' ') : ''; };
  const projects = cards.map((c, i) => {
    const a = c.querySelector('a');
    const tags = (c.dataset.tags || '').toLowerCase().split(/\s+/).filter(Boolean);
    return {
      i, a, href: a ? a.getAttribute('href') : '#',
      name: txt(c, '.card-title') || 'Untitled',
      year: c.dataset.year || '', line: txt(c, '.card-line'),
      tags, cat: tags[0] || 'other',
    };
  });
  if (!projects.length) return;

  // "2025 · Hardware · Robotics" above each card's title
  cards.forEach((c, i) => {
    const m = c.querySelector('.card-meta'), p = projects[i];
    if (m && !m.textContent.trim()) m.textContent = [p.year, ...p.tags.map(t => label(t))].filter(Boolean).join(' · ');
  });
  const cats = [...new Set(projects.map(p => p.cat))];
  projects.forEach(p => { p.k = cats.indexOf(p.cat); });

  // ---- DOM ----
  mount.innerHTML =
    '<pre class="starmap-pre" aria-label="Projects as a star chart"></pre>' +
    '<p class="starmap-readout" aria-live="polite"></p>';
  const pre = mount.querySelector('pre');
  const readout = mount.querySelector('.starmap-readout');
  const IDLE = 'Each star is a project. Hover to read about it, click to open it.';
  readout.textContent = IDLE;

  // character cell size, measured in the real font
  function measure() {
    const s = document.createElement('span');
    s.textContent = 'M'.repeat(100);
    s.style.visibility = 'hidden';
    pre.appendChild(s);
    const w = s.getBoundingClientRect().width / 100;
    const h = parseFloat(getComputedStyle(pre).lineHeight) || w * 2.2;
    s.remove();
    return { w, h };
  }

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- A character grid ----
  // used: 0 = empty, 1 = soft (lines, dust), 2 = solid (stars, names, titles, Mars)
  function Grid(w, h) {
    const n = w * h;
    return {
      w, h,
      ch: new Array(n).fill(' '), cls: new Array(n).fill(''),
      link: new Int16Array(n).fill(-1), used: new Uint8Array(n),
      put(x, y, c, cls, used, link) {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const i = y * w + x;
        this.ch[i] = c; this.cls[i] = cls; this.used[i] = used;
        this.link[i] = link == null ? -1 : link;
      },
      text(x, y, s, cls, link) { for (let j = 0; j < s.length; j++) this.put(x + j, y, s[j], cls, 2, link); },
      free(x, y, len) {
        if (y < 1 || y >= h - 1 || x < 1 || x + len > w - 1) return false;
        for (let j = x - 1; j <= x + len; j++) if (this.used[y * w + j]) return false;
        return true;
      },
    };
  }

  function toHTML(g) {
    let html = '';
    for (let y = 0; y < g.h; y++) {
      let x = 0;
      while (x < g.w) {
        const i = y * g.w + x, L = g.link[i];
        if (L >= 0) {
          const p = projects[L];
          let inner = '';
          while (x < g.w && g.link[y * g.w + x] === L) {
            const c0 = g.cls[y * g.w + x];
            let run = '';
            while (x < g.w && g.link[y * g.w + x] === L && g.cls[y * g.w + x] === c0) { run += g.ch[y * g.w + x]; x++; }
            inner += c0 ? `<span class="${c0}">${esc(run)}</span>` : esc(run);
          }
          html += `<a href="${esc(p.href)}" class="pj c${p.k}" data-i="${L}">${inner}</a>`;
        } else {
          const c0 = g.cls[i];
          let run = '';
          while (x < g.w && g.link[y * g.w + x] < 0 && g.cls[y * g.w + x] === c0) { run += g.ch[y * g.w + x]; x++; }
          html += c0 ? `<span class="${c0}">${esc(run)}</span>` : esc(run);
        }
      }
      html += '\n';
    }
    return html;
  }

  // ---- The chart ----
  // Where each constellation sits (fractions of the chart), in category order.
  // The bottom-right is left for Mars.
  const SLOTS = [[0.15, 0.28], [0.47, 0.22], [0.80, 0.16], [0.28, 0.74], [0.56, 0.58],
                 [0.10, 0.90], [0.88, 0.40], [0.48, 0.92]];

  function drawMap(cols, cell) {
    const rows = Math.max(24, Math.min(42, Math.round(13 + projects.length * 1.5)));
    const g = Grid(cols, rows);
    const A = cell.h / cell.w;               // a cell is ~2x taller than wide
    const rand = rng(7);

    // Mars, rising in the bottom-right corner
    // big enough to feel like the poster, never more than ~40% of the width
    const R = Math.max(7, Math.round(Math.min(rows * 0.46, (cols * 0.4) / A))), RX = R * A;
    const mx = cols - RX * 0.28, my = rows + R * 0.08;
    const RAMP = '.:-=+*#%@';
    const L = [-0.55, -0.62, 0.56];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const nx = (x + 0.5 - mx) / RX, ny = (y + 0.5 - my) / R, d = nx * nx + ny * ny;
        if (d > 1.0) { if (d < 1.12) g.used[y * cols + x] = 2; continue; }
        const nz = Math.sqrt(1 - d);
        let v = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]) * 0.9 + 0.08 + (rand() - 0.5) * 0.12;
        v = Math.max(0, Math.min(0.999, v));
        g.put(x, y, RAMP[Math.floor(v * RAMP.length)], 'm' + Math.min(5, Math.floor(v * 6)), 2);
      }
    }

    // Stars + names, cluster by cluster
    const placed = [];
    cats.forEach((cat, k) => {
      const slot = SLOTS[k % SLOTS.length];
      const cx = slot[0] * cols, cy = slot[1] * rows;
      const members = projects.filter(p => p.cat === cat);
      members.forEach((p, j) => {
        const a = j * 2.39996 + k * 1.7;
        const r = j === 0 ? 0 : 1.6 + Math.sqrt(j) * 2.6;
        const sx = Math.round(cx + Math.cos(a) * r * A * 1.35);
        const sy = Math.round(cy + Math.sin(a) * r);
        const name = p.name.length > 30 ? p.name.slice(0, 29) + '~' : p.name;
        const text = '* ' + name, len = text.length;
        let spot = null;
        search:
        for (let dy = 0; dy <= 8; dy++) {
          for (const sgn of dy ? [1, -1] : [1]) {
            for (let dx = 0; dx <= 24; dx += 2) {
              for (const sx2 of dx ? [dx, -dx] : [0]) {
                const y = sy + dy * sgn;
                // name to the right of the star, or to the left of it
                if (g.free(sx + sx2, y, len)) { spot = { x: sx + sx2, y, right: true }; break search; }
                if (g.free(sx + sx2 - len + 1, y, len)) { spot = { x: sx + sx2 - len + 1, y, right: false }; break search; }
              }
            }
          }
        }
        if (!spot) return;
        if (spot.right) {
          g.text(spot.x, spot.y, text, 'nm', p.i);
          g.put(spot.x, spot.y, '*', `st c${p.k}`, 2, p.i);
          p.sx = spot.x;
        } else {
          const t2 = name + ' *';
          g.text(spot.x, spot.y, t2, 'nm', p.i);
          p.sx = spot.x + t2.length - 1;
          g.put(p.sx, spot.y, '*', `st c${p.k}`, 2, p.i);
        }
        p.sy = spot.y;
        placed.push(p);
      });
    });

    // Constellation lines: a minimum spanning tree per cluster
    cats.forEach((cat, k) => {
      const s = placed.filter(p => p.cat === cat);
      if (s.length < 2) return;
      const dist = (a, b) => Math.hypot((a.sx - b.sx) * cell.w, (a.sy - b.sy) * cell.h);
      const inTree = [s[0]], rest = s.slice(1);
      while (rest.length) {
        let best = null;
        inTree.forEach(a => rest.forEach(b => {
          const d = dist(a, b);
          if (!best || d < best.d) best = { a, b, d };
        }));
        line(g, best.a, best.b, k, cell);
        inTree.push(best.b);
        rest.splice(rest.indexOf(best.b), 1);
      }
    });

    // Constellation names, under (or over) each cluster
    cats.forEach((cat, k) => {
      const s = placed.filter(p => p.cat === cat);
      if (!s.length) return;
      const t = label(cat).toUpperCase();
      const x0 = Math.round(s.reduce((n, p) => n + p.sx, 0) / s.length - t.length / 2);
      const yMax = Math.max(...s.map(p => p.sy)), yMin = Math.min(...s.map(p => p.sy));
      for (const y of [yMax + 2, yMax + 3, yMin - 2, yMin - 3, yMax + 4]) {
        for (const dx of [0, -4, 4, -8, 8]) {
          if (g.free(x0 + dx, y, t.length)) { g.text(x0 + dx, y, t, `ttl c${k}`); return; }
        }
      }
    });

    // Dust
    for (let i = 0; i < cols * rows; i++) {
      if (g.used[i]) continue;
      const r = rand();
      if (r < 0.010) { g.ch[i] = '.'; g.cls[i] = 'bg'; }
      else if (r < 0.013) { g.ch[i] = '+'; g.cls[i] = 'bg'; }
      else if (r < 0.015) { g.ch[i] = "'"; g.cls[i] = 'bg'; }
    }
    return g;
  }

  // Bresenham between two stars, with a character for the slope
  function line(g, a, b, k, cell) {
    let x0 = a.sx, y0 = a.sy;
    const x1 = b.sx, y1 = b.sy;
    const ang = Math.abs(Math.atan2((y1 - y0) * cell.h, (x1 - x0) * cell.w) * 180 / Math.PI);
    const c = ang < 25 || ang > 155 ? '-' : ang > 65 && ang < 115 ? '|' : ((x1 - x0) * (y1 - y0) > 0 ? '\\' : '/');
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
      const i = y0 * g.w + x0;
      if (x0 >= 0 && y0 >= 0 && x0 < g.w && y0 < g.h && !g.used[i]) {
        g.ch[i] = c; g.cls[i] = `ln c${k}`; g.used[i] = 1;
      }
    }
  }

  // ---- The list view: an ASCII tree ----
  function drawList(cols) {
    const lines = [];
    const out = [];   // rows of {text, link}
    cats.forEach((cat, k) => {
      const s = projects.filter(p => p.cat === cat);
      out.push([{ t: label(cat).toUpperCase(), cls: `ttl c${k}` }, { t: `  (${s.length})`, cls: 'bg' }]);
      s.forEach((p, j) => {
        const branch = j === s.length - 1 ? '`-- ' : '|-- ';
        const year = p.year ? ' ' + p.year : '';
        const room = cols - branch.length - 2 - year.length - 3;
        let name = p.name.length > room ? p.name.slice(0, Math.max(4, room - 1)) + '~' : p.name;
        const dots = Math.max(1, cols - branch.length - 2 - name.length - 1 - year.length);
        out.push([
          { t: branch, cls: `ln c${k}` },
          { t: '*', cls: `st c${k}`, link: p.i, star: true },
          { t: ' ' + name, cls: 'nm', link: p.i },
          { t: ' ' + '.'.repeat(dots), cls: 'bg' },
          { t: year, cls: 'yr' },
        ]);
      });
      out.push([{ t: '' }]);
    });
    out.forEach(row => {
      let h = '';
      for (let j = 0; j < row.length; j++) {
        const seg = row[j];
        if (seg.link != null) {
          const p = projects[seg.link];
          // merge consecutive segments of the same link into one <a>
          let inner = '';
          while (j < row.length && row[j].link === seg.link) {
            inner += `<span class="${row[j].cls}">${esc(row[j].t)}</span>`; j++;
          }
          j--;
          h += `<a href="${esc(p.href)}" class="pj c${p.k}" data-i="${p.i}">${inner}</a>`;
        } else {
          h += seg.cls ? `<span class="${seg.cls}">${esc(seg.t)}</span>` : esc(seg.t);
        }
      }
      lines.push(h);
    });
    return lines.join('\n');
  }

  // ---- Render + interaction ----
  // Wide screens get the star chart; narrow ones get the same projects as an ASCII tree.
  let view = null, lastCols = 0;

  function render() {
    if (mount.hidden) return;
    const cell = measure();
    const cols = Math.floor(pre.clientWidth / cell.w);
    if (!cols) return;
    const v = cols >= 72 ? 'map' : 'list';
    if (v === view && cols === lastCols) return;
    view = v; lastCols = cols;
    projects.forEach(p => { delete p.sx; delete p.sy; });
    pre.innerHTML = v === 'map' ? toHTML(drawMap(cols, cell)) : drawList(Math.min(cols, 76));
    pre.classList.toggle('is-list', v === 'list');
  }

  // [ normal ] = the cards, [ constellation ] = the chart. #constellation links straight to it.
  function setView(v) {
    const star = v === 'constellation';
    grid.hidden = star;
    mount.hidden = !star;
    if (toggle) toggle.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
    if (star) { view = null; render(); }
    const url = location.pathname + location.search + (star ? '#constellation' : '');
    if (location.pathname + location.search + location.hash !== url) history.replaceState(null, '', url);
  }

  function focus(i) {
    pre.querySelectorAll('.on').forEach(el => el.classList.remove('on', 'hl'));
    if (i == null) {
      pre.classList.remove('focus');
      readout.textContent = IDLE;
      readout.classList.remove('on');
      return;
    }
    const p = projects[i];
    pre.classList.add('focus');
    pre.querySelectorAll('.c' + p.k).forEach(el => el.classList.add('on'));
    pre.querySelectorAll(`a[data-i="${i}"]`).forEach(el => el.classList.add('on', 'hl'));
    readout.innerHTML =
      `<strong>${esc(p.name)}</strong>` +
      esc([p.year, p.tags.map(label).join(' · ')].filter(Boolean).join(' · ').replace(/^/, ' · ')) +
      (p.line ? `<br><span class="sub">${esc(p.line)}</span>` : '');
    readout.classList.add('on');
  }

  pre.addEventListener('mouseover', e => {
    const a = e.target.closest('a.pj');
    if (a) focus(+a.dataset.i);
  });
  pre.addEventListener('mouseleave', () => focus(null));
  // keyboard: tabbing onto a star lights it up too
  pre.addEventListener('focusin', e => { const a = e.target.closest('a.pj'); if (a) focus(+a.dataset.i); });
  pre.addEventListener('focusout', () => focus(null));

  if (toggle) {
    toggle.hidden = false;
    toggle.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (b) setView(b.dataset.view);
    });
  }

  let t;
  if ('ResizeObserver' in window) new ResizeObserver(() => { clearTimeout(t); t = setTimeout(render, 100); }).observe(mount);
  setView(location.hash === '#constellation' ? 'constellation' : 'normal');
})();
