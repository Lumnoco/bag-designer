// Home and the Library pages: shelves that start a design, recent designs,
// the maker profile and the shared People, Fabrics and Fits. Library edits save straight to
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
    hippack: '<path d="M2 9.5h4M18 9.5h4"/><path d="M6 8h12a2 2 0 0 1 2 2v1.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V10a2 2 0 0 1 2-2z"/><path d="M7 11h10"/>',
    jersey: '<path d="M9 3.5 3.5 6.5l2 4.5 2.2-1.1V20.5h8.6V9.9l2.2 1.1 2-4.5L15 3.5a3 3 0 0 1-6 0z"/>',
    vest: '<path d="M9 3.5c0 2.2 1.3 3.5 3 3.5s3-1.3 3-3.5l3 1.5-1 5.5v10H7v-10L6 5z"/><path d="M12 7v13.5"/>',
    thermal: '<path d="M9 3.5 4 5.5 2.5 18h3l1.5-8v10.5h10V10l1.5 8h3L20 5.5l-5-2a3 3 0 0 1-6 0z"/><path d="M12 6.5v14"/>'
  };
  const icon = (t) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[t] || ICONS.pouch}</svg>`;
  const TYPES = { pouch: 'Box pouch', tote: 'Tote', rolltop: 'Roll-top', sling: 'Sling', hippack: 'Hip pack', jersey: 'Jersey', vest: 'Vest', thermal: 'Thermal jacket' };
  const SHELVES = [['bags', 'Bags', ['pouch', 'tote', 'rolltop', 'sling', 'hippack']], ['apparel', 'Cycling tops', ['jersey', 'vest', 'thermal']]];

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
  // The build notes, when the design has any: what worked, and what to change next time.
  function built(e) {
    const n = ST.buildNotes(e.id);
    if (!n) return '';
    const line = (k, t) => (t ? `<p><b>${k}</b> ${esc(t.length > 140 ? t.slice(0, 139) + '…' : t)}</p>` : '');
    return `<div class="dnotes">${line('Worked:', n.worked)}${line('Next time:', n.change)}</div>`;
  }
  function card(e) {
    return `<article class="dcard"><button type="button" class="dopen" data-open="${esc(e.id)}">${icon(e.type)}<span class="dt"><b>${esc(e.name || 'Untitled')}</b><span>${esc(describe(e))}</span></span></button>` + built(e) +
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

  // ---- Maker profile ----
  // Plain inputs marked data-mk (not ui.bindFields' data-key paths); they save to BD.store.setMaker().
  const WEB_IN = { 10: '⅜"', 15: '⅝"', 20: '¾"', 25: '1"', 38: '1½"', 50: '2"' };
  const chip = (type, name, value, label, on) => `<label class="chip-opt"><input type="${type}" name="${name}" data-mk="${name}" value="${esc(value)}"${on ? ' checked' : ''}><span>${esc(label)}</span></label>`;
  const mrow = (label, ctl) => `<div class="row choice"><label>${label}</label><div class="opts">${ctl}</div></div>`;
  function makerHTML() {
    const m = ST.maker(), M = ST.MAKER, inch = m.units === 'in';
    const skill = M.SKILLS.map((k) => chip('radio', 'skill', k, k[0].toUpperCase() + k.slice(1), m.skill === k)).join('');
    const kind = [['domestic', 'Domestic'], ['industrial', 'Industrial']].map(([k, l]) => chip('radio', 'kind', k, l, m.machine.kind === k)).join('');
    const zips = M.ZIPPERS.map((z) => chip('checkbox', 'zippers', z, z + ' coil', m.notions.zippers.includes(z))).join('');
    const webs = M.WEBBING.map((w) => chip('checkbox', 'webbing', w, inch ? WEB_IN[w] : w + ' mm', m.notions.webbing.includes(w))).join('');
    const units = [['in', 'Inches'], ['mm', 'Millimetres']].map(([k, l]) => chip('radio', 'units', k, l, m.units === k)).join('');
    const body = `<section class="maker"><h2>You</h2>${mrow('Skill level', skill)}${mrow('Preferred units', units)}` +
      `<h2>Machine</h2>${mrow('Kind', kind)}` +
      `<div class="row"><label for="mkLayers">Layers it sews through</label><input id="mkLayers" type="number" min="0" max="40" step="1" data-mk="layers" value="${m.machine.layers || ''}" placeholder="e.g. 6"></div>` +
      `<div class="row"><label for="mkModel">Model</label><input id="mkModel" type="text" data-mk="model" value="${esc(m.machine.model)}" placeholder="e.g. Juki TL-2010Q" spellcheck="false"></div>` +
      `<h2>Notions on hand</h2>${mrow('Zipper by the yard', zips)}${mrow('Webbing widths', webs)}` +
      `<label class="ta"><span>Other notions</span><textarea data-mk="other" rows="2" placeholder="Buckles, cord locks, binding tape…">${esc(m.notions.other)}</textarea></label>` +
      `<label class="ta"><span>Anything else about how you sew</span><textarea data-mk="notes" rows="3" placeholder="e.g. no walking foot; prefer bound seams over lining">${esc(m.notes)}</textarea></label>` +
      '<p class="note warn" data-mk-warn hidden>Couldn\'t save in this browser (storage may be full). Delete old designs or use File → Save as file on a design.</p>' +
      '<p class="note">Saved in this browser. Build notes from each design (Make → How did it turn out?) sit beside this, so suggestions can fit you and learn from past builds.</p></section>';
    return page('Maker profile', 'Who is sewing: your skill, your machine and the notions you keep, so suggestions can suit you.', body);
  }
  function makerInput(t) {
    const k = t.dataset.mk, m = ST.maker();
    const checked = (name) => [...el.querySelectorAll(`[data-mk="${name}"]:checked`)].map((x) => x.value);
    if (k === 'units') { nav.units({ units: t.value }); return; }
    let ok = true;
    if (k === 'skill') ok = ST.setMaker({ skill: t.value });
    else if (k === 'kind') ok = ST.setMaker({ machine: { kind: t.value } });
    else if (k === 'layers') ok = ST.setMaker({ machine: { layers: Number(t.value) || 0 } });
    else if (k === 'model') ok = ST.setMaker({ machine: { model: t.value } });
    else if (k === 'zippers') ok = ST.setMaker({ notions: { zippers: checked('zippers') } });
    else if (k === 'webbing') ok = ST.setMaker({ notions: { webbing: checked('webbing').map(Number) } });
    else if (k === 'other') ok = ST.setMaker({ notions: Object.assign(m.notions, { other: t.value }) });
    else if (k === 'notes') ok = ST.setMaker({ notes: t.value });
    const warn = el.querySelector('[data-mk-warn]');
    if (warn) warn.hidden = ok !== false;
  }

  const PAGES = { home: homeHTML, maker: makerHTML, people: peopleHTML, fabrics: fabricsHTML, fits: fitsHTML };
  function paint() { if (el) ui.paint(el, PAGES[view]()); }
  // Show a page ('home', 'maker', 'people', 'fabrics', 'fits'); arg selects an item on a Library page.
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

  // h = { go(route), units({ units }) }
  function attach(container, h) {
    el = container; nav = h;
    // Maker profile inputs save themselves and stay out of bindFields (capture runs first).
    ['input', 'change'].forEach((type) => el.addEventListener(type, (e) => {
      const t = e.target;
      if (!t.dataset || !t.dataset.mk) return;
      e.stopPropagation();
      const text = t.tagName === 'TEXTAREA' || t.type === 'text' || t.type === 'number';
      if (text === (type === 'input')) makerInput(t);
    }, true));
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
