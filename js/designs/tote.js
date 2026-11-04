// Open-top tote. Finished dims: W = base width, D = depth, H = height.
window.BD = window.BD || {};
BD.designs = BD.designs || {};

BD.designs.tote = function (p, lining) {
  const G = BD.geom, P = BD.parts;
  const f = (mm) => BD.units.fmt(mm, BD.state.units);
  const { W, H, D, sa } = p;
  const out = { pieces: [], seams: [], hardware: [], specs: [], warnings: [], hosts: {} };
  const add = (pc) => out.pieces.push(pc);
  // a, b: the two sides the seam joins (see BD.parts.edgePath); b is null for binding.
  const seam = (name, length, count, bound, a, b) => out.seams.push({ name, length, count, bound, a, b });
  const E = P.edge;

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
    topCirc = 2 * wt;
    out.specs.push(['Boxed-corner cut-out', `${f(c)} square (from raw edges)`]);
    out.specs.push(['Top opening (flat)', f(wt)]);
    const bx = P.boxedSeams('panel', fold);
    topEdges = bx.top;
    seam('Side seams', hp - c, 2, true, ...bx.side);
    if (!fold) seam('Base seam', wt - 2 * c, 1, true, ...bx.base);
    seam('Boxed corners', D, 2, true, ...bx.corner);
  } else if (p.construction === 'wrapGusset') {
    const r = Math.max(0, Math.min(p.cornerRadius, W / 2 - 0.5, H - 1));
    const b = G.builder(0, 0).line(W, 0, topAllow).line(W, H - r, sa);
    b.arc(W - r, H - r, r, 0, 90, sa).line(r, H, sa).arc(r, H - r, r, 90, 180, sa);
    const face = b.close(sa);
    G.nameEdges(face, { top: [0, 1], gusset: [1, face.pts.length] });
    const Lg = 2 * (H - r) + (W - 2 * r) + Math.PI * r;
    const k = Math.SQRT1_2 * r;
    const marks = hemLines(0, W, 0, 1);
    if (!lining && handleCount) marks.push(...P.handleMarks(W / 2, 0, p.handleSpacing, p.webWidth, p.handleAttach, 1));
    add(P.piece({ id: 'face', name: 'Front / back face', qty: 2, shape: face, marks, isRect: r === 0,
      notches: [{ x: W / 2, y: H }, { x: W - r + k, y: H - r + k }, { x: r - k, y: H - r + k }] }));
    const s1 = (H - r) + Math.PI * r / 4;
    add(P.piece({ id: 'gusset', name: 'Side + base gusset', grain: 'horizontal',
      shape: G.rect(Lg, D, sa, topAllow, sa, topAllow), isRect: true,
      notches: [s1, Lg / 2, Lg - s1].flatMap((x) => [{ x, y: 0 }, { x, y: D }]),
      marks: [...hemLinesV(0, 0, D, 1), ...hemLinesV(Lg, 0, D, -1)] }));
    out.hosts.front = { pieceId: 'face', cx: W / 2, top: 0, dir: 1 };
    out.hosts.back = out.hosts.front;
    topCirc = 2 * (W + D);
    out.specs.push(['Gusset length (finished)', f(Lg)]);
    topEdges = [E('face', 'top'), E('gusset', 'right'), E('face', 'top'), E('gusset', 'left')];
    seam('Face to gusset', Lg, 2, true, E('face', 'gusset'), E('gusset', 'top'));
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
    topCirc = 2 * (W + D);
    topEdges = [E('body', 'top'), E('end', 'top'), E('body', 'bottom'), E('end', 'top')];
    // Against the body's side edge: front, base, back.
    seam('End panel set-in', 2 * H + D, 2, true, E('end', 'setIn'), E('body', 'right'));
  }

  out.specs.push(['Top circumference', f(topCirc)]);
  if (!lined && p.topFinish === 'bound') seam('Top edge (binding)', topCirc, 1, true, topEdges, null);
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

  out.mockup = { type: 'box', W, D, H, open: true, handles: handleCount > 0, handleSpacing: p.handleSpacing, handleLength: p.handleLength };
  return out;
};
