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
  let wrapIn = null, mock3d = {};   // what the 3D preview needs beyond the box: piece ids, or the wrap-gusset form

  if (p.construction === 'endPanels' || p.construction === 'wrapGusset') {
    // Shaped or tapered gusset (BD.gusset): the zipper panel takes the gusset end's width.
    const shaped = p.construction === 'wrapGusset' && !BD.gusset.plain(p, D);
    let ws = (D - z.exposed) / 2, zipW = D, trap = null;
    if (!shaped && ws < 8) out.warnings.push(`Zipper panel strips are only ${f(ws)} wide — increase depth or use a smaller zipper.`);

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
      mock3d = { ids: { front: 'body', back: 'body', base: 'body', left: 'end', right: 'end', top: 'zstrip' } };
      seam('Zipper panel to body', W, 2, true, E('zstrip', 'bottom'), Rv('body', 'top'));
      // The whole end panel, from its zipper edge round: zipper panel end, then down the body's side.
      seam('End panel set-in', 2 * D + 2 * H, 2, true, E('end'),
        [E('zstrip', 'right'), zip, E('zstrip', 'left'), E('body', 'right')]);
    } else {
      // Front/back faces with a gusset that wraps sides + base; zipper panel on top.
      const r = Math.max(0, Math.min(p.cornerRadius, Math.min(W, H) / 2 - 0.5));
      const sa4 = { top: sa, right: sa, bottom: sa, left: sa };
      const face = G.roundedRect(W, H, r, sa4);
      const Pf = G.perimeter(face.pts);
      const lz0 = W - 2 * r;
      // A tapered front is the face inset all round; the zipper then stays on the top's straight.
      const t = shaped ? Math.max(0, Math.min(p.frontInset || 0, Math.min(W, H) / 2 - 15)) : 0;
      const maxDrop = Math.max(0, (Pf / 2 - lz0) / 2 - 10);
      const drop = t > 0 ? 0 : Math.max(0, Math.min(p.zipDrop || 0, maxDrop));
      zipSpan = zipStripLen = lz0 + 2 * drop;
      const Lg = Pf - zipStripLen;
      // Notches: top centre, zipper panel ends, bottom corners and base centre.
      const sCorner = (w, h, rr) => w / 2 - rr + Math.PI * rr / 2 + (h - 2 * rr) + Math.PI * rr / 4;
      const sBR = sCorner(W, H, r);
      const sBL = Pf - sBR;
      add(P.piece({
        id: 'face', name: t > 0 ? 'Back face' : 'Front / back face', qty: t > 0 ? 1 : 2, shape: face,
        notches: [0, zipStripLen / 2, Pf - zipStripLen / 2, sBR, Pf / 2, sBL].map((s) => ({ s })),
        isRect: r === 0
      }));
      const gx = [sBR, Pf / 2, sBL].map((s) => s - zipStripLen / 2);
      if (!shaped) {
        add(P.piece({
          id: 'gusset', name: 'Side + base gusset', grain: 'horizontal',
          shape: G.rect(Lg, D, sa, sa, sa, sa),
          notches: gx.flatMap((x) => [{ x, y: 0 }, { x, y: D }]), isRect: true
        }));
        out.hosts.front = { pieceId: 'face', cx: W / 2, top: 0, dir: 1 };
        out.hosts.back = out.hosts.front;
        wrapIn = { back: { run: P.edgePath(face, [zipStripLen / 2, Pf - zipStripLen / 2]), close: P.edgePath(face, [Pf - zipStripLen / 2, zipStripLen / 2]) }, front: null, widths: [[0, D], [0.5, D]] };
        seam('Zipper panel ends to gusset', D, 2, true, E('gusset', 'left'), [E('zstrip', 'right'), zip, E('zstrip', 'left')]);
        // Face all round from one end of the zipper panel: gusset, then the zipper panel strip.
        seam('Face to gusset + zipper panel', Pf, 2, true, E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]),
          [E('gusset', 'top'), E('zstrip', 'bottom')]);
        out.specs.push(['Gusset length (finished)', f(Lg)]);
      } else {
        // Corners and base centre on a face's gusset run, from the zipper panel round.
        const keys = (w, h, rr, d) => [[w - rr, 0], [w, rr], [w, h - rr], [w - rr, h], [w / 2, h], [rr, h], [0, h - rr], [0, rr], [rr, 0]]
          .map(([x, y]) => ({ x: x + d, y: y + d }));
        const back = { run: P.edgePath(face, [zipStripLen / 2, Pf - zipStripLen / 2]), close: P.edgePath(face, [Pf - zipStripLen / 2, zipStripLen / 2]), keys: keys(W, H, r, 0) };
        let front = null, ff = null, a = zipStripLen, Pa = Pf, sa1 = sBR, Wf = W, rf = r;
        if (t > 0) {
          Wf = W - 2 * t; rf = Math.max(0, r - t);
          ff = G.roundedRect(Wf, H - 2 * t, rf, sa4);
          Pa = G.perimeter(ff.pts); a = Wf - 2 * rf; sa1 = sCorner(Wf, H - 2 * t, rf);
          front = { run: G.translate(P.edgePath(ff, [a / 2, Pa - a / 2]), t, t), close: G.translate(P.edgePath(ff, [Pa - a / 2, a / 2]), t, t), keys: keys(Wf, H - 2 * t, rf, t) };
          add(P.piece({ id: 'front', name: 'Front face', qty: 1, shape: ff,
            notches: [0, a / 2, Pa - a / 2, sa1, Pa / 2, Pa - sa1].map((s) => ({ s })), isRect: rf === 0 }));
        }
        const tSide = BD.gusset.along(back.run, { x: W, y: H / 2 }) / Lg;
        const widths = BD.gusset.stations(p, D, tSide, z.exposed + 6);
        wrapIn = { back, front, widths };
        const g = BD.gusset.join(back, front, widths, sa4);
        add(P.piece({ id: 'gusset', name: 'Side + base gusset', grain: 'horizontal', shape: g.shape,
          notches: g.notches([sa1, Pa / 2, Pa - sa1].map((s) => s - a / 2), gx) }));
        out.hosts.front = { pieceId: t > 0 ? 'front' : 'face', cx: Wf / 2, top: 0, dir: 1 };
        out.hosts.back = { pieceId: 'face', cx: W / 2, top: 0, dir: 1 };
        // The zipper panel spans the gusset's end. A front narrower across its
        // straight top (inset past the corner radius) makes its strips trapezoids.
        zipW = g.ends[0];
        ws = (zipW - z.exposed) / 2;
        if (Math.abs(zipStripLen - a) > 1e-6) {
          const lz = (a + zipStripLen) / 2, dx = (zipStripLen - a) / 4;
          ws = Math.sqrt(Math.max(0, ws * ws - dx * dx));
          trap = { a, b: zipStripLen, lz, dx };
          zipSpan = lz;
        }
        if (ws < 8) out.warnings.push(`Zipper panel strips are only ${f(ws)} wide — widen the gusset at the zipper or use a smaller zipper.`);
        const zF = trap ? 'zstripF' : 'zstrip', zB = trap ? 'zstripB' : 'zstrip';
        seam('Zipper panel ends to gusset', zipW, 2, true, E('gusset', 'left'), [E(zF, 'right'), zip, E(zB, 'left')]);
        if (front) {
          seam('Front face to gusset + zipper panel', Pa, 1, true, E('front', [a / 2, a / 2 + Pa]), [E('gusset', 'top'), E(zF, 'bottom')]);
          seam('Back face to gusset + zipper panel', Pf, 1, true, E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]), [Rv('gusset', 'bottom'), E(zB, 'bottom')]);
        } else {
          seam('Face to gusset + zipper panel', Pf, 2, true, E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]), [E('gusset', 'top'), E('zstrip', 'bottom')]);
        }
        out.specs.push(['Gusset length (finished)', front ? `${f(Pa - a)} front edge, ${f(Lg)} back edge` : f(Lg)]);
        out.specs.push(['Gusset width', `${f(widths[0][1])} at the zipper, ${f(widths[1][1])} at the sides, ${f(widths[2][1])} at the base`]);
        if (t > 0) out.specs.push(['Front face', `${f(t)} smaller each side than the back`]);
      }
      if (drop > 0) out.specs.push(['Zipper drop down each side', f(drop)]);
    }

    if (wrapIn) {
      mock3d = { wrap: BD.gusset.form(wrapIn.back, wrapIn.front, wrapIn.widths, {
        ids: { back: 'face', front: wrapIn.front ? 'front' : 'face', gusset: 'gusset', topFront: trap ? 'zstripF' : 'zstrip', topBack: trap ? 'zstripB' : 'zstrip' },
        top: 'zip', zip: z.exposed
      }) };
    }
    if (trap) {
      // Front and back strips: zipper edge lz on top, face edge a (front) or b (back) below.
      const strip = (id, name, edge) => {
        const d = (trap.lz - edge) / 2;
        const shape = G.builder(0, 0).line(trap.lz, 0, z.zipSA).line(trap.lz - d, ws, sa).line(d, ws, sa).close(sa);
        add(P.piece({ id, name, qty: 1, grain: 'horizontal', note: 'Zipper edge is the top (smaller allowance).',
          shape: G.nameEdges(shape, { top: [0, 1], right: [1, 2], bottom: [2, 3], left: [3, 4] }),
          notches: [{ x: trap.lz / 2, y: 0 }, { x: trap.lz / 2, y: ws }] }));
      };
      strip('zstripF', 'Zipper panel strip — front', trap.a);
      strip('zstripB', 'Zipper panel strip — back', trap.b);
      out.specs.push(['Zipper panel', `${f(ws)} strip + ${f(z.exposed)} zipper + ${f(ws)} strip; ${f(trap.a)} at the front, ${f(trap.b)} at the back`]);
      seam('Zipper to panel strips (topstitch)', trap.lz, 2, false, E('zstripF', 'top'), Rv('zstripB', 'top'));
    } else {
      add(P.piece({
        id: 'zstrip', name: 'Zipper panel strip', qty: 2, grain: 'horizontal',
        shape: G.rect(zipStripLen, ws, z.zipSA, sa, sa, sa),
        notches: [{ x: zipStripLen / 2, y: 0 }, { x: zipStripLen / 2, y: ws }], isRect: true,
        note: 'Zipper edge is the top (smaller allowance).'
      }));
      out.specs.push(['Zipper panel', `${f(ws)} strip + ${f(z.exposed)} zipper + ${f(ws)} strip = ${f(zipW)}`]);
      seam('Zipper to panel strips (topstitch)', zipStripLen, 2, false, E('zstrip', 'top'), Rv('zstrip', 'top'));
    }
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
    mock3d = { ids: { front: 'panel', back: 'panel', left: 'panel', right: 'panel', base: 'panel', top: 'panel' } };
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

  out.mockup = Object.assign({ type: p.construction === 'boxedCorners' ? 'boxedTop' : 'box', W, D, H, zip: true, zipW: z.exposed }, mock3d);
  return out;
};
