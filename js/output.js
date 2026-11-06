// Print / display preparation shared by the pattern view, PDF and projector:
// optionally open "cut on fold" pieces out to full width and print both
// halves of "cut 1 pair" pieces, for single-layer cutting.
window.BD = window.BD || {};

BD.output = (function () {
  const G = BD.geom;

  // Drafting-space shape of a built piece (piece coords minus its offset).
  const shapeOf = (pc) => ({ pts: pc.finished.map((p) => ({ x: p.x - pc.tx, y: p.y - pc.ty })), sa: pc.saList.slice(), tags: pc.tags.slice() });
  const toDraft = (pc) => (q) => ({ x: q.x - pc.tx, y: q.y - pc.ty });

  function moveMark(m, fn) {
    const c = Object.assign({}, m);
    if (c.type === 'line' || c.type === 'pleat') {
      const a = fn({ x: c.x1, y: c.y1 }), b = fn({ x: c.x2, y: c.y2 });
      Object.assign(c, { x1: a.x, y1: a.y, x2: b.x, y2: b.y });
      // `to` is an offset, so it turns and flips with the piece but doesn't shift.
      if (c.to) { const o = fn({ x: 0, y: 0 }), t = fn(c.to); c.to = { x: t.x - o.x, y: t.y - o.y }; }
    }
    else if (c.type === 'path') c.pts = c.pts.map(fn);
    else if (c.type === 'drill') Object.assign(c, fn({ x: c.x, y: c.y }));
    else if (c.type === 'rect') {
      const cs = [fn({ x: c.x, y: c.y }), fn({ x: c.x + c.w, y: c.y + c.h })];
      Object.assign(c, { x: Math.min(cs[0].x, cs[1].x), y: Math.min(cs[0].y, cs[1].y) });
    }
    return c;
  }
  // Rebuild a piece from a new drafting-space shape, carrying its metadata.
  function rebuild(pc, shape, o) {
    const piece = BD.parts.piece(Object.assign({
      id: pc.id, name: pc.name, qty: 1, material: pc.material, shape, layers: pc.layers, group: pc.group, grain: pc.grain,
      isRect: pc.isRect, note: pc.note
    }, o));
    return piece;
  }
  const shiftHandles = (hs, from, to) => (hs || []).map((h) => Object.assign({}, h, { x: h.x - from.tx + to.tx, y: h.y - from.ty + to.ty, ax: h.ax - from.tx + to.tx, ay: h.ay - from.ty + to.ty }));

  // Open a fold piece out across its fold line.
  function unfold(pc) {
    const s = shapeOf(pc), n = s.pts.length;
    // The run of fold edges: start index st (first fold edge) .. en (last).
    let st = -1;
    for (let i = 0; i < n; i++) if (s.tags[i] === pc.fold && s.tags[(i - 1 + n) % n] !== pc.fold) { st = i; break; }
    if (st < 0) return null;
    let en = st;
    while (s.tags[(en + 1) % n] === pc.fold && (en + 1) % n !== st) en = (en + 1) % n;
    const A = s.pts[st], B = s.pts[(en + 1) % n];
    const ux = B.x - A.x, uy = B.y - A.y, L = Math.hypot(ux, uy) || 1, u = { x: ux / L, y: uy / L };
    const mir = (p) => { const t = (p.x - A.x) * u.x + (p.y - A.y) * u.y, fx = A.x + u.x * t, fy = A.y + u.y * t; return { x: 2 * fx - p.x, y: 2 * fy - p.y }; };
    // Half outline from the fold's end point B round to its start point A.
    const half = [], sa = [], tags = [];
    for (let k = 0, i = (en + 1) % n; ; k++, i = (i + 1) % n) {
      half.push(s.pts[i]);
      if (i === st) break;
      sa.push(s.sa[i]); tags.push(s.tags[i]);
    }
    const H = half.length;                       // half[0] = B, half[H-1] = A (both on the fold)
    const pts = half.concat(half.slice(1, H - 1).reverse().map(mir));
    const sa2 = sa.concat(sa.slice().reverse()), tags2 = tags.concat(tags.slice().reverse());
    const full = { pts, sa: sa2, tags: tags2 };
    const d = toDraft(pc);
    const notches = [];
    pc.notches.forEach((q) => {
      const p = d(q);
      notches.push({ x: p.x, y: p.y });
      const m = mir(p);
      if (Math.hypot(m.x - p.x, m.y - p.y) > 1) notches.push(m);
    });
    const marks = [];
    pc.marks.forEach((m) => { const a = moveMark(m, d); marks.push(a, moveMark(a, mir)); });
    const centre = { cb: 'centre back', cfFold: 'centre front' }[pc.fold] || 'centre line';
    marks.push({ type: 'line', x1: A.x, y1: A.y, x2: B.x, y2: B.y, style: 'fold', label: centre });
    const out = rebuild(pc, full, { name: pc.name, notches, marks, note: `Opened out from the fold (${centre} marked). Cut ${pc.qty}.`, qty: pc.qty });
    out.unfolded = true;
    out.handles = shiftHandles(pc.handles, pc, out);
    return out;
  }

  // Both halves of a mirrored pair as separate pieces.
  function bothHalves(pc) {
    const s = shapeOf(pc), d = toDraft(pc);
    const bb = G.bbox(s.pts), x0 = bb.x + bb.w / 2;
    const mir = (p) => ({ x: 2 * x0 - p.x, y: p.y });
    const notchesA = pc.notches.map((q) => d(q));
    const marksA = pc.marks.map((m) => moveMark(m, d));
    const n = pc.qty / 2;
    const a = rebuild(pc, s, { name: `${pc.name} (as drafted)`, qty: n, notches: notchesA, marks: marksA, note: `Cut ${n} right side up. ${pc.note || ''}`.trim() });
    const b = rebuild(pc, G.mirrorX(s, x0), { id: pc.id + '-mirror', name: `${pc.name} (mirrored)`, qty: n, notches: notchesA.map(mir), marks: marksA.map((m) => moveMark(m, mir)), note: `Cut ${n} right side up — mirror image of the piece above.` });
    a.handles = shiftHandles(pc.handles, pc, a);
    a.halfOf = b.halfOf = pc.id;
    return [a, b];
  }

  // Paper guides (st.paperGuides): for each roll item the design computes
  // (zipper, webbing), a strip of its width at its cut length with ticks where
  // the length matters, to lay beside the roll and cut to. Pieces for the PDF
  // page plan only; they are not part of the pattern or the cut list.
  function guides(res, st) {
    if (!st.paperGuides) return [];
    return (res.hardware || []).filter((h) => h.guide && h.length > 0).map((h, i) => {
      const g = h.guide, len = g.length > 0 ? g.length : h.length, qty = g.qty > 0 ? g.qty : h.qty;   // a guide may be one run of a longer roll item
      const pc = BD.parts.piece({
        id: 'guide-' + (i + 1), name: g.label, qty, material: 'guide', grain: 'horizontal', lineable: false,
        shape: G.rect(len, g.w, 0, 0, 0, 0),
        marks: g.marks.map((m) => ({ type: 'line', style: 'guide', x1: m.at, y1: 0, x2: m.at, y2: g.w, label: m.label }))
      });
      pc.guide = true;
      return pc;
    });
  }

  // Printable pieces for display / print, honouring st.unfold and st.pairs.
  function pieces(res, st, filter) {
    const list = res.pieces.filter((pc) => pc.primary !== false && (!filter || filter(pc)));
    const out = [];
    list.forEach((pc) => {
      if (st.unfold && pc.fold) { const u = unfold(pc); if (u) { out.push(u); return; } }
      if (st.pairs === 'both' && pc.pair && pc.qty >= 2) { out.push(...bothHalves(pc)); return; }
      out.push(pc);
    });
    return out;
  }

  return { pieces, guides, unfold, bothHalves };
})();
