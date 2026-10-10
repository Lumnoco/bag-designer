// General cycling top builder shared by jersey / vest / thermal designs.
// Bodice block → sleeves (set-in, raglan or none) → collar, zip, hem
// finishes, rear pockets, trims → layer stacks → pieces, seams, checks.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};
BD.apparel.designs = BD.apparel.designs || {};

BD.apparel.buildTop = function (a, cfg) {
  const A = BD.apparel, G = BD.geom, P = BD.parts, F = A.fabrics;
  const f = (mm) => BD.units.fmt(mm, BD.state.units);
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

  // ---- Collar ----
  const neckHalf = rg ? rg.neckTotal : G.tagLength(front, 'neck') + G.tagLength(back, 'neck');
  const collarShape = a.collarHeight > 0 ? A.style.collar(neckHalf, a.collarHeight, a.collarCurve) : null;

  // ---- Seam allowances by tag ----
  const z = P.zipper(a);
  const edgeSA = (finish, fold) => ({ folded: fold, raw: 0, elastic: a.sa, band: a.sa, bound: 0 }[finish || 'folded']);
  const SA = {
    neck: collarShape ? a.sa : edgeSA(a.neckFinish || 'bound', a.hemAllow), shoulder: a.sa,
    armhole: sleeveless ? edgeSA(a.armholeFinish, a.hemAllow) : a.sa,
    side: a.sa, hem: edgeSA(a.hemFinish, a.hemAllow), cb: 0, cfFold: 0, cf: a.zip === 'full' ? z.zipSA : a.sa, cfZip: z.zipSA,
    capB: a.sa, capF: a.sa, underarmF: a.sa, underarmB: a.sa, sleeveHem: edgeSA(a.sleeveHemFinish, a.sleeveHemAllow), raglan: a.sa, overarm: a.sa,
    collarNeck: a.sa, collarCF: a.zip === 'none' ? a.sa : z.zipSA, collarTop: a.sa, pocketTop: a.pocketTopAllow
  };
  const withSA = (shape) => G.applySA(shape, SA);
  const at = (shape, tag, s) => { const q = G.alongPolyline(G.tagPath(shape, tag), s); return { x: q.x, y: q.y }; };
  const fromEnd = (shape, tag, s) => at(shape, tag, G.tagLength(shape, tag) - s);
  const zipFront = a.zip !== 'none';
  const len = (s, tag) => G.tagLength(s, tag);

  // ---- Bodice notches ----
  const armF = len(front, 'armhole'), armB = len(back, 'armhole');
  const frontNotches = [], backNotches = [], frontMarks = [];
  if (sl && !rg) { frontNotches.push(fromEnd(front, 'armhole', blk.armholeF * 0.36)); backNotches.push(fromEnd(back, 'armhole', blk.armholeB * 0.36), fromEnd(back, 'armhole', blk.armholeB * 0.36 + 6)); }
  if (rg) {
    const rf = len(front, 'raglan'), rb = len(back, 'raglan');
    frontNotches.push(at(front, 'raglan', rf / 2)); backNotches.push(at(back, 'raglan', rb / 2), at(back, 'raglan', rb / 2 + 6));
  }

  // Women's woven front: a side bust dart takes up the extra front length.
  let dartTake = 0;
  if (bustDart > 0) {
    const side = G.tagPath(front, 'side');
    let s1 = 0;
    for (let i = 1; i < side.length; i++) { s1 += Math.hypot(side[i].x - side[i - 1].x, side[i].y - side[i - 1].y); if (side[i].y >= t.bustY * fy + 15) break; }
    // Intake = the front's actual extra side-seam length, so the seams true exactly.
    const intake = Math.max(0, len(front, 'side') - len(back, 'side'));
    const S1 = G.alongPolyline(side, s1), S2 = G.alongPolyline(side, s1 + intake);
    const apex = { x: Math.max(20, M.bustSpan / 2 + 20), y: (S1.y + S2.y) / 2 - 6 };
    frontMarks.push({ type: 'line', x1: S1.x, y1: S1.y, x2: apex.x, y2: apex.y, style: 'place', label: 'bust dart' }, { type: 'line', x1: S2.x, y1: S2.y, x2: apex.x, y2: apex.y, style: 'place', label: '' });
    frontNotches.push({ x: S1.x, y: S1.y }, { x: S2.x, y: S2.y });
    dartTake = intake;
    out.specs.push(['Bust dart', `${f(bustDart)} intake at the side seam, point ${f(20)} short of the bust point`]);
  }

  // Rear pockets (cut from the finished back, before seam allowances).
  let pk = null;
  if (a.pockets > 0) {
    pk = A.style.rearPockets(back, { height: a.pocketHeight, count: a.pockets });
    if (!pk) out.warnings.push('Rear pockets do not fit on the back — reduce pocket height.');
  }
  const backMarks = pk ? [{ type: 'line', x1: pk.topPath[0].x, y1: pk.topPath[0].y, x2: pk.topPath[pk.topPath.length - 1].x, y2: pk.topPath[pk.topPath.length - 1].y, style: 'place', label: 'pocket top' }] : [];

  const add = (o) => out.pieces.push(P.piece(Object.assign({ material: a.mainFabric }, o)));
  add({ id: 'front', group: 'front', name: 'Front', qty: zipFront ? 2 : 1, pair: zipFront, fold: zipFront ? null : 'cfFold',
    shape: withSA(front), notches: frontNotches, marks: frontMarks, note: zipFront ? 'Cut 1 pair (mirror). CF edge takes the zipper.' : 'Cut on fold at CF.' });
  add({ id: 'back', group: 'back', name: 'Back', qty: 1, fold: 'cb', shape: withSA(back), notches: backNotches, marks: backMarks, note: 'Cut on fold at CB.' });

  // ---- Sleeve pieces ----
  if (rg) {
    const capRF = len(rg.sleeveF, 'raglan'), capRB = len(rg.sleeveB, 'raglan');
    add({ id: 'sleeveF', group: 'sleeve', name: `Front raglan sleeve (${long ? 'long' : 'short'})`, qty: 2, pair: true, shape: withSA(rg.sleeveF), notches: [at(rg.sleeveF, 'raglan', capRF / 2)], note: 'Raglan edge to front bodice; overarm seam to back sleeve.' });
    add({ id: 'sleeveB', group: 'sleeve', name: `Back raglan sleeve (${long ? 'long' : 'short'})`, qty: 2, pair: true, shape: withSA(rg.sleeveB), notches: [at(rg.sleeveB, 'raglan', capRB / 2), at(rg.sleeveB, 'raglan', capRB / 2 + 6)], note: 'Double notch = back.' });
  } else if (sl) {
    const capRatioF = sl.capF / blk.armholeF, capRatioB = sl.capB / blk.armholeB;
    const nF = blk.armholeF * 0.36, nB = blk.armholeB * 0.36;
    add({ id: 'sleeve', group: 'sleeve', name: long ? 'Sleeve (long)' : 'Sleeve (short)', qty: 2, pair: true, shape: withSA(sl.shape),
      notches: [sl.top, fromEnd(sl.shape, 'capF', nF * capRatioF), at(sl.shape, 'capB', nB * capRatioB), at(sl.shape, 'capB', (nB + 6) * capRatioB)],
      note: 'Single notch = front, double = back. Top notch to shoulder seam.' });
  }

  // ---- Collar ----
  if (collarShape) {
    const collarNotches = rg ? [at(collarShape, 'collarNeck', rg.neckBackToRaglan), at(collarShape, 'collarNeck', neckHalf - len(front, 'neck'))]
      : [at(collarShape, 'collarNeck', len(back, 'neck'))];
    add({ id: 'collar', group: 'collar', name: 'Collar', qty: 2, fold: 'cb', shape: withSA(collarShape), notches: collarNotches,
      note: rg ? 'Outer + inner collar. Notches match the raglan seams.' : 'Outer + inner collar. Notch matches the shoulder seam.' });
  }

  // ---- Rear pocket panel ----
  if (pk) {
    add({ id: 'pockets', group: 'pockets', name: `Rear pocket panel (${a.pockets} pockets)`, qty: 1, fold: 'cb', shape: withSA(pk.panel), marks: pk.marks,
      note: 'Finish the top edge (elastic), baste to the back at sides + hem, stitch dividers.' });
    out.hardware.push({ item: 'Pocket top elastic', qty: 1, length: 2 * pk.topLen * (1 - a.pocketElasticReduction / 100), note: `${a.pocketElasticReduction}% shorter than the pocket top (${f(2 * pk.topLen)})` });
    out.specs.push(['Rear pockets', `${a.pockets} × ${f(a.pocketHeight)} deep`]);
  }

  // ---- Hem / cuff / armhole / neck finishes ----
  const reduce = (L, pct) => L * (1 - (pct || 0) / 100);
  const hemCirc = 2 * (len(front, 'hem') + len(back, 'hem'));
  const binding = (id, name, L, qty) => {
    const cutW = 4 * a.bindWidth, bl = reduce(L, a.bindReduction) + 20;
    add({ id, group: 'trim', name, qty, isRect: true, shape: G.rect(bl, cutW, 0, 0, 0, 0),
      marks: [1, 2, 3].map((k) => ({ type: 'line', x1: 0, y1: cutW * k / 4, x2: bl, y2: cutW * k / 4, style: 'fold', label: k === 2 ? 'fold' : '' })),
      note: `Double-fold binding, ${f(a.bindWidth)} finished; ${a.bindReduction}% shorter than the edge (${f(L)}) + 20 mm overlap.` });
  };
  if (a.hemFinish === 'elastic') out.hardware.push({ item: 'Silicone gripper elastic — hem', qty: 1, length: reduce(hemCirc, a.gripperReduction) + 20, note: `Hem ${f(hemCirc)} − ${a.gripperReduction}% + 20 mm overlap` });
  if (a.hemFinish === 'band') {
    const bd = A.style.band(reduce(hemCirc, a.gripperReduction), a.bandHeight, a.sa, zipFront ? z.zipSA : a.sa, true, 'Hem band');
    add({ id: 'hemband', group: 'trim', name: 'Hem band', qty: 1, fold: 'cb', shape: bd.shape, marks: bd.marks, isRect: true,
      note: `Folded double. Stretch to fit the hem (${a.gripperReduction}% shorter). Add gripper dots or silicone strip.` });
  }
  if (a.hemFinish === 'bound') binding('hembind', 'Hem binding', hemCirc, 1);
  if (sl) {
    const sleeveHem = rg ? len(rg.sleeveF, 'sleeveHem') + len(rg.sleeveB, 'sleeveHem') : sl.hemWidth;
    if (a.sleeveHemFinish === 'elastic') out.hardware.push({ item: 'Silicone gripper elastic — sleeves', qty: 2, length: reduce(sleeveHem, a.gripperReduction) + 15, note: `Each sleeve ${f(sleeveHem)} − ${a.gripperReduction}% + 15 mm overlap` });
    if (a.sleeveHemFinish === 'band') {
      const bd = A.style.band(reduce(sleeveHem, a.gripperReduction), a.bandHeight, a.sa, a.sa, false, 'Sleeve band');
      add({ id: 'sleeveband', group: 'trim', name: 'Sleeve band', qty: 2, shape: bd.shape, marks: bd.marks, isRect: true, note: 'Join into a ring, fold double, stretch to fit the sleeve hem.' });
    }
    if (a.sleeveHemFinish === 'bound') binding('sleevebind', 'Sleeve hem binding', sleeveHem, 2);
  }
  if (sleeveless) {
    const armCirc = armF + armB;
    if (a.armholeFinish === 'bound') binding('armbind', 'Armhole binding', armCirc, 2);
    if (a.armholeFinish === 'elastic') out.hardware.push({ item: 'Elastic — armholes', qty: 2, length: reduce(armCirc, a.bindReduction) + 15, note: `Each armhole ${f(armCirc)}` });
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
  out.seams.push({ name: 'Side', length: len(front, 'side') - dartTake, count: 2 });
  if (!rg) out.seams.push({ name: 'Shoulder', length: len(front, 'shoulder'), count: 2 });
  out.checkSpecs.push({ name: 'Side seam front/back', a: len(back, 'side'), b: len(front, 'side') - dartTake, tol: 1.5 });
  if (!rg) out.checkSpecs.push({ name: 'Shoulder seam front/back', a: len(back, 'shoulder'), b: len(front, 'shoulder'), tol: 1 });
  if (sl && !rg) {
    out.seams.push({ name: 'Sleeve into armhole', length: sl.capF + sl.capB, count: 2 }, { name: 'Sleeve underarm', length: sl.underarm, count: 2 }, { name: 'Sleeve hem', length: sl.hemWidth, count: 2 });
    out.checkSpecs.push(
      { name: 'Sleeve cap vs armhole', a: armF + armB, b: len(sl.shape, 'capF') + len(sl.shape, 'capB'), ease: A.fit.capEase(pre, fabS), tol: 2 },
      { name: 'Sleeve underarm front/back', a: len(sl.shape, 'underarmB'), b: len(sl.shape, 'underarmF'), tol: 1 });
  }
  if (rg) {
    const capEase = A.fit.capEase(pre, fabS);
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
  if (zipFront) {
    out.seams.push({ name: a.zip === 'full' ? 'CF zipper' : 'Half zip', length: zl, count: 2 });
    out.hardware.unshift(...A.style.frontZip(a, zl, a.zip));
  }
  const groupsUsed = ['front', 'back'].concat(sleeveless ? [] : ['sleeve']);
  if (groupsUsed.some((g) => F.stack(a, g).some((l) => F.get(a, l.fabric).kind === 'high-loft')) && a.sa > 6) {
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
    ['Back length (CB, with drop tail)', f(len(back, 'cb'))],
    ['Armhole depth', f(blk.armholeDepth)]
  );
  if (loftF || loftB) out.specs.push(['Loft ease', `front +${f(2 * Math.PI * loftF)}, back +${f(2 * Math.PI * loftB)} girth (2π × layer thickness)`]);
  if (sl) out.specs.push(['Sleeve', `${raglan ? 'Raglan' : 'Set-in'}, ${f(sl.length)} from shoulder point; cap height ${f(sl.capHeight)}`]);
  if (women && !bustDart) out.specs.push(['Bust shaping', `Knit — extra front length ${f(t.bustLength)} over the bust`]);

  // ---- Layer stacks → one cut entry per layer and fabric ----
  A.applyLayers(out, a);

  out.handles = blk.handles.concat(sl ? sl.handles : []);
  const kindOf = (g) => F.governing(a, g).kind;
  const vent = (g) => F.stack(a, g).every((l) => F.get(a, l.fabric).permeability === 'high');
  out.mockup = {
    type: 'flat', front: blk.front, back: blk.back, zip: a.zip, halfZip: a.halfZipLength, collarHeight: a.collarHeight || 0,
    sleeves: !sleeveless, sleeveLength: sl ? sl.length : 0, sleeveHemFlat: sl ? sl.hemWidth / 2 : 0, sleeveAngle: long ? 28 : 50,
    raglan: rg ? { front: rg.ragF, back: rg.ragB, armFront: G.tagPath(rg.front, 'armhole'), armBack: G.tagPath(rg.back, 'armhole') } : null,
    pockets: pk ? { top: pk.topPath, marks: pk.marks } : null,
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
    if (!pc.group) return;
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

BD.apparel.designs.jersey = (a) => BD.apparel.buildTop(a, { kind: 'jersey' });
BD.apparel.designs.vest = (a) => BD.apparel.buildTop(a, { kind: 'vest', sleeveless: true });
BD.apparel.designs.thermal = (a) => BD.apparel.buildTop(a, { kind: 'thermal' });
