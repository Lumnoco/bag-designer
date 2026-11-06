// App glue: views (Home, Library pages, a design), autosave, output panels, the piece inspector, the Make panel, header actions.
// Routes: #/ (Home), #/maker, #/people, #/fabrics, #/fits, #/design/<id>, #/import/<design> (js/handoff-ui.js).
(function () {
  const S = BD.schema, U = BD.units, R = BD.render, ST = BD.store;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

  // localStorage, or memory when the browser blocks it (designs then last until the tab closes).
  let blocked = false;
  function browserStorage() {
    try { const ls = window.localStorage; ls.setItem('bagDesigner.probe', '1'); ls.removeItem('bagDesigner.probe'); return ls; }
    catch (e) { blocked = true; return ST.memory(); }
  }
  ST.init(browserStorage());

  // Saving problems show under the header until a save works again.
  function saveWarning(failed) {
    const w = $('saveWarn');
    w.hidden = !(blocked || failed);
    w.textContent = blocked ? 'This browser is blocking storage, so designs last only until this tab closes. Use File → Save as file to keep one.'
      : "Couldn't save in this browser (storage may be full). Use File → Save as file to keep your changes, or delete old designs.";
  }
  function persist() {
    if (!ST.current) return;
    const ok = ST.put(ST.current, st());
    ST.legacy(st());
    saveWarning(!ok);
  }

  BD.state = ST.attach(ST.hydrate({ units: ST.settings.units, denom: ST.settings.denom }));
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

  function compute() {
    ST.derive(st());
    try { result = BD.engine.compute(st()); } catch (e) { console.error(e); result = { error: 'Could not build this design: ' + e.message }; }
    settleLayouts();
    renderOutputs();
  }

  function update(rerenderSidebar) {
    BD.handles.release();
    if (S.isDefaultName(st().name)) st().name = S.defaultName(st());
    if (rerenderSidebar) {
      clearTimeout(sidebarTimer);
      // Defer so focus has moved to the next field before we rebuild the form.
      sidebarTimer = setTimeout(renderPanels, 0);
    }
    compute();
    persist();
  }

  // Recompute after a curve-handle drag (keeps the pattern layout steady).
  function recompute() { compute(); persist(); }

  // The design's person (apparel): one from the Library, or a new one.
  function pickPerson(id) {
    const a = st().ap, isNew = id === '__new';
    if (isNew) {
      const name = prompt('Name the new person', 'New person');
      if (!name) { renderPanels(); return; }
      id = ST.addPerson(a.profile.block, name).id;
    }
    const person = ST.lib.people.find((x) => x.id === id);
    if (!person) return;
    a.profileId = id;
    a.profile = person;
    update(true);
    if (isNew) openSheet('Measurements');
  }

  // ---- Form panels: step rail, sidebar, open sheet, Make panel settings, layout settings, header ----
  function renderPanels() {
    const p = st();
    BD.ui.renderRail($('rail'), p);
    BD.ui.render($('sidebar'), p);
    BD.ui.renderPlace($('makeFields'), 'make', p);
    BD.ui.renderPlace($('layoutFields'), 'layout', p);
    if (sheet && !BD.ui.renderSheet($('sheetBody'), sheet, p)) $('sheet').close();
    renderUnits();
    makeNotes();
  }

  // What each Make card will produce, for the current paper, family and units.
  function makeNotes() {
    const p = st(), paper = BD.pdfPapers[p.paper] || BD.pdfPapers.letter;
    $('makeTitle').textContent = 'Make · ' + (p.name || 'Untitled');
    $('pdfNote').textContent = paper.large ? `1:1 pattern pages on ${paper.name}, each with a title band and scale bars.`
      : `1:1 pieces tiled on ${paper.name}. Page 1 has test squares, specs, the cut list and a sheet plan.`;
    // Same rule as the spec sheet itself: Letter, or A4 for A4 paper and for large formats in mm.
    const small = p.paper === 'a4' || (paper.large && p.units === 'mm') ? 'A4' : 'Letter';
    $('specNote').textContent = (p.category === 'apparel' ? 'Flats, measurements, ease table, seam checks, cut list, notions and yardage'
      : 'Specs, cut list, notions, seams, yardage, an overview of every piece and the sewing steps') + ` on ${small}.`;
    makeSteps(p);
    let cfg = {};
    try { cfg = JSON.parse(localStorage.getItem('bagDesigner.projector')) || {}; } catch (e) { /* storage blocked */ }
    $('projNote').textContent = cfg.calibrated ? 'Calibrated in this browser.' : 'Not calibrated yet: it opens on the calibration square.';
    $('projNote').classList.toggle('ok', !!cfg.calibrated);
    const n = p.buildNotes || {};
    ['worked', 'change'].forEach((k) => { const t = $('bn-' + k); if (document.activeElement !== t) t.value = n[k] || ''; });
    $('bnState').textContent = n.updated && (n.worked || n.change) ? 'Saved ' + new Date(n.updated).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) + '.' : '';
  }

  // How to sew it (KEV-393): BD.sewing's ordered steps for a bag; tops don't have them yet.
  function makeSteps(p) {
    const bag = p.category !== 'apparel', o = bag && result && !result.error ? BD.sewing.steps(result) : null;
    $('mkSewCard').hidden = !bag;
    if (!o || o.error) { $('sewNote').textContent = (o && o.error) || ''; $('sewList').innerHTML = ''; return; }
    $('sewNote').textContent = `${o.steps.length} steps in order, from cutting to the finishing touches. The spec sheet prints them too.`;
    const li = (s) => `<li value="${s.n}"><b>${esc(s.title)}</b>` +
      [['Join', s.join], ['Notches', s.notches], ['Finish', s.finish]].filter((x) => x[1]).map(([k, v]) => `<p><span class="muted">${k}:</span> ${esc(v)}</p>`).join('') +
      (s.tips.length ? `<ul>${s.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '') + '</li>';
    $('sewList').innerHTML = o.phases.map((ph) => `<h4>${esc(ph.title)}</h4><ol>${ph.steps.map((n) => li(o.steps[n - 1])).join('')}</ol>`).join('');
  }

  // Build notes ("How did it turn out?"): saved with the design, a moment after typing stops.
  let notesTimer = null;
  ['worked', 'change'].forEach((k) => $('bn-' + k).addEventListener('input', (e) => {
    if (!ST.current) return;
    ST.setBuildNotes(st(), { [k]: e.target.value });
    clearTimeout(notesTimer);
    notesTimer = setTimeout(() => { persist(); $('bnState').textContent = 'Saved.'; }, 300);
  }));

  function renderUnits() {
    const u = ST.settings.units;
    document.querySelectorAll('[data-units]').forEach((b) => b.classList.toggle('on', b.dataset.units === u));
    $('denom').value = String(ST.settings.denom);
    $('denom').hidden = u !== 'in';
  }

  // ---- Output panels ----
  function renderOutputs() {
    const p = st();
    if (document.activeElement !== $('designName')) $('designName').value = p.name;
    document.title = (p.name || 'Untitled') + ' · Seam Allowance';
    $('designHeading').textContent = p.name || 'Untitled';
    if (result.error) {
      $('warnings').innerHTML = `<div class="warn">${esc(result.error)}</div>`;
      return;
    }
    // Garments show a flat sketch; bags a 3D preview (the old isometric mockup if a style gives no 3D shape).
    const flat = result.mockup && result.mockup.type === 'flat';
    $('mockup').classList.toggle('flat', !!flat);
    $('mockup').setAttribute('aria-label', flat ? 'Flat sketch' : '3D preview');
    if (flat) { BD.view3d.clear(); $('mockup').innerHTML = BD.flats.render(result.mockup); }
    else if (!BD.view3d.show(result, R.mockupView(result.mockup))) $('mockup').classList.add('flat');
    $('stats').innerHTML = stats();
    // Seam-maths warnings, then the design know-how ones (BD.know, KEV-404): problem and what to change.
    let know = [];
    try { if (BD.know && (p.category || 'bags') === 'bags') know = BD.know.warnings(p, BD.store.maker()); } catch (e) { console.error(e); }
    $('warnings').innerHTML = result.warnings.map((w) => `<div class="warn">${esc(w)}</div>`).join('') +
      know.map((w) => `<div class="warn">${esc(w.problem)} <b>${esc(w.fix)}</b></div>`).join('');
    // The legend names only the marks this design has.
    const kinds = { drill: false, pleat: false, snip: false };
    result.pieces.forEach((pc) => pc.marks.forEach((m) => { if (m.type === 'drill') kinds.drill = true; else if (m.type === 'pleat') kinds.pleat = true; else if (m.style === 'snip') kinds.snip = true; }));
    document.querySelectorAll('[data-lg]').forEach((el) => { el.hidden = !kinds[el.dataset.lg]; });
    if (tab === 'pattern') renderPattern();
    if (tab === 'cutlist') renderCutlist();
    if (tab === 'fabric') renderFabric();
  }

  // A fabric's label with the Library fabric behind it, when it has one ("Contrast (X-Pac VX21)").
  const named = (r, k) => { const x = (r.fabrics || {})[k]; return !x ? k : x.name ? `${x.label} (${x.name})` : x.label; };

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
      cards.push([`${L.label} fabric`, U.fmtYardage(L.buy, p.units), `${named(r, k)} fabric: buy ${U.fmtYardage(L.buy, p.units)} of ${f(L.width)} wide`]);
    }
    return cards.map(([k, v, s, cls]) => `<span class="stat${cls ? ' ' + cls : ''}" title="${esc(s)}"><span class="k">${esc(k)}</span> <b class="v">${esc(v)}</b></span>`).join('');
  }

  function renderPattern() {
    if (!result || result.error) return;
    const pieces = BD.output.pieces(result, st()), id = BD.handles.selectedId();
    // A selected piece the design no longer has (after a type change, say) closes the inspector.
    if (id && !pieces.some((pc) => pc.id === id)) BD.handles.select(null, true);
    const v = BD.handles.view();
    $('pattern').innerHTML = R.patternView(Object.assign({}, result, { pieces }), st().units, st().denom, zoom, v);
    // Fit fills the canvas from the top-left, leaving the preview's corner free.
    if (!zoom) $('pattern').querySelector('svg').setAttribute('preserveAspectRatio', 'xMinYMin meet');
    BD.handles.after(v);
    BD.view3d.mark(BD.handles.selectedId());
    renderInspector(pieces);
  }

  // ---- Piece inspector: click a piece on the canvas; the background, Escape or × closes it ----
  // Which settings shape each piece comes from BD.inspect.probe, run in slices
  // once the design has settled and kept until it changes again.
  let probe = null, probeKey = null, probeTimer = 0, shaped = null, viaKeys = false;
  function renderInspector(pieces) {
    const el = $('inspector'), id = BD.handles.selectedId();
    const pc = id ? pieces.find((x) => x.id === id) : null;
    const opening = el.hidden && !!pc;
    el.hidden = !pc;
    if (!pc) return;
    const key = BD.inspect.stateKey(st());
    if (key !== probeKey) {
      probeKey = key; probe = null;
      clearTimeout(probeTimer);
      probeTimer = setTimeout(runProbe, shaped ? 300 : 0);   // edits settle first; a first look starts now
    } else if (!probeTimer && !(probe && probe.done)) probeTimer = setTimeout(runProbe, 0);
    const info = BD.inspect.facts(pc, result);
    BD.ui.inspector(el, info, shaped ? shaped[info.source] || null : null, st());
    // Stacked (narrow) layout: the panel opens below the canvas, so bring it into view.
    if (opening && matchMedia('(max-width: 860px)').matches) el.scrollIntoView({ block: 'nearest' });
    if (opening && viaKeys) el.querySelector('h2').focus({ preventScroll: true });
    viaKeys = false;
  }
  function runProbe() {
    probeTimer = 0;
    if ($('inspector').hidden || tab !== 'pattern') return;   // carries on when the inspector shows again
    if (!probe) probe = BD.inspect.probe(st());
    const t = performance.now();
    while (performance.now() - t < 15 && probe.step()) { /* one engine build per step */ }
    if (!probe.done) { probeTimer = setTimeout(runProbe, 0); return; }
    shaped = Object.fromEntries(Object.keys(probe.byPiece).map((id) => [id, probe.of(id)]));
    renderPattern();
  }
  function closeInspector() {
    const id = BD.handles.selectedId();
    BD.handles.select(null);
    const g = id && [...$('pattern').querySelectorAll('.piece')].find((x) => x.dataset.id === id);
    if (g) g.focus();
  }
  // A setting in the inspector: open its step (and its sheet), then focus and flash the field.
  function jump(key) {
    const fd = BD.inspect.fields(st()).find((x) => x.key === key);
    if (!fd) return;
    BD.ui.showStep(st(), fd.step);
    renderPanels();
    if (fd.sheet) openSheet(fd.sheet);
    const box = fd.sheet ? $('sheetBody') : $('sidebar');
    const t = box.querySelector(`[data-key="${key}"]:checked`) || box.querySelector(`[data-key="${key}"]`);
    if (!t) { $('sidebar').querySelector('.stephead h2').focus(); return; }
    const sec = t.closest('details');
    if (sec && !sec.open) sec.open = true;
    t.focus({ preventScroll: true });
    t.scrollIntoView({ block: 'center' });
    const row = t.closest('.fld') || t.closest('.row');
    if (row) { row.classList.remove('flash'); void row.offsetWidth; row.classList.add('flash'); }
  }
  $('inspector').addEventListener('click', (e) => {
    const b = e.target.closest('[data-jump], [data-group], [data-iclose]');
    if (!b) return;
    if (b.dataset.jump) { jump(b.dataset.jump); return; }
    if (b.dataset.group) { BD.ui.showStep(st(), b.dataset.group); renderPanels(); $('sidebar').scrollTop = 0; $('sidebar').querySelector('.stephead h2').focus(); return; }
    closeInspector();
  });
  // Enter or Space on a piece selects it (BD.handles); the inspector then takes focus.
  $('pattern').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') viaKeys = true; });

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

  // ---- Fabric layout tab: automatic by default; drag, nudge or turn a piece to place it by hand (KEV-387) ----
  // Placements live in the design as placements[<fabric>] = { at: { <copy key>: { x, y, deg, w, h } }, directional }.
  let laySel = null, layNotice = {}, layDrag = null;
  const LY = BD.layout;
  const grid = () => (st().units === 'mm' ? 5 : 3.175);
  const layName = (ref) => ref.piece.name.replace(/^Lining — /, '') + (ref.piece.qty > 1 ? ` (${ref.n})` : '');
  const plural = (n, a, b) => (n === 1 ? a : b);

  function renderFabric() {
    const r = result, p = st();
    const block = (k, L) => {
      const sel = laySel && laySel.fab === k ? laySel.key : null;
      const saved = (p.placements || {})[k] || {};
      const how = L.manual ? `Manual layout: pieces placed by hand.`
        : `${p.allowRotate ? 'Pieces rotated to save fabric.' : 'Pieces kept on grain (lengthwise).'} Automatic layout: drag a piece to place it by hand.`;
      return `<div class="fabric-block" data-fabric="${esc(k)}"><h3>${esc(named(r, k))}: buy ${esc(U.fmtYardage(L.buy, p.units))}</h3>` +
        `<p class="note">Layout uses ${esc(f(L.length))}, plus ${p.waste}% extra. ${how}</p>` +
        `<div class="laybar"><button type="button" class="btn sm" data-lay="r90" ${sel ? '' : 'disabled'} title="Turn the selected piece 90° (R)">Turn 90°</button>` +
        `<button type="button" class="btn sm" data-lay="r180" ${sel ? '' : 'disabled'} title="Turn the selected piece 180° (Shift+R)">Turn 180°</button>` +
        `<label class="chk"><input type="checkbox" data-lay="dir"${saved.directional ? ' checked' : ''}> Directional fabric (nap or one-way print)</label>` +
        (L.manual ? `<button type="button" class="btn sm" data-lay="reset">Reset to automatic</button>` : '') + '</div>' +
        (layNotice[k] ? `<p class="note lay-notice" role="status">${esc(layNotice[k])}</p>` : '') +
        R.fabricView(L, p.units, L.label, { edit: true, selected: sel, id: k }) + '</div>';
    };
    const had = document.activeElement && document.activeElement.closest && document.activeElement.closest('#fabricView .lay-pc');
    $('fabricView').innerHTML = Object.keys(r.layouts).map((k) => block(k, r.layouts[k])).join('') +
      `<p class="note">Drag a piece to move it, or select it and use the arrow keys (Shift moves further). R turns it 90°, Shift+R 180°. ` +
      `Pieces snap to a ${esc(f(grid()))} grid and to the edges of their neighbours (hold Alt to place freely) and stay between the selvedges.</p>`;
    if (had && laySel) { const g = layGroup(laySel.fab, laySel.key); if (g) g.focus({ preventScroll: true }); }
  }
  const layGroup = (fab, key) => [...$('fabricView').querySelectorAll('.fabric-block')].filter((b) => b.dataset.fabric === fab)
    .map((b) => [...b.querySelectorAll('.lay-pc')].find((g) => g.dataset.k === key)).find(Boolean) || null;

  // Pieces changed under a manual layout: keep what still fits, re-pack the rest, and say so.
  function settleLayouts() {
    const p = st();
    if (!result || result.error || !p.placements) return;
    for (const k of Object.keys(p.placements)) {
      const L = result.layouts[k], saved = p.placements[k];
      if (!L || !L.manual) continue;
      const keys = new Set(L.placed.map((pl) => pl.ref.key));
      const stale = Object.keys(saved.at).some((x) => !keys.has(x));
      if (!L.repacked.length && !L.added.length && !stale) continue;
      LY.settle(saved, L);
      const msg = [];
      if (L.repacked.length) msg.push(`${L.repacked.map(layName).join(', ')} no longer fit${plural(L.repacked.length, 's', '')} where ${plural(L.repacked.length, 'it was', 'they were')} placed, so ${plural(L.repacked.length, 'it was', 'they were')} re-packed below.`);
      if (L.added.length) msg.push(`New: ${L.added.map(layName).join(', ')}, placed automatically below.`);
      if (msg.length) layNotice[k] = 'The pieces changed. ' + msg.join(' ');
    }
  }

  // The saved placements for fabric k, pinning the current layout first.
  function pinned(k) {
    const p = st();
    p.placements = p.placements || {};
    const saved = p.placements[k] = p.placements[k] || {};
    if (!saved.at || !Object.keys(saved.at).length) saved.at = LY.snapshot(result.layouts[k]);
    return saved;
  }
  const placedOf = (k, key) => result.layouts[k].placed.find((pl) => pl.ref.key === key);
  // Keep a copy between the selvedges and off the cut edge.
  function clampPl(L, pl) {
    pl.x = Math.min(Math.max(0, pl.x), Math.max(0, L.width - pl.w));
    pl.y = Math.max(0, pl.y);
    return pl;
  }
  function commit(k, pl) {
    const saved = pinned(k), { W, H } = LY.frame(pl.ref.piece), r2 = (v) => Math.round(v * 100) / 100;
    saved.at[pl.ref.key] = { x: r2(pl.x), y: r2(pl.y), deg: LY.degOf(pl), w: r2(W), h: r2(H) };
    delete layNotice[k];
    update(false);
  }
  function turnBy(k, key, by) {
    const pl0 = placedOf(k, key);
    if (!pl0) return;
    const { W, H } = LY.frame(pl0.ref.piece), deg = (LY.degOf(pl0) + by) % 360, sz = LY.turnedSize(deg, W, H);
    const cx = pl0.x + pl0.w / 2, cy = pl0.y + pl0.h / 2;
    commit(k, clampPl(result.layouts[k], { ref: pl0.ref, deg, rot: deg % 180 !== 0, w: sz.w, h: sz.h, x: cx - sz.w / 2, y: cy - sz.h / 2 }));
  }

  // Snap a dragged copy to the selvedges, the cut edge and its neighbours' edges (spaced by the cut gap), else to the grid.
  function snapPl(L, pl, tol) {
    const gap = st().cutGap || 0, xs = [0, L.width - pl.w], ys = [0];
    L.placed.forEach((o) => {
      if (o.ref.key === pl.ref.key) return;
      xs.push(o.x + o.w + gap, o.x - gap - pl.w, o.x, o.x + o.w - pl.w);
      ys.push(o.y + o.h + gap, o.y - gap - pl.h, o.y, o.y + o.h - pl.h);
    });
    const pick = (v, list) => { let best = null; list.forEach((c) => { if (Math.abs(c - v) <= tol && (best === null || Math.abs(c - v) < Math.abs(best - v))) best = c; }); return best; };
    const g = grid(), sx = pick(pl.x, xs), sy = pick(pl.y, ys);
    pl.x = sx !== null ? sx : Math.round(pl.x / g) * g;
    pl.y = sy !== null ? sy : Math.round(pl.y / g) * g;
    return clampPl(L, pl);
  }
  // Screen → fabric mm, through the layout group's transform (the view may be turned).
  const toFabric = (svgG, x, y) => { const m = svgG.getScreenCTM().inverse(); return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f }; };
  const mmPerPx = (svgG) => { const m = svgG.getScreenCTM(); return 1 / (Math.hypot(m.a, m.b) || 1); };

  function laySelect(k, key) {
    laySel = key ? { fab: k, key } : null;
    renderFabric();
    if (laySel) { const g = layGroup(k, key); if (g) g.focus({ preventScroll: true }); }
  }

  const fv = $('fabricView');
  fv.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('.lay-pc');
    if (!g || e.button) return;
    const k = g.closest('.fabric-block').dataset.fabric, key = g.dataset.k, L = result.layouts[k], pl0 = placedOf(k, key);
    if (!pl0) return;
    const fg = g.closest('.lay-fabric'), at = toFabric(fg, e.clientX, e.clientY);
    layDrag = { k, key, g, fg, L, start: at, pl0, pl: Object.assign({}, pl0), moved: false, id: e.pointerId };
    g.setPointerCapture(e.pointerId);
    g.classList.add('drag');
    e.preventDefault();
  });
  fv.addEventListener('pointermove', (e) => {
    const d = layDrag;
    if (!d || e.pointerId !== d.id) return;
    const at = toFabric(d.fg, e.clientX, e.clientY);
    const dx = at.x - d.start.x, dy = at.y - d.start.y;
    if (!d.moved && Math.hypot(dx, dy) < 3 * mmPerPx(d.fg)) return;
    d.moved = true;
    d.pl = Object.assign({}, d.pl0, { x: d.pl0.x + dx, y: d.pl0.y + dy });
    if (e.altKey) clampPl(d.L, d.pl); else snapPl(d.L, d.pl, 8 * mmPerPx(d.fg));
    d.g.setAttribute('transform', LY.svgTransform(d.pl));
    const t = d.g.ownerSVGElement.querySelector(`.lay-labels [data-for="${CSS.escape(d.key)}"]`);
    if (t) t.style.display = 'none';
  });
  const endDrag = (e) => {
    const d = layDrag;
    if (!d || e.pointerId !== d.id) return;
    layDrag = null;
    laySel = { fab: d.k, key: d.key };
    if (d.moved) commit(d.k, d.pl); else laySelect(d.k, d.key);
    const g = layGroup(d.k, d.key);
    if (g) g.focus({ preventScroll: true });
  };
  fv.addEventListener('pointerup', endDrag);
  fv.addEventListener('pointercancel', (e) => { if (layDrag && e.pointerId === layDrag.id) { layDrag = null; renderFabric(); } });
  fv.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-lay]');
    if (b) {
      const k = b.closest('.fabric-block').dataset.fabric;
      if (b.dataset.lay === 'reset') {
        const saved = st().placements[k];
        delete saved.at;
        if (!saved.directional) delete st().placements[k];
        if (!Object.keys(st().placements).length) delete st().placements;
        delete layNotice[k];
        laySel = null;
        update(false);
      } else if (laySel && laySel.fab === k) turnBy(k, laySel.key, b.dataset.lay === 'r90' ? 90 : 180);
      return;
    }
    // A click on the bolt (not a piece) clears the selection.
    if (laySel && e.target.closest('svg.fabric') && !e.target.closest('.lay-pc')) laySelect(null);
  });
  fv.addEventListener('change', (e) => {
    const c = e.target.closest('input[data-lay="dir"]');
    if (!c) return;
    const p = st(), k = c.closest('.fabric-block').dataset.fabric;
    p.placements = p.placements || {};
    const saved = p.placements[k] = p.placements[k] || {};
    if (c.checked) saved.directional = true; else delete saved.directional;
    if (!saved.directional && !(saved.at && Object.keys(saved.at).length)) delete p.placements[k];
    if (!Object.keys(p.placements).length) delete p.placements;
    update(false);
  });
  fv.addEventListener('focusin', (e) => {
    const g = e.target.closest('.lay-pc');
    if (!g || layDrag) return;
    const k = g.closest('.fabric-block').dataset.fabric;
    if (!laySel || laySel.fab !== k || laySel.key !== g.dataset.k) laySelect(k, g.dataset.k);
  });
  fv.addEventListener('keydown', (e) => {
    const g = e.target.closest('.lay-pc');
    if (!g) return;
    const k = g.closest('.fabric-block').dataset.fabric, key = g.dataset.k, pl0 = placedOf(k, key);
    if (!pl0) return;
    const step = e.shiftKey ? (st().units === 'mm' ? 25 : 25.4) : grid();
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (dir) {
      // Arrows move the piece on screen; the layout may be drawn turned, so map through its transform.
      const m = g.closest('.lay-fabric').getScreenCTM().inverse();
      const vx = m.a * dir[0] + m.c * dir[1], vy = m.b * dir[0] + m.d * dir[1], n = Math.hypot(vx, vy) || 1;
      commit(k, clampPl(result.layouts[k], Object.assign({}, pl0, { x: pl0.x + Math.round(vx / n) * step, y: pl0.y + Math.round(vy / n) * step })));
      e.preventDefault();
    } else if (e.key === 'r' || e.key === 'R') { turnBy(k, key, e.shiftKey ? 180 : 90); e.preventDefault(); }
    else if (e.key === 'Escape') { laySelect(null); g.blur(); e.preventDefault(); }
  });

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

  // ---- Make panel: from the header, the rail or the last step's Next ----
  function openMake() {
    if (!ST.current || $('make').open) return;
    closeMenus();
    if ($('sheet').open) $('sheet').close();
    makeNotes();
    $('make').showModal();
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-make]')) openMake(); });
  $('make').addEventListener('click', (e) => { if (e.target === $('make') || e.target.closest('[data-close]')) $('make').close(); });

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
  // Escape closes an open menu, else the piece inspector (dialogs and the projector handle their own).
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = document.querySelector('[data-menu][aria-expanded="true"]');
    if (open) { closeMenus(); open.focus(); return; }
    if (ST.current && BD.handles.selectedId() && !document.querySelector('dialog[open], .projector')) closeInspector();
  });
  document.querySelectorAll('.menu .mi').forEach((b) => b.addEventListener('click', () => closeMenus()));

  // ---- Events ----
  // A new step: repaint the rail and sidebar, and start the sidebar at the top.
  // Next is repainted away, so focus moves to the new step's heading.
  const step = () => {
    renderPanels();
    $('sidebar').scrollTop = 0;
    if (document.activeElement === document.body) $('sidebar').querySelector('.stephead h2').focus();
  };
  const formHandlers = { get: st, changed: update, style: changeStyle, sheet: openSheet, person: pickPerson, step };
  ['rail', 'sidebar', 'sheetBody', 'makeFields', 'layoutFields'].forEach((id) => BD.ui.bind($(id), formHandlers));
  BD.view3d.attach($('mockup'), { select: (id) => BD.handles.select(id) });
  BD.handles.attach({ el: $('pattern'), bar: $('editbar'), get: st, result: () => result, recompute, render: renderPattern, fmt: f });

  // Units are an app setting; the open design follows them.
  function setUnits(o) {
    ST.setSettings(o);
    renderUnits();
    if (!ST.current) { BD.home.render(); return; }
    Object.assign(st(), o);
    update(true);
  }
  document.querySelectorAll('[data-units]').forEach((b) => b.addEventListener('click', () => setUnits({ units: b.dataset.units })));
  $('denom').addEventListener('change', (e) => setUnits({ denom: Number(e.target.value) }));
  $('btnPreview').addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(on));
    $('mockup').hidden = !on;
  });
  $('designName').addEventListener('input', (e) => { st().name = e.target.value; persist(); });

  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.tab;
    document.querySelectorAll('[data-tab]').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', String(x === b)); });
    ['pattern', 'cutlist', 'fabric'].forEach((t) => { $('tab-' + t).hidden = t !== tab; });
    renderOutputs();
  }));
  // Left/Right (and Home/End) move between the tabs.
  document.querySelector('.tabs').addEventListener('keydown', (e) => {
    const all = [...document.querySelectorAll('[data-tab]')], i = all.indexOf(e.target);
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: all.length - 1 }[e.key];
    if (i < 0 || to == null) return;
    e.preventDefault();
    const b = all[(to + all.length) % all.length];
    b.focus();
    b.click();
  });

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
    a.hidden = true;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const slug = () => (st().name || 'design').trim().replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'design';

  // Save as file: the old file shape, carrying copies of the library items the design uses.
  $('btnSave').addEventListener('click', () => {
    download(new Blob([JSON.stringify({ app: 'bag-designer', version: 1, design: ST.exportDesign(st()) }, null, 2)], { type: 'application/json' }), slug() + '.json');
  });
  // Opening a file adds it as a new design; its fabrics, fit and person join the Library.
  document.querySelectorAll('[data-open-file]').forEach((b) => b.addEventListener('click', () => $('fileOpen').click()));
  $('fileOpen').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    file.text().then((txt) => {
      const data = JSON.parse(txt), d = data && (data.design || data);
      if (!d || typeof d !== 'object' || !('category' in d || 'ap' in d || 'style' in d)) throw new Error('not a design');
      go('design/' + ST.importFile(d));
    }).catch(() => alert('That file is not a Seam Allowance design.'));
    e.target.value = '';
  });
  $('btnDuplicate').addEventListener('click', () => { persist(); go('design/' + ST.duplicate(ST.current)); });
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
  // The projector covers the page, so the Make panel (a modal on top of everything) closes first.
  $('btnProjector').addEventListener('click', () => { $('make').close(); BD.projector.open({ get: st, result: () => result }); });

  // ---- Views ----
  const go = (route) => { location.hash = '#/' + route; };
  function openDesign(id) {
    ST.current = id;
    BD.state = ST.attach(ST.load(id));
    Object.assign(st(), { units: ST.settings.units, denom: ST.settings.denom });
    zoom = null;
    BD.handles.select(null, true);
    BD.view3d.reset();
    shaped = null; probeKey = null;
    laySel = null; layNotice = {};
    document.body.dataset.view = 'design';
    if ($('sheet').open) $('sheet').close();
    renderPanels();
    compute();
  }
  function route() {
    const [, page, arg] = location.hash.match(/^#\/?([^/]*)\/?(.*)$/) || [];
    closeMenus();
    if ($('make').open) $('make').close();
    if (page === 'design' && ST.load(arg)) { openDesign(arg); return; }
    if (ST.current) persist();
    ST.current = null;
    const view = ['maker', 'people', 'fabrics', 'fits'].includes(page) ? page : 'home';
    document.body.dataset.view = view === 'home' ? 'home' : 'library';
    document.title = 'Seam Allowance';
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === view));
    renderUnits();
    BD.home.render(view, decodeURIComponent(arg || ''));
    if (page === 'import') BD.handoffUI.openLink(arg);
  }
  BD.home.attach($('hub'), { go, units: setUnits });
  window.addEventListener('hashchange', route);
  saveWarning(false);
  route();
})();
