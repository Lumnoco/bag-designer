// Bag regression: every existing configuration must keep producing
// identical pieces, seams, hardware and yardage.
const IN = 25.4;
const CASES = [
  ['pouch', { construction: 'endPanels' }],
  ['pouch', { construction: 'wrapGusset' }],
  ['pouch', { construction: 'boxedCorners', zipEnds: 'tabs' }],
  ['pouch', { construction: 'boxedCorners', bottomFold: true, seamFinish: 'lined', pockets: [{ type: 'slip', panel: 'back', w: 150, h: 100, offset: 20 }] }],
  ['pouch', { construction: 'wrapGusset', zipDrop: 30, cornerRadius: 1.5 * IN, loopCount: 2, loopDring: true, strap: true }],
  ['tote', { construction: 'boxedCorners' }],
  ['tote', { construction: 'wrapGusset', topFinish: 'bound' }],
  ['tote', { construction: 'endPanels', pockets: [{ type: 'zip', panel: 'front', w: 200, h: 150, offset: 40 }] }],
  ['tote', { construction: 'boxedCorners', bottomFold: true, seamFinish: 'lined', allowRotate: false }],
  ['rolltop', { baseShape: 'round' }],
  ['rolltop', { baseShape: 'oval', bodyPanels: 2 }],
  ['rolltop', { baseShape: 'rect' }],
  ['rolltop', { baseShape: 'boxedCorners', closure: 'drawcord' }]
];

const r2 = (v) => Math.round(v * 100) / 100;

module.exports = ({ load, test, assert, snapshot }) => {
  const BD = load();

  function run(style, o, units) {
    const p = Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS[style], { style }, o);
    BD.state = Object.assign(p, { units: units || 'mm' });
    return { p, r: BD.engine.compute(p) };
  }

  test('bags: regression snapshot', () => {
    const out = CASES.map(([style, o]) => {
      const { r } = run(style, o);
      assert.ok(!r.error, r.error);
      return {
        case: style + ' ' + JSON.stringify(o),
        pieces: r.pieces.map((pc) => [pc.name, pc.qty, pc.material, r2(pc.w), r2(pc.h), r2(pc.finW), r2(pc.finH), pc.notches.length, pc.marks.length]),
        seams: r.seams.map((s) => [s.name, s.count, r2(s.length), s.bound]),
        hardware: r.hardware.map((h) => [h.item, h.qty, h.length ? r2(h.length) : null]),
        specs: r.specs,
        warnings: r.warnings,
        layouts: Object.fromEntries(Object.entries(r.layouts).map(([k, L]) => [k, [r2(L.length), r2(L.buy)]]))
      };
    });
    return snapshot('bags', out);
  });

  test('bags: PDF builds for every case (letter + a4)', async () => {
    for (const [style, o] of CASES) {
      for (const paper of ['letter', 'a4']) {
        const { p, r } = run(style, Object.assign({}, o, { paper }), 'in');
        const buf = Buffer.from(await BD.pdfExport(r, p).arrayBuffer()).toString('latin1');
        assert.ok(buf.startsWith('%PDF-1.4') && buf.trimEnd().endsWith('%%EOF'), `${style} ${paper}: malformed PDF`);
        const start = Number(buf.match(/startxref\n(\d+)/)[1]);
        assert.ok(buf.slice(start, start + 4) === 'xref', `${style} ${paper}: startxref offset wrong`);
      }
    }
  });

  // Every construction, finish and extra: each seam names both sides, and they match.
  const POCKETS = [{ type: 'zip', panel: 'front', w: 200, h: 150, offset: 40 }, { type: 'slip', panel: 'back', w: 150, h: 100, offset: 20 }];
  const EXTRAS = { pockets: POCKETS, loopCount: 2, loopDring: true, strap: true };
  const MATRIX = [];
  for (const seamFinish of ['bound', 'raw', 'lined']) {
    for (const construction of ['endPanels', 'wrapGusset', 'boxedCorners']) {
      MATRIX.push(['pouch', { construction, seamFinish }], ['pouch', Object.assign({ construction, seamFinish, zipEnds: 'tabs', zipDrop: 25, cornerRadius: 0 }, EXTRAS)]);
      for (const topFinish of ['hem', 'bound']) MATRIX.push(['tote', { construction, seamFinish, topFinish }], ['tote', Object.assign({ construction, seamFinish, topFinish, cornerRadius: 0 }, EXTRAS)]);
    }
    MATRIX.push(['pouch', { construction: 'boxedCorners', seamFinish, bottomFold: true }], ['tote', { construction: 'boxedCorners', seamFinish, bottomFold: true, topFinish: 'bound' }],
      ['rolltop', { baseShape: 'boxedCorners', seamFinish, bottomFold: true }]);
    for (const baseShape of ['round', 'oval', 'rect', 'boxedCorners']) {
      for (const bodyPanels of [1, 2]) MATRIX.push(['rolltop', Object.assign({ baseShape, bodyPanels, seamFinish, closure: bodyPanels === 2 ? 'drawcord' : 'rolltop' }, bodyPanels === 2 ? EXTRAS : {})]);
    }
  }

  // Shaped and tapered wrap-around gussets (BD.gusset): profile, taper, both,
  // and a taper past the corner radius (trapezoid zipper strips).
  const SHAPES = [{ gussetTop: 110, gussetSide: 80, gussetBase: 120 }, { frontInset: 10 }, { frontInset: 25, cornerRadius: 0 },
    { frontInset: 12, gussetTop: 110, gussetSide: 85, gussetBase: 125 }];
  for (const seamFinish of ['bound', 'raw', 'lined']) {
    for (const o of SHAPES) {
      MATRIX.push(['pouch', Object.assign({ construction: 'wrapGusset', seamFinish }, o)],
        ['tote', Object.assign({ construction: 'wrapGusset', seamFinish, topFinish: seamFinish === 'raw' ? 'bound' : 'hem' }, o)]);
    }
  }
  MATRIX.push(['pouch', Object.assign({ construction: 'wrapGusset', zipEnds: 'tabs', zipDrop: 25, gussetSide: 70 }, EXTRAS)],
    ['tote', Object.assign({ construction: 'wrapGusset', frontInset: 15, gussetBase: 160 }, EXTRAS)]);

  test(`bags: every seam is paired and its checks pass (${MATRIX.length} cases)`, () => {
    for (const [style, o] of MATRIX) {
      const { p, r } = run(style, o);
      const tag = style + ' ' + JSON.stringify(o);
      assert.ok(!r.error, tag + ': ' + r.error);
      for (const s of r.seams) {
        assert.ok(s.a && s.b !== undefined, `${tag}: seam "${s.name}" isn't paired`);
        // The listed length (binding tape, spec sheet) is side a as drafted.
        assert.near(BD.bags.checks.measure(r.pieces, s.a).length, s.length, BD.bags.checks.TOL, `${tag}: ${s.name} listed length`);
      }
      const lining = p.seamFinish === 'lined' ? r.checks.filter((c) => /^Lining — /.test(c.name)).length : 0;
      assert.equal(r.checks.length, r.seams.length + lining, `${tag}: one check per seam`);
      if (p.seamFinish === 'lined') assert.ok(lining > 0, `${tag}: lining seams checked`);
      const bad = r.checks.filter((c) => !c.ok);
      assert.ok(!bad.length, tag + ': ' + bad.map((c) => c.message).join(' | '));
    }
  });

  // Drill marks, relief snips and paper guides only add marks and print pieces; the draft stays as it was.
  test(`bags: marks settings leave the draft alone (${MATRIX.length} cases)`, () => {
    const draft = (r) => JSON.stringify([r.pieces.map((pc) => [pc.id, pc.name, pc.qty, pc.material, pc.cut, pc.finished, pc.notches]), r.seams, r.hardware.map((h) => [h.item, h.qty, h.length, h.note]), r.specs, r.warnings, r.checks, r.fabrics,
      Object.entries(r.layouts).map(([k, L]) => [k, L.length, L.buy, L.placed.map((pl) => [pl.x, pl.y, pl.rot])])]);
    let snips = 0, drills = 0;
    for (const [style, o] of MATRIX) {
      const tag = style + ' ' + JSON.stringify(o), a = run(style, o).r, b = run(style, Object.assign({}, o, { drillMarks: true, reliefCuts: true, paperGuides: true })).r;
      assert.equal(draft(a), draft(b), tag + ': draft changed');
      b.pieces.forEach((pc, i) => {
        const extra = pc.marks.filter((m) => !a.pieces[i].marks.some((n) => JSON.stringify(n) === JSON.stringify(m)));
        assert.ok(extra.every((m) => m.type === 'drill' || m.style === 'snip'), `${tag}: ${pc.name} gained ${extra.map((m) => m.type + '/' + m.style).join()}`);
        snips += extra.filter((m) => m.style === 'snip').length; drills += extra.filter((m) => m.type === 'drill').length;
      });
    }
    assert.ok(snips > 0 && drills > 0, `marks were added (${snips} snips, ${drills} drill marks)`);
  });

  test('bags: a mismatched seam fails its check and warns', () => {
    const orig = BD.designs.tote;
    try {
      // Gusset drafted 4 mm too long.
      BD.designs.tote = (p, lining) => {
        const out = orig(p, lining), g = out.pieces.find((x) => x.id === 'gusset');
        g.finished = g.finished.map((q) => (q.x > g.finW / 2 ? { x: q.x + 4, y: q.y } : q));
        return out;
      };
      const { r } = run('tote', { construction: 'wrapGusset' });
      const c = r.checks.find((k) => k.name === 'Face to gusset');
      assert.ok(!c.ok, 'long gusset fails');
      assert.near(c.diff, 4, 0.1, 'difference');
      assert.ok(r.warnings.includes(c.message) && /4 mm apart/.test(c.message), c.message);
      assert.ok(r.checks.filter((k) => !k.ok).length === 1, 'only that seam fails');
    } finally { BD.designs.tote = orig; }

    // A gusset notch 5 mm off the face's corner notch.
    const { r } = run('pouch', { construction: 'wrapGusset' });
    assert.ok(r.checks.every((k) => k.ok), 'drafted pouch passes');
    const g = r.pieces.find((x) => x.id === 'gusset');
    g.notches[0] = Object.assign({}, g.notches[0], { x: g.notches[0].x + 5 });
    const bad = BD.bags.checks.run(r.seams, r.pieces).filter((k) => !k.ok);
    assert.ok(bad.length === 1 && bad[0].name === 'Face to gusset + zipper panel' && /notch/.test(bad[0].message), bad.map((k) => k.message).join(' | '));

    // A side pointing at the wrong edge.
    const box = run('pouch', { construction: 'boxedCorners' }).r;
    const side = box.seams.find((s) => s.name === 'Side seams');
    side.b = BD.parts.edge('panel', 'top');
    assert.ok(!BD.bags.checks.run([side], box.pieces)[0].ok, 'side seam against the top edge fails');
  });

  test('bags: edgeLength reads a named edge for sizing one piece to another', () => {
    const { p, r } = run('tote', { construction: 'wrapGusset' });
    const P = BD.parts, face = r.pieces.find((x) => x.id === 'face'), gusset = r.pieces.find((x) => x.id === 'gusset');
    assert.near(P.edgeLength(face, 'gusset'), P.edgeLength(gusset, 'top'), 0.1, 'face edge = gusset edge');
    assert.near(P.edgeLength(gusset, 'top'), gusset.finW, 1e-6, 'rectangle top');
    assert.near(P.edgeLength(face, 'top'), p.W, 1e-6, 'face top');
    assert.near(P.edgeLength(face), BD.geom.perimeter(face.finished), 1e-6, 'whole outline');
    assert.near(P.edgeLength(face, [0, p.W / 2]), p.W / 2, 1e-6, 'arc-length range');
    assert.equal(P.edgePath(face, 'nope'), null, 'unknown edge');
    // Works on a shape before it becomes a piece.
    assert.near(P.edgeLength(BD.geom.rect(30, 20, 5, 5, 5, 5), 'left'), 20, 1e-9, 'shape edge');
  });

  test('bags: geometry sanity (cut outline encloses finished outline)', () => {
    for (const [style, o] of CASES) {
      const { r } = run(style, o);
      for (const pc of r.pieces) {
        const A = (pts) => Math.abs(BD.geom.signedArea(pts));
        assert.ok(A(pc.cut) >= A(pc.finished) - 0.01, `${pc.name}: cut area smaller than finished`);
      }
    }
  });
};
