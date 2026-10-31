// Curve handles in the pattern view: click a piece to select it (the piece
// inspector shows it) and, on a front, back or sleeve, to show the Bézier
// control points of its curves; drag one to reshape the curve. Edits are
// stored as offsets from the parametric position (state.ap.handles[id] =
// {dx, dy}, drafting mm) so they survive measurement changes. The design
// recomputes on every animation frame while dragging, so the seam checks
// in the edit bar update live.
window.BD = window.BD || {};

BD.handles = (function () {
  let o = null;          // { el, bar, get, result, recompute, render, fmt }
  let sel = null, active = null, drag = null, raf = 0;
  let layout = null, hold = null;   // keep the layout (and a pinned piece) after a drag

  const st = () => o.get();
  const edits = () => st().ap.handles || (st().ap.handles = {});
  const selected = () => {
    const r = o.result();
    return sel && r && r.pieces ? r.pieces.find((pc) => pc.id === sel && pc.primary !== false) : null;
  };
  const handleOf = (id) => { const pc = selected(); return pc && (pc.handles || []).find((h) => h.id === id); };

  // View options for BD.render.patternView.
  function view() { return { selected: sel, keep: hold ? layout : null, pin: hold }; }
  // The selected piece's id, and selecting one (null clears; quiet skips the re-render).
  const selectedId = () => sel;
  function select(id, quiet) {
    if (id === sel) return;
    sel = id; active = null; hold = null;
    if (!quiet) o.render();
  }
  // Something other than a handle changed the design: let the view re-pack.
  function release() { hold = null; }

  function svgEl() { return o.el.querySelector('svg.pattern'); }

  // Screen-space delta D (pattern mm) → drafting offset, through the handle's
  // local Jacobian; tangent handles keep only the component along the tangent.
  function setOffset(h, start, D) {
    const [a, b, c, d] = h.J, det = a * d - b * c || 1;
    let dx = start.dx + (d * D.x - b * D.y) / det, dy = start.dy + (-c * D.x + a * D.y) / det;
    if (h.tangent) { const s = dx * h.tangent.x + dy * h.tangent.y; dx = s * h.tangent.x; dy = s * h.tangent.y; }
    const r2 = (v) => Math.round(v * 100) / 100;
    if (Math.hypot(dx, dy) < 0.05) delete edits()[h.id]; else edits()[h.id] = { dx: r2(dx), dy: r2(dy) };
  }
  const offsetOf = (id) => { const e = edits()[id]; return e ? { dx: e.dx, dy: e.dy } : { dx: 0, dy: 0 }; };

  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; o.recompute(); });
  }

  // Called after every pattern render.
  function after(v) {
    layout = v.layout;
    const svg = svgEl();
    if (svg && sel) {
      const ctm = svg.getScreenCTM();
      const s = ctm ? Math.hypot(ctm.a, ctm.b) || 1 : 1;     // px per pattern mm
      svg.querySelectorAll('.h-pt').forEach((c) => {
        const on = c.dataset.h === active;
        c.setAttribute('r', ((on ? 7 : 5.5) / s).toFixed(3));
        c.classList.toggle('active', on);
      });
    }
    bar();
  }

  function bar() {
    const r = o.result(), el = o.bar;
    if (!r || r.error || !r.pieces.some((pc) => pc.handles && pc.handles.length)) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const total = Object.keys(edits()).length;
    const resetAll = `<button type="button" class="btn ghost sm" data-hact="resetAll"${total ? '' : ' disabled'}>Reset all curve edits${total ? ` (${total})` : ''}</button>`;
    const pc = selected();
    if (!pc || !(pc.handles || []).length) {
      el.innerHTML = `<div class="eb-row"><span class="eb-hint">Click a front, back or sleeve piece to edit its curves.</span>${total ? resetAll : ''}</div>`;
      return;
    }
    const mine = (pc.handles || []).filter((h) => edits()[h.id]).length;
    const sign = (v) => { const s = o.fmt(Math.abs(v)); return /^0\D*$/.test(s) ? s : (v > 0 ? '+' : '−') + s; };
    const chips = (r.checks || []).map((c) => `<span class="chip ${c.ok ? 'ok' : 'bad'}" title="${esc(c.name)}: ${esc(o.fmt(c.a))} vs ${esc(o.fmt(c.b))}${c.ease ? ', intended ' + esc(o.fmt(c.ease)) : ''}">${esc(c.name)} <b>${esc(sign(c.diff - (c.ease || 0)))}</b></span>`).join('');
    el.innerHTML = `<div class="eb-row"><span class="eb-hint"><b>${esc(pc.name.replace(/ — .*/, ''))}</b>: drag a dot along its stem to make that end of the curve fuller or flatter (stems keep the joins smooth). Double-click a dot to reset it; arrow keys nudge the last dot.</span>` +
      `<span class="eb-btns"><button type="button" class="btn ghost sm" data-hact="resetPiece"${mine ? '' : ' disabled'}>Reset this piece${mine ? ` (${mine})` : ''}</button>${resetAll}<button type="button" class="btn sm" data-hact="done">Done</button></span></div>` +
      (chips ? `<div class="chips" aria-live="polite">${chips}</div>` : '');
  }

  function attach(opts) {
    o = opts;
    o.el.addEventListener('pointerdown', (e) => {
      const c = e.target.closest('.h-pt');
      if (!c || e.button) return;
      const h = handleOf(c.dataset.h), g = c.closest('.piece');
      if (!h || !g) return;
      e.preventDefault();
      active = h.id;
      // Pointer travel in screen px → pattern mm with the scale at the start
      // of the drag (the page may shift while the pattern re-renders).
      const m = svgEl().getScreenCTM().inverse();
      drag = { h, x0: e.clientX, y0: e.clientY, m, start: offsetOf(h.id), moved: false };
      hold = { id: sel, x: +g.dataset.ox, y: +g.dataset.oy };
      const move = (ev) => {
        const dx = ev.clientX - drag.x0, dy = ev.clientY - drag.y0;
        if (!drag.moved && Math.hypot(dx, dy) < 2) return;
        drag.moved = true;
        setOffset(drag.h, drag.start, { x: drag.m.a * dx + drag.m.c * dy, y: drag.m.b * dx + drag.m.d * dy });
        schedule();
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        const moved = drag && drag.moved;
        setTimeout(() => { drag = null; }, 0);   // swallow the click that ends a drag
        if (moved) schedule(); else o.render();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    o.el.addEventListener('dblclick', (e) => {
      const c = e.target.closest('.h-pt');
      if (!c) return;
      delete edits()[c.dataset.h];
      o.recompute();
    });
    o.el.addEventListener('click', (e) => {
      if (drag) return;
      if (e.target.closest('.h-pt')) return;
      const g = e.target.closest('.piece');
      select(g ? g.dataset.id : null);
    });
    // Pieces take focus: Enter or Space selects one.
    o.el.addEventListener('keydown', (e) => {
      const g = (e.key === 'Enter' || e.key === ' ') && e.target.closest('.piece');
      if (!g) return;
      e.preventDefault();
      select(g.dataset.id);
    });
    o.bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-hact]');
      if (!b) return;
      const act = b.dataset.hact;
      if (act === 'done') { select(null); return; }
      if (act === 'resetAll') { if (!confirm('Reset every curve edit in this design?')) return; st().ap.handles = {}; }
      if (act === 'resetPiece') { const pc = selected(); (pc.handles || []).forEach((h) => delete edits()[h.id]); }
      o.recompute();
    });
    document.addEventListener('keydown', (e) => {
      if (!sel || !active || o.el.closest('[hidden]') || document.querySelector('.projector')) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement && document.activeElement.tagName)) return;
      const step = e.shiftKey ? 5 : 1;
      const D = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } }[e.key];
      const h = handleOf(active);
      if (!D || !h) return;
      e.preventDefault();
      if (!hold) { const g = o.el.querySelector(`.piece.sel`); if (g) hold = { id: sel, x: +g.dataset.ox, y: +g.dataset.oy }; }
      setOffset(h, offsetOf(h.id), D);
      schedule();
    });
  }

  return { attach, view, after, release, select, selectedId };
})();
