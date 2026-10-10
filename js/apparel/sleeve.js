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
      bc1: ctl('sleeve.capB.c1', { x: -hb + hb * 0.42, y: h }, { x: 1, y: 0 }, b0),
      bc2: ctl('sleeve.capB.c2', { x: pitch - hb * 0.62, y: 0 }, { x: 1, y: 0 }, top),
      fc1: ctl('sleeve.capF.c1', { x: pitch + hb * 0.58, y: 0 }, { x: 1, y: 0 }, top),
      fc2: ctl('sleeve.capF.c2', { x: hb - hb * 0.48, y: h }, { x: 1, y: 0 }, f3)
    };
  }

  // Includes any dragged cap handles, so the cap height re-solves around them.
  function capLength(h, B, pitch, overrides) {
    const c = capCurves(h, B, pitch, overrides ? BD.apparel.block.handles(overrides) : null);
    return G.bezLength(c.b0, c.bc1, c.bc2, c.top) + G.bezLength(c.top, c.fc1, c.fc2, c.f3);
  }

  // o: { armF, armB, biceps (garment width), hem (garment circumference at hem),
  //      length (cap top to hem), capEase, pitch, depth (armhole depth), overrides }
  function draft(o) {
    const target = o.armF + o.armB + o.capEase;
    const B = o.biceps;
    let lo = Math.max(20, o.depth * 0.15), hi = o.depth * 1.1;
    const warnings = [];
    if (o.capHeight) { lo = hi = o.capHeight; }
    else if (capLength(hi, B, o.pitch, o.overrides) < target) warnings.push('Sleeve cap cannot reach the armhole length — biceps width is too small for this armhole. Increase biceps ease or raise the armhole.');
    if (!o.capHeight && capLength(lo, B, o.pitch, o.overrides) > target) warnings.push('Biceps is too wide for this armhole — the cap would be almost flat. Reduce biceps ease or lower the armhole.');
    for (let i = 0; i < (o.capHeight ? 0 : 60); i++) {
      const mid = (lo + hi) / 2;
      if (capLength(mid, B, o.pitch, o.overrides) < target) lo = mid; else hi = mid;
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

  // ---- Raglan conversion ----
  // Cut a shoulder section off each bodice along a raglan line (neck point →
  // armhole point), split the set-in sleeve down its centre line, and attach
  // each section to its half sleeve (shoulder point → cap top, armhole point
  // → matching cap point). Result: two-piece raglan sleeve with an overarm seam.
  function raglan(blk, sl, o) {
    const out = { warnings: [] };
    const halves = G.splitShape(sl.shape, [{ x: sl.top.x, y: sl.top.y - 40 }, { x: 0, y: sl.length + 40 }], null, 'overarm');
    if (!halves) { out.warnings.push('Could not split the sleeve for raglan.'); return null; }
    const hasTag = (s, t) => s.tags.includes(t);
    const halfF = hasTag(halves[0], 'capF') ? halves[0] : halves[1];
    const halfB = halfF === halves[0] ? halves[1] : halves[0];

    function side(bodice, half, isFront) {
      const neck = G.tagPath(bodice, 'neck');           // centre → HPS
      const arm = G.tagPath(bodice, 'armhole');         // SP → underarm
      const shoulder = G.tagPath(bodice, 'shoulder');   // HPS → SP
      const Ln = G.polyLength(neck), La = G.polyLength(arm);
      const offset = Math.min(isFront ? o.neckF : o.neckB, Ln * 0.6);
      const Np = G.alongPolyline(neck, Ln - offset);
      const lowLen = o.armFrac * La;                    // armhole kept on the bodice
      let Ap = G.alongPolyline(arm, La - lowLen);
      const sp = arm[0];
      // Raglan line: gentle curve bowing toward the shoulder.
      const dir = { x: Ap.x - Np.x, y: Ap.y - Np.y };
      let perp = { x: dir.y, y: -dir.x };
      const L = Math.hypot(perp.x, perp.y) || 1; perp = { x: perp.x / L, y: perp.y / L };
      const mid = { x: (Np.x + Ap.x) / 2, y: (Np.y + Ap.y) / 2 };
      if ((sp.x - mid.x) * perp.x + (sp.y - mid.y) * perp.y < 0) perp = { x: -perp.x, y: -perp.y };
      const c1 = { x: Np.x + dir.x / 3 + perp.x * o.bow, y: Np.y + dir.y / 3 + perp.y * o.bow };
      const c2 = { x: Np.x + dir.x * 2 / 3 + perp.x * o.bow, y: Np.y + dir.y * 2 / 3 + perp.y * o.bow };
      const line = G.bezSample(Np, c1, c2, Ap, 28);
      const t0 = G.alongPolyline(line, 0), t1 = G.alongPolyline(line, G.polyLength(line));
      const ext = [{ x: Np.x - t0.dx * 4, y: Np.y - t0.dy * 4 }].concat(line, [{ x: Ap.x + t1.dx * 4, y: Ap.y + t1.dy * 4 }]);
      const parts = G.splitShape(bodice, ext, null, 'raglan');
      const main = hasTag(parts[0], 'side') ? parts[0] : parts[1];
      // Use the bodice's actual raglan edge (where the split met the outline)
      // so bodice and sleeve raglan seams are identical copies.
      let cutLine = G.tagPath(main, 'raglan');
      const dN = (q) => Math.hypot(q.x - Np.x, q.y - Np.y);
      if (dN(cutLine[0]) > dN(cutLine[cutLine.length - 1])) cutLine = G.reversed(cutLine);
      line.splice(0, line.length, ...cutLine);
      Ap = cutLine[cutLine.length - 1];

      // Matching point on the sleeve cap, measured from the underarm.
      const capTag = isFront ? 'capF' : 'capB';
      const capRaw = G.tagPath(half, capTag);
      const capU2T = isFront ? G.reversed(capRaw) : capRaw;         // underarm → top
      // Cap point X whose chord to the cap top equals the bodice chord SP→A', so
      // both the shoulder point and the armhole point land exactly. Any small
      // length residual is absorbed as ease in the underarm curve.
      const T = capU2T[capU2T.length - 1];
      const chord = Math.hypot(sp.x - Ap.x, sp.y - Ap.y);
      const capLen = G.polyLength(capU2T);
      let lo = 0, hi = capLen;
      for (let i = 0; i < 50; i++) {
        const m = (lo + hi) / 2, q = G.alongPolyline(capU2T, m);
        if (Math.hypot(T.x - q.x, T.y - q.y) > chord) lo = m; else hi = m;
      }
      const sCap = (lo + hi) / 2;
      const Acap = G.alongPolyline(capU2T, sCap);
      const lowerCap = G.subPath(capU2T, 0, sCap);
      // The front bodice faces away from the front cap, so work with its mirror image.
      const mir = isFront ? (q) => ({ x: -q.x, y: q.y }) : (q) => q;
      // Rigid placement: armhole point lands exactly on the cap point, shoulder
      // point swings onto the cap top. Raglan length is preserved exactly.
      const tf = G.rigid(mir(Ap), mir(sp), Acap, T);
      const neckSec = G.subPath(neck, Ln - offset, Ln).map(mir).map(tf);   // N'' → HPS''
      const shoulderT = shoulder.map(mir).map(tf);                          // HPS'' → SP''
      const rag = line.map(mir).map(tf);                                    // N'' → A''

      // Overarm seam: sleeve centre line (hem → top) then shoulder (T → HPS''), corner rounded.
      let center = G.tagPath(half, 'overarm');
      if (center[0].y < center[center.length - 1].y) center = G.reversed(center);
      // Centre line up to the cap top, then over the (re-placed) shoulder point to the neck.
      const over = center.concat(G.reversed(shoulderT));
      const overarm = G.filletAt(over, center.length - 1, o.round);
      const underarm = isFront ? G.tagPath(half, 'underarmF') : G.reversed(G.tagPath(half, 'underarmB'));
      let hem = G.tagPath(half, 'sleeveHem');
      if (!isFront) hem = G.reversed(hem);
      const uTag = isFront ? 'underarmF' : 'underarmB';

      const b = G.builder(Acap.x, Acap.y);
      b.path(G.reversed(lowerCap).slice(1), null, capTag);
      b.path(underarm.slice(1), null, uTag);
      b.path(hem.slice(1), null, 'sleeveHem');
      b.path(overarm.slice(1), null, 'overarm');
      b.path(G.reversed(neckSec).slice(1), null, 'neck');
      const sleeve = b.path(rag.slice(1, -1), null, 'raglan').close(null, 'raglan');
      return { main, sleeve, ragBodice: line, Np, Ap, lowLen: G.tagLength(main, 'armhole'), offset, lowCap: G.polyLength(lowerCap) };
    }

    const F = side(blk.front, halfF, true), B = side(blk.back, halfB, false);
    return Object.assign(out, {
      front: F.main, back: B.main, sleeveF: F.sleeve, sleeveB: B.sleeve,
      ragF: F.ragBodice, ragB: B.ragBodice,
      underarmResidual: F.lowCap + B.lowCap - F.lowLen - B.lowLen,
      neckTotal: G.tagLength(F.main, 'neck') + G.tagLength(F.sleeve, 'neck') + G.tagLength(B.sleeve, 'neck') + G.tagLength(B.main, 'neck'),
      neckBackToRaglan: G.tagLength(B.main, 'neck')
    });
  }

  // Raglan sleeves discard the cap above the raglan point, so the cap height
  // is free: solve it so the underarm curve carries `ease` (sleeve - bodice).
  function solveRaglan(blk, sleeveOpts, rgOpts, ease) {
    const run = (h) => {
      const sl = draft(Object.assign({}, sleeveOpts, { capHeight: h }));
      const rg = raglan(blk, sl, rgOpts);
      return { sl, rg, r: rg ? rg.underarmResidual - ease : Infinity };
    };
    let lo = sleeveOpts.depth * 0.35, hi = sleeveOpts.depth * 1.3;
    let a = run(lo), b = run(hi);
    if (!(a.r < 0 && b.r > 0)) return Math.abs(a.r) < Math.abs(b.r) ? a : b;
    for (let i = 0; i < 28; i++) {
      const m = run((lo + hi) / 2);
      if (m.r < 0) { lo = (lo + hi) / 2; a = m; } else { hi = (lo + hi) / 2; b = m; }
      if (Math.abs(m.r) < 0.05) return m;
    }
    return Math.abs(a.r) < Math.abs(b.r) ? a : b;
  }

  return { draft, capLength, raglan, solveRaglan };
})();
