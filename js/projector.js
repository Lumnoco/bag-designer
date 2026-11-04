// Projector mode: full-screen, high-contrast, 1:1 pattern for projecting
// onto the cutting mat. Calibrate once per projector setup by measuring a
// projected square; the scale (screen px per mm) is stored in this browser.
// Shows one fabric's cutting layout (folds opened, pair copies mirrored) or
// a single piece. Pan by dragging or with the arrow keys; M mirrors, R
// rotates 90°, G grid, L labels, [ ] fine-tune the scale, H hides the bar.
window.BD = window.BD || {};

BD.projector = (function () {
  const KEY = 'bagDesigner.projector';
  const THEMES = [['dark', 'White on black'], ['yellow', 'Yellow on black'], ['light', 'Black on white']];
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  let o = null, el = null, svg = null, cfg = null, v = null, keyH = null, dragPan = null, back = null;

  function loadCfg() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* ignore */ }
    return Object.assign({ pxPerMm: 96 / 25.4, calibrated: false, line: 2, theme: 'dark' }, c);
  }
  function saveCfg() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* ignore */ } }

  // ---- Content in mm, before the view transform ----
  const T = (fn) => (q) => (q.t === 'poly' ? Object.assign({}, q, { pts: q.pts.map(fn) }) : Object.assign({}, q, fn({ x: q.x, y: q.y })));
  const primsOf = (pc) => BD.render.prims(pc, o.get().units, o.get().denom, labels());
  const labels = () => (o.result().fabrics ? Object.fromEntries(Object.entries(o.result().fabrics).map(([k, x]) => [k, x.label])) : null);

  function sources() {
    const r = o.result();
    const out = Object.keys(r.layouts || {}).map((id) => [`layout:${id}`, `Layout — ${r.layouts[id].label}`]);
    r.pieces.forEach((pc, i) => { if (pc.primary !== false) out.push([`piece:${i}`, `Piece — ${pc.name}`]); });
    return out;
  }

  function content() {
    const r = o.result(), [kind, id] = v.source.split(':');
    const items = [];
    if (kind === 'layout' && r.layouts[id]) {
      const L = r.layouts[id];
      L.placed.forEach((pl) => {
        const pc = pl.ref.piece;
        const W = pc.fold ? pc.w * 2 : pc.w;
        const flip = pc.pair && pl.ref.n % 2 === 0;
        const rot = pl.rot ? (q) => ({ x: q.y, y: W - q.x }) : (q) => q;
        const place = (fn) => primsOf(pc).forEach((q) => items.push(T((p) => { const a = rot(fn(p)); return { x: a.x + pl.x, y: a.y + pl.y }; })(q)));
        if (pc.fold) { place((p) => ({ x: pc.w + p.x, y: p.y })); place((p) => ({ x: pc.w - p.x, y: p.y })); }
        else place(flip ? (p) => ({ x: pc.w - p.x, y: p.y }) : (p) => p);
      });
      const len = Math.max(L.length, 50);
      items.push({ t: 'poly', cls: 'pj-edge', pts: [{ x: 0, y: 0 }, { x: 0, y: len }] }, { t: 'poly', cls: 'pj-edge', pts: [{ x: L.width, y: 0 }, { x: L.width, y: len }] },
        { t: 'poly', cls: 'pj-edge', pts: [{ x: 0, y: 0 }, { x: L.width, y: 0 }] });
      items.push({ t: 'text', cls: 'label', x: 4, y: -6, s: `${L.label} — selvedge`, size: 8 }, { t: 'text', cls: 'label', x: L.width - 4, y: -6, s: 'selvedge', size: 8, anchor: 'end' });
    } else {
      let pc = r.pieces[+id];
      if (!pc) return { items: [], box: { x: 0, y: 0, w: 100, h: 100 } };
      if (pc.fold) pc = BD.output.unfold(pc) || pc;
      primsOf(pc).forEach((q) => items.push(q));
    }
    const pts = items.flatMap((q) => (q.t === 'poly' ? q.pts : [{ x: q.x, y: q.y }]));
    const b = BD.geom.bbox(pts);
    return { items, box: b };
  }

  // View transform (rotate 90° steps + mirror) applied to points so text stays readable.
  function viewFn(box) {
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    return (p) => {
      let x = p.x - cx, y = p.y - cy;
      if (v.mirror) x = -x;
      for (let i = 0; i < v.rot; i++) { const t = x; x = -y; y = t; }
      return { x, y };
    };
  }

  function render() {
    if (!el) return;
    const C = content(), fn = viewFn(C.box), s = cfg.pxPerMm;
    const W = el.clientWidth, H = el.clientHeight;
    const pts = (list) => list.map(fn).map((p) => p.x.toFixed(2) + ',' + p.y.toFixed(2)).join(' ');
    const lw = `stroke-width:${cfg.line}px`;
    const parts = [];
    if (v.grid) {
      const step = o.get().units === 'mm' ? 100 : 101.6, g = [];
      const bb = C.box, pad = 200;
      for (let x = Math.floor((bb.x - pad) / step) * step; x <= bb.x + bb.w + pad; x += step) g.push(`<polyline class="pj-grid" points="${pts([{ x, y: bb.y - pad }, { x, y: bb.y + bb.h + pad }])}"/>`);
      for (let y = Math.floor((bb.y - pad) / step) * step; y <= bb.y + bb.h + pad; y += step) g.push(`<polyline class="pj-grid" points="${pts([{ x: bb.x - pad, y }, { x: bb.x + bb.w + pad, y }])}"/>`);
      parts.push(g.join(''));
    }
    C.items.forEach((q) => {
      if (q.t === 'poly') {
        const cls = q.cls.split(' ')[0];
        parts.push(`<${q.closed ? 'polygon' : 'polyline'} class="pj-${cls}" style="${lw}" points="${pts(q.pts)}"/>`);
      } else if (v.labels) {
        const p = fn({ x: q.x, y: q.y });
        const ang = (v.mirror ? -(q.angle || 0) : (q.angle || 0)) + v.rot * 90;
        parts.push(`<text class="pj-text${q.bold ? ' b' : ''}" x="${p.x.toFixed(2)}" y="${p.y.toFixed(2)}" font-size="${q.size.toFixed(2)}" text-anchor="${q.anchor || 'start'}"${ang ? ` transform="rotate(${ang} ${p.x.toFixed(2)} ${p.y.toFixed(2)})"` : ''}>${esc(q.s)}</text>`);
      }
    });
    let calib = '';
    if (v.calib) {
      const side = o.get().units === 'mm' ? 100 : 101.6, h = side / 2;
      calib = `<g transform="translate(${W / 2},${H / 2}) scale(${s})"><rect class="pj-calib" x="${-h}" y="${-h}" width="${side}" height="${side}" style="${lw}"/>` +
        `<text class="pj-text b" x="0" y="4" font-size="9" text-anchor="middle">${o.get().units === 'mm' ? '100 mm' : '4 in'}</text></g>`;
    }
    svg.innerHTML = `<g transform="translate(${W / 2 + v.panX},${H / 2 + v.panY}) scale(${s})">${parts.join('')}</g>${calib}`;
    svg.setAttribute('width', W); svg.setAttribute('height', H);
    el.dataset.theme = cfg.theme;
    bar();
  }

  function bar() {
    const b = el.querySelector('.pj-bar');
    b.hidden = !!v.hideBar;
    const opts = sources().map(([k, l]) => `<option value="${esc(k)}"${k === v.source ? ' selected' : ''}>${esc(l)}</option>`).join('');
    const th = THEMES.map(([k, l]) => `<option value="${k}"${k === cfg.theme ? ' selected' : ''}>${l}</option>`).join('');
    const unit = o.get().units === 'mm' ? 'mm' : 'in';
    b.innerHTML = `<select data-pj="source" aria-label="Show">${opts}</select>` +
      `<button type="button" data-pj="mirror" class="${v.mirror ? 'on' : ''}" title="Mirror (M)">Mirror</button>` +
      `<button type="button" data-pj="rot" title="Rotate 90° (R)">Rotate ${v.rot * 90}°</button>` +
      `<button type="button" data-pj="grid" class="${v.grid ? 'on' : ''}" title="Grid (G)">Grid</button>` +
      `<button type="button" data-pj="labels" class="${v.labels ? 'on' : ''}" title="Labels (L)">Labels</button>` +
      `<span class="pj-grp">Line <button type="button" data-pj="thin" aria-label="Thinner lines">−</button><b>${cfg.line}px</b><button type="button" data-pj="thick" aria-label="Thicker lines">+</button></span>` +
      `<select data-pj="theme" aria-label="Colours">${th}</select>` +
      `<button type="button" data-pj="centre" title="Centre the pattern">Centre</button>` +
      `<button type="button" data-pj="calib" class="${v.calib ? 'on' : ''}" title="Calibrate scale (K)">Calibrate</button>` +
      `<button type="button" data-pj="hide" title="Hide this bar (H)">Hide</button>` +
      `<button type="button" data-pj="close" title="Close (Esc)">Close</button>` +
      (v.calib ? `<div class="pj-cal">Measure the projected square on the mat. It measures <input type="text" data-pj="measured" inputmode="decimal" placeholder="${unit === 'mm' ? '100' : '4'}" aria-label="Measured side (${unit})"> ${unit} <button type="button" data-pj="apply">Set scale</button> <button type="button" data-pj="reset">Reset</button>` +
        ` <span>${cfg.pxPerMm.toFixed(3)} px/mm${cfg.calibrated ? ' (calibrated)' : ' (not calibrated)'}; [ ] fine-tune</span></div>` : '') +
      `<div class="pj-help">${cfg.calibrated ? '' : 'Not calibrated yet — press Calibrate first. '}Drag or arrow keys to pan (Shift = faster).</div>`;
  }

  function act(name, target) {
    if (name === 'close') return close();
    if (name === 'mirror') v.mirror = !v.mirror;
    if (name === 'rot') v.rot = (v.rot + 1) % 4;
    if (name === 'grid') v.grid = !v.grid;
    if (name === 'labels') v.labels = !v.labels;
    if (name === 'thin') cfg.line = Math.max(0.5, cfg.line - 0.5);
    if (name === 'thick') cfg.line = Math.min(8, cfg.line + 0.5);
    if (name === 'centre') { v.panX = 0; v.panY = 0; }
    if (name === 'calib') v.calib = !v.calib;
    if (name === 'hide') v.hideBar = !v.hideBar;
    if (name === 'reset') { cfg.pxPerMm = 96 / 25.4; cfg.calibrated = false; }
    if (name === 'apply') {
      const inp = el.querySelector('[data-pj="measured"]');
      const mm = BD.units.parse(inp.value, o.get().units);
      const side = o.get().units === 'mm' ? 100 : 101.6;
      if (!(mm > 0)) { inp.focus(); return; }
      cfg.pxPerMm *= side / mm; cfg.calibrated = true;
    }
    if (name === 'source') { v.source = target.value; v.panX = 0; v.panY = 0; }
    if (name === 'theme') cfg.theme = target.value;
    saveCfg();
    render();
  }

  function onKey(e) {
    if (e.target && e.target.tagName === 'INPUT') { if (e.key === 'Enter') act('apply'); if (e.key !== 'Escape') return; }
    // A focused menu keeps its arrow keys and type-ahead; Escape still closes.
    if (e.target && e.target.tagName === 'SELECT' && e.key !== 'Escape') return;
    const k = e.key.toLowerCase();
    const step = (e.shiftKey ? 100 : 10) * cfg.pxPerMm;
    const pan = { arrowleft: [step, 0], arrowright: [-step, 0], arrowup: [0, step], arrowdown: [0, -step] }[k];
    if (pan) { v.panX += pan[0]; v.panY += pan[1]; render(); e.preventDefault(); return; }
    const map = { escape: 'close', m: 'mirror', r: 'rot', g: 'grid', l: 'labels', h: 'hide', k: 'calib' };
    if (map[k]) { e.preventDefault(); act(map[k]); return; }
    if (k === '[' || k === ']') { cfg.pxPerMm *= k === ']' ? 1.0025 : 1 / 1.0025; cfg.calibrated = true; saveCfg(); render(); }
  }

  // opts: { get: () => state, result: () => result }
  function open(opts) {
    o = opts;
    const r = o.result();
    if (!r || r.error) return;
    cfg = loadCfg();
    const first = sources()[0];
    v = { source: first ? first[0] : 'piece:0', panX: 0, panY: 0, rot: 0, mirror: false, grid: false, labels: true, calib: !cfg.calibrated, hideBar: false };
    el = document.createElement('div');
    el.className = 'projector';
    // A full-screen modal: focus moves in, and back to where it was on close.
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Projector');
    el.tabIndex = -1;
    back = document.activeElement;
    el.innerHTML = '<svg class="pj-svg" xmlns="http://www.w3.org/2000/svg"></svg><div class="pj-bar"></div>';
    document.body.appendChild(el);
    svg = el.querySelector('svg');
    el.addEventListener('click', (e) => { const b = e.target.closest('button[data-pj]'); if (b) act(b.dataset.pj, b); });
    el.addEventListener('change', (e) => { const s = e.target.closest('select[data-pj]'); if (s) act(s.dataset.pj, s); });
    svg.addEventListener('pointerdown', (e) => { dragPan = { x: e.clientX - v.panX, y: e.clientY - v.panY }; svg.setPointerCapture(e.pointerId); });
    svg.addEventListener('pointermove', (e) => { if (!dragPan) return; v.panX = e.clientX - dragPan.x; v.panY = e.clientY - dragPan.y; render(); });
    svg.addEventListener('pointerup', () => { dragPan = null; });
    svg.addEventListener('pointercancel', () => { dragPan = null; });
    svg.addEventListener('dblclick', () => { v.hideBar = !v.hideBar; render(); });
    keyH = onKey;
    document.addEventListener('keydown', keyH);
    window.addEventListener('resize', render);
    // Safari before 16.4 has only the prefixed call; iPhone has neither (it stays an overlay).
    const full = el.requestFullscreen || el.webkitRequestFullscreen;
    if (full) Promise.resolve(full.call(el)).catch(() => { /* stays as an overlay */ });
    render();
    el.focus();
  }

  function close() {
    if (!el) return;
    document.removeEventListener('keydown', keyH);
    window.removeEventListener('resize', render);
    if (document.fullscreenElement === el && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    else if (document.webkitFullscreenElement === el && document.webkitExitFullscreen) document.webkitExitFullscreen();
    el.remove();
    el = null;
    if (back && back.isConnected) back.focus();
    back = null;
  }

  return { open, close };
})();
