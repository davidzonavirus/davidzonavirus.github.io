/* =========================================================
   Projects page: everything is built from the <li class="proj"> list.
   - "Selected": cards for the first 3 projects marked data-featured
   - Filters: one per tag found in data-tags, with counts
   - Type column on each row, from data-tags
   - Preview panel: cover, summary and stack of the hovered/focused row
   ========================================================= */
(function () {
  const items = [...document.querySelectorAll('.proj')];
  if (!items.length) return;

  const txt = (el, sel) => { const n = el.querySelector(sel); return n ? n.textContent.trim() : ''; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // Short words that read better in capitals
  const NICE = { ml: 'ML', ai: 'AI', web: 'Web', cad: 'CAD', pcb: 'PCB', ui: 'UI' };
  const label = t => NICE[t] || cap(t);

  const data = items.map(li => {
    const a = li.querySelector('a');
    const img = li.querySelector('img.proj-cover');
    const tags = (li.dataset.tags || '').toLowerCase().split(/\s+/).filter(Boolean);
    // show the type on the row
    const type = document.createElement('span');
    type.className = 'proj-type';
    type.textContent = tags.map(label).join(' · ');
    a.appendChild(type);
    return {
      li, a, tags, img,
      href: a.getAttribute('href'),
      year: txt(li, '.proj-year'),
      name: txt(li, '.proj-name'),
      line: txt(li, '.proj-line'),
      stack: txt(li, '.proj-stack'),
      featured: li.hasAttribute('data-featured'),
    };
  });

  function cover(d, cls) {
    const box = document.createElement('div');
    box.className = cls;
    if (d.img) {
      const im = document.createElement('img');
      im.src = d.img.getAttribute('src');
      im.alt = d.img.getAttribute('alt') || '';
      im.loading = 'lazy';
      box.appendChild(im);
    } else {
      box.innerHTML = '<div class="slot">cover image</div>';
    }
    return box;
  }

  // ---- Selected ----
  const featured = document.querySelector('.featured');
  const picks = data.filter(d => d.featured).slice(0, 3);
  if (featured && picks.length) {
    picks.forEach(d => {
      const card = document.createElement('a');
      card.className = 'feat';
      card.href = d.href;
      card.appendChild(cover(d, 'feat-cover'));
      const meta = document.createElement('p');
      meta.className = 'feat-meta';
      meta.textContent = [d.year, d.tags.map(label).join(' · ')].filter(Boolean).join(' · ');
      const h = document.createElement('h3');
      h.textContent = d.name;
      const p = document.createElement('p');
      p.className = 'feat-line';
      p.textContent = d.line;
      card.append(meta, h, p);
      featured.appendChild(card);
    });
  } else if (featured) {
    featured.closest('.featured-wrap').remove();
  }

  // ---- Preview ----
  const pv = document.querySelector('.proj-preview');
  let current = null;
  function preview(d) {
    if (!pv || d === current) return;
    current = d;
    data.forEach(x => x.li.classList.toggle('is-active', x === d));
    pv.classList.remove('swap'); void pv.offsetWidth; pv.classList.add('swap');
    const old = pv.querySelector('.preview-cover');
    old.replaceWith(cover(d, 'preview-cover'));
    pv.querySelector('.preview-meta').textContent = [d.year, d.tags.map(label).join(' · ')].filter(Boolean).join(' · ');
    pv.querySelector('.preview-name').textContent = d.name;
    pv.querySelector('.preview-line').textContent = d.line;
    pv.querySelector('.preview-stack').textContent = d.stack;
  }
  data.forEach(d => {
    d.a.addEventListener('mouseenter', () => preview(d));
    d.a.addEventListener('focus', () => preview(d));
  });

  // ---- Filters ----
  const bar = document.querySelector('.proj-filters');
  const counts = {};
  data.forEach(d => d.tags.forEach(t => { counts[t] = (counts[t] || 0) + 1; }));
  const tags = Object.keys(counts);            // in order of first appearance
  let active = 'all';

  function apply(tag) {
    active = tag;
    data.forEach(d => { d.li.hidden = tag !== 'all' && !d.tags.includes(tag); });
    bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tag === tag)));
    if (!current || current.li.hidden) preview(data.find(d => !d.li.hidden));
  }
  function button(tag, text, n) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.tag = tag;
    b.innerHTML = `${text} <span class="n">${n}</span>`;
    b.addEventListener('click', () => apply(tag));
    bar.appendChild(b);
  }
  if (bar) {
    button('all', 'All', data.length);
    tags.forEach(t => button(t, label(t), counts[t]));
  }

  apply('all');
  preview(data[0]);
})();
