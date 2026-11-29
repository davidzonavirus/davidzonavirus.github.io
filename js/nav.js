/* =========================================================
   Page-to-page transitions that work in every browser.

   Leaving: clicking a link to another page on this site fades the
   content up and out (~0.16s) while the header and sky stay put.
   Arriving: the new page's content rises into place (CSS, style.css).
   Hovering a link downloads that page ahead of time, so the switch
   in between is near-instant and the browser just holds the frame.
   ========================================================= */
(function () {
  const root = document.documentElement;
  // With "reduce motion" on, the CSS turns this into a plain fade (no movement)
  const OUT_MS = 150;

  function internal(a) {
    if (!a || !a.href || a.hasAttribute('download')) return null;
    if (a.target && a.target !== '_self') return null;
    let url;
    try { url = new URL(a.href, location.href); } catch (e) { return null; }
    if (url.origin !== location.origin) return null;               // other sites, mailto:
    if (url.pathname === location.pathname && url.search === location.search) return null; // #anchors
    return url;
  }

  // Leave with a short fade, then go
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    const url = internal(a);
    if (!url) return;
    e.preventDefault();
    root.classList.add('leaving');
    setTimeout(() => { location.href = url.href; }, OUT_MS);
  });

  // Coming back with the Back button restores the old page as it was; undo the fade
  window.addEventListener('pageshow', e => { if (e.persisted) root.classList.remove('leaving'); });

  // Download pages on hover/touch so the switch is near-instant
  const fetched = new Set([location.pathname]);
  function prefetch(e) {
    const url = internal(e.target.closest && e.target.closest('a[href]'));
    if (!url || fetched.has(url.pathname)) return;
    fetched.add(url.pathname);
    const l = document.createElement('link');
    l.rel = 'prefetch';
    l.href = url.pathname;
    document.head.appendChild(l);
  }
  document.addEventListener('pointerover', prefetch, { passive: true });
  document.addEventListener('touchstart', prefetch, { passive: true });
  document.addEventListener('focusin', prefetch);
})();

/* =========================================================
   Smooth mouse-wheel scrolling.
   A mouse wheel moves the page in ~100px jumps (more so when the OS
   turns animations off). Each notch now eases the page to its new
   spot over ~0.2s instead: quick to settle, not floaty.
   Left alone: trackpads and touch (already smooth), Ctrl/Shift+wheel,
   sideways scrolling, scrollable boxes inside the page, open dialogs.
   ========================================================= */
(function () {
  const se = document.scrollingElement || document.documentElement;
  const EASE = 0.22;            // share of the remaining distance covered per frame (60fps)
  let target = 0, current = 0, running = false, last = 0;

  const maxScroll = () => se.scrollHeight - window.innerHeight;

  // Is there a scrollable box under the pointer that can still scroll this way?
  function innerScroller(el, dy) {
    for (; el instanceof Element && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      if (el.scrollHeight <= el.clientHeight) continue;
      const oy = getComputedStyle(el).overflowY;
      if (oy !== 'auto' && oy !== 'scroll') continue;
      if (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
    }
    return false;
  }

  window.addEventListener('wheel', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (document.querySelector('dialog[open]')) return;
    let dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1);
    // trackpads send lots of small/fractional deltas and are smooth already
    if (e.deltaMode === 0 && (Math.abs(dy) < 40 || dy % 1 !== 0)) return;
    if (innerScroller(e.target, dy)) return;

    e.preventDefault();
    if (!running) { current = se.scrollTop; target = current; }
    target = Math.max(0, Math.min(maxScroll(), target + dy));
    if (!running) { running = true; last = performance.now(); requestAnimationFrame(step); }
  }, { passive: false });

  function step(now) {
    const dt = Math.min(64, now - last);
    last = now;
    const k = 1 - Math.pow(1 - EASE, dt / 16.67);   // same feel at any refresh rate
    current += (target - current) * k;
    if (Math.abs(target - current) < 0.5) current = target;
    se.scrollTop = current;
    if (current !== target) requestAnimationFrame(step);
    else running = false;
  }

  // Scrolled some other way (keys, scrollbar, a link)? Pick up from there.
  window.addEventListener('scroll', () => {
    if (!running) current = target = se.scrollTop;
  }, { passive: true });
})();
