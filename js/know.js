// Design know-how (KEV-390): what a pattern maker knows beyond the seam maths,
// held in the app so a person (or any AI) gets the same answers every time.
// No DOM; used by the agent API (js/agent.js) and tools/seam.js.
//
//   STARTS              starting points by use: a type, settings, why, and the use's needs
//   sizeFor(p, items)   items (+ how snug) → inside size with room → the W/H/D settings
//   warnings(p, maker)  design warnings, each { field, problem, fix } as check() gives
//
// A design can carry a brief, `brief: { start, items, shoulder }`: the starting
// point it came from and what goes in it. check() reads it for the warnings
// that need to know the use (zipper opening, handle drop, zipper size).
// Every length is millimetres.
window.BD = window.BD || {};

BD.know = (function () {
  const IN = 25.4;
  const r1 = (x) => Math.round(x * 10) / 10;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const ZIP_ORDER = ['#3', '#4.5', '#5', '#8', '#10'];
  const zipRank = (z) => ZIP_ORDER.indexOf(z);

  // ---- Starting points by use ----
  // type: the bag type it starts from; set: settings over that type's preset;
  // why: the choices in one line; use: what the use needs (checked by warnings):
  //   zipMin  the lightest coil zipper for it; shoulder  handles go over a shoulder;
  //   snug    how closely the contents are usually fitted; items  example contents.
  const STARTS = {
    toiletry: {
      name: 'Toiletry pouch', type: 'pouch',
      set: { construction: 'endPanels', seamFinish: 'bound', zipSize: '#5', zipPulls: 1, loopCount: 1, loopLength: 1.5 * IN },
      why: 'A box pouch with end panels stands bottles up and opens along its whole top; bound seams wipe clean, and a loop hangs it on a hook.',
      use: { zipMin: '#5', snug: 'easy' },
      items: [{ name: 'shampoo', L: 160, W: 55, H: 40 }, { name: 'toothbrush case', L: 200, W: 30, H: 25 }, { name: 'razor', L: 150, W: 45, H: 30 }]
    },
    cameraCube: {
      name: 'Camera cube', type: 'pouch',
      set: { construction: 'wrapGusset', clamshell: true, zipSize: '#8', zipPulls: 2, cornerRadius: 1 * IN, seamFinish: 'lined' },
      why: 'A clamshell wrap gusset opens flat so the camera lifts straight out; a #8 coil with two pulls stands up to opening many times a day; lined for a smooth inside.',
      use: { zipMin: '#8', snug: 'snug' },
      items: [{ name: 'camera with lens', L: 130, W: 100, H: 90 }]
    },
    techPouch: {
      name: 'Tech pouch', type: 'pouch',
      set: { construction: 'wrapGusset', clamshell: true, zipSize: '#5', zipPulls: 2, organiser: true, W: 9 * IN, H: 6.5 * IN, D: 3 * IN },
      why: 'Opens flat like a book (clamshell) so the organiser’s elastic and pockets are all in view; #5 coil is enough for cables and chargers.',
      use: { zipMin: '#5', snug: 'easy' },
      items: [{ name: 'charger', L: 65, W: 60, H: 30 }, { name: 'power bank', L: 140, W: 70, H: 16 }, { name: 'cables', L: 110, W: 90, H: 25 }]
    },
    pencilCase: {
      name: 'Pencil case', type: 'pouch',
      set: { construction: 'endPanels', zipSize: '#3', zipPulls: 1 },
      why: 'Small and light: a #3 coil runs smoothly on a short top zipper, and end panels keep it a neat box.',
      use: { zipMin: '#3', snug: 'easy' },
      items: [{ name: 'pens', L: 150, W: 40, H: 20 }]
    },
    marketTote: {
      name: 'Market tote', type: 'tote',
      set: { construction: 'boxedCorners', handleCount: 2, handleLength: 24 * IN, handleSpacing: 5 * IN, webWidth: 1.5 * IN, topFinish: 'hem' },
      why: 'Boxed corners give a flat base for produce; 24 in handles drop about 9½ in, enough to go over a shoulder; 1½ in webbing spreads a heavy load.',
      use: { shoulder: true, snug: 'roomy' },
      items: [{ name: 'shopping', L: 300, W: 150, H: 300 }]
    },
    stuffSack: {
      name: 'Stuff sack', type: 'rolltop',
      set: { baseShape: 'round', closure: 'drawcord', seamFinish: 'bound' },
      why: 'A round base packs into a rucksack’s corners and a drawcord closes it fast, with no zipper to jam.',
      use: { snug: 'snug' },
      items: [{ name: 'sleeping bag (compressed)', L: 180, W: 180, H: 320 }]
    },
    drybag: {
      name: 'Dry bag', type: 'rolltop',
      set: { baseShape: 'oval', closure: 'rolltop', rollAllowance: 4 * IN, seamFinish: 'bound' },
      why: 'A roll-top closes out water with no zipper (allow three rolls of the roll zone); an oval base sits flat in a pannier.',
      use: { snug: 'easy' },
      items: [{ name: 'clothes', L: 250, W: 150, H: 250 }]
    },
    rolltopBackpack: {
      name: 'Roll-top backpack', type: 'rolltop',
      set: { baseShape: 'rect', closure: 'rolltop', carry: 'backpack', baseL: 12 * IN, baseWd: 7 * IN, H: 14 * IN, cornerRadius: 1.5 * IN, rollAllowance: 5 * IN, seamFinish: 'bound' },
      why: 'About 20 L: a rectangular base holds a flat back, two padded straps spread the load, and the roll-top keeps rain out with no zipper.',
      use: { snug: 'easy' },
      items: [{ name: 'jacket (stuffed)', L: 300, W: 200, H: 150 }, { name: 'water bottle', L: 260, W: 80, H: 80 }]
    },
    hippack: {
      name: 'Hip pack', type: 'hippack',
      set: {},
      why: 'A small zippered crescent on a waist belt keeps the essentials at hand; the tapered back sits flat against the body.',
      use: { zipMin: '#5', snug: 'easy' },
      items: [{ name: 'phone', L: 165, W: 80, H: 10 }, { name: 'wallet', L: 115, W: 90, H: 20 }, { name: 'keys', L: 90, W: 50, H: 25 }]
    },
    sling: {
      name: 'Everyday sling', type: 'sling',
      set: {},
      why: 'A tapered wrap gusset sits flat against the back, and the zipper runs down the sides so it opens wide while worn.',
      use: { zipMin: '#5', snug: 'easy' },
      items: [{ name: 'phone', L: 165, W: 80, H: 10 }, { name: 'wallet', L: 115, W: 90, H: 20 }, { name: 'keys', L: 90, W: 50, H: 25 }]
    }
  };
  function starts() {
    return Object.entries(STARTS).map(([id, s]) => ({ id, name: s.name, type: s.type, why: s.why, settings: clone(s.set), use: clone(s.use), exampleItems: clone(s.items) }));
  }

  // ---- Fit the contents ----

  // Room added to each item's size, all round (total across each direction, mm).
  const ROOM = { snug: 6, easy: 15, roomy: 30 };
  const roomOf = (s) => (ROOM[s] != null ? ROOM[s] : ROOM.easy);
  const sorted = (dims) => dims.slice().sort((a, b) => a - b);   // [thin, middle, long]

  // Rows of rectangles (w × h, either way round) in a strip `width` wide → { w, h }.
  function shelves(rects, width) {
    let rowW = 0, rowH = 0, used = 0, h = 0;
    for (const [a, b] of rects.slice().sort((x, y) => Math.max(...y) - Math.max(...x))) {
      const long = Math.max(a, b), short = Math.min(a, b);
      const ways = [[long, short], [short, long]].filter(([w]) => w <= width + 1e-6);
      if (!ways.length) return null;
      let pick = ways.find(([w]) => rowW + w <= width + 1e-6);
      if (!pick) { h += rowH; used = Math.max(used, rowW); rowW = 0; rowH = 0; pick = ways[0]; }
      rowW += pick[0]; rowH = Math.max(rowH, pick[1]);
    }
    return { w: Math.max(used, rowW), h: h + rowH };
  }
  // Items (sizes with room, thin side across the depth) in k layers front to back.
  function arrangements(list) {
    const out = [];
    for (let k = 1; k <= Math.min(3, list.length); k++) {
      const groups = Array.from({ length: k }, () => ({ items: [], area: 0 }));
      list.slice().sort((a, b) => b[1] * b[2] - a[1] * a[2]).forEach((d) => {
        const g = groups.reduce((m, x) => (x.area < m.area ? x : m), groups[0]);
        g.items.push(d); g.area += d[1] * d[2];
      });
      const widths = new Set();
      list.forEach((d) => { widths.add(d[1]); widths.add(d[2]); });
      for (const g of groups) {
        let s = 0;
        g.items.map((d) => d[2]).sort((a, b) => b - a).forEach((x) => { s += x; widths.add(s); });
        s = 0;
        g.items.map((d) => d[1]).sort((a, b) => b - a).forEach((x) => { s += x; widths.add(s); });
      }
      for (const w of widths) {
        const faces = groups.map((g) => shelves(g.items.map((d) => [d[1], d[2]]), w));
        if (faces.some((f) => !f)) continue;
        out.push({ layers: k, a: Math.max(...faces.map((f) => f.w)), b: Math.max(...faces.map((f) => f.h)), depth: groups.reduce((t, g) => t + Math.max(...g.items.map((d) => d[0])), 0) });
      }
    }
    return out;
  }
  // The inside box for the items: the arrangement that takes least fabric.
  function insideFor(items, type) {
    const list = items.map((x) => sorted(x.dims.map((d) => d + roomOf(x.snug))));
    let best = null;
    for (const ar of arrangements(list)) {
      const [d, h, l] = sorted([ar.a, ar.b, ar.depth]);
      const box = type === 'rolltop' ? { length: h, depth: d, height: l } : { length: l, height: h, depth: d };
      const area = type === 'rolltop'
        ? Math.PI * Math.hypot(box.length, box.depth) * box.height + Math.PI * (box.length * box.length + box.depth * box.depth) / 4
        : 2 * (box.length * box.height + box.length * box.depth + box.height * box.depth);
      if (!best || area < best.area - 1e-6) best = Object.assign(box, { area, layers: ar.layers });
    }
    return best;
  }

  const step = (p) => (p.units === 'mm' ? 5 : IN / 4);   // settings round up to 5 mm or ¼ in
  const up = (x, s) => Math.ceil(x / s - 1e-9) * s;

  // Items: [{ name, L, W, H, snug }] or [[l, w, h]] (mm); snug is 'snug', 'easy'
  // (default) or 'roomy', per item or as o.snug. Returns the inside size
  // needed, the settings that give it (rounded up to 5 mm or ¼ in), and the
  // fit of each item in the design those settings make.
  function sizeFor(raw, items, o) {
    o = o || {};
    const A = BD.agent, p = A.design(raw);
    if ((p.category || 'bags') !== 'bags') return { error: 'size-for is for bags.' };
    const start = p.brief && STARTS[p.brief.start];
    const snug = o.snug || (start && start.use.snug) || 'easy';
    if (!ROOM[snug]) return { error: `snug is "${snug}"; use snug, easy or roomy.` };
    const list = (items || []).map((x, i) => {
      const it = Array.isArray(x) ? { name: `Item ${i + 1}`, dims: x.map(Number) } : { name: x.name || `Item ${i + 1}`, dims: [x.L, x.W, x.H].map(Number), snug: x.snug };
      if (it.snug && !ROOM[it.snug]) it.error = `snug is "${it.snug}"; use snug, easy or roomy.`;
      if (it.dims.length !== 3 || it.dims.some((d) => !(d > 0))) it.error = 'Give three sizes above 0 (mm).';
      it.snug = it.snug || snug;
      return it;
    });
    const bad = list.find((x) => x.error);
    if (!list.length) return { error: 'Give the items that go in, as L × W × H (mm).' };
    if (bad) return { error: `${bad.name}: ${bad.error}` };
    const box = insideFor(list, p.style);
    const need = { length: r1(box.length), height: r1(box.height), depth: r1(box.depth) };
    const q = settingsFor(p, need, list);
    const changed = {};
    for (const k of ['W', 'H', 'D', 'baseDiameter', 'baseL', 'baseWd', 'gussetTop', 'gussetSide', 'gussetBase', 'cornerRadius']) {
      if (q[k] !== p[k]) changed[k] = r1(q[k]);
    }
    q.brief = Object.assign({}, p.brief || {}, { items: list.map((x) => ({ name: x.name, L: x.dims[0], W: x.dims[1], H: x.dims[2], snug: x.snug })) });
    const fit = A.fits(q, list.map((x) => ({ name: x.name, L: x.dims[0], W: x.dims[1], H: x.dims[2] })));
    return {
      room: Object.fromEntries(Object.entries(ROOM)), snug,
      insideNeeded: Object.assign(need, { layers: box.layers, note: `Items with room (${list.map((x) => `${x.name}: ${x.snug}`).join(', ')}), packed in ${box.layers} layer${box.layers > 1 ? 's' : ''} front to back.` }),
      settings: changed, design: q, inside: fit.inside, items: fit.items, together: fit.together
    };
  }

  // Settings that give at least the inside box `need`, from p's construction:
  // start at the box, correct by what inside() reports, then grow until each
  // item (with its room) fits alone and the opening takes it.
  function settingsFor(p, need, list) {
    const A = BD.agent, s = step(p);
    const q = A.design(A.file(p));
    q.brief = p.brief;
    const roll = q.style === 'rolltop';
    const apply = (n) => {
      if (roll) {
        const e = q.seamFinish === 'lined' ? (q.liningEase || 0) : 0;
        if (q.baseShape === 'round') q.baseDiameter = up(Math.hypot(n.length, n.depth) + e, s);
        else if (q.baseShape === 'oval') { q.baseL = up(n.length * Math.SQRT2 + e, s); q.baseWd = up(n.depth * Math.SQRT2 + e, s); }
        else { q.baseL = up(n.length + e, s); q.baseWd = up(n.depth + e, s); }
        q.H = up(n.height + e, s);
        return;
      }
      const lim = A.RANGES;
      q.W = up(Math.max(lim.W[0], n.length), s); q.H = up(Math.max(lim.H[0], n.height), s); q.D = up(Math.max(25, n.depth), s);
      for (let i = 0; i < 3; i++) {
        const b = A.inside(q);
        q.W = up(q.W + Math.max(0, n.length - b.length), s);
        q.H = up(q.H + Math.max(0, n.height - b.height), s);
        const dd = Math.max(0, n.depth - b.depth);
        q.D = up(q.D + dd, s);
        for (const k of ['gussetTop', 'gussetSide', 'gussetBase']) if (q[k] > 0 && q[k] < n.depth) q[k] = up(q[k] + dd, s);
      }
      // A rounded corner can't take a square item: keep the radius within reach.
      if (q.cornerRadius > Math.min(q.W, q.H) / 4) q.cornerRadius = up(Math.min(q.W, q.H) / 4, 1);
    };
    apply(need);
    const padded = list.map((x) => ({ name: x.name, L: x.dims[0] + roomOf(x.snug) / 2, W: x.dims[1] + roomOf(x.snug) / 2, H: x.dims[2] + roomOf(x.snug) / 2 }));
    const big = biggest(list);
    for (let i = 0; i < 60; i++) {
      const f = A.fits(q, padded), op = opening(q);
      const short = op && big && !passes(big.dims, op);
      if (f.items.every((x) => x.fits) && !short) break;
      if (roll) { if (q.baseShape === 'round') q.baseDiameter += s; else { q.baseL += s; q.baseWd += s; } q.H += s; continue; }
      if (short) { q.W += s; continue; }
      q.W += s; q.H += s;
    }
    // Backpack carry: the back must be wide enough for the strap anchors.
    if (roll && BD.designs.rolltop.backpack(q)) {
      const min = q.packAnchorSpacing + q.webWidth + 20 + (q.baseShape === 'rect' ? 2 * q.cornerRadius : 0);
      if (q.baseL < min) q.baseL = up(min, s);
    }
    // An interior organiser needs a face big enough for its parts.
    const crowded = () => {
      try { return BD.engine.compute(q).warnings.some((w) => /organiser|left out of/.test(w)); } catch (e) { return false; }
    };
    for (let i = 0; q.organiser && i < 40 && crowded(); i++) {
      if (roll) { q.H += s; continue; }
      q.H += s;
      if (q.W < 1.6 * q.H) q.W += s;
    }
    return q;
  }

  // ---- The opening ----

  // A zippered bag's opening when unzipped, as a slot { length, width } (mm),
  // or null when it has no main zipper or opens flat (clamshell).
  function opening(p) {
    const zipped = p.style === 'pouch' || p.style === 'sling' || p.style === 'hippack';
    if (!zipped || p.clamshell) return null;
    const wrapped = p.style === 'sling' || p.style === 'hippack' || p.construction === 'wrapGusset';
    const t = wrapped ? BD.gusset.inset(p) : 0, r = wrapped ? (p.cornerRadius || 0) : 0;
    const drop = wrapped && (p.style === 'sling' || p.style === 'hippack' || p.zipDropTaper || !(t > 0)) ? Math.max(0, p.zipDrop || 0) : 0;
    const top = wrapped && p.gussetTop > 0 ? p.gussetTop : p.D;
    let length = wrapped ? (drop >= r ? p.W - 2 * t : p.W - 2 * r + 2 * drop) : p.W;
    if (p.zipEnds === 'tabs') length -= 2 * (p.tabLength || 0);
    return { length: r1(length), width: r1(top + drop) };
  }
  const SLIDER = 10;   // the slider and the tape's stop take this much of the opening's length
  // Through the slot end-on: its two smaller sizes must pass.
  const passes = (dims, op) => { const [a, b] = sorted(dims); return b + SLIDER <= op.length + 1e-6 && a <= op.width + 1e-6; };
  // The item hardest to get in: the largest middle size, then thickness.
  const biggest = (list) => list.slice().sort((x, y) => sorted(y.dims)[1] - sorted(x.dims)[1] || sorted(y.dims)[0] - sorted(x.dims)[0])[0];

  // ---- Layers at a seam ----

  // The thickest place the machine sews through, counted in layers of shell
  // fabric (a layer of webbing or folded zipper tape counts as two). Each
  // spot: { n, where, field, fix }.
  function stacks(p) {
    const out = [], base = 2, bind = p.seamFinish === 'bound' ? 2 : 0;
    const zipped = p.style === 'pouch' || p.style === 'sling' || p.style === 'hippack';
    const fin = bind ? ' and the binding' : '';
    out.push({ n: base + bind, where: `the body seams (two layers${fin})`, field: 'seamFinish', fix: bind ? 'Set seamFinish to "lined", or bind with lighter tape.' : 'This is the least a seam can be; use a machine that sews more layers.' });
    if (zipped && p.zipEnds !== 'tabs') out.push({ n: base + bind + 2, where: `the seams that catch the zipper ends (two layers, zipper tape${fin})`, field: 'zipEnds', fix: 'Set zipEnds to "tabs" so the zipper ends finish in fabric tabs and the seams sew through less.' });
    if (p.loopCount > 0) out.push({ n: base + bind + 4, where: `the seams that catch the loop tabs (two layers, folded webbing${fin})`, field: 'loopCount', fix: 'Set loopCount to 0 and stitch loops onto a face instead, or use thinner webbing (webWidth).' });
    if (p.style === 'sling') out.push({ n: base + bind + 2, where: `the end seams that catch the strap tabs (two layers, webbing${fin})`, field: 'anchorDrop', fix: 'Box-stitch the strap tabs on before the seam, or use thinner webbing (webWidth).' });
    if (BD.designs.rolltop.backpack(p) && p.baseShape === 'rect') out.push({ n: base + bind + 2, where: `the base seam that catches the bottom strap tabs (two layers, webbing${fin})`, field: 'webWidth', fix: 'Box-stitch the bottom tabs onto the back panel instead (boxedCorners), or use thinner webbing (webWidth).' });
    if (p.style === 'hippack') out.push({ n: base + bind + 2, where: `the end seams that catch the belt tabs (two layers, ${p.webWidth >= 38 ? 'wide ' : ''}webbing${fin})`, field: 'webWidth', fix: 'Box-stitch the belt tabs on before the seam, or use thinner (25 mm) webbing (webWidth).' });
    if (p.style === 'tote' && p.handleCount > 0) {
      const top = p.seamFinish === 'lined' ? 2 : p.topFinish === 'bound' ? 3 : (p.hemTurn > 0 ? 3 : 2);
      out.push({ n: top + 2, where: 'the top edge where the handles are stitched (top edge layers and webbing)', field: 'topFinish', fix: p.hemTurn > 0 && p.topFinish !== 'bound' && p.seamFinish !== 'lined' ? 'Set hemTurn to 0 with a fabric that doesn’t fray, or stitch the handles on below the hem (handleAttach).' : 'Stitch the handles on below the top edge (handleAttach), or use thinner webbing (webWidth).' });
    }
    return out.sort((a, b) => b.n - a.n);
  }

  // ---- Design warnings ----

  const f = (p, mm) => BD.units.fmt(mm, p.units === 'mm' ? 'mm' : 'in', { denom: p.denom });

  // Warnings beyond the seam maths, each { field, problem, fix }. maker: the
  // maker profile (BD.store.maker()); its machine's layers, when set, are checked.
  function warnings(p, maker) {
    const out = [], add = (field, problem, fix) => out.push({ field, problem, fix });
    if ((p.category || 'bags') !== 'bags') return out;
    const brief = p.brief && typeof p.brief === 'object' ? p.brief : null;
    const start = brief && brief.start ? STARTS[brief.start] : null;
    if (brief && brief.start && !start) add('brief.start', `"${brief.start}" is not a starting point.`, `Use one of: ${Object.keys(STARTS).join(', ')}.`);
    const use = Object.assign({}, start ? start.use : {}, brief && 'shoulder' in brief ? { shoulder: !!brief.shoulder } : {});
    const items = (brief && Array.isArray(brief.items) ? brief.items : []).map((x, i) => ({ name: x.name || `Item ${i + 1}`, dims: [x.L, x.W, x.H].map(Number) })).filter((x) => x.dims.every((d) => d > 0));

    // Contents: each item fits inside, and the biggest goes in through the opening.
    if (items.length) {
      const fit = BD.agent.fits(p, items.map((x) => ({ name: x.name, L: x.dims[0], W: x.dims[1], H: x.dims[2] })));
      (fit.items || []).filter((x) => x.size && !x.fits).forEach((x) => {
        const [k, d] = Object.entries(x.room).sort((a, b) => a[1] - b[1])[0];
        const key = p.style === 'rolltop' ? (k === 'height' ? 'H' : p.baseShape === 'round' ? 'baseDiameter' : k === 'width' ? 'baseWd' : 'baseL') : { length: 'W', height: 'H', depth: 'D' }[k];
        add(key, `${x.name} doesn't fit inside: ${f(p, -d)} short across the ${k}.`, `Make "${key}" at least ${f(p, -d)} bigger, or run size-for with the items.`);
      });
      const op = opening(p), big = biggest(items);
      if (op && big && !passes(big.dims, op)) {
        const [a, b] = sorted(big.dims);
        const long = b + SLIDER > op.length;
        add(long ? 'W' : 'zipDrop', `The zipper opening (${f(p, op.length)} × ${f(p, op.width)}) is smaller than ${big.name} (${f(p, b)} × ${f(p, a)} end-on).`,
          long ? `Make "W" at least ${f(p, b + SLIDER - op.length)} longer${p.zipEnds === 'tabs' ? ', or shorten the end tabs (tabLength)' : ''}, or open it flat with clamshell (wrap gusset).`
            : `Extend the zipper down the sides (zipDrop, wrap gusset) by ${f(p, a - op.width)} or more, make "D" deeper, or open it flat with clamshell.`);
      }
    }

    // Handles that go over a shoulder.
    if (p.style === 'tote' && p.handleCount > 0 && use.shoulder) {
      const drop = Math.max(0, (p.handleLength - p.handleSpacing) / 2), want = 8.5 * IN;
      if (drop < want) add('handleLength', `The handle drop is ${f(p, drop)}: too short to go over a shoulder (it needs about ${f(p, want)}).`,
        `Make "handleLength" at least ${f(p, p.handleSpacing + 2 * want)} (drop = (handle length − handle spacing) ÷ 2), or bring the ends closer (handleSpacing).`);
    }

    // Pockets on the face they sit on.
    const wrapped = p.style === 'sling' || p.style === 'hippack' || (p.style !== 'rolltop' && p.construction === 'wrapGusset');
    const faceW = (panel) => p.style === 'rolltop'
      ? (p.baseShape === 'round' ? Math.PI * p.baseDiameter : p.baseShape === 'oval' ? Math.PI * Math.sqrt((p.baseL * p.baseL + p.baseWd * p.baseWd) / 2) : 2 * (p.baseL + p.baseWd)) / 2   // half way round
      : p.W - (wrapped && panel === 'front' ? 2 * BD.gusset.inset(p) : 0);
    const faceH = (panel) => p.H - (wrapped && panel === 'front' ? 2 * BD.gusset.inset(p) : 0);
    (Array.isArray(p.pockets) ? p.pockets : []).forEach((k, i) => {
      if (!k) return;
      const panel = k.panel === 'back' ? 'back' : 'front', W = faceW(panel), room = W - 2 * p.sa;
      if (k.w > room) add(`pockets.${i}.w`, `Pocket ${i + 1} is ${f(p, k.w)} wide, wider than the room on the ${panel} face (${f(p, room)} between its seam allowances; the face is ${f(p, W)}).`,
        `Make pockets.${i}.w ${f(p, room)} or less.`);
      const H = faceH(panel);
      if (k.offset + k.h > H) add(`pockets.${i}.h`, `Pocket ${i + 1} runs ${f(p, k.offset + k.h - H)} past the bottom of the ${panel} face.`,
        `Make pockets.${i}.h ${f(p, Math.max(0, H - k.offset))} or less, or move it up (pockets.${i}.offset).`);
    });

    // Zipper size for the use.
    const zipped = p.style === 'pouch' || p.style === 'sling' || p.style === 'hippack';
    if (zipped) {
      const op = opening(p), run = op ? op.length : p.W;
      const min = use.zipMin || (p.clamshell || run > 300 ? '#5' : '#3');
      if (zipRank(p.zipSize) >= 0 && zipRank(p.zipSize) < zipRank(min)) {
        const why = use.zipMin ? `${/^[aeiou]/i.test(start.name) ? 'an' : 'a'} ${start.name.toLowerCase()}` : p.clamshell ? 'a clamshell, which bends round its corners' : `a ${f(p, run)} opening`;
        add('zipSize', `A ${p.zipSize} coil zipper is light for ${why}.`, `Set zipSize to "${min}" or heavier.`);
      }
    }

    // Roll-top backpack: where the straps sit, and whether they reach.
    if (p.style === 'rolltop' && p.carry === 'backpack') {
      if (!BD.designs.rolltop.backpack(p)) add('carry', 'Backpack carry needs the roll-top + buckle closure on a rectangular or boxed-corner base; no straps are drafted.', 'Set closure to "rolltop" and baseShape to "rect" or "boxedCorners", or set carry to "none".');
      else {
        if (p.packAnchorDrop < 40) add('packAnchorDrop', `The strap anchors are ${f(p, p.packAnchorDrop)} below the roll line: too close, the rolled top will pull on them.`, `Make "packAnchorDrop" at least ${f(p, 40)}.`);
        const flat = p.baseShape === 'rect' ? p.baseL - 2 * Math.min(p.cornerRadius, p.baseL / 2) : p.baseL;
        if (p.packAnchorSpacing > flat - p.webWidth - 20) add('packAnchorSpacing', `The strap anchors (${f(p, p.packAnchorSpacing)} apart) don't fit the back's flat width (${f(p, flat)}).`, `Make "packAnchorSpacing" ${f(p, Math.max(0, flat - p.webWidth - 20))} or less, or widen the base (baseL).`);
        const need = p.H - p.packAnchorDrop + 250;
        if (p.packStrapLength < need) add('packStrapLength', `The straps (${f(p, p.packStrapLength)} max) may not reach round the shoulder: about ${f(p, need)} is typical for this height.`, `Make "packStrapLength" at least ${f(p, need)}.`);
        if (p.packStrapWidth > 0 && p.packStrapWidth < p.webWidth) add('packStrapWidth', `The strap width (${f(p, p.packStrapWidth)}) is narrower than the webbing (${f(p, p.webWidth)}).`, 'Make "packStrapWidth" at least the webbing width (webWidth).');
      }
    }

    // Layers the machine sews through.
    const max = maker && maker.machine && maker.machine.layers;
    if (max > 0) {
      const top = stacks(p)[0];
      if (top && top.n > max) add(top.field, `About ${top.n} layers at ${top.where}; your machine sews ${max} (Maker profile).`, top.fix);
    }
    return out;
  }

  return { STARTS, ROOM, starts, sizeFor, opening, stacks, warnings };
})();
