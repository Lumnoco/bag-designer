// Cycling jersey: front (pair, CF zip), back (on fold), set-in sleeves,
// stand collar. Drafted from body measurements + fit preset + fabric.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};
BD.apparel.designs = BD.apparel.designs || {};

BD.apparel.designs.jersey = function (a) {
  const A = BD.apparel, G = BD.geom, P = BD.parts;
  const f = (mm) => BD.units.fmt(mm, BD.state.units);
  const out = { pieces: [], seams: [], hardware: [], specs: [], warnings: [], checkSpecs: [], handles: [] };

  const M = A.measure.resolve(a.profile);
  const pre = A.fit.preset(a);
  const fab = A.fabrics.get(a, a.mainFabric);
  const woven = A.fabrics.isWovenLike(fab);
  const women = M.block === 'womens';
  const posture = a.postureMode === 'custom' ? Math.max(0, Math.min(100, a.posture)) / 100 : pre.posture;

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
    neck: M.neck, shoulderHalf: M.shoulder / 2 + pre.shoulder / 2, slope: M.shoulderSlope,
    scye: M.girth / 8 + (women ? 95 : 105) + pre.armhole,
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
  out.warnings.push(...(blk.warnings || []));

  // ---- Sleeve ----
  const long = a.sleeveLength === 'long';
  const sl = A.sleeve.draft({
    armF: blk.armholeF, armB: blk.armholeB, biceps: g.biceps.g, capEase: A.fit.capEase(pre, fab),
    hem: long ? g.wrist.g + 15 : g.biceps.g * 0.92,
    length: long ? M.armLength * fy + (a.longSleeveExtra || 0) + posture * 20 : a.shortSleeve,
    pitch: 4 + posture * 10, depth: blk.armholeDepth, overrides: a.handles
  });
  out.warnings.push(...sl.warnings);

  // ---- Collar ----
  const neckHalf = blk.neckF + blk.neckB;
  const collarShape = A.style.collar(neckHalf, a.collarHeight, a.collarCurve);

  // ---- Seam allowances by tag ----
  const z = P.zipper(a);
  const SA = {
    neck: a.sa, shoulder: a.sa, armhole: a.sa, side: a.sa, hem: a.hemAllow, cb: 0, cfFold: 0,
    cf: a.zip === 'full' ? z.zipSA : a.sa, cfZip: z.zipSA,
    capB: a.sa, capF: a.sa, underarmF: a.sa, underarmB: a.sa, sleeveHem: a.sleeveHemAllow,
    collarNeck: a.sa, collarCF: a.zip === 'none' ? a.sa : z.zipSA, collarTop: a.sa
  };
  const withSA = (shape) => G.applySA(shape, SA);

  // Notch helpers: point at arc length s along the edges carrying `tag`.
  const at = (shape, tag, s) => { const q = G.alongPolyline(G.tagPath(shape, tag), s); return { x: q.x, y: q.y }; };
  const fromEnd = (shape, tag, s) => at(shape, tag, G.tagLength(shape, tag) - s);
  const nF = blk.armholeF * 0.36, nB = blk.armholeB * 0.36; // from underarm
  const zipFront = a.zip !== 'none';

  out.pieces.push(P.piece({
    id: 'front', name: 'Front', qty: zipFront ? 2 : 1, pair: zipFront, fold: zipFront ? null : 'cfFold',
    material: 'main', shape: withSA(blk.front),
    notches: [fromEnd(blk.front, 'armhole', nF)],
    note: zipFront ? 'Cut 1 pair (mirror). CF edge takes the zipper.' : 'Cut on fold at CF.'
  }));
  out.pieces.push(P.piece({
    id: 'back', name: 'Back', qty: 1, fold: 'cb', material: 'main', shape: withSA(blk.back),
    notches: [fromEnd(blk.back, 'armhole', nB), fromEnd(blk.back, 'armhole', nB + 6)],
    note: 'Cut on fold at CB.'
  }));
  const capRatioF = sl.capF / blk.armholeF, capRatioB = sl.capB / blk.armholeB;
  out.pieces.push(P.piece({
    id: 'sleeve', name: long ? 'Sleeve (long)' : 'Sleeve (short)', qty: 2, pair: true, material: 'main', shape: withSA(sl.shape),
    notches: [sl.top, fromEnd(sl.shape, 'capF', nF * capRatioF), at(sl.shape, 'capB', nB * capRatioB), at(sl.shape, 'capB', (nB + 6) * capRatioB)],
    note: 'Single notch = front, double = back. Top notch to shoulder seam.'
  }));
  out.pieces.push(P.piece({
    id: 'collar', name: 'Collar', qty: 2, fold: 'cb', material: 'main', shape: withSA(collarShape),
    notches: [at(collarShape, 'collarNeck', blk.neckB)],
    note: 'Outer + inner collar. Notch matches the shoulder seam.'
  }));

  // ---- Seams, checks ----
  const side = (s) => G.tagLength(s, 'side');
  const shoulder = (s) => G.tagLength(s, 'shoulder');
  out.seams.push(
    { name: 'Shoulder', length: shoulder(blk.front), count: 2 },
    { name: 'Side', length: side(blk.front), count: 2 },
    { name: 'Sleeve into armhole', length: sl.capF + sl.capB, count: 2 },
    { name: 'Sleeve underarm', length: sl.underarm, count: 2 },
    { name: 'Collar to neckline', length: 2 * neckHalf, count: 1 },
    { name: 'Hem', length: 2 * (blk.hemF + blk.hemB), count: 1 },
    { name: 'Sleeve hem', length: sl.hemWidth, count: 2 }
  );
  const cfLen = blk.cfLen + a.collarHeight;
  if (zipFront) out.seams.push({ name: a.zip === 'full' ? 'CF zipper' : 'Half zip', length: a.zip === 'full' ? cfLen : a.halfZipLength + a.collarHeight, count: 2 });
  out.checkSpecs.push(
    { name: 'Side seam front/back', a: side(blk.back), b: side(blk.front), tol: 1.5 },
    { name: 'Shoulder seam front/back', a: shoulder(blk.back), b: shoulder(blk.front), tol: 1 },
    { name: 'Sleeve cap vs armhole', a: blk.armholeF + blk.armholeB, b: G.tagLength(sl.shape, 'capF') + G.tagLength(sl.shape, 'capB'), ease: A.fit.capEase(pre, fab), tol: 2 },
    { name: 'Sleeve underarm front/back', a: G.tagLength(sl.shape, 'underarmB'), b: G.tagLength(sl.shape, 'underarmF'), tol: 1 },
    { name: 'Collar vs neckline', a: neckHalf, b: G.tagLength(collarShape, 'collarNeck'), tol: 1 }
  );

  if (zipFront) out.hardware.push(...A.style.frontZip(a, a.zip === 'full' ? cfLen : a.halfZipLength + a.collarHeight, a.zip));

  // ---- Specs ----
  const ez = (k) => g[k].pct != null ? `${g[k].pct >= 0 ? '+' : ''}${g[k].pct.toFixed(1)}%` : `+${f(g[k].mm)}`;
  out.specs.push(
    ['Fit', `${pre.name} · ${fab.name} (${fab.stretchH}% stretch)${woven ? ' — woven ease' : ''}`],
    ['Riding posture', `${Math.round(posture * 100)}%`],
    ['Finished chest', `${f(g.chest.g)} (body ${f(M.girth)}, ${ez('chest')})`],
    ['Finished waist', `${f(g.waist.g)} (body ${f(M.waist)}, ${ez('waist')})`],
    ['Finished hem girth', `${f(g.hip.g)} (body ${f(M.hip)}, ${ez('hip')})`],
    ['Back length (CB, with drop tail)', f(G.tagLength(blk.back, 'cb'))],
    ['Armhole depth', f(blk.armholeDepth)],
    ['Sleeve cap height', f(sl.capHeight)],
    ['Sleeve length', `${f(sl.length)} from shoulder point`]
  );
  if (women) out.specs.push(['Bust shaping', woven ? 'Woven — bust dart added in a later phase' : `Knit — extra front length ${f(t.bustLength)} over the bust`]);

  out.handles = blk.handles.concat(sl.handles);
  out.mockup = {
    type: 'flat', front: blk.front, back: blk.back, sleeveLength: sl.length, sleeveHemFlat: sl.hemWidth / 2, sleeveAngle: long ? 28 : 50,
    sp: { x: blk.pts.sp.x, y: blk.pts.sp.y * fy }, zip: a.zip, halfZip: a.halfZipLength, collarHeight: a.collarHeight,
    kind: fab.kind
  };
  return out;
};
