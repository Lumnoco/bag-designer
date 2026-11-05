// Piece inspector data: what a pattern piece is (cut count, size, seam
// allowance) and which design settings shape it. The engine doesn't record
// which settings feed a piece, so `probe` finds out: it nudges each setting
// on a copy of the design, re-runs the engine and notes the pieces whose
// outline, marks or cut count changed. No DOM; app.js runs the probe in
// slices so a slow garment draft doesn't freeze the page.
window.BD = window.BD || {};

BD.inspect = (function () {
  const val = (fn, p) => (typeof fn === 'function' ? fn(p) : fn);
  // Same rule as BD.ui: a section or field shows when its family matches and its show() passes.
  const shown = (x, p) => (!x.cat || x.cat === (p.category || 'bags')) && (!x.show || x.show(p));
  const getVal = (p, key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), p);
  function setVal(p, key, v) {
    const parts = key.split('.');
    let o = p;
    for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
    o[parts[parts.length - 1]] = v;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // ---- What the piece is ----

  // Edge tags (apparel) as words; untagged edges are named by the side they face.
  const TAGS = {
    cf: 'centre front', cb: 'centre back', cfZip: 'zip edge', neck: 'neckline', side: 'side seam', hem: 'hem',
    collarNeck: 'neck edge', collarTop: 'top edge', collarCF: 'front ends', pocketTop: 'pocket top',
    bandEdge: 'band edges', bandEnd: 'band ends', raglanF: 'front raglan', raglanB: 'back raglan', cap: 'sleeve cap'
  };
  const tagName = (t) => TAGS[t] || t.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();

  function inside(pts, x, y) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  }
  // The side an edge faces, from its outward normal (y grows downward).
  function facing(pts, i) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let nx = (b.y - a.y) / L, ny = -(b.x - a.x) / L;
    if (inside(pts, (a.x + b.x) / 2 + nx, (a.y + b.y) / 2 + ny)) { nx = -nx; ny = -ny; }
    return Math.abs(nx) > Math.abs(ny) ? (nx > 0 ? 'right' : 'left') : (ny > 0 ? 'bottom' : 'top');
  }
  const SIDES = ['top', 'right', 'bottom', 'left'];

  // Seam allowance by value, longest-used first: [{ mm, where }]. The first
  // entry covers most of the outline (where '' or 'all round').
  function seamAllowance(pc) {
    const pts = pc.finished, n = pts.length, by = new Map();
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], mm = Math.round(pc.saList[i] * 100) / 100;
      const e = by.get(mm) || { mm, len: 0, where: [] };
      e.len += Math.hypot(b.x - a.x, b.y - a.y);
      const w = pc.tags[i] ? tagName(pc.tags[i]) : facing(pts, i);
      if (!e.where.includes(w)) e.where.push(w);
      by.set(mm, e);
    }
    const list = [...by.values()].sort((x, y) => y.len - x.len);
    if (list.length === 1) return [{ mm: list[0].mm, where: 'all round' }];
    return list.map((e, i) => {
      if (!i) return { mm: e.mm, where: '' };
      const sides = SIDES.filter((s) => e.where.includes(s)), named = e.where.filter((w) => !SIDES.includes(w));
      const words = named.concat(sides.length ? [sides.join(' and ') + (sides.length > 1 ? ' edges' : ' edge')] : []);
      return { mm: e.mm, where: words.join(', ') };
    });
  }

  // Facts about a shown piece. res = engine result (for fabric names).
  function facts(pc, res) {
    const label = (id) => { const x = res && res.fabrics && res.fabrics[id]; return !x ? id : x.name ? `${x.label} (${x.name})` : x.label; };
    const edits = (pc.handles || []).filter((h) => h.edited).length;
    // A bag piece's handles (BD.bagEdits): one per setting it edits, mirrored dots counted once.
    const bag = (pc.handles || []).filter((h) => h.bag), keys = [...new Set(bag.map((h) => h.key))];
    return {
      id: pc.id, source: pc.halfOf || pc.id, name: pc.name, note: pc.note || '',
      cut: pc.pair ? `${pc.qty / 2} pair (mirror)` : `${pc.qty}${pc.fold ? ' on fold' : ''}`,
      fabric: pc.layers && pc.layers.length > 1 ? pc.layers.map((l) => label(l.fabric)).join(' + ') : label(pc.material),
      cutW: pc.w, cutH: pc.h, finW: pc.finW, finH: pc.finH, rect: !!pc.isRect,
      grain: pc.grain === 'horizontal' ? 'Crosswise' : 'Lengthwise',
      sa: seamAllowance(pc),
      curves: pc.handles && pc.handles.length && !bag.length ? { count: pc.handles.length, edited: edits } : null,
      // { count, list: [{ key, label, dy (the change, mm), value (the width or radius now, mm) }] }
      bagEdits: bag.length ? {
        count: keys.length,
        list: keys.filter((k) => bag.some((h) => h.key === k && h.edited)).map((k) => {
          const h = bag.find((x) => x.key === k);
          return { key: k, label: h.label, dy: BD.bagEdits.delta(res && res.p, k), value: h.value };
        })
      } : null
    };
  }

  // ---- Which settings shape it ----

  // Settings that name the design, or point at a Library item whose own fields are probed.
  const SKIP = new Set(['style', 'ap.garment', 'ap.template', 'ap.profileId']);
  const KINDS = new Set(['len', 'lenSigned', 'lenOpt', 'num', 'numOpt', 'int', 'select', 'bool']);

  // Every setting on the design's steps that can be probed: { key, label, step, sheet, type, options }.
  // sheet = the sheet section the field lives in (the person's measurements), else ''.
  function fields(p) {
    const out = [];
    const add = (o) => { if (!SKIP.has(o.key) && KINDS.has(o.type)) out.push(o); };
    for (const sec of BD.schema.SECTIONS) {
      if (['make', 'layout'].includes(sec.place || '') || !shown(sec, p)) continue;
      const step = val(sec.group, p), sheet = sec.place === 'sheet' ? sec.title : '';
      if (sec.fields) {
        sec.fields.filter((fd) => shown(fd, p)).forEach((fd) =>
          add({ key: fd.key, label: val(fd.label, p), step, sheet, type: fd.type, options: fd.type === 'select' ? val(fd.options, p) : null }));
      } else if (sec.custom === 'pockets') {
        (p.pockets || []).forEach((pk, i) => [['type', 'Type', 'select', [['slip'], ['zip']]], ['panel', 'Panel', 'select', [['front'], ['back']]],
          ['w', 'Width', 'len'], ['h', 'Height', 'len'], ['offset', 'Down from top', 'len']].forEach(([k, l, type, options]) =>
          add({ key: `pockets.${i}.${k}`, label: `Pocket ${i + 1} ${l.toLowerCase()}`, step, sheet, type, options: options || null })));
      } else if (sec.custom === 'blocks') {
        (p.ap.blocks || []).forEach((bk, i) => [['depth', 'Line below top', 'len'], ['curve', 'Curve', 'lenSigned']].forEach(([k, l, type]) =>
          add({ key: `ap.blocks.${i}.${k}`, label: `Block ${i + 1} ${l.toLowerCase()}`, step, sheet, type, options: null })));
      } else if (sec.custom === 'person' && p.ap && p.ap.profile) {
        BD.apparel.measure.fields(p.ap.profile.block).forEach(([k, label, req, , , kind]) =>
          add({ key: `ap.profile.m.${k}`, label, step, sheet, type: kind === 'deg' ? 'numOpt' : req ? 'len' : 'lenOpt', options: null }));
      }
    }
    return out;
  }

  // The tries for a field, each a list of values where the first that builds
  // counts: a small nudge for a number (down if up won't build), the other
  // choices for a select (up to three), the other state for a checkbox.
  function tries(p, fd) {
    let v = getVal(p, fd.key);
    if (fd.type === 'bool') return [[!v]];
    if (fd.type === 'select') return fd.options.map((o) => o[0]).filter((o) => String(o) !== String(v)).slice(0, 3).map((o) => [o]);
    if ((fd.type === 'lenOpt' || fd.type === 'numOpt') && !(v > 0)) v = BD.apparel.measure.resolve(p.ap.profile)[fd.key.split('.').pop()] || 0;
    v = Number(v) || 0;
    const d = fd.type === 'int' ? 1 : /^num/.test(fd.type) ? 2 : Math.max(3, Math.abs(v) * 0.04);
    return [v - d >= 0 || fd.type === 'lenSigned' ? [v + d, v - d] : [v + d]];
  }

  // A piece's outline, notches, marks and cut count, rounded, as one string.
  const r2 = (x) => Math.round(x * 100);
  const pts = (list) => list.map((q) => r2(q.x) + ',' + r2(q.y)).join(' ');
  function signature(pc) {
    const marks = pc.marks.map((m) => (m.pts ? pts(m.pts) : [m.x, m.y, m.w, m.h, m.x1, m.y1, m.x2, m.y2, m.to && m.to.x, m.to && m.to.y].filter((x) => x != null).map(r2).join(','))).join(';');
    return [pc.qty, pts(pc.cut), pts(pc.finished), pts(pc.notches), marks].join('|');
  }
  function signatures(p) {
    let r;
    try { r = BD.engine.compute(p); } catch (e) { return null; }
    if (!r || r.error) return null;
    const out = {};
    r.pieces.filter((pc) => pc.primary !== false).forEach((pc) => { if (!(pc.id in out)) out[pc.id] = signature(pc); });
    return out;
  }

  // A probe over the design p (left untouched). Each step() runs one try
  // (usually one engine build); byPiece[id] lists the indexes into `fields`
  // that change that piece.
  function probe(p) {
    const base = clone(p), fds = fields(base), sig0 = signatures(clone(base)) || {};
    const byPiece = Object.fromEntries(Object.keys(sig0).map((id) => [id, []]));
    const jobs = [];
    fds.forEach((fd, i) => tries(base, fd).forEach((vs) => jobs.push([i, vs])));
    let at = 0;
    const hit = {};   // field index → set of piece ids already found
    function step() {
      if (at >= jobs.length) return false;
      const [i, vs] = jobs[at++];
      let sig = null;
      for (const v of vs) {
        const q = clone(base);
        setVal(q, fds[i].key, v);
        if ((sig = signatures(q))) break;
      }
      if (sig) {
        const seen = hit[i] || (hit[i] = new Set());
        for (const id of Object.keys(sig0)) {
          if (seen.has(id) || sig[id] === sig0[id]) continue;
          seen.add(id);
          byPiece[id].push(i);
        }
      }
      return at < jobs.length;
    }
    // Field indexes come out in schema order whatever order the tries ran in.
    const of = (id) => (byPiece[id] || []).slice().sort((a, b) => a - b).map((i) => fds[i]);
    return { fields: fds, byPiece, step, of, get done() { return at >= jobs.length; }, get progress() { return jobs.length ? at / jobs.length : 1; } };
  }

  // The whole probe at once: piece id → the fields that shape it.
  function shapers(p) {
    const pr = probe(p);
    while (pr.step()) { /* run every try */ }
    return Object.fromEntries(Object.keys(pr.byPiece).map((id) => [id, pr.of(id)]));
  }

  // What a probe depends on: the design without its name and display settings.
  function stateKey(p) {
    const o = Object.assign({}, p);
    delete o.name; delete o.units; delete o.denom; delete o._cache;
    return JSON.stringify(o);
  }

  return { facts, seamAllowance, fields, probe, shapers, stateKey };
})();
