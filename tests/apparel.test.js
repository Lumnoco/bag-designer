// Apparel invariants across body blocks × fits × sleeves × openings × fabrics.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const G = BD.geom;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function design(o) {
    const p = clone(BD.schema.DEFAULTS);
    p.category = 'apparel';
    p.units = 'mm';
    Object.assign(p.ap, o.ap || {});
    p.ap.profile = BD.apparel.measure.blank(o.block || 'mens');
    if (o.m) Object.assign(p.ap.profile.m, o.m);
    BD.state = p;
    return { p, r: BD.engine.compute(p) };
  }

  const FITS = Object.keys(BD.apparel.fit.PRESETS);
  const matrix = [];
  for (const block of ['mens', 'womens'])
    for (const fit of FITS)
      for (const sleeve of ['setin', 'raglan'])
        for (const sleeveLength of ['short', 'long'])
          for (const zip of ['full', 'half', 'none'])
            for (const mainFabric of ['lycra', 'stretchWoven'])
              matrix.push({ block, ap: { fit, sleeve, sleeveLength, zip, mainFabric } });

  test(`apparel: jersey builds with all seam checks passing (${matrix.length} cases)`, () => {
    for (const c of matrix) {
      const { r } = design(c);
      const tag = JSON.stringify(c);
      assert.ok(!r.error, `${tag}: ${r.error}`);
      const bad = r.checks.filter((k) => !k.ok);
      assert.ok(!bad.length, `${tag}: ${bad.map((k) => k.message).join(' | ')}`);
      assert.ok(!r.warnings.length, `${tag}: warnings ${r.warnings.join(' | ')}`);
    }
  });

  test('apparel: finished chest equals the fit target', () => {
    for (const c of matrix) {
      const { p, r } = design(c);
      const m = r.mockup;
      const ua = (s) => { const a = G.tagPath(s, 'armhole'); return a[a.length - 1]; };
      const chest = 2 * (ua(m.front).x + ua(m.back).x);
      const M = BD.apparel.measure.resolve(p.ap.profile);
      const want = BD.apparel.fit.girth('chest', M.girth, BD.apparel.fit.preset(p.ap), BD.apparel.fabrics.get(p.ap, p.ap.mainFabric), BD.apparel.fabrics.loft(p.ap, 'front')).g;
      assert.near(chest, want, 0.5, JSON.stringify(c) + ' chest');
    }
  });

  test('apparel: outlines are simple polygons and cut encloses finished', () => {
    for (const c of matrix) {
      const { r } = design(c);
      for (const pc of r.pieces) {
        assert.ok(!G.selfIntersects(pc.finished), `${JSON.stringify(c)} ${pc.name}: finished outline self-intersects`);
        assert.ok(!G.selfIntersects(pc.cut), `${JSON.stringify(c)} ${pc.name}: cut outline self-intersects`);
        assert.ok(Math.abs(G.signedArea(pc.cut)) > Math.abs(G.signedArea(pc.finished)) - 0.01, `${pc.name}: cut smaller than finished`);
      }
    }
  });

  test('apparel: knit negative ease, woven positive ease', () => {
    const knit = design({ ap: { fit: 'aero', mainFabric: 'lycra' } }).r;
    const wov = design({ ap: { fit: 'aero', mainFabric: 'stretchWoven' } }).r;
    const chestSpec = (r) => r.specs.find((s) => s[0] === 'Finished chest')[1];
    assert.ok(/-\d/.test(chestSpec(knit)), 'aero knit should show negative ease: ' + chestSpec(knit));
    assert.ok(/\+/.test(chestSpec(wov)), 'aero woven should show positive ease: ' + chestSpec(wov));
  });

  test('apparel: zipper length matches CF + collar', () => {
    const { r } = design({ ap: { zip: 'full' } });
    const zip = r.hardware.find((h) => /separating zipper/.test(h.item));
    const front = r.mockup.front;
    assert.near(zip.length, G.tagLength(front, 'cf') + r.p.ap.collarHeight, 0.01);
  });

  test('apparel: posture lengthens the back at CB and keeps side seams matched', () => {
    const up = design({ ap: { postureMode: 'custom', posture: 0 } }).r;
    const aggro = design({ ap: { postureMode: 'custom', posture: 100 } }).r;
    const cb = (r) => G.tagLength(r.mockup.back, 'cb');
    assert.ok(cb(aggro) > cb(up) + 15, `CB should grow: ${cb(up).toFixed(1)} → ${cb(aggro).toFixed(1)}`);
    assert.ok(aggro.checks.every((k) => k.ok));
  });

  test('apparel: raglan pieces replace the set-in sleeve and keep the neckline whole', () => {
    const { r } = design({ ap: { sleeve: 'raglan' } });
    const names = r.pieces.map((p) => p.id);
    assert.ok(names.includes('sleeveF') && names.includes('sleeveB') && !names.includes('sleeve'), names.join(','));
    const collar = r.checks.find((c) => c.name === 'Collar vs neckline');
    assert.ok(collar && collar.ok, 'collar matches the raglan neckline');
    const setin = design({ ap: { sleeve: 'setin' } }).r;
    const neck = (res) => res.checks.find((c) => c.name === 'Collar vs neckline').a;
    assert.near(neck(r), neck(setin), 0.5, 'raglan neckline length equals set-in neckline');
  });

  test('apparel: hem finishes and rear pockets', () => {
    for (const hemFinish of ['folded', 'raw', 'elastic', 'band'])
      for (const sleeveHemFinish of ['folded', 'raw', 'elastic', 'band'])
        for (const pockets of [0, 2, 3, 4]) {
          const { r } = design({ ap: { hemFinish, sleeveHemFinish, pockets, sleeve: pockets % 2 ? 'raglan' : 'setin' } });
          const tag = `${hemFinish}/${sleeveHemFinish}/${pockets}`;
          assert.ok(!r.error && !r.warnings.length, tag + ': ' + (r.error || r.warnings.join(' | ')));
          const ids = r.pieces.map((p) => p.id);
          assert.equal(ids.includes('hemband'), hemFinish === 'band', tag + ' hem band');
          assert.equal(ids.includes('sleeveband'), sleeveHemFinish === 'band', tag + ' sleeve band');
          assert.equal(ids.includes('pockets'), pockets > 0, tag + ' pocket panel');
          if (pockets) {
            const panel = r.pieces.find((p) => p.id === 'pockets');
            const dividers = panel.marks.filter((m) => /divider/.test(m.label)).length;
            assert.equal(dividers, pockets === 2 ? 1 : pockets === 3 ? 1 : 2, tag + ' dividers on half panel');
          }
          if (hemFinish === 'elastic') assert.ok(r.hardware.some((h) => /gripper elastic — hem/.test(h.item)), tag + ' gripper');
        }
  });

  test('apparel: PDF builds', async () => {
    for (const c of [matrix[0], matrix[matrix.length - 1]]) {
      const { p, r } = design(c);
      const buf = Buffer.from(await BD.pdfExport(r, p).arrayBuffer()).toString('latin1');
      assert.ok(buf.startsWith('%PDF-1.4') && buf.trimEnd().endsWith('%%EOF'));
    }
  });
};
