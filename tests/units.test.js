// KEV-399: BD.engine.compute(p) is pure with respect to units. Messages,
// warnings and specs take their units from p.units, never from BD.state
// (the app's current design), so a test alone or the agent API drafts the
// same text the app does.
const IN = 25.4;

module.exports = ({ load, test, assert }) => {
  const BD = load();
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const bag = (style, o) => Object.assign(clone(BD.schema.DEFAULTS), BD.schema.PRESETS[style], { style }, o);
  const top = (garment, o) => {
    const p = clone(BD.schema.DEFAULTS);
    p.category = 'apparel';
    Object.assign(p.ap, { garment }, o);
    p.ap.profile = BD.apparel.measure.blank('mens');
    return p;
  };
  // Every engine string a sewist reads.
  const text = (r) => [].concat(r.warnings, r.specs.map((s) => s.join(': ')),
    r.hardware.map((h) => `${h.item} | ${h.note || ''}`), r.checks.map((c) => c.message)).join('\n');
  // Draft with no current design at all, as the agent API or a lone test does.
  function draft(p, units) {
    delete BD.state;
    const r = BD.engine.compute(Object.assign(clone(p), { units }));
    assert.ok(!r.error, `${units}: ${r.error}`);
    assert.ok(!('state' in BD), 'the engine set BD.state');
    return r;
  }
  const designs = () => Object.keys(BD.schema.PRESETS).map((s) => [s, bag(s)])
    .concat([['pouch (split, pocket above the seam, loops)', bag('pouch', { construction: 'wrapGusset', H: 8 * IN, faceSplit: 'block', splitAt: 50,
      pockets: [{ type: 'slip', panel: 'front', w: 100, h: 60, offset: 10 }], loopCount: 2 })],
    ['jersey (full zip)', top('jersey', { zip: 'full' })], ['vest', top('vest')], ['thermal', top('thermal')]]);

  test('units: every bag style and top drafts with BD.state deleted, in mm and in inches', () => {
    for (const [name, p] of designs()) {
      const mm = text(draft(p, 'mm')), inch = text(draft(p, 'in'));
      assert.ok(/\d(\.\d)? mm\b/.test(mm), `${name} mm: no lengths in mm\n${mm}`);
      assert.ok(!/\d"/.test(mm), `${name} mm: an inch length leaked in\n${mm}`);
      assert.ok(/\d"/.test(inch), `${name} in: no lengths in inches\n${inch}`);
      assert.ok(mm !== inch, `${name}: units change nothing`);
    }
  });

  test('units: BD.state no longer steers the engine; a missing p.units means inches (the app default)', () => {
    for (const [name, p] of designs()) {
      for (const units of ['mm', 'in']) {
        const alone = JSON.stringify(draft(p, units));
        BD.state = Object.assign(clone(p), { units: units === 'mm' ? 'in' : 'mm' });
        const r = BD.engine.compute(Object.assign(clone(p), { units }));
        assert.equal(JSON.stringify(r), alone, `${name} ${units}: BD.state changed the draft`);
      }
      const none = clone(p); delete none.units; delete BD.state;
      assert.equal(text(BD.engine.compute(none)), text(draft(p, 'in')), `${name}: no units should read as inches`);
    }
    delete BD.state;
  });

  test('units: warnings, hardware and seam-check messages use the design\'s units', () => {
    const p = designs()[Object.keys(BD.schema.PRESETS).length][1];
    const warn = (r) => r.warnings.find((w) => /^Pocket 1 starts above/.test(w));
    assert.ok(/at least \d+(\.\d)? mm\.$/.test(warn(draft(p, 'mm'))), warn(draft(p, 'mm')));
    assert.ok(/at least [\d /]+"\.$/.test(warn(draft(p, 'in'))), warn(draft(p, 'in')));
    const loops = (r) => r.hardware.find((h) => /loop tabs/.test(h.item)).item;
    assert.equal(loops(draft(p, 'mm')), `Webbing ${BD.units.fmt(p.webWidth, 'mm')} — loop tabs`);
    assert.equal(loops(draft(p, 'in')), `Webbing ${BD.units.fmt(p.webWidth, 'in')} — loop tabs`);
    assert.equal(draft(bag('pouch'), 'in').specs.find((s) => s[0] === 'Finished size')[1], '10" L × 4" D × 5" H');
    // Seam-check messages (they become warnings): sides an inch apart.
    const msg = (units) => BD.apparel.checks.run([{ name: 'Side', a: 100, b: 100 + IN }], units)[0].message;
    assert.equal(msg('mm'), 'Side: 125.4 mm vs 100 mm — difference 25.4 mm. Adjust the curve or ease.');
    assert.equal(msg('in'), 'Side: 4 15/16" vs 3 15/16" — difference 1". Adjust the curve or ease.');
  });
};
