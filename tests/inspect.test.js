// Piece inspector: what a piece is (cut count, size, seam allowance) and
// which settings shape it, for bags, tops and an old .json file. The probe
// must name real steps and leave the design untouched.
const fs = require('fs');
const path = require('path');

module.exports = ({ load, test, assert }) => {
  const BD = load();
  const S = BD.schema, I = BD.inspect, ST = BD.store;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const bag = (style, o) => Object.assign(clone(S.DEFAULTS), S.PRESETS[style], { style }, o);
  const top = (garment) => { const p = clone(S.DEFAULTS); p.category = 'apparel'; p.ap.garment = garment; return p; };
  const keys = (list) => (list || []).map((fd) => fd.key);
  const has = (list, key, msg) => assert.ok(keys(list).includes(key), `${msg} should list ${key} (got ${keys(list).join(', ')})`);
  const lacks = (list, key, msg) => assert.ok(!keys(list).includes(key), `${msg} should not list ${key}`);
  function draft(p) {
    BD.state = p;
    const r = BD.engine.compute(clone(p));
    assert.ok(!r.error, r.error);
    return r;
  }
  const piece = (r, id) => { const pc = r.pieces.find((x) => x.id === id); assert.ok(pc, 'no piece ' + id); return pc; };
  // Probe a design and check what every probe must: steps exist, design untouched.
  function shapers(p) {
    // The bag engine formats seam-check messages with BD.state.units, so a
    // probe needs a current design, as in the app (run alone, nothing else sets it).
    BD.state = p;
    const before = JSON.stringify(p), steps = S.GROUPS[p.category || 'bags'].map((g) => g[0]);
    const out = I.shapers(p);
    assert.equal(JSON.stringify(p), before, 'probing changed the design');
    for (const [id, list] of Object.entries(out)) for (const fd of list) assert.ok(steps.includes(fd.step), `${id}: ${fd.key} is on step ${fd.step}`);
    return out;
  }

  test('inspector: pouch pieces report cut count, size and seam allowance', () => {
    const p = bag('pouch'), r = draft(p);
    const body = I.facts(piece(r, 'body'), r);
    assert.equal(body.cut, '1');
    assert.equal(body.fabric, 'Shell');
    assert.near(body.finW, p.W, 0.01, 'body finished width');
    assert.near(body.finH, 2 * p.H + p.D, 0.01, 'body wraps front, base and back');
    assert.near(body.cutW, p.W + 2 * p.sa, 0.01, 'cut width adds the allowance');
    assert.equal(body.sa.length, 1);
    assert.equal(body.sa[0].where, 'all round');
    assert.near(body.sa[0].mm, p.sa, 0.01, 'body allowance');
    const strip = I.facts(piece(r, 'zstrip'), r);
    assert.equal(strip.cut, '2');
    assert.near(strip.sa[0].mm, p.sa, 0.01, 'strip allowance');
    assert.equal(strip.sa[1].where, 'top edge');
    assert.near(strip.sa[1].mm, BD.parts.zipper(p).zipSA, 0.01, 'zipper edge allowance');
  });

  test('inspector: pouch settings that shape each piece', () => {
    const by = shapers(bag('pouch'));
    for (const k of ['W', 'H', 'D', 'sa', 'construction']) has(by.body, k, 'body');
    lacks(by.body, 'zipSize', 'body');
    for (const k of ['zipSize', 'zipReveal', 'W']) has(by.zstrip, k, 'zipper strip');
    lacks(by.zstrip, 'H', 'zipper strip');
    for (const k of ['shellFabric', 'loopCount', 'strap', 'zipPulls']) for (const id of Object.keys(by)) lacks(by[id], k, id);
  });

  test('inspector: tote pocket settings shape the pocket, and its position marks the panel', () => {
    const by = shapers(bag('tote', { pockets: [{ type: 'slip', panel: 'front', w: 180, h: 150, offset: 25 }] }));
    for (const k of ['pockets.0.w', 'pockets.0.h', 'pockets.0.type', 'sa']) has(by.pk1, k, 'pocket');
    lacks(by.pk1, 'pockets.0.offset', 'pocket');
    has(by.panel, 'pockets.0.offset', 'panel (placement mark)');
    has(by.panel, 'handleSpacing', 'panel (handle marks)');
    const f = I.fields(bag('tote', { pockets: [{ type: 'slip', panel: 'front', w: 180, h: 150, offset: 25 }] }));
    assert.equal(f.find((x) => x.key === 'pockets.0.w').label, 'Pocket 1 width');
    assert.equal(f.find((x) => x.key === 'pockets.0.w').step, 'hardware');
  });

  test('inspector: jersey pieces and the settings that shape them', () => {
    const p = top('jersey'), r = draft(p);
    const front = I.facts(piece(r, 'front'), r), back = I.facts(piece(r, 'back'), r);
    assert.equal(front.cut, '1 pair (mirror)');
    assert.equal(back.cut, '1 on fold');
    assert.near(front.sa[0].mm, p.ap.sa, 0.01, 'front allowance');
    assert.ok(front.sa.some((x) => x.where === 'hem' && Math.abs(x.mm - p.ap.hemAllow) < 0.01), 'hem allowance named');
    assert.ok(back.sa.some((x) => x.where === 'centre back' && x.mm === 0), 'fold edge has no allowance');
    assert.ok(front.curves && front.curves.count > 0 && front.curves.edited === 0, 'front curve handles');
    const by = shapers(p);
    for (const k of ['ap.profile.m.chest', 'ap.fit', 'ap.mainFabric', 'ap.sa', 'ap.zip']) has(by.front, k, 'front');
    for (const k of ['ap.shortSleeve', 'ap.sleeveHemAllow', 'ap.profile.m.biceps']) has(by.sleeve, k, 'sleeve');
    lacks(by.back, 'ap.shortSleeve', 'back');
    lacks(by.front, 'ap.pocketHeight', 'front');
    has(by.pockets, 'ap.pocketHeight', 'pocket panel');
    has(by.collar, 'ap.collarHeight', 'collar');
    const chest = I.fields(p).find((x) => x.key === 'ap.profile.m.chest');
    assert.equal(chest.step, 'body');
    assert.equal(chest.sheet, 'Measurements', 'measurements open in their sheet');
  });

  test('inspector: an old .json file (Ornot vest, women\'s XS) inspects like a new design', () => {
    const file = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'examples', 'ornot-alpha-vest', 'ornot-alpha-vest-womens-XS.json'), 'utf8')).design;
    ST.init(ST.memory());
    const p = ST.attach(ST.load(ST.importFile(clone(file))));
    const r = draft(p);
    const ids = r.pieces.filter((pc) => pc.primary !== false).map((pc) => pc.id);
    assert.ok(ids.includes('front') && ids.includes('back'), 'vest has a front and back');
    for (const id of ids) {
      const f = I.facts(piece(r, id), r);
      assert.ok(f.name && f.cut && f.cutW > 0 && f.cutH > 0 && f.sa.length, `${id} facts`);
    }
    const by = shapers(p);
    assert.equal(Object.keys(by).sort().join(), ids.slice().sort().join(), 'every piece probed');
    has(by.front, 'ap.armholeDrop', 'vest front');
    has(by.front, 'ap.profile.m.bust', 'vest front (women\'s block)');
    lacks(by.front, 'ap.shortSleeve', 'vest front');
  });
};
