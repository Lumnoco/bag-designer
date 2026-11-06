// Shared building blocks for the design generators: pattern pieces,
// zipper maths, pockets, webbing, seams.
window.BD = window.BD || {};

BD.parts = (function () {
  const G = BD.geom;

  // Typical coil zipper dimensions (mm). Tape = total tape width,
  // chain = width of the coil teeth. Editable via the "tape width" field.
  const ZIPPERS = {
    '#3': { tape: 24, chain: 4.5 },
    '#5': { tape: 30, chain: 6 },
    '#8': { tape: 36, chain: 7.5 },
    '#10': { tape: 38, chain: 9 }
  };

  function zipper(p) {
    const z = ZIPPERS[p.zipSize] || ZIPPERS['#5'];
    const tape = p.zipTape > 0 ? p.zipTape : z.tape;
    const chain = p.zipChain > 0 ? p.zipChain : z.chain;
    const tapeSide = (tape - chain) / 2;
    // Fabric raw edge sits at the tape edge; stitching leaves `reveal` of tape
    // showing either side of the coil.
    const zipSA = Math.max(3, tapeSide - p.zipReveal);
    const exposed = chain + 2 * p.zipReveal;
    return { size: p.zipSize, tape, chain, tapeSide, zipSA, exposed };
  }

  // Coil length + end tabs for a zipper that must span `span` (seam line to
  // seam line) with ends caught in seams of allowance `sa`.
  // Paper guide for an item cut from a roll (zipper, webbing): printed on
  // request as a strip of its width and cut length (BD.output.guides). `ticks`
  // are [distance from the start, label] for the lengths that matter.
  const guide = (label, w, ticks) => ({ label, w, marks: ticks.map(([at, name]) => ({ at, label: name })) });

  function zipperRun(p, span, sa, label) {
    const z = zipper(p);
    const out = { hardware: [], pieces: [] };
    const pulls = p.zipPulls || 1;
    const onZip = { how: 'applied', onto: 'zipper' };   // end tabs wrap the zipper's ends (BD.sew)
    if (p.zipEnds === 'tabs') {
      const t = p.tabLength, tuck = 10;
      const coil = span - 2 * t + 2 * tuck;
      out.coil = coil;
      out.hardware.push({ item: `${z.size} coil zipper — ${label}`, qty: 1, length: coil, note: `Visible coil ${fmtRaw(span - 2 * t, p.units)} between tabs; ${pulls} pull${pulls > 1 ? 's' : ''}`,
        guide: guide(`Zipper guide — ${label}`, z.tape, [[tuck, 'tab edge'], [coil / 2, 'centre'], [coil - tuck, 'tab edge']]) });
      out.pieces.push(piece({
        id: 'ztab-' + label.replace(/\W+/g, ''), name: `Zipper end tab (${label})`, qty: 2,
        shape: G.rect(z.tape + 12, 2 * (t + sa + tuck), 0, 0, 0, 0),
        note: `Fold in half over coil end (${tuck} mm tuck), topstitch, trim flush with tape.`,
        marks: [{ type: 'line', x1: 0, y1: t + sa + tuck, x2: z.tape + 12, y2: t + sa + tuck, style: 'fold', label: 'fold' }],
        isRect: true, lineable: false, sew: onZip
      }));
    } else {
      const coil = span + 2 * sa + 50;
      out.coil = coil;
      out.hardware.push({ item: `${z.size} coil zipper — ${label}`, qty: 1, length: coil, note: `Includes 25 mm trim each end. Thread ${pulls} pull${pulls > 1 ? 's' : ''} on before closing — seams act as stops.`,
        guide: guide(`Zipper guide — ${label}`, z.tape, [[25 + sa, 'seam line'], [coil / 2, 'centre'], [coil - 25 - sa, 'seam line']]) });
    }
    out.hardware.push({ item: `${z.size} zipper pull`, qty: pulls, note: label });
    return out;
  }

  // Human-free fallback formatter used inside notes (UI reformats numbers).
  function fmtRaw(mm, units) { return BD.units.fmt(mm, units); }

  // Build a pattern piece from a finished (seam-line) shape. Cut line is the
  // outward offset by per-edge seam allowance. Everything is translated so
  // the cut outline's bbox starts at (0,0).
  function piece(o) {
    const shape = o.shape;
    const cutRaw = G.offset(shape);
    const bb = G.bbox(cutRaw);
    const tx = -bb.x, ty = -bb.y;
    const mv = (pt) => ({ x: pt.x + tx, y: pt.y + ty });
    const finished = shape.pts.map(mv);
    const cut = cutRaw.map(mv);
    const notches = (o.notches || []).map((n) => {
      const at = n.s != null ? G.pointAt(shape.pts, n.s) : G.nearestEdge(shape.pts, n.x, n.y);
      const sa = shape.sa[at.edge];
      return { x: at.x + tx, y: at.y + ty, nx: at.nx, ny: at.ny, sa };
    });
    const marks = (o.marks || []).map((m) => {
      const c = Object.assign({}, m);
      if ('x' in c) { c.x += tx; c.y += ty; }
      if ('x1' in c) { c.x1 += tx; c.y1 += ty; c.x2 += tx; c.y2 += ty; }
      if (c.pts) c.pts = c.pts.map((q) => ({ x: q.x + tx, y: q.y + ty }));
      return c;
    });
    const fb = G.bbox(shape.pts);
    return {
      id: o.id, name: o.name, qty: o.qty || 1, material: o.material || 'shell',
      finished, cut, notches, marks, saList: shape.sa, tags: shape.tags || [], edges: shape.edges || {},
      fold: o.fold || null, pair: !!o.pair, layers: o.layers || null, group: o.group || null, primary: o.primary !== false, printWith: o.printWith || null,
      w: bb.w, h: bb.h, finW: fb.w, finH: fb.h,
      grain: o.grain || 'vertical',
      isRect: !!o.isRect, lineable: o.lineable !== false,
      mirror: !!o.mirror, note: o.note || '', sew: o.sew || null, tx, ty
    };
  }

  // Front/back panel with boxed-corner cut-outs. Finished size wt x hp,
  // cut-out c (= depth/2) at the bottom corners. With fold=true this is one
  // piece of height 2*hp folded at the base, cut-outs centred on the fold.
  // Named edges: top, right, left, base; rh/rv and lh/lv are the right and
  // left cut-out's horizontal and vertical edges. Folded, the back half adds
  // right2, bottom (its top edge), left2 and the lower cut-out edges rh2/lh2.
  function boxedPanel(wt, hp, c, sa, fold) {
    const b = G.builder(0, 0);
    if (!fold) {
      b.line(wt, 0, sa.top).line(wt, hp - c, sa.side).line(wt - c, hp - c, sa.side)
        .line(wt - c, hp, sa.side).line(c, hp, sa.bottom).line(c, hp - c, sa.side)
        .line(0, hp - c, sa.side);
      return G.nameEdges(b.close(sa.side), { top: [0, 1], right: [1, 2], rh: [2, 3], rv: [3, 4], base: [4, 5], lv: [5, 6], lh: [6, 7], left: [7, 8] });
    }
    const H2 = 2 * hp;
    b.line(wt, 0, sa.top).line(wt, hp - c, sa.side).line(wt - c, hp - c, sa.side)
      .line(wt - c, hp + c, sa.side).line(wt, hp + c, sa.side).line(wt, H2, sa.side)
      .line(0, H2, sa.top).line(0, hp + c, sa.side).line(c, hp + c, sa.side)
      .line(c, hp - c, sa.side).line(0, hp - c, sa.side);
    return G.nameEdges(b.close(sa.side), { top: [0, 1], right: [1, 2], rh: [2, 3], rv: [3, 4], rh2: [4, 5], right2: [5, 6],
      bottom: [6, 7], left2: [7, 8], lh2: [8, 9], lv: [9, 10], lh: [10, 11], left: [11, 12] });
  }

  // The two sides of each boxed-panel seam. Front and back are the same
  // pattern (or the two halves of the folded one), so each seam pairs an edge
  // with its mirror. A boxed corner joins the cut-out's horizontal edges
  // (meeting at the side seam) to its vertical edges (meeting at the base).
  // Folded, one piece makes both sides, so `sew` lists the left side's seams
  // too (BD.sew): give it to the seam as its `sew`.
  function boxedSeams(id, fold) {
    const E = (e) => edge(id, e), R = (e) => rev(id, e);
    return fold
      ? { top: [E('top'), R('bottom')], side: [E('right'), R('right2')], corner: [[R('rh'), R('rh2')], E('rv')],
        sew: { side: [[E('right'), R('right2')], [R('left'), E('left2')]], corner: [[[R('rh'), R('rh2')], E('rv')], [[E('lh'), E('lh2')], R('lv')]] } }
      : { top: [E('top'), R('top')], side: [E('right'), R('left')], base: [E('base'), R('base')], corner: [[R('rh'), R('lh')], [E('rv'), E('lv')]], sew: {} };
  }

  // ---- Seam sides ----
  // A seam record is { name, length, count, bound, a, b }: a and b are the two
  // sides it joins, each one edge or a list of them sewn end to end. An edge
  // is { piece, edge, rev } (see edgePath; rev runs it against the outline) or
  // { len, label } for a stretch that isn't a piece, like the zipper between
  // two strips. b is null when the other side is tape (binding).
  const edge = (piece, e) => ({ piece, edge: e });
  const rev = (piece, e) => ({ piece, edge: e, rev: true });
  // The same edge on copy k of a piece cut more than once (BD.sew reads a
  // seam's instances from these when its `sew` list spells them out).
  const nth = (ref, k) => Object.assign({}, ref, { copy: k });

  // Stitch line of an edge on a piece (or a shape), run with the outline
  // (clockwise) or reversed: a named edge (G.nameEdges; rectangles have top/
  // right/bottom/left), an edge tag, an arc-length range [s0, s1] from the
  // outline's first point (wrapping), or the whole outline when `e` is left
  // out. Always measured on the current outline. Null if there's no such edge.
  function edgePath(pc, e, reverse) {
    const pts = pc.finished || pc.pts, n = pts.length, named = typeof e === 'string' && (pc.edges || {})[e];
    let path;
    if (e == null) path = pts.concat([pts[0]]);
    else if (named) {
      path = [];
      for (let k = named[0]; k <= (named[1] > named[0] ? named[1] : named[1] + n); k++) path.push(pts[k % n]);
    } else if (Array.isArray(e)) {
      const L = G.perimeter(pts), s0 = ((e[0] % L) + L) % L;
      const len = e[1] > e[0] ? Math.min(L, e[1] - e[0]) : e[1] - e[0] + L;
      path = G.subPath(pts.concat(pts, [pts[0]]), s0, s0 + len);
    } else {
      path = G.tagPath({ pts, tags: pc.tags }, e);
      if (!path.length) return null;
    }
    return reverse ? path.reverse() : path;
  }
  // Stitch length of an edge, e.g. edgeLength(face, 'gusset') to size a gusset to a face.
  function edgeLength(pc, e) {
    const path = edgePath(pc, e);
    return path ? G.polyLength(path) : 0;
  }

  // ---- Piece marks (drawn by BD.render.prims; see README "Piece marks") ----
  // Drill mark: a punch-through dot for where a stitch starts or ends or an
  // item sits (handle ends, pen loops, pocket corners). Piece coordinates, so
  // generators place it like any mark. Shown when the "Drill marks" setting is
  // on; BD.marks.apply drops them otherwise, so generators can always add them.
  const drill = (x, y, label) => (label ? { type: 'drill', x, y, label } : { type: 'drill', x, y });
  // Pleat: the crease (x1,y1)-(x2,y2), the line it folds onto (the crease moved
  // by dx,dy) and arrows from one to the other. Plain folds stay
  // { type: 'line', style: 'fold' }; add `to: { x, y }` to one for arrows only.
  const pleat = (x1, y1, x2, y2, dx, dy, label) => ({ type: 'pleat', x1, y1, x2, y2, to: { x: dx, y: dy }, label });

  // Webbing handle placement: two rectangles per handle hanging below the top,
  // with drill marks at the corners of each free end (one dot on narrow webbing).
  function handleMarks(centerX, topY, spacing, webW, attach, dir) {
    dir = dir || 1;
    const marks = [];
    for (const sx of [-1, 1]) {
      const cx = centerX + sx * spacing / 2;
      const y = dir > 0 ? topY : topY - attach, end = dir > 0 ? y + attach : y;
      marks.push({ type: 'rect', x: cx - webW / 2, y, w: webW, h: attach, label: 'handle', style: 'place' });
      if (webW >= 8) marks.push(drill(cx - webW / 2, end), drill(cx + webW / 2, end));
      else marks.push(drill(cx, end));
    }
    return marks;
  }

  // Pockets. hosts: { front: {pieceId, cx, top, dir}, back: {...} }
  // Returns pieces to add and marks keyed by host piece id.
  function pockets(p, hosts) {
    const out = { pieces: [], marks: {}, seams: [], hardware: [], warnings: [] };
    (p.pockets || []).forEach((pk, i) => {
      const host = hosts[pk.panel] || hosts.front;
      if (!host) return;
      const n = i + 1;
      const label = `Pocket ${n}`;
      const material = BD.bagFabrics.pocketRole(pk);
      const top = host.dir > 0 ? host.top + pk.offset : host.top - pk.offset - pk.h;
      const x0 = host.cx - pk.w / 2;
      // A host can keep pockets below a seam (a split face's Front B).
      if (host.below != null && host.dir > 0 && top < host.below)
        out.warnings.push(`${label} starts above ${host.belowName}: move it down at least ${BD.units.fmt(host.below - top, p.units)}.`);
      (out.marks[host.pieceId] = out.marks[host.pieceId] || []).push(
        { type: 'rect', x: x0, y: top, w: pk.w, h: pk.h, label, style: 'place' },
        drill(x0, top), drill(x0 + pk.w, top), drill(x0, top + pk.h), drill(x0 + pk.w, top + pk.h));
      const sideSA = p.sa;
      const onto = { how: 'applied', onto: host.pieceId };   // topstitched onto its face (BD.sew)
      if (pk.type === 'zip') {
        const z = zipper(p);
        const upper = 20;
        const lowerH = pk.h - upper - z.exposed;
        out.pieces.push(piece({ id: `pk${n}u`, name: `${label} — upper facing`, material, shape: G.rect(pk.w, upper, sideSA, sideSA, z.zipSA, sideSA), isRect: true, lineable: false, sew: onto }));
        out.pieces.push(piece({ id: `pk${n}l`, name: `${label} — pocket body`, material, shape: G.rect(pk.w, Math.max(lowerH, 10), z.zipSA, sideSA, sideSA, sideSA), isRect: true, lineable: false, sew: onto }));
        const zl = pk.w + 2 * sideSA + 20;
        out.hardware.push({ item: `${z.size} coil zipper — ${label}`, qty: 1, length: zl, note: 'Ends caught in pocket side seams',
          guide: guide(`Zipper guide — ${label}`, z.tape, [[10 + sideSA, 'seam line'], [zl / 2, 'centre'], [zl - 10 - sideSA, 'seam line']]) });
        out.hardware.push({ item: `${z.size} zipper pull`, qty: 1, note: label });
        out.seams.push({ name: `${label} zipper`, length: pk.w, count: 2, bound: false, a: edge(`pk${n}u`, 'bottom'), b: edge(`pk${n}l`, 'top'), zip: pk.w });
      } else {
        const topAllow = p.seamFinish === 'bound' ? 0 : (p.hemDepth + p.hemTurn);
        out.pieces.push(piece({
          id: `pk${n}`, name: `${label} — slip`, material, shape: G.rect(pk.w, pk.h, topAllow, sideSA, sideSA, sideSA),
          isRect: true, lineable: false, sew: onto,
          note: p.seamFinish === 'bound' ? 'Bind top edge before attaching.' : 'Hem top edge before attaching.',
          marks: topAllow ? [{ type: 'line', x1: 0, y1: 0, x2: pk.w, y2: 0, style: 'fold', label: 'hem fold' }] : []
        }));
        if (p.seamFinish === 'bound') out.seams.push({ name: `${label} top edge (binding)`, length: pk.w, count: 1, bound: true, a: edge(`pk${n}`, 'top'), b: null });
      }
    });
    return out;
  }

  // Webbing loops / D-ring tabs and optional adjustable shoulder strap.
  function webbingExtras(p) {
    const hw = [];
    if (p.loopCount > 0) {
      const ll = 2 * (p.loopLength + p.sa);
      hw.push({ item: `Webbing ${fmtRaw(p.webWidth, p.units)} — loop tabs`, qty: p.loopCount, length: ll, note: 'Fold in half, baste into seam',
        guide: guide('Webbing loop guide', p.webWidth, [[ll / 2, 'fold']]) });
      if (p.loopDring) hw.push({ item: 'D-ring', qty: p.loopCount, note: `${fmtRaw(p.webWidth, p.units)} inside width` });
    }
    if (p.strap) {
      hw.push({ item: `Webbing ${fmtRaw(p.webWidth, p.units)} — adjustable strap`, qty: 1, length: p.strapLength + 150, note: 'Max length + 150 mm for slider and hook folds',
        guide: guide('Strap webbing guide', p.webWidth, [[p.strapLength, 'max length (rest is for the folds)']]) });
      hw.push({ item: 'Swivel snap hook', qty: 2 });
      hw.push({ item: 'Strap slider (tri-glide)', qty: 1 });
      if (!p.loopDring || p.loopCount < 2) hw.push({ item: 'D-ring + tab (for strap)', qty: 2, note: 'Add 2 loop tabs if not already counted' });
    }
    return hw;
  }

  return { ZIPPERS, zipper, zipperRun, piece, boxedPanel, boxedSeams, edge, rev, nth, edgePath, edgeLength, drill, pleat, guide, handleMarks, pockets, webbingExtras };
})();
