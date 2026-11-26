// Split front face (KEV-382), after the LearnMYOG Tech Pouch's Front A / Front B.
// A wrap-gusset bag's front face is cut by a seam across it into an upper panel
// (Front A) and the main face (Front B). Two kinds (p.faceSplit):
//   - 'block': a straight seam at a set height and angle, a flat colour block.
//     The two panels together are the face, so nothing else changes.
//   - 'shoulder' (zippered pouch and sling): the top of the face tilts onto the
//     top of the bag. A dart at each top corner, apex P on the seam line
//     `shoulder` in from the side, legs U (up) and D (down) on the side, is
//     taken out of the face: the seam runs U–P–P'–U' on Front A and D–P–P'–D'
//     on Front B (its angled shoulders, pivoting at P, where B is snipped).
//     Each leg is the same length, so the seam matches, and the face's run
//     round the gusset is shorter by the two openings (2 × |UD|), which the
//     gusset is drafted to (the generator draws its front run through
//     plan.run, Front A moved down by |UD| so U lands on D). The one-piece
//     lining front keeps the outline and sews the same two darts.
// The generator drafts one front piece (its seams round the gusset skip the
// dart openings, plan.skip) and records out.split; apply() then cuts the
// shell's front into the two pieces and moves the front's seams, notches,
// marks, pocket and organiser places onto them.
window.BD = window.BD || {};

BD.faceSplit = (function () {
  const G = BD.geom, IN = 25.4;
  const KINDS = ['block', 'shoulder'];
  const kind = (p) => (KINDS.includes(p.faceSplit) ? p.faceSplit : null);
  const IDS = ['frontA', 'frontB'];

  // ---- Arc lengths on a closed outline ----
  const cumOf = (pts) => pts.reduce((c, q, i) => (i ? c.concat(c[i - 1] + Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y)) : [0]), []);
  // Arc length from pts[0] (clockwise) to the outline's point nearest q, and how far q is from it.
  function arcOf(pts, q) {
    const n = pts.length;
    let acc = 0, best = { s: 0, d: Infinity };
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L) {
        const t = Math.max(0, Math.min(L, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / L));
        const d = Math.hypot(a.x + (b.x - a.x) * t / L - q.x, a.y + (b.y - a.y) * t / L - q.y);
        if (d < best.d - 1e-9) best = { s: acc + t, d };
      }
      acc += L;
    }
    return best;
  }
  // [s0, s1] (s1 may run past the perimeter L) less the intervals `cut`
  // (arc ranges on [0, L), any of them zero-length to just divide the range there).
  function skip(cut, L, s0, s1) {
    const iv = [];
    cut.forEach(([a, b]) => [-L, 0, L, 2 * L].forEach((k) => iv.push([a + k, b + k])));
    iv.sort((x, y) => x[0] - y[0]);
    const out = [];
    let cur = s0;
    iv.forEach(([a, b]) => {
      if (b < cur - 1e-9 || a > s1 + 1e-9) return;
      if (a > cur + 1e-9) out.push([cur, Math.min(a, s1)]);
      cur = Math.max(cur, b);
    });
    if (s1 > cur + 1e-9) out.push([cur, s1]);
    return out.filter(([a, b]) => b - a > 1e-6);
  }
  function inside(pts, q) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.y > q.y) !== (b.y > q.y) && q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  }

  // The split's settings, clamped to the face (w × h, finished; top at y 0).
  const at = (p, h) => Math.max(15, Math.min(h - 15, p.splitAt > 0 ? p.splitAt : h / 3));

  // A shouldered split on a pouch face (G.roundedRect(w, h, r): top centre
  // first, clockwise). Returns the plan in the face's drafting coordinates, or
  // { error } when the darts don't fit on the straight of the sides. rb: the
  // bottom corners' radius when it differs from the top's (a corner handle, BD.bagEdits).
  function shoulder(p, w, h, r, rb) {
    if (rb == null) rb = r;
    const rho = Math.max(8, Math.min(w / 2 - 10, p.splitShoulder > 0 ? p.splitShoulder : IN));
    const deg = Math.max(2, Math.min(60, p.splitTilt > 0 ? p.splitTilt : 20)), half = rho * Math.tan(deg * Math.PI / 360);
    const lo = r + half + 1, hi = h - rb - half - 1;
    if (lo > hi) return { error: 'The face has no straight side long enough for the shoulder darts — use a smaller corner radius, tilt or shoulder.' };
    const yH = Math.max(lo, Math.min(hi, at(p, h)));
    const U = [{ x: 0, y: yH - half }, { x: w, y: yH - half }], A = [{ x: rho, y: yH }, { x: w - rho, y: yH }], D = [{ x: 0, y: yH + half }, { x: w, y: yH + half }];
    const face = G.roundedRect(w, h, r === rb ? r : { tl: r, tr: r, br: rb, bl: rb }, { top: 0, right: 0, bottom: 0, left: 0 }).pts, L = G.perimeter(face);
    const s = (q) => arcOf(face, q).s;
    // Right side: U then D going down (clockwise); left side: D then U going up.
    const cut = [[s(U[1]), s(D[1])], [s(D[0]), s(U[0])]], o = 2 * half, leg = Math.hypot(rho, half);
    const ranges = (s0, s1) => skip(cut, L, s0, s1);
    const inA = (x) => { x = ((x % L) + L) % L; return x < cut[0][0] || x > cut[1][1]; };
    const ext = (Pq, Q) => ({ x: Q.x + 2 * (Q.x - Pq.x), y: Q.y + 2 * (Q.y - Pq.y) });
    return {
      kind: 'shoulder', w, h, r, yH, rho, deg, half, o, leg, L, cut, U, P: A, D,
      // The seam on each piece, past the face's outline at both ends (for G.splitShape).
      pathA: [ext(A[0], U[0]), A[0], A[1], ext(A[1], U[1])],
      pathB: [ext(A[0], D[0]), A[0], A[1], ext(A[1], D[1])],
      skip: ranges,
      // The face's stitch line from s0 to s1 less the dart openings.
      len: (s0, s1) => ranges(s0, s1).reduce((t, [a, b]) => t + b - a, 0),
      // The same run as the gusset sees it, darts closed: Front A moved down onto Front B.
      run: (s0, s1) => {
        const out = [];
        ranges(s0, s1).forEach((rg) => {
          const path = BD.parts.edgePath({ pts: face }, rg), dy = inA((rg[0] + rg[1]) / 2) ? o : 0;
          path.forEach((q, i) => { if (!(i === 0 && out.length)) out.push({ x: q.x, y: q.y + dy }); });
        });
        return out;
      },
      key: (q) => (q.y < yH ? { x: q.x, y: q.y + o } : q)
    };
  }

  // Dart marks for the one-piece (lining) front: both legs, a drill mark just
  // inside the apex, and notches where the legs meet the stitch line.
  function dartMarks(pl) {
    const marks = [], notches = [];
    [0, 1].forEach((i) => {
      const U = pl.U[i], A = pl.P[i], D = pl.D[i], dir = i ? -1 : 1;
      marks.push({ type: 'path', style: 'place', label: i ? '' : 'dart', pts: [U, A, D] }, BD.parts.drill(A.x + dir * 3, A.y));
      notches.push({ x: U.x, y: U.y }, { x: D.x, y: D.y });
    });
    return { marks, notches };
  }

  // ---- Cutting the shell's front into Front A and Front B ----

  // out: a generator's result with out.split ({ kind, plan (shoulder), off: the
  // front's place in the back face's frame }). Edits it in place; returns it.
  function apply(p, out) {
    const k = kind(p), sp = out.split;
    if (!k || !sp || sp.kind !== k || sp.error) return out;
    const P = BD.parts, get = (id) => out.pieces.find((pc) => pc.id === id);
    const pc = get('front') || get('face');
    if (!pc) return out;
    const shared = pc.id === 'face' && pc.qty > 1, tx = pc.tx, ty = pc.ty;
    const plain = { pts: pc.finished, sa: pc.saList, tags: pc.tags };
    const fb = G.bbox(pc.finished), sa = p.sa;
    let pathA, pathB, pivots = [], line;
    if (k === 'shoulder') {
      const mv = (q) => ({ x: q.x + tx, y: q.y + ty });
      pathA = sp.plan.pathA.map(mv); pathB = sp.plan.pathB.map(mv); pivots = sp.plan.P.map(mv);
      line = sp.plan.D;   // Front A sits on Front B at the dart's lower legs (darts closed)
    } else {
      // A straight seam through the face's centre line `at` below its top, rising `angle`° to the right.
      const a = Math.max(-45, Math.min(45, p.splitAngle || 0)) * Math.PI / 180, c = { x: fb.x + fb.w / 2, y: fb.y + at(p, fb.h) };
      const R = fb.w + fb.h;
      pathA = pathB = [{ x: c.x - R * Math.cos(a), y: c.y + R * Math.sin(a) }, { x: c.x + R * Math.cos(a), y: c.y - R * Math.sin(a) }];
    }
    const top = { x: fb.x + fb.w / 2, y: fb.y }, bot = { x: fb.x + fb.w / 2, y: fb.y + fb.h };
    const near = (sh, q) => arcOf(sh.pts, q).d < 0.05;
    const pick = (path, q) => {
      const parts = G.splitShape(plain, path, sa, 'split');
      return parts && parts.find((x) => inside(x.pts, q) || near(x, q));
    };
    let sA = pick(pathA, top), sB = pick(pathB, bot);
    if (!sA || !sB) { out.warnings.push('The front face split doesn\'t cross the face — move it nearer the middle.'); return out; }
    // The seam's ends on the outline: where the pieces change along the face's run round the gusset.
    const ends = (sh) => { const run = G.tagPath(sh, 'split'); return [run[0], run[run.length - 1]]; };
    if (k === 'block') line = ends(sA).map((q) => ({ x: q.x - tx, y: q.y - ty }));
    const Lp = G.perimeter(pc.finished), arc = (q) => arcOf(pc.finished, q).s;
    const cut = k === 'shoulder' ? sp.plan.cut.slice() : ends(sA).map((q) => [arc(q), arc(q)]);
    const names = ['Front A (top)', 'Front B (main face)'];

    // Notches and marks go to the piece they sit on.
    const outer = (sh, q) => near(sh, q);
    const nA = [], nB = [];
    pc.notches.forEach((n) => { const q = { x: n.x, y: n.y }; if (outer(sA, q)) nA.push(q); else if (outer(sB, q)) nB.push(q); });
    const seamN = k === 'shoulder' ? pivots : [G.alongPolyline(G.tagPath(sA, 'split'), G.tagLength(sA, 'split') / 2)];
    seamN.forEach((q) => { nA.push({ x: q.x, y: q.y }); nB.push({ x: q.x, y: q.y }); });
    const mA = [], mB = [];
    pc.marks.forEach((m) => {
      const q = m.pts ? m.pts[0] : 'x1' in m ? { x: (m.x1 + m.x2) / 2, y: (m.y1 + m.y2) / 2 } : m.w != null ? { x: m.x + m.w / 2, y: m.y + m.h / 2 } : { x: m.x, y: m.y };
      (inside(sA.pts, q) ? mA : mB).push(m);
    });
    // Front B pivots at each dart apex: a relief snip into its seam allowance, stopping short of the stitch point.
    const snips = pivots.map((q) => {
      const i = sB.pts.findIndex((x) => Math.hypot(x.x - q.x, x.y - q.y) < 1e-6);
      if (i < 0) return null;
      const n = sB.pts.length, a = sB.pts[(i - 1 + n) % n], b = sB.pts[(i + 1) % n];
      const u1 = { x: (q.x - a.x), y: (q.y - a.y) }, u2 = { x: (b.x - q.x), y: (b.y - q.y) };
      const l1 = Math.hypot(u1.x, u1.y), l2 = Math.hypot(u2.x, u2.y);
      let bx = u1.x / l1 - u2.x / l2, by = u1.y / l1 - u2.y / l2;
      const bl = Math.hypot(bx, by) || 1; bx /= bl; by /= bl;
      if (inside(sB.pts, { x: q.x + bx, y: q.y + by })) { bx = -bx; by = -by; }
      const turn = Math.acos(Math.max(-1, Math.min(1, (u1.x * u2.x + u1.y * u2.y) / (l1 * l2))));
      const reach = sa / Math.max(0.2, Math.cos(turn / 2));
      return { type: 'line', style: 'snip', x1: q.x + bx * reach, y1: q.y + by * reach, x2: q.x + bx * BD.marks.SNIP_STOP, y2: q.y + by * BD.marks.SNIP_STOP, label: 'pivot' };
    }).filter(Boolean);
    const base = { qty: 1, material: pc.material, grain: pc.grain };
    const A = P.piece(Object.assign({}, base, { id: IDS[0], name: names[0], shape: sA, notches: nA, marks: mA, note: 'Seam to Front B first, then sew the face to the gusset as one.' }));
    const B = P.piece(Object.assign({}, base, { id: IDS[1], name: names[1], shape: sB, notches: nB, marks: mB.concat(snips),
      note: k === 'shoulder' ? 'Snip to the stitch line at the pivot marks so the shoulders turn onto Front A\'s straight edge.' : '' }));
    // P.piece moved the marks with the cut outline; the snips were already in the front's piece coordinates like the rest.
    // Corner handles (BD.bagEdits) go to the piece whose stitch line they sit on.
    (pc.handles || []).forEach((h) => {
      const q = { x: h.x, y: h.y }, on = arcOf(sA.pts, q).d <= arcOf(sB.pts, q).d ? A : B;
      on.handles = (on.handles || []).concat([Object.assign({}, h, { x: h.x + on.tx, y: h.y + on.ty, ax: h.x + on.tx, ay: h.y + on.ty })]);
    });
    if (shared) Object.assign(pc, { qty: 1, name: 'Back face' });
    out.pieces.splice(out.pieces.indexOf(pc) + (shared ? 1 : 0), shared ? 0 : 1, A, B);

    // Seam sides on the front: arc ranges on its outline, cut where the pieces change.
    const rangeOf = (ref) => {
      if (Array.isArray(ref.edge)) return ref.edge;
      if (ref.edge == null) return [0, Lp];
      const nm = (pc.edges || {})[ref.edge];
      if (!nm) return null;
      const cum = cumOf(pc.finished.concat([pc.finished[0]]));
      return [cum[nm[0]], cum[nm[1]] + (nm[1] > nm[0] ? 0 : Lp)];
    };
    const mapRef = (ref) => {
      const rg = rangeOf(ref);
      if (!rg) return [ref];
      let r1 = rg[1];
      if (r1 <= rg[0]) r1 += Lp;
      const refs = skip(cut, Lp, rg[0], r1).map(([a, b]) => {
        const q = G.pointAt(pc.finished, (a + b) / 2), on = near(sA, q) && !near(sB, q) ? A : B;
        const sh = on === A ? sA : sB, e0 = arcOf(sh.pts, G.pointAt(pc.finished, a)).s, e1 = arcOf(sh.pts, G.pointAt(pc.finished, b)).s;
        return { piece: on.id, edge: [e0, e1] };
      });
      return ref.rev ? refs.reverse().map((x) => Object.assign(x, { rev: true })) : refs;
    };
    const mapSide = (side, first) => {
      if (!side) return side;
      let done = false;
      const list = [].concat(side).flatMap((ref) => {
        if (ref.piece !== pc.id || (first && done)) return [ref];
        done = true;
        return mapRef(ref);
      });
      return Array.isArray(side) || list.length > 1 ? list : list[0];
    };
    const touches = (s) => [].concat(s.a || [], s.b || []).filter((x) => x.piece === pc.id).length;
    // A seam's instances (BD.sew) follow it: a shared face's copy 0 is the front, now Front A + B.
    const decopy = (side) => [].concat(side).map((r) => { if (r.piece !== pc.id || r.copy == null) return r; const x = Object.assign({}, r); delete x.copy; return x; });
    const isFront = (inst) => !inst.flat().some((r) => r.piece === pc.id && r.copy > 0);
    const seams = [];
    out.seams.forEach((s) => {
      const n = touches(s);
      if (!n) return seams.push(s);
      if (shared && s.count > 1) {
        const nm = (w) => (/^Face /.test(s.name) ? w + ' f' + s.name.slice(1) : s.name + ` (${w.toLowerCase()})`);
        seams.push(Object.assign({}, s, { name: nm('Back'), count: s.count - 1, sew: s.sew && s.sew.filter((x) => !isFront(x)).map((x) => x.map(decopy)) }),
          Object.assign({}, s, { name: nm('Front'), count: 1, a: mapSide(s.a), b: mapSide(s.b), sew: s.sew && s.sew.filter(isFront).map((x) => x.map((sd) => mapSide(decopy(sd)))) }));
      } else if (shared) seams.push(n > 1 ? Object.assign({}, s, { a: mapSide(s.a, true), b: s.b, sew: s.sew && s.sew.map((x) => x.map((sd) => mapSide(sd, true))) }) : s);
      else seams.push(Object.assign({}, s, { a: mapSide(s.a), b: mapSide(s.b), sew: s.sew && s.sew.map((x) => x.map((sd) => mapSide(sd))) }));
    });
    // Finished edges on the front (a hemmed top) move to Front A and B too; a shared face's first mention is the front.
    (out.finishes || []).forEach((f) => { f.edges = mapSide(f.edges, shared); });
    const lenSplit = G.tagLength(sA, 'split');
    seams.push({ name: 'Front A to Front B (topstitch)', length: lenSplit, count: 1, bound: false, a: P.edge(IDS[0], 'split'), b: P.rev(IDS[1], 'split') });
    out.seams = seams;

    // Pockets and the organiser on the front move to Front B (in the front's piece coordinates).
    const yLow = Math.max(...G.tagPath(sB, 'split').map((q) => q.y));
    ['front', 'back'].forEach((w) => {
      const h = out.hosts[w];
      if (h && h.pieceId === pc.id && (w === 'front' || !shared)) out.hosts[w] = Object.assign({}, h, { pieceId: IDS[1], cx: h.cx + tx, top: h.top + ty, below: yLow + 2, belowName: 'the Front A / Front B seam' });
    });
    if (out.inside) {
      out.inside = out.inside.flatMap((f) => {
        if (f.piece !== pc.id) return [f];
        const fr = Object.assign({}, f, { piece: IDS[1], cx: f.cx + tx, top: yLow + 2, h: f.top + ty + f.h - yLow - 2, faces: 1, name: 'front face (Front B)' });
        return shared ? [Object.assign({}, f, { faces: 1, name: 'back face' }), fr] : [fr];
      });
    }
    const m = out.mockup && out.mockup.wrap;
    if (m) m.split = { ids: IDS.slice(), line: line.map((q) => ({ x: q.x + sp.off.x, y: q.y + sp.off.y })) };
    out.specs.push(['Front face split', k === 'shoulder'
      ? `Front A on Front B ${BD.units.fmt(sp.plan.yH, p.units)} below the top; shoulder darts ${BD.units.fmt(sp.plan.rho, p.units)} in from each side, ${Math.round(sp.plan.deg)}° (the top drops ${BD.units.fmt(sp.plan.o, p.units)} onto the bag's top)`
      : `Front A above a seam ${BD.units.fmt(at(p, fb.h), p.units)} below the top${p.splitAngle ? `, ${Math.round(p.splitAngle)}°` : ''}`]);
    return out;
  }

  return { KINDS, IDS, kind, at, shoulder, dartMarks, apply, skip, arcOf };
})();
