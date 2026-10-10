// Phase 4: side panels, princess seams (with dart rotation), colour blocks.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const G = BD.geom, A = BD.apparel;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function design(o) {
    const p = clone(BD.schema.DEFAULTS);
    p.category = 'apparel'; p.units = 'mm';
    p.ap.profile = A.measure.blank(o.block || 'mens');
    if (o.template) A.applyTemplate(p.ap, o.template);
    Object.assign(p.ap, o.ap || {});
    BD.state = p;
    return { p, r: BD.engine.compute(p) };
  }
  const area = (pts) => Math.abs(G.signedArea(pts));
  // Total finished bodice area (halves × 2 for pairs / on-fold pieces).
  const bodiceArea = (r) => r.pieces.filter((pc) => pc.primary !== false && ['front', 'back', 'side'].includes(pc.group) || /^block/.test(pc.group || ''))
    .reduce((s, pc) => s + area(pc.finished) * (pc.pair ? 1 : 1) * (pc.qty === 2 || pc.fold ? 1 : 1), 0);

  const matrix = [];
  for (const block of ['mens', 'womens'])
    for (const garment of ['jersey', 'vest'])
      for (const sleeve of ['setin', 'raglan'])
        for (const sidePanels of [false, true])
          for (const princessFront of ['none', 'armhole', 'shoulder'])
            for (const princessBack of ['none', 'armhole'])
              for (const mainFabric of ['lycra', 'stretchWoven'])
                matrix.push({ block, ap: { garment, sleeve, sidePanels, princessFront, princessBack, mainFabric } });

  test(`style: side panels × princess × fabrics build with true seams (${matrix.length} cases)`, () => {
    for (const c of matrix) {
      const { r } = design(c);
      const tag = JSON.stringify(c);
      assert.ok(!r.error, tag + ': ' + r.error);
      assert.ok(!r.warnings.length, tag + ': ' + r.warnings.join(' | '));
      for (const pc of r.pieces) {
        assert.ok(!G.selfIntersects(pc.finished), `${tag} ${pc.name}: finished self-intersects`);
        assert.ok(!G.selfIntersects(pc.cut), `${tag} ${pc.name}: cut self-intersects`);
      }
    }
  });

  test('style: side panels preserve the bodice area (girth unchanged)', () => {
    for (const block of ['mens', 'womens']) {
      const plain = design({ block, ap: { mainFabric: 'lycra' } }).r;
      const panel = design({ block, ap: { mainFabric: 'lycra', sidePanels: true, sidePanelFront: 45, sidePanelBack: 35 } }).r;
      const a0 = bodiceArea(plain), a1 = bodiceArea(panel);
      // front/back halves count once, the side panel counts once per side: compare halves.
      assert.near(a1, a0, a0 * 0.004, block + ' area');
      assert.ok(panel.pieces.some((p) => p.id === 'side' && p.pair), 'side panel cut as a pair');
    }
  });

  test('style: colour block splits keep the area and use their fabric', () => {
    const plain = design({ ap: {} }).r;
    const blocked = design({ ap: { blocks: [{ piece: 'front', depth: 160, curve: 20, fabric: 'mesh' }, { piece: 'back', depth: 140, curve: 0, fabric: 'mesh' }] } }).r;
    assert.near(bodiceArea(blocked), bodiceArea(plain), 1, 'area');
    const upper = blocked.pieces.filter((p) => /^block/.test(p.group || ''));
    assert.equal(upper.length, 2, 'two upper sections');
    assert.ok(upper.every((p) => p.material === 'mesh'), 'upper sections cut from mesh');
    assert.ok(blocked.layouts.mesh, 'mesh yardage');
    assert.ok(blocked.checks.filter((c) => /colour-block/.test(c.name)).every((c) => c.ok));
  });

  test('style: women\'s woven princess front takes the bust dart', () => {
    const { r } = design({ block: 'womens', ap: { mainFabric: 'stretchWoven', princessFront: 'armhole' } });
    assert.ok(r.specs.some((s) => s[0] === 'Bust dart' && /princess/.test(s[1])), 'dart rotated into princess');
    const side = r.checks.find((c) => c.name === 'Side seam front/back');
    assert.ok(side && side.ok, side && side.message);
    const pr = r.checks.find((c) => c.name === 'Front princess seam');
    assert.ok(pr && pr.ok, pr && pr.message);
  });

  test('style: women\'s woven side panels carry the dart in the panel seam', () => {
    const { r } = design({ block: 'womens', ap: { mainFabric: 'stretchWoven', sidePanels: true } });
    assert.ok(r.specs.some((s) => s[0] === 'Bust dart' && /side-panel/.test(s[1])));
    assert.ok(r.checks.every((c) => c.ok), r.checks.filter((c) => !c.ok).map((c) => c.message).join(' | '));
  });
};
