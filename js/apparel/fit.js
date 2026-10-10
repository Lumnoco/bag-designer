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

  return { REF_STRETCH, PRESETS, preset, girth, lengthFactor, capEase };
})();
