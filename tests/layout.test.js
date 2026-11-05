// Manual fabric layouts (KEV-387): pieces dragged and turned on the Fabric
// layout tab. Placements are saved per fabric and piece copy; with none the
// automatic shelf layout is used unchanged.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const LY = BD.layout, G = BD.geom;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const bag = (style, o) => {
    const p = Object.assign(clone(BD.schema.DEFAULTS), BD.schema.PRESETS[style], { style, units: 'mm' }, o);
    BD.state = p;
    const r = BD.engine.compute(p);
    assert.ok(!r.error, r.error);
    return { p, r };
  };
  const SLING = { frontInset: 15, clamshell: true, organiser: true };
  const pos = (L) => L.placed.map((pl) => [pl.ref.key, +pl.x.toFixed(2), +pl.y.toFixed(2), LY.degOf(pl)]).join(' ');
  // A pinned copy of a layout, as the Fabric layout tab saves it before the first edit.
  const pin = (L) => ({ at: LY.snapshot(L) });

  test('layout: no placements gives exactly the automatic layout', () => {
    const { p, r } = bag('sling', SLING);
    for (const k of Object.keys(r.layouts)) {
      const list = r.pieces.filter((x) => x.material === k), auto = LY.fabric(list, r.fabrics[k].width, p);
      assert.equal(pos(r.layouts[k]), pos(auto), k);
      assert.ok(!r.layouts[k].manual, `${k} is automatic`);
      assert.equal(r.layouts[k].buy, auto.buy, `${k} yardage`);
    }
    // An empty placements entry (directional off, nothing placed) is automatic too.
    const q = bag('sling', Object.assign({ placements: { shell: { at: {} } } }, SLING));
    assert.equal(pos(q.r.layouts.shell), pos(r.layouts.shell));
  });

  test('layout: a pinned layout reproduces the automatic one; moving a copy changes the length and yardage', () => {
    const { r } = bag('tote', { construction: 'wrapGusset', frontInset: 25 });
    const L = r.layouts.shell, saved = pin(L);
    const m = bag('tote', { construction: 'wrapGusset', frontInset: 25, placements: { shell: clone(saved) } }).r.layouts.shell;
    assert.ok(m.manual, 'manual');
    assert.equal(pos(m), pos(L), 'same places');
    assert.near(m.length, L.length, 1e-6, 'same length');
    assert.ok(!m.repacked.length && !m.added.length && !m.overlaps.length, 'nothing re-packed, added or overlapping');
    // Move the first copy 300 mm further down the fabric.
    const k = L.placed[0].ref.key;
    saved.at[k].y = L.length + 300;
    const { p, r: r2 } = bag('tote', { construction: 'wrapGusset', frontInset: 25, placements: { shell: saved } });
    const M = r2.layouts.shell, pl = M.placed.find((x) => x.ref.key === k);
    assert.near(M.length, L.length + 300 + pl.h, 1e-6, 'length follows the moved copy');
    assert.near(M.buy, M.length * (1 + p.waste / 100), 1e-6, 'yardage follows the manual length');
  });

  test('layout: a hand placement survives a change that briefly repacks it', () => {
    const o = { construction: 'wrapGusset', frontInset: 25 };
    const L = bag('tote', o).r.layouts.shell, saved = pin(L);
    const k = L.placed[0].ref.key;
    // Put it flush against the far selvedge, below everything.
    saved.at[k].y = L.length + 300;
    saved.at[k].x = L.width - L.placed[0].w;
    const mine = clone(saved.at[k]);
    // A bigger bag: that copy now runs past the selvedge, so it's re-packed.
    const p0 = bag('tote', o).p;
    const big = bag('tote', Object.assign({}, o, { W: p0.W + 80, H: p0.H + 80, D: p0.D + 40, placements: { shell: saved } })).r.layouts.shell;
    assert.ok(big.repacked.some((ref) => ref.key === k), 'copy re-packed');
    LY.settle(saved, big);
    assert.equal(JSON.stringify(saved.at[k]), JSON.stringify(mine), 'its saved place is kept');
    // Undo the change: it's back where the user put it.
    const back = bag('tote', Object.assign({ placements: { shell: saved } }, o)).r.layouts.shell;
    const pl = back.placed.find((x) => x.ref.key === k);
    assert.near(pl.y, mine.y, 1e-6, 'back in place');
  });

  test('layout: turns in 90° steps map the piece frame onto its placed box', () => {
    const { r } = bag('sling', SLING);
    const pl0 = r.layouts.shell.placed.find((pl) => !pl.ref.piece.fold && pl.ref.piece.w !== pl.ref.piece.h);
    for (const deg of LY.DEGS) {
      const { W, H } = LY.frame(pl0.ref.piece), sz = LY.turnedSize(deg, W, H);
      const pl = { ref: pl0.ref, x: 100, y: 200, deg, w: sz.w, h: sz.h };
      const b = G.bbox(LY.outlinesAt(pl)[0]);
      assert.near(b.x, 100, 0.5, `${deg}° x`); assert.near(b.y, 200, 0.5, `${deg}° y`);
      assert.near(b.w, sz.w, 0.5, `${deg}° w`); assert.near(b.h, sz.h, 0.5, `${deg}° h`);
    }
    // The old automatic `rot` is a 270° turn.
    assert.equal(LY.degOf({ rot: true }), 270);
    // Corners of the frame under each turn agree with the SVG matrix.
    const { W, H } = LY.frame(pl0.ref.piece);
    const m = LY.svgTransform({ ref: pl0.ref, x: 0, y: 0, deg: 90 }).match(/matrix\(([^)]+)\)/)[1].split(',').map(Number);
    const t = LY.turn(90, W, H)({ x: 10, y: 20 });
    assert.near(m[0] * 10 + m[2] * 20 + m[4], t.x, 1e-9); assert.near(m[1] * 10 + m[3] * 20 + m[5], t.y, 1e-9);
  });

  test('layout: overlaps use the real cut outlines, not boxes', () => {
    // Two copies of a round roll-top base: boxes overlapping at the corners, circles apart.
    const { r } = bag('rolltop', { baseShape: 'round' });
    const L = r.layouts.shell, base = L.placed.find((pl) => /base/i.test(pl.ref.piece.name));
    const d = base.w;
    const mk = (x, y, n) => ({ ref: Object.assign({}, base.ref, { key: 'b' + n, n }), x, y, w: base.w, h: base.h, deg: 0 });
    assert.equal(LY.overlaps([mk(0, 0, 1), mk(d * 0.8, d * 0.8, 2)]).length, 0, 'corners of the boxes overlap, the circles do not');
    assert.equal(LY.overlaps([mk(0, 0, 1), mk(d * 0.5, 0, 2)]).length, 1, 'circles overlap');
    assert.equal(LY.overlaps([mk(0, 0, 1), mk(d, 0, 2)]).length, 0, 'touching is not overlapping');
    // A rectangle wholly inside another still overlaps.
    const rect = L.placed.find((pl) => pl.ref.piece.isRect && pl.w > 100 && pl.h > 100);
    const small = { ref: Object.assign({}, rect.ref, { key: 's' }), x: 20, y: 20, w: rect.w, h: rect.h, deg: 0 };
    assert.equal(LY.overlaps([Object.assign({}, rect, { x: 0, y: 0 }), small]).length, 1, 'contained');
    // Edge to edge rectangles do not.
    assert.equal(LY.overlaps([Object.assign({}, rect, { x: 0, y: 0 }), Object.assign({}, small, { x: rect.w, y: 0 })]).length, 0, 'edge to edge');
  });

  test('layout: overlapping or turned copies on a directional fabric are warned', () => {
    const { r } = bag('pouch', { construction: 'wrapGusset', allowRotate: false });
    const saved = pin(r.layouts.shell), [a, b] = r.layouts.shell.placed;
    saved.at[b.ref.key].x = a.x + 5; saved.at[b.ref.key].y = a.y + 5;
    let q = bag('pouch', { construction: 'wrapGusset', allowRotate: false, placements: { shell: clone(saved) } }).r;
    assert.equal(q.layouts.shell.overlaps.length, 1, 'one overlap');
    assert.ok(q.warnings.some((w) => /Shell layout: .* overlaps /.test(w)), q.warnings.join(' | '));
    assert.near(q.layouts.shell.placed.find((pl) => pl.ref.key === b.ref.key).x, a.x + 5, 1e-6, 'an unchanged piece keeps a place the user chose, overlap and all');
    // Directional: a piece turned away from the grain-true layout is called out.
    saved.at[b.ref.key] = Object.assign(saved.at[b.ref.key], { x: 0, y: r.layouts.shell.length + 50, deg: 180 });
    saved.directional = true;
    q = bag('pouch', { construction: 'wrapGusset', allowRotate: false, placements: { shell: saved } }).r;
    assert.equal(q.layouts.shell.againstNap.map((x) => x.key).join(), b.ref.key);
    assert.ok(q.warnings.some((w) => /turned against the direction/.test(w)));
    // Pieces the automatic layout turned to save fabric count too.
    const rot = bag('pouch', { construction: 'wrapGusset', placements: { shell: { directional: true } } }).r.layouts.shell;
    assert.ok(!rot.manual && rot.againstNap.length === rot.placed.filter((pl) => pl.rot !== (pl.ref.piece.grain === 'horizontal')).length, 'automatic + directional');
    // Not directional: no warning for the same turn.
    delete saved.directional;
    q = bag('pouch', { construction: 'wrapGusset', allowRotate: false, placements: { shell: saved } }).r;
    assert.ok(!q.layouts.shell.againstNap && !q.warnings.some((w) => /against the direction/.test(w)));
  });

  test('layout: when pieces change, placements that still fit stay and the rest are re-packed and reported', () => {
    const o = { construction: 'wrapGusset' };
    const { r } = bag('tote', o);
    const L = r.layouts.shell, saved = pin(L);
    // A deeper bag: the gusset grows, the faces may not.
    const big = bag('tote', Object.assign({ placements: { shell: clone(saved) }, D: r.p.D + 60 }, o)).r.layouts.shell;
    const keptSame = big.placed.filter((pl) => !big.repacked.includes(pl.ref));
    assert.ok(keptSame.length > 0, 'some copies keep their place');
    keptSame.forEach((pl) => { const s = saved.at[pl.ref.key]; assert.near(pl.x, s.x, 1e-6); assert.near(pl.y, s.y, 1e-6); });
    assert.equal(big.overlaps.length, 0, 'no overlaps after re-packing');
    big.placed.forEach((pl) => assert.ok(pl.x >= -0.01 && pl.x + pl.w <= big.width + 0.01, 'inside the selvedges'));
    // A copy placed past a selvedge is re-packed.
    const out = clone(saved), k = L.placed[0].ref.key;
    out.at[k].x = L.width - 10;
    const o2 = bag('tote', Object.assign({ placements: { shell: out } }, o)).r.layouts.shell;
    assert.equal(o2.repacked.map((x) => x.key).join(), k, 'off the fabric: re-packed');
    // A new piece (a pocket) is placed automatically and reported as new.
    const withPocket = bag('tote', Object.assign({ placements: { shell: clone(saved) }, pockets: [{ type: 'slip', panel: 'front', w: 150, h: 100, offset: 25 }] }, o)).r.layouts.shell;
    assert.ok(withPocket.added.length >= 1 && withPocket.added.every((ref) => /pocket/i.test(ref.piece.name)), 'pocket added: ' + withPocket.added.map((x) => x.key));
    assert.equal(withPocket.repacked.length, 0, 'nothing else moved');
    assert.equal(withPocket.overlaps.length, 0);
  });

  test('layout: a cycling top keeps manual placements per fabric (fabric ids), pairs and folds included', () => {
    const A = BD.apparel, p = clone(BD.schema.DEFAULTS);
    p.category = 'apparel'; p.units = 'mm';
    p.ap.profile = A.measure.blank('mens');
    A.applyTemplate(p.ap, 'windVest');
    BD.state = p;
    const r = BD.engine.compute(p);
    assert.ok(!r.error, r.error);
    const k = Object.keys(r.layouts)[0], L = r.layouts[k];
    assert.ok(L.placed.some((pl) => pl.ref.piece.pair || pl.ref.piece.fold), 'vest has pairs or folds');
    const saved = pin(L), last = L.placed[L.placed.length - 1];
    saved.at[last.ref.key] = Object.assign(saved.at[last.ref.key], { x: 0, y: L.length + 100, deg: 90 });
    p.placements = { [k]: saved };
    const M = BD.engine.compute(p).layouts[k];
    assert.ok(M.manual && !M.repacked.length, 'manual, nothing re-packed');
    const pl = M.placed.find((x) => x.ref.key === last.ref.key);
    assert.equal(LY.degOf(pl), 90);
    assert.near(M.length, L.length + 100 + pl.h, 1e-6, 'length follows');
  });
};
