// Curve handles in the pattern view: click a piece to select it (the piece
// inspector shows it) and, on a front, back or sleeve, to show the Bézier
// control points of its curves; drag one to reshape the curve. Edits are
// stored as offsets from the parametric position (state.ap.handles[id] =
// {dx, dy}, drafting mm) so they survive measurement changes. The design
// recomputes on every animation frame while dragging, so the seam checks
// in the edit bar update live.
// Bags (KEV-386) use the same handles for a wrap gusset's widths and a face's
// corners (BD.bagEdits): stored in state.bagHandles under the handle's `key`
// (mirrored dots share one), only `dy` used, held to the handle's `range`.
window.BD = window.BD || {};

BD.handles = (function () {
  let o = null;          // { el, bar, get, result, recompute, render, fmt }
  let sel = null, active = null, drag = null, raf = 0;
  let layout = null, hold = null;   // keep the layout (and a pinned piece) after a drag
  let lastDown = null;   // { id, t }: a second press on the same dot soon after is a double-click
  // A bag piece re-solves round an edit (its drafting frame can shift or turn),
  // so the dot being moved is pinned under the pointer instead of the piece's
  // origin: { h (at the start), start (its offset then), x, y (where it was, pattern mm) }.
  let follow = null;

  const st = () => o.get();
  const bag = () => st().category !== 'apparel';
  const edits = () => (bag() ? st().bagHandles || (st().bagHandles = {}) : st().ap.handles || (st().ap.handles = {}));
  const keyOf = (h) => h.key || h.id;
  const selected = () => {
    const r = o.result();
    return sel && r && r.pieces ? r.pieces.find((pc) => pc.id === sel && pc.primary !== false) : null;
  };
  const handleOf = (id) => { const pc = selected(); return pc && (pc.handles || []).find((h) => h.id === id); };

  // View options for BD.render.patternView.
  function view() {
    if (follow && hold) {
      const pc = selected(), h = pc && handleOf(follow.h.id);
      if (h) {
        const off = offsetOf(h), dx = off.dx - follow.start.dx, dy = off.dy - follow.start.dy, J = follow.h.J;
        hold = { id: sel, x: follow.x + J[0] * dx + J[1] * dy - (h.x - pc.tx), y: follow.y + J[2] * dx + J[3] * dy - (h.y - pc.ty) };
      }
    }
    return { selected: sel, keep: hold ? layout : null, pin: hold };
  }
  // Start pinning a bag handle's dot (see follow), the piece's origin at (ox, oy).
  function pinDot(h, ox, oy) {
    const pc = selected();
    follow = h.bag && pc ? { h, start: offsetOf(h), x: ox + h.x - pc.tx, y: oy + h.y - pc.ty } : null;
  }
  // The selected piece's id, and selecting one (null clears; quiet skips the re-render).
  const selectedId = () => sel;
  function select(id, quiet) {
    if (id === sel) return;
    sel = id; active = null; hold = null; follow = null;
    if (!quiet) o.render();
  }
  // Something other than a handle changed the design: let the view re-pack.
  function release() { hold = null; follow = null; }

  function svgEl() { return o.el.querySelector('svg.pattern'); }

  // Screen-space delta D (pattern mm) → drafting offset, through the handle's
  // local Jacobian; tangent handles keep only the component along the tangent.
  function setOffset(h, start, D) {
    const [a, b, c, d] = h.J, det = a * d - b * c || 1;
    let dx = start.dx + (d * D.x - b * D.y) / det, dy = start.dy + (-c * D.x + a * D.y) / det;
    if (h.tangent) { const s = dx * h.tangent.x + dy * h.tangent.y; dx = s * h.tangent.x; dy = s * h.tangent.y; }
    if (h.range) dy = Math.max(h.range[0], Math.min(h.range[1], dy));
    const r2 = (v) => Math.round(v * 100) / 100;
    if (Math.hypot(dx, dy) < 0.05) delete edits()[keyOf(h)]; else edits()[keyOf(h)] = { dx: r2(dx), dy: r2(dy) };
  }
  const offsetOf = (h) => { const e = edits()[keyOf(h)]; return e ? { dx: +e.dx || 0, dy: +e.dy || 0 } : { dx: 0, dy: 0 }; };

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
      el.innerHTML = `<div class="eb-row"><span class="eb-hint">${bag() ? 'Click a face or gusset piece to drag its corners or widths.' : 'Click a front, back or sleeve piece to edit its curves.'}</span>${total ? resetAll : ''}</div>`;
      return;
    }
    const mine = new Set((pc.handles || []).filter((h) => edits()[keyOf(h)]).map(keyOf)).size;
    const sign = (v) => { const s = o.fmt(Math.abs(v)); return /^0\D*$/.test(s) ? s : (v > 0 ? '+' : '−') + s; };
    const chips = (r.checks || []).map((c) => `<span class="chip ${c.ok ? 'ok' : 'bad'}" title="${esc(c.name)}: ${esc(o.fmt(c.a))} vs ${esc(o.fmt(c.b))}${c.ease ? ', intended ' + esc(o.fmt(c.ease)) : ''}">${esc(c.name)} <b>${esc(sign(c.diff - (c.ease || 0)))}</b></span>`).join('');
    const how = bag()
      ? 'drag a dot on a corner to change its radius (left and right together), or on the gusset\'s edge to change its width there; the rest re-solves to fit. Double-click a dot to reset it; arrow keys nudge the last dot.'
      : 'drag a dot along its stem to make that end of the curve fuller or flatter (stems keep the joins smooth). Double-click a dot to reset it; arrow keys nudge the last dot.';
    el.innerHTML = `<div class="eb-row"><span class="eb-hint"><b>${esc(pc.name.replace(/ — .*/, ''))}</b>: ${how}</span>` +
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
      // The press re-renders the pattern (to light the dot), so the browser's
      // dblclick can miss the new dot: a quick second press resets it too.
      if (lastDown && lastDown.id === h.id && e.timeStamp - lastDown.t < 450) {
        lastDown = null;
        delete edits()[keyOf(h)];
        o.recompute();
        return;
      }
      lastDown = { id: h.id, t: e.timeStamp };
      active = h.id;
      // Pointer travel in screen px → pattern mm with the scale at the start
      // of the drag (the page may shift while the pattern re-renders).
      const m = svgEl().getScreenCTM().inverse();
      drag = { h, x0: e.clientX, y0: e.clientY, m, start: offsetOf(h), moved: false };
      hold = { id: sel, x: +g.dataset.ox, y: +g.dataset.oy };
      pinDot(h, hold.x, hold.y);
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
        if (moved) lastDown = null;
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
      const h = handleOf(c.dataset.h);
      delete edits()[h ? keyOf(h) : c.dataset.h];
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
      if (act === 'resetAll') { if (!confirm('Reset every curve edit in this design?')) return; if (bag()) st().bagHandles = {}; else st().ap.handles = {}; }
      if (act === 'resetPiece') { const pc = selected(); (pc.handles || []).forEach((h) => delete edits()[keyOf(h)]); }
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
      if (hold && h.bag && (!follow || follow.h.id !== h.id)) {
        const g = o.el.querySelector(`.piece.sel`);
        if (g) pinDot(h, +g.dataset.ox, +g.dataset.oy);
      }
      setOffset(h, offsetOf(h), D);
      schedule();
    });
  }

  return { attach, view, after, release, select, selectedId };
})();
