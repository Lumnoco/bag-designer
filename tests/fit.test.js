// Phase 5: calibration from a garment, custom presets, curve handles.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const G = BD.geom, A = BD.apparel;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function state(o) {
    const p = clone(BD.schema.DEFAULTS);
    p.category = 'apparel'; p.units = 'mm';
    p.ap.profile = A.measure.blank(o.block || 'mens');
    if (o.template) A.applyTemplate(p.ap, o.template);
    Object.assign(p.ap, o.ap || {});
    BD.state = p;
    return p;
  }
  const compute = (p) => { BD.state = p; return BD.engine.compute(p); };

  test('fit: calibration hits flat chest, waist, hem, biceps and CF length', () => {
    for (const block of ['mens', 'womens'])
      for (const template of ['raceJersey', 'windVest', 'insulatedVest', 'thermalJacket']) {
        const p = state({ block, template });
        const r0 = compute(p);
        // A garment a little roomier than the starting fit, with less waist shaping.
        const c = { mode: 'flat', chest: r0.measures.chest / 2 + 25, waist: r0.measures.waist / 2 + 35, hem: r0.measures.hip / 2 + 20,
          biceps: r0.measures.biceps ? r0.measures.biceps / 2 + 8 : 0, cfLength: r0.measures.cfLength + 30 };
        const res = A.calibrate.run(p, c);
        const tag = `${block} ${template}`;
        assert.ok(!res.error, tag + ': ' + res.error);
        assert.equal(p.ap.fit, res.fit.id, tag + ' selects the calibrated fit');
        const r = compute(p);
        assert.ok(!r.error, tag + ': ' + r.error);
        res.report.forEach(([label, target, got]) => assert.near(got, target, 0.5, `${tag} ${label}`));
        assert.near(r.measures.chest, 2 * c.chest, 0.5, tag + ' chest');
        assert.near(r.measures.cfLength, c.cfLength, 0.5, tag + ' CF length');
        assert.ok(r.checks.every((k) => k.ok), tag + ': ' + r.checks.filter((k) => !k.ok).map((k) => k.message).join(' | '));
      }
  });

  test('fit: calibrating again replaces the fit; unmeasured zones follow the chest', () => {
    const p = state({ template: 'clubJersey' });
    const base = A.fit.preset(p.ap);
    const r0 = compute(p);
    const first = A.calibrate.run(p, { mode: 'full', chest: r0.measures.chest + 40 });
    assert.near(first.fit.ease.waist - base.ease.waist, first.fit.ease.chest - base.ease.chest, 1e-9, 'waist follows chest change');
    const again = A.calibrate.run(p, { mode: 'full', chest: r0.measures.chest + 20, base: base === A.fit.PRESETS.club ? 'club' : first.fit.baseId, replaceId: first.fit.id });
    assert.equal(p.ap.customFits.length, 1, 'replaced, not added');
    assert.near(compute(p).measures.chest, r0.measures.chest + 20, 0.5, 'second calibration');
    assert.equal(again.fit.baseId, 'club');
  });

  test('fit: a non-stretch face never calibrates below body + loft', () => {
    const p = state({ template: 'insulatedVest' });
    const M = A.measure.resolve(p.ap.profile);
    const res = A.calibrate.run(p, { mode: 'full', chest: M.girth - 60 });
    assert.ok(!res.error);
    const fit = A.fit.preset(p.ap);
    assert.ok(fit.woven.chest >= -1e-6, 'woven chest ease ' + fit.woven.chest);
    const r = compute(p);
    assert.near(r.measures.chest, M.girth - 60, 0.5, 'other panel absorbs the difference');
  });

  test('fit: custom presets drive the draft like built-ins', () => {
    const p = state({});
    const r0 = compute(p);
    const copy = Object.assign(clone(A.fit.PRESETS.race), { id: 'mine', name: 'Mine' });
    copy.ease.chest += 4;
    p.ap.customFits = [copy]; p.ap.fit = 'mine';
    const r1 = compute(p);
    const M = A.measure.resolve(p.ap.profile);
    const fab = A.fabrics.get(p.ap, 'lycra');
    const scale = Math.min(1.5, fab.stretchH / A.fit.REF_STRETCH);
    const want = M.girth * (1 + (copy.ease.chest < 0 ? copy.ease.chest * scale : copy.ease.chest) / 100) + 2 * Math.PI * A.fabrics.loft(p.ap, 'front');
    assert.near(r1.measures.chest, want, 0.01, 'custom chest');
    assert.ok(r1.measures.chest > r0.measures.chest, 'roomier than race');
  });

  // ---- Curve handles ----
  const handleCases = [
    { name: 'jersey', ap: {} }, { name: 'raglan', ap: { sleeve: 'raglan' } }, { name: 'vest', ap: { garment: 'vest' } },
    { name: 'women woven', block: 'womens', ap: { mainFabric: 'stretchWoven' } }, { name: 'side panels', ap: { sidePanels: true } }
  ];

  test('handles: every shown handle sits on its curve and maps drags exactly', () => {
    for (const c of handleCases) {
      const p = state(c);
      const r0 = compute(p);
      const shown = r0.pieces.filter((pc) => pc.primary !== false).flatMap((pc) => (pc.handles || []).map((h) => ({ pc, h })));
      assert.ok(shown.length >= 6, c.name + ' has handles');
      for (const { pc, h } of shown) {
        const e = G.nearestEdge(pc.finished, h.ax, h.ay);
        assert.ok(e.d < 1.5, `${c.name} ${h.id}: anchor ${e.d.toFixed(2)} mm off the outline`);
        // Slide 8 mm along the tangent: the shown point must move by J·(8t).
        p.ap.handles = { [h.id]: { dx: 8 * h.tangent.x, dy: 8 * h.tangent.y } };
        const r1 = compute(p);
        const pc1 = r1.pieces.find((q) => q.id === pc.id);
        const h1 = pc1 && (pc1.handles || []).find((q) => q.id === h.id);
        p.ap.handles = {};
        if (!h1) continue;                       // a big edit can move a curve off a split part
        const [a, b, cc, d] = h.J;
        const want = { x: a * 8 * h.tangent.x + b * 8 * h.tangent.y, y: cc * 8 * h.tangent.x + d * 8 * h.tangent.y };
        const got = { x: (h1.x - pc1.tx) - (h.x - pc.tx), y: (h1.y - pc1.ty) - (h.y - pc.ty) };
        // Compare along the slide direction: re-solved seams (cap height,
        // side-seam truing) may also move the curve's end points a little.
        const L = Math.hypot(want.x, want.y), u = { x: want.x / L, y: want.y / L };
        assert.near(got.x * u.x + got.y * u.y, L, Math.max(0.3, 0.08 * L), `${c.name} ${h.id} slide`);   // J is a local linearisation
      }
    }
  });

  test('handles: edits keep seams matched (sleeve cap and side seams re-solve)', () => {
    for (const c of handleCases)
      for (const s of [-10, 10]) {
        const p = state(c);
        const r0 = compute(p);
        const ids = [...new Set(r0.pieces.flatMap((pc) => (pc.handles || []).map((h) => h.id)))];
        for (const id of ids) {
          const h = r0.pieces.flatMap((pc) => pc.handles || []).find((q) => q.id === id);
          p.ap.handles = { [id]: { dx: s * h.tangent.x, dy: s * h.tangent.y } };
          const r = compute(p);
          const tag = `${c.name} ${id} ${s}`;
          assert.ok(!r.error, tag + ': ' + r.error);
          assert.ok(r.checks.every((k) => k.ok), tag + ': ' + r.checks.filter((k) => !k.ok).map((k) => k.message).join(' | '));
          for (const pc of r.pieces) assert.ok(!G.selfIntersects(pc.finished), `${tag} ${pc.name}: self-intersects`);
        }
      }
  });

  test('handles: armhole edits change the armhole, and the cap follows', () => {
    const p = state({});
    const r0 = compute(p);
    const arm0 = r0.checks.find((k) => k.name === 'Sleeve cap vs armhole');
    p.ap.handles = { 'front.arm.c3': { dx: 0, dy: 20 } };
    const r1 = compute(p);
    const arm1 = r1.checks.find((k) => k.name === 'Sleeve cap vs armhole');
    assert.ok(Math.abs(arm1.a - arm0.a) > 2, 'armhole length changed');
    assert.ok(arm1.ok, arm1.message);
    p.ap.handles = { 'sleeve.capF.c1': { dx: 15, dy: 0 } };
    const r2 = compute(p);
    const cap2 = r2.checks.find((k) => k.name === 'Sleeve cap vs armhole');
    assert.ok(cap2.ok, cap2.message);
  });
};
