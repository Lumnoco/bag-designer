// Front face split (KEV-382): a colour block, or a shouldered top that tilts
// onto the bag (the LearnMYOG Tech Pouch's Front A / Front B, lining darts).
const IN = 25.4;

module.exports = ({ load, test, assert }) => {
  const BD = load();
  const G = BD.geom;

  function run(style, o) {
    const p = Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS[style], { style }, o);
    BD.state = Object.assign(p, { units: 'mm' });
    const r = BD.engine.compute(p);
    return { p, r, pc: (id) => r.pieces.find((x) => x.id === id), tag: style + ' ' + JSON.stringify(o) };
  }
  const split = (pc) => G.tagLength({ pts: pc.finished, tags: pc.tags }, 'split');
  const area = (pc) => Math.abs(G.signedArea(pc.finished));
  const allOk = ({ r, tag }) => {
    assert.ok(!r.error, `${tag}: ${r.error}`);
    const bad = r.checks.filter((c) => !c.ok);
    assert.ok(!bad.length, `${tag}: ${bad.map((c) => c.message).join(' | ')}`);
  };
  const CASES = [
    ['pouch', { construction: 'wrapGusset' }],
    ['pouch', { construction: 'wrapGusset', frontInset: 12, gussetTop: 60 }],
    ['pouch', { construction: 'wrapGusset', clamshell: true, cornerRadius: 20 }],
    ['pouch', { construction: 'wrapGusset', clamshell: true, frontInset: 10, gussetTop: 50, gussetBase: 90, seamFinish: 'lined' }],
    ['pouch', { construction: 'wrapGusset', zipDrop: 30, seamFinish: 'lined', organiser: true, H: 8 * IN }],
    ['sling', {}],
    ['sling', { clamshell: true, seamFinish: 'lined' }],
    ['sling', { frontInset: 0, gussetTop: 0, zipDrop: 0 }]
  ];

  test('split: off by default, and "none" drafts the same pieces as before', () => {
    assert.equal(BD.schema.DEFAULTS.faceSplit, 'none');
    const a = run('pouch', { construction: 'wrapGusset' }), b = run('pouch', { construction: 'wrapGusset', faceSplit: 'none', splitAt: 40 });
    assert.equal(JSON.stringify(a.r.pieces.map((x) => [x.id, x.qty, x.finished])), JSON.stringify(b.r.pieces.map((x) => [x.id, x.qty, x.finished])), 'same pieces');
    assert.ok(!a.r.mockup.wrap.split, 'no split in the 3D form');
  });

  test('split: a colour block cuts the front into Front A and B; every seam checks out', () => {
    for (const [style, o] of CASES.concat([['tote', { construction: 'wrapGusset' }], ['tote', { construction: 'wrapGusset', frontInset: 20, seamFinish: 'lined' }]])) {
      for (const angle of [0, 12, -20]) {
        const plain = run(style, o), c = run(style, Object.assign({ faceSplit: 'block', splitAngle: angle, splitAt: 45 }, o));
        allOk(c);
        const A = c.pc('frontA'), B = c.pc('frontB'), F = plain.pc('front') || plain.pc('face');
        assert.ok(A && B && !c.pc('front'), `${c.tag}: Front A and B replace the front`);
        assert.near(area(A) + area(B), area(F), 0.5, `${c.tag}: A + B is the face`);
        assert.ok(c.pc('face').qty === 1, `${c.tag}: the back face is its own piece`);
        const s = c.r.checks.find((x) => /^Front A to Front B/.test(x.name));
        assert.ok(s && s.ok, `${c.tag}: split seam checked`);
        // Every face-gusset seam of the plain bag is still there and still checks.
        assert.equal(c.r.checks.length, plain.r.checks.length + 1 + (plain.pc('face').qty > 1 ? 1 : 0), `${c.tag}: seam count`);
      }
    }
  });

  test('split: each panel takes its own fabric; new panels list under Fabric per piece; 3D shows both', () => {
    const c = run('pouch', { construction: 'wrapGusset', faceSplit: 'block', pieceFabrics: { frontA: 'contrast' } });
    assert.equal(c.pc('frontA').material, 'contrast');
    assert.equal(c.pc('frontB').material, 'shell');
    const ids = BD.bagFabrics.pieces(c.p).map((x) => x.id);
    assert.ok(ids.includes('frontA') && ids.includes('frontB'), 'Fabric per piece lists ' + ids.join(','));
    assert.ok(c.r.fabrics.contrast, 'contrast fabric gets its layout');
    const m = BD.model3d.build(c.r), plain = BD.model3d.build(run('pouch', { construction: 'wrapGusset' }).r);
    const roles = Object.fromEntries(m.panels.filter((x) => x.id).map((x) => [x.id, x.role]));
    assert.equal(roles.frontA, 'contrast'); assert.equal(roles.frontB, 'shell');
    assert.ok(m.closed && m.open === plain.open, `3D still closed (${m.open} open edges)`);
  });

  test('split: shouldered fronts: seams, gusset, pivot snips and lining darts agree', () => {
    for (const [style, o] of CASES) {
      const c = run(style, Object.assign({ faceSplit: 'shoulder' }, o));
      allOk(c);
      const A = c.pc('frontA'), B = c.pc('frontB'), pl = BD.designs[style](c.p, false).split.plan;
      assert.ok(A && B, `${c.tag}: Front A and B`);
      // Both sides of the seam: the hinge plus two dart legs, the same length.
      assert.near(split(A), split(B), 0.01, `${c.tag}: split seam`);
      assert.near(split(A), pl.w - 2 * pl.rho + 2 * pl.leg, 0.01, `${c.tag}: hinge + legs`);
      // The face's run round the gusset is short by the two dart openings.
      const outer = (pc) => G.perimeter(pc.finished) - split(pc);
      assert.near(outer(A) + outer(B), pl.L - 2 * pl.o, 0.05, `${c.tag}: outer run`);
      const snips = B.marks.filter((m) => m.style === 'snip' && m.label === 'pivot');
      assert.equal(snips.length, 2, `${c.tag}: a relief snip at each pivot`);
      snips.forEach((m) => assert.ok(Math.hypot(m.x2 - m.x1, m.y2 - m.y1) > 2, `${c.tag}: snip reaches into the allowance`));
      assert.ok(c.r.mockup.wrap.split, `${c.tag}: 3D split`);
      if (c.p.seamFinish === 'lined') {
        const L = c.pc('L-front');
        assert.ok(L && !c.pc('L-frontA'), `${c.tag}: the lining front is one piece`);
        const legs = L.marks.filter((m) => m.type === 'path' && m.pts.length === 3);
        assert.equal(legs.length, 2, `${c.tag}: two lining darts`);
        legs.forEach((m) => assert.near(Math.hypot(m.pts[0].x - m.pts[1].x, m.pts[0].y - m.pts[1].y), Math.hypot(m.pts[2].x - m.pts[1].x, m.pts[2].y - m.pts[1].y), 1e-6, `${c.tag}: dart legs`));
        assert.ok(c.r.checks.some((x) => /^Lining — Front face to/.test(x.name)), `${c.tag}: lining front seam checked`);
      }
    }
  });

  test('split: the Tech Pouch front (clamshell, narrow top): Front A on Front B with shoulders', () => {
    const c = run('pouch', { construction: 'wrapGusset', W: 9 * IN, H: 6 * IN, D: 3 * IN, cornerRadius: 1 * IN, clamshell: true, gussetTop: 44, gussetSide: 47, gussetBase: 74,
      seamFinish: 'lined', faceSplit: 'shoulder', splitAt: 1.25 * IN, splitShoulder: 1 * IN, splitTilt: 25 });
    allOk(c);
    const A = c.pc('frontA'), B = c.pc('frontB');
    // Front A: narrower at the top (its top straight) than across the seam.
    assert.ok(A.finW > A.finished.filter((q) => Math.abs(q.y - Math.min(...A.finished.map((z) => z.y))) < 0.01).reduce((w, q, i, all) => Math.max(w, Math.abs(q.x - all[0].x)), 0), 'Front A is a wedge');
    assert.ok(B.finH > A.finH, 'Front B is the main face');
    assert.ok(c.r.specs.some(([k]) => k === 'Front face split'), 'spec line');
  });

  test('split: shoulder darts that do not fit warn and leave the front whole', () => {
    const c = run('pouch', { construction: 'wrapGusset', H: 60, cornerRadius: 28, faceSplit: 'shoulder' });
    assert.ok(c.r.warnings.some((w) => /shoulder darts/.test(w)), c.r.warnings.join(' | '));
    assert.ok(!c.pc('frontA'), 'no split');
    allOk(c);
  });

  test('split: pockets and the organiser move to Front B', () => {
    const c = run('pouch', { construction: 'wrapGusset', H: 8 * IN, faceSplit: 'block', splitAt: 40, organiser: true, seamFinish: 'raw',
      pockets: [{ type: 'slip', panel: 'front', w: 120, h: 60, offset: 80 }] });
    allOk(c);
    assert.ok(c.pc('frontB').marks.some((m) => m.label === 'Pocket 1'), 'pocket placed on Front B');
    assert.ok(!c.pc('frontA').marks.some((m) => m.label === 'Pocket 1'), 'not on Front A');
  });

  test('split: bags with split fronts build their PDF', async () => {
    for (const [style, o] of [['pouch', { construction: 'wrapGusset', faceSplit: 'shoulder', seamFinish: 'lined' }], ['tote', { construction: 'wrapGusset', faceSplit: 'block', splitAngle: 10 }], ['sling', { faceSplit: 'block' }]]) {
      const { p, r } = run(style, Object.assign({ paper: 'letter' }, o));
      const buf = Buffer.from(await BD.pdfExport(r, p).arrayBuffer()).toString('latin1');
      assert.ok(buf.startsWith('%PDF-1.4') && buf.trimEnd().endsWith('%%EOF'), `${style}: malformed PDF`);
    }
  });

  test('split: a pocket that starts above the split seam warns; one below it does not', () => {
    const pk = (offset) => [{ type: 'slip', panel: 'front', w: 100, h: 60, offset }];
    const high = run('pouch', { construction: 'wrapGusset', H: 8 * IN, faceSplit: 'block', splitAt: 50, pockets: pk(10) });
    assert.ok(high.r.warnings.some((w) => /Pocket 1 starts above the Front A \/ Front B seam/.test(w)), high.r.warnings.join(' | '));
    const low = run('pouch', { construction: 'wrapGusset', H: 8 * IN, faceSplit: 'block', splitAt: 50, pockets: pk(80) });
    assert.ok(!low.r.warnings.some((w) => /starts above/.test(w)), low.r.warnings.join(' | '));
  });

  test('split: a 45° colour block, the seam crossing ring corners, keeps the 3D closed', () => {
    for (const angle of [-45, 45]) {
      const c = run('pouch', { construction: 'wrapGusset', faceSplit: 'block', splitAngle: angle, splitAt: 45, cornerRadius: 0 });
      allOk(c);
      const m = BD.model3d.build(c.r), ids = new Set(m.panels.map((x) => x.id));
      assert.ok(m.closed, `${angle}°: 3D closed (${m.open} open edges)`);
      assert.ok(ids.has('frontA') && ids.has('frontB'), `${angle}°: both panels in 3D`);
    }
  });
};
