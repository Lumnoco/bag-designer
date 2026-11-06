// Hip / waist pack (KEV-405): the sling's body on a waist belt.
module.exports = ({ load, test, assert, snapshot }) => {
  const BD = load();
  const run = (o) => {
    const p = Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS.hippack, { style: 'hippack', units: 'mm' }, o);
    BD.state = p;
    return { p, r: BD.engine.compute(p) };
  };
  const hw = (r, re) => r.hardware.filter((h) => re.test(h.item));
  const OPTS = [{}, { clamshell: true }, { seamFinish: 'lined' }, { seamFinish: 'raw', backPadding: 'spacer' }, { frontInset: 0 }, { backPadding: 'none', organiser: true }];

  test('hippack: preset is about 9 × 5 × 3 in on a 25 mm belt for 28–44 in waists', () => {
    const P = BD.schema.PRESETS.hippack;
    assert.near(P.W, 228.6, 0.1); assert.near(P.H, 127, 0.1); assert.near(P.D, 76.2, 0.1);
    const { p, r } = run({});
    assert.near(p.webWidth, 25.4, 0.1, 'default webbing 1 in');
    assert.near(p.beltMin, 28 * 25.4, 0.1); assert.near(p.beltMax, 44 * 25.4, 0.1);
    assert.ok(!r.error, r.error);
  });

  test('hippack: builds the sling body with valid seams for each option set', () => {
    for (const o of OPTS) {
      const { r } = run(o), tag = JSON.stringify(o);
      assert.ok(!r.error, tag + r.error);
      const ids = r.pieces.map((x) => x.id);
      assert.ok(ids.includes('face') && ids.includes('gusset') && (ids.includes('front')), tag + ': wrap-gusset body');
      assert.ok(r.checks.every((c) => c.ok), tag + ': ' + r.checks.filter((c) => !c.ok).map((c) => c.message).join(' | '));
    }
  });

  test('hippack: belt hardware replaces the shoulder strap', () => {
    const { p, r } = run({ drillMarks: true });
    assert.equal(hw(r, /waist belt/).length, 1, 'one belt webbing');
    assert.equal(hw(r, /belt tab/)[0].qty, 2, 'two belt tabs');
    assert.ok(hw(r, /belt tab/)[0].guide, 'paper guide on the tab');
    assert.equal(hw(r, /Side-release buckle/)[0].qty, 1);
    assert.equal(hw(r, /Ladder-lock/)[0].qty, 1);
    assert.equal(hw(r, /sling strap|tri-glide|Swivel|Strap pad|strap pad/).length, 0, 'no shoulder strap hardware');
    assert.ok(!r.pieces.some((x) => /strap/.test(x.id)), 'no strap pad pieces');
    const belt = hw(r, /waist belt/)[0];
    assert.ok(belt.length > p.beltMax - p.W && belt.length < p.beltMax + 300, `belt ${belt.length.toFixed(0)} mm cut for the largest waist`);
    assert.ok(r.specs.some(([k]) => k === 'Waist belt'), 'belt spec');
    const labels = r.pieces.find((x) => x.id === 'face').marks.filter((m) => m.type === 'path').map((m) => m.label).sort();
    assert.equal(labels.join(','), 'buckle tab,ladder-lock tab', 'tab marks on the back face');
  });

  test('hippack: a larger waist range makes a longer belt; wider webbing flags the end seams', () => {
    const a = hw(run({ beltMax: 1000 }).r, /waist belt/)[0].length, b = hw(run({ beltMax: 1300 }).r, /waist belt/)[0].length;
    assert.near(b - a, 300, 0.01, 'belt grows with the largest waist');
    const st = BD.know.stacks(run({}).p);
    assert.ok(st.some((s) => /belt tabs/.test(s.where)), 'belt tab seams counted as a thick spot');
  });

  test('hippack: back padding is optional and uses the padding role', () => {
    assert.ok(run({ backPadding: 'foam' }).r.pieces.some((x) => x.id === 'backfoam' && x.material === 'padding'));
    assert.ok(!run({ backPadding: 'none' }).r.pieces.some((x) => x.id === 'backfoam' || x.id === 'backmesh'));
  });

  test('hippack: schema shows belt fields only for it, and the sling is unchanged', () => {
    const fields = (p) => BD.schema.SECTIONS.filter((s) => !s.show || s.show(p)).flatMap((s) => (s.fields || []).filter((f) => !f.show || f.show(p)).map((f) => f.key));
    const h = fields(run({}).p), s = fields(Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS.sling, { style: 'sling' }));
    assert.ok(h.includes('beltMax') && h.includes('beltMin') && !h.includes('strapPadLength') && !h.includes('quickSwap'), 'hip fields');
    assert.ok(!s.includes('beltMax') && s.includes('strapPadLength'), 'sling fields');
    assert.ok(BD.schema.SECTIONS[0].fields.find((f) => f.key === 'style').options.some((o) => o[0] === 'hippack'), 'style option');
  });

  test('hippack: agent knows it (create, summary, starting point, size-for)', () => {
    const p = BD.agent.create('hippack');
    assert.equal(p.style, 'hippack');
    const s = BD.agent.summary(p);
    assert.equal(s.type, 'hippack'); assert.equal(s.construction, 'wrapGusset');
    assert.ok(BD.agent.starts().some((x) => x.id === 'hippack'), 'starting point');
    assert.ok(BD.agent.inside(p) && BD.agent.inside(p).depth > 0, 'inside size');
  });

  test('hippack: the 3D preview builds the body and a belt', () => {
    for (const o of OPTS) {
      const { p, r } = run(o), m = BD.model3d.build(r, p), tag = JSON.stringify(o);
      assert.ok(m && m.tris.length > 0 && r.mockup.wrap && r.mockup.hip, tag + ': no model');
      assert.ok(m.panels.some((pn) => pn.key === 'strap'), tag + ': belt in 3D');
    }
  });

  test('hippack: sewing steps cover the belt tabs and the belt', () => {
    const { r } = run({ drillMarks: true });
    const text = JSON.stringify(BD.sewing.steps(r).steps);
    assert.ok(/ladder-lock/.test(text), 'finishing step threads the ladder-lock');
    assert.ok(/belt tab/i.test(text) || /Back face to/.test(text), 'tab seams are steps');
  });

  test('hippack: regression snapshot', () => {
    const r2 = (x) => Math.round(x * 100) / 100;
    return snapshot('hippack', OPTS.map((o) => {
      const { r } = run(o);
      return { case: JSON.stringify(o),
        pieces: r.pieces.map((pc) => [pc.name, pc.qty, pc.material, r2(pc.w), r2(pc.h)]),
        hardware: r.hardware.map((h) => [h.item, h.qty, h.length ? r2(h.length) : null]), specs: r.specs, warnings: r.warnings };
    }));
  });
};
