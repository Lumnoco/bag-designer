// Curve handles on bag pieces (KEV-386): a wrap gusset's width stations and a
// face's corners, dragged on the pattern and stored as offsets in
// design.bagHandles (BD.bagEdits). Every edit re-solves the gusset to the
// faces, so the seam checks pass, with tapers, clamshells, split fronts and lining.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const G = BD.geom;

  function run(style, o, edits) {
    const p = Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS[style], { style }, o);
    if (edits) p.bagHandles = Object.fromEntries(Object.entries(edits).map(([k, v]) => [k, { dx: 0, dy: v }]));
    BD.state = Object.assign(p, { units: 'mm' });
    const r = BD.engine.compute(p);
    return { p, r, pc: (id) => r.pieces.find((x) => x.id === id), tag: `${style} ${JSON.stringify(o)} ${JSON.stringify(edits || {})}` };
  }
  const allOk = ({ r, tag }) => {
    assert.ok(!r.error, `${tag}: ${r.error}`);
    const bad = r.checks.filter((c) => !c.ok);
    assert.ok(!bad.length, `${tag}: ${bad.map((c) => c.message).join(' | ')}`);
  };
  const handles = (r) => r.pieces.flatMap((pc) => (pc.handles || []).map((h) => Object.assign({ piece: pc.id }, h)));

  const CASES = [
    ['pouch', { construction: 'wrapGusset' }],
    ['pouch', { construction: 'wrapGusset', frontInset: 12, gussetTop: 60, seamFinish: 'lined' }],
    ['pouch', { construction: 'wrapGusset', zipDrop: 30 }],
    ['pouch', { construction: 'wrapGusset', clamshell: true, cornerRadius: 20 }],
    ['pouch', { construction: 'wrapGusset', clamshell: true, frontInset: 10, gussetTop: 50, gussetBase: 90, seamFinish: 'lined' }],
    ['pouch', { construction: 'wrapGusset', faceSplit: 'block', splitAngle: 10, seamFinish: 'lined' }],
    ['pouch', { construction: 'wrapGusset', faceSplit: 'shoulder', clamshell: true, frontInset: 8, seamFinish: 'lined' }],
    ['sling', {}],
    ['sling', { clamshell: true, seamFinish: 'lined' }],
    ['sling', { faceSplit: 'shoulder', frontInset: 0, gussetTop: 0 }],
    ['tote', { construction: 'wrapGusset' }],
    ['tote', { construction: 'wrapGusset', frontInset: 15, seamFinish: 'lined', faceSplit: 'block' }]
  ];
  const EDITS = [
    { 'gusset.side': 20 }, { 'gusset.base': -25, 'gusset.top': 12 },
    { 'corner.top': 12 }, { 'corner.base': -10 }, { 'corner.top': -8, 'corner.base': 25, 'gusset.side': -15 }
  ];

  test('baghandles: no edits drafts exactly as before; an empty edit list too', () => {
    for (const [style, o] of CASES) {
      const a = run(style, o), b = run(style, o, {});
      const key = (r) => JSON.stringify(r.pieces.map((x) => [x.id, x.qty, x.finished, x.notches]));
      assert.equal(key(b.r), key(a.r), a.tag);
      assert.ok(handles(a.r).every((h) => !h.edited), `${a.tag}: nothing edited`);
    }
  });

  test('baghandles: wrap-gusset pieces get width and corner handles; the lining none', () => {
    const want = {
      'pouch {"construction":"wrapGusset"}': { face: ['corner.top', 'corner.base'], gusset: ['gusset.top', 'gusset.side', 'gusset.base'] },
      'pouch {"construction":"wrapGusset","clamshell":true,"cornerRadius":20}': { face: ['corner.top', 'corner.base'], gusset: ['gusset.base'], zstrip: ['gusset.top', 'gusset.side'] },
      'sling {"clamshell":true,"seamFinish":"lined"}': { face: ['corner.top', 'corner.base'], front: ['corner.top', 'corner.base'], zstripF: ['gusset.top', 'gusset.side'], zstripB: ['gusset.top', 'gusset.side'], gusset: ['gusset.base'] },
      'tote {"construction":"wrapGusset"}': { face: ['corner.base'], gusset: ['gusset.top', 'gusset.side', 'gusset.base'] }
    };
    for (const [style, o] of CASES) {
      const { r, tag } = run(style, o);
      const w = want[`${style} ${JSON.stringify(o)}`];
      const got = {};
      handles(r).forEach((h) => { (got[h.piece] = got[h.piece] || new Set()).add(h.key); });
      if (w) Object.entries(w).forEach(([id, keys]) => assert.equal([...(got[id] || [])].sort().join(), keys.slice().sort().join(), `${tag}: ${id}`));
      assert.ok(!Object.keys(got).some((id) => /^L-/.test(id)), `${tag}: lining pieces have no handles`);
      // Every handle sits on its piece's stitch line.
      r.pieces.forEach((pc) => (pc.handles || []).forEach((h) => {
        const d = G.nearestEdge(pc.finished, h.x, h.y);
        assert.ok(Math.hypot(d.x - h.x, d.y - h.y) < 1.5, `${tag}: ${pc.id} ${h.id} is ${Math.hypot(d.x - h.x, d.y - h.y).toFixed(2)} mm off the stitch line`);
      }));
    }
    // Front A / Front B each carry the corners on their part of the face.
    const sp = run('pouch', { construction: 'wrapGusset', faceSplit: 'shoulder' });
    assert.equal(sp.pc('frontA').handles.map((h) => h.key).join(), 'corner.top,corner.top');
    assert.equal(sp.pc('frontB').handles.map((h) => h.key).join(), 'corner.base,corner.base');
  });

  test('baghandles: width and corner edits re-solve with every seam check passing (equal, tapered, clamshell, split, lining)', () => {
    for (const [style, o] of CASES) for (const e of EDITS) allOk(run(style, o, e));
  });

  test('baghandles: a width edit changes the gusset there, and its length still matches the faces', () => {
    const a = run('pouch', { construction: 'wrapGusset' }), b = run('pouch', { construction: 'wrapGusset' }, { 'gusset.base': 30 });
    allOk(b);
    const mid = (x) => x.pc('gusset').finH;
    assert.near(mid(b) - mid(a), 30, 0.5, 'the gusset is 30 mm wider at the base');
    const e = (x, k) => BD.parts.edgeLength(x.pc('gusset'), k);
    assert.near(e(b, 'top'), e(a, 'top'), 0.5, 'its edge still meets the face');
    assert.ok(b.r.specs.some(([k, v]) => k === 'Gusset width' && /at the base/.test(v)), 'spec lists the widths');
    // The 3D form follows: its widths are the edited ones.
    const w = (r) => BD.gusset.profile(r.mockup.wrap.widths)(0.5);
    assert.near(w(b.r) - w(a.r), 30, 1e-6, '3D gusset width at the base');
    const mesh = BD.model3d.build(b.r);
    assert.ok(mesh && mesh.tris && mesh.tris.length, '3D mesh builds');
  });

  test('baghandles: a corner edit changes both corners of that pair, front, gusset and split all following', () => {
    const o = { construction: 'wrapGusset', frontInset: 6, faceSplit: 'block' };
    const a = run('pouch', o), b = run('pouch', o, { 'corner.base': 20 });
    allOk(b);
    const len = (pc) => G.perimeter(pc.finished);
    assert.ok(len(b.pc('face')) < len(a.pc('face')) - 5, 'a rounder base shortens the face');
    const h = (y) => y.pc('face').handles.filter((x) => x.key === 'corner.base');
    assert.equal(h(b).length, 2, 'left and right dots');
    assert.near(h(b)[0].value, h(a)[0].value + 20, 1e-9, 'radius + 20');
    // Mirrored left/right: the face stays symmetric about its centre line.
    const bb = G.bbox(b.pc('face').finished), cx = bb.x + bb.w / 2;
    b.pc('face').finished.forEach((q) => {
      const m = G.nearestEdge(b.pc('face').finished, 2 * cx - q.x, q.y);
      assert.ok(Math.hypot(m.x - (2 * cx - q.x), m.y - q.y) < 0.2, 'symmetric');
    });
    // Tote: only the base corners round (its top is open and square).
    const t = run('tote', { construction: 'wrapGusset' }, { 'corner.base': 15 });
    allOk(t);
    assert.ok(t.pc('face').handles.every((x) => x.key !== 'corner.top'));
  });

  test('baghandles: dragging a dot moves it with the pointer along its line (the J the browser inverts)', () => {
    const { r } = run('pouch', { construction: 'wrapGusset', frontInset: 10 });
    for (const h of handles(r)) {
      // BD.handles: offset = J⁻¹ · pointer move, then only dy kept (the tangent).
      const [a, b, c, d] = h.J, det = a * d - b * c, D = { x: 3 * h.J[1], y: 3 * h.J[3] };
      const dy = (-c * D.x + a * D.y) / det;
      assert.near(dy, 3, 1e-9, `${h.id}: a move along its line is that much edit`);
      const P = { x: -h.J[3], y: h.J[1] };   // square to the line: no edit
      assert.near((-c * P.x + a * P.y) / det, 0, 1e-9, `${h.id}: a move across its line does nothing`);
      assert.ok(h.range[0] < 0 && h.range[1] > 0, `${h.id}: room to drag both ways`);
    }
    // A width dot moves with the edge it sits on: the edit moves it half as far as the width changes, outward.
    const g0 = handles(r).find((h) => h.id === 'gusset.base.4');
    const r2 = run('pouch', { construction: 'wrapGusset', frontInset: 10 }, { 'gusset.base': 10 }).r;
    const g1 = handles(r2).find((h) => h.id === 'gusset.base.4');
    const moved = { x: g1.x - g0.x, y: g1.y - g0.y };
    assert.near(Math.hypot(g0.J[1], g0.J[3]), 0.5, 1e-9, 'half the width change');
    assert.ok(moved.x * g0.J[1] + moved.y * g0.J[3] > 0, 'outward');
  });

  test('baghandles: edits are held to their limits with a warning, and the bag still sews', () => {
    for (const [style, o] of CASES) {
      const x = run(style, o, { 'corner.top': 999, 'corner.base': 999, 'gusset.side': -999, 'gusset.top': 999 });
      assert.ok(x.r.warnings.some((w) => /is held to/.test(w)), `${x.tag}: warns`);
      const y = run(style, o, { 'corner.top': -999, 'corner.base': -999, 'gusset.base': -999 });
      allOk(y);
      assert.ok(y.r.warnings.some((w) => /Bottom corner radius is held to 0/.test(w)), `${y.tag}: square corners at the limit`);
    }
    // At each handle's own range ends, all seams still check out.
    for (const [style, o] of CASES.slice(0, 8)) {
      const hs = new Map();
      handles(run(style, o).r).forEach((h) => hs.set(h.key, h.range));
      for (const end of [0, 1]) allOk(run(style, o, Object.fromEntries([...hs].map(([k, rg]) => [k, rg[end]]))));
    }
  });

  test('baghandles: the piece inspector lists the edits', () => {
    const { r, pc } = run('pouch', { construction: 'wrapGusset' }, { 'gusset.side': 12, 'corner.top': -5 });
    const fg = BD.inspect.facts(pc('gusset'), r), ff = BD.inspect.facts(pc('face'), r);
    assert.equal(fg.bagEdits.count, 3);
    assert.equal(JSON.stringify(fg.bagEdits.list.map((e) => [e.key, e.dy])), '[["gusset.side",12]]');
    assert.equal(JSON.stringify(ff.bagEdits.list.map((e) => [e.key, e.dy])), '[["corner.top",-5]]');
    assert.ok(!fg.curves, 'not listed as apparel curves');
    assert.equal(JSON.stringify(BD.bagEdits.list(r.p).map((e) => e.key)), '["gusset.side","corner.top"]');
  });

  test('baghandles: the agent check accepts bagHandles and fits reads the edited inside', () => {
    const p = Object.assign(BD.agent.create('pouch'), { construction: 'wrapGusset' });
    const before = BD.agent.fits(p, [{ name: 'phone', L: 163, W: 78, H: 9 }]);
    p.bagHandles = { 'gusset.side': { dx: 0, dy: -40 } };
    const c = BD.agent.check(p);
    assert.ok(!c.warnings.some((w) => /bagHandles/.test(w.field || '')), 'not a misspelt setting');
    assert.ok(!c.errors.length, JSON.stringify(c.errors));
    const after = BD.agent.fits(p, [{ name: 'phone', L: 163, W: 78, H: 9 }]);
    assert.ok(JSON.stringify(after) !== JSON.stringify(before), 'a narrower side changes the inside');
  });
};
