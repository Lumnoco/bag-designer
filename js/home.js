// Home and the Library pages: shelves that start a design, recent designs,
// and the shared People, Fabrics and Fits. Library edits save straight to
// BD.store; every design that uses an item follows it.
window.BD = window.BD || {};

BD.home = (function () {
  const S = BD.schema, U = BD.units, ST = BD.store, A = BD.apparel, ui = BD.ui;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  let el = null, nav = null, view = 'home', timer = null;
  const sel = { people: '', fits: '' };   // the item open on a Library page

  // Library page fields are key paths into this: units for lengths plus the library lists.
  const root = () => ({ units: ST.settings.units, denom: ST.settings.denom, people: ST.lib.people, fabrics: ST.lib.fabrics, fits: ST.lib.fits });

  const ICONS = {
    pouch: '<rect x="3" y="8" width="18" height="11" rx="3"/><path d="M4.5 10.5h15M15.5 10.5v3"/>',
    tote: '<path d="M4.5 9h15l-1.6 11H6.1z"/><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2"/>',
    rolltop: '<rect x="6.5" y="9" width="11" height="11.5" rx="1.5"/><path d="M6 4.5h12v4.5H6z"/><path d="M12 9v4"/>',
    sling: '<path d="M4 12.5a3.5 3.5 0 0 1 3.5-3.5h9a3.5 3.5 0 0 1 3.5 3.5V16a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"/><path d="M5 11 9 3.5h6l4 7.5"/><path d="M7 11.5h10"/>',
    jersey: '<path d="M9 3.5 3.5 6.5l2 4.5 2.2-1.1V20.5h8.6V9.9l2.2 1.1 2-4.5L15 3.5a3 3 0 0 1-6 0z"/>',
    vest: '<path d="M9 3.5c0 2.2 1.3 3.5 3 3.5s3-1.3 3-3.5l3 1.5-1 5.5v10H7v-10L6 5z"/><path d="M12 7v13.5"/>',
    thermal: '<path d="M9 3.5 4 5.5 2.5 18h3l1.5-8v10.5h10V10l1.5 8h3L20 5.5l-5-2a3 3 0 0 1-6 0z"/><path d="M12 6.5v14"/>'
  };
  const icon = (t) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[t] || ICONS.pouch}</svg>`;
  const TYPES = { pouch: 'Box pouch', tote: 'Tote', rolltop: 'Roll-top', sling: 'Sling', jersey: 'Jersey', vest: 'Vest', thermal: 'Thermal jacket' };
  const SHELVES = [['bags', 'Bags', ['pouch', 'tote', 'rolltop', 'sling']], ['apparel', 'Cycling tops', ['jersey', 'vest', 'thermal']]];

  // ---- Home ----
  // "Bag · Box pouch · 10" × 5" × 4"" or "Cycling top · Vest · Race fit · Alex".
  function describe(e) {
    const data = ST.load(e.id);
    if (!data) return '';
    const p = Object.assign(ST.hydrate(data), { units: ST.settings.units, denom: ST.settings.denom }), a = p.ap;
    const f = (mm) => U.fmt(mm, p.units, { denom: p.denom });
    if (p.category === 'apparel') {
      const fit = ST.lib.fits.find((x) => x.id === a.fit) || A.fit.PRESETS[a.fit];
      const person = ST.lib.people.find((x) => x.id === a.profileId);
      return ['Cycling top', TYPES[a.garment], fit && fit.name + ' fit', person && person.name].filter(Boolean).join(' · ');
    }
    return ['Bag', TYPES[p.style], S.SECTIONS.find((x) => x.title === 'Finished dimensions').summary(p, f)].join(' · ');
  }
  function ago(t) {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return 'Edited just now';
    if (m < 60) return `Edited ${m} min ago`;
    if (m < 24 * 60) return `Edited ${Math.round(m / 60)} h ago`;
    return 'Edited ' + new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  }
  function card(e) {
    return `<article class="dcard"><button type="button" class="dopen" data-open="${esc(e.id)}">${icon(e.type)}<span class="dt"><b>${esc(e.name || 'Untitled')}</b><span>${esc(describe(e))}</span></span></button>` +
      `<div class="dfoot"><span>${ago(e.updated)}</span><button type="button" class="linkbtn" data-act="dup" data-id="${esc(e.id)}">Duplicate</button>` +
      `<button type="button" class="linkbtn del" data-act="del" data-id="${esc(e.id)}">Delete</button></div></article>`;
  }
  function homeHTML() {
    const shelves = SHELVES.map(([cat, title, types]) => `<section class="shelf"><h2>${title}</h2><div class="tcards">` +
      types.map((t) => `<button type="button" class="tcard" data-new="${cat}:${t}">${icon(t)}<span>${TYPES[t]}</span></button>`).join('') + '</div></section>').join('');
    const list = ST.designs();
    return `<div class="page wide"><h1>Start a new design</h1><div class="shelves">${shelves}</div><h2 class="sec">Recent designs</h2>` +
      (list.length ? `<div class="recent">${list.map(card).join('')}</div>` : '<p class="empty">No designs yet. Pick a type above, or open a design file you saved.</p>') + '</div>';
  }

  // ---- Library pages ----
  const page = (title, lede, body) => `<div class="page"><h1>${title}</h1><p class="lede">${lede}</p>${body}</div>`;
  const uses = (kind, id) => { const n = ST.usage(kind, id).length; return n ? `${n} design${n > 1 ? 's' : ''}` : 'not used'; };
  const item = (id, name, sub, on) => `<button type="button" class="li${on ? ' on' : ''}" data-sel="${esc(id)}"${on ? ' aria-current="true"' : ''}><b>${esc(name)}</b><span>${esc(sub)}</span></button>`;
  const btn = (act, id, label, del) => `<button type="button" class="linkbtn${del ? ' del' : ''}" data-act="${act}"${id ? ` data-id="${esc(id)}"` : ''}>${label}</button>`;
  const split = (list, editor) => `<div class="split"><div class="list">${list}</div><div class="editor">${editor}</div></div>`;

  function peopleHTML() {
    const L = ST.lib.people, cur = L.find((x) => x.id === sel.people) || L[0];
    const list = L.map((x) => item(x.id, x.name, `${x.block === 'womens' ? "Women's" : "Men's"} block · ${uses('person', x.id)}`, x === cur)).join('') + btn('newPerson', '', '+ New person');
    const editor = cur ? ui.sharedNote('person', cur.id) + ui.editors.person(cur, `people.${L.indexOf(cur)}`, root()) +
      `<div class="btnrow">${btn('copyPerson', cur.id, 'Duplicate')}${btn('delPerson', cur.id, 'Delete', true)}</div>`
      : '<p class="empty">No people yet. Add one, or start a cycling top and one is made for you.</p>';
    return page('People', 'Body measurements you reuse across cycling tops. A design picks a person; it doesn’t keep its own copy.', split(list, editor));
  }

  function fabricsHTML() {
    return page('Fabrics', 'Shared by bags and cycling tops. Editing a fabric changes every design that uses it.',
      `<div class="fabgrid">${ui.editors.fabrics(ST.lib.fabrics, 'fabrics', root())}</div><div class="btnrow">${btn('addFabric', '', '+ Add fabric')}</div>${ui.editors.fabricNote}`);
  }

  function fitsHTML() {
    const L = ST.lib.fits, P = A.fit.PRESETS, r = root();
    const custom = L.find((x) => x.id === sel.fits) || (!P[sel.fits] && L[0]);
    const pid = custom ? '' : (P[sel.fits] ? sel.fits : Object.keys(P)[0]);
    const list = '<div class="lh">Your fits</div>' + (L.length ? L.map((x) => item(x.id, x.name, uses('fits', x.id), x === custom)).join('') : '<p class="note">Copy a built-in fit to make your own, or calibrate one from a garment in a design.</p>') +
      '<div class="lh">Built-in</div>' + Object.entries(P).map(([id, x]) => item(id, x.name, 'Preset', id === pid)).join('');
    const editor = custom
      ? ui.sharedNote('fits', custom.id) + (custom.note ? `<p class="note">${esc(custom.note)}</p>` : '') + ui.editors.fit(custom, `fits.${L.indexOf(custom)}`, r) +
        `<div class="btnrow">${btn('copyFit', custom.id, 'Duplicate')}${btn('delFit', custom.id, 'Delete', true)}</div>`
      : `<h2>${esc(P[pid].name)}</h2><p class="note">${esc(P[pid].note || '')} Built-in fits can't be edited; make a copy to change one.</p>` + ui.editors.fitView(P[pid], r) +
        `<div class="btnrow">${btn('copyFit', pid, 'Make an editable copy')}</div>`;
    return page('Fits', 'Ease and shaping for cycling tops: built-in presets, your copies and fits calibrated from a garment.', split(list, editor));
  }

  const PAGES = { home: homeHTML, people: peopleHTML, fabrics: fabricsHTML, fits: fitsHTML };
  function paint() { if (el) ui.paint(el, PAGES[view]()); }
  // Show a page ('home', 'people', 'fabrics', 'fits'); arg selects an item on a Library page.
  function render(v, arg) {
    if (v) { view = v; el.scrollTop = 0; }
    if (arg !== undefined && view in sel) sel[view] = arg;
    paint();
  }

  // ---- Actions ----
  function find(kind, id) { return ST.lib[kind === 'person' ? 'people' : kind].find((x) => x.id === id); }
  // Delete a library item after a check: used items stay until no design points at them.
  function removeItem(kind, id) {
    const it = find(kind, id), users = ST.usage(kind, id);
    if (users.length) { alert(`“${it.name}” is used by ${users.map((x) => x.name).join(', ')}. Switch those designs to something else first.`); return false; }
    if (!confirm(`Delete “${it.name}” from the Library?`)) return false;
    ST.removeItem(kind, id);
    return true;
  }
  function act(a, id) {
    if (a === 'dup') ST.duplicate(id);
    else if (a === 'del') { const e = ST.entry(id); if (!e || !confirm(`Delete the design “${e.name}”? This can't be undone.`)) return; ST.remove(id); }
    else if (a === 'newPerson') { nav.go('people/' + ST.addPerson('mens', 'New person').id); return; }
    else if (a === 'copyPerson') { nav.go('people/' + ST.copy('person', find('person', id)).id); return; }
    else if (a === 'delPerson') { if (removeItem('person', id)) nav.go('people'); return; }
    else if (a === 'addFabric') ST.addFabric();
    else if (a === 'delFabric') { if (!removeItem('fabrics', id)) return; }
    else if (a === 'copyFit') { nav.go('fits/' + ST.copy('fits', find('fits', id) || Object.assign({ id }, A.fit.PRESETS[id])).id); return; }
    else if (a === 'delFit') { if (removeItem('fits', id)) nav.go('fits'); return; }
    paint();
  }

  // h = { go(route) }
  function attach(container, h) {
    el = container; nav = h;
    ui.bindFields(el, {
      get: root,
      // Repaint after a choice; defer so focus has moved to the next field first.
      changed(rerender) { ST.saveLibrary(); if (rerender) { clearTimeout(timer); timer = setTimeout(paint, 0); } }
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-new],[data-open],[data-sel],[data-act]');
      if (!b) return;
      if (b.dataset.new) { const [cat, type] = b.dataset.new.split(':'); nav.go('design/' + ST.create(cat, type)); }
      else if (b.dataset.open) nav.go('design/' + b.dataset.open);
      else if (b.dataset.sel) nav.go(view + '/' + encodeURIComponent(b.dataset.sel));
      else act(b.dataset.act, b.dataset.id);
    });
  }

  return { attach, render };
})();
