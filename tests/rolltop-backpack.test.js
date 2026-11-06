// Roll-top backpack carry (KEV-406): shoulder straps, haul loop, back pad, sternum strap. Default off.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const run = (o) => {
    const p = Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS.rolltop, { style: 'rolltop', units: 'mm', baseShape: 'rect', baseL: 305, baseWd: 178, H: 356, cornerRadius: 38, carry: 'backpack' }, o);
    BD.state = p;
    return { p, r: BD.engine.compute(p) };
  };
  const hw = (r, re) => r.hardware.filter((h) => re.test(h.item));
  const bad = (r) => r.checks.filter((c) => !c.ok).map((c) => c.message).join(' | ');
  const marks = (r, label) => r.pieces.flatMap((pc) => pc.marks.filter((m) => m.label === label));

  test('rolltop backpack: carry defaults to none and leaves pieces unchanged', () => {
    assert.equal(BD.schema.DEFAULTS.carry, 'none');
    const { r } = run({ carry: 'none' });
    assert.ok(!hw(r, /shoulder strap|ladder-lock/i).length && !r.pieces.some((x) => /^(back|strap)/.test(x.id)), 'no backpack parts');
    assert.ok(!r.warnings.some((w) => /Backpack/.test(w)), 'no backpack warning');
  });

  test('rolltop backpack: rect and boxed bases get straps, tabs, loop, pad and valid seams', () => {
    for (const o of [{}, { baseShape: 'boxedCorners' }, { baseShape: 'boxedCorners', bottomFold: true }, { seamFinish: 'lined' }, { seamFinish: 'raw' }, { packSternum: true, packStrapWidth: 25.4 }]) {
      const { r } = run(o), tag = JSON.stringify(o);
      assert.equal(hw(r, /shoulder strap$/)[0].qty, 2, tag + ': two straps');
      assert.equal(hw(r, /Ladder-lock/)[0].qty, 2, tag + ': two ladder-locks');
      assert.equal(hw(r, /bottom tab/)[0].qty, 2, tag + ': two bottom tabs');
      assert.ok(hw(r, /haul loop/).length === 1, tag + ': haul loop');
      assert.equal(marks(r, 'strap anchor (top)').length, 2, tag + ': two top anchor marks');
      assert.equal(r.pieces.filter((x) => /^L-/.test(x.id)).some((x) => /strap|backpanel/.test(x.id)), false, tag + ': lining has no straps');
      assert.ok(hw(r, /shoulder strap$/)[0].guide && hw(r, /bottom tab/)[0].guide, tag + ': paper guides');
      assert.ok(r.checks.every((c) => c.ok), tag + ': ' + bad(r));
      assert.equal(!!hw(r, /sternum strap/).length, !!o.packSternum, tag + ': sternum only when asked');
    }
  });

  test('rolltop backpack: the back is its own piece, padded or plain straps follow width', () => {
    const b = run({ baseShape: 'boxedCorners' }).r;
    assert.ok(b.pieces.find((x) => x.id === 'back') && b.pieces.find((x) => x.id === 'panel').qty === 1, 'boxed: front and back pieces');
    const padded = run({}).r, plain = run({ packStrapWidth: 25.4 }).r, nopad = run({ packBackPad: false }).r;
    assert.ok(padded.pieces.find((x) => x.id === 'strappad').qty === 4 && padded.pieces.find((x) => x.id === 'backfoam'), 'padded straps and back pad');
    assert.ok(!plain.pieces.some((x) => x.id === 'strappad'), 'webbing-width straps are not padded');
    assert.ok(!nopad.pieces.some((x) => x.id === 'backpanel'), 'back pad off');
  });

  test('rolltop backpack: only on a roll-top buckle closure with a rect or boxed base', () => {
    assert.ok(BD.designs.rolltop.backpack(run({}).p));
    for (const o of [{ baseShape: 'round' }, { baseShape: 'oval' }, { closure: 'drawcord' }]) {
      const { p, r } = run(o);
      assert.ok(!BD.designs.rolltop.backpack(p) && !hw(r, /shoulder strap/).length, JSON.stringify(o) + ': no straps');
      assert.ok(r.warnings.some((w) => /Backpack carry needs/.test(w)) && BD.know.warnings(p).some((w) => w.field === 'carry'), JSON.stringify(o) + ': says why');
    }
    const sec = BD.schema.SECTIONS.find((s) => s.title === 'Backpack carry');
    assert.ok(sec.show(run({}).p) && !sec.show(run({ baseShape: 'round' }).p), 'section shows with the closure and base');
  });

  test('rolltop backpack: warnings for anchors near the roll, spacing, strap length; layers at the base seam', () => {
    const w = (o, field) => BD.know.warnings(run(o).p).filter((x) => x.field === field);
    assert.ok(w({ packAnchorDrop: 20 }, 'packAnchorDrop').length, 'anchors too close to the roll');
    assert.ok(!w({}, 'packAnchorDrop').length, 'default is fine');
    assert.ok(w({ packAnchorSpacing: 400 }, 'packAnchorSpacing').length, 'spacing wider than the back');
    assert.ok(w({ packStrapLength: 500 }, 'packStrapLength').length, 'strap too short');
    const st = (o) => BD.know.stacks(run(o).p).map((x) => x.where).join('|');
    assert.ok(/bottom strap tabs/.test(st({})), 'rect: layers counted at the base seam');
    assert.ok(!/bottom strap tabs/.test(st({ baseShape: 'boxedCorners' })), 'boxed: tabs box-stitched, not in a seam');
    assert.ok(!/bottom strap tabs/.test(st({ carry: 'none' })), 'off: nothing');
  });

  test('rolltop backpack: starting point, size-for, spec sheet label and 3D', () => {
    const start = BD.know.starts().find((x) => x.id === 'rolltopBackpack');
    assert.ok(start && start.settings.carry === 'backpack', 'start listed');
    const p = BD.agent.design(Object.assign(BD.agent.create('rolltop'), start.settings, { units: 'mm' }));
    const vol = BD.agent.summary(p).volumeLitres;
    assert.ok(vol > 17 && vol < 24, 'about 20 L, got ' + vol);
    const sized = BD.agent.sizeFor(p, [{ name: 'tent', L: 450, W: 200, H: 200 }]);
    assert.ok(sized.design.baseL >= sized.design.packAnchorSpacing + sized.design.webWidth + 20, 'back wide enough for the anchors');
    assert.equal(sized.design.carry, 'backpack', 'carry kept');
    const { p: q, r } = run({});
    const m = BD.model3d.build(r, q);
    assert.ok(m && m.panels.some((pn) => pn.key === 'strap') && m.panels.some((pn) => pn.key === 'haul'), '3D has straps and haul loop');
    assert.ok(m.panels.some((pn) => pn.key === 'padding') && m.panels.some((pn) => pn.key === 'strapPad'), '3D has padding');
    const o = run({ carry: 'none' }), off = BD.model3d.build(o.r, o.p);
    assert.ok(!off.panels.some((pn) => pn.key === 'strap'), 'no straps when off');
    const steps = JSON.stringify(BD.sewing.steps(r).steps);
    assert.ok(/straps and back panel/i.test(steps) && /ladder-lock/.test(steps), 'sewing steps cover the straps');
  });
};
