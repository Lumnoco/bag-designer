// App glue: state, persistence, output panels, header actions.
(function () {
  const S = BD.schema, U = BD.units, R = BD.render;
  const KEY = 'bagDesigner.v1';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function fresh() { return Object.assign(clone(S.DEFAULTS), { _cache: {} }); }
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (saved && typeof saved === 'object') return Object.assign(fresh(), saved);
    } catch (e) { /* storage unavailable */ }
    return fresh();
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(BD.state)); } catch (e) { /* ignore */ } }

  BD.state = load();
  let result = null, zoom = null, tab = 'pattern', sidebarTimer = null;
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
    if (rerenderSidebar) {
      clearTimeout(sidebarTimer);
      // Defer so focus has moved to the next field before we rebuild the form.
      sidebarTimer = setTimeout(() => BD.ui.render($('sidebar'), st()), 0);
    }
    try { result = BD.engine.compute(st()); } catch (e) { console.error(e); result = { error: 'Could not build this design: ' + e.message }; }
    renderOutputs();
    persist();
  }

  // ---- Output panels ----
  function renderOutputs() {
    const p = st();
    document.querySelectorAll('[data-units]').forEach((b) => b.classList.toggle('on', b.dataset.units === p.units));
    if (document.activeElement !== $('designName')) $('designName').value = p.name;
    if (result.error) {
      $('warnings').innerHTML = `<div class="warn">${esc(result.error)}</div>`;
      return;
    }
    $('mockup').innerHTML = R.mockupView(result.mockup);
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
    cards.push(['Pattern pieces', `${r.pieces.length}`, `${total} to cut`]);
    const zips = r.hardware.filter((h) => /coil zipper/.test(h.item));
    if (zips.length) cards.push(['Zipper coil', fl(zips.reduce((t, h) => t + h.length * h.qty, 0)), zips.length > 1 ? `${zips.length} zippers` : zips[0].item.split(' — ')[0]]);
    if (r.binding) cards.push(['Binding tape', fl(r.binding), f(p.bindTape) + ' tape']);
    const web = r.hardware.filter((h) => /^Webbing/.test(h.item));
    if (web.length) cards.push(['Webbing', fl(web.reduce((t, h) => t + h.length * h.qty, 0)), f(p.webWidth) + ' wide']);
    cards.push(['Shell fabric', U.fmtYardage(r.layouts.shell.buy, p.units), `of ${f(p.fabricWidth)} wide`]);
    if (r.layouts.lining) cards.push(['Lining fabric', U.fmtYardage(r.layouts.lining.buy, p.units), `of ${f(p.liningWidth)} wide`]);
    return cards.map(([k, v, s]) => `<div class="stat"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div><div class="s">${esc(s)}</div></div>`).join('');
  }

  function renderPattern() {
    $('pattern').innerHTML = R.patternView(result, st().units, st().denom, zoom);
  }

  function table(head, rows) {
    return `<div class="tbl-wrap"><table class="tbl"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }

  function renderCutlist() {
    const r = result;
    const specs = `<h3>Specifications</h3><dl class="specs">${r.specs.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
    const pieces = table(['Piece', 'Qty', 'Material', 'Cut size (W × H)', 'Finished', 'Notes'], r.pieces.map((pc) =>
      `<tr><td>${esc(pc.name)}</td><td class="num">${pc.qty}</td><td><span class="pill ${pc.material}">${pc.material}</span></td>` +
      `<td class="num">${f(pc.w)} × ${f(pc.h)}${pc.isRect ? '' : ' <span class="pill">shaped</span>'}</td><td class="num">${f(pc.finW)} × ${f(pc.finH)}</td><td class="note">${esc(pc.note)}</td></tr>`));
    const hw = table(['Item', 'Qty', 'Cut length', 'Notes'], r.hardware.map((h) =>
      `<tr><td>${esc(h.item)}</td><td class="num">${h.qty}</td><td class="num">${h.length ? fl(h.length) : ''}</td><td class="note">${esc(h.note || '')}</td></tr>`));
    const seams = table(['Seam', 'Count', 'Length', 'Finish'], r.seams.map((s) =>
      `<tr><td>${esc(s.name)}</td><td class="num">${s.count}</td><td class="num">${f(s.length)}</td><td>${s.bound ? '<span class="pill">bound</span>' : ''}</td></tr>`));
    $('tab-cutlist').innerHTML = specs + '<h3>Cut list</h3>' + pieces + '<h3>Hardware &amp; notions</h3>' + hw + '<h3>Seams</h3>' + seams;
  }

  function renderFabric() {
    const r = result, p = st();
    const block = (k, L) => `<div class="fabric-block"><h3>${k === 'shell' ? 'Shell' : 'Lining'}: buy ${esc(U.fmtYardage(L.buy, p.units))}</h3>` +
      `<p class="note">Layout uses ${esc(f(L.length))}, plus ${p.waste}% extra. ${p.allowRotate ? 'Pieces rotated to save fabric.' : 'Pieces kept on grain (lengthwise).'}</p>` +
      R.fabricView(L, p.units, k === 'shell' ? 'Shell' : 'Lining') + '</div>';
    $('tab-fabric').innerHTML = Object.keys(r.layouts).map((k) => block(k, r.layouts[k])).join('');
  }

  // ---- Events ----
  BD.ui.bind($('sidebar'), { get: st, changed: update, style: changeStyle });

  document.querySelectorAll('[data-units]').forEach((b) => b.addEventListener('click', () => { st().units = b.dataset.units; update(true); }));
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
      const vbW = svg.viewBox.baseVal.width;
      const cur = zoom || svg.getBoundingClientRect().width / vbW;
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
  const slug = () => (st().name || 'bag').trim().replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'bag';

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
      BD.state = Object.assign(fresh(), data.design || data);
      zoom = null;
      update(true);
    }).catch(() => alert('That file is not a Bag Designer design.'));
    e.target.value = '';
  });
  $('btnNew').addEventListener('click', () => {
    if (!confirm('Start a new design? Unsaved changes to the current one will be lost.')) return;
    const units = st().units;
    BD.state = Object.assign(fresh(), { units });
    zoom = null;
    update(true);
  });
  $('btnPdf').addEventListener('click', () => {
    if (!result || result.error) return;
    try { download(BD.pdfExport(result, st()), slug() + '-pattern.pdf'); }
    catch (e) { console.error(e); alert('PDF export failed: ' + e.message); }
  });

  BD.ui.render($('sidebar'), st());
  update(false);
})();
