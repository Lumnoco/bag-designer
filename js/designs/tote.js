// Open-top tote. Finished dims: W = base width, D = depth, H = height.
window.BD = window.BD || {};
BD.designs = BD.designs || {};

BD.designs.tote = function (p, lining) {
  const G = BD.geom, P = BD.parts;
  const f = (mm) => BD.units.fmt(mm, p.units);
  const { W, H, D, sa } = p;
  const out = { pieces: [], seams: [], hardware: [], specs: [], warnings: [], hosts: {} };
  const add = (pc) => out.pieces.push(pc);
  // a, b: the two sides the seam joins (see BD.parts.edgePath); b is null for binding.
  const seam = (name, length, count, bound, a, b) => out.seams.push({ name, length, count, bound, a, b });
  const E = P.edge, Rv = P.rev, N = P.nth;
  const last = () => out.seams[out.seams.length - 1];
  // A face the interior organiser can be sewn to (BD.organiser): its piece, centre line and size.
  const inside = (piece, cx, top, dir, w, h, rr, faces, name) => ({ piece, cx, top, dir, w, h, rr, faces, name });

  const lined = p.seamFinish === 'lined';
  const hem = !lined && p.topFinish === 'hem';
  const topAllow = lined ? sa : (hem ? p.hemDepth + p.hemTurn : 0);

  // Fold lines for a hemmed top edge, horizontal at finished-top y (dir: +1 hem above, -1 below).
  const hemLines = (x0, x1, y, dir) => !hem ? [] : [
    { type: 'line', x1: x0, y1: y, x2: x1, y2: y, style: 'fold', label: 'hem fold' },
    ...(p.hemTurn > 0 ? [{ type: 'line', x1: x0, y1: y - dir * p.hemDepth, x2: x1, y2: y - dir * p.hemDepth, style: 'fold', label: 'turn under' }] : [])
  ];
  const hemLinesV = (x, y0, y1, dir) => !hem ? [] : [
    { type: 'line', x1: x, y1: y0, x2: x, y2: y1, style: 'fold', label: 'hem fold' },
    ...(p.hemTurn > 0 ? [{ type: 'line', x1: x - dir * p.hemDepth, y1: y0, x2: x - dir * p.hemDepth, y2: y1, style: 'fold', label: '' }] : [])
  ];

  out.specs.push(['Finished size', `${f(W)} W × ${f(D)} D × ${f(H)} H`]);
  out.specs.push(['Top edge', lined ? `Lined — shell and lining joined at top (${f(sa)} allowance)` : hem ? `Hem: turn ${f(p.hemTurn)}, fold ${f(p.hemDepth)}` : 'Bound']);

  let topCirc, topEdges;
  let wrapIn = null, mock3d = {};   // what the 3D preview needs beyond the box: piece ids, or the wrap-gusset form
  const handleSpecs = [];   // curve handles (BD.bagEdits): [piece id, () => handles in its drafting coordinates]
  const handleCount = Math.max(0, p.handleCount | 0);

  if (p.construction === 'boxedCorners') {
    const wt = W + D, hp = H + D / 2, c = D / 2;
    const fold = !!p.bottomFold;
    const shape = P.boxedPanel(wt, hp, c, { top: topAllow, side: sa, bottom: sa }, fold);
    const marks = hemLines(0, wt, 0, 1);
    if (fold) {
      marks.push({ type: 'line', x1: 0, y1: hp, x2: wt, y2: hp, style: 'fold', label: 'fold (base)' });
      marks.push(...hemLines(0, wt, 2 * hp, -1));
    }
    if (!lining && handleCount) {
      marks.push(...P.handleMarks(wt / 2, 0, p.handleSpacing, p.webWidth, p.handleAttach, 1));
      if (fold) marks.push(...P.handleMarks(wt / 2, 2 * hp, p.handleSpacing, p.webWidth, p.handleAttach, -1));
    }
    add(P.piece({ id: 'panel', name: fold ? 'Body (folded at base)' : 'Front / back panel', qty: fold ? 1 : 2, shape, marks,
      notches: [{ x: wt / 2, y: hp - c }, ...(fold ? [] : [{ x: wt / 2, y: hp }])] }));
    out.hosts.front = { pieceId: 'panel', cx: wt / 2, top: 0, dir: 1 };
    out.hosts.back = fold ? { pieceId: 'panel', cx: wt / 2, top: 2 * hp, dir: -1 } : out.hosts.front;
    out.inside = fold ? [inside('panel', wt / 2, 0, 1, W, H, 0, 1, 'front face'), inside('panel', wt / 2, 2 * hp, -1, W, H, 0, 1, 'back face')]
      : [inside('panel', wt / 2, 0, 1, W, H, 0, 2, 'front and back faces')];
    mock3d = { ids: { front: 'panel', back: 'panel', left: 'panel', right: 'panel', base: 'panel' } };
    topCirc = 2 * wt;
    out.specs.push(['Boxed-corner cut-out', `${f(c)} square (from raw edges)`]);
    out.specs.push(['Top opening (flat)', f(wt)]);
    const bx = P.boxedSeams('panel', fold);
    topEdges = bx.top;
    seam('Side seams', hp - c, 2, true, ...bx.side);
    if (bx.sew.side) last().sew = bx.sew.side;
    if (!fold) seam('Base seam', wt - 2 * c, 1, true, ...bx.base);
    seam('Boxed corners', D, 2, true, ...bx.corner);
    if (bx.sew.corner) last().sew = bx.sew.corner;
  } else if (p.construction === 'wrapGusset') {
    // The bottom corners' radius, with any corner handle's edit (BD.bagEdits; the open top is square).
    const rMax = Math.max(0, Math.min(W / 2 - 0.5, H - 1)), r0 = Math.max(0, Math.min(p.cornerRadius, rMax));
    const held = [], r = BD.bagEdits.apply(p, 'corner.base', r0, 0, rMax, held);
    const cornerHandles = (id, w, h, rr) => handleSpecs.push([id, () => BD.bagEdits.corners(p, w, h, 0, 0, { base: { r: rr, value: r, range: [-r0, rMax - r0] } })]);
    // Width handles for the stations `edit` (BD.gusset.stations) on the gusset's front edge.
    const widthHandles = (edit, top, bot) => handleSpecs.push(['gusset', () => BD.bagEdits.onBand(p, top, bot,
      edit.flatMap((e) => (e.t < 1e-9 ? [0, 1] : Math.abs(e.t - 0.5) < 1e-9 ? [0.5] : [e.t, 1 - e.t]).map((u, i) => ({ key: e.key, part: String(i), u, value: e.value, range: e.range }))))]);
    out.warnings.push(...BD.bagEdits.warn(held, f));
    // Open-top face w x h; its gusset edge runs from the top right corner round to the top left.
    const faceShape = (w, h, rr) => {
      const b = G.builder(0, 0).line(w, 0, topAllow).line(w, h - rr, sa);
      b.arc(w - rr, h - rr, rr, 0, 90, sa).line(rr, h, sa).arc(rr, h - rr, rr, 90, 180, sa);
      const shape = b.close(sa);
      return G.nameEdges(shape, { top: [0, 1], gusset: [1, shape.pts.length] });
    };
    const faceMarks = (w) => {
      const m = hemLines(0, w, 0, 1);
      if (!lining && handleCount) m.push(...P.handleMarks(w / 2, 0, p.handleSpacing, p.webWidth, p.handleAttach, 1));
      return m;
    };
    const k = Math.SQRT1_2 * r;
    const cornerNotches = (w, h, rr) => [{ x: w / 2, y: h }, { x: w - rr + Math.SQRT1_2 * rr, y: h - rr + Math.SQRT1_2 * rr }, { x: rr - Math.SQRT1_2 * rr, y: h - rr + Math.SQRT1_2 * rr }];
    const face = faceShape(W, H, r);
    const Lg = 2 * (H - r) + (W - 2 * r) + Math.PI * r;
    // A colour-block front split (BD.faceSplit.apply); the tote's open top has no shoulder split.
    const block = (x) => { if (BD.faceSplit.kind(p) === 'block') out.split = { kind: 'block', off: { x, y: 0 } }; };
    if (BD.gusset.plain(p, D)) {
      block(0);
      add(P.piece({ id: 'face', name: 'Front / back face', qty: 2, shape: face, marks: faceMarks(W), isRect: r === 0,
        notches: [{ x: W / 2, y: H }, { x: W - r + k, y: H - r + k }, { x: r - k, y: H - r + k }] }));
      const s1 = (H - r) + Math.PI * r / 4;
      add(P.piece({ id: 'gusset', name: 'Side + base gusset', grain: 'horizontal',
        shape: G.rect(Lg, D, sa, topAllow, sa, topAllow), isRect: true,
        notches: [s1, Lg / 2, Lg - s1].flatMap((x) => [{ x, y: 0 }, { x, y: D }]),
        marks: [...hemLinesV(0, 0, D, 1), ...hemLinesV(Lg, 0, D, -1)] }));
      out.hosts.front = { pieceId: 'face', cx: W / 2, top: 0, dir: 1 };
      out.hosts.back = out.hosts.front;
      out.inside = [inside('face', W / 2, 0, 1, W, H, r, 2, 'front and back faces')];
      wrapIn = { back: { run: P.edgePath(face, 'gusset'), close: P.edgePath(face, 'top') }, front: null, widths: [[0, D], [0.5, D]] };
      cornerHandles('face', W, H, r);
      widthHandles(BD.gusset.stations(p, D, BD.gusset.along(wrapIn.back.run, { x: W, y: H / 2 }) / Lg).edit, [{ x: 0, y: 0 }, { x: Lg, y: 0 }], [{ x: 0, y: D }, { x: Lg, y: D }]);
      topCirc = 2 * (W + D);
      out.specs.push(['Gusset length (finished)', f(Lg)]);
      topEdges = [E('face', 'top'), E('gusset', 'right'), E('face', 'top'), E('gusset', 'left')];
      seam('Face to gusset', Lg, 2, true, E('face', 'gusset'), E('gusset', 'top'));
      last().sew = [[N(E('face', 'gusset'), 0), E('gusset', 'top')], [N(E('face', 'gusset'), 1), Rv('gusset', 'bottom')]];   // front to the top edge, back to the bottom (BD.sew)
    } else {
      // Shaped or tapered gusset (BD.gusset). A tapered front is the face inset
      // at the sides and base; the tops stay level.
      const t = Math.max(0, Math.min(BD.gusset.inset(p), W / 2 - 15, H - 15));
      block(t);
      const keys = (w, h, rr, d) => [[w, 0], [w, h - rr], [w - rr, h], [w / 2, h], [rr, h], [0, h - rr], [0, 0]].map(([x, y]) => ({ x: x + d, y }));
      const back = { run: P.edgePath(face, 'gusset'), close: P.edgePath(face, 'top'), keys: keys(W, H, r, 0) };
      const Wf = W - 2 * t, Hf = H - t, rf = Math.max(0, Math.min(r - t, Wf / 2 - 0.5, Hf - 1));
      const ff = t > 0 ? faceShape(Wf, Hf, rf) : null;
      const front = ff && { run: G.translate(P.edgePath(ff, 'gusset'), t, 0), close: G.translate(P.edgePath(ff, 'top'), t, 0), keys: keys(Wf, Hf, rf, t) };
      const Lb = G.polyLength(back.run), Lf = ff ? P.edgeLength(ff, 'gusset') : Lb;
      const widths = BD.gusset.stations(p, D, BD.gusset.along(back.run, { x: W, y: H / 2 }) / Lb);
      const g = BD.gusset.join(back, front, widths, { top: sa, right: topAllow, bottom: sa, left: topAllow });
      widthHandles(widths.edit, g.top, g.bot);
      cornerHandles('face', W, H, r);
      if (ff) cornerHandles('front', Wf, Hf, rf);
      wrapIn = { back, front, widths };
      add(P.piece({ id: 'face', name: ff ? 'Back face' : 'Front / back face', qty: ff ? 1 : 2, shape: face, marks: faceMarks(W), isRect: r === 0,
        notches: cornerNotches(W, H, r) }));
      if (ff) add(P.piece({ id: 'front', name: 'Front face', qty: 1, shape: ff, marks: faceMarks(Wf), isRect: rf === 0, notches: cornerNotches(Wf, Hf, rf) }));
      // Hem folds square to each end of the gusset, the hem lying outside it.
      const hemEnd = (q, o, mid) => {
        const L = Math.hypot(o.x - q.x, o.y - q.y) || 1;
        let nx = (o.y - q.y) / L, ny = -(o.x - q.x) / L;
        if (nx * ((q.x + o.x) / 2 - mid.x) + ny * ((q.y + o.y) / 2 - mid.y) < 0) { nx = -nx; ny = -ny; }
        return !hem ? [] : [
          { type: 'line', x1: q.x, y1: q.y, x2: o.x, y2: o.y, style: 'fold', label: 'hem fold' },
          ...(p.hemTurn > 0 ? [{ type: 'line', x1: q.x + nx * p.hemDepth, y1: q.y + ny * p.hemDepth, x2: o.x + nx * p.hemDepth, y2: o.y + ny * p.hemDepth, style: 'fold', label: '' }] : [])
        ];
      };
      const n = g.top.length - 1, m = g.top[Math.floor(n / 2)];
      const s1 = (h, rr) => (h - rr) + Math.PI * rr / 4;
      add(P.piece({ id: 'gusset', name: 'Side + base gusset', grain: 'horizontal', shape: g.shape,
        notches: g.notches([s1(Hf, rf), Lf / 2, Lf - s1(Hf, rf)], [s1(H, r), Lb / 2, Lb - s1(H, r)]),
        marks: [...hemEnd(g.top[0], g.bot[0], m), ...hemEnd(g.top[n], g.bot[g.bot.length - 1], m)] }));
      out.hosts.front = { pieceId: ff ? 'front' : 'face', cx: Wf / 2, top: 0, dir: 1 };
      out.hosts.back = { pieceId: 'face', cx: W / 2, top: 0, dir: 1 };
      out.inside = ff ? [inside('face', W / 2, 0, 1, W, H, r, 1, 'back face'), inside('front', Wf / 2, 0, 1, Wf, Hf, rf, 1, 'front face')]
        : [inside('face', W / 2, 0, 1, W, H, r, 2, 'front and back faces')];
      topCirc = W + Wf + g.ends[0] + g.ends[1];
      out.specs.push(['Gusset length (finished)', ff ? `${f(Lf)} front edge, ${f(Lb)} back edge` : f(Lb)]);
      out.specs.push(['Gusset width', `${f(widths[0][1])} at the top, ${f(widths[1][1])} at the sides, ${f(widths[2][1])} at the base`]);
      if (ff) {
        out.specs.push(['Front face', `${f(t)} smaller at each side and the base than the back`]);
        topEdges = [E('front', 'top'), E('gusset', 'right'), E('face', 'top'), E('gusset', 'left')];
        seam('Front face to gusset', Lf, 1, true, E('front', 'gusset'), E('gusset', 'top'));
        seam('Back face to gusset', Lb, 1, true, E('face', 'gusset'), Rv('gusset', 'bottom'));
      } else {
        topEdges = [E('face', 'top'), E('gusset', 'right'), E('face', 'top'), E('gusset', 'left')];
        seam('Face to gusset', Lb, 2, true, E('face', 'gusset'), E('gusset', 'top'));
        // Sewn up (BD.sew): the front to the gusset's top edge, the back to its bottom edge.
        last().sew = [[N(E('face', 'gusset'), 0), E('gusset', 'top')], [N(E('face', 'gusset'), 1), Rv('gusset', 'bottom')]];
      }
    }
  } else {
    // End panels: one body wrap (front + base + back) plus two end panels.
    const L = 2 * H + D;
    const marks = [
      { type: 'line', x1: 0, y1: H, x2: W, y2: H, style: 'fold', label: 'base edge' },
      { type: 'line', x1: 0, y1: H + D, x2: W, y2: H + D, style: 'fold', label: 'base edge' },
      ...hemLines(0, W, 0, 1), ...hemLines(0, W, L, -1)
    ];
    if (!lining && handleCount) {
      marks.push(...P.handleMarks(W / 2, 0, p.handleSpacing, p.webWidth, p.handleAttach, 1));
      marks.push(...P.handleMarks(W / 2, L, p.handleSpacing, p.webWidth, p.handleAttach, -1));
    }
    add(P.piece({ id: 'body', name: 'Body wrap (front + base + back)', shape: G.rect(W, L, topAllow, sa, topAllow, sa), marks, isRect: true,
      notches: [{ x: 0, y: H }, { x: 0, y: H + D }, { x: W, y: H }, { x: W, y: H + D }] }));
    // setIn: the end panel's sides and base, from its top right corner round to its top left.
    add(P.piece({ id: 'end', name: 'End panel', qty: 2, shape: G.nameEdges(G.rect(D, H, topAllow, sa, sa, sa), { setIn: [1, 4] }), isRect: true,
      marks: hemLines(0, D, 0, 1), notches: [{ x: D / 2, y: H }] }));
    out.hosts.front = { pieceId: 'body', cx: W / 2, top: 0, dir: 1 };
    out.hosts.back = { pieceId: 'body', cx: W / 2, top: L, dir: -1 };
    out.inside = [inside('body', W / 2, 0, 1, W, H, 0, 1, 'front face'), inside('body', W / 2, L, -1, W, H, 0, 1, 'back face')];
    mock3d = { ids: { front: 'body', back: 'body', base: 'body', left: 'end', right: 'end' } };
    topCirc = 2 * (W + D);
    topEdges = [E('body', 'top'), E('end', 'top'), E('body', 'bottom'), E('end', 'top')];
    // Against the body's side edge: front, base, back.
    seam('End panel set-in', 2 * H + D, 2, true, E('end', 'setIn'), E('body', 'right'));
    last().sew = [[N(E('end', 'setIn'), 0), E('body', 'right')], [N(E('end', 'setIn'), 1), Rv('body', 'left')]];   // one end panel each side (BD.sew)
  }

  handleSpecs.forEach(([id, fn]) => BD.bagEdits.give(out.pieces.find((pc) => pc.id === id), fn()));
  out.specs.push(['Top circumference', f(topCirc)]);
  if (!lined && p.topFinish === 'bound') seam('Top edge (binding)', topCirc, 1, true, topEdges, null);
  // The open top (BD.sew): hemmed, or sewn to the lining's top (a bound top is the binding record above).
  out.finishes = hem ? [{ name: 'Top hem', how: 'hem', edges: topEdges, count: 1, opening: 'Top opening' }]
    : lined ? [{ name: 'Top edge (to the lining)', how: 'lining', edges: topEdges, count: 1, opening: 'Top opening' }] : [];
  if (lined && !lining) out.specs.push(['Turning gap', `Leave ~${f(150)} open in a lining seam`]);

  if (!lining) {
    if (handleCount) {
      const hl = p.handleLength + 2 * p.handleAttach;
      out.hardware.push({ item: `Webbing ${f(p.webWidth)} — handles`, qty: handleCount, length: hl,
        note: `Finished loop ${f(p.handleLength)} + ${f(p.handleAttach)} attach each end; ends ${f(p.handleSpacing)} apart`,
        guide: P.guide('Webbing handle guide', p.webWidth, [[p.handleAttach, 'bag edge'], [hl / 2, 'centre'], [hl - p.handleAttach, 'bag edge']]) });
      out.specs.push(['Handle drop (approx.)', f(Math.max(0, (p.handleLength - p.handleSpacing) / 2))]);
    }
    out.hardware.push(...P.webbingExtras(p));
  }

  if (wrapIn) {
    mock3d = { wrap: BD.gusset.form(wrapIn.back, wrapIn.front, wrapIn.widths, {
      ids: { back: 'face', front: wrapIn.front ? 'front' : 'face', gusset: 'gusset' }, top: 'open'
    }) };
  }
  out.mockup = Object.assign({ type: 'box', W, D, H, open: true, handles: handleCount > 0, handleCount, handleWidth: p.webWidth, handleSpacing: p.handleSpacing, handleLength: p.handleLength }, mock3d);
  return out;
};
