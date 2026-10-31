// App glue: state, persistence, output panels, header actions.
(function () {
  const S = BD.schema, U = BD.units, R = BD.render;
  const KEY = 'bagDesigner.v1';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const FKEY = 'bagDesigner.fabrics', FITKEY = 'bagDesigner.fits';
  function fresh() {
    const s = Object.assign(clone(S.DEFAULTS), { _cache: {} });
    try { const lib = JSON.parse(localStorage.getItem(FKEY)); if (Array.isArray(lib) && lib.length) s.ap.fabricLibrary = lib; } catch (e) { /* ignore */ }
    try { const fits = JSON.parse(localStorage.getItem(FITKEY)); if (Array.isArray(fits)) s.ap.customFits = fits; } catch (e) { /* ignore */ }
    return s;
  }
  const saver = (key, what) => ({
    saveDefault(list) {
      try { localStorage.setItem(key, JSON.stringify(list)); alert(`Saved. New designs in this browser start with ${what}.`); }
      catch (e) { alert('Could not save in this browser.'); }
    }
  });
  const fabrics = saver(FKEY, 'this fabric library'), fits = saver(FITKEY, 'these custom fits');
  // Merge saved data over defaults; nested apparel settings merge one level deeper.
  function hydrate(saved) {
    const s = Object.assign(fresh(), saved);
    s.ap = Object.assign(clone(S.DEFAULTS.ap), (saved && saved.ap) || {});
    s.ap.profile = Object.assign(clone(S.DEFAULTS.ap.profile), s.ap.profile || {});
    s.ap.handles = s.ap.handles || {};
    if (!Array.isArray(s.ap.fabricLibrary) || !s.ap.fabricLibrary.length) s.ap.fabricLibrary = clone(S.DEFAULTS.ap.fabricLibrary);
    s.ap.template = '';
    return s;
  }
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved && typeof saved === 'object') return hydrate(saved);
    } catch (e) { /* storage unavailable */ }
    return fresh();
  }

  // Saved body-measurement profiles (per browser).
  const PKEY = 'bagDesigner.profiles';
  const profiles = {
    list() { try { return JSON.parse(localStorage.getItem(PKEY)) || []; } catch (e) { return []; } },
    write(list) { try { localStorage.setItem(PKEY, JSON.stringify(list)); } catch (e) { alert('Could not save profiles in this browser.'); } },
    save(name) {
      const list = profiles.list();
      const id = 'p' + Date.now().toString(36);
      const prof = Object.assign(clone(st().ap.profile), { name });
      list.push({ id, name, block: prof.block, m: prof.m });
      profiles.write(list);
      st().ap.profile = prof; st().ap.profileId = id;
    },
    update() {
      const list = profiles.list(), i = list.findIndex((x) => x.id === st().ap.profileId);
      if (i < 0) return;
      list[i] = Object.assign(list[i], { block: st().ap.profile.block, m: clone(st().ap.profile.m) });
      profiles.write(list);
    },
    remove() { profiles.write(profiles.list().filter((x) => x.id !== st().ap.profileId)); st().ap.profileId = ''; },
    load(id) {
      st().ap.profileId = id;
      const pr = profiles.list().find((x) => x.id === id);
      if (pr) st().ap.profile = { name: pr.name, block: pr.block, m: clone(pr.m) };
      update(true);
    }
  };
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(BD.state)); } catch (e) { /* ignore */ } }

  BD.state = load();
  let result = null, zoom = null, tab = 'pattern', sidebarTimer = null, sheet = null;
  const st = () => BD.state;
  const f = (mm) => U.fmt(mm, st().units, { denom: st().denom });
  const fl = (mm) => U.fmtLong(mm, st().units, st().denom);

  function changeStyle(style) {
    const p = st();
    p._cache = p._cache || {};
    p._cache[p.style] = Object.fromEntries(Object.keys(S.PRESETS[p.style]).map((k) => [k, p[k]]));
    Object.assign(p, S.PRESETS[style], p._cache[style] || {}, { style });
    update(true);
  }

  function update(rerenderSidebar) {
    BD.handles.release();
    if (S.isDefaultName(st().name)) st().name = S.defaultName(st());
    if (rerenderSidebar) {
      clearTimeout(sidebarTimer);
      // Defer so focus has moved to the next field before we rebuild the form.
      sidebarTimer = setTimeout(renderPanels, 0);
    }
    try { result = BD.engine.compute(st()); } catch (e) { console.error(e); result = { error: 'Could not build this design: ' + e.message }; }
    renderOutputs();
    persist();
  }

  // Recompute after a curve-handle drag (keeps the pattern layout steady).
  function recompute() {
    try { result = BD.engine.compute(st()); } catch (e) { console.error(e); result = { error: 'Could not build this design: ' + e.message }; }
    renderOutputs();
    persist();
  }

  // ---- Form panels: sidebar, open sheet, Make menu settings, layout settings, header ----
  function renderPanels() {
    const p = st();
    BD.ui.render($('sidebar'), p);
    BD.ui.renderPlace($('makeFields'), 'make', p);
    BD.ui.renderPlace($('layoutFields'), 'layout', p);
    if (sheet && !BD.ui.renderSheet($('sheetBody'), sheet, p)) $('sheet').close();
    document.querySelectorAll('[data-units]').forEach((b) => b.classList.toggle('on', b.dataset.units === p.units));
    document.querySelectorAll('[data-cat]').forEach((b) => b.classList.toggle('on', b.dataset.cat === (p.category || 'bags')));
    $('denom').value = String(p.denom);
    $('denom').hidden = p.units !== 'in';
    const paper = $('makeFields').querySelector('[data-key="paper"]');
    $('pdfNote').textContent = '1:1 pattern on ' + (paper ? paper.selectedOptions[0].text : 'paper');
  }

  // ---- Output panels ----
  function renderOutputs() {
    const p = st();
    if (document.activeElement !== $('designName')) $('designName').value = p.name;
    if (result.error) {
      $('warnings').innerHTML = `<div class="warn">${esc(result.error)}</div>`;
      return;
    }
    $('mockup').innerHTML = result.mockup && result.mockup.type === 'flat' ? BD.flats.render(result.mockup) : R.mockupView(result.mockup);
    $('stats').innerHTML = stats();
    $('warnings').innerHTML = result.warnings.map((w) => `<div class="warn">${esc(w)}</div>`).join('');
    if (tab === 'pattern') renderPattern();
    if (tab === 'cutlist') renderCutlist();
    if (tab === 'fabric') renderFabric();
  }

  function stats() {
    const r = result, p = st();
    const cards = [];
    const total = r.pieces.reduce((t, x) => t + x.qty, 0);
    const failing = (r.checks || []).filter((c) => !c.ok).length;
    cards.push(['Pieces', `${r.pieces.length}, ${total} to cut`, `${r.pieces.length} pattern pieces, ${total} to cut`]);
    if (r.checks && r.checks.length) cards.push(['Seam checks', failing ? `${failing} to fix` : 'all match', `${r.checks.length} seams checked`, failing ? 'bad' : 'ok']);
    const zips = r.hardware.filter((h) => /zipper\b/.test(h.item) && h.length);
    if (zips.length) cards.push([zips.some((h) => /coil/.test(h.item)) ? 'Zipper coil' : 'Zipper', fl(zips.reduce((t, h) => t + h.length * h.qty, 0)), zips.length > 1 ? `${zips.length} zippers` : zips[0].item.split(' — ')[0]]);
    if (r.binding) cards.push(['Binding tape', fl(r.binding), f(p.bindTape) + ' tape']);
    const web = r.hardware.filter((h) => /^Webbing/.test(h.item));
    if (web.length) cards.push(['Webbing', fl(web.reduce((t, h) => t + h.length * h.qty, 0)), f(p.webWidth) + ' wide']);
    for (const k of Object.keys(r.layouts)) {
      const L = r.layouts[k];
      cards.push([`${L.label} fabric`, U.fmtYardage(L.buy, p.units), `${L.label} fabric: buy ${U.fmtYardage(L.buy, p.units)} of ${f(L.width)} wide`]);
    }
    return cards.map(([k, v, s, cls]) => `<span class="stat${cls ? ' ' + cls : ''}" title="${esc(s)}"><span class="k">${esc(k)}</span> <b class="v">${esc(v)}</b></span>`).join('');
  }

  function renderPattern() {
    if (!result || result.error) return;
    const v = BD.handles.view();
    const shown = Object.assign({}, result, { pieces: BD.output.pieces(result, st()) });
    $('pattern').innerHTML = R.patternView(shown, st().units, st().denom, zoom, v);
    // Fit fills the canvas from the top-left, leaving the preview's corner free.
    if (!zoom) $('pattern').querySelector('svg').setAttribute('preserveAspectRatio', 'xMinYMin meet');
    BD.handles.after(v);
  }

  function table(head, rows) {
    return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }

  function renderCutlist() {
    const r = result;
    const specs = `<h3>Specifications</h3><dl class="specs">${r.specs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
    const qtyText = (pc) => pc.pair ? `${pc.qty / 2} pair` : pc.fold ? `${pc.qty} on fold` : pc.qty;
    const matName = (pc) => (r.fabrics && r.fabrics[pc.material] ? r.fabrics[pc.material].label : pc.material);
    const pieces = table(['Piece', 'Qty', 'Material', 'Cut size (W × H)', 'Finished', 'Notes'], r.pieces.map((pc) =>
      `<tr><td>${esc(pc.name)}</td><td class="num">${qtyText(pc)}</td><td><span class="pill ${pc.material}">${esc(matName(pc))}</span></td>` +
      `<td class="num">${f(pc.w)} × ${f(pc.h)}${pc.isRect ? '' : ' <span class="pill">shaped</span>'}</td><td class="num">${f(pc.finW)} × ${f(pc.finH)}</td><td class="note">${esc(pc.note)}</td></tr>`));
    const hw = table(['Item', 'Qty', 'Cut length', 'Notes'], r.hardware.map((h) =>
      `<tr><td>${esc(h.item)}</td><td class="num">${h.qty}</td><td class="num">${h.length ? fl(h.length) : ''}</td><td class="note">${esc(h.note || '')}</td></tr>`));
    const seams = table(['Seam', 'Count', 'Length', 'Finish'], r.seams.map((s) =>
      `<tr><td>${esc(s.name)}</td><td class="num">${s.count}</td><td class="num">${f(s.length)}</td><td>${s.bound ? '<span class="pill">bound</span>' : ''}</td></tr>`));
    const checks = (r.checks || []).length ? '<h3>Seam checks</h3>' + table(['Seam', 'Side A', 'Side B', 'Difference', ''], r.checks.map((c) =>
      `<tr><td>${esc(c.name)}</td><td class="num">${f(c.a)}</td><td class="num">${f(c.b)}</td><td class="num">${f(c.diff)}${c.ease ? ` (target ${f(c.ease)})` : ''}</td><td>${c.ok ? '<span class="pill ok">ok</span>' : '<span class="pill bad">check</span>'}</td></tr>`)) : '';
    $('tab-cutlist').innerHTML = specs + checks + '<h3>Cut list</h3>' + pieces + '<h3>Hardware &amp; notions</h3>' + hw + '<h3>Seams</h3>' + seams;
  }

  function renderFabric() {
    const r = result, p = st();
    const block = (k, L) => `<div class="fabric-block"><h3>${esc(L.label)}: buy ${esc(U.fmtYardage(L.buy, p.units))}</h3>` +
      `<p class="note">Layout uses ${esc(f(L.length))}, plus ${p.waste}% extra. ${p.allowRotate ? 'Pieces rotated to save fabric.' : 'Pieces kept on grain (lengthwise).'}</p>` +
      R.fabricView(L, p.units, L.label) + '</div>';
    $('fabricView').innerHTML = Object.keys(r.layouts).map((k) => block(k, r.layouts[k])).join('');
  }

  // ---- Sheets (fabric library, fit editor, calibration) ----
  function openSheet(title) {
    sheet = title;
    $('sheetTitle').textContent = title;
    $('sheetBody').scrollTop = 0;
    renderPanels();
    $('sheet').showModal();
  }
  $('sheet').addEventListener('close', () => { sheet = null; renderPanels(); });
  $('sheet').addEventListener('click', (e) => { if (e.target === $('sheet') || e.target.closest('[data-close]')) $('sheet').close(); });

  // ---- Header menus: open below their button, close on outside click, Escape or a choice ----
  function closeMenus(except) {
    document.querySelectorAll('[data-menu]').forEach((b) => {
      if (b.dataset.menu === except) return;
      b.setAttribute('aria-expanded', 'false');
      $(b.dataset.menu).hidden = true;
    });
  }
  document.querySelectorAll('[data-menu]').forEach((b) => b.addEventListener('click', () => {
    const m = $(b.dataset.menu), open = m.hidden;
    closeMenus(b.dataset.menu);
    m.hidden = !open;
    b.setAttribute('aria-expanded', String(open));
    if (open) { const first = m.querySelector('.mi'); if (first) first.focus(); }
  }));
  document.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap')) closeMenus(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = document.querySelector('[data-menu][aria-expanded="true"]');
    if (open) { closeMenus(); open.focus(); }
  });
  document.querySelectorAll('.menu .mi').forEach((b) => b.addEventListener('click', () => closeMenus()));

  // ---- Events ----
  const formHandlers = { get: st, changed: update, style: changeStyle, sheet: openSheet, profiles, fabrics, fits };
  ['sidebar', 'sheetBody', 'makeFields', 'layoutFields'].forEach((id) => BD.ui.bind($(id), formHandlers));
  BD.handles.attach({ el: $('pattern'), bar: $('editbar'), get: st, result: () => result, recompute, render: renderPattern, fmt: f });

  document.querySelectorAll('[data-units]').forEach((b) => b.addEventListener('click', () => { st().units = b.dataset.units; update(true); }));
  $('denom').addEventListener('change', (e) => { st().denom = Number(e.target.value); update(true); });
  document.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => {
    if ((st().category || 'bags') === b.dataset.cat) return;
    st().category = b.dataset.cat;
    zoom = null;
    update(true);
  }));
  $('btnPreview').addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(on));
    $('mockup').hidden = !on;
  });
  $('designName').addEventListener('input', (e) => { st().name = e.target.value; persist(); });

  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.tab;
    document.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b));
    ['pattern', 'cutlist', 'fabric'].forEach((t) => { $('tab-' + t).hidden = t !== tab; });
    renderOutputs();
  }));

  document.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => {
    const svg = $('pattern').querySelector('svg');
    if (b.dataset.zoom === 'fit' || !svg) zoom = null;
    else {
      // Fit scales the whole pattern into the canvas, so read the scale it actually got.
      const vb = svg.viewBox.baseVal, box = svg.getBoundingClientRect();
      const cur = zoom || Math.min(box.width / vb.width, box.height / vb.height);
      zoom = Math.max(0.2, Math.min(8, cur * (b.dataset.zoom === '+' ? 1.4 : 1 / 1.4)));
    }
    renderPattern();
  }));

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const slug = () => (st().name || 'design').trim().replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'design';

  $('btnSave').addEventListener('click', () => {
    const data = Object.assign({}, st());
    delete data._cache;
    download(new Blob([JSON.stringify({ app: 'bag-designer', version: 1, design: data }, null, 2)], { type: 'application/json' }), slug() + '.json');
  });
  $('btnOpen').addEventListener('click', () => $('fileOpen').click());
  $('fileOpen').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    file.text().then((txt) => {
      const data = JSON.parse(txt);
      BD.state = hydrate(data.design || data);
      zoom = null;
      update(true);
    }).catch(() => alert('That file is not a Seam Allowance design.'));
    e.target.value = '';
  });
  $('btnNew').addEventListener('click', () => {
    if (!confirm('Start a new design? Unsaved changes to the current one will be lost.')) return;
    const units = st().units, category = st().category;
    BD.state = Object.assign(fresh(), { units, category });
    zoom = null;
    update(true);
  });
  $('btnPdf').addEventListener('click', () => {
    if (!result || result.error) return;
    const paper = { a0: '-A0', roll36: '-36in-roll', roll24: '-24in-roll' }[st().paper] || '';
    try { download(BD.pdfExport(result, st()), slug() + '-pattern' + paper + '.pdf'); }
    catch (e) { console.error(e); alert('PDF export failed: ' + e.message); }
  });
  $('btnSpec').addEventListener('click', () => {
    if (!result || result.error) return;
    try { download(BD.pdfSpec(result, st()), slug() + '-spec-sheet.pdf'); }
    catch (e) { console.error(e); alert('Spec sheet export failed: ' + e.message); }
  });
  $('btnProjector').addEventListener('click', () => BD.projector.open({ get: st, result: () => result }));

  renderPanels();
  update(false);
})();
