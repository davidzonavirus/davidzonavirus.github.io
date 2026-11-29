/* =========================================================
   Star field behind the page.
   - Covers the whole document and scrolls with it.
   - Seeded, so it's the same sky every visit (for a given window size).
   - Never draws a star behind text, the photo, or the poster,
     so nothing ever reads like a stray period.
   - Static: redraws only when the layout changes. No animation loop.
   Tweak the numbers in SKY to taste.
   ========================================================= */
(function () {
  const SKY = {
    seed: 4,             // change for a different sky
    density: 1 / 2600,   // stars per CSS px² for the general field
    bandStars: 0.55,     // extra Milky Way stars, as a fraction of the field count in the first screen
    bandAngle: -24,      // degrees; the Milky Way's tilt
    bandWidth: 0.16,     // fraction of the screen's longer side
    haze: 0.022,         // brightness of the band's glow (keep tiny)
    maxAlpha: 0.85,
    keepClear: 'p, h1, h2, h3, li, dl, figure, aside, blockquote, pre, table, .top, .date, .portrait, .poster-col, .cover, .back, .paper-nav a, .bookcase, .entry-side, .starmap, .card, .view-toggle, footer',
    clearPad: 6,         // px of empty sky around those elements
  };

  const canvas = document.getElementById('sky');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  // Small deterministic PRNG (mulberry32)
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Mostly warm-white, a few cool and a few amber, like a real photo.
  const TINTS = ['255,255,255', '255,246,232', '255,246,232', '255,226,186', '222,232,255'];

  function star(r, faint) {
    const halo = r() > 0.985;
    const mag = Math.pow(r(), faint ? 3.2 : 2.4); // most are faint pinpricks
    return {
      size: 0.35 + mag * (faint ? 0.7 : 1.25),
      alpha: 0.12 + mag * (SKY.maxAlpha - 0.12),
      tint: TINTS[Math.floor(r() * TINTS.length)],
      glow: !faint && halo,
    };
  }

  let lastW = 0, lastH = 0;

  function draw(force) {
    const w = document.documentElement.clientWidth;
    canvas.style.height = '0px';
    const h = document.documentElement.scrollHeight;
    if (!force && w === lastW && h === lastH) { canvas.style.height = h + 'px'; return; }
    lastW = w; lastH = h;

    // Keep the canvas under ~6 megapixels. Long pages draw at a lower resolution
    // (the stars are faint specks, so it looks the same); a huge canvas is what
    // makes scrolling hitch on laptops.
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const MAXPX = 6e6;
    if (w * h * dpr * dpr > MAXPX) dpr = Math.max(1, Math.sqrt(MAXPX / (w * h)));
    canvas.style.height = h + 'px';
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Areas to keep clear, in document coordinates
    const pad = SKY.clearPad;
    const clear = [...document.querySelectorAll(SKY.keepClear)].map(el => {
      const b = el.getBoundingClientRect();
      return [b.left - pad, b.top + scrollY - pad, b.right + pad, b.bottom + scrollY + pad];
    });
    const blocked = (x, y) => clear.some(c => x > c[0] && x < c[2] && y > c[1] && y < c[3]);

    const plot = (x, y, st) => {
      if (blocked(x, y)) return false;
      if (st.glow) {
        const rg = ctx.createRadialGradient(x, y, 0, x, y, st.size * 5);
        rg.addColorStop(0, `rgba(${st.tint},${st.alpha * 0.35})`);
        rg.addColorStop(1, `rgba(${st.tint},0)`);
        ctx.fillStyle = rg;
        ctx.beginPath(); ctx.arc(x, y, st.size * 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = `rgba(${st.tint},${st.alpha})`;
      ctx.beginPath(); ctx.arc(x, y, st.size, 0, Math.PI * 2); ctx.fill();
      return true;
    };
    const bright = [];   // candidates for the occasional glint

    const r = rng(SKY.seed);

    // Milky Way: a faint haze + extra faint stars, crossing the first screen
    const vh = window.innerHeight;
    const s = Math.max(w, vh);
    const a = (SKY.bandAngle * Math.PI) / 180;
    const cx = w / 2, cy = vh * 0.55;
    const bw = SKY.bandWidth * s;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    const g = ctx.createLinearGradient(0, -bw * 1.4, 0, bw * 1.4);
    g.addColorStop(0, 'rgba(255,240,220,0)');
    g.addColorStop(0.5, `rgba(255,240,220,${SKY.haze})`);
    g.addColorStop(1, 'rgba(255,240,220,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-s * 1.2, -bw * 1.4, s * 2.4, bw * 2.8);
    ctx.restore();

    const bandCount = Math.round(w * vh * SKY.density * SKY.bandStars);
    for (let i = 0; i < bandCount; i++) {
      const along = (r() - 0.5) * s * 2.2;
      const across = ((r() + r() + r()) / 3 - 0.5) * 2 * bw;
      const x = cx + along * Math.cos(a) - across * Math.sin(a);
      const y = cy + along * Math.sin(a) + across * Math.cos(a);
      const st = star(r, true);
      if (x >= 0 && x <= w && y >= 0 && y <= h) plot(x, y, st);
    }

    // General field over the whole page, in fixed 800px bands from the top.
    // Each band has its own seed, so the sky is identical on every page
    // (only how far down it goes changes), and page changes don't make it jump.
    const TILE = 800;
    for (let ty = 0; ty < h; ty += TILE) {
      const tr = rng(SKY.seed * 1000 + ty / TILE + 1);
      const n = Math.round(w * TILE * SKY.density);
      for (let i = 0; i < n; i++) {
        const x = tr() * w, y = ty + tr() * TILE;
        const st = star(tr, false);
        if (y <= h && plot(x, y, st) && st.alpha > 0.45 && st.size > 0.95) bright.push({ x, y, tint: st.tint });
      }
    }

    glints(bright, w, h);
  }

  // ---- Glints: a handful of the brighter stars briefly catch the light ----
  // Tiny elements on top of the canvas, animated with opacity/transform only
  // (GPU, no redraws). Each rests 7-15s between glints, at random offsets,
  // so only one or two are ever visible at once.
  let layer = null;
  function glints(bright, w, h) {
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'glints';
      layer.setAttribute('aria-hidden', 'true');
      canvas.after(layer);
    }
    layer.style.height = h + 'px';
    layer.textContent = '';
    const r = rng(SKY.seed + 99);
    // shuffle the candidates (same order every visit), then take a few per screen
    for (let i = bright.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [bright[i], bright[j]] = [bright[j], bright[i]];
    }
    const n = Math.min(bright.length, 18, Math.max(3, Math.round(h / 420)));
    for (let i = 0; i < n; i++) {
      const b = bright[i];
      const el = document.createElement('i');
      el.className = 'glint';
      const dur = 7 + r() * 8;
      el.style.cssText =
        `left:${b.x.toFixed(1)}px;top:${b.y.toFixed(1)}px;` +
        `--c:${b.tint};--d:${dur.toFixed(2)}s;--t:${(-r() * dur).toFixed(2)}s`;
      layer.appendChild(el);
    }
  }

  let t;
  const schedule = () => { clearTimeout(t); t = setTimeout(() => draw(false), 120); };
  window.addEventListener('resize', schedule);
  if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(document.body);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => draw(true));
  draw(true);
})();
