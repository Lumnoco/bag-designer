// Step 2 storage: many designs, a shared library, and the move from the
// single bagDesigner.v1 autosave. A migrated or imported design must draft
// exactly as it did before.
const fs = require('fs');
const path = require('path');

module.exports = ({ load, test, assert }) => {
  const BD = load();
  const ST = BD.store, S = BD.schema, A = BD.apparel;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const example = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'examples', 'ornot-alpha-vest', f), 'utf8')).design;

  // The old app's autosave: a full state with its own library copies.
  function oldState(o) {
    const p = Object.assign(clone(S.DEFAULTS), { _cache: {} }, o.top || {});
    Object.assign(p.ap, o.ap || {});
    return p;
  }
  function storage(seed) {
    const db = ST.memory();
    for (const [k, v] of Object.entries(seed)) db.setItem('bagDesigner.' + k, JSON.stringify(v));
    return db;
  }
  // What the engine makes of a state: pieces, sizes, materials and yardage.
  // Apparel materials are fabric ids, which an import may remap, so compare the fabric itself.
  function draft(p) {
    BD.state = p;
    const r = BD.engine.compute(p);
    assert.ok(!r.error, r.error);
    const n = (v) => Math.round(v * 100) / 100;
    const mat = (id) => { if (p.category !== 'apparel') return id; const f = Object.assign({}, A.fabrics.get(p.ap, id)); delete f.id; f.name = f.name.replace(/ \(\d+\)$/, ''); return JSON.stringify(f); };
    return JSON.stringify({
      pieces: r.pieces.map((x) => [x.name, x.qty, mat(x.material), n(x.w), n(x.h)]),
      buy: Object.keys(r.layouts).map((k) => [mat(k), n(r.layouts[k].buy), n(r.layouts[k].width)])
    });
  }
  const only = (db) => { const e = ST.designs(); assert.equal(e.length, 1, 'designs'); return ST.attach(ST.load(e[0].id)); };

  test('store: v1 apparel autosave migrates to one design that drafts the same', () => {
    const vest = example('ornot-alpha-vest-mens-custom.json');
    const before = draft(BD.store.hydrate(clone(vest)));
    const db = storage({ v1: vest });
    assert.ok(ST.init(db), 'first start migrates');
    const s = only(db);
    assert.equal(s.name, vest.name);
    assert.equal(draft(s), before, 'migrated design drafts the same');
    // The design now points at library items instead of holding copies.
    const stored = ST.load(ST.designs()[0].id);
    assert.ok(!stored.ap.fabricLibrary && !stored.ap.customFits && !stored.ap.profile, 'no library copies stored');
    assert.ok(ST.lib.people.some((x) => x.id === stored.ap.profileId && x.m.chest === vest.ap.profile.m.chest), 'person in library');
    assert.ok(ST.lib.fits.some((x) => x.id === stored.ap.fit), 'custom fit in library');
    assert.ok(ST.lib.fabrics.some((x) => x.id === 'bagShell') && ST.lib.fabrics.some((x) => x.id === 'alpha'), 'shared fabric library has bag and apparel fabrics');
    // Old keys keep their old shapes; v1 is left as it was.
    assert.ok(Array.isArray(JSON.parse(db.getItem('bagDesigner.profiles'))), 'profiles still an array');
    assert.ok(Array.isArray(JSON.parse(db.getItem('bagDesigner.fabrics'))), 'fabrics still an array');
    assert.ok(Array.isArray(JSON.parse(db.getItem('bagDesigner.fits'))), 'fits still an array');
    assert.equal(db.getItem('bagDesigner.v1'), JSON.stringify(vest), 'v1 untouched');
    // A second start reads the new keys and doesn't migrate again.
    assert.ok(!ST.init(db), 'second start does not migrate');
    assert.equal(ST.designs().length, 1);
    assert.equal(draft(ST.attach(ST.load(ST.designs()[0].id))), before);
  });

  test('store: a clashing saved library keeps the design exact (renamed copies, remapped ids)', () => {
    // The browser's saved fabric "lycra" and fit "ornotAlpha" differ from the design's copies.
    const vest = example('ornot-alpha-vest-mens-custom.json');
    vest.ap.mainFabric = 'lycra';
    vest.ap.panels = { back: [{ fabric: 'lycra', attach: 'flat' }] };
    const savedFabs = clone(A.fabrics.LIBRARY).map((f) => (f.id === 'lycra' ? Object.assign(f, { width: 1300 }) : f));
    const savedFits = [Object.assign(clone(vest.ap.customFits[0]), { layering: 25 })];
    const savedPeople = [{ id: 'pAlex', name: 'Alex', block: 'mens', m: clone(A.measure.DEFAULTS.mens) }];
    vest.ap.profileId = 'pAlex'; // linked, but with unsaved edits
    const before = draft(ST.hydrate(clone(vest)));
    const db = storage({ v1: vest, fabrics: savedFabs, fits: savedFits, profiles: savedPeople });
    ST.init(db);
    const s = only(db);
    assert.equal(draft(s), before, 'drafts the same');
    assert.ok(s.ap.mainFabric !== 'lycra' && ST.lib.fabrics.find((f) => f.id === 'lycra').width === 1300, 'saved lycra kept, design got its own copy');
    assert.equal(ST.lib.fabrics.find((f) => f.id === s.ap.mainFabric).name, 'Lycra jersey (2)');
    assert.ok(s.ap.fit !== 'ornotAlpha' && ST.lib.fits.length === 2, 'clashing fit added under a new id');
    assert.equal(s.ap.profile.name, vest.ap.profile.name);
    assert.ok(s.ap.profileId !== 'pAlex' && ST.lib.people.length === 2, 'edited measurements became their own person');
  });

  test('store: v1 bag autosave keeps its fabric widths and the edited top beside it', () => {
    const IN = 25.4;
    const bag = oldState({ top: { name: 'Tool roll pouch', category: 'bags', style: 'tote', W: 12 * IN, fabricWidth: 60 * IN, seamFinish: 'lined', liningWidth: 56 * IN }, ap: { garment: 'vest' } });
    delete bag.shellFabric; delete bag.liningFabric; // not in the old shape
    const before = draft(ST.hydrate(clone(bag)));
    const db = storage({ v1: bag });
    ST.init(db);
    const list = ST.designs();
    assert.equal(list.length, 2, 'bag plus the edited top');
    const s = ST.attach(ST.load(list.find((e) => e.category === 'bags').id));
    assert.equal(s.name, 'Tool roll pouch');
    assert.equal(draft(s), before, 'bag drafts the same');
    assert.equal(s.liningFabric, 'bagLining', '56" lining is the default lining fabric');
    const shell = ST.lib.fabrics.find((f) => f.id === s.shellFabric);
    assert.ok(shell.width === 60 * IN && shell.id !== 'bagShell', '60" shell got its own fabric: ' + shell.name);
    const top = list.find((e) => e.category === 'apparel');
    assert.equal(top.name, 'Untitled vest');
    assert.equal(ST.attach(ST.load(top.id)).ap.garment, 'vest');
  });

  test('store: an untouched family is not copied, and no autosave means an empty start', () => {
    const db = storage({ v1: oldState({ top: { category: 'bags' } }) });
    ST.init(db);
    assert.equal(ST.designs().length, 1);
    ST.init(storage({}));
    assert.equal(ST.designs().length, 0);
    assert.ok(ST.lib.fabrics.length === A.fabrics.LIBRARY.length + 2, 'default fabrics plus the two bag fabrics');
  });

  test('store: opening an old .json twice reuses library items; export reopens identically', () => {
    ST.init(storage({}));
    const xl = example('ornot-alpha-vest-mens-XL.json');
    const before = draft(ST.hydrate(clone(xl)));
    const a = ST.importFile(clone(xl)), b = ST.importFile(clone(xl));
    const counts = () => [ST.lib.fabrics.length, ST.lib.fits.length, ST.lib.people.length].join();
    const after2 = counts();
    assert.equal(ST.designs().length, 2);
    assert.equal(draft(ST.attach(ST.load(b))), before, 'imported design drafts the same');
    // Save as file, then open it in a fresh browser.
    const file = JSON.parse(JSON.stringify(ST.exportDesign(ST.attach(ST.load(a)))));
    assert.ok(file.ap.profile && file.ap.fabricLibrary.length && file.ap.fabricLibrary.length < 8, 'file carries the fabrics it uses');
    ST.importFile(file);
    assert.equal(counts(), after2, 'no duplicate fabrics, fits or people');
    ST.init(storage({}));
    const c = ST.importFile(clone(file));
    assert.equal(draft(ST.attach(ST.load(c))), before, 'exported file reopens identically elsewhere');
  });

  test('store: library edits reach every design that uses the item; used items cannot be removed', () => {
    ST.init(storage({}));
    const a = ST.create('bags', 'pouch'), b = ST.create('bags', 'tote');
    const sa = ST.attach(ST.load(a));
    assert.equal(sa.shellFabric, 'bagShell');
    sa.ap.fabricLibrary.find((f) => f.id === 'bagShell').width = 1000; // edited in the design's Fabric library sheet
    ST.put(a, sa);
    const sb = ST.attach(ST.load(b));
    assert.equal(sb.fabricWidth, 1000, 'other design follows the fabric');
    assert.equal(ST.usage('fabrics', 'bagShell').length, 2);
    assert.equal(ST.removeItem('fabrics', 'bagShell').length, 2, 'refused while used');
    assert.ok(ST.lib.fabrics.some((f) => f.id === 'bagShell'));
    const f = ST.addFabric();
    assert.equal(ST.removeItem('fabrics', f.id).length, 0, 'unused fabric removed');
    // A new top uses the latest top's person; types switch within the family.
    const tid = ST.create('apparel', 'jersey'), t = ST.attach(ST.load(tid));
    const alex = ST.addPerson('womens', 'Alex');
    t.ap.profileId = alex.id; t.ap.profile = alex;
    ST.put(tid, t);
    const v = ST.attach(ST.load(ST.create('apparel', 'vest')));
    assert.equal(v.ap.profile.name, 'Alex');
    assert.equal(v.ap.garment, 'vest');
    assert.equal(ST.usage('person', alex.id).length, 2);
    // Duplicate and delete.
    const d = ST.duplicate(a);
    assert.equal(ST.entry(d).name, 'Untitled pouch copy');
    ST.remove(d);
    assert.ok(!ST.entry(d) && !ST.load(d));
  });

  // KEV-378: bags gained contrast, stretch mesh and padding fabrics.
  const ROLE_KEYS = ['contrastFabric', 'meshFabric', 'paddingFabric', 'pieceFabrics'];
  test('store: bags saved before fabric roles open and draft unchanged', () => {
    ST.init(storage({}));
    const id = ST.create('bags', 'tote');
    const old = ST.load(id);
    ROLE_KEYS.forEach((k) => delete old[k]);
    Object.assign(old, { seamFinish: 'lined', pockets: [{ type: 'slip', panel: 'front', w: 180, h: 150, offset: 25 }] });
    const before = draft(ST.hydrate(clone(old)));
    // A stored design from before.
    const db = storage({ designs: { version: 2, designs: [{ id: 'dold', name: old.name, category: 'bags', type: 'tote', created: 1, updated: 1, refs: { person: '', fabrics: ['bagShell', 'bagLining'], fits: [] } }] },
      'design.dold': old, fabrics: JSON.parse(JSON.stringify(ST.lib.fabrics)) });
    assert.ok(!ST.init(db), 'no migration');
    const n = ST.lib.fabrics.length;
    const s = ST.attach(ST.load('dold'));
    assert.equal(draft(s), before, 'stored design drafts the same');
    assert.equal(ST.refsOf(s).fabrics.join(), 'bagShell,bagLining', 'points at shell and lining only');
    assert.equal(ST.lib.fabrics.length, n, 'library untouched');
    // A saved .json file from before.
    ST.init(storage({}));
    const file = ST.exportDesign(ST.attach(clone(old)));
    ROLE_KEYS.forEach((k) => delete file[k]);
    const m = ST.lib.fabrics.length;
    assert.equal(draft(ST.attach(ST.load(ST.importFile(clone(file))))), before, 'old file drafts the same');
    assert.equal(ST.lib.fabrics.length, m, 'no fabrics added');
  });

  test('store: contrast and mesh fabrics are Library refs, travel in files and carry to new designs', () => {
    ST.init(storage({}));
    const xpac = Object.assign(ST.addFabric(), { name: 'X-Pac VX21', kind: 'non-stretch', stretchH: 0, stretchV: 0, width: 1400 });
    const id = ST.create('bags', 'pouch'), s = ST.attach(ST.load(id));
    Object.assign(s, { construction: 'wrapGusset', contrastFabric: xpac.id, pieceFabrics: { gusset: 'contrast' },
      pockets: [{ type: 'slip', panel: 'front', w: 120, h: 70, offset: 25, fabric: 'stretchMesh' }] });
    ST.put(id, s);
    const before = draft(ST.attach(ST.load(id)));
    assert.ok(/\["contrast",[\d.]+,1400\]/.test(before) && before.includes('["stretchMesh",'), 'drafts with contrast and mesh: ' + before);
    assert.equal(ST.refsOf(s).fabrics.join(), ['bagShell', 'bagLining', xpac.id, 'mesh'].join());
    assert.equal(ST.removeItem('fabrics', xpac.id).length, 1, 'contrast fabric in use');
    // A new bag starts with the latest bag's fabric picks.
    assert.equal(ST.attach(ST.load(ST.create('bags', 'tote'))).contrastFabric, xpac.id);
    // Save as file, open in a fresh browser.
    const file = JSON.parse(JSON.stringify(ST.exportDesign(ST.attach(ST.load(id)))));
    assert.ok(file.ap.fabricLibrary.some((f) => f.name === 'X-Pac VX21') && file.ap.fabricLibrary.some((f) => f.id === 'mesh'), 'file carries contrast and mesh');
    ST.init(storage({}));
    const t = ST.attach(ST.load(ST.importFile(file)));
    assert.equal(draft(t), before, 'reopens identically elsewhere');
    assert.equal(ST.lib.fabrics.find((f) => f.id === t.contrastFabric).name, 'X-Pac VX21');
  });

  // KEV-392: a maker profile in the Library and build notes on each design.
  test('store: maker profile saves under bagDesigner.maker and reads back clean', () => {
    const db = storage({});
    ST.init(db);
    const m0 = ST.maker();
    assert.equal(m0.skill, '', 'blank to start');
    assert.equal(m0.units, ST.settings.units, 'preferred units are the app units');
    assert.ok(ST.setMaker({ skill: 'intermediate', machine: { kind: 'domestic', layers: '6' }, notions: { zippers: ['#5', '#3'], webbing: [25, '20'] }, units: 'mm' }));
    ST.setMaker({ machine: { model: 'Juki TL-2010Q' } });
    const saved = JSON.parse(db.getItem('bagDesigner.maker'));
    assert.equal(saved.machine.layers, 6);
    assert.equal(saved.machine.model, 'Juki TL-2010Q', 'machine merges');
    assert.equal(saved.notions.webbing.join(), '25,20');
    assert.ok(!('units' in saved), 'units stay in settings');
    assert.equal(JSON.parse(db.getItem('bagDesigner.settings')).units, 'mm');
    // A fresh start reads it; junk is dropped.
    ST.init(db);
    const m = ST.maker();
    assert.equal(m.skill + m.machine.kind + m.units, 'intermediatedomesticmm');
    m.skill = 'advanced';
    assert.equal(ST.maker().skill, 'intermediate', 'maker() is a copy');
    db.setItem('bagDesigner.maker', JSON.stringify({ skill: 'wizard', machine: 'x', notions: { zippers: [3, '#8'] } }));
    ST.init(db);
    assert.equal(JSON.stringify(ST.maker().notions), JSON.stringify({ zippers: ['#8'], webbing: [], other: '' }));
    assert.equal(ST.maker().skill, '');
    ST.setSettings({ units: 'in' });
  });

  test('store: build notes live on the design, travel in files and leave the draft alone', () => {
    ST.init(storage({}));
    const id = ST.create('bags', 'pouch'), other = ST.create('bags', 'tote');
    const before = draft(ST.attach(ST.load(id)));
    assert.equal(ST.buildNotes(id), null, 'none yet');
    assert.equal(ST.builds().length, 0);
    const s = ST.attach(ST.load(id));
    ST.setBuildNotes(s, { worked: 'Gusset lined up first try.' });
    ST.setBuildNotes(s, { change: ' Add 3 mm to the zipper tabs. ' });
    ST.put(id, s);
    const n = ST.buildNotes(id);
    assert.equal(n.worked + '|' + n.change, 'Gusset lined up first try.|Add 3 mm to the zipper tabs.');
    assert.ok(n.updated > 0);
    assert.equal(draft(ST.attach(ST.load(id))), before, 'notes do not change the draft');
    const b = ST.builds();
    assert.equal(b.length, 1);
    assert.equal(b[0].id + b[0].type, id + 'pouch');
    assert.equal(ST.buildNotes(other), null);
    // Save as file carries them; a fresh browser opens them.
    const file = JSON.parse(JSON.stringify(ST.exportDesign(ST.attach(ST.load(id)))));
    assert.equal(file.buildNotes.worked, 'Gusset lined up first try.');
    ST.init(storage({}));
    const t = ST.load(ST.importFile(file));
    assert.equal(ST.buildNotes(t).change, 'Add 3 mm to the zipper tabs.');
    assert.equal(draft(ST.attach(t)), before);
    // Empty notes count as none; other keys on the design (layout placements, say) are kept.
    const u = ST.attach(ST.load(ST.designs()[0].id));
    u.placements = { x: 1 };
    ST.setBuildNotes(u, { worked: ' ', change: '' });
    assert.equal(ST.buildNotes(u), null);
    ST.put(ST.designs()[0].id, u);
    assert.equal(ST.load(ST.designs()[0].id).placements.x, 1, 'unknown keys survive');
  });

  // KEV-387: manual fabric layouts are saved with the design, per fabric and piece copy.
  const layoutOf = (s, k) => { BD.state = s; const L = BD.engine.compute(s).layouts[k]; return L.placed.map((pl) => `${pl.ref.key}@${pl.x.toFixed(1)},${pl.y.toFixed(1)},${BD.layout.degOf(pl)}`).join(' ') + ` = ${L.length.toFixed(1)} ${L.manual ? 'manual' : 'auto'}`; };
  test('store: manual fabric layouts save with the design, travel in files and follow remapped fabric ids', () => {
    ST.init(storage({}));
    const id = ST.create('bags', 'sling'), s = ST.attach(ST.load(id));
    assert.ok(!('placements' in ST.load(id)), 'a new design has no placements (automatic layout)');
    BD.state = s;
    const L = BD.engine.compute(s).layouts.shell, at = BD.layout.snapshot(L), k = L.placed[0].ref.key;
    Object.assign(at[k], { y: L.length + 200, deg: 90 });
    s.placements = { shell: { at, directional: true } };
    ST.put(id, s);
    const want = layoutOf(ST.attach(ST.load(id)), 'shell');
    assert.ok(/ manual$/.test(want) && want.includes(`${k}@`) && want.includes(',90'), want);
    assert.equal(JSON.stringify(ST.load(id).placements), JSON.stringify(s.placements), 'stored as saved');
    // Save as file, open in a fresh browser.
    const file = JSON.parse(JSON.stringify(ST.exportDesign(ST.attach(ST.load(id)))));
    ST.init(storage({}));
    const t = ST.attach(ST.load(ST.importFile(file)));
    assert.equal(layoutOf(t, 'shell'), want, 'reopens with the same manual layout');
    assert.ok(t.placements.shell.directional, 'directional kept');
    // Duplicating keeps it too.
    assert.equal(layoutOf(ST.attach(ST.load(ST.duplicate(ST.designs()[0].id))), 'shell'), want);

    // A top's layouts are keyed by fabric id, which an import may remap: the placements follow.
    ST.init(storage({}));
    const vest = clone(example('ornot-alpha-vest-mens-custom.json'));
    const v0 = ST.hydrate(clone(vest));
    BD.state = v0;
    const r = BD.engine.compute(v0), fk = Object.keys(r.layouts)[0], VL = r.layouts[fk];
    const vat = BD.layout.snapshot(VL), vk = VL.placed[0].ref.key;
    Object.assign(vat[vk], { y: VL.length + 100 });
    vest.placements = { [fk]: { at: vat } };
    const vwant = layoutOf(ST.hydrate(clone(vest)), fk);
    // Clash: a different fabric already holds that id here, so the import renames it.
    const here = ST.lib.fabrics.find((f) => f.id === fk);
    if (here) Object.assign(here, { name: 'Something else', width: 999 });
    else ST.lib.fabrics.push({ id: fk, name: 'Something else', kind: 'woven', stretchH: 0, stretchV: 0, thickness: 1, permeability: 'low', width: 999 });
    const u = ST.attach(ST.load(ST.importFile(clone(vest))));
    const nk = Object.keys(u.placements)[0];
    assert.ok(nk !== fk, 'fabric id remapped');
    assert.equal(layoutOf(u, nk), vwant, 'top reopens with its manual layout under the new id');
  });

  test('store: designs and files from before manual layouts open on the automatic layout, unchanged', () => {
    ST.init(storage({}));
    const id = ST.create('bags', 'tote'), old = ST.load(id);
    delete old.placements;
    const before = draft(ST.hydrate(clone(old)));
    const s = ST.attach(clone(old));
    assert.ok(!('placements' in s), 'no placements key appears');
    assert.equal(draft(s), before);
    assert.ok(/ auto$/.test(layoutOf(s, 'shell')));
    const file = ST.exportDesign(ST.attach(clone(old)));
    assert.ok(!('placements' in file), 'files keep their old shape');
    assert.equal(draft(ST.attach(ST.load(ST.importFile(clone(file))))), before, 'old file drafts the same');
  });
  test('store: bag curve handle edits save with the design, travel in files and survive other changes', () => {
    ST.init(storage({}));
    const id = ST.create('bags', 'sling');
    assert.ok(!('bagHandles' in ST.load(id)), 'a new design has no handle edits');
    const s = ST.attach(ST.load(id)), plain = draft(ST.attach(ST.load(id)));
    s.bagHandles = { 'gusset.side': { dx: 0, dy: 12.5 }, 'corner.base': { dx: 0, dy: -8 } };
    ST.put(id, s);
    const want = draft(ST.attach(ST.load(id)));
    assert.ok(want !== plain, 'the edits change the draft');
    assert.equal(JSON.stringify(ST.load(id).bagHandles), JSON.stringify(s.bagHandles), 'stored as { key: { dx, dy } }');
    // Save as file, open in a fresh browser; duplicate.
    const file = JSON.parse(JSON.stringify(ST.exportDesign(ST.attach(ST.load(id)))));
    assert.equal(JSON.stringify(file.bagHandles), JSON.stringify(s.bagHandles), 'the file carries them');
    ST.init(storage({}));
    const t = ST.attach(ST.load(ST.importFile(file)));
    assert.equal(draft(t), want, 'reopens with the same edits');
    assert.equal(draft(ST.attach(ST.load(ST.duplicate(ST.designs()[0].id)))), want, 'a duplicate keeps them');
    // Offsets, not values: a longer bag keeps the same changes.
    t.W += 40;
    BD.state = t;
    const r = BD.engine.compute(t), gs = r.pieces.find((x) => x.id === 'gusset').handles.find((h) => h.key === 'gusset.side');
    const base = BD.gusset.stations(Object.assign({}, t, { bagHandles: {} }), t.D, 0.3, 0).edit[1].base;
    assert.near(gs.value, base + 12.5, 1e-6, 'side width = drafted + 12.5 after a size change');
    // Resetting every edit is the same as never having one.
    t.bagHandles = {};
    t.W -= 40;
    assert.equal(draft(t), plain, 'reset drafts as new');
  });

  test('store: bag designs and files from before curve handles draft unchanged', () => {
    ST.init(storage({}));
    for (const type of ['pouch', 'tote', 'sling']) {
      const id = ST.create('bags', type), old = ST.load(id);
      if (type !== 'sling') old.construction = 'wrapGusset';
      const before = draft(ST.hydrate(clone(old)));
      const s = ST.attach(clone(old));
      assert.ok(!('bagHandles' in s), 'no bagHandles key appears');
      assert.equal(draft(s), before);
      const file = ST.exportDesign(ST.attach(clone(old)));
      assert.ok(!('bagHandles' in file), 'files keep their old shape');
      assert.equal(draft(ST.attach(ST.load(ST.importFile(clone(file))))), before, type + ': old file drafts the same');
      // An empty edit list drafts the same too.
      assert.equal(draft(Object.assign(ST.attach(clone(old)), { bagHandles: {} })), before, type + ': empty edits');
    }
  });
};
