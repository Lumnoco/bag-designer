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
  ['rolltop', { baseShape: 'boxedCorners', closure: 'drawcord' }],
  ['sling', {}],
  ['sling', { seamFinish: 'lined', backPadding: 'spacer' }],
  ['sling', { frontInset: 0, gussetTop: 0, zipDrop: 0, backPocket: false, gearLoops: 0, strapPadLength: 0, seamFinish: 'raw' }],
  // Interior organiser (KEV-383): lined pouch with the Tech Pouch kit, unlined sling with the mesh zip pocket, tapered lined tote.
  ['pouch', { construction: 'wrapGusset', seamFinish: 'lined', H: 8 * IN, organiser: true }],
  ['sling', { organiser: true }],
  ['tote', { construction: 'wrapGusset', frontInset: 25, seamFinish: 'lined', organiser: true }]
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

  // Sling (KEV-384): tapered or not, zipper down the sides or across the top
  // only, ending inside the corner or past it, the front corner sharp.
  const SLINGS = [{}, { frontInset: 0 }, { frontInset: 0, gussetTop: 0, zipDrop: 0 }, { frontInset: 50, gussetSide: 110, gussetBase: 150 },
    { zipDrop: 20 }, { zipDrop: 10, frontInset: 45, cornerRadius: 20 }, { zipEnds: 'tabs', backPadding: 'spacer', anchorAngle: 45, anchorDrop: 40 },
    { cornerRadius: 0, zipDrop: 150, gearLoops: 3, backPocketTop: 120, backPadding: 'none' }, EXTRAS];
  for (const seamFinish of ['bound', 'raw', 'lined']) for (const o of SLINGS) MATRIX.push(['sling', Object.assign({ seamFinish }, o)]);

  // Clamshell zipper (KEV-381): plain, shaped, tapered, both with sharp
  // corners, a set base gusset with end tabs, on the pouch and the sling.
  const CLAMS = [{}, { gussetTop: 60, gussetBase: 110 }, { frontInset: 12 }, { frontInset: 15, gussetTop: 70, gussetBase: 120, cornerRadius: 0 },
    { baseGusset: 150, zipEnds: 'tabs', zipPulls: 2 }];
  for (const seamFinish of ['bound', 'raw', 'lined']) {
    for (const o of CLAMS) MATRIX.push(['pouch', Object.assign({ construction: 'wrapGusset', clamshell: true, seamFinish }, o)]);
    for (const o of [{}, { frontInset: 0 }, { cornerRadius: 20, gearLoops: 3, baseGusset: 120 }]) MATRIX.push(['sling', Object.assign({ clamshell: true, seamFinish }, o)]);
  }
  MATRIX.push(['pouch', Object.assign({ construction: 'wrapGusset', clamshell: true }, EXTRAS)]);

  // Interior organiser (KEV-383): the Tech Pouch kit and the mesh zip pocket on every style and finish.
  const ORG = { organiser: true, orgZip: 'wings', orgSlipFuse: true }, MESH = { organiser: true, orgZip: 'mesh', orgCells: 5 };
  for (const seamFinish of ['bound', 'raw', 'lined']) {
    for (const o of [ORG, MESH]) {
      for (const construction of ['endPanels', 'wrapGusset', 'boxedCorners']) {
        MATRIX.push(['pouch', Object.assign({ construction, seamFinish, H: 230 }, o)], ['tote', Object.assign({ construction, seamFinish, topFinish: 'bound', cornerRadius: 30 }, o)]);
      }
      MATRIX.push(['pouch', Object.assign({ construction: 'boxedCorners', bottomFold: true, seamFinish, H: 230 }, o)],
        ['tote', Object.assign({ construction: 'boxedCorners', bottomFold: true, seamFinish, topFinish: 'bound' }, o)],
        ['pouch', Object.assign({ construction: 'wrapGusset', frontInset: 20, seamFinish, H: 230, W: 300 }, o)],
        ['tote', Object.assign({ construction: 'wrapGusset', frontInset: 25, seamFinish, topFinish: 'bound' }, o)]);
      for (const sl of [{}, { frontInset: 0 }, { backPadding: 'spacer' }, { backPadding: 'none', orgPen: false }]) MATRIX.push(['sling', Object.assign({ seamFinish }, sl, o)]);
    }
  }
  // Both together: an organiser inside a clamshell.
  MATRIX.push(['pouch', Object.assign({ construction: 'wrapGusset', clamshell: true, H: 230, gussetTop: 60 }, ORG)], ['sling', Object.assign({ clamshell: true, seamFinish: 'lined' }, MESH)]);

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

  test('sling: tapered body, zipper down the sides, strap tabs, back pocket and padding', () => {
    const { p, r } = run('sling', { drillMarks: true });
    const pc = (id) => r.pieces.find((x) => x.id === id);
    const [face, front, gusset] = ['face', 'front', 'gusset'].map(pc);
    assert.ok(face && front && gusset && pc('zstripF') && pc('zstripB'), 'wrap-gusset body with bent zipper strips');
    assert.equal(face.qty + front.qty, 2, 'back and front faces cut once each');
    assert.near(face.finW - front.finW, 2 * p.frontInset, 0.01, 'front smaller by the inset each side');
    // The zipper runs down the sides: its end sits below the top corner on both faces.
    const zip = r.hardware.find((h) => /coil zipper — main/.test(h.item));
    assert.ok(zip.length > p.W + 2 * p.sa, `zipper ${zip.length.toFixed(0)} longer than the top`);
    assert.ok(r.specs.some(([k, v]) => k === 'Zipper drop down each side' && v === '88.9 mm'), 'drop kept with the taper');
    // Strap tabs: a notch each end on the back face and the gusset's back edge, a tab mark and drill marks.
    assert.ok(face.marks.filter((m) => m.type === 'path' && m.style === 'place').length === 2, 'two strap tab marks');
    const back = r.checks.find((c) => c.name === 'Back face to gusset + zipper panel');
    assert.ok(back.ok, back.message);
    const m = BD.bags.checks.measure(r.pieces, r.seams.find((s) => s.name === back.name).a);
    const n = BD.bags.checks.measure(r.pieces, r.seams.find((s) => s.name === back.name).b);
    // Gusset + strip notches (corners, base, both strap tabs, top centre) each meet one on the back face.
    assert.ok(n.notches.length === 6 && n.notches.every((t) => m.notches.some((s) => Math.abs(s - t) < 1)), `notches meet: ${n.notches.map((t) => t.toFixed(0))} / ${m.notches.map((t) => t.toFixed(0))}`);
    // Hidden back pocket with magnets on it and on the back face; padding layers.
    const pocket = pc('bpocket');
    assert.ok(pocket && pocket.marks.filter((m) => m.type === 'drill').length === 2 && face.marks.filter((m) => m.type === 'drill' && m.label === undefined).length >= 2, 'magnet drill marks');
    assert.equal(pc('backfoam').material, 'padding', 'padding role');
    assert.ok(r.fabrics.padding, 'padding fabric listed');
    for (const item of [/sling strap/, /buckle tab/, /Side-release buckle/, /tri-glide/, /magnet/, /gear loops/, /Cord lock/]) {
      assert.ok(r.hardware.some((h) => item.test(h.item)), `hardware: ${item}`);
    }
    const v = Number(r.specs.find(([k]) => k === 'Volume (approx.)')[1].split(' ')[0]);
    assert.ok(v > 6 && v < 10, `volume ${v} L near the 7 L reference`);
    assert.ok(r.checks.every((c) => c.ok), r.checks.filter((c) => !c.ok).map((c) => c.message).join(' | '));
  });

  test('sling: the 3D preview builds it from the shared wrap-gusset form', () => {
    for (const o of [{}, { frontInset: 0 }, { frontInset: 0, gussetTop: 0, zipDrop: 0 }, { frontInset: 45, cornerRadius: 20, zipDrop: 10 }, { seamFinish: 'lined' }]) {
      const { r } = run('sling', o), m = BD.model3d.build(r), tag = JSON.stringify(o);
      assert.ok(m && m.tris.length > 0 && r.mockup.wrap, `${tag}: no model`);
      const ids = new Set(m.panels.filter((pn) => pn.id != null).map((pn) => pn.id)), have = new Set(r.pieces.map((pc) => pc.id));
      ['face', 'front', 'gusset'].forEach((id) => assert.ok(ids.has(id), `${tag}: ${id} in 3D`));
      assert.ok(ids.has('zstripF') || ids.has('zstrip'), `${tag}: zipper panel in 3D`);
      ids.forEach((id) => assert.ok(have.has(id), `${tag}: panel ${id} is a piece`));
    }
  });

  test('sling: the pouch still drops its zipper to 0 when tapered (saved designs unchanged)', () => {
    const z = (r) => r.hardware.find((h) => /coil zipper — main/.test(h.item)).length;
    const a = run('pouch', { construction: 'wrapGusset', frontInset: 10 }).r, b = run('pouch', { construction: 'wrapGusset', frontInset: 10, zipDrop: 30 }).r;
    assert.near(z(a), z(b), 1e-9, 'zipper length');
    assert.equal(JSON.stringify(a.pieces.map((x) => x.finished)), JSON.stringify(b.pieces.map((x) => x.finished)), 'pieces');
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
