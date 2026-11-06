// Shaped and tapered gussets: the band that wraps a bag between its front and
// back faces. Its width can change along it (a width profile through a few
// stations), and the front face can be smaller than the back (a taper), which
// bends the band. Either way each long edge is sized to the face run it joins,
// the way a sleeve cap is sized to its armhole. Units mm, y down.
window.BD = window.BD || {};

BD.gusset = (function () {
  const G = BD.geom;
  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, (p.z || 0) - (q.z || 0));

  // ---- Width profile ----

  // Width at fraction t of the gusset's length (0 = an end, 0.5 = the centre)
  // through stations [[t, w], ...], t rising from 0 to at most 0.5 and mirrored
  // about the centre. A monotone cubic (Fritsch-Carlson): the edge never bulges
  // past a station's width, and it runs flat at the ends and at the centre.
  function profile(st) {
    const n = st.length;
    if (n < 2) return () => st[0][1];
    const h = [], d = [], m = [0];
    for (let i = 0; i < n - 1; i++) { h.push(st[i + 1][0] - st[i][0]); d.push((st[i + 1][1] - st[i][1]) / h[i]); }
    for (let i = 1; i < n - 1; i++) {
      m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
    }
    m[n - 1] = 0;
    return (t) => {
      t = Math.min(t, 1 - t);
      if (t <= st[0][0]) return st[0][1];
      if (t >= st[n - 1][0]) return st[n - 1][1];
      let i = 0;
      while (i < n - 2 && t > st[i + 1][0]) i++;
      const u = (t - st[i][0]) / h[i], u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * st[i][1] + (u3 - 2 * u2 + u) * h[i] * m[i] + (3 * u2 - 2 * u3) * st[i + 1][1] + (u3 - u2) * h[i] * m[i + 1];
    };
  }

  // The design's stations: width at the gusset's ends (top), at the sides
  // (tSide along) and at the base centre. A width left at 0 takes the depth D;
  // none goes below `min`.
  // Width edits dragged on the pattern (BD.bagEdits: gusset.top, .side, .base)
  // are added on and held between half and twice the width before the edit
  // (and no less than `min`; `held` collects any held); the
  // result's `edit` lists each station's key, t, its width before the edit
  // (`base`) and the edit's allowed range.
  function stations(p, D, tSide, min, held) {
    const lo = min || 10, E = BD.bagEdits, base = (v) => Math.max(lo, v > 0 ? v : D);
    const ts = [0, Math.max(0.05, Math.min(0.45, tSide)), 0.5], keys = ['gusset.top', 'gusset.side', 'gusset.base'];
    const b = [p.gussetTop, p.gussetSide, p.gussetBase].map(base);
    const lo2 = (i) => Math.max(lo, b[i] / 2), st = ts.map((t, i) => [t, E.apply(p, keys[i], b[i], lo2(i), 2 * b[i], held)]);
    st.edit = ts.map((t, i) => ({ key: keys[i], t, base: b[i], value: st[i][1], range: [lo2(i) - b[i], b[i]] }));
    return st;
  }
  // How much smaller the front face is, each side (mm): the taper set as a
  // percentage of the face width (frontInsetPct) when given, else the fixed inset.
  const inset = (p) => (p.frontInsetPct > 0 ? p.W * p.frontInsetPct / 100 : (p.frontInset || 0));
  const uniform = (st) => st.every((s) => Math.abs(s[1] - st[0][1]) < 1e-9);
  // True when the design's gusset is today's plain one: same width all along, front = back.
  const plain = (p, D) => !(inset(p) > 0) && !BD.bagEdits.any(p, 'gusset.') && [p.gussetTop, p.gussetSide, p.gussetBase].every((v) => !(v > 0) || Math.abs(v - D) < 1e-9);

  // ---- Matching two runs ----

  // Arc length along an open polyline to its point nearest q.
  function along(run, q) {
    let acc = 0, best = { s: 0, d: Infinity };
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1], b = run[i], L = Math.hypot(b.x - a.x, b.y - a.y);
      if (!L) continue;
      const t = Math.max(0, Math.min(L, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / L));
      const d = Math.hypot(a.x + (b.x - a.x) * t / L - q.x, a.y + (b.y - a.y) * t / L - q.y);
      if (d < best.d - 1e-9) best = { s: acc + t, d };
      acc += L;
    }
    return best.s;
  }

  // Points facing each other on two runs (open polylines a and b), matched by
  // how far along they are between corresponding key points: ka[k] on a faces
  // kb[k] on b (arc lengths, rising from 0 to the run's length). Every vertex
  // of both runs is kept, so each side still measures its run exactly; no step
  // is longer than `step`. t: how far along b each pair is (0..1).
  function match(a, ka, b, kb, step) {
    const cum = (r) => r.reduce((c, q, i) => (i ? c.concat(c[i - 1] + Math.hypot(q.x - r[i - 1].x, q.y - r[i - 1].y)) : [0]), []);
    const ca = cum(a), cb = cum(b), Lb = cb[cb.length - 1];
    const A = [], B = [], T = [];
    const push = (sa, sb) => { const p = G.alongPolyline(a, sa), q = G.alongPolyline(b, sb); A.push({ x: p.x, y: p.y }); B.push({ x: q.x, y: q.y }); T.push(sb / Lb); };
    for (let k = 0; k < ka.length - 1; k++) {
      const la = ka[k + 1] - ka[k], lb = kb[k + 1] - kb[k], span = Math.max(la, lb);
      if (span < 1e-9) continue;
      const fr = [0];
      if (la > 1e-9) ca.forEach((s) => { if (s > ka[k] && s < ka[k + 1]) fr.push((s - ka[k]) / la); });
      if (lb > 1e-9) cb.forEach((s) => { if (s > kb[k] && s < kb[k + 1]) fr.push((s - kb[k]) / lb); });
      fr.push(1);
      fr.sort((x, y) => x - y);
      for (let i = fr.length - 1; i > 0; i--) if (fr[i] - fr[i - 1] < 1e-9) fr.splice(i, 1);
      for (let i = 0; i < fr.length - 1; i++) {
        const n = Math.max(1, Math.ceil((fr[i + 1] - fr[i]) * span / step));
        for (let j = 0; j < n; j++) { const f = fr[i] + (fr[i + 1] - fr[i]) * j / n; push(ka[k] + f * la, kb[k] + f * lb); }
      }
    }
    push(ka[ka.length - 1], kb[kb.length - 1]);
    return { a: A, b: B, t: T };
  }

  // ---- Laying a band flat ----

  // The ruled surface between matched 3D polylines a (front) and b (back), cut
  // into triangles across its rulings and laid flat one triangle at a time.
  // Each triangle keeps its three side lengths, so each flat edge measures
  // exactly what its 3D run does. The band runs left to right, a above b.
  function unroll(a, b) {
    // Third corner of the triangle on p-q with sides dp and dq, clockwise on screen (y down).
    function place(p, q, dp, dq) {
      const L = Math.hypot(q.x - p.x, q.y - p.y) || 1e-12, ux = (q.x - p.x) / L, uy = (q.y - p.y) / L;
      const x = (dp * dp - dq * dq + L * L) / (2 * L), y = -Math.sqrt(Math.max(0, dp * dp - x * x));
      return { x: p.x + ux * x - uy * y, y: p.y + uy * x + ux * y };
    }
    const fa = [{ x: 0, y: 0 }], fb = [{ x: 0, y: dist(a[0], b[0]) }];
    for (let i = 0; i < a.length - 1; i++) {
      if (dist(a[i], b[i + 1]) <= dist(b[i], a[i + 1])) {
        fb.push(place(fa[i], fb[i], dist(a[i], b[i + 1]), dist(b[i], b[i + 1])));
        fa.push(place(fa[i], fb[i + 1], dist(a[i], a[i + 1]), dist(b[i + 1], a[i + 1])));
      } else {
        fa.push(place(fa[i], fb[i], dist(a[i], a[i + 1]), dist(b[i], a[i + 1])));
        fb.push(place(fa[i + 1], fb[i], dist(a[i + 1], b[i + 1]), dist(b[i], b[i + 1])));
      }
    }
    return { a: fa, b: fb };
  }

  // A band round a mid-curve: stations i = 0..n-1, seg[i] the mid-curve from
  // station i to i+1, turn[i] its change of direction at station i, half[i]
  // the half-width either side (square to the mid-curve). Lengths scale by
  // lam, turns by mu. Returns its two edges, left to right.
  function lay(seg, turn, half, lam, mu) {
    const n = half.length, C = [{ x: 0, y: 0 }], dir = [];
    let a = 0;
    for (let i = 0; i < n - 1; i++) {
      a += mu * turn[i];
      dir.push(a);
      C.push({ x: C[i].x + lam * seg[i] * Math.cos(a), y: C[i].y + lam * seg[i] * Math.sin(a) });
    }
    const top = [], bot = [];
    for (let i = 0; i < n; i++) {
      const m = (dir[Math.max(0, i - 1)] + dir[Math.min(n - 2, i)]) / 2, nx = -Math.sin(m), ny = Math.cos(m);
      top.push({ x: C[i].x - half[i] * nx, y: C[i].y - half[i] * ny });
      bot.push({ x: C[i].x + half[i] * nx, y: C[i].y + half[i] * ny });
    }
    return { top, bot };
  }

  // Scale the band's length (and its bend, if it has one) until its top edge
  // measures lt and its bottom edge lb.
  function fit(seg, turn, half, lt, lb) {
    if (!turn.some((x) => x)) return bendTo(seg, turn, half, lt, lb).r;
    // The bend where the band's own rulings turn; if that can't make up the
    // difference before the band folds over itself (a narrow band, where the
    // turns fall at its narrow parts), an even bend along its length instead.
    const a = bendTo(seg, turn, half, lt, lb);
    if (a.err < 0.05) return a.r;
    const L = seg.reduce((x, y) => x + y, 0) || 1, even = seg.map((s, i) => (i ? (seg[i - 1] + s) / 2 / L : 0)).concat([0]);
    const b = bendTo(seg, even, half, lt, lb);
    return (b.err < a.err ? b : a).r;
  }
  // x in [lo, hi] where the increasing f(x) reaches want, to within tol
  // (Illinois false position: the edge lengths are nearly straight lines in
  // the scale and the bend, so a few steps do what halving took 40–50 for).
  function root(f, want, lo, hi, tol) {
    let flo = f(lo) - want, fhi = f(hi) - want, side = 0;
    if (flo >= 0) return lo;
    if (fhi <= 0) return hi;
    for (let k = 0; k < 100; k++) {
      let m = (lo * fhi - hi * flo) / (fhi - flo);
      if (!(m > lo && m < hi)) m = (lo + hi) / 2;
      const fm = f(m) - want;
      if (Math.abs(fm) <= tol || hi - lo <= 1e-12 * Math.max(1, Math.abs(m))) return m;
      if (fm < 0) { lo = m; flo = fm; if (side < 0) fhi /= 2; side = -1; } else { hi = m; fhi = fm; if (side > 0) flo /= 2; side = 1; }
    }
    return (lo + hi) / 2;
  }
  const TOL = 1e-9;   // mm

  function bendTo(seg, turn, half, lt, lb) {
    const mean = (r) => (G.polyLength(r.top) + G.polyLength(r.bot)) / 2, want = (lt + lb) / 2;
    const atBend = (mu) => {
      const at = (lam) => mean(lay(seg, turn, half, lam, mu));
      let hi = 1;
      while (at(hi) < want && hi < 1e6) hi *= 2;
      return lay(seg, turn, half, root(at, want, 0, hi, TOL), mu);
    };
    if (!turn.some((x) => x)) return { r: atBend(0), err: 0 };
    // Unbent, both edges measure the same; bending one way lengthens the
    // bottom edge (sense sg), the other way the top. Solve for the edge that
    // must be longer, the bend's sense set by which one it is.
    const gap0 = (mu) => { const r = atBend(mu); return G.polyLength(r.bot) - G.polyLength(r.top); };
    const sg = gap0(1e-3) >= 0 ? 1 : -1, dir = lb - lt >= 0 ? sg : -sg, need = Math.abs(lb - lt);
    const gap = (m) => (dir === sg ? 1 : -1) * gap0(dir * m);
    let hi = 1;
    while (gap(hi) < need && hi < 64) hi *= 2;
    const r = atBend(dir * root(gap, need, 0, hi, TOL));
    return { r, err: Math.abs(G.polyLength(r.top) - lt) + Math.abs(G.polyLength(r.bot) - lb) };
  }

  // An open polyline made L long by extending or trimming it at both ends.
  function stretch(r, L) {
    const n = r.length, len = G.polyLength(r), d = (L - len) / 2;
    if (Math.abs(d) < 1e-9) return r;
    if (d < 0) return G.subPath(r, -d, len + d);
    const ext = (q, i, step) => {
      let j = i + step;
      while (j > 0 && j < n - 1 && Math.hypot(r[j].x - q.x, r[j].y - q.y) < 1e-6) j += step;
      const o = r[j], l = Math.hypot(q.x - o.x, q.y - o.y) || 1;
      return { x: q.x + (q.x - o.x) / l * d, y: q.y + (q.y - o.y) / l * d };
    };
    return [ext(r[0], 0, 1)].concat(r.slice(1, n - 1), [ext(r[n - 1], n - 1, -1)]);
  }

  // A gusset laid flat. o: { widths (stations, see profile, or a function of
  // t), sa: { top, right, bottom, left }, and either length (both faces the
  // same: each edge's length) or front, back, t (matched runs from `match`,
  // front placed over the back face), optionally with lengths: [top, bottom]
  // to fit the edges to instead of the runs' own lengths}. The top edge sews
  // to the front face and the bottom edge to the back, both left to right; the
  // ends close the band (left = t 0).
  // Returns { shape, top, bot, ends: [left, right], notches(front, back) }.
  function band(o) {
    const { top, bot } = layout(o);
    return shapeOf(top, bot, o.sa);
  }

  // The band's two edges, laid flat (see band): point i of top faces point i
  // of bot across the band.
  function layout(o) {
    const fn = typeof o.widths === 'function', w = fn ? o.widths : profile(o.widths);
    let top, bot;
    if (!o.front) {
      // Straight down the middle; the length solves so each edge, curving
      // with the width, measures o.length.
      const n = 2 * Math.max(8, Math.ceil(o.length / 6)) + 1, seg = [], turn = [], half = [];
      for (let i = 0; i < n; i++) { half.push(w(i / (n - 1)) / 2); turn.push(0); if (i < n - 1) seg.push(o.length / (n - 1)); }
      ({ top, bot } = fit(seg, turn, half, o.length, o.length));
    } else {
      // The ruled surface between the faces, front lifted by the gusset width.
      const A = o.front.map((q, i) => ({ x: q.x, y: q.y, z: w(o.t[i]) })), B = o.back.map((q) => ({ x: q.x, y: q.y, z: 0 }));
      const flat = unroll(A, B);
      if (!fn && uniform(o.widths)) {
        ({ a: top, b: bot } = flat);
        // Edges held to set lengths (zipper panel strips): the difference is
        // added or trimmed half at each end, along the edge, so the shape and
        // the ends' lengths stay (to second order).
        if (o.lengths) [top, bot] = [top, bot].map((r, i) => stretch(r, o.lengths[i]));
      } else {
        // A width that changes lifts the front run off its face's plane, so
        // the unrolled front edge comes out long. Keep the unrolled band's bend
        // and re-solve its length and bend so both edges fit their faces. The
        // bend is read off the rulings, which turn smoothly even where matched
        // points crowd together.
        const M = flat.a.map((q, i) => ({ x: (q.x + flat.b[i].x) / 2, y: (q.y + flat.b[i].y) / 2 }));
        const ang = flat.a.map((q, i) => Math.atan2(flat.b[i].y - q.y, flat.b[i].x - q.x));
        const d = (i, j) => Math.atan2(Math.sin(ang[i] - ang[j]), Math.cos(ang[i] - ang[j]));
        const seg = [], turn = [0];
        for (let i = 0; i < M.length - 1; i++) {
          seg.push(dist(M[i], M[i + 1]));
          if (i) turn.push(d(i + 1, i - 1) / 2);
        }
        turn.push(0);
        ({ top, bot } = fit(seg, turn, A.map((q, i) => dist(q, B[i]) / 2), ...(o.lengths || [G.polyLength(o.front), G.polyLength(o.back)])));
      }
      // Lay the band level: its ends at the same height.
      const m0 = { x: (top[0].x + bot[0].x) / 2, y: (top[0].y + bot[0].y) / 2 };
      const k = top.length - 1, m1 = { x: (top[k].x + bot[k].x) / 2, y: (top[k].y + bot[k].y) / 2 };
      const ang = -Math.atan2(m1.y - m0.y, m1.x - m0.x);
      top = G.rotate(top, m0, ang); bot = G.rotate(bot, m0, ang);
    }
    return { top, bot };
  }

  // A piece between two edges laid flat, top and bot, both left to right (see band).
  function shapeOf(top, bot, sa) {
    const clean = (r) => r.filter((q, i) => !i || Math.hypot(q.x - r[i - 1].x, q.y - r[i - 1].y) > 1e-9);
    top = clean(top); bot = clean(bot);
    const nT = top.length, nB = bot.length, pts = top.concat(bot.slice().reverse());
    const sl = [].concat(Array(nT - 1).fill(sa.top), [sa.right], Array(nB - 1).fill(sa.bottom), [sa.left]);
    const shape = G.nameEdges({ pts, sa: sl, tags: pts.map(() => null) },
      { top: [0, nT - 1], right: [nT - 1, nT], bottom: [nT, nT + nB - 1], left: [nT + nB - 1, nT + nB] });
    const lt = G.polyLength(top), lr = dist(top[nT - 1], bot[nB - 1]), lb = G.polyLength(bot);
    return {
      shape, top, bot, ends: [dist(top[0], bot[0]), lr],
      // Notches by arc length from the left end along the top (front) and bottom (back) edges.
      notches: (front, back) => front.map((s) => ({ s })).concat(back.map((s) => ({ s: lt + lr + lb - s })))
    };
  }

  // The gusset between two faces. back, front: { run (the stitch line the
  // gusset joins, an open polyline; the front's placed over the back face),
  // keys (points on the run that face each other, ends included) }. front is
  // null when the faces are the same. widths: stations; sa as for band.
  function join(back, front, widths, sa) {
    if (!front) return band({ length: G.polyLength(back.run), widths, sa });
    const m = pairs(back, front);
    return band({ front: m.a, back: m.b, t: m.t, widths, sa });
  }

  // The points facing each other on the gusset's two runs (see match). With
  // one face (front null) the run faces itself: the same points at both heights.
  function pairs(back, front) {
    if (!front) { const L = G.polyLength(back.run); return match(back.run, [0, L], back.run, [0, L], 4); }
    const keys = (side) => side.keys.map((q, i, all) => (i === all.length - 1 ? G.polyLength(side.run) : i ? along(side.run, q) : 0));
    return match(front.run, keys(front), back.run, keys(back), 4);
  }

  // The 3D form of a wrap-around gusset bag, for the preview (BD.model3d reads
  // it from result.mockup.wrap). The back face lies at height 0 and the front
  // at the gusset width w(t); pair i of a/b is a ruling of the gusset between
  // them. back, front: as for join, plus `close`, the rest of that face's
  // outline from the run's end round to its start (the top edge), in the
  // back's frame (mm, y down). o: { ids: { back, front, gusset, topFront,
  // topBack } piece ids; top: 'zip' closes the top with a zipper panel between
  // the closing edges, 'open' leaves it open; zip: the exposed zipper width }.
  function form(back, front, widths, o) {
    const m = pairs(back, front), fr = front || back, close = (s) => (s.close && s.close.length > 1 ? s.close : null);
    return Object.assign({ widths, a: m.a, b: m.b, t: m.t, frontClose: close(fr), backClose: close(back) }, o);
  }

  // A zipper panel over the top of a tapered bag (front face smaller than the
  // back): the band between the faces' top runs (back, front as for join; the
  // front lifted by the gusset's end width h), cut along its rulings into a
  // front strip, the zipper (`zip` wide) and a back strip. The zipper's two
  // tapes are the same length, the band's centre line (lz): each strip is laid
  // flat exactly, then its zipper edge lengthened or trimmed to lz at its ends
  // (the strips' own zipper lines differ from lz by about 1% for a modest
  // taper; `ease` reports the larger difference as a fraction).
  // sa: { face, zip, ends }. Returns { front, back (as band(); the front
  // strip's top and the back strip's bottom sew to the faces), lz, ws (strip
  // width at the ends) }.
  function zipPanel(back, front, h, zip, sa) {
    const m = pairs(back, front), A = m.a, B = m.b, T = m.t;
    const end = Math.hypot(h, A[0].x - B[0].x, A[0].y - B[0].y), u = Math.max(0, (end - zip) / 2) / end;
    const at = (f) => A.map((q, i) => ({ x: q.x + (B[i].x - q.x) * f, y: q.y + (B[i].y - q.y) * f }));
    const lz = G.polyLength(at(0.5)), w = [[0, h * u], [0.5, h * u]];
    return {
      front: band({ front: A, back: at(u), t: T, widths: w, sa: { top: sa.face, right: sa.ends, bottom: sa.zip, left: sa.ends }, lengths: [G.polyLength(A), lz] }),
      back: band({ front: at(1 - u), back: B, t: T, widths: w, sa: { top: sa.zip, right: sa.ends, bottom: sa.face, left: sa.ends }, lengths: [lz, G.polyLength(B)] }),
      lz, ws: u * end, ease: Math.max(Math.abs(G.polyLength(at(u)) - lz), Math.abs(G.polyLength(at(1 - u)) - lz)) / lz
    };
  }

  // An open polyline made L long at both ends, like stretch, but each end
  // swings round the matching end of the opposite edge (f0, f1) instead of
  // running on along the polyline, so the piece's ends keep their lengths
  // and still meet the next piece's ends (a zipper gusset half against the
  // base gusset). Falls back to stretch where the swing can't reach.
  function pivot(r, L, f0, f1) {
    const n = r.length, d = (L - G.polyLength(r)) / 2;
    if (Math.abs(d) < 1e-9) return r;
    const swing = (i, step, f) => {
      let j = i + step;
      while (j > 0 && j < n - 1 && dist(r[j], r[i]) < 1e-6) j += step;
      const q = r[i], o = r[j], e = dist(q, f), l = dist(q, o) + d, D = dist(o, f);
      if (l <= 0 || D < 1e-9 || D > e + l || D < Math.abs(e - l)) return null;
      // Circles round f (radius e) and o (radius l): the meeting point on q's side of the line f–o.
      const a = (e * e - l * l + D * D) / (2 * D), h = Math.sqrt(Math.max(0, e * e - a * a));
      const ux = (o.x - f.x) / D, uy = (o.y - f.y) / D, mx = f.x + ux * a, my = f.y + uy * a;
      const side = Math.sign((o.x - f.x) * (q.y - f.y) - (o.y - f.y) * (q.x - f.x)) || 1;
      return { x: mx - side * uy * h, y: my + side * ux * h };
    };
    const a = swing(0, 1, f0), b = swing(n - 1, -1, f1);
    if (!a || !b) return stretch(r, L);
    return [a].concat(r.slice(1, n - 1), [b]);
  }

  // ---- Clamshell: a zipper gusset round most of the bag ----

  // A width round the whole loop of a bag's gusset, from stations over T, the
  // fraction of the back face's perimeter from the top centre (clockwise):
  // mirrored about the base centre (T 0.5) and so about the top centre too.
  function loop(st) {
    const w = profile(st);
    return (T) => w(((T % 1) + 1) % 1);
  }

  // A zipper gusset (LearnMYOG Tech Pouch, Gusset A): the gusset over the
  // zipper's span (back, front as for join; front null when the faces are the
  // same) laid flat as one band, then cut in half lengthwise along the middle
  // of its rulings, `zip` (the exposed zipper) taken out between the halves.
  // On equal faces the band is straight and its halves the same piece turned
  // round; on a taper it bends, and each half's zipper edge is lengthened or
  // trimmed at its ends to the band's centre line, the zipper's length lz
  // (`ease`: the larger difference, as a fraction). widths: stations or a
  // function of t; sa: { face, zip, ends }. Returns { front, back (as band();
  // the front half's top and the back half's bottom sew to the faces), lz,
  // ws (half width at the ends), wsMin, ease }.
  function zipGusset(back, front, widths, zip, sa) {
    let L;
    if (!front) L = layout({ length: G.polyLength(back.run), widths });
    else { const m = pairs(back, front); L = layout({ front: m.a, back: m.b, t: m.t, widths }); }
    const { top, bot } = L, g = zip / 2;
    const C = top.map((q, i) => ({ x: (q.x + bot[i].x) / 2, y: (q.y + bot[i].y) / 2 }));
    const toward = (q, i) => { const c = C[i], d = dist(q, c) || 1e-12; return { x: c.x + (q.x - c.x) * g / d, y: c.y + (q.y - c.y) * g / d }; };
    const z1 = top.map(toward), z2 = bot.map(toward), lz = G.polyLength(C);
    const ease = Math.max(Math.abs(G.polyLength(z1) - lz), Math.abs(G.polyLength(z2) - lz)) / lz;
    return {
      front: shapeOf(top, pivot(z1, lz, top[0], top[top.length - 1]), { top: sa.face, right: sa.ends, bottom: sa.zip, left: sa.ends }),
      back: shapeOf(pivot(z2, lz, bot[0], bot[bot.length - 1]), bot, { top: sa.zip, right: sa.ends, bottom: sa.face, left: sa.ends }),
      lz, ws: dist(top[0], z1[0]), wsMin: Math.min(...top.map((q, i) => dist(q, bot[i]) / 2 - g)), ease
    };
  }

  // The 3D form of a clamshell bag (see form): the base gusset's pairs, then
  // the zipper gusset's, round the whole loop. base, zip: { back, front (as
  // for join), widths (stations or a function of t) }. Pairs from zipAt on
  // belong to the zipper gusset; h[i] is the gusset's width at pair i.
  function loopForm(base, zip, o) {
    const fn = (w) => (typeof w === 'function' ? w : profile(w));
    const mb = pairs(base.back, base.front), mz = pairs(zip.back, zip.front), wb = fn(base.widths), wz = fn(zip.widths);
    const n = mb.a.length;
    return Object.assign({
      a: mb.a.concat(mz.a.slice(1)), b: mb.b.concat(mz.b.slice(1)), t: mb.t.concat(mz.t.slice(1)),
      h: mb.t.map(wb).concat(mz.t.slice(1).map(wz)), zipAt: n - 1, frontClose: null, backClose: null
    }, o, { top: 'clam' });
  }

  return { profile, stations, inset, uniform, plain, along, match, unroll, lay, fit, band, layout, shapeOf, join, pairs, form, zipPanel, loop, zipGusset, loopForm };
})();
