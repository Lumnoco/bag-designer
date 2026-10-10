// Set-in sleeve drafted to fit the bodice armhole.
// Coordinates: cap top near (0,0), sleeve hangs toward +y, back on -x.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};

BD.apparel.sleeve = (function () {
  const G = BD.geom;

  // Cap curve control points for cap height h, biceps width B, forward pitch.
  function capCurves(h, B, pitch, H) {
    const hb = B / 2;
    const top = { x: pitch, y: 0 };
    const b0 = { x: -hb, y: h };
    const f3 = { x: hb, y: h };
    const ctl = H ? H.ctl : (id, pt) => pt;
    return {
      top, b0, f3,
      bc1: ctl('sleeve.capB.c1', { x: -hb + hb * 0.42, y: h }, { x: 1, y: 0 }, 'underarm'),
      bc2: ctl('sleeve.capB.c2', { x: pitch - hb * 0.62, y: 0 }, { x: 1, y: 0 }, 'top'),
      fc1: ctl('sleeve.capF.c1', { x: pitch + hb * 0.58, y: 0 }, { x: 1, y: 0 }, 'top'),
      fc2: ctl('sleeve.capF.c2', { x: hb - hb * 0.48, y: h }, { x: 1, y: 0 }, 'underarm')
    };
  }

  function capLength(h, B, pitch) {
    const c = capCurves(h, B, pitch);
    return G.bezLength(c.b0, c.bc1, c.bc2, c.top) + G.bezLength(c.top, c.fc1, c.fc2, c.f3);
  }

  // o: { armF, armB, biceps (garment width), hem (garment circumference at hem),
  //      length (cap top to hem), capEase, pitch, depth (armhole depth), overrides }
  function draft(o) {
    const target = o.armF + o.armB + o.capEase;
    const B = o.biceps;
    let lo = Math.max(20, o.depth * 0.15), hi = o.depth * 1.1;
    const warnings = [];
    if (capLength(hi, B, o.pitch) < target) warnings.push('Sleeve cap cannot reach the armhole length — biceps width is too small for this armhole. Increase biceps ease or raise the armhole.');
    if (capLength(lo, B, o.pitch) > target) warnings.push('Biceps is too wide for this armhole — the cap would be almost flat. Reduce biceps ease or lower the armhole.');
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (capLength(mid, B, o.pitch) < target) lo = mid; else hi = mid;
    }
    const h = (lo + hi) / 2;

    const H = BD.apparel.block.handles(o.overrides);
    const c = capCurves(h, B, o.pitch, H);
    const L = Math.max(o.length, h + 30);
    const hw = Math.min(o.hem, B) / 2;
    const b = G.builder(c.b0.x, c.b0.y);
    b.curve(c.bc1, c.bc2, c.top, null, 'capB');
    b.curve(c.fc1, c.fc2, c.f3, null, 'capF');
    b.line(hw, L, null, 'underarmF');
    b.line(-hw, L, null, 'sleeveHem');
    const shape = b.close(null, 'underarmB');
    return {
      shape, handles: H.list, capHeight: h, warnings,
      capB: G.tagLength(shape, 'capB'), capF: G.tagLength(shape, 'capF'),
      underarm: G.tagLength(shape, 'underarmF'), hemWidth: 2 * hw, length: L, top: c.top
    };
  }

  return { draft, capLength };
})();
