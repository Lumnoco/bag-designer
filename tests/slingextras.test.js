// Sling extras (KEV-402): quick-swap strap clips and an expansion zip. Both default off.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const run = (o) => {
    const p = Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS.sling, { style: 'sling', units: 'mm' }, o);
    BD.state = p;
    return { p, r: BD.engine.compute(p) };
  };
  const hw = (r, re) => r.hardware.filter((h) => re.test(h.item));

  test('sling extras: off by default, pieces unchanged', () => {
    const { r } = run({});
    assert.ok(!r.pieces.some((x) => /^expand/.test(x.id)), 'no expansion pieces');
    assert.ok(hw(r, /Side-release buckle/).length === 1 && hw(r, /Swivel snap hook|D-ring/).length === 0, 'buckle strap');
    assert.ok(!r.specs.some(([k]) => /Expansion|expanded/.test(k)), 'no expansion specs');
  });

  test('sling extras: quick-swap clips replace the buckle with D-ring tabs and snap hooks', () => {
    for (const o of [{}, { clamshell: true }, { seamFinish: 'lined' }]) {
      const { r } = run(Object.assign({ quickSwap: true, drillMarks: true }, o));
      const tag = JSON.stringify(o);
      assert.equal(hw(r, /Swivel snap hook/)[0].qty, 2, tag + ': two snap hooks');
      assert.equal(hw(r, /^D-ring /)[0].qty, 2, tag + ': two D-rings');
      assert.equal(hw(r, /D-ring tab/)[0].qty, 2, tag + ': two tab webbings');
      assert.equal(hw(r, /Side-release buckle|buckle tab/).length, 0, tag + ': no buckle');
      const face = r.pieces.find((x) => x.id === 'face');
      assert.equal(face.marks.filter((m) => m.type === 'path' && m.label === 'D-ring tab').length, 2, tag + ': two tab marks');
      assert.ok(r.checks.every((c) => c.ok), tag + ': ' + r.checks.filter((c) => !c.ok).map((c) => c.message).join(' | '));
    }
    const { r } = run({ quickSwap: true }), text = JSON.stringify(BD.sewing.steps(r).steps);
    assert.ok(/D-ring/.test(text) && !/buckle\\'s male/.test(text), 'steps talk about the D-rings, not the buckle');
    assert.ok(/strap tabs are caught here/.test(text), 'back-seam tip still names the strap tabs');
  });

  test('sling extras: expansion zip adds two band halves, a zip, valid seams and more volume', () => {
    for (const o of [{}, { frontInset: 0 }, { clamshell: true }, { seamFinish: 'raw' }, { seamFinish: 'lined' }, { quickSwap: true }]) {
      const base = run(o).r, { r } = run(Object.assign({ expandZip: true, expandDepth: 40 }, o)), tag = JSON.stringify(o);
      assert.ok(r.pieces.find((x) => x.id === 'expandA') && r.pieces.find((x) => x.id === 'expandB'), tag + ': band halves');
      assert.equal(hw(r, /coil zipper — expansion/).length, 1, tag + ': expansion zipper');
      assert.ok(r.seams.some((s) => s.name === 'Expansion zip') && !r.seams.some((s) => /^Back face to gusset/.test(s.name)), tag + ': seams rerouted');
      assert.ok(r.checks.every((c) => c.ok), tag + ': ' + r.checks.filter((c) => !c.ok).map((c) => c.message).join(' | '));
      const lit = (x, k) => Number(x.specs.find(([n]) => n === k)[1].split(' ')[0]);
      assert.ok(lit(r, 'Volume expanded (approx.)') > lit(r, 'Volume (approx.)') * 1.2, tag + ': opens up to more volume');
      assert.equal(lit(r, 'Volume (approx.)'), lit(base, 'Volume (approx.)'), tag + ': closed volume unchanged');
    }
  });
};
