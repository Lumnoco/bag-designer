// KEV-378: bag fabric roles. Pieces and pockets name a role (shell, lining,
// contrast, stretch mesh, padding); each role cuts from its own Library
// fabric, with its own layout and yardage. Choosing a role never changes a
// piece's shape.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const BF = BD.bagFabrics;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const XPAC = { id: 'xpac', name: 'X-Pac VX21', kind: 'non-stretch', stretchH: 0, stretchV: 0, thickness: 0.4, permeability: 'low', width: 1400 };

  function bag(style, o) {
    const p = Object.assign(clone(BD.schema.DEFAULTS), BD.schema.PRESETS[style], { style, units: 'in' }, o || {});
    p.ap.fabricLibrary.push(clone(XPAC));
    BD.state = p;
    const r = BD.engine.compute(p);
    assert.ok(!r.error, r.error);
    return { p, r };
  }
  const mat = (r) => Object.fromEntries(r.pieces.map((pc) => [pc.id, pc.material]));
  const shapes = (r) => r.pieces.map((pc) => [pc.id, pc.w.toFixed(2), pc.h.toFixed(2)].join()).join(';');
  const inLayout = (r, k) => r.layouts[k].placed.map((x) => x.ref.piece.id);
  const pdfText = async (blob) => Buffer.from(await blob.arrayBuffer()).toString('latin1');
  const POCKETS = [
    { type: 'slip', panel: 'front', w: 120, h: 70, offset: 25, fabric: 'stretchMesh' },
    { type: 'zip', panel: 'back', w: 150, h: 90, offset: 20, fabric: 'contrast' }
  ];

  test('bag fabrics: defaults cut everything from shell (and lining when lined)', () => {
    assert.equal(Object.keys(bag('pouch').r.fabrics).join(), 'shell');
    assert.equal(Object.keys(bag('tote', { seamFinish: 'lined' }).r.fabrics).join(), 'shell,lining');
    const { r } = bag('rolltop', { pockets: [Object.assign({}, POCKETS[0], { fabric: undefined })] });
    assert.ok(r.pieces.every((pc) => pc.material === 'shell'), 'a pocket without a fabric is shell');
  });

  test('bag fabrics: pouch with contrast gusset + zipper strips, mesh and contrast pockets', async () => {
    const plain = bag('pouch', { construction: 'wrapGusset', pockets: clone(POCKETS) });
    const { p, r } = bag('pouch', { construction: 'wrapGusset', pockets: clone(POCKETS), pieceFabrics: { gusset: 'contrast', zstrip: 'contrast' }, contrastFabric: 'xpac' });
    const m = mat(r);
    assert.equal([m.face, m.gusset, m.zstrip, m.pk1, m.pk2u, m.pk2l].join(), 'shell,contrast,contrast,stretchMesh,contrast,contrast');
    assert.equal(shapes(r), shapes(plain.r), 'roles never change a piece');
    assert.equal(Object.keys(r.fabrics).join(), 'shell,contrast,stretchMesh');
    assert.equal(r.fabrics.contrast.width, 1400, 'contrast is as wide as its Library fabric');
    assert.equal(r.fabrics.contrast.name, 'X-Pac VX21');
    assert.equal(r.fabrics.stretchMesh.name, 'Mesh', 'mesh defaults to a mesh fabric from the Library');
    // Each fabric is laid out and bought on its own.
    assert.equal(Object.keys(r.layouts).join(), 'shell,contrast,stretchMesh');
    assert.equal(inLayout(r, 'shell').join(), 'face,face');
    assert.equal(inLayout(r, 'contrast').sort().join(), 'gusset,pk2l,pk2u,zstrip,zstrip');
    assert.equal(inLayout(r, 'stretchMesh').join(), 'pk1');
    assert.equal(r.layouts.contrast.width, 1400);
    assert.ok(r.layouts.shell.buy < plain.r.layouts.shell.buy, 'less shell to buy');
    // Inspector, pattern labels and the spec sheet name the fabric.
    const gusset = r.pieces.find((pc) => pc.id === 'gusset');
    assert.equal(BD.inspect.facts(gusset, r).fabric, 'Contrast (X-Pac VX21)');
    const labels = Object.fromEntries(Object.entries(r.fabrics).map(([k, v]) => [k, v.label]));
    assert.ok(BD.render.prims(gusset, 'in', 16, labels).some((q) => q.t === 'text' && /· Contrast$/.test(q.s)), 'pattern piece label');
    const spec = await pdfText(BD.pdfSpec(r, p));
    assert.ok(spec.includes('Contrast \\(X-Pac VX21\\):'), 'spec sheet buys the contrast fabric');
    assert.ok(spec.includes('Mesh \\(Mesh\\):'), 'spec sheet buys the mesh');
  });

  test('bag fabrics: lined tote with contrast end panels keeps lining as lining', () => {
    const { r } = bag('tote', { construction: 'endPanels', seamFinish: 'lined', pieceFabrics: { end: 'contrast' } });
    const m = mat(r);
    assert.equal([m.body, m.end, m['L-body'], m['L-end']].join(), 'shell,contrast,lining,lining');
    assert.equal(Object.keys(r.layouts).join(), 'shell,lining,contrast');
    assert.equal(r.fabrics.contrast.name, 'Non-stretch windproof hardface', 'contrast without a pick uses a suitable Library fabric');
  });

  test('bag fabrics: roll-top with a contrast base', () => {
    const { p, r } = bag('rolltop', { pieceFabrics: { base: 'contrast' }, contrastFabric: 'xpac' });
    assert.equal([mat(r).base, mat(r).body].join(), 'contrast,shell');
    assert.equal(inLayout(r, 'contrast').join(), 'base');
    assert.ok(BF.uses(p, 'contrast') && !BF.uses(p, 'stretchMesh'));
  });

  test('bag fabrics: roles only show while a piece uses them', () => {
    // A choice for a piece the construction doesn't have is kept but unused.
    const { p, r } = bag('pouch', { construction: 'endPanels', pieceFabrics: { gusset: 'contrast', end: 'padding', zstrip: 'bogus' } });
    assert.equal(Object.keys(r.fabrics).join(), 'shell', 'unknown or unoffered roles cut from shell');
    assert.ok(!BF.uses(p, 'contrast') && !BF.uses(p, 'padding'));
    assert.equal(BF.pieces(p).map((pc) => pc.id + ':' + pc.role).join(), 'body:shell,end:shell,zstrip:shell');
    assert.ok(BF.referenced(p).includes('contrast'), 'the kept choice still points at its fabric');
    const fabricField = BD.schema.SECTIONS.find((s) => s.title === 'Fabric').fields;
    const showing = (q) => fabricField.filter((fd) => !fd.show || fd.show(q)).map((fd) => fd.key).join();
    assert.equal(showing(p), 'shellFabric');
    p.pockets = [clone(POCKETS[0])];
    p.pieceFabrics.body = 'contrast';
    assert.equal(showing(p), 'shellFabric,contrastFabric,meshFabric');
  });

  test('bag fabrics: menus list the fabrics that suit the role first', () => {
    const { p } = bag('pouch');
    const kind = (id) => BF.list(p).find((f) => f.id === id).kind;
    for (const role of ['shell', 'lining', 'contrast']) {
      const o = BF.options(p, role), first = o.filter((x) => !x[3]);
      assert.ok(first.length && first.every((x) => ['woven', 'non-stretch'].includes(kind(x[0]))), role + ': wovens first');
      assert.ok(o.filter((x) => x[3]).some((x) => x[0] === 'lycra'), role + ': knits still offered, under Other');
      assert.equal(o.length, BF.list(p).length, role + ': nothing hidden');
    }
    assert.equal(BF.options(p, 'stretchMesh')[0][0], 'mesh');
    assert.ok(BF.options(p, 'stretchMesh').filter((x) => !x[3]).every((x) => ['mesh', 'knit'].includes(kind(x[0]))));
  });

  // KEV-400: uses() answers from the settings (a step's show rules and the agent's
  // describe ask it constantly), so it must agree with what a draft actually cuts.
  test('bag fabrics: uses() matches the drafted pieces without drafting the bag', () => {
    const cases = [];
    for (const style of ['pouch', 'tote', 'rolltop', 'sling']) {
      cases.push([style, {}], [style, { pieceFabrics: { gusset: 'contrast', end: 'contrast', base: 'contrast', front: 'contrast' } }],
        [style, { pockets: [{ type: 'slip', panel: 'front', w: 80, h: 50, offset: 20, fabric: 'stretchMesh' }] }],
        [style, { pieceFabrics: { nosuchpiece: 'contrast' } }]);
    }
    for (const o of [{ backPadding: 'none', strapPadLength: 0 }, { backPadding: 'spacer' }, { backPadding: 'none', strapPadLength: 300 }, { organiser: true, orgZip: 'mesh' }])
      cases.push(['sling', o]);
    cases.push(['pouch', { construction: 'wrapGusset', organiser: true, seamFinish: 'lined' }]);
    for (const [style, o] of cases) {
      const { p, r } = bag(style, o);
      for (const role of BF.EXTRA) {
        const drafted = r.pieces.some((pc) => pc.material === role);
        assert.equal(BF.uses(p, role), drafted, `${style} ${JSON.stringify(o)}: uses ${role}`);
      }
    }
  });

  test('bag fabrics: uses() drafts nothing unless Fabric per piece names the role', () => {
    const { p } = bag('sling', {}), calls = { n: 0 }, real = {};
    Object.keys(BD.designs).forEach((k) => { real[k] = BD.designs[k]; BD.designs[k] = function () { calls.n++; return real[k].apply(this, arguments); }; });
    try {
      BF.EXTRA.forEach((role) => BF.uses(p, role));
      assert.equal(calls.n, 0, 'no drafts for a plain sling');
      BF.uses(Object.assign(clone(p), { pieceFabrics: { gusset: 'contrast' } }), 'contrast');
      assert.ok(calls.n > 0, 'a chosen piece is confirmed by drafting');
    } finally { Object.assign(BD.designs, real); }
  });
};
