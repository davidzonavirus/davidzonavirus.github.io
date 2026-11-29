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
