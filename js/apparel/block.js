// Half front / half back torso block drafted from garment targets.
// Coordinates: mm, y down, nape (CB neck) at (0,0), CB/CF on x = 0.
// Proportional method after Aldrich-style knit blocks, adapted for
// cycling: posture wedges, drop tail, women's knit bust length.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};

BD.apparel.block = (function () {
  const G = BD.geom;
  const norm = (v) => { const L = Math.hypot(v.x, v.y) || 1; return { x: v.x / L, y: v.y / L }; };
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const add = (a, v, k) => ({ x: a.x + v.x * (k == null ? 1 : k), y: a.y + v.y * (k == null ? 1 : k) });
  const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

  // Handle registry: every control point goes through ctl() so user drag
  // offsets (stored as dx/dy from the parametric position) can be applied.
  // If `tangent` is given the offset is projected onto it (slides only).
  function handles(overrides) {
    const list = [];
    return {
      list,
      ctl(id, pt, tangent, anchor) {
        const o = (overrides || {})[id];
        let q = pt;
        if (o) {
          if (tangent) { const t = norm(tangent); const d = o.dx * t.x + o.dy * t.y; q = { x: pt.x + d * t.x, y: pt.y + d * t.y }; }
          else q = { x: pt.x + o.dx, y: pt.y + o.dy };
        }
        list.push({ id, base: pt, pt: q, tangent: tangent || null, anchor: anchor || null });
        return q;
      }
    };
  }

  // Side seam through underarm (vertical tangent) → waist → hem.
  function sideSeam(b, H, ua, w, hem, prefix) {
    const t1 = (w.y - ua.y) / 3, t2 = (hem.y - w.y) / 3;
    const tw = norm(sub(hem, ua));
    b.curve(H.ctl(prefix + '.side.c1', add(ua, { x: 0, y: 1 }, t1), { x: 0, y: 1 }, 'ua'), H.ctl(prefix + '.side.c2', add(w, tw, -t1), tw, 'waist'), w, null, 'side');
    const te = norm(sub(hem, w));
    b.curve(H.ctl(prefix + '.side.c3', add(w, tw, t2), tw, 'waist'), H.ctl(prefix + '.side.c4', add(hem, te, -t2 * 0.9), te, 'hemside'), hem, null, 'side');
    return te;
  }

  // Armhole: shoulder point → across point (vertical tangent) → underarm (horizontal tangent).
  function armhole(b, H, sp, across, ua, u, prefix) {
    const perp = { x: -u.y, y: u.x }; // perpendicular to shoulder line, pointing down/in
    const l1 = (across.y - sp.y) / 3, l2x = (ua.x - across.x), l2y = (ua.y - across.y);
    b.curve(H.ctl(prefix + '.arm.c1', add(sp, perp, l1), perp, 'sp'), H.ctl(prefix + '.arm.c2', add(across, { x: 0, y: -1 }, l1), { x: 0, y: 1 }, 'across'), across, null, 'armhole');
    b.curve(H.ctl(prefix + '.arm.c3', add(across, { x: 0, y: 1 }, l2y * 0.55), { x: 0, y: 1 }, 'across'), H.ctl(prefix + '.arm.c4', add(ua, { x: -1, y: 0 }, l2x * 0.75 + 5), { x: 1, y: 0 }, 'ua'), ua, null, 'armhole');
  }

  // Lengthen/shorten toward the centre line, leaving side seams alone.
  // shift(y) ramps in over [y0,y1]; factor fades from 1 at x=0 to 0 at xRef.
  function wedge(shape, amount, y0, y1, xRef) {
    if (!amount) return shape;
    const pts = shape.pts.map((p) => {
      const fx = smooth(1 - p.x / xRef);
      return { x: p.x, y: p.y + amount * fx * smooth((p.y - y0) / Math.max(1, y1 - y0)) };
    });
    return { pts, sa: shape.sa, tags: shape.tags };
  }

  const scaleY = (shape, fy) => ({ pts: shape.pts.map((p) => ({ x: p.x, y: p.y * fy })), sa: shape.sa, tags: shape.tags });

  // t: targets (see jersey.js). Returns tagged half shapes + key measures.
  function draft(t, overrides) {
    const H = handles(overrides);
    const bnw = t.neck / 5 - 2;                // half neck width
    const bnr = t.neck / 20;                   // HPS rises above nape
    const hps = { x: bnw, y: -bnr };
    const spX = t.shoulderHalf;
    const sp = { x: spX, y: -bnr + (spX - bnw) * Math.tan(t.slope * Math.PI / 180) };
    const u = norm(sub(sp, hps));
    const chestY = Math.max(t.scye, sp.y + 110);
    const midY = sp.y + (chestY - sp.y) * 0.5;
    const BL = t.backLength, hemY = t.backLength + t.hemBelowWaist;
    const perpUp = { x: u.y, y: -u.x };        // tangent arriving at HPS from the neckline

    // ---- Back ----
    const acrossB = { x: Math.min(t.acrossB, t.chestB - 15, spX - 5), y: midY };
    const uaB = { x: t.chestB, y: chestY };
    const wB = { x: t.waistB, y: BL }, hemB = { x: t.hipB, y: hemY };
    const b = G.builder(0, 0);
    b.curve(H.ctl('back.neck.c1', { x: bnw * 0.55, y: 0 }, { x: 1, y: 0 }, 'cb'), H.ctl('back.neck.c2', add(hps, perpUp, -bnr * 0.9), perpUp, 'hps'), hps, null, 'neck');
    b.line(sp.x, sp.y, null, 'shoulder');
    armhole(b, H, sp, acrossB, uaB, u, 'back');
    const teB = sideSeam(b, H, uaB, wB, hemB, 'back');
    const drop = t.dropTail || 0;
    const cbHem = { x: 0, y: hemY + drop };
    const hemPerpB = { x: -teB.y, y: teB.x };
    b.curve(H.ctl('back.hem.c1', add(hemB, hemPerpB, hemB.x * 0.35), hemPerpB, 'hemside'), H.ctl('back.hem.c2', { x: hemB.x * 0.45, y: cbHem.y }, { x: 1, y: 0 }, 'cb'), cbHem, null, 'hem');
    let back = b.close(null, 'cb');

    // ---- Front ----
    const fnY = hps.y + t.frontNeckDepth;
    const acrossF = { x: Math.min(t.acrossF, t.chestF - 20, spX - 10), y: midY + 12 };
    const uaF = { x: t.chestF, y: chestY };
    const wF = { x: t.waistF, y: BL }, hemF = { x: t.hipF, y: hemY };
    const f = G.builder(0, fnY);
    f.curve(H.ctl('front.neck.c1', { x: bnw * 0.6, y: fnY }, { x: 1, y: 0 }, 'cf'), H.ctl('front.neck.c2', add(hps, perpUp, -(fnY - hps.y) * 0.55), perpUp, 'hps'), hps, null, 'neck');
    f.line(sp.x, sp.y, null, 'shoulder');
    armhole(f, H, sp, acrossF, uaF, u, 'front');
    const teF = sideSeam(f, H, uaF, wF, hemF, 'front');
    const hemPerpF = { x: -teF.y, y: teF.x };
    const cfHem = { x: 0, y: hemY };
    f.curve(H.ctl('front.hem.c1', add(hemF, hemPerpF, hemF.x * 0.22), hemPerpF, 'hemside'), H.ctl('front.hem.c2', { x: hemF.x * 0.45, y: hemY }, { x: 1, y: 0 }, 'cf'), cfHem, null, 'hem');
    if (t.halfZip > 0) {
      // Upper CF (zip) and lower CF (seam or fold) carry different tags.
      f.line(0, Math.min(hemY - 20, fnY + t.halfZip), null, 'cf');
      var front = f.close(null, 'cfZip');
    } else {
      var front = f.close(null, t.cfTag || 'cf');
    }

    // ---- Posture + bust wedges, then vertical knit reduction ----
    const minSideB = Math.min(uaB.x, wB.x, hemB.x), minSideF = Math.min(uaF.x, wF.x, hemF.x);
    back = wedge(back, t.backWedge, sp.y + 10, midY, Math.min(acrossB.x, minSideB * 0.85));
    const frontShift = (t.bustLength || 0) - (t.frontWedge || 0);
    const fy0 = t.bustY != null ? t.bustY - 40 : chestY, fy1 = t.bustY != null ? t.bustY + 40 : chestY + (BL - chestY) * 0.5;
    front = wedge(front, frontShift, fy0, fy1, minSideF * 0.85);
    // Woven women's front: extra length across the full width; a side bust dart removes it at the seam.
    if (t.bustDart) front = wedge(front, t.bustDart, fy0, fy1, 1e9);
    back = scaleY(back, t.fy);
    front = scaleY(front, t.fy);

    const len = (s, tag) => G.tagLength(s, tag);
    return {
      back, front, handles: H.list,
      levels: { chestY: chestY * t.fy, waistY: BL * t.fy, hemY: hemY * t.fy, spY: sp.y * t.fy },
      pts: { hps, sp, uaB, uaF },
      armholeB: len(back, 'armhole'), armholeF: len(front, 'armhole'),
      neckB: len(back, 'neck'), neckF: len(front, 'neck'),
      cfLen: len(front, 'cf') + len(front, 'cfZip'),
      hemB: len(back, 'hem'), hemF: len(front, 'hem'),
      armholeDepth: (chestY - sp.y) * t.fy
    };
  }

  return { draft, handles, norm, sub, add };
})();
