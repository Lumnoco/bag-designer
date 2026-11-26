// Virtual sewing (KEV-407): sew a bag's drafted pieces together on paper and
// check that the pattern really makes a bag. Not cloth simulation: it glues
// piece edges by the seam records ({ name, length, count, bound, a, b }, see
// BD.parts.edgePath) and looks at what comes out.
//
//   1. Every edge is accounted for: sewn exactly once, finished (hem, binding,
//      sewn to the lining) or part of an opening. A stray or double-sewn edge
//      is an error.
//   2. Ends line up: edges sewn end to end on one side of a seam meet, the
//      notches meet (BD.bags.checks), and the pieces can all face right side
//      out at once (no twisted seam).
//   3. It closes into a bag: glued together, the shell (and the lining) is one
//      closed surface with exactly the openings the design declares, and each
//      zipper is as long as the opening it closes.
//
// What a style declares beyond its seams (all optional):
//   seam.zip: n        the seam is a zipper (n = the zipper span it was sized
//                      for). It is an opening: its sides meet only through the zipper.
//   seam.sew: [[a, b], …]  the seam's instances, side by side, when the default
//                      reading of `count` (below) picks the wrong edges.
//   seam.self: true    each instance joins a copy of a piece to itself.
//   finish records (out.finishes): { name, how, edges, count, opening } where
//                      how is hem | bound | lining | opening (an edge of an
//                      opening; `opening` names it, default "Top opening") or
//                      caught (sewn into hardware, e.g. a strap's end). A caught
//                      finish with `sew: [[a, b], …]` instead catches those edges
//                      together in another seam (a pleat's folded end): they are glued.
//   piece.sew: { how: 'inserted' }  slid in, not sewn (foam, spacer mesh);
//              { how: 'applied', onto }  sewn flat onto another piece (pockets,
//                      the organiser, a back panel cover): its loose edges are
//                      stitched down, and it is not part of the shell.
//
// Instances: a seam is sewn `count` times (a zipper seam once). In instance i,
// the j-th mention of a piece with q copies uses copy i·m + j when there are
// enough copies for every mention (m mentions per instance), else (i + j) mod q:
// front.right to back.left, then back.right to front.left. ref.copy overrides.
window.BD = window.BD || {};

BD.sew = (function () {
  const G = BD.geom;
  const TOL = 1;          // mm, as BD.bags.checks: under a stitch width
  const SNAP = 0.3;       // mm: two vertices on one outline closer than this are one
  const OPEN = new Set(['hem', 'bound', 'lining', 'opening']);
  const list = (x) => (x == null ? [] : [].concat(x));

  // ---- Outlines and edge intervals ----

  function outline(pc) {
    const pts = pc.finished, cum = [0];
    for (let i = 1; i <= pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i % pts.length].x - pts[i - 1].x, pts[i % pts.length].y - pts[i - 1].y));
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a.x * b.y - b.x * a.y; }
    return { pts, cum, L: cum[pts.length], cw: area > 0 };   // y down: positive area runs clockwise on screen
  }
  // Arc length of the outline point nearest (x, y).
  function arcOf(o, x, y) {
    let best = { s: 0, d: Infinity };
    for (let i = 0; i < o.pts.length; i++) {
      const a = o.pts[i], b = o.pts[(i + 1) % o.pts.length], L = o.cum[i + 1] - o.cum[i];
      if (!L) continue;
      const t = Math.max(0, Math.min(L, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / L));
      const d = Math.hypot(a.x + (b.x - a.x) * t / L - x, a.y + (b.y - a.y) * t / L - y);
      if (d < best.d - 1e-9) best = { s: o.cum[i] + t, d };
    }
    return best.s;
  }
  const mod = (s, L) => ((s % L) + L) % L;
  // Where an edge ref sits on its piece: the forward stretch [s0, s0 + len).
  function locate(pc, o, ref) {
    if (ref.edge == null) return { s0: 0, len: o.L };
    const path = BD.parts.edgePath(pc, ref.edge);
    if (!path || path.length < 2) return null;
    const len = Math.min(o.L, G.polyLength(path));
    const s0 = Array.isArray(ref.edge) ? mod(ref.edge[0], o.L) : arcOf(o, path[0].x, path[0].y);
    return { s0: len >= o.L - TOL ? 0 : mod(s0, o.L), len: len >= o.L - TOL ? o.L : len };
  }
  // A point `u` (0..1) along an element, as an outline position.
  const posOn = (el, u) => mod(el.rev ? el.s0 + el.len * (1 - u) : el.s0 + el.len * u, el.L);

  // ---- Words ----

  function edgeWords(pc, el) {
    const mid = mod(el.s0 + el.len / 2, el.L), o = el.o;
    if (el.len >= el.L - TOL) return 'its whole outline';
    for (const [name, [i0, i1]] of Object.entries(pc.edges || {})) {
      const a = o.cum[i0], b = i1 > i0 ? o.cum[i1] : o.cum[i1] + o.L;
      if (mod(mid - a, o.L) <= b - a) return `its ${name} edge`;
    }
    const at = Math.round(mod(el.s0, el.L));
    return `${Math.round(el.len)} mm of its outline from ${at} mm round it`;
  }
  const copyWords = (pc, k) => (pc.qty > 1 ? ` (piece ${k + 1} of ${pc.qty})` : '');

  // ---- Reading the design ----

  // Every seam and finish as instances of resolved sides.
  function read(r) {
    const pieces = new Map(r.pieces.map((pc) => [pc.id, pc])), shapes = new Map();
    const shape = (pc) => shapes.get(pc.id) || shapes.set(pc.id, outline(pc)).get(pc.id);
    const errors = [];
    // Resolve one side of one instance; copies picked per the rule above.
    const side = (refs, pick, rec) => refs.map((ref) => {
      if (ref.len != null) return { gap: true, len: ref.len, label: ref.label || 'gap' };
      const pc = pieces.get(ref.piece);
      if (!pc) { errors.push({ seam: rec.name, problem: `${rec.name} names a piece "${ref.piece}" the design doesn't have.`, fix: 'This is a drafting bug in the app: report it.' }); return null; }
      const o = shape(pc), at = locate(pc, o, ref);
      if (!at) { errors.push({ seam: rec.name, problem: `${rec.name} names an edge "${ref.edge}" that ${pc.name} doesn't have.`, fix: 'This is a drafting bug in the app: report it.' }); return null; }
      const copy = ref.copy != null ? ref.copy : pick(ref.piece);
      return { piece: pc.id, pc, o, copy: copy % (pc.qty || 1), key: `${pc.id}#${copy % (pc.qty || 1)}`, s0: at.s0, len: at.len, L: o.L, rev: !!ref.rev, ref };
    });
    function instances(rec, sides) {
      if (rec.sew) return rec.sew.map((pair) => pair.map((s) => side(list(s), () => 0, rec)));
      const c = rec.zip ? 1 : Math.max(1, rec.count || 1);
      const refs = sides.flatMap(list).filter((x) => x.piece);
      const m = {};
      refs.forEach((x) => { m[x.piece] = (m[x.piece] || 0) + 1; });
      const out = [];
      for (let i = 0; i < c; i++) {
        const j = {};
        const pick = (id) => {
          const q = (pieces.get(id) || {}).qty || 1, n = j[id] = (j[id] == null ? 0 : j[id] + 1);
          if (rec.self) return i % q;
          return q >= c * m[id] ? i * m[id] + n : (i + n) % q;
        };
        out.push(sides.map((s) => side(list(s), pick, rec)));
      }
      return out;
    }
    const seams = [], finishes = [];
    const all = (r.seams || []).concat(r.liningSeams || []);
    for (const s of all) {
      if (!s.a) continue;
      if (s.b == null) finishes.push({ rec: s, how: 'bound', opening: s.name, inst: instances(s, [s.a]).map((x) => x[0]) });
      else seams.push({ rec: s, inst: instances(s, [s.a, s.b]) });
    }
    for (const f of r.finishes || []) {
      if (f.sew) { seams.push({ rec: f, inst: instances(f, []) }); continue; }
      const refs = list(f.edges), q = Math.max(...refs.map((x) => (pieces.get(x.piece) || {}).qty || 1));
      const rec = Object.assign({ count: f.count || q }, f);
      finishes.push({ rec, how: f.how, opening: OPEN.has(f.how) ? (f.opening || 'Top opening') : null, inst: instances(rec, [refs]).map((x) => x[0]) });
    }
    return { pieces, shape, seams, finishes, errors };
  }

  // ---- Check 1: every edge accounted for ----

  const isLoose = (el) => !!(el && !el.gap && el.pc.sew && el.pc.sew.how);
  const onto = (sides) => { const els = sides.flat().filter((el) => el && !el.gap); return els.some(isLoose) && els.some((el) => !isLoose(el)); };

  function account(d, errors) {
    const cover = new Map();   // copy key -> [{ a, b, by }]
    const put = (el, by) => {
      if (!el || el.gap) return;
      const list0 = cover.get(el.key) || cover.set(el.key, []).get(el.key);
      const a = el.s0, b = el.s0 + el.len;
      if (b <= el.L + 1e-9) list0.push({ a, b, by, el });
      else { list0.push({ a, b: el.L, by, el }); list0.push({ a: 0, b: b - el.L, by, el }); }
    };
    // A seam that sews a loose piece (applied) onto the shell uses up only the
    // loose piece's edge: the shell's edge still goes into its own seam.
    d.seams.forEach((s) => s.inst.forEach((sides) => {
      const on = onto(sides);
      sides.forEach((sd) => sd.forEach((el) => { if (!on || isLoose(el)) put(el, { name: s.rec.name, zip: !!s.rec.zip }); }));
    }));
    d.finishes.forEach((f) => f.inst.forEach((sd) => sd.forEach((el) => put(el, { name: f.rec.name, how: f.how, opening: f.opening }))));

    for (const pc of d.pieces.values()) {
      const how = pc.sew && pc.sew.how;
      if (how === 'inserted') continue;
      const o = d.shape(pc);
      for (let k = 0; k < (pc.qty || 1); k++) {
        const key = `${pc.id}#${k}`, ivs = (cover.get(key) || []).slice().sort((x, y) => x.a - y.a);
        const where = `${pc.name}${copyWords(pc, k)}`;
        if (!ivs.length) {
          if (how !== 'applied') errors.push({ piece: pc.name, problem: `${where} isn't sewn to anything.`, fix: 'Add the seams that join it to the bag, or say it is sewn on flat or slid in.' });
          continue;
        }
        let cur = 0, last = null;
        const gaps = [];
        for (const iv of ivs) {
          if (iv.a > cur + TOL) gaps.push([cur, iv.a]);
          if (last && iv.a < cur - TOL) {
            const el = Object.assign({}, iv.el, { s0: iv.a, len: Math.min(cur, iv.b) - iv.a });
            const same = last.by.name === iv.by.name;
            errors.push({ piece: pc.name, seam: iv.by.name, problem: `${where}: ${edgeWords(pc, el)} is sewn twice, by ${same ? `${iv.by.name} twice over` : `${last.by.name} and ${iv.by.name}`}.`,
              fix: 'Each edge goes into one seam. Check which edge each seam should use.' });
          }
          if (iv.b > cur) { cur = iv.b; last = iv; }
        }
        if (cur < o.L - TOL) gaps.push([cur, o.L]);
        // A gap running over the outline's start is one gap.
        if (gaps.length > 1 && gaps[0][0] < TOL && gaps[gaps.length - 1][1] > o.L - TOL) {
          const g = gaps.pop();
          gaps[0] = [g[0] - o.L, gaps[0][1]];
        }
        if (how === 'applied') continue;
        for (const [a, b] of gaps) {
          const el = { s0: mod(a, o.L), len: b - a, L: o.L, o };
          errors.push({ piece: pc.name, problem: `${where}: ${edgeWords(pc, el)} isn't sewn, finished or part of an opening (${Math.round(b - a)} mm left raw).`,
            fix: 'Sew it into a seam, finish it (hem or binding), or make it part of an opening.' });
        }
      }
    }
    return cover;
  }

  // ---- The glued surface (checks 2 and 3) ----

  function glue(d, cover, errors) {
    // Vertices on each copy's outline: sorted positions, merged within SNAP.
    const verts = new Map();
    const vlist = (key) => verts.get(key) || verts.set(key, []).get(key);
    const addV = (key, L, s) => {
      s = mod(s, L);
      const v = vlist(key);
      if (v.some((t) => Math.abs(t - s) < SNAP || Math.abs(Math.abs(t - s) - L) < SNAP)) return false;
      v.push(s); return true;
    };
    const vid = (key, L, s) => {
      s = mod(s, L);
      const v = vlist(key);
      let best = 0, bd = Infinity;
      v.forEach((t, i) => { const dd = Math.min(Math.abs(t - s), L - Math.abs(t - s)); if (dd < bd) { bd = dd; best = i; } });
      return `${key}@${v[best].toFixed(2)}`;
    };
    // A side laid out 0..1: its elements with their spans.
    const lay = (sd) => {
      const tot = sd.reduce((t, el) => t + (el ? el.len : 0), 0) || 1;
      let at = 0;
      return sd.filter(Boolean).map((el) => { const t0 = at / tot; at += el.len; return { el, t0, t1: at / tot }; });
    };
    const at = (laid, t) => laid.find((x) => t >= x.t0 - 1e-9 && t <= x.t1 + 1e-9);
    const allAt = (laid, t) => laid.filter((x) => !x.el.gap && t >= x.t0 - 1e-9 && t <= x.t1 + 1e-9);
    const glued = d.seams.filter((s) => !s.rec.zip);
    const joins = glued.flatMap((s) => s.inst.filter((sides) => !onto(sides)).map((sides) => ({ s, A: lay(sides[0]), B: lay(sides[1]) })));
    // Every element and finish end is a vertex; each join carries the vertices of
    // either side to the other until nothing new turns up.
    const ends = (laid) => laid.forEach(({ el }) => { if (!el.gap) { addV(el.key, el.L, el.s0); addV(el.key, el.L, el.s0 + el.len); } });
    joins.forEach((j) => { ends(j.A); ends(j.B); });
    d.seams.filter((s) => s.rec.zip).forEach((s) => s.inst.forEach((sides) => sides.forEach((sd) => ends(lay(sd)))));
    d.finishes.forEach((f) => f.inst.forEach((sd) => ends(lay(sd))));
    const tOf = (x, s) => {   // outline position s on element x (if inside) -> t
      const el = x.el, u = mod(s - el.s0, el.L);
      if (u > el.len + 1e-6) return null;
      const f = el.rev ? 1 - u / el.len : u / el.len;
      return x.t0 + f * (x.t1 - x.t0);
    };
    const tsOf = (j) => {
      const ts = new Set([0, 1]);
      for (const x of j.A.concat(j.B)) { ts.add(x.t0); ts.add(x.t1); if (!x.el.gap) vlist(x.el.key).forEach((s) => { const t = tOf(x, s); if (t != null) ts.add(t); }); }
      return [...ts].sort((a, b) => a - b).filter((t, i, a) => !i || t - a[i - 1] > 1e-7);
    };
    for (let round = 0, grew = true; grew && round < 6; round++) {
      grew = false;
      for (const j of joins) for (const t of tsOf(j)) for (const laid of [j.A, j.B]) {
        const x = at(laid, t);
        if (x && !x.el.gap && addV(x.el.key, x.el.L, posOn(x.el, (t - x.t0) / ((x.t1 - x.t0) || 1)))) grew = true;
      }
    }
    for (const v of verts.values()) v.sort((a, b) => a - b);

    // Union-find over vertices, segments and copies.
    const parent = new Map();
    const find = (x) => { if (!parent.has(x)) parent.set(x, x); let r = x; while (parent.get(r) !== r) r = parent.get(r); parent.set(x, r); return r; };
    const unite = (a, b) => parent.set(find(a), find(b));
    // Segment k of a copy runs from vertex k to vertex k+1 round its outline.
    const segOf = (key, L, s) => {
      const v = vlist(key); s = mod(s, L);
      let k = v.length - 1;
      for (let i = 0; i < v.length; i++) if (v[i] <= s + 1e-6) k = i;
      return `${key}:${k}`;
    };
    const keyL = new Map();
    for (const pc of d.pieces.values()) for (let k = 0; k < (pc.qty || 1); k++) keyL.set(`${pc.id}#${k}`, d.shape(pc).L);
    const gluedSeg = new Map(), sigma = [];   // seg -> glue count; [keyA, dirA, keyB, dirB, seam]
    const point = (x, t) => posOn(x.el, (t - x.t0) / ((x.t1 - x.t0) || 1));
    // Where one side passes from one piece to the next, the other side's point
    // meets both ends; those are joined only after check 2b has asked whether
    // the two ends meet anyway.
    const later = [];
    for (const j of joins) {
      const ts = tsOf(j);
      for (const t of ts) {
        const xa = allAt(j.A, t), xb = allAt(j.B, t);
        const ids = xa.map((x) => vid(x.el.key, x.el.L, point(x, t))).concat(xb.map((x) => vid(x.el.key, x.el.L, point(x, t))));
        if (xa.length > 1 || xb.length > 1) later.push(ids);
        else if (xa.length && xb.length) unite(ids[0], ids[1]);
      }
      for (let i = 1; i < ts.length; i++) {
        const m = (ts[i - 1] + ts[i]) / 2, xa = at(j.A, m), xb = at(j.B, m);
        if (!xa || !xb || xa.el.gap || xb.el.gap) continue;
        const sa = segOf(xa.el.key, xa.el.L, point(xa, m)), sb = segOf(xb.el.key, xb.el.L, point(xb, m));
        unite(sa, sb);
        gluedSeg.set(sa, (gluedSeg.get(sa) || 0) + 1); gluedSeg.set(sb, (gluedSeg.get(sb) || 0) + 1);
        unite('P:' + xa.el.key, 'P:' + xb.el.key);
        sigma.push([xa.el, xb.el, j.s.rec.name]);
      }
    }
    const loose = isLoose;   // organiser, pockets, pads: not checked for 2b/2c
    // Applied pieces hang on their host (they aren't part of its surface).
    const shellKeys = [...keyL.keys()].filter((key) => { const pc = d.pieces.get(key.split('#')[0]); return !(pc.sew && pc.sew.how); });

    // Check 2b: edges sewn end to end on one side of a seam meet.
    const endV = (el, which) => vid(el.key, el.L, which === 'start' ? (el.rev ? el.s0 + el.len : el.s0) : (el.rev ? el.s0 : el.s0 + el.len));
    const said = new Set();
    for (const s of glued) s.inst.forEach((sides) => sides.forEach((sd) => {
      for (let i = 1; i < sd.length; i++) {
        const p0 = sd[i - 1], p1 = sd[i];
        if (!p0 || !p1 || p0.gap || p1.gap || loose(p0) || loose(p1)) continue;
        if (find(endV(p0, 'end')) === find(endV(p1, 'start')) || said.has(s.rec.name)) continue;
        said.add(s.rec.name);
        errors.push({ seam: s.rec.name, problem: `${s.rec.name}: ${p0.pc.name}${copyWords(p0.pc, p0.copy)} and ${p1.pc.name}${copyWords(p1.pc, p1.copy)} are sewn end to end along one side, but their ends don't meet on the sewn bag.`,
          fix: 'The edges along one side of a seam must follow on from each other. Check the order and direction of its edges.' });
      }
    }));

    later.forEach((ids) => ids.slice(1).forEach((x) => unite(ids[0], x)));

    // Check 2c: right sides together. Give every copy a side (+1 right side up,
    // -1 flipped); each join must run its two edges against each other.
    const dir = (el) => (el.rev ? -1 : 1) * (el.o.cw ? 1 : -1);
    const side = new Map(), adj = new Map();
    const link = (a, b, rel, name) => { (adj.get(a) || adj.set(a, []).get(a)).push([b, rel, name]); (adj.get(b) || adj.set(b, []).get(b)).push([a, rel, name]); };
    sigma.forEach(([ea, eb, name]) => { if (!loose(ea) && !loose(eb)) link(ea.key, eb.key, -dir(ea) * dir(eb), name); });
    const twisted = new Set();
    for (const start of keyL.keys()) {
      if (side.has(start) || !adj.has(start)) continue;
      side.set(start, 1);
      const q = [start];
      while (q.length) {
        const k = q.shift();
        for (const [n, rel, name] of adj.get(k)) {
          const want = side.get(k) * rel;
          if (!side.has(n)) { side.set(n, want); q.push(n); }
          else if (side.get(n) !== want && !twisted.has(name)) {
            twisted.add(name);
            errors.push({ seam: name, problem: `${name} is twisted: with it, the pieces can't all have their right side out at once.`, fix: 'Turn one side of the seam end for end (sew it the other way round), so right sides meet.' });
          }
        }
      }
    }

    // Check 3: each shell closes into a bag with its declared openings.
    const labels = new Map();   // seg -> opening name | 'gap'
    for (const [key, ivs] of cover) for (const iv of ivs) {
      const name = iv.by.zip ? iv.by.name : iv.by.opening;
      if (!name) continue;
      for (let k = 0, v = vlist(key); k < v.length; k++) {
        const a = v[k], b = k + 1 < v.length ? v[k + 1] : v[0] + keyL.get(key), m = mod((a + b) / 2, keyL.get(key));
        if (m >= iv.a - 1e-6 && m <= iv.b + 1e-6) labels.set(`${key}:${k}`, name);
      }
    }
    const comps = new Map();
    shellKeys.forEach((key) => { const c = find('P:' + key); (comps.get(c) || comps.set(c, []).get(c)).push(key); });
    const shells = [];
    for (const keys of comps.values()) {
      const vs = new Set(), es = new Set(), bnd = [];
      for (const key of keys) {
        const v = vlist(key);
        if (!v.length) continue;
        v.forEach((s, k) => {
          vs.add(find(`${key}@${s.toFixed(2)}`));
          const seg = `${key}:${k}`;
          es.add(find(seg));
          if (!gluedSeg.get(seg)) bnd.push([seg, find(`${key}@${s.toFixed(2)}`), find(`${key}@${v[(k + 1) % v.length].toFixed(2)}`)]);
        });
      }
      // Boundary loops: the unglued segments, joined at their vertices.
      const bp = new Map(), bf = (x) => { if (!bp.has(x)) bp.set(x, x); let r = x; while (bp.get(r) !== r) r = bp.get(r); return r; };
      bnd.forEach(([seg, v0, v1]) => { bp.set(bf(v0), bf(v1)); bp.set(bf(seg), bf(v1)); });
      const loops = new Map();
      bnd.forEach(([seg]) => { const l = bf(seg); (loops.get(l) || loops.set(l, new Set()).get(l)).add(labels.get(seg) || null); });
      const names = new Set([...loops.values()].flatMap((x) => [...x]).filter(Boolean));
      const pcs = [...new Set(keys.map((k) => d.pieces.get(k.split('#')[0]).name))];
      shells.push({ keys, pcs, V: vs.size, E: es.size, F: keys.length, loops: [...loops.values()], names: [...names] });
    }
    const bags = shells.filter((sh) => sh.names.length);
    if (!bags.length) errors.push({ piece: null, problem: 'Sewn up, the pieces have no opening: there is no way into the bag.', fix: 'Give the bag an opening (a zipper, or a hemmed or bound top).' });
    for (const sh of shells) {
      const what = sh.pcs.join(', ');
      if (!sh.names.length) {
        errors.push({ piece: sh.pcs[0], problem: `${what} ${sh.pcs.length > 1 ? 'are' : 'is'} sewn ${sh.pcs.length > 1 ? 'to each other' : 'up'} but not to the bag.`, fix: 'Add the seam that joins them to the bag, or say they are sewn on flat.' });
        continue;
      }
      const chi = sh.V - sh.E + sh.F, h = sh.loops.length;
      if (chi !== 2 - h) {
        errors.push({ piece: sh.pcs[0], problem: `Sewn up, ${what} ${chi < 2 - h ? 'make a tube or a ring' : 'don\'t make one bag shape'}, not a bag with ${h} opening${h === 1 ? '' : 's'}.`, fix: 'A seam joins the wrong edges. Check each seam\'s edges.' });
      }
      sh.loops.forEach((names) => {
        const n = [...names].filter(Boolean);
        if (!n.length) errors.push({ piece: sh.pcs[0], problem: `Sewn up, ${what} leave a hole that isn't one of the bag's openings.`, fix: 'Sew the edges round it, or declare it as an opening.' });
        if (n.length > 1) errors.push({ piece: sh.pcs[0], problem: `Sewn up, ${n.join(' and ')} run into each other as one opening.`, fix: 'Close the seam between them, or make them one opening.' });
      });
      const opened = new Set(sh.loops.flatMap((x) => [...x]).filter(Boolean));
      if (h < opened.size) errors.push({ piece: sh.pcs[0], problem: `Sewn up, ${what} have ${h} opening${h === 1 ? '' : 's'}, but ${[...opened].join(', ')} should each be one.`, fix: 'Check the seams between those openings.' });
    }
    return { shells };
  }

  // ---- Zippers: each as long as the opening it closes ----

  function zippers(d, errors) {
    for (const s of d.seams) if (s.rec.zip) s.inst.forEach((sides) => sides.forEach((sd, i) => {
      const len = sd.reduce((t, el) => t + (el && !el.gap ? el.len : 0), 0);
      if (Math.abs(len - s.rec.zip) > TOL) errors.push({ seam: s.rec.name, problem: `${s.rec.name}: the zipper is sized for ${Math.round(s.rec.zip)} mm but the opening it closes is ${Math.round(len)} mm on ${i ? 'the other' : 'one'} side.`, fix: 'Size the zipper from the zipper edge it is sewn to.' });
    }));
  }

  // Lengths of explicitly listed instances (the drafted seams' own lengths and
  // notches are BD.bags.checks).
  function lengths(d, errors) {
    for (const s of d.seams) if (s.rec.sew) s.inst.forEach(([a, b]) => {
      const la = a.reduce((t, el) => t + (el ? el.len : 0), 0), lb = b.reduce((t, el) => t + (el ? el.len : 0), 0);
      if (Math.abs(la - lb) > TOL) errors.push({ seam: s.rec.name, problem: `${s.rec.name}: one side is ${Math.round(la)} mm and the other ${Math.round(lb)} mm.`, fix: 'Both sides of a seam must be the same length.' });
    });
  }

  // Sew a drafted bag (BD.engine.compute's result).
  function check(r) {
    const errors = [], warnings = [];
    if (r.error) return { ok: false, errors: [{ piece: null, problem: r.error, fix: 'The app could not draft this. Run check for the problem.' }], warnings };
    (r.checks || []).filter((c) => !c.ok).forEach((c) => errors.push({ seam: c.name, problem: c.message, fix: 'The two sides of this seam don\'t match, so it won\'t sew flat.' }));
    const d = read(r);
    errors.push(...d.errors);
    const cover = account(d, errors);
    lengths(d, errors);
    zippers(d, errors);
    const g = glue(d, cover, errors);
    const sewn = {
      pieces: r.pieces.reduce((t, pc) => t + (pc.qty || 1), 0),
      seams: d.seams.reduce((t, s) => t + s.inst.length, 0),
      shells: g.shells.filter((sh) => sh.names.length).map((sh) => ({ pieces: sh.pcs, openings: sh.names }))
    };
    return { ok: !errors.length, errors, warnings, sewn };
  }

  return { TOL, check, outline, locate };
})();
