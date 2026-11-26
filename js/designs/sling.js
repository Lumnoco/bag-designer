// Sling bag, worn across the back on one strap. The body is the zippered
// pouch's faces and wrap-around gusset (BD.designs.pouch, same pieces and
// seams): the back face larger than the front (a taper) and the main zipper
// over the top and down the sides. On top of that: the back panel's padding
// layers and hidden magnetic pocket, strap tabs caught in the back face's
// gusset seam at each end, the strap's webbing and hardware, and gear loops
// caught in the front face's seam under the bag.
// Finished dims: W = length end to end, H = height, D = depth at the back.
window.BD = window.BD || {};
BD.designs = BD.designs || {};

BD.designs.sling = function (p, lining) {
  const G = BD.geom, P = BD.parts, E = P.edge, Rv = P.rev;
  const f = (mm) => BD.units.fmt(mm, p.units);
  const out = BD.designs.pouch(Object.assign({}, p, { construction: 'wrapGusset', strap: false }), lining, { taperDrop: true });
  const k = out.faces, sa = p.sa, web = p.webWidth;
  const get = (id) => out.pieces.find((pc) => pc.id === id);
  const seam = (name, length, count, bound, a, b) => out.seams.push({ name, length, count, bound, a, b });

  // A piece cut twice that becomes two pieces: its seams' instances (BD.sew)
  // name each copy, so point them at the new pieces. m: { 'id#copy': newId }.
  const remap = (m) => out.seams.forEach((s) => {
    if (s.sew) s.sew = s.sew.map((inst) => inst.map((sd) => [].concat(sd).map((r) => {
      const to = r.piece && m[`${r.piece}#${r.copy || 0}`];
      if (!to) return r;
      const x = Object.assign({}, r, { piece: to });
      delete x.copy;
      return x;
    })));
  });
  // The back carries the strap and pocket, so it is always its own piece: an
  // untapered body's shared face (qty 2) splits into back and front.
  let face = get('face'), front = get('front');
  if (!front) {
    front = Object.assign({}, face, { id: 'front', name: 'Front face', qty: 1, notches: face.notches.slice(), marks: face.marks.slice() });
    face.qty = 1;
    out.pieces.splice(out.pieces.indexOf(face) + 1, 0, front);
    const s = out.seams.find((x) => /^Face to /.test(x.name));
    out.seams.splice(out.seams.indexOf(s), 1,
      Object.assign({}, s, { name: 'Front f' + s.name.slice(1), count: 1, a: E('front', s.a.edge), sew: s.sew && [s.sew[0]] }),
      Object.assign({}, s, { name: 'Back f' + s.name.slice(1), count: 1, b: [Rv('gusset', 'bottom'), s.b[1]], sew: s.sew && [s.sew[1]] }));
    remap({ 'face#0': 'front', 'face#1': 'face' });   // copy 0 sews to the gusset's top edge: the front
    out.hosts.front = Object.assign({}, out.hosts.front, { pieceId: 'front' });
    if (out.mockup.wrap) out.mockup.wrap.ids = Object.assign({}, out.mockup.wrap.ids, { front: 'front' });
  }
  // A clamshell's zipper gusset halves likewise: the back half carries the
  // strap tabs, so an untapered body's shared half (cut 2) becomes a front and a back half.
  const zh = k.clam && get('zstrip');
  if (zh) {
    const zf = Object.assign({}, zh, { id: 'zstripF', name: 'Zipper gusset — front half', qty: 1, notches: zh.notches.slice(), marks: zh.marks.slice() });
    Object.assign(zh, { id: 'zstripB', name: 'Zipper gusset — back half', qty: 1 });
    out.pieces.splice(out.pieces.indexOf(zh), 0, zf);
    const sm = (re) => out.seams.find((x) => re.test(x.name)), ends = sm(/ends to base gusset/);
    ends.b = [E('zstripF', 'right'), ends.b[1], E('zstripB', 'left')];
    Object.assign(sm(/^Zipper to gusset halves/), { a: E('zstripF', 'top'), b: Rv('zstripB', 'top') });
    const fs = sm(/^Front face to/), bs = sm(/^Back face to/);
    fs.b = [fs.b[0], E('zstripF', 'bottom')];
    bs.b = [bs.b[0], E('zstripB', 'bottom')];
    remap({ 'zstrip#0': 'zstripF', 'zstrip#1': 'zstripB' });   // copy 0 is the front's half
    if (out.mockup.wrap) out.mockup.wrap.ids = Object.assign({}, out.mockup.wrap.ids, { topFront: 'zstripF', topBack: 'zstripB' });
  }
  face.name = 'Back face';
  // Interior organiser: the back face only (the biggest flat face, held against the body).
  out.inside = [{ piece: 'face', cx: k.W / 2, top: 0, dir: 1, w: k.W, h: k.H, rr: Math.max(k.rt, k.rb), faces: 1, name: 'back face' }];
  // Volume: the faces' mean area times the gusset's mean width (its area over its length).
  const area = (pc) => Math.abs(G.signedArea(pc.finished)), g0 = get('gusset');
  let gArea = area(g0), gLen = (P.edgeLength(g0, 'top') + P.edgeLength(g0, 'bottom')) / 2;
  if (k.clam) {
    // Round the whole loop: base gusset, zipper gusset halves and the zipper between them.
    const zB = get('zstripB');
    gArea += area(get('zstripF')) + area(zB) + P.zipper(p).exposed * P.edgeLength(zB, 'top');
    gLen = (k.Pf + k.Pa) / 2;
  }
  const volume = (area(face) + area(front)) / 2 * gArea / gLen;
  out.mockup = Object.assign({}, out.mockup, { sling: true, volume });
  if (lining) return out;

  // rt, rb: the top and bottom corners' radii (the same unless a corner handle was dragged, BD.bagEdits).
  const { W, H, rt, rb, Pf, sb } = k;
  const gusset = get('gusset');
  // Notch on a piece's stitch line, s along its outline (piece coordinates).
  const notch = (pc, s) => { const at = G.pointAt(pc.finished, s); pc.notches.push({ x: at.x, y: at.y, nx: at.nx, ny: at.ny, sa: pc.saList[at.edge] }); };
  // The gusset's back edge runs from its left end; s along the back face's run from the zipper end.
  const gl = (e) => P.edgeLength(gusset, e), backAt = (s) => gl('top') + gl('right') + gl('bottom') - s;
  // Notch the gusset where it meets a face at s (arc length from the face's top
  // centre): the base gusset, or on a clamshell above the zipper's ends, the
  // zipper gusset's half on that face (its face edge runs from its left end).
  const { Pa, sf } = k, zF = get('zstripF'), zB = get('zstripB');
  const mod = (x, L) => ((x % L) + L) % L;
  const notchBack = (s) => {
    if (!k.clam || (s > sb && s < Pf - sb)) return notch(gusset, backAt(s - sb));
    const l = (e) => P.edgeLength(zB, e);
    notch(zB, l('top') + l('right') + l('bottom') - mod(s - (Pf - sb), Pf));
  };
  // (k.fLen: the front's run less any shoulder darts, BD.faceSplit.)
  const notchFront = (s) => (!k.clam || (s > sf && s < Pa - sf) ? notch(gusset, k.fLen(sf, s)) : notch(zF, k.fLen(Pa - sf, Pa - sf + mod(s - (Pa - sf), Pa))));
  const K1 = W / 2 - rt + Math.PI * rt / 2, K2 = K1 + H - rt - rb;   // back face: top and bottom of its right side
  const sBR = K2 + Math.PI * rb / 4;

  // ---- Strap anchors: a tab each end, in the back face-to-gusset seam (a clamshell's zipper gusset) ----
  const ang = Math.max(0, Math.min(60, p.anchorAngle || 0)), th = ang * Math.PI / 180;
  const yWant = p.anchorDrop > 0 ? p.anchorDrop : H / 2;
  let sA = K1 + Math.max(web / 2, Math.min(H - rt - rb - web / 2, yWant - rt));
  const lo = sb + web / 2 + 8;
  if (!k.clam && sA < lo) {
    if (lo > K2 - web / 2) out.warnings.push('No room for the strap tabs below the zipper — shorten the zipper drop.');
    sA = lo;
  }
  const yA = rt + (sA - K1);
  const qs = !!p.quickSwap;   // quick-swap clips: a D-ring tab at each end, a snap hook at each end of the strap
  const tabOut = Math.max(25, web);   // webbing showing past the seam: buckle tab, strap end
  [sA, Pf - sA].forEach((s, i) => {
    notch(face, s);
    notchBack(s);
    // Basted on the face's right side pointing in (tilted up), raw ends in the
    // allowance; after turning it points out of the seam at the same tilt.
    const at = G.pointAt(face.finished, s), dx = i ? Math.cos(th) : -Math.cos(th), dy = -Math.sin(th);
    const ex = -dy * web / 2, ey = dx * web / 2, back = sa / Math.max(0.5, Math.cos(th));
    const c0 = { x: at.x - dx * back, y: at.y - dy * back }, c1 = { x: at.x + dx * tabOut, y: at.y + dy * tabOut };
    face.marks.push({ type: 'path', style: 'place', label: qs ? 'D-ring tab' : i ? 'strap end' : 'buckle tab',
      pts: [{ x: c0.x + ex, y: c0.y + ey }, { x: c1.x + ex, y: c1.y + ey }, { x: c1.x - ex, y: c1.y - ey }, { x: c0.x - ex, y: c0.y - ey }, { x: c0.x + ex, y: c0.y + ey }] },
    P.drill(c1.x + ex, c1.y + ey), P.drill(c1.x - ex, c1.y - ey));
  });
  out.specs.push(['Strap anchors', `${f(yA)} below the top at each end, ${ang}° up; caught in the back face–${k.clam && sA < sb ? 'zipper ' : ''}gusset seam`]);

  // ---- Strap: one adjustable strap, slider at one end, buckle at the other ----
  const tabLen = 2 * (tabOut + sa);
  out.hardware.push({ item: `Webbing ${f(web)} — sling strap`, qty: 1, length: p.strapLength + sa + 150, note: qs
    ? `Max length ${f(p.strapLength)} + seam allowance + 150 mm for the slider and the snap-hook folds`
    : `Max length ${f(p.strapLength)} + seam allowance + 150 mm for the slider and buckle folds` });
  if (qs) {
    out.hardware.push(
      { item: `Webbing ${f(web)} — D-ring tab`, qty: 2, length: tabLen, note: 'Fold round the D-ring; both ends in the seam',
        guide: P.guide('D-ring tab guide', web, [[sa, 'seam line'], [tabLen / 2, 'fold (D-ring)'], [tabLen - sa, 'seam line']]) },
      { item: `D-ring ${f(web)}`, qty: 2, note: 'One in each D-ring tab' },
      { item: `Swivel snap hook ${f(web)}`, qty: 2, note: 'One on each end of the strap; clips to either D-ring so the strap swaps shoulders' });
  } else {
    out.hardware.push(
      { item: `Webbing ${f(web)} — buckle tab`, qty: 1, length: tabLen, note: 'Fold round the buckle\'s female half; both ends in the seam',
        guide: P.guide('Buckle tab guide', web, [[sa, 'seam line'], [tabLen / 2, 'fold (buckle bar)'], [tabLen - sa, 'seam line']]) },
      { item: `Side-release buckle ${f(web)}`, qty: 1, note: 'Female half on the buckle tab, male half on the strap' });
  }
  out.hardware.push({ item: `Strap slider (tri-glide) ${f(web)}`, qty: 1, note: 'Adjusts the strap length' });
  if (p.strapPadLength > 0) {
    const L = p.strapPadLength, w = Math.max(p.strapPadWidth, web + 6);
    out.pieces.push(P.piece({ id: 'strappad', name: 'Strap pad', qty: 2, grain: 'horizontal', shape: G.rect(L, w, sa, sa, sa, sa), isRect: true, lineable: false, sew: { how: 'applied', onto: 'strap' },
      notches: [{ x: L / 2, y: 0 }, { x: L / 2, y: w }], note: 'Two layers round the foam; leave the ends open for the strap.' }));
    out.pieces.push(P.piece({ id: 'strapfoam', name: 'Strap pad foam', material: 'padding', grain: 'horizontal', shape: G.rect(L - 6, w - 6, 0, 0, 0, 0), isRect: true, lineable: false, sew: { how: 'inserted' },
      note: 'No seam allowance: 3 mm inside the pad\'s stitch line.' }));
    seam('Strap pad long edges', L, 2, true, E('strappad', 'top'), Rv('strappad', 'bottom'));
    out.specs.push(['Strap pad', `${f(L)} × ${f(w)}, slides on the strap`]);
  }
  out.specs.push(['Strap', `${f(p.strapLength)} max, ${f(web)} webbing; slider and ${qs ? 'a snap hook at each end clipped to the D-ring tabs: unclip and swap ends to move it to the other shoulder' : 'side-release buckle, so it can be worn on either shoulder'}`]);

  // ---- Back panel: padding layers ----
  const faceShape = () => ({ pts: face.finished.map((q) => ({ x: q.x, y: q.y })), sa: face.saList.slice(), tags: face.tags.slice(), edges: face.edges });
  if (p.backPadding === 'spacer') {
    out.pieces.push(P.piece({ id: 'backmesh', name: 'Back spacer mesh', material: 'padding', shape: faceShape(), lineable: false, sew: { how: 'applied', onto: 'face' },
      note: 'Over the outside of the back face, mesh to the wearer; baste inside the seam allowance.' }));
    out.specs.push(['Back panel', 'Spacer mesh over the back face']);
  } else if (p.backPadding !== 'none') {
    const i = 3, sa0 = { top: 0, right: 0, bottom: 0, left: 0 };
    out.pieces.push(P.piece({ id: 'backfoam', name: 'Back padding', material: 'padding', shape: G.roundedRect(W - 2 * i, H - 2 * i, rt === rb ? Math.max(0, rt - i) : { tl: Math.max(0, rt - i), tr: Math.max(0, rt - i), br: Math.max(0, rb - i), bl: Math.max(0, rb - i) }, sa0), lineable: false, sew: { how: 'inserted' },
      note: `No seam allowance: ${i} mm inside the stitch line.` }));
    out.pieces.push(P.piece({ id: 'backing', name: 'Back panel backing', shape: faceShape(), lineable: false, sew: { how: 'applied', onto: 'face' },
      note: 'Padding between this and the back face; baste the layers together inside the seam allowance.' }));
    out.specs.push(['Back panel', 'Back face + padding + backing, basted as one']);
    // The backing is the face's outline in the face's cut coordinates: the organiser is sewn to it before it is basted on.
    Object.assign(out.inside[0], { piece: 'backing', cx: k.W / 2 + face.tx, top: face.ty });
  }

  // ---- Hidden back pocket: the back face below an opening, magnets in its hem ----
  // Its opening is on the straight of the sides: none fits when the corners take them up.
  if (p.backPocket && rt + 5 > H - rb - 2) out.warnings.push('No room for the hidden back pocket on the straight of the sides — use smaller corners.');
  else if (p.backPocket) {
    const yP = Math.min(H - rb - 2, Math.max(rt + 5, Math.min(H - rb - 30, p.backPocketTop > 0 ? p.backPocketTop : 50))), r = rb;
    const bound = p.seamFinish === 'bound', top = bound ? 0 : p.hemDepth + p.hemTurn;
    const b = G.builder(0, yP).line(W, yP, top).line(W, H - r, sa).arc(W - r, H - r, r, 0, 90, sa).line(r, H, sa).arc(r, H - r, r, 90, 180, sa);
    const shape = b.close(sa);
    G.nameEdges(shape, { top: [0, 1], face: [1, shape.pts.length] });
    const s0 = BD.gusset.along(P.edgePath(face), { x: W + face.tx, y: yP + face.ty }), s1 = Pf - s0;
    const gap = Math.min(W / 3, 100), mag = [W / 2 - gap / 2, W / 2 + gap / 2], my = yP + Math.min(12, (top || 24) / 2);
    const marks = top ? [{ type: 'line', x1: 0, y1: yP, x2: W, y2: yP, style: 'fold', label: 'hem fold' }] : [];
    mag.forEach((x) => {
      marks.push({ type: 'rect', x: x - 9, y: my - 9, w: 18, h: 18, style: 'place', label: 'magnet' }, P.drill(x, my));
      face.marks.push({ type: 'rect', x: x - 9 + face.tx, y: my - 9 + face.ty, w: 18, h: 18, style: 'place', label: 'magnet' }, P.drill(x + face.tx, my + face.ty));
    });
    // Notches where the back face has them along the pocket's edge.
    const ns = [sb, sA, sBR, Pf / 2, Pf - sBR, Pf - sA, Pf - sb].filter((s) => s > s0 + 1 && s < s1 - 1).map((s) => ({ s: W + s - s0 }));
    out.pieces.push(P.piece({ id: 'bpocket', name: 'Hidden back pocket', shape, marks, notches: ns, lineable: false, sew: { how: 'applied', onto: 'face' },
      note: `${bound ? 'Bind' : 'Hem'} the opening with a magnet under each mark; baste over the back panel inside the seam allowance.` }));
    seam('Back pocket to back face (baste)', s1 - s0, 1, false, E('bpocket', 'face'), E('face', [s0, s1]));
    if (bound) seam('Back pocket opening (binding)', W, 1, true, E('bpocket', 'top'), null);
    out.hardware.push({ item: 'Sew-in magnet pair', qty: 2, note: 'Pocket opening: one in the hem, one on the back face, at the magnet marks' });
    out.specs.push(['Hidden back pocket', `Opening ${f(yP)} below the top; magnets ${f(gap)} apart`]);
  }

  // ---- Gear loops under the bag, in the front face-to-gusset seam ----
  const n = Math.max(0, p.gearLoops | 0);
  if (n) {
    const { Wf, Hf } = k, rf = k.rfb, span = Math.max(0, Wf - 2 * rf - web);
    const K3 = k.rft === rf ? Wf / 2 - rf + Math.PI * rf + Hf - 2 * rf : Wf / 2 - k.rft + Math.PI * k.rft / 2 + Hf - k.rft - rf + Math.PI * rf / 2;   // front face: right end of its base
    const xs = Array.from({ length: n }, (_, j) => rf + web / 2 + span * (j + 0.5) / n);
    const L = p.loopLength;
    xs.forEach((x) => {
      const s = K3 + (Wf - rf - x);
      notch(front, s);
      notchFront(s);
      const at = G.pointAt(front.finished, s);
      front.marks.push({ type: 'rect', x: at.x - web / 2, y: at.y - L, w: web, h: L, style: 'place', label: 'loop' });
    });
    const ll = 2 * (L + sa);
    out.hardware.push({ item: `Webbing ${f(web)} — gear loops`, qty: n, length: ll, note: 'Fold in half; ends caught in the front face–gusset seam under the bag',
      guide: P.guide('Gear loop guide', web, [[sa, 'seam line'], [ll / 2, 'fold'], [ll - sa, 'seam line']]) });
    if (n > 1) {
      out.hardware.push({ item: 'Shock cord 3 mm — cinch', qty: 1, length: 2 * (xs[n - 1] - xs[0]) + 300, note: 'Laced through the gear loops' }, { item: 'Cord lock', qty: 1 });
    }
    out.specs.push(['Gear loops', `${n} under the front, ${f(L)} long`]);
  }

  // ---- Expansion zip: an extra gusset band behind a zip round the back seam ----
  const s0 = p.expandZip && out.seams.find((x) => /^Back face to /.test(x.name));
  if (s0) {
    const ex = Math.max(10, p.expandDepth || 1.5 * 25.4), hw = ex / 2, z = P.zipper(p), s = s0;
    const Lb = s.length, notches = BD.bags.checks.measure(out.pieces, s.a).notches;
    // Two halves: one sewn to the back face, one to the gusset, the zip between. Zipped, the pleat folds inside the bag; opened, they lie flat.
    const half = (id, name, top, bottom) => P.piece({ id, name, grain: 'horizontal', shape: G.rect(Lb, hw, top, sa, bottom, sa), isRect: true, lineable: false,
      notches: notches.map((x) => ({ x, y: 0 })), note: 'Folds in half lengthwise to tuck inside when the zip is closed.' });
    const A = half('expandA', 'Expansion band — back half', sa, z.zipSA), B = half('expandB', 'Expansion band — gusset half', z.zipSA, sa);
    out.pieces.push(A, B);
    const orig = Object.assign({}, s);
    Object.assign(s, { name: 'Back face to expansion band', a: orig.a, b: E('expandA', 'top') });
    delete s.sew;
    // Sewn up (BD.sew): the zip closes the band, so it isn't an opening (open, the bag only grows).
    // Each band end folds in half and both layers go into a zipper panel end seam, so the
    // back half's end is caught to the gusset half's end at the same end of the band.
    out.seams.splice(out.seams.indexOf(s) + 1, 0,
      { name: 'Expansion zip', length: Lb, count: 1, bound: false, a: E('expandA', 'bottom'), b: E('expandB', 'top') },
      Object.assign({ name: 'Expansion band to gusset + zipper panel', length: Lb, count: 1, bound: orig.bound, a: E('expandB', 'bottom'), b: orig.b },
        orig.sew ? { sew: orig.sew.map(([, b]) => [E('expandB', 'bottom'), b]) } : {}));
    (out.finishes = out.finishes || []).push({ name: 'Expansion band ends (in the zipper panel end seams)', how: 'caught',
      sew: [[E('expandA', 'left'), E('expandB', 'right')], [E('expandA', 'right'), E('expandB', 'left')]] });
    const zl = Lb + 2 * 25;
    out.hardware.push({ item: `${z.size} coil zipper — expansion`, qty: 1, length: zl, note: `Round the back seam; includes 25 mm trim each end. Pull the ends into the zipper panel's end seams.` });
    const gMean = gArea / gLen, vOpen = (area(face) + area(front)) / 2 * (gMean + ex) / 1e6;
    out.mockup.volumeOpen = vOpen * 1e6;
    out.specs.push(['Expansion zip', `Opens ${f(ex)} deeper round the back seam`], ['Volume expanded (approx.)', `${vOpen.toFixed(1)} L`]);
  }
  return out;
};
