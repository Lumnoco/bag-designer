// Interior organiser (KEV-383): stretch pocket, wings + zip pocket, slip pocket,
// mesh zip pocket with small pockets, pen loop, sewn inside a face.
const IN = 25.4;

module.exports = ({ load, test, assert }) => {
  const BD = load();
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function run(style, o, units) {
    const p = Object.assign(clone(BD.schema.DEFAULTS), BD.schema.PRESETS[style], { style }, o);
    BD.state = Object.assign(p, { units: units || 'mm' });
    return { p, r: BD.engine.compute(p) };
  }
  const ORG_ID = /^(org-|ztab-organiser|ztab-mesh)/;
  const orgPieces = (r) => r.pieces.filter((pc) => ORG_ID.test(pc.id));
  const inPoly = (pts, x, y) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  };
  const KIT = { organiser: true, orgZip: 'wings', orgSlip: true, orgSlipFuse: true, orgPen: true, orgStretch: true };
  const MESH = { organiser: true, orgZip: 'mesh', orgCells: 4, orgStretch: true, orgPen: true };

  test('organiser: off by default; the roll-top has no flat inside face', () => {
    assert.equal(BD.schema.DEFAULTS.organiser, false);
    for (const style of ['pouch', 'tote', 'sling']) {
      const { r } = run(style, {});
      assert.equal(orgPieces(r).length, 0, `${style}: pieces`);
      assert.ok(!r.specs.some((s) => /organiser/i.test(s[0])), `${style}: spec line`);
      assert.ok(BD.organiser.available(run(style, {}).p), `${style} offers it`);
    }
    const a = run('rolltop', {}), b = run('rolltop', { organiser: true });
    assert.ok(!BD.organiser.available(b.p));
    assert.equal(JSON.stringify([a.r.pieces, a.r.seams, a.r.hardware, a.r.specs]), JSON.stringify([b.r.pieces, b.r.seams, b.r.hardware, b.r.specs]), 'roll-top is unchanged');
  });

  test('organiser: the Tech Pouch kit on a lined pouch (pieces, seams, notions)', () => {
    const { p, r } = run('pouch', Object.assign({ construction: 'wrapGusset', seamFinish: 'lined', H: 8 * IN }, KIT));
    assert.ok(!r.error, r.error);
    const by = (id) => r.pieces.find((pc) => pc.id === id);
    // The shared front/back face is cut twice, so each part is cut for both.
    assert.equal(by('org-stretch').qty, 2); assert.equal(by('org-wing').qty, 4); assert.equal(by('org-zip').qty, 4);
    assert.equal(by('org-slip').qty, 2); assert.equal(by('ztab-organiserpocket').qty, 4);
    assert.equal(by('org-stretch').material, 'stretchMesh');
    for (const id of ['org-wing', 'org-zip', 'org-slip', 'ztab-organiserpocket']) assert.equal(by(id).material, 'lining', id);
    const names = r.seams.map((s) => s.name);
    for (const n of ['Stretch pocket to face (baste)', 'Wing bottom seam', 'Wing to face (stitch)', 'Zip pocket zipper', 'Zip pocket bottom', 'Wings to zip pocket sides',
      'Slip pocket bottom', 'Slip pocket to zip pocket (baste sides)', 'Pen loop elastic to face (top and bottom)']) assert.ok(names.includes(n), n);
    const hw = (re) => r.hardware.filter((h) => re.test(h.item));
    assert.equal(hw(/zipper — organiser pocket/)[0].qty, 2);
    assert.ok(hw(/zipper — organiser pocket/)[0].guide, 'pocket zipper has a paper guide');
    assert.equal(hw(/zipper pull/).filter((h) => /organiser pocket/.test(h.note))[0].qty, 2);
    assert.equal(hw(/stretch pocket fold/)[0].qty, 2); assert.near(hw(/stretch pocket fold/)[0].length, by('org-stretch').w - 2 * BD.organiser.OSA, 0.01);
    assert.equal(hw(/pen loop/)[0].qty, 2); assert.equal(hw(/Fusible web/).length, 1);
    // Wings: outer edge 2 x the zip pocket zone, inner edge as long as the pocket's two sides.
    const wing = by('org-wing'), zip = by('org-zip');
    assert.near(BD.parts.edgeLength(wing, 'inner'), 2 * BD.parts.edgeLength(zip, 'right'), 0.01, 'wing inner = pocket sides');
    assert.near(BD.parts.edgeLength(wing, 'slantTop'), BD.parts.edgeLength(wing, 'slantBot'), 0.01, 'wing folds onto itself');
    assert.ok(r.specs.some((s) => s[0] === 'Organiser attaches to' && /lining/.test(s[1])));
    assert.ok(r.specs.some((s) => s[0] === 'Interior organiser' && /zip pocket/.test(s[1])));
    // Every new seam names both sides and they match (and no check fails).
    const ours = r.seams.filter((s) => /^(Stretch|Wing|Zip pocket|Slip|Pen)/.test(s.name));
    assert.equal(ours.length, 9);
    for (const s of ours) {
      assert.ok(s.a && s.b !== undefined, s.name + ' is paired');
      assert.near(BD.bags.checks.measure(r.pieces, s.a).length, s.length, BD.bags.checks.TOL, s.name);
      assert.ok(!s.bound, s.name + ' is not bound');
    }
    assert.ok(r.checks.filter((c) => !c.ok).length === 0, r.checks.filter((c) => !c.ok).map((c) => c.message).join(' | '));
    assert.ok(r.checks.some((c) => c.name === 'Wings to zip pocket sides'));
    assert.equal(p.seamFinish, 'lined');
  });

  test('organiser: the sling gets the mesh zip pocket with small pockets on its backing', () => {
    const { r } = run('sling', { organiser: true });
    assert.ok(!r.error, r.error);
    const by = (id) => r.pieces.find((pc) => pc.id === id);
    assert.equal(by('org-mzbody').material, 'stretchMesh'); assert.equal(by('org-mcells').material, 'stretchMesh');
    assert.equal(by('org-mzface').material, 'shell'); assert.equal(by('org-mzbody').qty, 1);
    assert.ok(!by('org-stretch') && !by('org-wing') && !by('org-slip'), 'the sling preset starts with the mesh pocket only');
    assert.equal(r.seams.filter((s) => /^(Mesh|Small)/.test(s.name)).length, 4);
    const back = by('backing');
    assert.ok(back.marks.some((m) => m.label === 'mesh zip pocket'), 'placed on the backing');
    assert.ok(!by('face').marks.some((m) => m.label === 'mesh zip pocket'), 'not on the back face');
    assert.ok(r.specs.some((s) => s[0] === 'Organiser attaches to' && /backing/.test(s[1])));
    // The small pockets: n - 1 stitch lines on the cell strip.
    assert.equal(by('org-mcells').marks.filter((m) => m.style === 'place').length, 3);
    // No padding: the pocket goes on the back face itself; lined: on the lining.
    assert.ok(run('sling', { organiser: true, backPadding: 'none' }).r.pieces.find((pc) => pc.id === 'face').marks.some((m) => m.label === 'mesh zip pocket'));
    assert.ok(run('sling', { organiser: true, seamFinish: 'lined' }).r.pieces.find((pc) => pc.id === 'L-face').marks.some((m) => m.label === 'mesh zip pocket'));
  });

  // Where each style attaches the organiser, and that nothing pokes past the face's outline.
  const SITES = [
    ['pouch', { construction: 'endPanels', H: 230 }, ['body']], ['pouch', { construction: 'endPanels', H: 230, seamFinish: 'lined' }, ['L-body']],
    ['pouch', { construction: 'wrapGusset', H: 230 }, ['face']], ['pouch', { construction: 'wrapGusset', H: 230, frontInset: 20, cornerRadius: 30 }, ['face', 'front']],
    ['pouch', { construction: 'boxedCorners', H: 230, bottomFold: true }, ['panel']], ['pouch', { construction: 'boxedCorners', H: 230, seamFinish: 'lined' }, ['L-panel']],
    ['tote', { construction: 'endPanels' }, ['body']], ['tote', { construction: 'wrapGusset', frontInset: 25, seamFinish: 'lined' }, ['L-face', 'L-front']],
    ['tote', { construction: 'boxedCorners', bottomFold: true, topFinish: 'bound' }, ['panel']],
    ['sling', {}, ['backing']], ['sling', { backPadding: 'spacer' }, ['face']], ['sling', { seamFinish: 'lined' }, ['L-face']], ['sling', { frontInset: 0, orgZip: 'wings', orgStretch: true }, ['backing']]
  ];
  for (const [style, o, hosts] of SITES) {
    test(`organiser: ${style} ${JSON.stringify(o)} sews to ${hosts.join(' + ')}, inside its outline, every seam checked`, () => {
      const org = Object.assign({}, KIT, o, style === 'sling' && !('orgZip' in o) ? MESH : {});
      const base = run(style, Object.assign({}, o, { drillMarks: true })), on = run(style, Object.assign({}, org, { drillMarks: true }));
      assert.ok(!on.r.error, on.r.error);
      const hit = new Set();
      for (const pc of on.r.pieces) {
        const old = base.r.pieces.find((q) => q.id === pc.id);
        if (!old) continue;
        const extra = pc.marks.filter((m) => !old.marks.some((n) => JSON.stringify(n) === JSON.stringify(m)));
        if (!extra.length) continue;
        hit.add(pc.id);
        const pts = [];
        extra.forEach((m) => {
          if (m.type === 'rect') pts.push([m.x, m.y], [m.x + m.w, m.y], [m.x + m.w, m.y + m.h], [m.x, m.y + m.h]);
          else if (m.type === 'path') m.pts.forEach((q) => pts.push([q.x, q.y]));
          else if (m.type === 'drill') pts.push([m.x, m.y]);
          else pts.push([m.x1, m.y1], [m.x2, m.y2]);
        });
        pts.forEach(([x, y]) => assert.ok(inPoly(pc.finished, x, y), `${pc.id}: mark point ${x.toFixed(1)},${y.toFixed(1)} is outside the face`));
      }
      assert.equal([...hit].sort().join(','), hosts.slice().sort().join(','), 'marks land on the expected faces');
      const mine = orgPieces(on.r);
      assert.ok(mine.length >= 3, 'pieces were drafted');
      const bad = on.r.checks.filter((c) => !c.ok);
      assert.ok(!bad.length, bad.map((c) => c.message).join(' | '));
      for (const s of on.r.seams) assert.near(BD.bags.checks.measure(on.r.pieces, s.a).length, s.length, BD.bags.checks.TOL, s.name);
      assert.equal(on.r.checks.length, on.r.seams.length + (on.p.seamFinish === 'lined' ? on.r.checks.filter((c) => /^Lining — /.test(c.name)).length : 0));
      // Every piece is on a Library fabric the design lists.
      for (const pc of mine) assert.ok(on.r.fabrics[pc.material], `${pc.id}: fabric ${pc.material}`);
    });
  }

  test('organiser: sizes follow the face (lining reduction, taller face, tapered front)', () => {
    const w = (r, id) => r.pieces.find((pc) => pc.id === id);
    const OSA = BD.organiser.OSA;
    // Square-cornered end-panel pouch: 12 mm in from the outline all round.
    const a = run('pouch', Object.assign({ construction: 'endPanels', W: 254, H: 230 }, KIT)).r;
    assert.near(w(a, 'org-stretch').w, 254 - 24 + 2 * OSA, 0.01);
    // Lined: the lining is 3 mm smaller, so is the organiser.
    const b = run('pouch', Object.assign({ construction: 'endPanels', W: 254, H: 230, seamFinish: 'lined' }, KIT)).r;
    assert.near(w(b, 'org-stretch').w, 254 - 3 - 24 + 2 * OSA, 0.01);
    // A wider face gives wider pockets and wings no narrower; a taller one a taller zip pocket.
    const c = run('pouch', Object.assign({ construction: 'endPanels', W: 330, H: 300 }, KIT)).r;
    assert.ok(w(c, 'org-zip').w > w(a, 'org-zip').w && w(c, 'org-zip').h > w(a, 'org-zip').h);
    assert.ok(w(c, 'org-wing').w >= w(a, 'org-wing').w);
    // Tapered tote: front and back faces differ, so each has its own set.
    const d = run('tote', Object.assign({ construction: 'wrapGusset', frontInset: 25 }, KIT)).r;
    assert.ok(w(d, 'org-stretch-1').w > w(d, 'org-stretch-2').w, 'front face is narrower');
    assert.ok(/back face/.test(w(d, 'org-stretch-1').name) && /front face/.test(w(d, 'org-stretch-2').name));
    // More small pockets: more stitch lines.
    const e = run('sling', { organiser: true, orgCells: 6 }).r;
    assert.equal(w(e, 'org-mcells').marks.filter((m) => m.style === 'place').length, 5);
  });

  test('organiser: fabric roles (mesh, lining or shell, contrast) and the Fabric step', () => {
    const lined = run('pouch', Object.assign({ seamFinish: 'lined', H: 230 }, KIT)), raw = run('pouch', Object.assign({ seamFinish: 'raw', H: 230 }, KIT));
    const mat = (r, id) => r.pieces.find((pc) => pc.id === id).material;
    assert.equal(mat(lined.r, 'org-wing'), 'lining'); assert.equal(mat(raw.r, 'org-wing'), 'shell');
    assert.equal(mat(run('pouch', Object.assign({ seamFinish: 'lined', H: 230, orgFabric: 'contrast' }, KIT)).r, 'org-wing'), 'contrast');
    assert.equal(mat(run('pouch', Object.assign({ seamFinish: 'lined', H: 230, orgFabric: 'shell' }, KIT)).r, 'org-wing'), 'shell');
    assert.ok(lined.r.fabrics.stretchMesh && lined.r.layouts.stretchMesh, 'mesh gets its own fabric and layout');
    assert.ok(BD.bagFabrics.uses(lined.p, 'stretchMesh') && !BD.bagFabrics.uses(run('pouch', {}).p, 'stretchMesh'), 'the mesh menu shows when it is used');
    assert.ok(BD.bagFabrics.referenced(lined.p).includes('stretchMesh'));
    assert.ok(BD.bagFabrics.uses(run('pouch', Object.assign({ orgFabric: 'contrast', H: 230 }, KIT)).p, 'contrast'));
    // Only the zip pocket: no mesh at all.
    const noMesh = run('pouch', Object.assign({ H: 230 }, KIT, { orgStretch: false }));
    assert.ok(!BD.bagFabrics.uses(noMesh.p, 'stretchMesh') && !noMesh.r.fabrics.stretchMesh);
  });

  test('organiser: wing pleat, drill marks and paper guides ride the existing settings', () => {
    const o = Object.assign({ construction: 'wrapGusset', seamFinish: 'lined', H: 230 }, KIT);
    const on = run('pouch', Object.assign({ drillMarks: true, paperGuides: true }, o)), off = run('pouch', o);
    const wing = on.r.pieces.find((pc) => pc.id === 'org-wing');
    assert.ok(wing.marks.some((m) => m.type === 'pleat') && wing.marks.some((m) => m.style === 'fold'), 'wing: pleat + fold');
    const face = on.r.pieces.find((pc) => pc.id === 'L-face'), faceOff = off.r.pieces.find((pc) => pc.id === 'L-face');
    assert.ok(face.marks.filter((m) => m.type === 'drill').length > 8, 'drill marks at pen loop, pocket and wing corners');
    assert.equal(faceOff.marks.filter((m) => m.type === 'drill').length, 0, 'drill marks follow the setting');
    assert.ok(faceOff.marks.some((m) => m.label === 'zip pocket'), 'placement marks always show');
    const guides = BD.output.guides(on.r, on.p).map((g) => g.name);
    assert.ok(guides.includes('Zipper guide — organiser pocket'), guides.join());
    assert.equal(BD.output.guides(off.r, off.p).length, 0);
  });

  test('organiser: a face too small says what it left out and still drafts', () => {
    // The default pouch's 5 in face has no room for the slip pocket.
    const a = run('pouch', KIT);
    assert.ok(!a.r.error && a.r.warnings.some((w) => /slip pocket left out of the front face and back face/.test(w)), a.r.warnings.join(' | '));
    assert.ok(a.r.pieces.some((pc) => pc.id === 'org-zip') && !a.r.pieces.some((pc) => pc.id === 'org-slip'));
    assert.equal(a.r.warnings.filter((w) => /slip pocket/.test(w)).length, 1, 'said once for both faces');
    assert.ok(a.r.checks.every((c) => c.ok));
    // A 3 in face keeps the pen loop and drops the rest.
    const b = run('pouch', Object.assign({ H: 3 * IN }, KIT));
    assert.ok(!b.r.error && b.r.warnings.some((w) => /wings and zip pocket left out/.test(w)));
    assert.ok(!b.r.pieces.some((pc) => /^org-(wing|zip)/.test(pc.id)));
    // Tiny: nothing fits.
    const c = run('pouch', Object.assign({ H: 30, W: 60, D: 30 }, KIT));
    assert.ok(!c.r.error && c.r.warnings.some((w) => /too small for the interior organiser/.test(w)) && orgPieces(c.r).length === 0);
  });

  test('organiser: setting section sits on the Hardware & pockets step, off for the roll-top', () => {
    const sec = BD.schema.SECTIONS.find((s) => s.title === 'Interior organiser');
    assert.equal(sec.group, 'hardware');
    assert.ok(sec.show(run('pouch', {}).p) && sec.show(run('sling', {}).p) && !sec.show(run('rolltop', {}).p));
    assert.equal(sec.summary(run('pouch', {}).p), 'Off');
    assert.equal(sec.summary(run('pouch', KIT).p), 'stretch pocket, wings + zip pocket, slip pocket, pen loop');
    assert.equal(sec.summary(run('sling', { organiser: true }).p), 'mesh zip pocket');
    // Each style starts with its own parts: switching type resets them.
    assert.equal(BD.schema.PRESETS.sling.orgZip, 'mesh'); assert.equal(BD.schema.PRESETS.pouch.orgZip, 'wings');
    const shown = (p) => sec.fields.filter((f) => !f.show || f.show(p)).map((f) => f.key);
    assert.equal(shown(run('pouch', {}).p).join(), 'organiser');
    assert.ok(shown(run('pouch', KIT).p).includes('orgSlipFuse') && !shown(run('pouch', KIT).p).includes('orgCells'));
    assert.ok(shown(run('sling', { organiser: true }).p).includes('orgCells'));
  });

  test('organiser: the PDF and the piece inspector take the new pieces', async () => {
    const { p, r } = run('pouch', Object.assign({ seamFinish: 'lined', H: 230, drillMarks: true, paperGuides: true }, KIT), 'in');
    const buf = Buffer.from(await BD.pdfExport(r, p).arrayBuffer()).toString('latin1');
    assert.ok(buf.startsWith('%PDF-1.4') && buf.trimEnd().endsWith('%%EOF'));
    const facts = BD.inspect.facts(r.pieces.find((pc) => pc.id === 'org-wing'), r);
    assert.equal(facts.cut, '4'); assert.ok(/Lining/.test(facts.fabric), facts.fabric);
    assert.ok(BD.inspect.fields(p).some((fd) => fd.key === 'orgStretch'), 'the probe tries the organiser settings');
  });
};
