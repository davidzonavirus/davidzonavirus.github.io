/* Click any image inside a <figure> on a project page to view it large.
   Click again, press Esc, or click outside to close. */
(function () {
  const imgs = document.querySelectorAll('.paper figure img, .gallery figure img');
  if (!imgs.length) return;

  const box = document.createElement('dialog');
  box.className = 'lightbox';
  box.innerHTML = '<img alt=""><p></p>';
  document.body.appendChild(box);
  const big = box.querySelector('img');
  const cap = box.querySelector('p');

  function open(img) {
    big.src = img.currentSrc || img.src;
    big.alt = img.alt;
    const fc = img.closest('figure').querySelector('figcaption');
    cap.textContent = fc ? fc.textContent.trim() : '';
    cap.hidden = !cap.textContent;
    box.showModal();
  }

  imgs.forEach(img => {
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', 'View larger: ' + (img.alt || 'image'));
    img.addEventListener('click', () => open(img));
    img.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(img); }
    });
  });

  box.addEventListener('click', () => box.close());
})();
