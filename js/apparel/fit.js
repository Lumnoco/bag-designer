// Fit presets modelled on Voler's range (Aero, Race, Club, Casual, Tri,
// Wind outerwear, Thermal outerwear). Starting values only — calibrate
// against a garment that fits.
//
// ease:      % of body girth for a knit with REF_STRETCH % crosswise stretch.
//            Negative ease scales with the actual fabric's stretch.
// woven:     mm added to body girth when the panel is woven / non-stretch.
// layering:  mm added to chest/waist/hip girth for wearing over layers.
// length:    % vertical change for knits at REF_STRETCH (scaled by stretchV).
// armhole:   mm added to armhole depth (negative = higher, closer armhole).
// shoulder:  mm added to total shoulder width.
// capEase:   sleeve cap length minus armhole length, mm (knit). Wovens add 10.
// posture:   default riding posture 0 (upright) – 1 (aggressive).
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};

BD.apparel.fit = (function () {
  const REF_STRETCH = 40;
  const Z = (chest, waist, hip, biceps, wrist) => ({ chest, waist, hip, biceps, wrist });

  const PRESETS = {
    aero: { name: 'Aero', ease: Z(-10, -10, -8, -12, -5), woven: Z(40, 40, 40, 20, 20), layering: 0, length: -3, armhole: -20, shoulder: 0, capEase: 0, posture: 0.8,
      note: 'Second skin. Trim, stretchy, aero-patterned.' },
    race: { name: 'Race', ease: Z(-5, -5, -4, -8, -3), woven: Z(50, 50, 50, 25, 20), layering: 0, length: -2, armhole: -15, shoulder: 0, capEase: 0, posture: 0.6,
      note: 'Snug but not skin tight.' },
    club: { name: 'Club', ease: Z(2, 2, 2, -2, 0), woven: Z(70, 70, 70, 35, 25), layering: 0, length: 0, armhole: -5, shoulder: 5, capEase: 3, posture: 0.4,
      note: 'About a size roomier than Race; room in chest and shoulders.' },
    casual: { name: 'Casual', ease: Z(8, 10, 8, 5, 5), woven: Z(100, 100, 100, 50, 30), layering: 0, length: 0, armhole: 5, shoulder: 10, capEase: 5, posture: 0.2,
      note: 'More freedom of movement than a road jersey.' },
    tri: { name: 'Tri', ease: Z(-10, -10, -8, -12, -5), woven: Z(40, 40, 40, 20, 20), layering: 0, length: -3, armhole: -15, shoulder: 15, capEase: 0, posture: 0.7,
      note: 'Aero, cut larger in the shoulders.' },
    wind: { name: 'Wind outerwear', ease: Z(-5, -5, -4, -5, 0), woven: Z(60, 60, 60, 40, 30), layering: 0, length: 0, armhole: 5, shoulder: 5, capEase: 3, posture: 0.6,
      note: 'Close to body; stretch panels stop flapping.' },
    thermal: { name: 'Thermal outerwear', ease: Z(4, 4, 4, 2, 2), woven: Z(90, 90, 90, 45, 30), layering: 40, length: 0, armhole: 10, shoulder: 5, capEase: 5, posture: 0.5,
      note: 'Fits over thermal layers.' }
  };

  function preset(state) {
    const custom = (state.customFits || []).find((c) => c.id === state.fit);
    return custom || PRESETS[state.fit] || PRESETS.race;
  }

  // Garment girth for a body girth `body` in `zone` on fabric `fab`.
  // `loft` (mm total thickness of flat-lined layers) adds 2π·t.
  function girth(zone, body, pre, fab, loft) {
    const L = BD.apparel.fabrics;
    const layer = (zone === 'chest' || zone === 'waist' || zone === 'hip') ? pre.layering : 0;
    const loftEase = 2 * Math.PI * (loft || 0);
    if (L.isWovenLike(fab)) return { g: body + pre.woven[zone] + layer + loftEase, pct: null, mm: pre.woven[zone] + layer + loftEase };
    let e = pre.ease[zone];
    if (e < 0) e *= Math.min(1.5, fab.stretchH / REF_STRETCH);
    const g = body * (1 + e / 100) + layer + loftEase;
    return { g, pct: e, mm: g - body };
  }

  function lengthFactor(pre, fab) {
    if (BD.apparel.fabrics.isWovenLike(fab)) return 1;
    return 1 + (pre.length / 100) * Math.min(1.5, fab.stretchV / REF_STRETCH);
  }

  function capEase(pre, fab) { return pre.capEase + (BD.apparel.fabrics.isWovenLike(fab) ? 10 : 0); }

  // Custom preset derived from `base` so finished girths hit garment
  // targets (e.g. chest = 2 × flat chest) for these panel fabrics.
  // zones: [{ zone: 'chest'|'waist'|'hip', body, target }] — zones without a
  // target keep the base preset's ease. Front and back get equal girths where
  // possible; a woven / non-stretch panel never drops below body + loft and
  // the other panel makes up the rest.
  function calibrate(base, zones, front, back, meta) {
    const L = BD.apparel.fabrics;
    const pre = JSON.parse(JSON.stringify(base));
    pre.layering = 0;
    const le = (side) => 2 * Math.PI * (side.loft || 0);   // girth() adds 2π·loft
    const knitPct = (g, body, side) => {
      let e = ((g - le(side)) / body - 1) * 100;
      if (e < 0) e /= Math.min(1.5, side.fab.stretchH / REF_STRETCH);
      return e;
    };
    const result = {};
    zones.forEach(({ zone, body, target }) => {
      let gF = target, gB = target;
      if (L.isWovenLike(front.fab) && gF < body + le(front)) { gF = body + le(front); gB = 2 * target - gF; }
      if (L.isWovenLike(back.fab) && gB < body + le(back)) { gB = body + le(back); gF = 2 * target - gB; }
      for (const [g, side] of [[gF, front], [gB, back]]) {
        if (L.isWovenLike(side.fab)) pre.woven[zone] = g - body - le(side);
        else pre.ease[zone] = knitPct(g, body, side);
      }
      result[zone] = { target, front: gF, back: gB };
    });
    return Object.assign(pre, meta || {}, { calibrated: result });
  }
  // Chest-only calibration; waist and hip take the chest's ease.
  function calibrateChest(base, body, target, front, back, meta) {
    const pre = calibrate(base, [{ zone: 'chest', body, target }], front, back, meta);
    ['waist', 'hip'].forEach((z) => { pre.woven[z] = pre.woven.chest; pre.ease[z] = pre.ease.chest; });
    return pre;
  }

  return { REF_STRETCH, PRESETS, preset, girth, lengthFactor, capEase, calibrate, calibrateChest };
})();
