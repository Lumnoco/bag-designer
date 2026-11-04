// Design steps: every sidebar section lands on a step of its family's rail,
// and every step has something to show, for each bag style and garment.
const clone = (o) => JSON.parse(JSON.stringify(o));

module.exports = ({ load, test, assert }) => {
  const BD = load();
  const S = BD.schema;
  const val = (fn, p) => (typeof fn === 'function' ? fn(p) : fn);
  // Same rule as BD.ui: a section shows when its family matches and its show() passes.
  const shown = (x, p) => (!x.cat || x.cat === p.category) && (!x.show || x.show(p));

  const bag = (style, o) => Object.assign(clone(S.DEFAULTS), S.PRESETS[style], { style }, o);
  const top = (garment) => { const p = clone(S.DEFAULTS); p.category = 'apparel'; p.ap.garment = garment; return p; };
  const CASES = [
    ['pouch', bag('pouch')], ['tote', bag('tote')], ['tote, lined', bag('tote', { seamFinish: 'lined' })],
    ['rolltop', bag('rolltop')], ['sling', bag('sling')], ['sling, plain', bag('sling', { frontInset: 0, backPocket: false, strapPadLength: 0, gearLoops: 0 })], ['jersey', top('jersey')], ['vest', top('vest')], ['thermal', top('thermal')]
  ];

  test('bag and top steps follow the spec order', () => {
    assert.equal(S.GROUPS.bags.map((g) => g[1]).join(', '), 'Type, Size, Closure, Hardware & pockets, Seams');
    assert.equal(S.GROUPS.apparel.map((g) => g[1]).join(', '), 'Garment, Body, Fit & fabric, Details, Style lines, Seams');
  });

  for (const [name, p] of CASES) {
    test(`steps: ${name} puts every section on a step and fills every step`, () => {
      const steps = S.GROUPS[p.category].map((g) => g[0]);
      const secs = S.SECTIONS.filter((s) => !['make', 'layout'].includes(s.place || '') && shown(s, p));
      for (const s of secs) assert.ok(steps.includes(val(s.group, p)), `${s.title} has no step (${val(s.group, p)})`);
      for (const id of steps) assert.ok(secs.some((s) => !s.place && val(s.group, p) === id), `step ${id} is empty`);
      // Summaries feed the rail; they must not throw and should say something.
      for (const s of secs.filter((x) => x.summary)) assert.ok(String(s.summary(p, (mm) => mm.toFixed(0))).length > 0, `${s.title} summary`);
    });
  }
};
