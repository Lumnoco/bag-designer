// General cycling top builder shared by jersey / vest / thermal designs.
// Bodice block → sleeves (set-in, raglan or none) → collar, zip, hem
// finishes, rear pockets → pieces, seams, checks, notions, flats.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};
BD.apparel.designs = BD.apparel.designs || {};

BD.apparel.buildTop = function (a, cfg) {
  const A = BD.apparel, G = BD.geom, P = BD.parts;
  const f = (mm) => BD.units.fmt(mm, BD.state.units);
  const out = { pieces: [], seams: [], hardware: [], specs: [], warnings: [], checkSpecs: [], handles: [] };
  cfg = cfg || {};

  const M = A.measure.resolve(a.profile);
  const pre = A.fit.preset(a);
  const fab = A.fabrics.get(a, a.mainFabric);
  const woven = A.fabrics.isWovenLike(fab);
  const women = M.block === 'womens';
  const posture = a.postureMode === 'custom' ? Math.max(0, Math.min(100, a.posture)) / 100 : pre.posture;
  const sleeveless = cfg.sleeveless || a.sleeve === 'none';
  const raglan = !sleeveless && a.sleeve === 'raglan';

  // ---- Garment targets ----
  const g = {
    chest: A.fit.girth('chest', M.girth, pre, fab), waist: A.fit.girth('waist', M.waist, pre, fab),
    hip: A.fit.girth('hip', M.hip, pre, fab), biceps: A.fit.girth('biceps', M.biceps, pre, fab),
    wrist: A.fit.girth('wrist', M.wrist, pre, fab)
  };
  const bal = women ? -8 : 6;                 // + makes the back half wider
  const across = Math.sqrt(g.chest.g / M.girth);
  const fy = A.fit.lengthFactor(pre, fab);
  const t = {
    neck: M.neck, shoulderHalf: M.shoulder / 2 + pre.shoulder / 2 - (sleeveless ? (a.cutIn || 0) : 0), slope: M.shoulderSlope,
    scye: M.girth / 8 + (women ? 95 : 105) + pre.armhole + (sleeveless ? (a.armholeDrop || 0) : 0),
    acrossB: M.acrossBack / 2 * across, acrossF: M.acrossFront / 2 * across,
    chestB: g.chest.g / 4 + bal, chestF: g.chest.g / 4 - bal,
    waistB: g.waist.g / 4 + bal, waistF: g.waist.g / 4 - bal,
    hipB: g.hip.g / 4 + bal, hipF: g.hip.g / 4 - bal,
    backLength: M.backLength, hemBelowWaist: M.hemBelowWaist + (a.lengthAdj || 0),
    frontNeckDepth: M.neck / 6 + 12 + posture * 12 + (a.frontNeckAdj || 0),
    dropTail: a.dropTail || 0, backWedge: posture * 25, frontWedge: posture * 15,
    bustLength: women && !woven ? 0.3 * Math.max(0, M.bust - M.highBust) : 0,
    bustY: women ? -M.neck / 20 + M.hpsToBust : null,
    fy, halfZip: a.zip === 'half' ? a.halfZipLength : 0,
    cfTag: a.zip === 'none' ? 'cfFold' : 'cf'
  };
  const blk = A.block.draft(t, a.handles);
  let front = blk.front, back = blk.back;

  // ---- Sleeves ----
  const long = a.sleeveLength === 'long';
  let sl = null, rg = null;
  if (!sleeveless) {
    const sleeveOpts = {
      armF: blk.armholeF, armB: blk.armholeB, biceps: g.biceps.g, capEase: A.fit.capEase(pre, fab),
      hem: long ? g.wrist.g + 15 : g.biceps.g * 0.92,
      length: long ? M.armLength * fy + (a.longSleeveExtra || 0) + posture * 20 : a.shortSleeve,
      pitch: 4 + posture * 10, depth: blk.armholeDepth, overrides: a.handles
    };
    if (raglan) {
      const rgOpts = { neckF: a.raglanNeckF, neckB: a.raglanNeckB, armFrac: 0.36, bow: 6, round: 35 };
      const sol = A.sleeve.solveRaglan(blk, sleeveOpts, rgOpts, A.fit.capEase(pre, fab) * 0.36);
      sl = sol.sl; rg = sol.rg;
      if (rg) { front = rg.front; back = rg.back; out.warnings.push(...rg.warnings); }
      else out.warnings.push('Raglan conversion failed — try a different raglan neck point.');
    } else {
      sl = A.sleeve.draft(sleeveOpts);
      out.warnings.push(...sl.warnings);
    }
  }

  // ---- Collar ----
  const neckHalf = rg ? rg.neckTotal : G.tagLength(front, 'neck') + G.tagLength(back, 'neck');
  const collarShape = a.collarHeight > 0 ? A.style.collar(neckHalf, a.collarHeight, a.collarCurve) : null;

  // ---- Hem finishes ----
  const hemCirc = 2 * (G.tagLength(front, 'hem') + G.tagLength(back, 'hem'));
  const hemSA = { folded: a.hemAllow, raw: 0, elastic: a.sa, band: a.sa }[a.hemFinish || 'folded'];
  const sleeveHemSA = { folded: a.sleeveHemAllow, raw: 0, elastic: a.sa, band: a.sa }[a.sleeveHemFinish || 'folded'];

  // ---- Seam allowances by tag ----
  const z = P.zipper(a);
  const SA = {
    neck: a.sa, shoulder: a.sa, armhole: sleeveless ? (a.armholeFinish === 'folded' ? a.hemAllow : a.armholeFinish === 'raw' ? 0 : a.sa) : a.sa,
    side: a.sa, hem: hemSA, cb: 0, cfFold: 0, cf: a.zip === 'full' ? z.zipSA : a.sa, cfZip: z.zipSA,
    capB: a.sa, capF: a.sa, underarmF: a.sa, underarmB: a.sa, sleeveHem: sleeveHemSA, raglan: a.sa, overarm: a.sa,
    collarNeck: a.sa, collarCF: a.zip === 'none' ? a.sa : z.zipSA, collarTop: a.sa, pocketTop: a.pocketTopAllow
  };
  const withSA = (shape) => G.applySA(shape, SA);
  const at = (shape, tag, s) => { const q = G.alongPolyline(G.tagPath(shape, tag), s); return { x: q.x, y: q.y }; };
  const fromEnd = (shape, tag, s) => at(shape, tag, G.tagLength(shape, tag) - s);
  const zipFront = a.zip !== 'none';
  const main = 'main';

  // ---- Bodice pieces ----
  const armF = G.tagLength(front, 'armhole'), armB = G.tagLength(back, 'armhole');
  const frontNotches = [], backNotches = [];
  if (sl && !rg) { frontNotches.push(fromEnd(front, 'armhole', blk.armholeF * 0.36)); backNotches.push(fromEnd(back, 'armhole', blk.armholeB * 0.36), fromEnd(back, 'armhole', blk.armholeB * 0.36 + 6)); }
  if (rg) {
    const rf = G.tagLength(front, 'raglan'), rb = G.tagLength(back, 'raglan');
    frontNotches.push(at(front, 'raglan', rf / 2)); backNotches.push(at(back, 'raglan', rb / 2), at(back, 'raglan', rb / 2 + 6));
  }

  // Rear pockets (cut from the finished back, before seam allowances).
  let pk = null;
  if (a.pockets > 0) {
    pk = A.style.rearPockets(back, { height: a.pocketHeight, count: a.pockets });
    if (!pk) out.warnings.push('Rear pockets do not fit on the back — reduce pocket height.');
  }
  const backMarks = pk ? [{ type: 'line', x1: pk.topPath[0].x, y1: pk.topPath[0].y, x2: pk.topPath[pk.topPath.length - 1].x, y2: pk.topPath[pk.topPath.length - 1].y, style: 'place', label: 'pocket top' }] : [];

  out.pieces.push(P.piece({
    id: 'front', name: 'Front', qty: zipFront ? 2 : 1, pair: zipFront, fold: zipFront ? null : 'cfFold',
    material: main, shape: withSA(front), notches: frontNotches,
    note: zipFront ? 'Cut 1 pair (mirror). CF edge takes the zipper.' : 'Cut on fold at CF.'
  }));
  out.pieces.push(P.piece({ id: 'back', name: 'Back', qty: 1, fold: 'cb', material: main, shape: withSA(back), notches: backNotches, marks: backMarks, note: 'Cut on fold at CB.' }));

  // ---- Sleeve pieces ----
  if (rg) {
    const capRF = G.tagLength(rg.sleeveF, 'raglan'), capRB = G.tagLength(rg.sleeveB, 'raglan');
    out.pieces.push(P.piece({ id: 'sleeveF', name: `Front raglan sleeve (${long ? 'long' : 'short'})`, qty: 2, pair: true, material: main, shape: withSA(rg.sleeveF), notches: [at(rg.sleeveF, 'raglan', capRF / 2)], note: 'Raglan edge to front bodice; overarm seam to back sleeve.' }));
    out.pieces.push(P.piece({ id: 'sleeveB', name: `Back raglan sleeve (${long ? 'long' : 'short'})`, qty: 2, pair: true, material: main, shape: withSA(rg.sleeveB), notches: [at(rg.sleeveB, 'raglan', capRB / 2), at(rg.sleeveB, 'raglan', capRB / 2 + 6)], note: 'Double notch = back.' }));
  } else if (sl) {
    const capRatioF = sl.capF / blk.armholeF, capRatioB = sl.capB / blk.armholeB;
    const nF = blk.armholeF * 0.36, nB = blk.armholeB * 0.36;
    out.pieces.push(P.piece({
      id: 'sleeve', name: long ? 'Sleeve (long)' : 'Sleeve (short)', qty: 2, pair: true, material: main, shape: withSA(sl.shape),
      notches: [sl.top, fromEnd(sl.shape, 'capF', nF * capRatioF), at(sl.shape, 'capB', nB * capRatioB), at(sl.shape, 'capB', (nB + 6) * capRatioB)],
      note: 'Single notch = front, double = back. Top notch to shoulder seam.'
    }));
  }

  // ---- Collar ----
  if (collarShape) {
    const collarNotches = rg ? [at(collarShape, 'collarNeck', rg.neckBackToRaglan), at(collarShape, 'collarNeck', neckHalf - G.tagLength(front, 'neck'))]
      : [at(collarShape, 'collarNeck', G.tagLength(back, 'neck'))];
    out.pieces.push(P.piece({ id: 'collar', name: 'Collar', qty: 2, fold: 'cb', material: main, shape: withSA(collarShape), notches: collarNotches,
      note: rg ? 'Outer + inner collar. Notches match the raglan seams.' : 'Outer + inner collar. Notch matches the shoulder seam.' }));
  }

  // ---- Rear pocket panel ----
  if (pk) {
    out.pieces.push(P.piece({ id: 'pockets', name: `Rear pocket panel (${a.pockets} pockets)`, qty: 1, fold: 'cb', material: main, shape: withSA(pk.panel), marks: pk.marks,
      note: `Finish the top edge (elastic), baste to the back at sides + hem, stitch dividers.` }));
    out.hardware.push({ item: 'Pocket top elastic', qty: 1, length: 2 * pk.topLen * (1 - a.pocketElasticReduction / 100), note: `${a.pocketElasticReduction}% shorter than the pocket top (${f(2 * pk.topLen)})` });
    out.specs.push(['Rear pockets', `${a.pockets} × ${f(a.pocketHeight)} deep`]);
  }

  // ---- Hem / cuff finishes ----
  const reduce = (L, pct) => L * (1 - (pct || 0) / 100);
  if (a.hemFinish === 'elastic') out.hardware.push({ item: 'Silicone gripper elastic — hem', qty: 1, length: reduce(hemCirc, a.gripperReduction) + 20, note: `Hem ${f(hemCirc)} − ${a.gripperReduction}% + 20 mm overlap` });
  if (a.hemFinish === 'band') {
    const L = reduce(hemCirc, a.gripperReduction);
    const bd = A.style.band(L, a.bandHeight, a.sa, zipFront ? z.zipSA : a.sa, true, 'Hem band');
    out.pieces.push(P.piece({ id: 'hemband', name: 'Hem band', qty: 1, fold: 'cb', material: main, shape: bd.shape, marks: bd.marks, isRect: true, grain: 'vertical',
      note: `Folded double. Stretch to fit the hem (${a.gripperReduction}% shorter). Add gripper dots or silicone strip.` }));
  }
  if (sl) {
    const sleeveHem = rg ? G.tagLength(rg.sleeveF, 'sleeveHem') + G.tagLength(rg.sleeveB, 'sleeveHem') : sl.hemWidth;
    if (a.sleeveHemFinish === 'elastic') out.hardware.push({ item: 'Silicone gripper elastic — sleeves', qty: 2, length: reduce(sleeveHem, a.gripperReduction) + 15, note: `Each sleeve ${f(sleeveHem)} − ${a.gripperReduction}% + 15 mm overlap` });
    if (a.sleeveHemFinish === 'band') {
      const bd = A.style.band(reduce(sleeveHem, a.gripperReduction), a.bandHeight, a.sa, a.sa, false, 'Sleeve band');
      out.pieces.push(P.piece({ id: 'sleeveband', name: 'Sleeve band', qty: 2, material: main, shape: bd.shape, marks: bd.marks, isRect: true,
        note: 'Join into a ring, fold double, stretch to fit the sleeve hem.' }));
    }
  }

  // ---- Seams + checks ----
  const len = (s, tag) => G.tagLength(s, tag);
  out.seams.push({ name: 'Side', length: len(front, 'side'), count: 2 });
  if (!rg) out.seams.push({ name: 'Shoulder', length: len(front, 'shoulder'), count: 2 });
  out.checkSpecs.push({ name: 'Side seam front/back', a: len(back, 'side'), b: len(front, 'side'), tol: 1.5 });
  if (!rg) out.checkSpecs.push({ name: 'Shoulder seam front/back', a: len(back, 'shoulder'), b: len(front, 'shoulder'), tol: 1 });
  if (sl && !rg) {
    out.seams.push({ name: 'Sleeve into armhole', length: sl.capF + sl.capB, count: 2 }, { name: 'Sleeve underarm', length: sl.underarm, count: 2 }, { name: 'Sleeve hem', length: sl.hemWidth, count: 2 });
    out.checkSpecs.push(
      { name: 'Sleeve cap vs armhole', a: armF + armB, b: len(sl.shape, 'capF') + len(sl.shape, 'capB'), ease: A.fit.capEase(pre, fab), tol: 2 },
      { name: 'Sleeve underarm front/back', a: len(sl.shape, 'underarmB'), b: len(sl.shape, 'underarmF'), tol: 1 });
  }
  if (rg) {
    const capEase = A.fit.capEase(pre, fab);
    out.seams.push(
      { name: 'Raglan (front)', length: len(rg.sleeveF, 'raglan'), count: 2 }, { name: 'Raglan (back)', length: len(rg.sleeveB, 'raglan'), count: 2 },
      { name: 'Overarm', length: len(rg.sleeveF, 'overarm'), count: 2 }, { name: 'Sleeve underarm', length: len(rg.sleeveF, 'underarmF'), count: 2 });
    out.checkSpecs.push(
      { name: 'Raglan seam front (bodice/sleeve)', a: len(front, 'raglan'), b: len(rg.sleeveF, 'raglan'), tol: 2 },
      { name: 'Raglan seam back (bodice/sleeve)', a: len(back, 'raglan'), b: len(rg.sleeveB, 'raglan'), tol: 2 },
      { name: 'Underarm curve vs armhole', a: armF + armB, b: len(rg.sleeveF, 'capF') + len(rg.sleeveB, 'capB'), ease: capEase * 0.36, tol: 2 },
      { name: 'Overarm seam front/back', a: len(rg.sleeveB, 'overarm'), b: len(rg.sleeveF, 'overarm'), tol: 2 },
      { name: 'Sleeve underarm front/back', a: len(rg.sleeveB, 'underarmB'), b: len(rg.sleeveF, 'underarmF'), tol: 1 });
  }
  if (sleeveless) out.seams.push({ name: 'Armhole edge', length: armF + armB, count: 2 });
  if (collarShape) {
    out.seams.push({ name: 'Collar to neckline', length: 2 * neckHalf, count: 1 });
    out.checkSpecs.push({ name: 'Collar vs neckline', a: neckHalf, b: len(collarShape, 'collarNeck'), tol: 1 });
  }
  out.seams.push({ name: 'Hem', length: hemCirc, count: 1 });
  const cfLen = blk.cfLen + (a.collarHeight || 0);
  if (zipFront) {
    const zl = a.zip === 'full' ? cfLen : a.halfZipLength + (a.collarHeight || 0);
    out.seams.push({ name: a.zip === 'full' ? 'CF zipper' : 'Half zip', length: zl, count: 2 });
    out.hardware.unshift(...A.style.frontZip(a, zl, a.zip));
  }

  // ---- Specs ----
  const ez = (k) => g[k].pct != null ? `${g[k].pct >= 0 ? '+' : ''}${g[k].pct.toFixed(1)}%` : `+${f(g[k].mm)}`;
  out.specs.push(
    ['Fit', `${pre.name} · ${fab.name} (${fab.stretchH}% stretch)${woven ? ' — woven ease' : ''}`],
    ['Riding posture', `${Math.round(posture * 100)}%`],
    ['Finished chest', `${f(g.chest.g)} (body ${f(M.girth)}, ${ez('chest')})`],
    ['Finished waist', `${f(g.waist.g)} (body ${f(M.waist)}, ${ez('waist')})`],
    ['Finished hem girth', `${f(g.hip.g)} (body ${f(M.hip)}, ${ez('hip')})`],
    ['Back length (CB, with drop tail)', f(len(back, 'cb'))],
    ['Armhole depth', f(blk.armholeDepth)]
  );
  if (sl) out.specs.push(['Sleeve', `${raglan ? 'Raglan' : 'Set-in'}, ${f(sl.length)} from shoulder point; cap height ${f(sl.capHeight)}`]);
  if (women) out.specs.push(['Bust shaping', woven ? 'Woven — bust dart added in a later phase' : `Knit — extra front length ${f(t.bustLength)} over the bust`]);

  out.handles = blk.handles.concat(sl ? sl.handles : []);
  out.mockup = {
    type: 'flat', front: blk.front, back: blk.back, zip: a.zip, halfZip: a.halfZipLength, collarHeight: a.collarHeight || 0,
    sleeves: !sleeveless, sleeveLength: sl ? sl.length : 0, sleeveHemFlat: sl ? sl.hemWidth / 2 : 0, sleeveAngle: long ? 28 : 50,
    raglan: rg ? { front: rg.ragF, back: rg.ragB, armFront: G.tagPath(rg.front, 'armhole'), armBack: G.tagPath(rg.back, 'armhole') } : null, pockets: pk ? { top: pk.topPath, marks: pk.marks } : null, kind: fab.kind
  };
  return out;
};

BD.apparel.designs.jersey = (a) => BD.apparel.buildTop(a, { kind: 'jersey' });
