/* About page: copy-to-clipboard buttons (Discord, email) and the Contact dialog.
   "Send" builds a mailto: link, so the message opens in the visitor's own email app. */
(function () {
  const dialog = document.querySelector('dialog.contact');
  // joined here rather than written in the HTML, to keep basic scrapers off it
  const email = dialog && dialog.dataset.user ? `${dialog.dataset.user}@${dialog.dataset.domain}` : '';

  // ---- Copy buttons: show "copied" for a moment ----
  function copy(btn, text) {
    const done = () => {
      btn.textContent = 'copied';
      btn.classList.add('is-copied');
      clearTimeout(btn._t);
      btn._t = setTimeout(() => { btn.textContent = btn.dataset.label || 'copy'; btn.classList.remove('is-copied'); }, 1400);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, () => fallback(text, done));
    } else {
      fallback(text, done);
    }
  }
  function fallback(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { /* nothing else to try */ }
    ta.remove();
  }
  document.addEventListener('click', e => {
    const btn = e.target.closest('button.copy');
    if (!btn) return;
    const text = btn.hasAttribute('data-copy-email') ? email : btn.dataset.copy;
    if (text) copy(btn, text);
  });

  if (!dialog) return;

  // ---- Contact dialog ----
  const form = dialog.querySelector('form');
  const link = dialog.querySelector('.contact-email');
  if (link && email) { link.href = 'mailto:' + email; link.textContent = email; }

  document.querySelectorAll('.contact-open').forEach(b => b.addEventListener('click', () => {
    dialog.showModal();
    const first = form.querySelector('input');
    if (first) first.focus();
  }));
  dialog.querySelector('.contact-close').addEventListener('click', () => dialog.close());
  // click on the dimmed backdrop closes it
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const d = new FormData(form);
    const name = (d.get('name') || '').toString().trim();
    const from = (d.get('from') || '').toString().trim();
    const msg = (d.get('message') || '').toString().trim();
    const subject = `Hello from ${name}`;
    const body = `${msg}\n\n${name}\n${from}`;
    window.location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    dialog.close();
    form.reset();
  });
})();
