// Clamshell zipper (KEV-381): the zipper runs round the bottom corners of a
// wrap-gusset bag so it opens flat; the gusset under it is cut in half
// lengthwise for the zipper (Tech Pouch Gusset A) and a short base gusset
// closes the loop (Gusset B). The Tech Pouch comparison is in gusset.test.js.
const IN = 25.4;

module.exports = ({ load, test, assert }) => {
  const BD = load();
  const G = BD.geom, P = BD.parts, M3 = BD.model3d;
  const run = (style, o) => {
    const p = Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS[style], { style, units: 'mm' },
      style === 'pouch' ? { construction: 'wrapGusset' } : {}, { clamshell: true }, o);
    BD.state = p;
    const r = BD.engine.compute(p);
    const tag = `${style} ${JSON.stringify(o)}`;
    assert.ok(!r.error, r.error);
    const bad = r.checks.filter((c) => !c.ok);
    assert.ok(!bad.length, `${tag}: ` + bad.map((c) => c.message).join(' | '));
    return { p, r, tag, pc: (id) => r.pieces.find((x) => x.id === id), zipper: r.hardware.find((h) => /coil zipper — main/.test(h.item)) };
  };
  const len = (pc, e) => P.edgeLength(pc, e);

  test('clamshell: the zipper runs round the bottom corners, leaving the base between them as the base gusset', () => {
    const { p, r, pc, zipper } = run('pouch', {});
    const rr = p.cornerRadius, face = pc('face'), Pf = G.perimeter(face.finished), Lb = p.W - 2 * rr;
    const g = pc('gusset'), z = pc('zstrip');
    assert.equal(g.name, 'Base gusset');
    assert.near(g.finW, Lb, 1e-6, 'base gusset spans the base straight');
    assert.near(g.finH, p.D, 1e-6, 'base gusset width');
    assert.ok(z.qty === 2 && /half/.test(z.name), 'zipper gusset: one half, cut 2');
    assert.near(z.finW, Pf - Lb, 1e-6, 'zipper gusset runs the rest of the way round');
    assert.near(zipper.length, Pf - Lb + 2 * p.sa + 50, 1e-6, 'zipper sized to the new span');
    // Paper guide (KEV-379): the zipper's cut length, centre and seam lines.
    assert.near(zipper.guide.marks.find((m) => m.label === 'centre').at, zipper.length / 2, 1e-9, 'guide centre');
    assert.near(zipper.guide.marks[2].at - zipper.guide.marks[0].at, Pf - Lb, 1e-6, 'guide: seam line to seam line = the span');
    assert.ok(r.specs.some(([k]) => k === 'Clamshell zipper'), 'spec sheet says so');
    // Notches: the face's top corners on both, the bottom corners on the zipper gusset, base centre on the base gusset.
    assert.equal(face.notches.length, 8, 'face notches');
    assert.equal(g.notches.length, 2, 'base gusset: base centre, both edges');
  });

  test('clamshell: base gusset length is the design\'s, from 25 mm up to half the way round', () => {
    const Pf = (o) => G.perimeter(run('pouch', o).pc('face').finished);
    assert.near(run('pouch', { baseGusset: 120 }).pc('gusset').finW, 120, 1e-6, 'set length');
    assert.near(run('pouch', { baseGusset: 5 }).pc('gusset').finW, 25, 1e-6, 'shortest');
    assert.near(run('pouch', { baseGusset: 5000 }).pc('gusset').finW, Pf({}) / 2, 1e-6, 'longest');
    assert.near(run('pouch', { W: 120, H: 200, cornerRadius: 50 }).pc('gusset').finW, 25, 1e-6, 'base straight under 25 mm: the shortest');
  });

  test('clamshell: a width profile narrows the top; the halves are one piece with a straight zipper edge', () => {
    const { p, pc, zipper } = run('pouch', { gussetTop: 60, gussetBase: 110 });
    const z = pc('zstrip'), g = pc('gusset'), Pf = G.perimeter(pc('face').finished), e = P.zipper(p).exposed;
    const zipEdge = P.edgePath(z, 'top');
    assert.ok(zipEdge.every((q) => Math.abs(q.y - zipEdge[0].y) < 1e-6), 'zipper edge straight');
    assert.near(len(z, 'bottom'), Pf - len(g, 'top'), 0.01, 'face edge = the face less the base gusset');
    assert.ok(len(z, 'top') < len(z, 'bottom') - 0.5, 'the zipper runs the straight centre line, shorter than the curved face edge');
    assert.near(zipper.length, len(z, 'top') + 2 * p.sa + 50, 1e-6, 'zipper sized to its line');
    // Half width (finished): narrowest at the top centre, the zipper taken out of the middle.
    const w = (x) => { const ys = []; const f = z.finished; for (let i = 0; i < f.length; i++) { const a = f[i], b = f[(i + 1) % f.length]; if ((a.x - x) * (b.x - x) <= 0 && a.x !== b.x) ys.push(a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x)); } return Math.max(...ys) - Math.min(...ys); };
    const mid = (z.finished.reduce((m, q) => Math.max(m, q.x), 0) + z.finished.reduce((m, q) => Math.min(m, q.x), Infinity)) / 2;
    assert.near(w(mid), (60 - e) / 2, 0.05, 'half width at the top centre');
    assert.ok(w(mid) < P.edgeLength(z, 'left') - 5, 'wider at the ends');
    assert.ok(Math.abs(g.finH - 110) < 2, `base gusset near the base width (${g.finH.toFixed(1)})`);
  });

  test('clamshell: on tapered faces the halves differ, each fitting its face, and the zipper edges match', () => {
    for (const o of [{ frontInset: 12 }, { frontInset: 15, gussetTop: 70, gussetBase: 120 }, { frontInset: 20, cornerRadius: 0, baseGusset: 150 }]) {
      const { p, r, pc, zipper, tag } = run('pouch', o);
      const f = pc('front'), b = pc('face'), zf = pc('zstripF'), zb = pc('zstripB'), g = pc('gusset');
      assert.ok(f && zf && zb && !pc('zstrip'), `${tag}: front and back halves`);
      assert.near(len(zf, 'top') + len(g, 'top'), G.perimeter(f.finished), 0.05, `${tag}: front half + base gusset = front face`);
      assert.near(len(zb, 'bottom') + len(g, 'bottom'), G.perimeter(b.finished), 0.05, `${tag}: back half + base gusset = back face`);
      assert.near(len(zf, 'bottom'), len(zb, 'top'), 0.01, `${tag}: zipper edges match`);
      assert.near(zipper.length, len(zb, 'top') + 2 * p.sa + 50, 1e-6, `${tag}: zipper`);
      assert.ok(!r.warnings.length, `${tag}: ${r.warnings.join(' | ')}`);
    }
  });

  test('clamshell: the sling opens flat, strap tabs in the zipper gusset seam, gear loops on the base gusset', () => {
    for (const o of [{}, { frontInset: 0 }, { gearLoops: 3, anchorDrop: 30 }, { seamFinish: 'lined' }]) {
      const { r, pc, tag } = run('sling', o), plain = run('sling', Object.assign({ clamshell: false }, o));
      assert.ok(pc('zstripF') && pc('zstripB') && !pc('zstrip'), `${tag}: a front and a back half`);
      assert.ok(!r.warnings.some((w) => /strap tabs/.test(w)), `${tag}: ${r.warnings.join(' | ')}`);
      if (o.seamFinish !== 'lined') {
        assert.equal(pc('zstripB').notches.length - pc('zstripF').notches.length, 2, `${tag}: strap tab notches on the back half only`);
        assert.equal(pc('gusset').notches.length, 2 + (o.gearLoops == null ? 2 : o.gearLoops), `${tag}: base centre and gear loops on the base gusset`);
      }
      const v = r.mockup.volume, v0 = plain.r.mockup.volume;
      assert.ok(Math.abs(v - v0) / v0 < 0.15, `${tag}: volume ${(v / 1e6).toFixed(2)} L vs ${(v0 / 1e6).toFixed(2)} L`);
    }
  });

  test('clamshell: the 3D preview is closed and its zipper runs round the bottom corners', () => {
    for (const [style, o] of [['pouch', {}], ['pouch', { gussetTop: 60, gussetBase: 110 }], ['pouch', { frontInset: 12 }], ['sling', {}], ['sling', { frontInset: 0 }]]) {
      const { r, tag } = run(style, o), m = M3.build(r);
      assert.ok(m && m.closed, `${tag}: closed`);
      assert.equal(m.open, 0, `${tag}: open edges`);
      const ys = (key) => m.panels.filter((pn) => pn.key === key).flatMap((pn) => pn.tris.flatMap((i) => m.tris[i].v.map((k) => m.verts[k][1])));
      const all = m.panels.filter((pn) => !/^strap/.test(pn.key)).flatMap((pn) => pn.tris.flatMap((i) => m.tris[i].v.map((k) => m.verts[k][1]))), lo = Math.min(...all), hi = Math.max(...all), zy = ys('zip');
      assert.ok(Math.min(...zy) < lo + 0.25 * (hi - lo), `${tag}: zipper reaches the bottom corners`);
      assert.ok(Math.max(...zy) > hi - 0.05 * (hi - lo), `${tag}: and runs over the top`);
      const ids = new Set(m.panels.map((pn) => pn.id));
      ['gusset', ...(r.pieces.some((x) => x.id === 'zstrip') ? ['zstrip'] : ['zstripF', 'zstripB'])].forEach((id) => assert.ok(ids.has(id), `${tag}: ${id} in 3D`));
    }
  });

  test('clamshell: bags build their PDF', async () => {
    for (const [style, o] of [['pouch', { gussetTop: 60, paperGuides: true }], ['sling', { paperGuides: true }]]) {
      const { p, r } = run(style, Object.assign({ paper: 'letter' }, o));
      const buf = Buffer.from(await BD.pdfExport(r, p).arrayBuffer()).toString('latin1');
      assert.ok(buf.startsWith('%PDF-1.4') && buf.trimEnd().endsWith('%%EOF'), `${style}: malformed PDF`);
    }
  });

  test('clamshell: the steps offer it for zippered wrap gussets only', () => {
    const fields = BD.schema.SECTIONS.find((s) => s.title === 'Zipper').fields, fd = (k) => fields.find((x) => x.key === k);
    const at = (o) => Object.assign({}, BD.schema.DEFAULTS, o);
    assert.ok(fd('clamshell').show(at({ style: 'pouch', construction: 'wrapGusset' })) && fd('clamshell').show(at({ style: 'sling' })), 'pouch and sling');
    assert.ok(!fd('clamshell').show(at({ style: 'pouch', construction: 'endPanels' })) && !fd('clamshell').show(at({ style: 'tote', construction: 'wrapGusset' })), 'not end panels or the open tote');
    assert.ok(fd('baseGusset').show(at({ style: 'sling', clamshell: true })) && !fd('baseGusset').show(at({ style: 'sling' })), 'base gusset length with the clamshell');
    assert.ok(!fd('zipDrop').show(at({ style: 'sling', clamshell: true })) && fd('zipDrop').show(at({ style: 'sling' })), 'no zipper drop on a clamshell');
    const top = BD.schema.SECTIONS.find((s) => s.title === 'Gusset shape').fields.find((x) => x.key === 'gussetTop');
    assert.equal(top.label(at({ style: 'pouch', construction: 'wrapGusset', clamshell: true })), 'Width at top');
  });
};
