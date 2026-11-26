// Agent API (KEV-389): the app's maths and judgement as plain calls, for any
// AI (or person) driving the app from the command line (tools/seam.js) or a
// script. No DOM. The rule: the app does every size, check and total; a
// caller only chooses settings and reads the answers.
//
//   describe()        JSON Schema of a design, built from BD.schema.SECTIONS
//   design(raw)       a design file (or bare design) → working state, as the app opens it
//   check(p)          { ok, errors, warnings, seams }, each problem { field, problem, fix }
//   summary(p|result) pieces, finished and inside size, volume, yardage, notions, checks
//   fits(p, items)    does each L × W × H item fit inside, and with how much room
//   sizeFor(p, items) items (+ how snug) → inside size with room → W/H/D (BD.know)
//   starts()          starting points by use; start(id, items) a design from one
//   preview(p, o)     { pieces, mockup } SVG strings
//   compare(a, b)     what changed, and which settings shape each changed piece
//   pdf(p, kind)      Promise<ArrayBuffer>: 'pattern' (default) or 'spec'
//   create(type)      a new design, as the app's New makes it; set(p, key, value)
//   file(p)           the design as a .json file the app opens
//   steps(p, at)      the sewing steps in order (bags); with `at`, that step, the next and what's left
//   sew(p)            sew the pieces up on paper (BD.sew): { ok, errors, warnings, sewn }, each
//                     problem { seam | piece, problem, fix }
//
// All lengths in and out are millimetres. Text the engine writes (specs,
// warnings) follows the design's display units.
window.BD = window.BD || {};

BD.agent = (function () {
  const S = BD.schema, IN = 25.4;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const val = (fn, p) => (typeof fn === 'function' ? fn(p) : fn);
  const r1 = (x) => (x == null || !isFinite(x) ? x : Math.round(x * 10) / 10);
  const getVal = (p, key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), p);
  function setVal(p, key, v) {
    const parts = key.split('.');
    let o = p;
    for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]] = (o[parts[i]] && typeof o[parts[i]] === 'object') ? o[parts[i]] : {};
    o[parts[parts.length - 1]] = v;
  }

  // ---- Designs ----

  // The Library lives in BD.store; outside the app it is kept in memory (in
  // the app, js/handoff.js, the store is already open on the browser's).
  let ready = false;
  function library() {
    if (!ready) { if (!BD.store.opened()) BD.store.init(BD.store.memory()); ready = true; }
    return BD.store;
  }
  const isState = (p) => p && p.ap && Array.isArray(p.ap.fabricLibrary) && p.ap.fabricLibrary === BD.store.lib.fabrics;
  // A design file ({ app, version, design }) or a bare design → a working
  // state, exactly as the app's File → Open makes it (missing settings take
  // their defaults; fabrics it carries join the Library).
  function design(raw) {
    const st = library();
    if (isState(raw)) return raw;
    const d = raw && raw.design && typeof raw.design === 'object' ? raw.design : (raw || {});
    return own(st.attach(st.importDesign(clone(d))));
  }
  // In the app a design edits the Library's person in place; here each design
  // keeps its own copy, so changing one never changes another.
  function own(s) {
    if (s.ap && s.ap.profile) s.ap.profile = clone(s.ap.profile);
    return s;
  }
  // A new design of a type (pouch, tote, rolltop, sling, hippack; jersey, vest,
  // thermal), as Home's New makes it: the type's preset sizes.
  function create(type) {
    const st = library(), cat = S.TYPE_NAMES[type] && !S.PRESETS[type] ? 'apparel' : 'bags';
    if (cat === 'bags' && !S.PRESETS[type]) throw new Error(`Unknown type "${type}". Bags: ${Object.keys(S.PRESETS).join(', ')}; tops: jersey, vest, thermal.`);
    const id = st.create(cat, type), s = own(st.attach(st.load(id)));
    st.remove(id);
    return s;
  }
  // The .json file the app's Save as file writes (it opens in any browser).
  const file = (p) => ({ app: 'bag-designer', version: 1, design: BD.store.exportDesign(design(p)) });

  // One engine run. Errors come back as { error }, never thrown.
  function run(p) {
    p = design(p);
    try { return BD.engine.compute(p); } catch (e) { return { error: String(e && e.message || e), p }; }
  }
  const isResult = (x) => x && Array.isArray(x.pieces) && x.layouts && x.p;

  // ---- The schema ----

  const shown = (x, p) => (!x.cat || x.cat === (p.category || 'bags')) && (!x.show || x.show(p));
  const familyOf = (p) => (p.category === 'apparel' ? 'apparel' : 'bags');

  // Sensible ranges (mm unless the field says otherwise): outside them check()
  // warns that the number may be in the wrong unit or unusual. The keys must
  // be fields in SECTIONS (a test holds them to it).
  const RANGES = {
    W: [50, 800], H: [30, 800], D: [10, 400], baseDiameter: [50, 500], baseL: [50, 600], baseWd: [30, 400],
    cornerRadius: [0, 150], gussetTop: [0, 400], gussetSide: [0, 400], gussetBase: [0, 400], frontInset: [0, 60], frontInsetPct: [0, 20],
    sa: [3, 25], bindTape: [12, 50], bindOverlap: [0, 25], liningEase: [0, 10],
    zipTape: [0, 50], zipReveal: [0, 10], tabLength: [10, 60], zipDrop: [0, 300], baseGusset: [0, 600],
    hemDepth: [10, 80], hemTurn: [0, 25], channelWidth: [10, 60], rollAllowance: [50, 200], rollStrapLength: [30, 200],
    webWidth: [10, 50], handleCount: [0, 4], handleLength: [150, 1500], handleAttach: [15, 80], handleSpacing: [30, 400],
    loopCount: [0, 8], loopLength: [15, 100], strapLength: [600, 1600],
    packStrapLength: [500, 1200], packStrapWidth: [20, 80], packAnchorSpacing: [60, 300], packAnchorDrop: [0, 250],
    anchorDrop: [0, 300], anchorAngle: [0, 60], strapPadLength: [0, 500], strapPadWidth: [25, 100], backPocketTop: [0, 150], gearLoops: [0, 4], beltMin: [500, 1300], beltMax: [600, 1800], expandDepth: [10, 150],
    orgCells: [2, 6], cutGap: [0, 20], waste: [0, 50], reliefRadius: [10, 100], rollLength: [0, 5000],
    'ap.sa': [0, 15], 'ap.posture': [0, 100], 'ap.collarHeight': [0, 100], 'ap.dropTail': [0, 100], 'ap.lengthAdj': [-100, 150],
    'ap.pocketHeight': [100, 300], 'ap.bindWidth': [6, 20], 'ap.bindReduction': [0, 20], 'ap.shortSleeve': [100, 350]
  };

  // The designs each field is judged on: every bag style (and its constructions
  // or bases) and every garment, at their preset values.
  function variants() {
    const bags = [];
    for (const style of ['pouch', 'tote']) for (const c of ['endPanels', 'wrapGusset', 'boxedCorners']) bags.push([`${style}/${c}`, create(style), { construction: c }]);
    for (const b of ['round', 'oval', 'rect', 'boxedCorners']) bags.push([`rolltop/${b}`, create('rolltop'), { baseShape: b }]);
    bags.push(['sling', create('sling'), {}], ['hippack', create('hippack'), {}]);
    const apparel = ['jersey', 'vest', 'thermal'].map((g) => [g, create(g), {}]);
    const make = ([name, p, o]) => ({ name, p: Object.assign(p, o) });
    return { bags: bags.map(make), apparel: apparel.map(make) };
  }

  // Every plain field of a family: { key, fd, sec }.
  function fieldList(family) {
    const out = [], seen = new Set();
    for (const sec of S.SECTIONS) {
      if (!sec.fields || (sec.cat && sec.cat !== family)) continue;
      for (const fd of sec.fields) {
        if ((fd.cat && fd.cat !== family) || seen.has(fd.key)) continue;
        if (family === 'bags' && /^ap\./.test(fd.key)) continue;
        if (family === 'apparel' && !/^ap\./.test(fd.key) && !sec.place) continue;
        seen.add(fd.key);
        out.push({ key: fd.key, fd, sec });
      }
    }
    return out;
  }
  const fieldShown = (f, p) => shown(f.sec, p) && shown(f.fd, p);
  const stepOf = (f, p) => (f.sec.place === 'make' || f.sec.place === 'layout' ? f.sec.place : val(f.sec.group, p));
  const optionsOf = (fd, p) => (val(fd.options, p) || []).map((o) => ({ value: fd.num ? Number(o[0]) : o[0], label: o[1] }));

  // The values to try a setting at when asking what it switches on.
  function nudges(f, p) {
    const v = getVal(p, f.key), t = f.fd.type;
    if (t === 'bool') return [!v];
    if (t === 'select') return Array.isArray(f.fd.options) ? optionsOf(f.fd, p).map((o) => o.value).filter((o) => String(o) !== String(v)) : [];
    if (t === 'int') return [v > 0 ? 0 : 1];
    if (t === 'len' || t === 'num') return [v > 0 ? 0 : 25];
    return [];
  }
  const NOT_SWITCHES = new Set(['style', 'category', 'construction', 'baseShape', 'ap.garment', 'ap.template']);

  // Per field: the variants it shows on, and single changes that switch it on
  // where it doesn't.
  function reach(family, list, vs) {
    const out = Object.fromEntries(list.map((f) => [f.key, { on: [], when: {} }]));
    for (const v of vs) {
      const hidden = list.filter((f) => !fieldShown(f, v.p));
      list.filter((f) => !hidden.includes(f)).forEach((f) => out[f.key].on.push(v.name));
      if (!hidden.length) continue;
      for (const c of list) {
        if (NOT_SWITCHES.has(c.key) || !fieldShown(c, v.p)) continue;
        for (const x of nudges(c, v.p)) {
          const q = clone(v.p);
          q.ap.fabricLibrary = v.p.ap.fabricLibrary; q.ap.customFits = v.p.ap.customFits;
          setVal(q, c.key, x);
          for (const f of hidden) {
            let on = false;
            try { on = fieldShown(f, q); } catch (e) { on = false; }
            if (!on) continue;
            const cond = `${c.key} = ${JSON.stringify(x)}`;
            (out[f.key].when[cond] = out[f.key].when[cond] || []).push(v.name);
          }
        }
      }
    }
    return out;
  }

  // Distinct values of fn over the variants a field shows on: one value, or { variant: value }.
  function perVariant(vs, names, fn) {
    const by = {};
    vs.filter((v) => names.includes(v.name)).forEach((v) => { let x; try { x = fn(v.p); } catch (e) { x = undefined; } if (x !== undefined && x !== '') by[v.name] = x; });
    const vals = [...new Set(Object.values(by).map((x) => JSON.stringify(x)))];
    return vals.length <= 1 ? (vals.length ? JSON.parse(vals[0]) : undefined) : by;
  }

  const STEP_NAMES = () => Object.fromEntries(Object.entries(S.GROUPS).map(([fam, g]) => [fam, g.map((x) => ({ id: x[0], label: x[2] || x[1] }))]));

  function property(f, vs, r) {
    const names = r.on.length ? r.on : Object.values(r.when).flat().concat(vs.map((v) => v.name)).filter((n, i, a) => a.indexOf(n) === i);
    const any = vs.find((v) => names.includes(v.name)) || vs[0];
    const fd = f.fd, t = fd.type;
    const o = {};
    if (t === 'len') Object.assign(o, { type: 'number', minimum: 0, 'x-unit': 'mm' });
    else if (t === 'lenSigned') Object.assign(o, { type: 'number', 'x-unit': 'mm' });
    else if (t === 'int') Object.assign(o, { type: 'integer', minimum: 0 });
    else if (t === 'num') Object.assign(o, { type: 'number' }, fd.unit ? { 'x-unit': fd.unit } : {});
    else if (t === 'bool') o.type = 'boolean';
    else if (t === 'select') {
      const opts = perVariant(vs, names, (p) => optionsOf(fd, p));
      const list = Array.isArray(opts) ? opts : [...new Map(Object.values(opts || {}).flat().map((x) => [x.value, x])).values()];
      o.type = list.length && typeof list[0].value === 'number' ? 'number' : 'string';
      o.enum = list.map((x) => x.value);
      o['x-options'] = list;
    }
    const label = perVariant(vs, names, (p) => val(fd.label, p));
    const help = perVariant(vs, names, (p) => val(fd.help, p));
    o.title = typeof label === 'string' ? label : val(fd.label, any.p);
    if (typeof label === 'object') o['x-labels'] = label;
    if (help) o.description = typeof help === 'string' ? help : Object.values(help)[0];
    const tidy = (x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x);   // 9.524999… → 9.525
    const def = perVariant(vs, names, (p) => tidy(getVal(p, f.key)));
    if (def !== undefined && (typeof def !== 'object' || Array.isArray(def))) o.default = def;
    else if (def !== undefined) o['x-defaults'] = def;
    if (RANGES[f.key]) o['x-range'] = RANGES[f.key];
    o['x-step'] = stepOf(f, any.p);
    o['x-section'] = f.sec.title;
    if (f.sec.place === 'make' || f.sec.place === 'layout') o['x-appliesTo'] = 'all';
    else o['x-appliesTo'] = r.on.length === vs.length ? 'all' : r.on;
    const when = Object.entries(r.when).map(([cond, on]) => ({ set: cond, on }));
    if (when.length) o['x-alsoWhen'] = when;
    return o;
  }

  // The settings that aren't plain fields: pockets, fabric per piece, the person.
  function extras(vs) {
    const lens = (keys) => Object.fromEntries(keys.map(([k, t]) => [k, { type: 'number', minimum: 0, 'x-unit': 'mm', title: t }]));
    const bagPieces = {};
    vs.bags.forEach((v) => { const list = BD.bagFabrics.pieces(v.p); if (list.length) bagPieces[v.name] = list.map((pc) => pc.id); });
    return {
      pockets: {
        type: 'array', title: 'Pockets', 'x-step': 'hardware', 'x-appliesTo': 'all',
        description: 'Patch pockets on a face, placed from its top edge.',
        items: { type: 'object', required: ['type', 'panel', 'w', 'h', 'offset'], properties: Object.assign({
          type: { type: 'string', enum: ['slip', 'zip'], 'x-options': [{ value: 'slip', label: 'Slip pocket' }, { value: 'zip', label: 'Zip pocket' }] },
          panel: { type: 'string', enum: ['front', 'back'] },
          fabric: { type: 'string', enum: BD.bagFabrics.POCKET_ROLES, default: 'shell' }
        }, lens([['w', 'Width'], ['h', 'Height'], ['offset', 'Down from top']])) }
      },
      pieceFabrics: {
        type: 'object', title: 'Fabric per piece', 'x-step': 'seams', 'x-appliesTo': 'all',
        description: 'Piece id → fabric role. Pieces not listed are cut from shell.',
        additionalProperties: { type: 'string', enum: BD.bagFabrics.PIECE_ROLES }, 'x-pieces': bagPieces
      }
    };
  }
  function person() {
    const A = BD.apparel.measure;
    const m = {};
    A.FIELDS.forEach(([k, label, req, help, only, kind]) => {
      m[k] = Object.assign({ type: 'number', minimum: 0, title: label, 'x-unit': kind === 'deg' ? '°' : 'mm' }, help ? { description: help } : {},
        only ? { 'x-block': only } : {}, req ? { 'x-required': true } : { 'x-optional': '0 = derived' });
    });
    return {
      type: 'object', title: 'Body measurements', 'x-step': 'body',
      properties: { name: { type: 'string' }, block: { type: 'string', enum: ['mens', 'womens'] }, m: { type: 'object', properties: m } }
    };
  }

  let described = null;
  // The JSON Schema of a design file's `design`. Field facts (x-…) say where
  // it lives in the app, which styles it applies to and when it switches on.
  function describe() {
    if (described) return clone(described);
    const vs = variants();
    const props = {
      name: { type: 'string', title: 'Design name' },
      category: { type: 'string', enum: ['bags', 'apparel'], default: 'bags' },
      units: { type: 'string', enum: ['in', 'mm'], default: S.DEFAULTS.units, description: 'Display units for text only; every number is mm.' },
      denom: { type: 'integer', enum: [8, 16], default: S.DEFAULTS.denom, description: 'Inch fraction shown in text' }
    };
    const ap = {};
    for (const fam of ['bags', 'apparel']) {
      const list = fieldList(fam), r = reach(fam, list, vs[fam]);
      for (const f of list) {
        const pr = property(f, vs[fam], r[f.key]);
        if (/^ap\./.test(f.key)) ap[f.key.slice(3)] = pr;
        else if (props[f.key]) Object.assign(props[f.key], { 'x-appliesTo': 'all' });
        else props[f.key] = Object.assign(pr, fam === 'apparel' ? { 'x-family': 'apparel' } : {});
      }
    }
    Object.assign(props, extras(vs));
    ap.profile = person();
    props.ap = { type: 'object', title: 'Cycling top settings (category apparel)', properties: ap };
    described = {
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      title: 'Seam Allowance design',
      description: 'A design file is { "app": "bag-designer", "version": 1, "design": {…} }. Every length is millimetres. ' +
        'Leave a setting out to use its default. x-appliesTo lists the styles a setting works on; x-alsoWhen the single changes that switch it on. ' +
        'Change settings, then run check: the app does every size, total and judgement.',
      type: 'object',
      properties: props,
      'x-steps': Object.assign(STEP_NAMES(), { make: 'PDF settings', layout: 'Fabric layout' }),
      'x-types': { bags: Object.keys(S.PRESETS), apparel: ['jersey', 'vest', 'thermal'] },
      'x-presets': clone(S.PRESETS)
    };
    return clone(described);
  }

  // Schema entry for a dotted key (pockets.0.w → the pocket item's w).
  function propOf(schema, key) {
    let o = { properties: schema.properties };
    for (const part of key.split('.')) {
      if (!o) return null;
      if (o.type === 'array') { o = /^\d+$/.test(part) ? o.items : null; continue; }
      o = (o.properties && o.properties[part]) || (o.additionalProperties && typeof o.additionalProperties === 'object' ? o.additionalProperties : null);
    }
    return o;
  }

  // ---- Checks ----

  const close = (a, b) => {   // edit distance, for "did you mean"
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1].toLowerCase() === b[j - 1].toLowerCase() ? 0 : 1));
    return d[a.length][b.length];
  };
  const inches = (mm) => `${Math.round(mm / IN * 100) / 100} in`;

  // Engine warnings → the setting that answers them.
  const WARN_FIELDS = [
    [/Zipper panel strips are only/, 'D'], [/zipper gusset is narrower/, 'gussetTop'], [/taper puts the zipper on a cone/, 'frontInsetPct'],
    [/Roll zone/, 'rollAllowance'], [/strap tabs below the zipper/, 'zipDrop'], [/organiser|left out of/, 'organiser'],
    [/Binding tape is very narrow/, 'bindTape'], [/wider than the lining fabric/, 'liningFabric'], [/wider than the contrast fabric/, 'contrastFabric'],
    [/wider than the mesh fabric/, 'meshFabric'], [/wider than the padding fabric/, 'paddingFabric'], [/wider than the .* fabric/, 'shellFabric']
  ];
  const fixOf = (msg) => { const i = msg.indexOf(' — '); return i > 0 ? msg.slice(i + 3).replace(/^./, (c) => c.toUpperCase()).replace(/\.?$/, '.') : 'Change the setting it names, then check again.'; };

  // Leaves of a raw design, as dotted keys (arrays and maps whole).
  function leaves(o, pre, out) {
    out = out || [];
    for (const [k, v] of Object.entries(o || {})) {
      const key = pre ? `${pre}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v) && (key === 'ap' || key === 'ap.profile' || key === 'ap.profile.m')) leaves(v, key, out);
      else out.push([key, v]);
    }
    return out;
  }
  // Keys a file may carry that aren't settings (Library copies, app state).
  const QUIET = /^(_cache|ap\.(fabricLibrary|customFits|calib|calibReport|handles|blocks|panels|turnOfCloth|profileId|template|profile\.id)|shellFabric|liningFabric|contrastFabric|meshFabric|paddingFabric|fabricWidth|liningWidth|app|version|placements(\..*)?|buildNotes(\..*)?|bagHandles(\..*)?|brief(\..*)?)$/;

  // Structured problems with a design: errors stop it drafting or sewing
  // (a seam that doesn't match is an error); warnings are worth a look.
  function check(raw) {
    const schema = describe(), errors = [], warnings = [];
    const src = raw && raw.design && typeof raw.design === 'object' ? raw.design : (raw || {});
    const p = design(raw), fam = familyOf(p);
    const fields = Object.fromEntries(fieldList(fam).map((f) => [f.key, f]));
    const add = (list, field, problem, fix) => list.push({ field, problem, fix });

    // What the file says, field by field.
    const all = Object.keys(schema.properties).concat(Object.keys(schema.properties.ap.properties).map((k) => 'ap.' + k));
    for (const [key, v] of leaves(isState(src) ? {} : src)) {
      if (QUIET.test(key) || (fam === 'bags' && /^ap\./.test(key))) continue;
      const pr = propOf(schema, key);
      // Settings the app keeps that have no field of their own (a saved file carries them all).
      if (!pr && getVal(S.DEFAULTS, key) !== undefined) continue;
      if (!pr) {
        const near = all.map((k) => [k, close(key, k)]).sort((a, b) => a[1] - b[1])[0];
        add(warnings, key, `"${key}" is not a setting, so it is ignored.`, near && near[1] <= 3 ? `Did you mean "${near[0]}"? Run describe for the settings.` : 'Remove it. Run describe for the settings.');
        continue;
      }
      if (pr.enum && !pr.enum.some((e) => String(e) === String(v))) {
        add(errors, key, `"${key}" is ${JSON.stringify(v)}, which isn't one of its choices.`, 'Use one of: ' + (pr['x-options'] || pr.enum.map((e) => ({ value: e }))).map((o) => JSON.stringify(o.value) + (o.label ? ` (${o.label})` : '')).join(', ') + '.');
      } else if ((pr.type === 'number' || pr.type === 'integer') && !pr.enum && typeof v !== 'number') {
        add(errors, key, `"${key}" is ${JSON.stringify(v)}, not a number.`, pr['x-unit'] === 'mm' ? 'Give the length as a number of millimetres.' : 'Give a number.');
      } else if (pr.type === 'number' && pr.minimum != null && v < pr.minimum) {
        add(errors, key, `"${key}" is ${v}, below ${pr.minimum}.`, `Use ${pr.minimum} or more.`);
      } else if (pr.type === 'boolean' && typeof v !== 'boolean') {
        add(errors, key, `"${key}" is ${JSON.stringify(v)}, not true or false.`, 'Use true or false.');
      } else if (fields[key] && !fieldShown(fields[key], p) && JSON.stringify(v) !== JSON.stringify(getVal(S.DEFAULTS, key))) {
        const when = (pr['x-alsoWhen'] || []).map((w) => w.set);
        const on = Array.isArray(pr['x-appliesTo']) && pr['x-appliesTo'].length ? `It works on ${pr['x-appliesTo'].join(', ')}` : '';
        add(warnings, key, `"${key}" (${pr.title}) has no effect on this design.`, [on, when.length ? `it switches on with ${when.join(' or ')}` : ''].filter(Boolean).join('; ') + (on || when.length ? '.' : 'Remove it.'));
      }
    }

    // Values outside the usual range (often a number in inches, not mm).
    for (const f of Object.values(fields)) {
      const rg = RANGES[f.key], v = getVal(p, f.key);
      if (!rg || typeof v !== 'number' || !fieldShown(f, p) || (v >= rg[0] && v <= rg[1])) continue;
      if (errors.some((e) => e.field === f.key)) continue;
      const mm = f.fd.type === 'len' || f.fd.type === 'lenSigned';
      add(warnings, f.key, `${val(f.fd.label, p)} is ${r1(v)}${mm ? ' mm' : ''}, outside the usual ${rg[0]}–${rg[1]}${mm ? ' mm' : ''}.`,
        mm ? `Lengths are millimetres (${r1(v)} mm = ${inches(v)}). Check the number, or keep it if you mean it.` : 'Check the number, or keep it if you mean it.');
    }
    if (errors.length) return { ok: false, errors, warnings, seams: null };

    // The category's own validation, then a draft.
    const cat = BD.categories[p.category || 'bags'];
    const bad = cat && cat.validate ? cat.validate(p) : null;
    if (bad) {
      const k = (bad.match(/^"([^"]+)"/) || [])[1];
      const m = BD.apparel.measure.FIELDS.find((x) => bad.startsWith(x[1] + ' '));
      const field = k || (m ? `ap.profile.m.${m[0]}` : null);
      add(errors, field, bad, k ? `Set "${k}" to a length above 0 (mm).` : m ? `Enter the ${m[1].toLowerCase()} in mm.` : 'Fix the body measurements.');
      return { ok: false, errors, warnings: warnings.filter((w) => w.field !== field), seams: null };
    }
    const r = run(p);
    if (r.error) {
      add(errors, null, r.error, 'The app could not draft this. Undo the last change, then check again.');
      return { ok: false, errors, warnings, seams: null };
    }
    const failed = r.checks.filter((c) => !c.ok);
    failed.forEach((c) => add(errors, null, c.message, 'The two sides of this seam don\'t match, so it won\'t sew flat. Undo the last change, or change a setting that shapes these pieces (compare lists them), then check again.'));
    const msgs = new Set(failed.map((c) => c.message));
    r.warnings.filter((w) => !msgs.has(w)).forEach((w) => {
      const hit = WARN_FIELDS.find(([re]) => re.test(w));
      add(warnings, hit ? hit[1] : null, w, fixOf(w));
    });
    // Design know-how beyond the seam maths (BD.know): contents, opening, handles, pockets, zipper, layers.
    if (BD.know) BD.know.warnings(p, BD.store.maker()).forEach((w) => warnings.push(w));
    return { ok: !errors.length, errors, warnings, seams: { checked: r.checks.length, passed: r.checks.length - failed.length, failed: failed.length } };
  }

  // ---- Summary ----

  // The space inside a bag, as a box (or a base shape for a roll-top) in mm.
  // Conservative: the narrowest gusset width, the smaller (front) face, the
  // lining's size when lined. Drafted bag walls are thin, so finished = inside
  // otherwise.
  function inside(p) {
    if (familyOf(p) !== 'bags') return null;
    const e = p.seamFinish === 'lined' ? (p.liningEase || 0) : 0;
    if (p.style === 'rolltop') {
      const base = p.baseShape === 'round' ? { shape: 'round', diameter: p.baseDiameter - e }
        : p.baseShape === 'oval' ? { shape: 'oval', length: p.baseL - e, width: p.baseWd - e }
          : { shape: 'rect', length: p.baseL - e, width: p.baseWd - e, cornerRadius: p.baseShape === 'rect' ? Math.max(0, p.cornerRadius - e / 2) : 0 };
      return Object.assign(base, { height: p.H - e, note: 'Usable height below the roll zone.' });
    }
    const wrapped = p.style === 'sling' || p.style === 'hippack' || p.construction === 'wrapGusset';
    const t = wrapped ? BD.gusset.inset(p) : 0;
    // Curve handle edits (BD.bagEdits) change a width or the corners from the settings'.
    const dE = (k) => (wrapped ? BD.bagEdits.delta(p, k) : 0);
    const depth = wrapped ? Math.min(...[['gussetTop', 'top'], ['gussetSide', 'side'], ['gussetBase', 'base']].map(([k, e]) => (p[k] > 0 ? p[k] : p.D) + dE('gusset.' + e))) : p.D;
    const rEdit = Math.max(dE('corner.base'), p.style === 'tote' ? -Infinity : dE('corner.top'));
    const notes = [];
    if (t > 0) notes.push('front face size (the bag tapers to it)');
    if (wrapped && depth < p.D) notes.push('narrowest gusset width');
    if (e) notes.push('lining size');
    return {
      shape: 'box', length: p.W - e - 2 * t, height: p.H - e - 2 * t, depth: depth - e,
      cornerRadius: wrapped ? Math.max(0, p.cornerRadius + rEdit - t - e / 2) : 0,
      note: notes.length ? `Conservative: ${notes.join(', ')}.` : 'Finished size (seam line to seam line).'
    };
  }
  function finished(p) {
    if (familyOf(p) !== 'bags') return null;
    if (p.style === 'rolltop') {
      return p.baseShape === 'round' ? { base: 'round', diameter: p.baseDiameter, height: p.H, rollZone: p.closure === 'rolltop' ? p.rollAllowance : 0 }
        : { base: p.baseShape, length: p.baseL, width: p.baseWd, height: p.H, rollZone: p.closure === 'rolltop' ? p.rollAllowance : 0 };
    }
    return { length: p.W, height: p.H, depth: p.D };
  }

  const KINDS = [['zipper', /zipper(?! pull)/i], ['webbing', /webbing/i], ['binding', /binding/i], ['elastic', /elastic/i], ['cord', /cord(?! lock)/i]];
  function notions(r) {
    const list = r.hardware.map((h) => ({ item: h.item, qty: h.qty, length: h.length ? r1(h.length) : null, total: h.length ? r1(h.length * (h.qty || 1)) : null, note: h.note || '' }));
    const totals = {};
    list.forEach((h) => {
      const k = (KINDS.find(([, re]) => re.test(h.item) && h.total) || [])[0];
      if (!k) return;
      const t = totals[k] = totals[k] || { length: 0, pieces: 0 };
      t.length = r1(t.length + h.total); t.pieces += h.qty || 1;
    });
    return { list, totals };
  }

  const tidy = (o) => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? r1(v) : v]));
  // What a design makes: pass a design (or an engine result).
  function summary(x) {
    const r = isResult(x) ? x : run(x);
    const p = r.p;
    if (r.error) return { name: p && p.name, error: r.error };
    const spec = (name) => (r.specs.find((s) => s[0] === name) || [])[1];
    const vol = spec('Volume (approx.)');
    const nt = notions(r);
    return {
      name: p.name, category: p.category || 'bags', type: p.category === 'apparel' ? p.ap.garment : p.style,
      construction: p.category === 'apparel' ? null : p.style === 'rolltop' ? p.baseShape : p.style === 'sling' || p.style === 'hippack' ? 'wrapGusset' : p.construction,
      units: 'mm',
      finished: finished(p), inside: tidy(inside(p)),
      volumeLitres: vol ? Number((vol.match(/[\d.]+/) || [])[0]) : null,
      pieces: r.pieces.filter((pc) => pc.primary !== false).map((pc) => ({
        id: pc.id, name: pc.name, qty: pc.qty, fabric: pc.material, fold: !!pc.fold, pair: !!pc.pair, shaped: !pc.isRect,
        cut: { w: r1(pc.w), h: r1(pc.h) }, finished: { w: r1(pc.finW), h: r1(pc.finH) }
      })),
      fabrics: Object.entries(r.layouts).map(([id, L]) => ({
        role: id, label: r.fabrics[id].label, name: r.fabrics[id].name || r.fabrics[id].label, width: r1(r.fabrics[id].width),
        length: r1(L.length), buy: r1(L.buy), buyYards: Math.round(L.buy / (36 * IN) * 100) / 100, buyMetres: Math.round(L.buy / 10) / 100
      })),
      notions: nt.list, totals: nt.totals,
      checks: { passed: r.checks.filter((c) => c.ok).length, failed: r.checks.filter((c) => !c.ok).length,
        list: r.checks.map((c) => ({ name: c.name, ok: c.ok, a: r1(c.a), b: r1(c.b), diff: r1(c.diff) })) },
      specs: r.specs, warnings: r.warnings
    };
  }

  // ---- Fits ----

  // Does a centred a × b rectangle fit in a w × h rectangle with corner radius r?
  function inRounded(a, b, w, h, r) {
    if (a > w + 1e-6 || b > h + 1e-6) return false;
    const dx = a / 2 - (w / 2 - r), dy = b / 2 - (h / 2 - r);
    return !(dx > 0 && dy > 0) || Math.hypot(dx, dy) <= r + 1e-6;
  }
  const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
  function item(x, i) {
    if (Array.isArray(x)) return { name: `Item ${i + 1}`, dims: x.map(Number) };
    return { name: x.name || `Item ${i + 1}`, dims: [x.L, x.W, x.H].map(Number) };
  }

  // items: [{ name, L, W, H }] or [[l, w, h]] in mm. For each: whether it fits
  // inside, the way it goes in, and the room left along each direction (mm).
  function fits(raw, items) {
    const p = design(raw);
    const box = inside(p);
    if (!box) return { error: 'fits is for bags.' };
    const res = {
      inside: box,
      items: (items || []).map((x, i) => {
        const it = item(x, i);
        if (it.dims.length !== 3 || it.dims.some((d) => !(d > 0))) return { name: it.name, error: 'Give three sizes above 0 (mm).' };
        let best = null;
        for (const [i0, i1, i2] of PERMS) {
          const [a, b, c] = [it.dims[i0], it.dims[i1], it.dims[i2]];
          let ok, room;
          if (box.shape === 'box') {
            ok = b <= box.depth + 1e-6 && inRounded(a, c, box.length, box.height, box.cornerRadius);
            room = { length: r1(box.length - a), depth: r1(box.depth - b), height: r1(box.height - c) };
          } else {
            const foot = box.shape === 'round' ? Math.hypot(a, b) <= box.diameter + 1e-6
              : box.shape === 'oval' ? (a / box.length) ** 2 + (b / box.width) ** 2 <= 1 + 1e-9
                : inRounded(a, b, box.length, box.width, box.cornerRadius);
            ok = foot && c <= box.height + 1e-6;
            room = box.shape === 'round' ? { diagonal: r1(box.diameter - Math.hypot(a, b)), height: r1(box.height - c) }
              : { length: r1(box.length - a), width: r1(box.width - b), height: r1(box.height - c) };
          }
          const tight = Math.min(...Object.values(room));
          const way = box.shape === 'box' ? { alongLength: a, acrossDepth: b, upright: c } : { alongBase: a, acrossBase: b, upright: c };
          if (!best || (ok && !best.ok) || (ok === best.ok && tight > best.tightest)) best = { ok, room, tightest: r1(tight), way };
        }
        return { name: it.name, size: it.dims, fits: best.ok, orientation: best.way, room: best.room, tightest: best.tightest };
      })
    };
    // Together: by volume only (packing is up to you), against the bag's own volume.
    const vol = summary(p).volumeLitres, sum = res.items.reduce((t, x) => t + (x.size ? x.size[0] * x.size[1] * x.size[2] / 1e6 : 0), 0);
    res.together = { itemsLitres: Math.round(sum * 100) / 100, bagLitres: vol, share: vol ? Math.round(sum / vol * 100) / 100 : null,
      note: 'Each item is checked alone; together compares volumes only, so leave room for packing.' };
    return res;
  }

  // ---- Preview ----

  const FALLBACK_CSS = ':root{--ink:#1b1d1f;--ink-2:#5b6168;--shell-fill:#d9efec;--shell-stroke:#0f5f59;--lining-fill:#f6e7cf;--lining-stroke:#8a5a14;' +
    '--contrast-fill:#ece3f6;--contrast-stroke:#6b3fa0;--mesh-fill:#e0ebf8;--mesh-stroke:#2a5d9f;--padding-fill:#f7e1e6;--padding-stroke:#9f3550;--seam:#6b7280;--fold:#2459c4;--place:#c2410c;--canvas:#fbfbf9}' +
    'svg{font-family:sans-serif;background:var(--canvas)}text{fill:var(--ink)}.cut{stroke-width:.6;fill:var(--shell-fill);stroke:var(--shell-stroke)}.cut.lining{fill:var(--lining-fill);stroke:var(--lining-stroke)}' +
    '.cut.contrast{fill:var(--contrast-fill);stroke:var(--contrast-stroke)}.cut.stretchMesh{fill:var(--mesh-fill);stroke:var(--mesh-stroke)}.cut.padding{fill:var(--padding-fill);stroke:var(--padding-stroke)}' +
    '.seam{fill:none;stroke:var(--seam);stroke-dasharray:3 2;stroke-width:.4}.notch,.grain{fill:none;stroke:var(--ink-2);stroke-width:.5}' +
    '.m3 .shell{--f:var(--shell-fill);--s:var(--shell-stroke)}.m3 .lining{--f:var(--lining-fill);--s:var(--lining-stroke)}.m3 .contrast{--f:var(--contrast-fill);--s:var(--contrast-stroke)}' +
    '.m3 .stretchMesh{--f:var(--mesh-fill);--s:var(--mesh-stroke)}.m3 .padding{--f:var(--padding-fill);--s:var(--padding-stroke)}.m3 .zip{--f:#777;--s:#444}.m3 .handle{--f:#555;--s:#555}' +
    '.m3 .t{fill:var(--c);stroke:var(--c);stroke-width:.8px;stroke-linejoin:round}.m3 .e{fill:none;stroke:var(--s);stroke-width:1.2px;stroke-linecap:round}.m3 .e.roll{stroke-dasharray:5 3}';
  const styled = (svg, css) => svg.replace(/^<svg([^>]*)>/, (m, a) => `<svg${a.includes('xmlns=') ? a : a + ' xmlns="http://www.w3.org/2000/svg"'}><style>${css}</style>`);

  // The 3D model drawn once from the app's starting view (BD.view3d's camera
  // and shading, painter's order).
  function solid(r, p) {
    const model = BD.model3d.build(r, p);
    if (!model) return null;
    const proj = BD.view3d.camera(-32, 24), P = model.verts.map(proj);
    const L = [-0.45, 0.75, 0.55], n0 = Math.hypot(...L), LIGHT = L.map((c) => c / n0);
    const items = [], depth = [], shown = [], look = [];
    model.tris.forEach((t, i) => {
      const pn = model.panels[t.panel], n = proj(t.n), facing = n[2] > 0, sn = proj(t.sn);
      depth[i] = (P[t.v[0]][2] + P[t.v[1]][2] + P[t.v[2]][2]) / 3;
      if (model.closed && !facing) return;
      const inner = !facing && !pn.flat, role = inner ? pn.inRole : pn.role;
      const lit = (facing ? 1 : -1) * (sn[0] * LIGHT[0] - sn[1] * LIGHT[1] + sn[2] * LIGHT[2]);
      shown[i] = true; look[i] = role;
      items.push({ d: depth[i], s: `<polygon class="t ${role}" style="--c:${BD.view3d.tone(lit, inner)}" points="${t.v.map((k) => P[k][0].toFixed(1) + ',' + P[k][1].toFixed(1)).join(' ')}"/>` });
    });
    model.edges.forEach((e) => {
      const seen = e.tris.filter((i) => shown[i]);
      if (!seen.length) return;
      const own = look[seen.reduce((a, i) => (depth[i] > depth[a] ? i : a), seen[0])];
      const d = Math.max(...e.near.filter((i) => shown[i]).map((i) => depth[i]));
      const [a, b] = e.v.map((k) => P[k]);
      items.push({ d: d + model.radius * 1e-4, s: `<path class="e ${own} ${e.cls}" d="M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}"/>` });
    });
    const R = model.radius * 1.1;
    return `<svg class="m3" xmlns="http://www.w3.org/2000/svg" viewBox="${-R} ${-R} ${2 * R} ${2 * R}" width="600" height="600">${items.sort((a, b) => a.d - b.d).map((x) => x.s).join('')}</svg>`;
  }

  // SVGs of the pattern pieces (1:1: the size is in mm) and the bag in 3D
  // (or a top's flats). o.css: a stylesheet to embed (the app's css/app.css);
  // without it a small built-in one is used.
  function preview(raw, o) {
    o = o || {};
    const r = run(raw), p = r.p;
    if (r.error) return { error: r.error };
    const css = o.css || FALLBACK_CSS;
    let pieces = BD.render.patternView(r, p.units, p.denom);
    pieces = pieces.replace(/viewBox="0 0 ([\d.]+) ([\d.]+)" width="100%" style="display:block"/, (m, w, h) => `viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm"`);
    const m = r.mockup;
    const mock = !m ? '' : m.type === 'flat' ? BD.flats.render(m) : (solid(r, p) || BD.render.mockupView(m));
    return { pieces: styled(pieces, css), mockup: mock ? styled(mock, css) : '' };
  }

  // ---- PDF ----

  async function pdf(raw, kind) {
    const r = run(raw);
    if (r.error) throw new Error(r.error);
    const blob = kind === 'spec' ? BD.pdfSpec(r, r.p) : BD.pdfExport(r, r.p);
    return blob.arrayBuffer();
  }

  // ---- Compare ----

  // Settings that differ: [{ key, title, from, to }].
  function settingsDiff(a, b) {
    const schema = describe();
    const flat = (p) => {
      const o = BD.store.exportDesign(p), out = {};
      delete o.ap.fabricLibrary; delete o.ap.customFits; delete o.ap.calibReport; delete o.ap.handles; delete o.name;
      // Layout placements (KEV-387) and build notes (KEV-392) aren't settings.
      delete o.placements; delete o.buildNotes; delete o.brief;
      const walk = (x, pre) => Object.entries(x).forEach(([k, v]) => {
        const key = pre ? `${pre}.${k}` : k;
        if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length && !['pieceFabrics', 'ap.panels', 'bagHandles'].includes(key)) walk(v, key);
        else out[key] = v;
      });
      walk(o, '');
      return out;
    };
    const A = flat(a), B = flat(b);
    return [...new Set(Object.keys(A).concat(Object.keys(B)))].filter((k) => JSON.stringify(A[k]) !== JSON.stringify(B[k]))
      .map((k) => { const pr = propOf(schema, k); return { key: k, title: pr && pr.title || k, from: A[k], to: B[k] }; });
  }
  const delta = (x, y) => (typeof x === 'number' && typeof y === 'number' ? r1(y - x) : null);
  const sizeDiff = (x, y) => (JSON.stringify(x) === JSON.stringify(y) ? null : { from: x, to: y });

  // What changed from design a to design b. o.shapers (default true) adds,
  // for each new or changed piece, the settings that shape it (BD.inspect's
  // probe on b), marking the ones this change touched.
  function compare(rawA, rawB, o) {
    o = o || {};
    const a = design(rawA), b = design(rawB);
    const A = summary(a), B = summary(b);
    const settings = settingsDiff(a, b);
    if (A.error || B.error) return { settings, error: A.error || B.error };
    const ids = (s) => Object.fromEntries(s.pieces.map((pc) => [pc.id, pc]));
    const pa = ids(A), pb = ids(B);
    const added = B.pieces.filter((pc) => !pa[pc.id]).map((pc) => ({ id: pc.id, name: pc.name, qty: pc.qty, cut: pc.cut }));
    const removed = A.pieces.filter((pc) => !pb[pc.id]).map((pc) => ({ id: pc.id, name: pc.name }));
    const changed = B.pieces.filter((pc) => pa[pc.id] && JSON.stringify(pa[pc.id]) !== JSON.stringify(pc)).map((pc) => {
      const x = pa[pc.id], out = { id: pc.id, name: pc.name };
      if (x.qty !== pc.qty) out.qty = { from: x.qty, to: pc.qty };
      if (x.fabric !== pc.fabric) out.fabric = { from: x.fabric, to: pc.fabric };
      for (const k of ['cut', 'finished']) {
        if (JSON.stringify(x[k]) !== JSON.stringify(pc[k])) out[k] = { from: x[k], to: pc[k], dw: delta(x[k].w, pc[k].w), dh: delta(x[k].h, pc[k].h) };
      }
      if (Object.keys(out).length === 2) out.outline = 'changed shape at the same size';
      return out;
    });
    const fab = (s) => Object.fromEntries(s.fabrics.map((f) => [f.role, f]));
    const fa = fab(A), fb = fab(B);
    const yardage = [...new Set(Object.keys(fa).concat(Object.keys(fb)))].map((k) => ({
      role: k, from: fa[k] ? fa[k].buy : 0, to: fb[k] ? fb[k].buy : 0, delta: r1((fb[k] ? fb[k].buy : 0) - (fa[k] ? fa[k].buy : 0))
    })).filter((y) => y.delta);
    const nm = (s) => Object.fromEntries(s.notions.map((n) => [n.item, n]));
    const na = nm(A), nb = nm(B);
    const notionsDiff = [...new Set(Object.keys(na).concat(Object.keys(nb)))].map((k) => {
      const x = na[k], y = nb[k];
      if (!x) return { item: k, added: { qty: y.qty, length: y.length } };
      if (!y) return { item: k, removed: true };
      if (x.qty === y.qty && x.length === y.length) return null;
      return { item: k, qty: x.qty !== y.qty ? { from: x.qty, to: y.qty } : undefined, length: x.length !== y.length ? { from: x.length, to: y.length, delta: delta(x.length, y.length) } : undefined };
    }).filter(Boolean);
    const out = {
      settings, pieces: { added, removed, changed },
      sizes: { finished: sizeDiff(A.finished, B.finished), inside: sizeDiff(A.inside, B.inside), volumeLitres: A.volumeLitres === B.volumeLitres ? null : { from: A.volumeLitres, to: B.volumeLitres } },
      yardage, notions: notionsDiff, totals: sizeDiff(A.totals, B.totals),
      checks: { from: { passed: A.checks.passed, failed: A.checks.failed }, to: { passed: B.checks.passed, failed: B.checks.failed } }
    };
    if (o.shapers !== false) {
      const want = added.map((x) => x.id).concat(changed.map((x) => x.id));
      if (want.length) {
        const touched = new Set(settings.map((s) => s.key));
        const sh = BD.inspect.shapers(b);
        out.shapedBy = Object.fromEntries(want.filter((id) => sh[id]).map((id) => [id, sh[id].map((fd) => ({ key: fd.key, title: fd.label, step: fd.step, changed: touched.has(fd.key) }))]));
      }
    }
    return out;
  }

  // ---- Editing ----

  // Set one setting by its dotted key. Lengths may carry a unit ("10in",
  // "3 5/8 in", "25cm"); a bare number is mm. Returns the design.
  function set(raw, key, value) {
    const p = design(raw), pr = propOf(describe(), key);
    if (!pr) throw new Error(`"${key}" is not a setting. Run describe for the settings.`);
    let v = value;
    if (typeof v === 'string') {
      const s = v.trim();
      if (pr['x-unit'] === 'mm' && /[a-z"”]\s*$/i.test(s)) v = BD.units.parse(s, 'mm');
      else if (pr.type === 'string' && !/^[[{"]/.test(s)) v = s;
      else { try { v = JSON.parse(s); } catch (e) { v = s; } }
      if (pr.type === 'number' && pr.enum && typeof v === 'string' && v !== '' && !isNaN(v)) v = Number(v);
    }
    if (typeof v === 'number' && isNaN(v)) throw new Error(`Can't read "${value}" as a length for "${key}".`);
    setVal(p, key, v);
    if (key === 'style' && S.PRESETS[v]) Object.assign(p, S.PRESETS[v]);   // as switching type in the app
    return p;
  }

  // ---- Starting points (BD.know) ----

  const starts = () => BD.know.starts();
  // A design from a starting point by use: its type's preset, the start's
  // settings and a brief naming it. With items, sized to fit them (sizeFor).
  function start(id, items, o) {
    const s = BD.know.STARTS[id];
    if (!s) throw new Error(`Unknown starting point "${id}". Starting points: ${Object.keys(BD.know.STARTS).join(', ')}.`);
    let p = create(s.type);
    Object.assign(p, clone(s.set), { name: s.name, brief: { start: id } });
    if (items && items.length) {
      const r = BD.know.sizeFor(p, items, o);
      if (r.error) throw new Error(r.error);
      p = r.design;
    }
    return p;
  }
  const sizeFor = (p, items, o) => BD.know.sizeFor(p, items, o);


  // ---- Sewing steps (KEV-393) ----
  // The order to sew the bag in (BD.sewing). With `at` (1-based) it answers
  // "I'm on step 4, what now?": that step, the one after, and what's done and left.
  function steps(x, at) {
    const r = isResult(x) ? x : run(x);
    if (r.error) return { error: r.error };
    const o = BD.sewing.steps(r);
    if (o.error) return { error: o.error };
    const all = o.steps, brief = (s) => ({ n: s.n, title: s.title });
    const phase = (s) => (o.phases.find((ph) => ph.id === s.phase) || {}).title;
    if (at == null) return { name: r.p.name, total: all.length, phases: o.phases, steps: all };
    const n = Math.round(Number(at));
    if (!(n >= 1 && n <= all.length)) return { error: `There are ${all.length} steps: give a number from 1 to ${all.length}.` };
    const s = all[n - 1];
    return { name: r.p.name, total: all.length, at: n, phase: phase(s), step: s, next: all[n] || null,
      done: all.slice(0, n - 1).map(brief), remaining: all.slice(n).map(brief) };
  }


  // Virtually sew a bag (BD.sew, KEV-407): every edge sewn once, finished or an
  // opening; ends and notches meet; the pieces close into a bag with its openings.
  function sew(raw) {
    const r = isResult(raw) ? raw : run(raw);
    if (!r.error && familyOf(r.p) !== 'bags') {
      return { ok: true, errors: [], warnings: [{ piece: null, problem: 'Virtual sewing covers bags so far; this garment was not sewn.', fix: 'Use check for its seams.' }], sewn: null };
    }
    return BD.sew.check(r);
  }

  return { describe, design, create, file, set, check, summary, inside, fits, sizeFor, starts, start, preview, pdf, compare, steps, sew, RANGES };
})();
