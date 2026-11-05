// Design know-how (KEV-390, BD.know through BD.agent): starting points by use,
// sizing for the contents, and design warnings beyond the seam maths.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const SEAM = path.join(__dirname, '..', 'tools', 'seam.js');
const IN = 25.4;

module.exports = ({ load, test, assert }) => {
  const BD = load();
  const A = BD.agent, K = BD.know;
  const pouch = (o) => Object.assign(A.create('pouch'), o || {});
  const shape = (c) => c.warnings.every((w) => 'field' in w && w.problem && w.fix);
  const warned = (c, field, re) => c.warnings.some((w) => w.field === field && (!re || re.test(w.problem)));
  const withLayers = (n, fn) => { BD.store.setMaker({ machine: { layers: n } }); try { fn(); } finally { BD.store.setMaker({ machine: { layers: 0 } }); } };

  test('know: every starting point, sized for its contents, checks clean', () => {
    const list = A.starts();
    for (const id of ['toiletry', 'cameraCube', 'techPouch', 'marketTote', 'stuffSack', 'sling']) assert.ok(list.some((s) => s.id === id), id);
    for (const s of list) {
      assert.ok(s.why && s.type && s.exampleItems.length, s.id);
      const bare = A.check(A.start(s.id));
      assert.ok(bare.ok && !bare.warnings.length, `${s.id} as it starts: ${JSON.stringify(bare.warnings)}`);
      const p = A.start(s.id, s.exampleItems);
      assert.equal(p.brief.start, s.id);
      assert.equal(p.brief.items.length, s.exampleItems.length);
      const c = A.check(p);
      assert.ok(c.ok && !c.warnings.length, `${s.id} with its items: ${JSON.stringify(c.warnings.concat(c.errors))}`);
      assert.ok(A.fits(p, s.exampleItems).items.every((x) => x.fits), `${s.id}: items fit`);
    }
    assert.ok(/Unknown starting point/.test((() => { try { A.start('hat'); } catch (e) { return e.message; } })()));
  });

  test('know: size-for gives an inside with room and the settings for it', () => {
    const items = [{ name: 'phone', L: 163, W: 78, H: 9 }, { name: 'charger', L: 60, W: 60, H: 30 }];
    const r = A.sizeFor(pouch({ units: 'mm' }), items);
    assert.ok(!r.error, r.error);
    assert.ok(r.items.every((x) => x.fits), JSON.stringify(r.items));
    assert.ok(r.insideNeeded.length >= 163 + K.ROOM.easy && r.insideNeeded.depth >= 30 + K.ROOM.easy, JSON.stringify(r.insideNeeded));
    for (const k of ['W', 'H', 'D']) assert.ok(r.settings[k] > 0 && Math.abs(r.settings[k] / 5 - Math.round(r.settings[k] / 5)) < 1e-6, `${k} rounds to 5 mm: ${r.settings[k]}`);
    assert.ok(r.inside.length >= r.insideNeeded.length && r.inside.height >= r.insideNeeded.height && r.inside.depth >= r.insideNeeded.depth);
    const snug = A.sizeFor(pouch(), items, { snug: 'snug' }), roomy = A.sizeFor(pouch(), items, { snug: 'roomy' });
    assert.ok(snug.design.W * snug.design.H * snug.design.D < roomy.design.W * roomy.design.H * roomy.design.D, 'roomy is bigger than snug');
    const one = A.sizeFor(pouch(), [{ name: 'camera', L: 130, W: 100, H: 90, snug: 'snug' }]);
    assert.ok(Math.abs(one.insideNeeded.length - 136) < 1e-6, 'per-item snug');
    // Constructions that take room: a lined wrap gusset still holds the items.
    const lined = A.sizeFor(pouch({ construction: 'wrapGusset', seamFinish: 'lined' }), items);
    assert.ok(lined.items.every((x) => x.fits) && !A.check(lined.design).warnings.length, JSON.stringify(A.check(lined.design).warnings));
    const roll = A.sizeFor(A.create('rolltop'), [[180, 180, 320]]);
    assert.ok(roll.settings.baseDiameter >= Math.hypot(180, 180) && roll.items[0].fits, JSON.stringify(roll.settings));
    assert.ok(A.sizeFor(pouch(), [[0, 1, 2]]).error && A.sizeFor(pouch(), []).error && A.sizeFor(pouch(), [[1, 2, 3]], { snug: 'tight' }).error);
    assert.ok(A.sizeFor(A.create('jersey'), [[1, 2, 3]]).error);
  });

  test('know: warns when the zipper opening is smaller than the biggest item', () => {
    // A rounded wrap gusset: the zipper runs only along the top's straight.
    const p = pouch({ construction: 'wrapGusset', W: 10 * IN, H: 8 * IN, D: 4 * IN, cornerRadius: 3 * IN, brief: { items: [{ name: 'tablet', L: 200, W: 120, H: 30 }] } });
    assert.ok(A.fits(p, p.brief.items).items[0].fits, 'it fits inside');
    const c = A.check(p);
    assert.ok(shape(c) && warned(c, 'W', /zipper opening .* smaller than tablet/), JSON.stringify(c.warnings));
    assert.ok(!warned(A.check(Object.assign(A.design(p), { clamshell: true })), 'W'), 'a clamshell opens flat');
    assert.ok(!warned(A.check(Object.assign(A.design(p), { zipDrop: 3 * IN })), 'W'), 'a zipper down the sides opens wider');
    // Too thin an opening: the item goes in on its narrow side.
    const thin = A.check(pouch({ W: 12 * IN, H: 10 * IN, D: 1.5 * IN, brief: { items: [{ name: 'box', L: 100, W: 90, H: 30 }] } }));
    assert.ok(!thin.warnings.length, 'end on, it passes');
    const small = A.check(pouch({ W: 4 * IN, brief: { items: [{ name: 'brick', L: 150, W: 50, H: 40 }] } }));
    assert.ok(small.warnings.some((w) => ['W', 'H', 'D'].includes(w.field) && /brick doesn't fit inside/.test(w.problem)), 'an item that does not fit inside is named too');
  });

  test('know: warns when a handle drop will not go over a shoulder', () => {
    const tote = (o) => Object.assign(A.create('tote'), o);
    const c = A.check(tote({ handleLength: 14 * IN, brief: { shoulder: true } }));
    assert.ok(shape(c) && warned(c, 'handleLength', /over a shoulder/), JSON.stringify(c.warnings));
    assert.ok(/handleLength" at least/.test(c.warnings.find((w) => w.field === 'handleLength').fix));
    assert.ok(!warned(A.check(tote({ handleLength: 14 * IN })), 'handleLength'), 'hand-carry: no brief, no warning');
    assert.ok(!warned(A.check(tote({ handleLength: 24 * IN, brief: { shoulder: true } })), 'handleLength'));
    const market = A.start('marketTote');
    assert.ok(!warned(A.check(market), 'handleLength'));
    market.handleLength = 16 * IN;
    assert.ok(warned(A.check(market), 'handleLength'), 'the market tote is a shoulder bag');
  });

  test('know: warns when a pocket is wider (or taller) than its face', () => {
    const c = A.check(pouch({ pockets: [{ type: 'slip', panel: 'front', w: 9.8 * IN, h: 2 * IN, offset: 1 * IN }] }));
    assert.ok(shape(c) && warned(c, 'pockets.0.w', /wider than the room on the front face/), JSON.stringify(c.warnings));
    assert.ok(!A.check(pouch({ pockets: [{ type: 'slip', panel: 'front', w: 8 * IN, h: 2 * IN, offset: 1 * IN }] })).warnings.length);
    const tall = A.check(pouch({ pockets: [{ type: 'zip', panel: 'back', w: 6 * IN, h: 4.5 * IN, offset: 1 * IN }] }));
    assert.ok(warned(tall, 'pockets.0.h', /past the bottom/), JSON.stringify(tall.warnings));
    const sling = A.check(Object.assign(A.create('sling'), { pockets: [{ type: 'slip', panel: 'front', w: 12.5 * IN, h: 3 * IN, offset: 1 * IN }] }));
    assert.ok(warned(sling, 'pockets.0.w'), 'a tapered front is narrower');
  });

  test('know: warns when the zipper size is light for the use', () => {
    const cam = A.start('cameraCube');
    assert.ok(!warned(A.check(cam), 'zipSize'));
    cam.zipSize = '#5';
    const c = A.check(cam);
    assert.ok(shape(c) && warned(c, 'zipSize', /light for a camera cube/), JSON.stringify(c.warnings));
    assert.ok(/"#8"/.test(c.warnings.find((w) => w.field === 'zipSize').fix));
    assert.ok(warned(A.check(pouch({ construction: 'wrapGusset', clamshell: true, zipSize: '#3' })), 'zipSize', /clamshell/), 'no brief: a clamshell wants #5');
    assert.ok(warned(A.check(pouch({ W: 14 * IN, zipSize: '#3' })), 'zipSize'), 'no brief: a long opening wants #5');
    assert.ok(!warned(A.check(pouch({ W: 8 * IN, zipSize: '#3' })), 'zipSize'), 'a short #3 is fine');
    assert.ok(!warned(A.check(A.start('pencilCase')), 'zipSize'));
  });

  test('know: warns when a seam has more layers than the maker\'s machine sews', () => {
    assert.ok(!A.check(pouch()).warnings.length, 'no machine layers set: no warning');
    withLayers(4, () => {
      const c = A.check(pouch());
      assert.ok(shape(c) && warned(c, 'zipEnds', /About 6 layers .* your machine sews 4/), JSON.stringify(c.warnings));
      assert.ok(/"tabs"/.test(c.warnings.find((w) => w.field === 'zipEnds').fix));
    });
    withLayers(6, () => {
      assert.ok(!A.check(pouch()).warnings.length, '6 layers on a 6-layer machine');
      const c = A.check(pouch({ loopCount: 2 }));
      assert.ok(warned(c, 'loopCount', /About 8 layers/), JSON.stringify(c.warnings));
      assert.ok(warned(A.check(Object.assign(A.create('tote'), { seamFinish: 'raw', handleLength: 20 * IN })), 'seamFinish') === false);
    });
    withLayers(3, () => assert.ok(warned(A.check(Object.assign(A.create('tote'), { seamFinish: 'raw' })), 'topFinish', /handles/), 'tote top edge with handles'));
    assert.equal(K.stacks(pouch({ zipEnds: 'tabs', seamFinish: 'lined' }))[0].n, 2);
  });

  test('know: the brief is not a setting, and compare ignores it', () => {
    const p = A.start('toiletry', [[160, 55, 40]]);
    const c = A.check(A.file(p));
    assert.ok(c.ok && !c.warnings.length, JSON.stringify(c.warnings));
    assert.ok(warned(A.check(pouch({ brief: { start: 'hat' } })), 'brief.start'));
    const q = A.design(A.file(p));
    q.brief = { start: 'pencilCase' };
    assert.equal(A.compare(p, q).settings.length, 0);
  });

  test('know: command line starts, start and size-for', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seam-know-'));
    const run = (...a) => { try { return { code: 0, out: JSON.parse(execFileSync('node', [SEAM, ...a], { cwd: dir, encoding: 'utf8' })) }; } catch (e) { return { code: e.status, out: e.stdout ? JSON.parse(e.stdout) : null }; } };
    assert.ok(run('starts').out.some((s) => s.id === 'cameraCube'));
    const st = run('start', 'cameraCube', 'cam.json', 'camera=130x100x90:snug');
    assert.ok(st.code === 0 && st.out.check.ok && !st.out.check.warnings.length && /clamshell/i.test(st.out.why), JSON.stringify(st.out));
    const sf = run('size-for', 'cam.json', 'camera=5x4x3.5in', 'lens=100x80x80', '--snug=roomy', '--write');
    assert.ok(sf.code === 0 && sf.out.snug === 'roomy' && sf.out.items.every((x) => x.fits) && sf.out.check.ok && !sf.out.check.warnings.length, JSON.stringify(sf.out));
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'cam.json'), 'utf8')).design;
    assert.equal(saved.brief.start, 'cameraCube');
    assert.equal(saved.brief.items.length, 2);
    assert.near(saved.brief.items[0].L, 127, 0.01, '5 in');
    assert.equal(run('start', 'hat', 'x.json').code, 2);
    assert.equal(run('size-for', 'cam.json').code, 2);
  });
};
