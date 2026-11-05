// Browser storage: many designs plus the shared Library (people, fabrics,
// fits). A stored design points at library items by id. attach() gives the
// engine a state with the library filled in (the same objects, so edits in a
// design's sheets change the library); detach() strips them again for saving.
//
// Keys stay under bagDesigner.*: v1 (the single autosave before step 2; read
// once to migrate, then kept holding the open design in the old shape),
// fabrics, fits and profiles (people) in their old shapes, plus designs (the
// index), design.<id>, settings and maker (the maker profile). A design's
// build notes ("How did it turn out?") live in the design as `buildNotes`, and it
// may carry `placements`, its manual fabric layouts ({ <fabric>: { at: { <copy
// key>: {x, y, deg, w, h} }, directional } }); without it the layout is automatic.
window.BD = window.BD || {};

BD.store = (function () {
  const S = BD.schema, A = BD.apparel, U = BD.units;
  const K = {
    v1: 'bagDesigner.v1', index: 'bagDesigner.designs', design: 'bagDesigner.design.',
    fabrics: 'bagDesigner.fabrics', fits: 'bagDesigner.fits', people: 'bagDesigner.profiles', settings: 'bagDesigner.settings',
    maker: 'bagDesigner.maker'
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const uid = (pre) => pre + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // Bags join the fabric library with two plain starting fabrics.
  const BAG_FABRICS = [
    { id: 'bagShell', name: 'Bag shell fabric', kind: 'non-stretch', stretchH: 0, stretchV: 0, thickness: 0.3, permeability: 'low', width: 56 * 25.4 },
    { id: 'bagLining', name: 'Bag lining fabric', kind: 'woven', stretchH: 0, stretchV: 0, thickness: 0.1, permeability: 'med', width: 56 * 25.4 }
  ];
  const defaultFabrics = () => clone(A.fabrics.LIBRARY).concat(clone(BAG_FABRICS));

  let db = null;
  const lib = { fabrics: [], fits: [], people: [] };
  let index = [];   // [{ id, name, category, type, created, updated, refs: { person, fabrics, fits } }]
  let stamp = 0;    // save times only go up, so "latest" is never a tie
  const settings = { units: 'in', denom: 16 };
  const api = { lib, settings, current: null };

  function memory() {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, keys: () => [...m.keys()] };
  }
  function read(k) { try { const v = db.getItem(k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } }
  function write(k, v) { try { db.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  const list = (v) => (Array.isArray(v) ? v : null);

  // Merge saved data over defaults; nested apparel settings merge one level deeper.
  function hydrate(saved) {
    const s = Object.assign(clone(S.DEFAULTS), { _cache: {} }, saved);
    s.ap = Object.assign(clone(S.DEFAULTS.ap), (saved && saved.ap) || {});
    s.ap.profile = Object.assign(clone(S.DEFAULTS.ap.profile), s.ap.profile || {});
    s.ap.handles = s.ap.handles || {};
    if (!Array.isArray(s.ap.fabricLibrary) || !s.ap.fabricLibrary.length) s.ap.fabricLibrary = clone(S.DEFAULTS.ap.fabricLibrary);
    s.ap.template = '';
    return s;
  }

  // ---- Comparing library items (so imports reuse what is already there) ----
  // Key-order-independent JSON.
  const canon = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, v[x]])) : v));
  const FAB_DEF = { kind: 'knit', stretchH: 0, stretchV: 0, thickness: 0, permeability: 'med', width: 1500 };
  const FAB_KEYS = ['name', 'kind', 'stretchH', 'stretchV', 'thickness', 'permeability', 'width'];
  const sameFabric = (a, b) => { const x = Object.assign({}, FAB_DEF, a), y = Object.assign({}, FAB_DEF, b); return FAB_KEYS.every((k) => x[k] === y[k]); };
  const sameFit = (a, b) => canon(Object.assign({}, a, { id: '' })) === canon(Object.assign({}, b, { id: '' }));
  const blockOf = (p) => (p.block === 'womens' ? 'womens' : 'mens');
  const samePerson = (a, b) => blockOf(a) === blockOf(b) &&
    canon(Object.assign({}, A.measure.DEFAULTS[blockOf(a)], a.m)) === canon(Object.assign({}, A.measure.DEFAULTS[blockOf(b)], b.m));

  function uniqueName(items, name) {
    let n = name, i = 2;
    while (items.some((x) => x.name === n)) n = `${name} (${i++})`;
    return n;
  }
  // Add `item` to a library list unless an equal one is there; returns the id to use.
  function adopt(items, item, same, pre) {
    const byId = items.find((x) => x.id === item.id);
    if (byId && same(byId, item)) return byId.id;
    const twin = items.find((x) => same(x, item));
    if (twin) return twin.id;
    const copy = clone(item);
    if (!copy.id || byId) copy.id = uid(pre);
    copy.name = uniqueName(items, copy.name || 'Untitled');
    items.push(copy);
    return copy.id;
  }

  // ---- What a design points at ----
  function refsOf(s) {
    if (s.category !== 'apparel') return { person: '', fabrics: [...new Set(BD.bagFabrics.referenced(s).map((r) => s[BD.bagFabrics.ROLE[r].key]).filter(Boolean))], fits: [] };
    const a = s.ap, fabs = new Set([a.mainFabric]);
    Object.values(a.panels || {}).forEach((st) => (st || []).forEach((l) => fabs.add(l.fabric)));
    (a.blocks || []).forEach((b) => fabs.add(b.fabric));
    fabs.delete(undefined);
    return { person: a.profileId || '', fabrics: [...fabs], fits: A.fit.PRESETS[a.fit] ? [] : [a.fit] };
  }
  function remapFabrics(s, map) {
    const m = (id) => (id in map ? map[id] : id), a = s.ap;
    a.mainFabric = m(a.mainFabric);
    Object.values(a.panels || {}).forEach((st) => (st || []).forEach((l) => { l.fabric = m(l.fabric); }));
    (a.blocks || []).forEach((b) => { b.fabric = m(b.fabric); });
    // Manual fabric layouts (KEV-387) are keyed by the fabric they lay out.
    if (s.placements && typeof s.placements === 'object') s.placements = Object.fromEntries(Object.entries(s.placements).map(([k, v]) => [m(k), v]));
  }

  // Before step 2 a bag held fabric widths, not fabrics: find or add a fabric that wide.
  function bagFabric(embedded, width, def) {
    if (embedded) return adopt(lib.fabrics, embedded, sameFabric, 'f');
    const base = BAG_FABRICS.find((f) => f.id === def);
    const d = lib.fabrics.find((f) => f.id === def);
    if (d && Math.abs(d.width - width) < 0.01) return d.id;
    return adopt(lib.fabrics, Object.assign(clone(base), { id: '', name: `${base.name}, ${U.fmt(width, settings.units)} wide`, width }), sameFabric, 'f');
  }

  // A design in the old shape (the v1 autosave or a saved .json file) carries
  // its own copies of fabrics, fits and measurements. Add the ones it uses to
  // the library, reusing equal items and renaming clashes, and point at them.
  function importDesign(raw) {
    const s = hydrate(raw), a = s.ap;
    const embedded = (id) => (raw && raw.ap && list(raw.ap.fabricLibrary) || []).find((f) => f.id === id);
    if (s.category === 'apparel') {
      const map = {};
      refsOf(s).fabrics.forEach((id) => { const fab = a.fabricLibrary.find((f) => f.id === id); if (fab) map[id] = adopt(lib.fabrics, fab, sameFabric, 'f'); });
      remapFabrics(s, map);
      const fit = (a.customFits || []).find((f) => f.id === a.fit);
      if (fit) {
        const id = adopt(lib.fits, fit, sameFit, 'fit');
        if (a.calibReport && a.calibReport.fit === a.fit) a.calibReport.fit = id;
        if (a.calib && a.calib.base === a.fit) a.calib.base = id;
        a.fit = id;
      }
      const prof = a.profile;
      a.profileId = adopt(lib.people, { id: a.profileId, name: prof.name || A.measure.blank(blockOf(prof)).name, block: blockOf(prof), m: prof.m }, samePerson, 'p');
    } else {
      s.shellFabric = bagFabric(raw && raw.shellFabric && embedded(raw.shellFabric), s.fabricWidth, 'bagShell');
      s.liningFabric = bagFabric(raw && raw.liningFabric && embedded(raw.liningFabric), s.liningWidth, 'bagLining');
      // Contrast, mesh and padding came in with KEV-378; files from before have none.
      BD.bagFabrics.EXTRA.forEach((r) => {
        const k = BD.bagFabrics.ROLE[r].key, fab = raw && raw[k] && embedded(raw[k]);
        if (fab) s[k] = adopt(lib.fabrics, fab, sameFabric, 'f');
      });
    }
    return strip(s);
  }

  // A stored design: the state without its library copies.
  function strip(s) {
    const d = clone(s);
    delete d.ap.fabricLibrary; delete d.ap.customFits; delete d.ap.profile;
    return d;
  }

  function defaultPerson() {
    if (lib.people.length) return lib.people[0];
    return addPerson('mens');
  }

  // Bag widths follow the library fabrics they point at.
  function derive(s) {
    if (s.category === 'apparel' || !lib.fabrics.length) return;
    const pick = (id, def) => lib.fabrics.find((f) => f.id === id) || lib.fabrics.find((f) => f.id === def) || lib.fabrics[0];
    const shell = pick(s.shellFabric, 'bagShell'), lining = pick(s.liningFabric, 'bagLining');
    s.shellFabric = shell.id; s.fabricWidth = shell.width;
    s.liningFabric = lining.id; s.liningWidth = lining.width;
    BD.bagFabrics.EXTRA.forEach((r) => { s[BD.bagFabrics.ROLE[r].key] = BD.bagFabrics.fabricId(s, r); });
  }

  // A stored design → a working state that shares the library's objects.
  function attach(data) {
    const s = hydrate(data), a = s.ap;
    a.fabricLibrary = lib.fabrics;
    a.customFits = lib.fits;
    if (s.category === 'apparel') {
      const person = lib.people.find((x) => x.id === a.profileId) || defaultPerson();
      a.profileId = person.id;
      a.profile = person;
    }
    derive(s);
    return s;
  }

  // A working state → a stored design. Library lists the state replaced
  // (calibration, for one) become the library.
  function detach(s) {
    const a = s.ap;
    if (Array.isArray(a.fabricLibrary) && a.fabricLibrary.length) lib.fabrics = a.fabricLibrary;
    if (Array.isArray(a.customFits)) lib.fits = a.customFits;
    if (s.category === 'apparel' && a.profile) {
      const i = lib.people.findIndex((x) => x.id === a.profileId);
      if (i >= 0) lib.people[i] = a.profile;
    }
    return strip(s);
  }

  // ---- Designs ----
  const typeOf = (s) => (s.category === 'apparel' ? s.ap.garment : s.style);
  const writeIndex = () => write(K.index, { version: 2, designs: index });
  function saveLibrary() {
    const a = write(K.fabrics, lib.fabrics), b = write(K.fits, lib.fits), c = write(K.people, lib.people);
    return a && b && c;
  }

  // Save a working state as design `id`. False when the browser refused (storage full).
  function put(id, s) {
    const data = detach(s), now = stamp = Math.max(Date.now(), stamp + 1);
    let e = index.find((x) => x.id === id);
    if (!e) { e = { id, created: now }; index.push(e); }
    Object.assign(e, { name: s.name, category: s.category || 'bags', type: typeOf(s), updated: now, refs: refsOf(s) });
    const a = write(K.design + id, data), b = writeIndex(), c = saveLibrary();
    return a && b && c;
  }
  // The open design, in the old full shape, for older copies of the app.
  function legacy(s) { const d = clone(s); delete d._cache; return write(K.v1, d); }

  const load = (id) => read(K.design + id);
  const designs = () => index.slice().sort((a, b) => b.updated - a.updated);
  const entry = (id) => index.find((x) => x.id === id) || null;

  function remove(id) {
    try { db.removeItem(K.design + id); } catch (e) { /* ignore */ }
    index = index.filter((x) => x.id !== id);
    writeIndex();
  }
  function duplicate(id) {
    const data = load(id);
    if (!data) return null;
    data.name = uniqueName(index, (data.name || 'Untitled') + ' copy');
    const nid = uid('d');
    put(nid, attach(data));
    return nid;
  }
  // A new design of `type` (a bag style or a garment), with the person and
  // fabrics the latest design of that family used.
  function create(category, type) {
    const s = hydrate({ category, units: settings.units, denom: settings.denom });
    const last = designs().find((e) => e.category === category);
    if (category === 'apparel') {
      const tpl = { vest: 'windVest', thermal: 'thermalJacket' }[type];
      if (tpl) A.applyTemplate(s.ap, tpl);
      s.ap.garment = type;
      if (last && lib.people.some((x) => x.id === last.refs.person)) s.ap.profileId = last.refs.person;
    } else {
      Object.assign(s, S.PRESETS[type], { style: type });
      const prev = last && load(last.id);
      if (prev) BD.bagFabrics.ROLES.forEach((r) => { if (prev[r.key]) s[r.key] = prev[r.key]; });
    }
    s.name = S.defaultName(s);
    const id = uid('d');
    put(id, attach(strip(s)));
    return id;
  }
  // Open a saved .json design: its library items join the library.
  function importFile(raw) {
    const id = uid('d');
    put(id, attach(importDesign(raw)));
    return id;
  }
  // A design file in the old shape, carrying copies of what it uses so it
  // opens in any browser (and in older copies of the app).
  function exportDesign(s) {
    const d = clone(s), r = refsOf(s);
    delete d._cache;
    d.ap.fabricLibrary = d.ap.fabricLibrary.filter((f) => r.fabrics.includes(f.id));
    d.ap.customFits = d.ap.customFits.filter((f) => r.fits.includes(f.id));
    return d;
  }

  // ---- Library ----
  // Designs using a library item; kind is 'person', 'fabrics' or 'fits'.
  function usage(kind, id) {
    return designs().filter((e) => e.refs && (kind === 'person' ? e.refs.person === id : (e.refs[kind] || []).includes(id)));
  }
  function addPerson(block, name) {
    const p = Object.assign(A.measure.blank(block || 'mens'), { id: uid('p') });
    p.name = uniqueName(lib.people, name || p.name);
    lib.people.push(p);
    saveLibrary();
    return p;
  }
  function addFabric() {
    const f = { id: uid('f'), name: uniqueName(lib.fabrics, 'New fabric'), kind: 'knit', stretchH: 40, stretchV: 30, thickness: 0.5, permeability: 'med', width: 1500 };
    lib.fabrics.push(f);
    saveLibrary();
    return f;
  }
  // A copy of a person, fabric or fit (built-in fits included); kind as in usage().
  function copy(kind, item) {
    const items = lib[kind === 'person' ? 'people' : kind];
    const c = Object.assign(clone(item), { id: uid(kind === 'fits' ? 'fit' : kind[0]) });
    c.name = uniqueName(items, item.name.replace(/ \(copy( \d+)?\)$/, '') + ' (copy)');
    delete c.calibrated;
    if (kind === 'fits' && !c.baseId) c.baseId = A.fit.PRESETS[item.id] ? item.id : 'race';
    items.push(c);
    saveLibrary();
    return c;
  }
  // Remove an item nothing uses. Returns the designs that still use it (then nothing is removed).
  function removeItem(kind, id) {
    const users = usage(kind, id);
    if (users.length) return users;
    const items = lib[kind === 'person' ? 'people' : kind];
    const i = items.findIndex((x) => x.id === id);
    if (i >= 0) items.splice(i, 1);
    saveLibrary();
    return [];
  }

  // ---- Maker profile and build notes (KEV-392) ----
  // Who is sewing: plain data, no DOM, so an agent can read it (maker(), builds()).
  const SKILLS = ['beginner', 'intermediate', 'advanced'];
  const ZIPPERS = ['#3', '#4.5', '#5', '#8', '#10'];            // coil zipper sizes bought by the yard
  const WEBBING = [10, 15, 20, 25, 38, 50];                      // webbing widths, mm (3/8" … 2")
  const MAKER_DEF = { skill: '', machine: { kind: '', layers: 0, model: '' }, notions: { zippers: [], webbing: [], other: '' }, notes: '' };
  let makerData = clone(MAKER_DEF);
  const str = (v) => (typeof v === 'string' ? v : '');
  function cleanMaker(m) {
    m = m && typeof m === 'object' ? m : {};
    const mc = m.machine && typeof m.machine === 'object' ? m.machine : {}, n = m.notions && typeof m.notions === 'object' ? m.notions : {};
    const layers = Number(mc.layers);
    return {
      skill: SKILLS.includes(m.skill) ? m.skill : '',
      machine: { kind: ['domestic', 'industrial'].includes(mc.kind) ? mc.kind : '', layers: layers > 0 ? Math.round(layers) : 0, model: str(mc.model) },
      notions: {
        zippers: (list(n.zippers) || []).filter((z) => typeof z === 'string' && z),
        webbing: (list(n.webbing) || []).map(Number).filter((w) => w > 0),
        other: str(n.other)
      },
      notes: str(m.notes)
    };
  }
  // The maker profile, with the app's units (the preferred units) beside it. A copy.
  function maker() { return Object.assign(clone(makerData), { units: settings.units, denom: settings.denom }); }
  // Merge changes into the profile and save it (units go to settings, the app-wide switch).
  function setMaker(o) {
    o = o || {};
    if (o.units === 'in' || o.units === 'mm') setSettings({ units: o.units });
    const m = clone(makerData);
    if ('skill' in o) m.skill = o.skill;
    if (o.machine) Object.assign(m.machine, o.machine);
    if (o.notions) Object.assign(m.notions, o.notions);
    if ('notes' in o) m.notes = o.notes;
    makerData = cleanMaker(m);
    return write(K.maker, makerData);
  }
  // A design's build notes: { worked, change, updated } or null when there are none.
  // Takes a design id or a state.
  function buildNotes(d) {
    const s = typeof d === 'string' ? load(d) : d, b = s && s.buildNotes;
    if (!b || typeof b !== 'object') return null;
    const n = { worked: str(b.worked).trim(), change: str(b.change).trim(), updated: Number(b.updated) || 0 };
    return n.worked || n.change ? n : null;
  }
  // Set a state's build notes (the caller saves the design as usual).
  function setBuildNotes(s, o) {
    const b = Object.assign({ worked: '', change: '', updated: 0 }, s.buildNotes || {}, o, { updated: Date.now() });
    s.buildNotes = { worked: str(b.worked), change: str(b.change), updated: b.updated };
    return s.buildNotes;
  }
  // Every design with build notes, newest first: [{ id, name, category, type, worked, change, updated }].
  function builds() {
    return designs().map((e) => { const n = buildNotes(e.id); return n && Object.assign({ id: e.id, name: e.name, category: e.category, type: e.type }, n); }).filter(Boolean);
  }

  // ---- Start-up and migration ----
  // The v1 autosave held a bag and a top side by side (the header switch
  // flipped between them). The family not on screen is kept too, if edited.
  const AP_SKIP = new Set(['fabricLibrary', 'customFits', 'profile', 'profileId', 'template', 'calibReport']);
  function otherFamily(s) {
    const D = S.DEFAULTS, toTop = s.category !== 'apparel';
    const bagKeys = S.SECTIONS.filter((x) => x.cat === 'bags' || x.title === 'Design').flatMap((x) => (x.fields || []).map((f) => f.key))
      .filter((k) => !k.startsWith('ap.')).concat(['pockets', 'fabricWidth', 'liningWidth']);
    const edited = toTop
      ? Object.keys(D.ap).some((k) => !AP_SKIP.has(k) && canon(s.ap[k]) !== canon(D.ap[k])) || !!s.ap.profileId || !samePerson(s.ap.profile, D.ap.profile)
      : bagKeys.some((k) => canon(s[k]) !== canon(D[k]));
    if (!edited) return null;
    const o = clone(s);
    o.category = toTop ? 'apparel' : 'bags';
    o.name = S.defaultName(o);
    return o;
  }

  function migrate() {
    const fabs = list(read(K.fabrics));
    lib.fabrics = fabs && fabs.length ? fabs : clone(A.fabrics.LIBRARY);
    BAG_FABRICS.forEach((f) => { if (!lib.fabrics.some((x) => x.id === f.id)) lib.fabrics.push(clone(f)); });
    lib.fits = list(read(K.fits)) || [];
    lib.people = (list(read(K.people)) || []).filter((x) => x && x.id && x.m);
    index = [];
    const v1 = read(K.v1);
    if (v1 && typeof v1 === 'object') {
      Object.assign(settings, { units: v1.units === 'mm' ? 'mm' : 'in', denom: v1.denom === 8 ? 8 : 16 });
      const old = hydrate(v1), other = otherFamily(old);
      put(uid('d'), attach(importDesign(old)));
      if (other) put(uid('d'), attach(importDesign(other)));
    }
    write(K.settings, settings);
    saveLibrary();
    writeIndex();
  }

  // Open storage (localStorage, or memory() when the browser blocks it).
  // Returns true when this start migrated the old single autosave.
  function init(storage) {
    db = storage;
    api.current = null;
    makerData = cleanMaker(read(K.maker));
    const idx = read(K.index);
    if (!(idx && Array.isArray(idx.designs))) { migrate(); return true; }
    index = idx.designs;
    const fabs = list(read(K.fabrics));
    lib.fabrics = fabs && fabs.length ? fabs : defaultFabrics();
    lib.fits = list(read(K.fits)) || [];
    lib.people = list(read(K.people)) || [];
    Object.assign(settings, read(K.settings) || {});
    return false;
  }
  const opened = () => db !== null;
  function setSettings(o) { Object.assign(settings, o); return write(K.settings, settings); }

  return Object.assign(api, {
    KEYS: K, BAG_FABRICS, memory, init, opened, hydrate, attach, detach, derive, refsOf, importDesign, importFile, exportDesign,
    put, legacy, load, designs, entry, remove, duplicate, create, usage, addPerson, addFabric, copy, removeItem, saveLibrary, setSettings,
    MAKER: { SKILLS, ZIPPERS, WEBBING }, maker, setMaker, buildNotes, setBuildNotes, builds
  });
})();
