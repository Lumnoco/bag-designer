// Zippered box pouch (dopp kit / packing cube).
// Finished dims: W = length along zipper, D = depth (front-to-back), H = height.
window.BD = window.BD || {};
BD.designs = BD.designs || {};

BD.designs.pouch = function (p, lining) {
  const G = BD.geom, P = BD.parts;
  const f = (mm) => BD.units.fmt(mm, BD.state.units);
  const { W, H, D, sa } = p;
  const z = P.zipper(p);
  const out = { pieces: [], seams: [], hardware: [], specs: [], warnings: [], hosts: {} };
  const add = (pc) => out.pieces.push(pc);
  // a, b: the two sides the seam joins (see BD.parts.edgePath).
  const seam = (name, length, count, bound, a, b) => out.seams.push({ name, length, count, bound, a, b });
  const E = P.edge, Rv = P.rev, zip = { len: z.exposed, label: 'zipper' };

  out.specs.push(['Finished size', `${f(W)} L × ${f(D)} D × ${f(H)} H`]);
  out.specs.push(['Zipper', `${z.size} coil, tape ${f(z.tape)}, seam allowance at zipper ${f(z.zipSA)}`]);

  let zipSpan = W;
  let zipStripLen = W;

  if (p.construction === 'endPanels' || p.construction === 'wrapGusset') {
    const ws = (D - z.exposed) / 2;
    if (ws < 8) out.warnings.push(`Zipper panel strips are only ${f(ws)} wide — increase depth or use a smaller zipper.`);

    if (p.construction === 'endPanels') {
      // Body wraps front + base + back; end panels close the ends.
      const L = 2 * H + D;
      add(P.piece({
        id: 'body', name: 'Body wrap (front + base + back)', grain: 'vertical',
        shape: G.rect(W, L, sa, sa, sa, sa),
        notches: [{ x: W / 2, y: 0 }, { x: W / 2, y: L }, { x: 0, y: H }, { x: 0, y: H + D }, { x: W, y: H }, { x: W, y: H + D }],
        marks: [
          { type: 'line', x1: 0, y1: H, x2: W, y2: H, style: 'fold', label: 'base edge' },
          { type: 'line', x1: 0, y1: H + D, x2: W, y2: H + D, style: 'fold', label: 'base edge' }
        ],
        isRect: true
      }));
      add(P.piece({
        id: 'end', name: 'End panel', qty: 2, shape: G.rect(D, H, sa, sa, sa, sa),
        notches: [{ x: D / 2, y: 0 }], isRect: true
      }));
      out.hosts.front = { pieceId: 'body', cx: W / 2, top: 0, dir: 1 };
      out.hosts.back = { pieceId: 'body', cx: W / 2, top: L, dir: -1 };
      seam('Zipper panel to body', W, 2, true, E('zstrip', 'bottom'), Rv('body', 'top'));
      // The whole end panel, from its zipper edge round: zipper panel end, then down the body's side.
      seam('End panel set-in', 2 * D + 2 * H, 2, true, E('end'),
        [E('zstrip', 'right'), zip, E('zstrip', 'left'), E('body', 'right')]);
    } else {
      // Front/back faces with a gusset that wraps sides + base; zipper panel on top.
      const r = Math.max(0, Math.min(p.cornerRadius, Math.min(W, H) / 2 - 0.5));
      const face = G.roundedRect(W, H, r, { top: sa, right: sa, bottom: sa, left: sa });
      const Pf = G.perimeter(face.pts);
      const lz0 = W - 2 * r;
      const maxDrop = Math.max(0, (Pf / 2 - lz0) / 2 - 10);
      const drop = Math.max(0, Math.min(p.zipDrop || 0, maxDrop));
      zipSpan = zipStripLen = lz0 + 2 * drop;
      const Lg = Pf - zipStripLen;
      const sBR = W / 2 - r + Math.PI * r / 2 + (H - 2 * r) + Math.PI * r / 4;
      const sBL = Pf - sBR;
      add(P.piece({
        id: 'face', name: 'Front / back face', qty: 2, shape: face,
        notches: [0, zipStripLen / 2, Pf - zipStripLen / 2, sBR, Pf / 2, sBL].map((s) => ({ s })),
        isRect: r === 0
      }));
      const gx = [sBR, Pf / 2, sBL].map((s) => s - zipStripLen / 2);
      add(P.piece({
        id: 'gusset', name: 'Side + base gusset', grain: 'horizontal',
        shape: G.rect(Lg, D, sa, sa, sa, sa),
        notches: gx.flatMap((x) => [{ x, y: 0 }, { x, y: D }]), isRect: true
      }));
      out.hosts.front = { pieceId: 'face', cx: W / 2, top: 0, dir: 1 };
      out.hosts.back = out.hosts.front;
      seam('Zipper panel ends to gusset', D, 2, true, E('gusset', 'left'), [E('zstrip', 'right'), zip, E('zstrip', 'left')]);
      // Face all round from one end of the zipper panel: gusset, then the zipper panel strip.
      seam('Face to gusset + zipper panel', Pf, 2, true, E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]),
        [E('gusset', 'top'), E('zstrip', 'bottom')]);
      out.specs.push(['Gusset length (finished)', f(Lg)]);
      if (drop > 0) out.specs.push(['Zipper drop down each side', f(drop)]);
    }

    add(P.piece({
      id: 'zstrip', name: 'Zipper panel strip', qty: 2, grain: 'horizontal',
      shape: G.rect(zipStripLen, ws, z.zipSA, sa, sa, sa),
      notches: [{ x: zipStripLen / 2, y: 0 }, { x: zipStripLen / 2, y: ws }], isRect: true,
      note: 'Zipper edge is the top (smaller allowance).'
    }));
    out.specs.push(['Zipper panel', `${f(ws)} strip + ${f(z.exposed)} zipper + ${f(ws)} strip = ${f(D)}`]);
    seam('Zipper to panel strips (topstitch)', zipStripLen, 2, false, E('zstrip', 'top'), Rv('zstrip', 'top'));
  } else {
    // Boxed corners: two panels (or one folded) with a zipper along the top.
    const wt = W + D, hp = H + D / 2, c = D / 2;
    const fold = !!p.bottomFold;
    const shape = P.boxedPanel(wt, hp, c, { top: z.zipSA, side: sa, bottom: sa }, fold);
    const marks = fold ? [{ type: 'line', x1: 0, y1: hp, x2: wt, y2: hp, style: 'fold', label: 'fold (base)' }] : [];
    const notches = [{ x: wt / 2, y: 0 }];
    if (fold) notches.push({ x: wt / 2, y: 2 * hp });
    add(P.piece({ id: 'panel', name: fold ? 'Body (folded at base)' : 'Front / back panel', qty: fold ? 1 : 2, shape, notches, marks }));
    out.hosts.front = { pieceId: 'panel', cx: wt / 2, top: 0, dir: 1 };
    out.hosts.back = fold ? { pieceId: 'panel', cx: wt / 2, top: 2 * hp, dir: -1 } : out.hosts.front;
    zipSpan = wt;
    out.specs.push(['Boxed-corner cut-out', `${f(c)} square (from raw edges)`]);
    out.specs.push(['Top opening (flat)', f(wt)]);
    const bx = P.boxedSeams('panel', fold);
    seam('Zipper to panels (topstitch)', wt, 2, false, ...bx.top);
    seam('Side seams', hp - c, 2, true, ...bx.side);
    if (!fold) seam('Base seam', wt - 2 * c, 1, true, ...bx.base);
    seam('Boxed corners', D, 2, true, ...bx.corner);
  }

  if (!lining) {
    const run = P.zipperRun(p, zipSpan, sa, 'main');
    run.pieces.forEach(add);
    out.hardware.push(...run.hardware);
    out.hardware.push(...P.webbingExtras(p));
  }

  out.mockup = { type: p.construction === 'boxedCorners' ? 'boxedTop' : 'box', W, D, H, zip: true };
  return out;
};
