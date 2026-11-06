// General cycling top builder shared by jersey / vest / thermal designs.
// Bodice block → sleeves (set-in, raglan or none) → style lines (side
// panels, princess, colour blocks) → collar, zip, finishes, pockets, trims
// → layer stacks → pieces, seams, checks, notions, flats.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};
BD.apparel.designs = BD.apparel.designs || {};

BD.apparel.buildTop = function (a, cfg) {
  const A = BD.apparel, G = BD.geom, P = BD.parts, F = A.fabrics, SL = A.styleLines;
  const f = (mm) => BD.units.fmt(mm, cfg.units);
  const out = { pieces: [], seams: [], hardware: [], specs: [], warnings: [], checkSpecs: [], handles: [] };
  cfg = cfg || {};

  const M = A.measure.resolve(a.profile);
  const pre = A.fit.preset(a);
  const women = M.block === 'womens';
  const posture = a.postureMode === 'custom' ? Math.max(0, Math.min(100, a.posture)) / 100 : pre.posture;
  const sleeveless = cfg.sleeveless || a.sleeve === 'none';
  const raglan = !sleeveless && a.sleeve === 'raglan';

  // ---- Panel fabrics (governing layer per panel) + loft ----
  const fabF = F.governing(a, 'front'), fabB = F.governing(a, 'back'), fabS = F.governing(a, 'sleeve');
  const loftF = F.loft(a, 'front'), loftB = F.loft(a, 'back'), loftS = F.loft(a, 'sleeve');
  const wovenF = F.isWovenLike(fabF);
  [['front', 'Front'], ['back', 'Back']].concat(sleeveless ? [] : [['sleeve', 'Sleeves']]).forEach(([g, l]) => out.warnings.push(...F.warnings(a, g, l)));

  // ---- Garment targets ----
  const gz = (zone, body, fab, loft) => A.fit.girth(zone, body, pre, fab, loft);
  const gF = { chest: gz('chest', M.girth, fabF, loftF), waist: gz('waist', M.waist, fabF, loftF), hip: gz('hip', M.hip, fabF, loftF) };
  const gB = { chest: gz('chest', M.girth, fabB, loftB), waist: gz('waist', M.waist, fabB, loftB), hip: gz('hip', M.hip, fabB, loftB) };
  const gS = { biceps: gz('biceps', M.biceps, fabS, loftS), wrist: gz('wrist', M.wrist, fabS, loftS) };
  const chestG = (gF.chest.g + gB.chest.g) / 2;
  const bal = women ? -8 : 6;                 // + makes the back half wider
  const across = Math.sqrt(chestG / M.girth);
  const fy = Math.max(A.fit.lengthFactor(pre, fabF), A.fit.lengthFactor(pre, fabB));
  const bustDart = women && wovenF ? 0.5 * Math.max(0, M.bust - M.highBust) : 0;
  const t = {
    neck: M.neck, shoulderHalf: M.shoulder / 2 + pre.shoulder / 2 - (sleeveless ? (a.cutIn || 0) : 0), slope: M.shoulderSlope,
    scye: M.girth / 8 + (women ? 95 : 105) + pre.armhole + (sleeveless ? (a.armholeDrop || 0) : 0),
    acrossB: M.acrossBack / 2 * across, acrossF: M.acrossFront / 2 * across,
    chestB: gB.chest.g / 4 + bal, chestF: gF.chest.g / 4 - bal,
    waistB: gB.waist.g / 4 + bal, waistF: gF.waist.g / 4 - bal,
    hipB: gB.hip.g / 4 + bal, hipF: gF.hip.g / 4 - bal,
    backLength: M.backLength, hemBelowWaist: M.hemBelowWaist + (a.lengthAdj || 0),
    frontNeckDepth: M.neck / 6 + 12 + posture * 12 + (a.frontNeckAdj || 0),
    dropTail: a.dropTail || 0, backWedge: posture * 25, frontWedge: posture * 15,
    bustLength: women && !wovenF ? 0.3 * Math.max(0, M.bust - M.highBust) : 0, bustDart,
    bustY: women ? -M.neck / 20 + M.hpsToBust : null,
    fy, halfZip: a.zip === 'half' ? a.halfZipLength : 0,
    cfTag: a.zip === 'none' ? 'cfFold' : 'cf'
  };
  // True the side seams: when front and back are shaped differently (mixed
  // fabrics, calibrated ease) their side curves differ in length. Move the
  // front and back waist points by equal and opposite amounts (waist girth
  // unchanged) until the side seams match, ignoring any woven bust length.
  {
    const sideLen = (s) => G.tagLength(s, 'side');
    const mis = (d) => {
      const tt = Object.assign({}, t, { waistF: t.waistF + d, waistB: t.waistB - d });
      return sideLen(A.block.draft(tt, a.handles).back) - sideLen(A.block.draft(Object.assign({}, tt, { bustDart: 0, bustLength: 0 }), a.handles).front);
    };
    const m0 = mis(0);
    if (Math.abs(m0) > 0.3) {
      let lo = 0, hi = m0 > 0 ? -40 : 40;
      if (mis(hi) * m0 < 0) {
        for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (mis(mid) * m0 > 0) lo = mid; else hi = mid; }
        const d = (lo + hi) / 2;
        t.waistF += d; t.waistB -= d;
        if (Math.abs(d) > 0.5) out.specs.push(['Side seams trued', `waist shaping moved ${BD.units.fmt(2 * Math.abs(d), cfg.units)} of girth from the ${d > 0 ? 'back to the front' : 'front to the back'} (total unchanged) so the side seams match`]);
      }
    }
  }
  const blk = A.block.draft(t, a.handles);
  let front = blk.front, back = blk.back;

  // ---- Sleeves ----
  const long = a.sleeveLength === 'long';
  let sl = null, rg = null;
  if (!sleeveless) {
    const sleeveOpts = {
      armF: blk.armholeF, armB: blk.armholeB, biceps: gS.biceps.g, capEase: A.fit.capEase(pre, fabS),
      hem: long ? gS.wrist.g + 15 : gS.biceps.g * 0.92,
      length: long ? M.armLength * fy + (a.longSleeveExtra || 0) + posture * 20 : a.shortSleeve,
      pitch: 4 + posture * 10, depth: blk.armholeDepth, overrides: a.handles
    };
    if (raglan) {
      const rgOpts = { neckF: a.raglanNeckF, neckB: a.raglanNeckB, armFrac: 0.36, bow: 6, round: 35 };
      const sol = A.sleeve.solveRaglan(blk, sleeveOpts, rgOpts, A.fit.capEase(pre, fabS) * 0.36);
      sl = sol.sl; rg = sol.rg;
      if (rg) { front = rg.front; back = rg.back; out.warnings.push(...rg.warnings); }
      else out.warnings.push('Raglan conversion failed — try a different raglan neck point.');
    } else {
      sl = A.sleeve.draft(sleeveOpts);
      out.warnings.push(...sl.warnings);
    }
  }

  const len = (s, tag) => G.tagLength(s, tag);
  const at = (shape, tag, s) => { const q = G.alongPolyline(G.tagPath(shape, tag), s); return { x: q.x, y: q.y }; };
  const fromEnd = (shape, tag, s) => at(shape, tag, len(shape, tag) - s);
  const zipFront = a.zip !== 'none';

  // ---- Collar ----
  const neckHalf = rg ? rg.neckTotal : len(front, 'neck') + len(back, 'neck');
  const collarShape = a.collarHeight > 0 ? A.style.collar(neckHalf, a.collarHeight, a.collarCurve) : null;

  // ---- Notches + marks keyed by the part they originate from ----
  const notches = { front: [], back: [], sleeve: [], sleeveF: [], sleeveB: [], side: [] };
  const marks = { front: [], back: [], sleeve: [], sleeveF: [], sleeveB: [], side: [] };
  if (sl && !rg) {
    notches.front.push(fromEnd(front, 'armhole', blk.armholeF * 0.36));
    notches.back.push(fromEnd(back, 'armhole', blk.armholeB * 0.36), fromEnd(back, 'armhole', blk.armholeB * 0.36 + 6));
    const nF = blk.armholeF * 0.36, nB = blk.armholeB * 0.36;
    notches.sleeve.push(sl.top, fromEnd(sl.shape, 'capF', nF * sl.capF / blk.armholeF), at(sl.shape, 'capB', nB * sl.capB / blk.armholeB), at(sl.shape, 'capB', (nB + 6) * sl.capB / blk.armholeB));
  }
  if (rg) {
    const rf = len(front, 'raglan'), rb = len(back, 'raglan');
    notches.front.push(at(front, 'raglan', rf / 2)); notches.back.push(at(back, 'raglan', rb / 2), at(back, 'raglan', rb / 2 + 6));
    const cf = len(rg.sleeveF, 'raglan'), cb = len(rg.sleeveB, 'raglan');
    notches.sleeveF.push(at(rg.sleeveF, 'raglan', cf / 2)); notches.sleeveB.push(at(rg.sleeveB, 'raglan', cb / 2), at(rg.sleeveB, 'raglan', cb / 2 + 6));
  }

  // Rear pockets are cut from the whole back before style lines split it.
  let pk = null;
  if (a.pockets > 0) {
    pk = A.style.rearPockets(back, { height: a.pocketHeight, count: a.pockets });
    if (!pk) out.warnings.push('Rear pockets do not fit on the back — reduce pocket height.');
    else marks.back.push({ type: 'path', pts: pk.topPath, style: 'place', label: 'pocket top' });
  }

  // ---- Parts + style lines ----
  let parts = [
    { id: 'front', origin: 'front', name: 'Front', role: 'front', group: 'front', shape: front },
    { id: 'back', origin: 'back', name: 'Back', role: 'back', group: 'back', shape: back }
  ];
  if (rg) parts.push(
    { id: 'sleeveF', origin: 'sleeveF', name: `Front raglan sleeve (${long ? 'long' : 'short'})`, role: 'sleeve', group: 'sleeve', shape: rg.sleeveF },
    { id: 'sleeveB', origin: 'sleeveB', name: `Back raglan sleeve (${long ? 'long' : 'short'})`, role: 'sleeve', group: 'sleeve', shape: rg.sleeveB });
  else if (sl) parts.push({ id: 'sleeve', origin: 'sleeve', name: long ? 'Sleeve (long)' : 'Sleeve (short)', role: 'sleeve', group: 'sleeve', shape: sl.shape });

  const styleChecks = [];
  const princessF = a.princessFront && a.princessFront !== 'none';
  const dartIntake = bustDart > 0 ? Math.max(0, len(front, 'side') - len(back, 'side')) : 0;
  const dartY = women ? t.bustY * fy + 15 : 0;
  // The block lengthened a woven women's front below the bust; style lines
  // undo that on their side portion and take the intake in the style seam.
  const bustUnshift = bustDart > 0 ? { y0: (t.bustY - 40) * fy, y1: (t.bustY + 40) * fy, d: bustDart * fy } : null;
  if (a.sidePanels) {
    const r = SL.sidePanels(parts, a.sidePanelFront, a.sidePanelBack, bustUnshift);
    if (r.ok) styleChecks.push(...r.check); else out.warnings.push('Side panels did not fit — reduce their width.');
  }
  const frontPart = () => parts.findIndex((p) => p.role === 'front' && p.shape.tags.some((tg) => tg === 'cf' || tg === 'cfZip' || tg === 'cfFold'));
  const backPart = () => parts.findIndex((p) => p.role === 'back' && p.shape.tags.includes('cb'));
  let dartRotated = false;
  if (princessF) {
    const i = frontPart();
    const apex = women ? { x: Math.max(30, M.bustSpan / 2), y: t.bustY * fy } : { x: t.chestF * 0.48, y: blk.levels.chestY + 30 };
    const res = i >= 0 && SL.princess(parts[i], { from: a.princessFront, apex, waistX: t.waistF * 0.46, waistY: blk.levels.waistY, hemX: t.hipF * 0.5 });
    if (res) {
      let ease = 0;
      if (bustUnshift && !a.sidePanels) {
        res[1].shape = SL.unshift(res[1].shape, bustUnshift);
        ease = len(res[0].shape, 'princess') - len(res[1].shape, 'princess');
        // Ease notches either side of the bust on both princess edges.
        [res[0], res[1]].forEach((pp) => {
          const path = G.tagPath(pp.shape, 'princess');
          const ys = [apex.y - 60, apex.y + 70];
          ys.forEach((yy) => { const q = path.reduce((m, c) => (Math.abs(c.y - yy) < Math.abs(m.y - yy) ? c : m), path[0]); notches.front.push({ x: q.x, y: q.y }); });
        });
        dartRotated = true;
      }
      parts.splice(i, 1, ...res);
      styleChecks.push({ name: 'Front princess seam', a: len(res[1].shape, 'princess'), b: len(res[0].shape, 'princess'), ease, tol: 2 });
    } else out.warnings.push('Front princess line did not fit this front.');
  }
  if (a.princessBack && a.princessBack !== 'none') {
    const i = backPart();
    const apex = { x: t.acrossB * 0.62, y: blk.levels.chestY - 10 };
    const res = i >= 0 && SL.princess(parts[i], { from: a.princessBack, apex, waistX: t.waistB * 0.46, waistY: blk.levels.waistY, hemX: t.hipB * 0.5 });
    if (res) { parts.splice(i, 1, ...res); styleChecks.push({ name: 'Back princess seam', a: len(res[0].shape, 'princess'), b: len(res[1].shape, 'princess'), tol: 2 }); }
    else out.warnings.push('Back princess line did not fit this back.');
  }
  (a.blocks || []).forEach((bk, i) => {
    const r = SL.block(parts, bk.piece, bk.depth, bk.curve || 0, 'block' + (i + 1), bk.name || `colour block ${i + 1}`);
    parts = r.parts; styleChecks.push(...r.checks);
    parts.forEach((p) => { if (p.group === 'block' + (i + 1)) p.fabric = bk.fabric; });
  });

  // Women's woven bust dart, unless it moved into a princess seam.
  let dartTake = 0;
  if (dartIntake && !dartRotated) {
    const tag = a.sidePanels ? 'panel' : 'side';
    const i = parts.findIndex((p) => p.role === 'front' && p.shape.tags.includes(tag));
    const sideP = parts.find((p) => p.role === 'side');
    const intake = a.sidePanels && sideP ? len(parts[i].shape, 'panel') - len(sideP.shape, 'panelF') : dartIntake;
    if (i >= 0 && intake > 0.5) {
      const s = parts[i].shape, path = G.tagPath(s, tag);
      if (path[0].y > path[path.length - 1].y) path.reverse();
      let s1 = 0;
      for (let k = 1; k < path.length; k++) { s1 += Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y); if (path[k].y >= dartY) break; }
      const S1 = G.alongPolyline(path, s1), S2 = G.alongPolyline(path, s1 + intake);
      const apex = { x: Math.max(20, M.bustSpan / 2 + 20), y: (S1.y + S2.y) / 2 - 6 };
      marks.front.push({ type: 'line', x1: S1.x, y1: S1.y, x2: apex.x, y2: apex.y, style: 'place', label: 'bust dart' }, { type: 'line', x1: S2.x, y1: S2.y, x2: apex.x, y2: apex.y, style: 'place', label: '' });
      notches.front.push({ x: S1.x, y: S1.y }, { x: S2.x, y: S2.y });
      dartTake = intake;
      out.specs.push(['Bust dart', `${f(intake)} intake in the ${a.sidePanels ? 'side-panel' : 'side'} seam, point ${f(20)} short of the bust point`]);
    }
  }
  if (dartRotated) out.specs.push(['Bust dart', `Bust shaping moved into the front princess seam — ease the centre panel ${f(styleChecks.find((c) => c.name === 'Front princess seam').ease)} between the bust notches`]);

  // ---- Seam allowances by tag ----
  const z = P.zipper(a);
  const edgeSA = (finish, fold) => ({ folded: fold, raw: 0, elastic: a.sa, band: a.sa, bound: 0 }[finish || 'folded']);
  const SA = {
    neck: collarShape ? a.sa : edgeSA(a.neckFinish || 'bound', a.hemAllow), shoulder: a.sa,
    armhole: sleeveless ? edgeSA(a.armholeFinish, a.hemAllow) : a.sa,
    side: a.sa, hem: edgeSA(a.hemFinish, a.hemAllow), cb: 0, cfFold: 0, cf: a.zip === 'full' ? z.zipSA : a.sa, cfZip: z.zipSA,
    capB: a.sa, capF: a.sa, underarmF: a.sa, underarmB: a.sa, sleeveHem: edgeSA(a.sleeveHemFinish, a.sleeveHemAllow), raglan: a.sa, overarm: a.sa,
    collarNeck: a.sa, collarCF: a.zip === 'none' ? a.sa : z.zipSA, collarTop: a.sa, pocketTop: a.pocketTopAllow,
    panel: a.sa, panelF: a.sa, panelB: a.sa, princess: a.sa, block: a.sa, raglanF: a.sa, raglanB: a.sa
  };
  const withSA = (shape) => G.applySA(shape, SA);
  const add = (o) => out.pieces.push(P.piece(Object.assign({ material: a.mainFabric }, o)));

  // ---- Pieces from parts (notches/marks go to the part they sit on) ----
  const near = (shape, q) => { const e = G.nearestEdge(shape.pts, q.x, q.y); return e && e.d < 0.6; };
  const insidePt = (pts, x, y) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const p = pts[i], r = pts[j]; if ((p.y > y) !== (r.y > y) && x < (r.x - p.x) * (y - p.y) / (r.y - p.y) + p.x) c = !c; } return c; };
  const clipMark = (m, shape) => {
    if (m.type === 'path') { const pts = m.pts.filter((q) => insidePt(shape.pts, q.x, q.y + 0.01)); return pts.length > 1 ? Object.assign({}, m, { pts }) : null; }
    if (m.type === 'line') return insidePt(shape.pts, (m.x1 * 0.3 + m.x2 * 0.7), (m.y1 * 0.3 + m.y2 * 0.7)) ? m : null;
    return insidePt(shape.pts, m.x + m.w / 2, m.y + m.h / 2) ? m : null;
  };
  const notes = {
    front: zipFront ? 'Cut 1 pair (mirror). CF edge takes the zipper.' : 'Cut on fold at CF.', back: 'Cut on fold at CB.',
    sleeve: 'Single notch = front, double = back. Top notch to shoulder seam.', sleeveF: 'Raglan edge to front bodice; overarm seam to back sleeve.', sleeveB: 'Double notch = back.',
    side: 'Under-arm side panel: front edge to the front panel seam, back edge to the back.'
  };
  // Drag handles whose curve still runs along this part's outline, in piece
  // coordinates (raglan sleeves and wrapped side panels get none).
  const curveHandles = blk.handles.concat(sl && !rg ? sl.handles : []);
  const HANDLE_TAG = { neck: 'neck', arm: 'armhole', side: 'side', hem: 'hem', capB: 'capB', capF: 'capF' };
  const tagDist = (shape, tag, q) => {
    let d = Infinity;
    const n = shape.pts.length;
    for (let i = 0; i < n; i++) {
      if (shape.tags[i] !== tag) continue;
      const p0 = shape.pts[i], p1 = shape.pts[(i + 1) % n];
      const dx = p1.x - p0.x, dy = p1.y - p0.y, L2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((q.x - p0.x) * dx + (q.y - p0.y) * dy) / L2));
      d = Math.min(d, Math.hypot(p0.x + dx * u - q.x, p0.y + dy * u - q.y));
    }
    return d;
  };
  const handlesFor = (pt, pc) => curveHandles.filter((h) => {
    const [pre, curve] = h.id.split('.');
    return pre === pt.origin && h.dispAnchor && HANDLE_TAG[curve] && tagDist(pt.shape, HANDLE_TAG[curve], h.dispAnchor) < 1.5;
  }).map((h) => ({ id: h.id, x: h.disp.x + pc.tx, y: h.disp.y + pc.ty, ax: h.dispAnchor.x + pc.tx, ay: h.dispAnchor.y + pc.ty, J: h.J, tangent: h.tangent, edited: !!(a.handles && a.handles[h.id]) }));
  parts.forEach((pt) => {
    const fold = pt.shape.tags.includes('cb') ? 'cb' : pt.shape.tags.includes('cfFold') ? 'cfFold' : null;
    const pair = !fold;
    add({
      id: pt.id, group: pt.group, name: pt.name, qty: pair ? 2 : 1, pair, fold, shape: withSA(pt.shape), material: pt.fabric || a.mainFabric,
      notches: (notches[pt.origin] || []).filter((q) => near(pt.shape, q)),
      marks: (marks[pt.origin] || []).map((m) => clipMark(m, pt.shape)).filter(Boolean),
      note: pt.id === pt.origin ? notes[pt.origin] : (fold ? 'Cut on fold.' : 'Cut 1 pair (mirror).')
    });
    const pc = out.pieces[out.pieces.length - 1];
    pc.handles = handlesFor(pt, pc);
  });
  if (pk) {
    add({ id: 'pockets', group: 'pockets', name: `Rear pocket panel (${a.pockets} pockets)`, qty: 1, fold: 'cb', shape: withSA(pk.panel), marks: pk.marks,
      note: 'Finish the top edge (elastic), baste to the back at sides + hem, stitch dividers.' });
    out.hardware.push({ item: 'Pocket top elastic', qty: 1, length: 2 * pk.topLen * (1 - a.pocketElasticReduction / 100), note: `${a.pocketElasticReduction}% shorter than the pocket top (${f(2 * pk.topLen)})` });
    out.specs.push(['Rear pockets', `${a.pockets} × ${f(a.pocketHeight)} deep`]);
  }

  // ---- Sums over parts ----
  const sum = (role, tag) => parts.filter((p) => !role || p.role === role).reduce((s, p) => s + len(p.shape, tag), 0);
  const bodice = (tag) => parts.filter((p) => p.role !== 'sleeve').reduce((s, p) => s + len(p.shape, tag), 0);
  const armTotal = bodice('armhole');
  const hemCirc = 2 * bodice('hem');

  if (collarShape) {
    const backNeck = sum('back', 'neck');
    const collarNotches = rg ? [at(collarShape, 'collarNeck', rg.neckBackToRaglan), at(collarShape, 'collarNeck', neckHalf - sum('front', 'neck'))]
      : [at(collarShape, 'collarNeck', backNeck)];
    add({ id: 'collar', group: 'collar', name: 'Collar', qty: 2, fold: 'cb', shape: withSA(collarShape), notches: collarNotches,
      note: rg ? 'Outer + inner collar. Notches match the raglan seams.' : 'Outer + inner collar. Notch matches the shoulder seam.' });
  }

  // ---- Hem / cuff / armhole / neck finishes ----
  const reduce = (L, pct) => L * (1 - (pct || 0) / 100);
  // Double-fold: cut 4× the finished width, both edges turned under.
  // Single-layer (knits that don't fray, e.g. high-loft): sew W from the
  // edge, wrap to the inside, stitch in the ditch, trim the inside after.
  // Both add the turn of cloth around the edge: the bound edge's loft plus
  // the binding's own thickness (twice for double-fold).
  const bodiceLoft = Math.max(loftF, loftB, a.sidePanels ? F.loft(a, 'side') : 0);
  const binding = (id, name, L, qty, edgeLoft) => {
    const single = a.bindStyle === 'single', W = a.bindWidth, tb = F.loft(a, 'trim');
    const turn = (edgeLoft == null ? bodiceLoft : edgeLoft) + tb * (single ? 1 : 2);
    const extra = single ? 6 : 0;                                // inside overhang, trimmed after stitching
    const cutW = (single ? 3 : 4) * W + turn + extra, bl = reduce(L, a.bindReduction) + 20;
    const ln = (y, label) => ({ type: 'line', x1: 0, y1: y, x2: bl, y2: y, style: 'fold', label });
    const marks = single ? [ln(W, 'stitch line'), ln(2 * W + turn / 2, 'fold over edge')]
      : [ln(W, ''), ln(2 * W + turn / 2, 'fold'), ln(3 * W + turn, '')];
    add({ id, group: 'trim', name, qty, isRect: true, shape: G.rect(bl, cutW, 0, 0, 0, 0), marks,
      note: `${single ? `Single-layer binding: sew ${f(W)} from the edge, wrap to the inside, stitch in the ditch, trim the inside close to the stitching` : 'Double-fold binding'}, ${f(W)} finished` +
        `${turn >= 1 ? ` (cut includes ${f(turn)} to wrap the fabric thickness)` : ''}; ${a.bindReduction}% shorter than the edge (${f(L)}) + 20 mm overlap.` });
  };
  if (a.hemFinish === 'elastic') out.hardware.push({ item: 'Silicone gripper elastic — hem', qty: 1, length: reduce(hemCirc, a.gripperReduction) + 20, note: `Hem ${f(hemCirc)} − ${a.gripperReduction}% + 20 mm overlap` });
  if (a.hemFinish === 'band') {
    const bd = A.style.band(reduce(hemCirc, a.gripperReduction), a.bandHeight, a.sa, zipFront ? z.zipSA : a.sa, true, 'Hem band');
    add({ id: 'hemband', group: 'trim', name: 'Hem band', qty: 1, fold: 'cb', shape: bd.shape, marks: bd.marks, isRect: true,
      note: `Folded double. Stretch to fit the hem (${a.gripperReduction}% shorter). Add gripper dots or silicone strip.` });
  }
  if (a.hemFinish === 'bound') binding('hembind', 'Hem binding', hemCirc, 1);
  const sleeveHem = sl ? sum('sleeve', 'sleeveHem') : 0;
  if (sl) {
    if (a.sleeveHemFinish === 'elastic') out.hardware.push({ item: 'Silicone gripper elastic — sleeves', qty: 2, length: reduce(sleeveHem, a.gripperReduction) + 15, note: `Each sleeve ${f(sleeveHem)} − ${a.gripperReduction}% + 15 mm overlap` });
    if (a.sleeveHemFinish === 'band') {
      const bd = A.style.band(reduce(sleeveHem, a.gripperReduction), a.bandHeight, a.sa, a.sa, false, 'Sleeve band');
      add({ id: 'sleeveband', group: 'trim', name: 'Sleeve band', qty: 2, shape: bd.shape, marks: bd.marks, isRect: true, note: 'Join into a ring, fold double, stretch to fit the sleeve hem.' });
    }
    if (a.sleeveHemFinish === 'bound') binding('sleevebind', 'Sleeve hem binding', sleeveHem, 2, loftS);
  }
  if (sleeveless) {
    if (a.armholeFinish === 'bound') binding('armbind', 'Armhole binding', armTotal, 2);
    if (a.armholeFinish === 'elastic') out.hardware.push({ item: 'Elastic — armholes', qty: 2, length: reduce(armTotal, a.bindReduction) + 15, note: `Each armhole ${f(armTotal)}` });
  }
  if (!collarShape && (a.neckFinish || 'bound') === 'bound') binding('neckbind', 'Neck binding', 2 * neckHalf, 1);

  // ---- Front opening trims ----
  const cfLen = blk.cfLen + (a.collarHeight || 0);
  const zl = a.zip === 'full' ? cfLen : a.halfZipLength + (a.collarHeight || 0);
  if (zipFront && a.stormFlap) {
    add({ id: 'stormflap', group: 'trim', name: 'Internal storm flap', qty: 1, isRect: true, shape: G.rect(2 * a.stormFlapWidth, zl, a.sa, a.sa, a.sa, a.sa),
      marks: [{ type: 'line', x1: a.stormFlapWidth, y1: 0, x2: a.stormFlapWidth, y2: zl, style: 'fold', label: 'fold' }],
      note: 'Fold lengthwise; sew the raw edges into the left-front zipper seam behind the zip.' });
  }
  if (zipFront && a.zipGarage) {
    add({ id: 'garage', group: 'trim', name: 'Zip garage', qty: 1, isRect: true, shape: G.rect(40, 60, a.sa, a.sa, a.sa, a.sa),
      marks: [{ type: 'line', x1: 0, y1: 30, x2: 40, y2: 30, style: 'fold', label: 'fold' }], note: 'Fold over the top of the zipper at the collar to cover the pull.' });
  }

  // ---- Seams + checks ----
  if (!a.sidePanels) {
    const sideF = sum('front', 'side') - dartTake, sideB = sum('back', 'side');
    out.seams.push({ name: 'Side', length: sideF, count: 2 });
    out.checkSpecs.push({ name: 'Side seam front/back', a: sideB, b: sideF, tol: 1.5 });
  } else {
    out.seams.push({ name: 'Side panel (front)', length: sum('front', 'panel') - dartTake, count: 2 }, { name: 'Side panel (back)', length: sum('back', 'panel'), count: 2 });
    if (dartTake) styleChecks.forEach((c) => { if (c.name === 'Side panel seam (front)') c.a -= dartTake; });
  }
  if (!rg) {
    out.seams.push({ name: 'Shoulder', length: sum('front', 'shoulder'), count: 2 });
    out.checkSpecs.push({ name: 'Shoulder seam front/back', a: sum('back', 'shoulder'), b: sum('front', 'shoulder'), tol: 1 });
  }
  if (sl && !rg) {
    out.seams.push({ name: 'Sleeve into armhole', length: sum('sleeve', 'capF') + sum('sleeve', 'capB'), count: 2 }, { name: 'Sleeve underarm', length: sum('sleeve', 'underarmF'), count: 2 }, { name: 'Sleeve hem', length: sleeveHem, count: 2 });
    out.checkSpecs.push(
      { name: 'Sleeve cap vs armhole', a: armTotal, b: sum('sleeve', 'capF') + sum('sleeve', 'capB'), ease: A.fit.capEase(pre, fabS), tol: 2 },
      { name: 'Sleeve underarm front/back', a: sum('sleeve', 'underarmB'), b: sum('sleeve', 'underarmF'), tol: 1 });
  }
  if (rg) {
    const capEase = A.fit.capEase(pre, fabS);
    const sp = (id, tag) => parts.filter((q) => q.origin === id).reduce((s, q) => s + len(q.shape, tag), 0);
    out.seams.push(
      { name: 'Raglan (front)', length: sp('sleeveF', 'raglan'), count: 2 }, { name: 'Raglan (back)', length: sp('sleeveB', 'raglan'), count: 2 },
      { name: 'Overarm', length: sp('sleeveF', 'overarm'), count: 2 }, { name: 'Sleeve underarm', length: sp('sleeveF', 'underarmF'), count: 2 });
    out.checkSpecs.push(
      { name: 'Raglan seam front (bodice/sleeve)', a: sum('front', 'raglan') + sum('side', 'raglanF'), b: sp('sleeveF', 'raglan'), tol: 2 },
      { name: 'Raglan seam back (bodice/sleeve)', a: sum('back', 'raglan') + sum('side', 'raglanB'), b: sp('sleeveB', 'raglan'), tol: 2 },
      { name: 'Underarm curve vs armhole', a: armTotal, b: sp('sleeveF', 'capF') + sp('sleeveB', 'capB'), ease: capEase * 0.36, tol: 2 },
      { name: 'Overarm seam front/back', a: sp('sleeveB', 'overarm'), b: sp('sleeveF', 'overarm'), tol: 2 },
      { name: 'Sleeve underarm front/back', a: sp('sleeveB', 'underarmB'), b: sp('sleeveF', 'underarmF'), tol: 1 });
  }
  out.checkSpecs.push(...styleChecks);
  if (princessF) out.seams.push({ name: 'Front princess', length: sum('front', 'princess') / 2, count: 2 });
  if (a.princessBack && a.princessBack !== 'none') out.seams.push({ name: 'Back princess', length: sum('back', 'princess') / 2, count: 2 });
  if (sleeveless) out.seams.push({ name: 'Armhole edge', length: armTotal, count: 2 });
  if (collarShape) {
    out.seams.push({ name: 'Collar to neckline', length: 2 * neckHalf, count: 1 });
    out.checkSpecs.push({ name: 'Collar vs neckline', a: bodice('neck') + (rg ? sum('sleeve', 'neck') : 0), b: len(collarShape, 'collarNeck'), tol: 1 });
  }
  out.seams.push({ name: 'Hem', length: hemCirc, count: 1 });
  if (zipFront) {
    out.seams.push({ name: a.zip === 'full' ? 'CF zipper' : 'Half zip', length: zl, count: 2 });
    out.hardware.unshift(...A.style.frontZip(a, zl, a.zip, cfg.units));
  }
  const groupsUsed = ['front', 'back'].concat(sleeveless ? [] : ['sleeve']);
  if (groupsUsed.some((g) => F.stack(a, g).some((l) => F.get(a, l.fabric).kind === 'high-loft')) && a.sa > 6.5) {
    out.warnings.push(`High-loft layers: ${f(a.sa)} seam allowances get bulky — flatlock or bind those seams, or reduce the allowance.`);
  }

  // ---- Specs ----
  const ez = (gg) => gg.pct != null ? `${gg.pct >= 0 ? '+' : ''}${gg.pct.toFixed(1)}%` : `+${f(gg.mm)}`;
  const stackName = (g) => F.stack(a, g).map((l) => F.get(a, l.fabric).name).join(' + ');
  const mixed = fabF.id !== fabB.id || loftF !== loftB;
  out.specs.push(
    ['Fit', `${pre.name}${mixed ? '' : ` · ${fabF.name} (${fabF.stretchH}% stretch)${wovenF ? ' — woven ease' : ''}`}`],
    ...(mixed ? [['Front panel', `${stackName('front')} — ease from ${fabF.name}`], ['Back panel', `${stackName('back')} — ease from ${fabB.name}`]] : []),
    ['Riding posture', `${Math.round(posture * 100)}%`],
    ['Finished chest', `${f(chestG)} (body ${f(M.girth)}, ${mixed ? `front ${ez(gF.chest)}, back ${ez(gB.chest)}` : ez(gF.chest)})`],
    ['Finished waist', `${f((gF.waist.g + gB.waist.g) / 2)} (body ${f(M.waist)})`],
    ['Finished hem girth', `${f((gF.hip.g + gB.hip.g) / 2)} (body ${f(M.hip)})`],
    ['Back length (CB, with drop tail)', f(len(blk.back, 'cb'))],
    ['Armhole depth', f(blk.armholeDepth)]
  );
  // Finished garment measurements (calibration reads these).
  out.measures = { chest: chestG, waist: (gF.waist.g + gB.waist.g) / 2, hip: (gF.hip.g + gB.hip.g) / 2, cfLength: blk.cfLen + (a.collarHeight || 0),
    backLength: len(blk.back, 'cb'), biceps: sl ? gS.biceps.g : 0 };
  if (loftF || loftB) out.specs.push(['Loft ease', `front +${f(2 * Math.PI * loftF)}, back +${f(2 * Math.PI * loftB)} girth (2π × layer thickness)`]);
  if (sl) out.specs.push(['Sleeve', `${raglan ? 'Raglan' : 'Set-in'}, ${f(sl.length)} from shoulder point; cap height ${f(sl.capHeight)}`]);
  if (women && !bustDart) out.specs.push(['Bust shaping', `Knit — extra front length ${f(t.bustLength)} over the bust`]);

  // ---- Layer stacks → one cut entry per layer and fabric ----
  A.applyLayers(out, a);

  out.handles = blk.handles.concat(sl ? sl.handles : []);
  const kindOf = (g) => F.governing(a, g).kind;
  const vent = (g) => F.stack(a, g).every((l) => F.get(a, l.fabric).permeability === 'high');
  // Area between a panel seam and the block's side seam (for tinting flats).
  const region = (blockShape, part) => {
    if (!part) return null;
    let pan = G.tagPath(part.shape, 'panel'), side = G.tagPath(blockShape, 'side');
    if (pan[0].y > pan[pan.length - 1].y) pan = G.reversed(pan);
    return pan.concat(G.reversed(side));
  };
  const seamsOf = (role, tags) => parts.filter((p) => p.role === role).flatMap((p) => tags.map((tg) => G.tagPath(p.shape, tg)).filter((q) => q.length > 1));
  out.mockup = {
    type: 'flat', front: blk.front, back: blk.back, zip: a.zip, halfZip: a.halfZipLength, collarHeight: a.collarHeight || 0,
    sleeves: !sleeveless, sleeveLength: sl ? sl.length : 0, sleeveHemFlat: sl ? sl.hemWidth / 2 : 0, sleeveAngle: long ? 28 : 50,
    raglan: rg ? { front: rg.ragF, back: rg.ragB, armFront: G.tagPath(rg.front, 'armhole'), armBack: G.tagPath(rg.back, 'armhole') } : null,
    pockets: pk ? { top: pk.topPath, marks: pk.marks } : null,
    styleFront: seamsOf('front', ['princess', 'block', 'panel']), styleBack: seamsOf('back', ['princess', 'block', 'panel']),
    sideRegionFront: a.sidePanels ? region(blk.front, parts.find((p) => p.role === 'front' && p.shape.tags.includes('panel'))) : null,
    sideRegionBack: a.sidePanels ? region(blk.back, parts.find((p) => p.role === 'back' && p.shape.tags.includes('panel'))) : null,
    kindSide: kindOf('side'),
    kind: fabF.kind, kindFront: kindOf('front'), kindBack: kindOf('back'), kindSleeve: kindOf('sleeve'), kindCollar: kindOf('collar'),
    ventFront: vent('front'), ventBack: vent('back')
  };
  return out;
};

// Expand each piece's panel stack: the face layer stays the printed pattern;
// every further layer becomes its own cut entry (same outline) in its fabric.
BD.apparel.applyLayers = function (out, a) {
  const F = BD.apparel.fabrics, G = BD.geom;
  const extra = [];
  out.pieces.forEach((pc) => {
    if (!pc.group || /^block/.test(pc.group)) return;      // colour blocks carry their own fabric
    const stack = F.stack(a, pc.group);
    pc.material = stack[0].fabric;
    pc.layers = stack;
    if (stack.length < 2) return;
    const baseName = pc.name;
    pc.name = `${baseName} — ${F.get(a, stack[0].fabric).name}`;
    stack.slice(1).forEach((l, i) => {
      const bagged = l.attach === 'bagged';
      const copy = Object.assign({}, pc, {
        id: `${pc.id}-L${i + 1}`, name: `${baseName} — ${F.get(a, l.fabric).name} (${bagged ? 'bagged lining' : 'inner, flat-lined'})`,
        material: l.fabric, primary: false, printWith: pc.id,
        note: bagged ? `Cut from the same pattern, trimmed ${a.turnOfCloth || 0} mm all round for turn of cloth.` : 'Cut from the same pattern; baste to the face layer inside the seam allowance.'
      });
      if (bagged && a.turnOfCloth > 0) {
        const inset = G.offset({ pts: pc.cut, sa: pc.cut.map(() => -a.turnOfCloth) });
        const bb = G.bbox(inset);
        copy.cut = inset.map((p) => ({ x: p.x - bb.x, y: p.y - bb.y }));
        copy.w = bb.w; copy.h = bb.h;
      }
      extra.push(copy);
    });
  });
  out.pieces.push(...extra);
};

BD.apparel.designs.jersey = (a, units) => BD.apparel.buildTop(a, { units, kind: 'jersey' });
BD.apparel.designs.vest = (a, units) => BD.apparel.buildTop(a, { units, kind: 'vest', sleeveless: true });
BD.apparel.designs.thermal = (a, units) => BD.apparel.buildTop(a, { units, kind: 'thermal' });
