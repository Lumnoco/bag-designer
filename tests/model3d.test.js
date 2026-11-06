// The 3D preview's model (BD.model3d): built from the pieces' own geometry.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const M3 = BD.model3d;

  const run = (style, o) => {
    const p = Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS[style], { style, units: 'mm' }, o);
    BD.state = p;
    const r = BD.engine.compute(p);
    assert.ok(!r.error, r.error);
    return { p, r, m: M3.build(r) };
  };
  const ROLES = BD.bagFabrics.ROLES.map((x) => x.id).concat(['zip', 'handle']);
  const idsOf = (m) => [...new Set(m.panels.filter((pn) => pn.id != null).map((pn) => pn.id))];
  const vertsOf = (m, key) => new Set(m.panels.filter((pn) => pn.key === key).flatMap((pn) => pn.tris.flatMap((i) => m.tris[i].v)));

  const CASES = [
    ['pouch', { construction: 'endPanels' }], ['pouch', { construction: 'wrapGusset' }], ['pouch', { construction: 'boxedCorners' }],
    ['pouch', { construction: 'boxedCorners', bottomFold: true }], ['pouch', { construction: 'wrapGusset', zipDrop: 30 }],
    ['pouch', { construction: 'wrapGusset', frontInset: 10 }], ['pouch', { construction: 'wrapGusset', frontInset: 25, cornerRadius: 0, gussetBase: 120 }],
    ['pouch', { construction: 'wrapGusset', gussetTop: 90, gussetSide: 60, gussetBase: 120 }],
    ['pouch', { construction: 'wrapGusset', clamshell: true }], ['pouch', { construction: 'wrapGusset', clamshell: true, frontInset: 12, gussetTop: 70 }],
    ['tote', { construction: 'endPanels' }], ['tote', { construction: 'boxedCorners' }], ['tote', { construction: 'wrapGusset' }],
    ['tote', { construction: 'wrapGusset', gussetTop: 90, gussetSide: 140, frontInset: 20 }], ['tote', { construction: 'wrapGusset', seamFinish: 'lined' }],
    ['rolltop', { baseShape: 'round' }], ['rolltop', { baseShape: 'oval' }], ['rolltop', { baseShape: 'rect' }], ['rolltop', { baseShape: 'boxedCorners' }]
  ];

  test('model3d: every bag style builds, and every panel maps to a real piece id and a fabric role', () => {
    for (const [style, o] of CASES) {
      const { r, m } = run(style, o), label = `${style} ${JSON.stringify(o)}`;
      assert.ok(m && m.tris.length > 0, `${label}: no model`);
      const have = new Set(r.pieces.map((pc) => pc.id));
      idsOf(m).forEach((id) => assert.ok(have.has(id), `${label}: panel "${id}" is not a piece (${[...have].join(', ')})`));
      m.panels.forEach((pn) => assert.ok(ROLES.includes(pn.role), `${label}: role ${pn.role}`));
      assert.ok(m.tris.every((t) => t.v.every((k) => k >= 0 && k < m.verts.length) && Math.abs(Math.hypot(...t.n) - 1) < 1e-9), `${label}: bad triangle`);
      // Every piece of the shell body shows: no main piece is left out of the preview.
      const shown = new Set(idsOf(m));
      r.pieces.filter((pc) => !/^(pk|ztab|L-)/.test(pc.id) && pc.primary !== false && !(pc.guide)).forEach((pc) => assert.ok(shown.has(pc.id), `${label}: piece "${pc.id}" never appears in 3D`));
    }
  });

  test('model3d: a closed pouch is watertight, and an open bag is open only along its rim', () => {
    for (const [style, o] of CASES) {
      const { m } = run(style, o), label = `${style} ${JSON.stringify(o)}`;
      if (m.closed) assert.equal(m.open, 0, `${label}: ${m.open} open edges`);
      else assert.ok(m.open > 0 && m.open <= 80, `${label}: ${m.open} open edges`);
    }
    assert.ok(run('pouch', { construction: 'wrapGusset' }).m.closed && run('pouch', { construction: 'boxedCorners' }).m.closed, 'pouches close with their zipper');
    assert.ok(!run('tote', {}).m.closed && !run('rolltop', { baseShape: 'round' }).m.closed, 'totes and roll-tops are open at the top');
  });

  test('model3d: a shaped and tapered pouch has a back face at height 0, a front face at the gusset width, and a gusset strip between them', () => {
    const o = { construction: 'wrapGusset', frontInset: 10, gussetTop: 90, gussetSide: 60, gussetBase: 120 };
    const { r, m } = run('pouch', o);
    assert.equal(r.mockup.wrap.a.length, r.mockup.wrap.b.length, 'a pair for each point');
    assert.equal(r.mockup.wrap.t.length, r.mockup.wrap.a.length, 'a position along for each pair');
    const ids = idsOf(m).sort().join(',');
    assert.equal(ids, 'face,front,gusset,zstrip', 'back face, front face, gusset, zipper panel');
    const z = (key) => [...vertsOf(m, key)].map((k) => m.verts[k][2]);
    const back = z('back'), front = z('front'), z0 = back[0];
    assert.ok(back.every((v) => Math.abs(v - z0) < 1e-6), 'the back face is flat at height 0');
    const lo = Math.min(...front) - z0, hi = Math.max(...front) - z0;
    assert.ok(lo >= 60 - 0.5 && hi <= 120 + 0.5 && hi - lo > 30, `the front face rides at the gusset width, 60 to 120 (${lo.toFixed(1)} to ${hi.toFixed(1)})`);
    // The gusset is a strip between the two outlines: all its corners are on a face's outline or its zipper end.
    const edge = new Set([...vertsOf(m, 'back'), ...vertsOf(m, 'front'), ...vertsOf(m, 'topBack'), ...vertsOf(m, 'topFront'), ...vertsOf(m, 'zip')]);
    const gus = [...vertsOf(m, 'gusset')];
    const free = gus.filter((k) => !edge.has(k)).length;   // the centres of the two end caps
    assert.ok(gus.length > 40 && free <= 2, `the gusset shares its corners with a face or the zipper panel (${free} of ${gus.length} free)`);
    // Half its corners ride the back face's outline, the rest the front's.
    const atBack = gus.filter((k) => Math.abs(m.verts[k][2] - z0) < 1e-6).length;
    assert.ok(Math.abs(atBack - gus.length / 2) <= 8, `corners at both outlines (${atBack} of ${gus.length} at the back)`);
    // And the 3D follows the pieces: the back outline is as wide as the back piece.
    const xs = [...vertsOf(m, 'back')].map((k) => m.verts[k][0]);
    assert.near(Math.max(...xs) - Math.min(...xs), r.pieces.find((pc) => pc.id === 'face').finW, 0.5, 'back face width');
    const fx = [...vertsOf(m, 'front')].map((k) => m.verts[k][0]);
    assert.near(Math.max(...fx) - Math.min(...fx), r.pieces.find((pc) => pc.id === 'front').finW, 0.5, 'front face width');
  });

  test('model3d: a tapered tote\'s front face sits over its back face, and the rim is the only open edge', () => {
    const { r, m } = run('tote', { construction: 'wrapGusset', gussetTop: 90, gussetSide: 140, frontInset: 20 });
    assert.equal(idsOf(m).sort().join(','), 'face,front,gusset', 'back face, front face, gusset');
    const x = (key) => { const v = [...vertsOf(m, key)].map((k) => m.verts[k][0]); return [Math.min(...v), Math.max(...v)]; };
    const [bl, br] = x('back'), [fl, fr] = x('front');
    assert.near(fl - bl, 20, 0.5, 'front inset at the left');
    assert.near(br - fr, 20, 0.5, 'front inset at the right');
    assert.near(m.open, r.mockup.wrap.frontClose.length - 1 + r.mockup.wrap.backClose.length - 1 + 2, 0, 'rim: back top, front top, and the two gusset ends');
  });

  test('model3d: panels take their piece\'s fabric role, and a lined bag shows its lining inside', () => {
    const { m } = run('pouch', { construction: 'endPanels', pieceFabrics: { end: 'contrast' } });
    const role = (id) => [...new Set(m.panels.filter((pn) => pn.id === id).map((pn) => pn.role))].join();
    assert.equal(role('end'), 'contrast', 'end panels take the contrast fabric');
    assert.equal(role('body'), 'shell', 'the body wrap stays shell');
    assert.ok(m.panels.some((pn) => pn.role === 'zip' && pn.id == null), 'the zipper is drawn, and is not a piece');
    const lined = run('tote', { construction: 'wrapGusset', seamFinish: 'lined' }).m;
    const face = lined.panels.find((pn) => pn.key === 'back');
    assert.equal(face.id, 'face', 'outside: the shell piece');
    assert.equal(face.inId, 'L-face', 'inside: the lining piece');
    assert.equal(face.inRole, 'lining', 'inside: the lining fabric');
    assert.ok(lined.roles.includes('lining') && lined.roles.includes('shell'), 'both fabrics in the key');
  });

  test('model3d: the roll zone of a roll-top is marked, and a drawcord sack has none', () => {
    const edges = (o) => run('rolltop', o).m.edges.filter((e) => e.cls === 'roll').length;
    assert.ok(edges({ baseShape: 'round', closure: 'rolltop' }) > 0, 'round roll-top');
    assert.ok(edges({ baseShape: 'rect', closure: 'rolltop' }) > 0, 'rect roll-top');
    assert.equal(edges({ baseShape: 'round', closure: 'drawcord' }), 0, 'drawcord sack');
  });

  test('model3d: a new style gets a 3D shape from its wrap-gusset form alone; apparel and unknown shapes give none', () => {
    const { r } = run('pouch', { construction: 'wrapGusset', frontInset: 10 });
    // Same pieces, a mockup that is nothing but the form: the generic path builds the same body.
    const bare = Object.assign({}, r, { mockup: { type: 'sling', wrap: r.mockup.wrap } });
    const a = M3.build(bare);
    assert.ok(a && a.tris.length === M3.build(r).tris.length, 'a style with only a wrap form builds');
    assert.equal(M3.build(Object.assign({}, r, { mockup: { type: 'flat' } })), null, 'a flat sketch has no model');
    assert.equal(M3.build(Object.assign({}, r, { mockup: undefined })), null, 'no mockup, no model');
  });

  test('view3d: the camera turns without stretching, and the starting view shows the front, top and right side', () => {
    const cam = BD.view3d.camera;
    assert.near(cam(0, 0)([3, 4, 5])[0], 3, 1e-9, 'x unchanged');
    assert.near(cam(0, 0)([3, 4, 5])[1], -4, 1e-9, 'screen y runs down');
    for (const [yaw, pitch] of [[-32, 24], [75, -10], [200, 60]]) {
      const v = cam(yaw, pitch)([3, 4, 5]);
      assert.near(Math.hypot(...v), Math.hypot(3, 4, 5), 1e-9, 'length kept');
    }
    const c = cam(-32, 24);
    assert.ok(c([0, 0, 1])[2] > 0 && c([1, 0, 0])[2] > 0 && c([0, 1, 0])[2] > 0, 'front, right and top face the viewer');
    assert.ok(c([-1, 0, 0])[2] < 0 && c([0, 0, -1])[2] < 0, 'left and back face away');
  });

  test('model3d: pockets, padding, the organiser and the strap show in 3D (KEV-401)', () => {
    const keys = (m) => new Set(m.panels.map((pn) => pn.key));
    const plain = run('pouch', { construction: 'wrapGusset' });
    assert.ok(!keys(plain.m).has('pocket') && !keys(plain.m).has('strap'), 'a plain pouch has no extras');
    const pk = run('pouch', { construction: 'wrapGusset', pockets: [{ panel: 'front', type: 'patch', w: 80, h: 60, offset: 20 }, { panel: 'back', type: 'zip', w: 80, h: 70, offset: 20 }] });
    assert.ok(keys(pk.m).has('pocket') && keys(pk.m).has('zip'), 'pockets drawn');
    assert.ok(idsOf(pk.m).includes('pk1') && idsOf(pk.m).includes('pk2l'), 'pockets map to their pieces');
    assert.equal(pk.m.open, plain.m.open, 'pocket boxes add no open edges');
    assert.ok(pk.m.tris.length > plain.m.tris.length, 'pockets add triangles');
    const org = run('tote', { construction: 'wrapGusset', organiser: true });
    assert.ok(keys(org.m).has('organiser'), 'organiser drawn');
    assert.ok(idsOf(org.m).some((id) => id.indexOf('org-') === 0), 'organiser maps to its pieces');
    const st = run('tote', { construction: 'wrapGusset', strap: true });
    assert.ok(keys(st.m).has('strap'), 'strap drawn');
    const sl = run('sling', {});
    assert.ok(sl.m && keys(sl.m).has('strap'), 'sling strap drawn');
    const have = new Set(sl.r.pieces.map((pc) => pc.id));
    idsOf(sl.m).forEach((id) => assert.ok(have.has(id), 'sling panel ' + id));
    // Without the app's state or params, the body alone is built.
    BD.state = null;
    assert.ok(M3.build(sl.r), 'builds with no params');
  });
};
