// Roll-top dry bag / drawcord stuff sack.
// Base: round (diameter), oval (L x Wd), rect (L x Wd, corner radius) or
// boxed corners. H = usable body height (below the roll zone).
window.BD = window.BD || {};
BD.designs = BD.designs || {};

BD.designs.rolltop = function (p, lining) {
  const G = BD.geom, P = BD.parts;
  const f = (mm) => BD.units.fmt(mm, p.units);
  const { sa, H } = p;
  const out = { pieces: [], seams: [], hardware: [], specs: [], warnings: [], hosts: {} };
  const add = (pc) => out.pieces.push(pc);
  // a, b: the two sides the seam joins (see BD.parts.edgePath).
  const seam = (name, length, count, bound, a, b) => out.seams.push({ name, length, count, bound, a, b });
  const E = P.edge, Rv = P.rev;
  const last = () => out.seams[out.seams.length - 1];
  let topEdges, topCount = 1;   // the open top's edges, channel-hemmed or sewn to the lining (BD.sew)

  const roll = p.closure === 'rolltop';
  const pack = BD.designs.rolltop.backpack(p);   // backpack carry (KEV-406): a separate back panel, straps and a back pad
  const R = roll ? p.rollAllowance : 0;
  const Hb = H + R;
  const topAllow = lining ? sa : p.channelWidth + p.hemTurn;
  const channelMarks = (x0, x1, y, dir) => lining ? [] : [
    { type: 'line', x1: x0, y1: y, x2: x1, y2: y, style: 'fold', label: roll ? 'stiffener channel fold' : 'drawcord channel fold' },
    ...(p.hemTurn > 0 ? [{ type: 'line', x1: x0, y1: y - dir * p.channelWidth, x2: x1, y2: y - dir * p.channelWidth, style: 'fold', label: 'turn under' }] : [])
  ];
  const rollMark = (x0, x1, y) => roll ? [{ type: 'line', x1: x0, y1: y, x2: x1, y2: y, style: 'place', label: 'roll zone above' }] : [];

  let C, area, mock, ids;
  const shape = p.baseShape;

  if (shape === 'boxedCorners') {
    const L = p.baseL, D = p.baseWd;
    const wt = L + D, hp = Hb + D / 2, c = D / 2;
    const fold = !!p.bottomFold;
    const marks = [...channelMarks(0, wt, 0, 1), ...rollMark(0, wt, R)];
    if (fold) marks.push({ type: 'line', x1: 0, y1: hp, x2: wt, y2: hp, style: 'fold', label: 'fold (base)' },
      ...channelMarks(0, wt, 2 * hp, -1), ...rollMark(0, wt, 2 * hp - R));
    add(P.piece({ id: 'panel', name: fold ? 'Body (folded at base)' : 'Front / back panel', qty: fold ? 1 : 2, marks,
      shape: P.boxedPanel(wt, hp, c, { top: topAllow, side: sa, bottom: sa }, fold) }));
    out.hosts.front = { pieceId: 'panel', cx: wt / 2, top: R, dir: 1 };
    out.hosts.back = fold ? { pieceId: 'panel', cx: wt / 2, top: 2 * hp - R, dir: -1 } : out.hosts.front;
    ids = { front: 'panel', back: 'panel', left: 'panel', right: 'panel', base: 'panel' };
    C = 2 * wt; area = L * D;
    out.specs.push(['Base (approx.)', `${f(L)} × ${f(D)}`]);
    out.specs.push(['Boxed-corner cut-out', `${f(c)} square (from raw edges)`]);
    const bx = P.boxedSeams('panel', fold);
    if (pack && !fold) {
      // The back carries the straps, so it is its own piece: front and back, one each.
      const fr = out.pieces[out.pieces.length - 1];
      const bk = Object.assign({}, fr, { id: 'back', name: 'Back panel', qty: 1, notches: fr.notches.slice(), marks: fr.marks.slice() });
      Object.assign(fr, { name: 'Front panel', qty: 1 });
      add(bk);
      out.hosts.back = { pieceId: 'back', cx: wt / 2, top: R, dir: 1 };
      ids.back = 'back';
      seam('Side seams', hp - c, 2, true, E('panel', 'right'), Rv('back', 'left'));
      last().sew = [[E('panel', 'right'), Rv('back', 'left')], [E('back', 'right'), Rv('panel', 'left')]];
      seam('Base seam', wt - 2 * c, 1, true, E('panel', 'base'), Rv('back', 'base'));
      seam('Boxed corners', D, 2, true, [Rv('panel', 'rh'), Rv('back', 'lh')], [E('panel', 'rv'), E('back', 'lv')]);
      last().sew = [[[Rv('panel', 'rh'), Rv('back', 'lh')], [E('panel', 'rv'), E('back', 'lv')]], [[Rv('back', 'rh'), Rv('panel', 'lh')], [E('back', 'rv'), E('panel', 'lv')]]];
      topEdges = [E('panel', 'top'), E('back', 'top')];
    } else {
      seam('Side seams', hp - c, 2, true, ...bx.side);
    if (bx.sew.side) last().sew = bx.sew.side;
      if (!fold) seam('Base seam', wt - 2 * c, 1, true, ...bx.base);
      seam('Boxed corners', D, 2, true, ...bx.corner);
    if (bx.sew.corner) last().sew = bx.sew.corner;
      topEdges = bx.top;
    }
    mock = { type: 'box', W: L, D, H: Hb, open: true };
  } else {
    let base, notchS;
    if (shape === 'rect') {
      const L = p.baseL, Wd = p.baseWd;
      const r = Math.max(0, Math.min(p.cornerRadius, Math.min(L, Wd) / 2 - 0.5));
      base = G.roundedRect(L, Wd, r, { top: sa, right: sa, bottom: sa, left: sa });
      C = G.perimeter(base.pts);
      const s1 = L / 2 - r + Math.PI * r / 4;
      const s2 = L / 2 - r + Math.PI * r / 2 + (Wd - 2 * r) / 2;
      const s3 = L / 2 - r + Math.PI * r / 2 + (Wd - 2 * r) + Math.PI * r / 4;
      notchS = [0, s1, s2, s3, C / 2, C - s3, C - s2, C - s1];
      area = L * Wd - (4 - Math.PI) * r * r;
      out.specs.push(['Base', `${f(L)} × ${f(Wd)}${r ? `, ${f(r)} corners` : ''}`]);
      mock = { type: 'box', W: L, D: Wd, H: Hb, open: true, r };
      ids = { side: 'body', base: 'base' };
    } else {
      const a = shape === 'oval' ? p.baseL / 2 : p.baseDiameter / 2;
      const b = shape === 'oval' ? p.baseWd / 2 : a;
      base = G.ellipse(a, b, sa, 144, 0);
      C = shape === 'oval' ? G.ellipsePerimeter(a, b) : 2 * Math.PI * a;
      notchS = [0, C / 4, C / 2, 3 * C / 4];
      area = Math.PI * a * b;
      out.specs.push(['Base', shape === 'oval' ? `${f(2 * a)} × ${f(2 * b)} oval` : `${f(2 * a)} diameter`]);
      mock = { type: 'cyl', rx: a, ry: b, H: Hb };
      ids = { side: 'body', base: 'base' };
    }
    // Base notches: use the sampled outline's own perimeter so marks land exactly.
    const Cp = G.perimeter(base.pts);
    add(P.piece({ id: 'base', name: 'Base', shape: base, isRect: false, notches: notchS.map((s) => ({ s: s * Cp / C })),
      note: 'Notch 0 = body seam. Match remaining notches to body notches.' }));

    const panels = p.bodyPanels === 2 && !pack ? 2 : 1;   // backpack: one body tube, its back is opposite the seam
    const Wb = C / panels;
    const bodyNotches = notchS.filter((s) => s > 0.5 && s < Wb - 0.5).map((x) => ({ x, y: Hb }));
    add(P.piece({
      id: 'body', name: panels === 2 ? 'Body panel (half)' : 'Body tube', qty: panels,
      shape: G.rect(Wb, Hb, topAllow, sa, sa, sa), notches: bodyNotches, isRect: true,
      marks: [...channelMarks(0, Wb, 0, 1), ...rollMark(0, Wb, R)]
    }));
    out.hosts.front = { pieceId: 'body', cx: Wb / 2, top: R, dir: 1 };
    out.hosts.back = out.hosts.front;
    seam('Body vertical seam', Hb, panels, true, E('body', 'right'), Rv('body', 'left'));
    topEdges = E('body', 'top'); topCount = panels;
    // Base all round from notch 0 (the body seam), against the body's bottom edge(s) left to right.
    seam('Base to body', C, 1, true, E('base'), panels === 2 ? [Rv('body', 'bottom'), Rv('body', 'bottom')] : Rv('body', 'bottom'));
  }

  out.finishes = [lining ? { name: 'Top edge (to the shell)', how: 'lining', edges: topEdges, count: topCount, opening: 'Top opening' }
    : { name: roll ? 'Stiffener channel' : 'Drawcord channel', how: 'hem', edges: topEdges, count: topCount, opening: 'Top opening' }];

  out.specs.push(['Body circumference', f(C)]);
  out.specs.push(['Body height', `${f(H)} usable${roll ? ` + ${f(R)} roll zone = ${f(Hb)}` : ''}`]);
  out.specs.push(['Volume (approx.)', `${(area * H / 1e6).toFixed(1)} L`]);
  if (roll && R < 3 * p.channelWidth) out.warnings.push(`Roll zone (${f(R)}) is less than 3× the stiffener channel — aim for at least 3 full rolls for water resistance.`);

  if (!lining) {
    if (roll) {
      const stiff = C / 2 - 2 * sa - 10;
      out.hardware.push({ item: 'Stiffener strip (HDPE / plastic)', qty: 2, length: stiff, note: `${f(Math.max(0, p.channelWidth - 4))} wide — one per side of the flattened top` });
      out.hardware.push({ item: `Side-release buckle ${f(p.webWidth)}`, qty: 1 });
      out.hardware.push({ item: `Webbing ${f(p.webWidth)} — buckle tabs`, qty: 2, length: p.rollStrapLength + 50, note: 'One at each end of the channel; male on one, female on the other',
        guide: P.guide('Buckle tab webbing guide', p.webWidth, [[p.rollStrapLength, 'strap length (rest is for the fold)']]) });
    } else {
      out.hardware.push({ item: 'Drawcord', qty: 1, length: C + 400, note: 'Circumference + 200 mm tails each side' });
      out.hardware.push({ item: 'Cord lock', qty: 1 });
      out.specs.push(['Cord exit', `Stop the vertical seam at the channel fold — leave ${f(p.channelWidth)} open`]);
    }
    out.hardware.push(...P.webbingExtras(p));
  }

  // ---- Backpack carry (KEV-406): straps, haul loop, back pad and sternum strap ----
  if (p.carry === 'backpack' && !pack && !lining) {
    out.warnings.push('Backpack carry needs the roll-top + buckle closure on a rectangular or boxed-corner base — no straps drafted.');
  }
  if (pack && !lining) {
    const web = p.webWidth, bb = out.hosts.back, hp0 = out.pieces.find((pc) => pc.id === bb.pieceId);
    const L = p.baseL, r = shape === 'rect' ? Math.max(0, Math.min(p.cornerRadius, Math.min(p.baseL, p.baseWd) / 2 - 0.5)) : 0;
    const flat = shape === 'rect' ? L - 2 * r : L;   // the back's flat width
    const yAt = (d) => bb.top + bb.dir * d;   // d: how far below the roll line
    const boxX = (cx, w, d0, d1) => ({ x: cx - w / 2, y: Math.min(yAt(d0), yAt(d1)), w, h: Math.abs(d1 - d0) });
    const put = (m) => hp0.marks.push(Object.assign({}, m, { x: m.x + hp0.tx, y: m.y + hp0.ty }));
    const place = (cx, w, d0, d1, label) => put(Object.assign({ type: 'rect', style: 'place', label }, boxX(cx, w, d0, d1)));
    const dropT = Math.max(0, p.packAnchorDrop), boxLen = Math.max(50, 2 * web);
    const sp = Math.max(web + 10, Math.min(p.packAnchorSpacing, flat - web - 20));
    const nextTo = shape === 'rect' ? 'the base seam' : 'the corner cut-outs';
    const botX = flat / 2 - web / 2 - 12;
    const padded = p.packStrapWidth > web + 3, sw = Math.max(p.packStrapWidth, web);
    const tabOut = Math.max(25, web), tabLen = 2 * (tabOut + sa), strapLen = Math.max(200, p.packStrapLength);
    if (sp < p.packAnchorSpacing - 0.5) out.warnings.push(`The back is only ${f(flat)} wide flat: strap anchors pulled in to ${f(sp)} apart.`);
    if (flat < 2 * web + 40) out.warnings.push('The back is too narrow for two straps — widen the base length.');
    if ((p.pockets || []).length && shape === 'rect') out.warnings.push('Backpack carry on a rectangular base: front and back pockets share the one body piece — use boxed corners for a separate front.');

    // Placement marks on the back (finished coordinates): top anchors, haul loop, bottom tabs, back pad.
    [-1, 1].forEach((sgn) => place(bb.cx + sgn * sp / 2, web, dropT, dropT + boxLen, 'strap anchor (top)'));
    // The bottom tab: rect base — caught in the base seam (its end points out of the seam); boxed — box-stitched just above the corner cut-out.
    [-1, 1].forEach((sgn) => place(bb.cx + sgn * botX, web, shape === 'rect' ? H - 25 : H - 40, shape === 'rect' ? H : H - 5, shape === 'rect' ? 'bottom tab (in base seam)' : 'bottom tab (box-stitch)'));
    out.specs.push(['Backpack carry', `Two ${padded ? f(sw) + ' padded straps on ' + f(web) + ' webbing' : f(web) + ' webbing straps'}, ${f(strapLen)} max`]);
    out.specs.push(['Strap anchors', `${f(dropT)} below the roll line, ${f(sp)} apart; bottom tabs ${f(2 * botX)} apart at ${nextTo}`]);

    out.hardware.push({ item: `Webbing ${f(web)} — shoulder strap`, qty: 2, length: strapLen + sa + 150, note: `Max length ${f(strapLen)} + seam allowance + 150 mm for the top box-stitch and the ladder-lock fold`,
      guide: P.guide('Shoulder strap webbing guide', web, [[boxLen, 'top box-stitch'], [strapLen, 'max length (rest is for the ladder-lock fold)']]) });
    out.hardware.push({ item: `Webbing ${f(web)} — bottom tab`, qty: 2, length: tabLen, note: `Fold round the ladder-lock's bar; ${shape === 'rect' ? 'both ends in the base seam' : 'box-stitch both ends above the corner'}`,
      guide: P.guide('Bottom tab guide', web, [[sa, 'seam line'], [tabLen / 2, 'fold (ladder-lock bar)'], [tabLen - sa, 'seam line']]) });
    out.hardware.push({ item: `Ladder-lock ${f(web)}`, qty: 2, note: 'On the bottom tabs: the strap\'s free end threads through to adjust' });
    if (padded) {
      const PL = Math.round(Math.min(0.7 * strapLen, 500)), w = sw;
      out.pieces.push(P.piece({ id: 'strappad', name: 'Shoulder strap pad', qty: 4, grain: 'horizontal', shape: G.rect(PL, w, sa, sa, sa, sa), isRect: true, lineable: false, sew: { how: 'applied', onto: 'strap' },
        notches: [{ x: PL / 2, y: 0 }, { x: PL / 2, y: w }], note: 'Two layers round the foam on each strap; leave the ends open for the webbing.' }));
      out.pieces.push(P.piece({ id: 'strapfoam', name: 'Shoulder strap foam', qty: 2, material: 'padding', grain: 'horizontal', shape: G.rect(PL - 6, w - 6, 0, 0, 0, 0), isRect: true, lineable: false, sew: { how: 'inserted' },
        note: 'No seam allowance: 3 mm inside the pad\'s stitch line.' }));
      seam('Strap pad long edges', PL, 4, true, E('strappad', 'top'), Rv('strappad', 'bottom'));
      last().sew = [0, 1, 2, 3].map((k) => [P.nth(E('strappad', 'top'), k), P.nth(Rv('strappad', 'bottom'), k ^ 1)]);   // two pads of two layers
      out.specs.push(['Strap pads', `${f(PL)} × ${f(w)}, slide on the straps`]);
    }
    if (p.packHaul) {
      const HL = 250;
      place(bb.cx, web, dropT, dropT + boxLen, 'haul loop');
      out.hardware.push({ item: `Webbing ${f(web)} — haul loop`, qty: 1, length: HL, note: 'Fold in half; both ends box-stitched together at the haul-loop mark',
        guide: P.guide('Haul loop guide', web, [[boxLen, 'box-stitch'], [HL - boxLen, 'box-stitch']]) });
    }
    if (p.packBackPad) {
      const d0 = dropT + boxLen + 15, d1 = H - 30, ph = d1 - d0, pw = Math.max(40, flat - 40);
      if (ph < 80) out.warnings.push('No room for the back pad between the anchors and the base — raise the height or move the anchors up.');
      else {
        const rr = Math.min(15, ph / 4, pw / 4), sa0 = { top: 0, right: 0, bottom: 0, left: 0 };
        out.pieces.push(P.piece({ id: 'backpanel', name: 'Back panel cover', shape: G.roundedRect(pw, ph, rr, { top: sa, right: sa, bottom: sa, left: sa }), lineable: false, sew: { how: 'applied', onto: bb.pieceId },
          note: 'Two layers (or spacer mesh) round the foam; sew to the back after the strap anchors are stitched, covering their ends.' }));
        out.pieces.push(P.piece({ id: 'backfoam', name: 'Back panel foam', material: 'padding', shape: G.roundedRect(pw - 6, ph - 6, Math.max(0, rr - 3), sa0), lineable: false, sew: { how: 'inserted' },
          note: 'No seam allowance: 3 mm inside the cover\'s stitch line.' }));
        place(bb.cx, pw, d0, d1, 'back panel');
        out.specs.push(['Back panel', `${f(pw)} × ${f(ph)} foam pad on the back, over the strap anchors`]);
      }
    }
    if (p.packSternum) {
      out.hardware.push({ item: `Webbing ${f(Math.min(web, 20))} — sternum strap`, qty: 2, length: 330, note: 'Each half ends in a loop that slides on a shoulder strap; the other end takes the buckle half' },
        { item: `Sternum buckle ${f(Math.min(web, 20))}`, qty: 1, note: 'Side-release; slides up and down the straps' });
      out.specs.push(['Sternum strap', 'Two short tabs that slide on the shoulder straps, joined by a buckle']);
    }
  }

  out.mockup = Object.assign(mock, { roll: R, closure: p.closure, ids, pack: !!pack });
  return out;
};

// Backpack carry (KEV-406) applies to a roll-top + buckle closure on a rectangular or boxed base.
BD.designs.rolltop.backpack = (p) => p.style === 'rolltop' && p.carry === 'backpack' && p.closure === 'rolltop' && (p.baseShape === 'rect' || p.baseShape === 'boxedCorners');
