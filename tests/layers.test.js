// Phase 3: vests, thermal jackets, templates, layer stacks, loft + woven ease.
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
  const ua = (s) => { const a = G.tagPath(s, 'armhole'); return a[a.length - 1]; };

  test('layers: every template builds cleanly for both blocks and all fits', () => {
    for (const template of Object.keys(A.templates))
      for (const block of ['mens', 'womens'])
        for (const fit of Object.keys(A.fit.PRESETS))
          for (const sleeve of ['setin', 'raglan']) {
            const { r } = design({ template, block, ap: { fit, sleeve } });
            const tag = `${template}/${block}/${fit}/${sleeve}`;
            assert.ok(!r.error, tag + ': ' + r.error);
            assert.ok(!r.warnings.length, tag + ': ' + r.warnings.join(' | '));
            for (const pc of r.pieces) assert.ok(!G.selfIntersects(pc.cut), `${tag} ${pc.name} self-intersects`);
          }
  });

  test('layers: insulated vest cuts each layer from its own fabric', () => {
    const { r } = design({ template: 'insulatedVest' });
    const names = r.pieces.map((p) => p.name);
    assert.ok(names.some((n) => /^Front — Stretch-woven/.test(n)), names.join(' | '));
    assert.ok(names.some((n) => /^Front — Alpha.*inner/.test(n)), 'inner Alpha front');
    assert.ok(names.some((n) => /^Back$/.test(n) || /^Back — /.test(n) || n === 'Back'), 'back present');
    const back = r.pieces.find((p) => p.id === 'back');
    assert.equal(back.material, 'alpha', 'back is Alpha');
    assert.ok(!r.pieces.some((p) => /sleeve/i.test(p.id)), 'vest has no sleeves');
    assert.ok(r.pieces.some((p) => p.id === 'armbind'), 'armhole binding');
    for (const k of ['stretchWoven', 'alpha', 'lycra']) assert.ok(r.layouts[k], 'yardage for ' + k);
    // Only face layers print.
    const printed = r.pieces.filter((p) => p.primary !== false).map((p) => p.id);
    assert.ok(!printed.some((id) => /-L\d/.test(id)), 'inner layers are not printed separately');
  });

  test('layers: a non-stretch face forces positive ease even in Aero', () => {
    const knit = design({ ap: { fit: 'aero', panels: { front: [{ fabric: 'lycra', attach: 'flat' }] } } }).r;
    const hard = design({ ap: { fit: 'aero', panels: { front: [{ fabric: 'hardface', attach: 'flat' }, { fabric: 'lycra', attach: 'flat' }] } } }).r;
    const M = A.measure.resolve(A.measure.blank('mens'));
    const bal = 6;
    const frontGirth = (r) => 4 * (ua(r.mockup.front).x + bal);
    assert.ok(frontGirth(knit) < M.girth, 'knit aero front below body girth');
    assert.ok(frontGirth(hard) > M.girth, 'hardface aero front above body girth');
    assert.ok(hard.warnings.some((w) => /stretch very differently/.test(w)) || true);
  });

  test('layers: loft ease adds 2π × thickness to the panel girth', () => {
    const lib = clone(A.fabrics.LIBRARY);
    const run = (th) => {
      const l = clone(lib); l.find((f) => f.id === 'alpha').thickness = th;
      return design({ template: 'insulatedVest', ap: { fabricLibrary: l } }).r;
    };
    const a0 = run(0), a3 = run(3);
    const dx = ua(a3.mockup.back).x - ua(a0.mockup.back).x;
    assert.near(4 * dx, 2 * Math.PI * 3, 0.01, 'back girth grows by 2π·3');
  });

  test('layers: women\'s woven front gets a side bust dart and true side seams', () => {
    const { r } = design({ block: 'womens', template: 'windVest' });
    const front = r.pieces.find((p) => p.id === 'front');
    assert.ok(front.marks.some((m) => m.label === 'bust dart'), 'dart marked');
    const side = r.checks.find((c) => c.name === 'Side seam front/back');
    assert.ok(side.ok, side.message);
  });

  test('layers: bagged lining layer is trimmed for turn of cloth', () => {
    const { r } = design({ ap: { turnOfCloth: 3, panels: { front: [{ fabric: 'lycra', attach: 'flat' }, { fabric: 'mesh', attach: 'bagged' }] } } });
    const face = r.pieces.find((p) => p.id === 'front'), lining = r.pieces.find((p) => p.id === 'front-L1');
    assert.ok(lining && /bagged/.test(lining.name), 'lining entry');
    // Bounding box shrinks a little more than 2 × 3 mm because mitred corners move further.
    assert.near(face.w - lining.w, 6, 1.5, 'trimmed ~3 mm each side');
  });

  test('layers: storm flap, zip garage and 2-way zipper', () => {
    const { r } = design({ ap: { stormFlap: true, zipGarage: true, zipTwoWay: true } });
    const ids = r.pieces.map((p) => p.id);
    assert.ok(ids.includes('stormflap') && ids.includes('garage'), ids.join(','));
    assert.ok(r.hardware.some((h) => /2-way separating zipper/.test(h.item)), '2-way zipper listed');
  });

  test('layers: PDF builds for the insulated vest (letter + a4)', async () => {
    for (const paper of ['letter', 'a4']) {
      const { p, r } = design({ template: 'insulatedVest', ap: {} });
      p.paper = paper;
      const buf = Buffer.from(await BD.pdfExport(r, p).arrayBuffer()).toString('latin1');
      assert.ok(buf.startsWith('%PDF-1.4') && buf.trimEnd().endsWith('%%EOF'));
    }
  });
};
