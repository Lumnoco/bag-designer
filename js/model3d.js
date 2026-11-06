// The 3D form of a bag, built from the same geometry as its pieces. A welded
// triangle mesh in mm (X across, Y up, Z toward the viewer who faces the front),
// centred on the origin, in panels: each panel belongs to one piece (its id, so
// a click finds the piece) and takes that piece's fabric role for its colour.
//
// A style gives its 3D shape through result.mockup:
//   - mockup.wrap  (BD.gusset.form): the back and front face outlines with the
//     gusset's paired points between them (pouch and tote wrap gussets, and
//     any style built on the same representation);
//   - or its size: type 'box' (W, D, H, optional corner radius r), 'cyl'
//     (rx, ry, H) or 'boxedTop' (W, D, H),
//     with mockup.ids naming the piece for each side (front, back, left,
//     right, base, top; or side) and, for a closed top, zip + zipW.
// Anything else returns null and the old flat mockup is shown.
window.BD = window.BD || {};

BD.model3d = (function () {
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (a) => Math.hypot(a[0], a[1], a[2]);
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mean = (pts) => pts.reduce((s, q) => [s[0] + q[0] / pts.length, s[1] + q[1] / pts.length, s[2] + q[2] / pts.length], [0, 0, 0]);

  // Triangles join into a mesh by position, so panels share their edge vertices.
  function Mesh() {
    const verts = [], at = new Map(), panels = [], tris = [];
    const vert = (p) => {
      const k = p.map((c) => Math.round(c * 1000)).join(',');
      if (!at.has(k)) { at.set(k, verts.length); verts.push(p.slice()); }
      return at.get(k);
    };
    // A triangle wound so its normal points away from `ref`, a point inside the bag.
    function tri(pi, a, b, c, ref) {
      let [ia, ib, ic] = [vert(a), vert(b), vert(c)];
      if (ia === ib || ib === ic || ia === ic) return;
      const n = cross(sub(verts[ib], verts[ia]), sub(verts[ic], verts[ia]));
      if (norm(n) < 1e-9) return;
      if (dot(n, sub(mean([a, b, c]), ref)) < 0) [ib, ic] = [ic, ib];
      panels[pi].tris.push(tris.length);
      tris.push({ v: [ia, ib, ic], panel: pi });
    }
    const quad = (pi, a, b, c, d, ref) => { tri(pi, a, b, c, ref); tri(pi, a, c, d, ref); };
    const fan = (pi, ring, c, ref) => ring.forEach((q, i) => tri(pi, q, ring[(i + 1) % ring.length], c, ref));
    const panel = (o) => panels.push(Object.assign({ tris: [] }, o)) - 1;
    return { verts, tris, panels, tri, quad, fan, panel };
  }

  // Normals, the edges worth drawing (open edges, joins between panels, creases,
  // the roll line) and the mesh recentred on its middle.
  function finish(M, closed) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    M.verts.forEach((q) => q.forEach((c, k) => { lo[k] = Math.min(lo[k], c); hi[k] = Math.max(hi[k], c); }));
    const mid = lo.map((c, k) => (c + hi[k]) / 2);
    M.verts.forEach((q) => { q[0] -= mid[0]; q[1] -= mid[1]; q[2] -= mid[2]; });
    const edges = new Map();
    M.tris.forEach((t, i) => {
      const [a, b, c] = t.v.map((k) => M.verts[k]), n = cross(sub(b, a), sub(c, a)), L = norm(n);
      t.n = n.map((x) => x / L);
      const sh = M.panels[t.panel].shade;
      if (sh) { const k = Math.sign(dot(sh, t.n)) / norm(sh); t.sn = sh.map((x) => x * k); }
      [[t.v[0], t.v[1]], [t.v[1], t.v[2]], [t.v[2], t.v[0]]].forEach(([p, q]) => {
        const k = p < q ? p + '-' + q : q + '-' + p;
        if (!edges.has(k)) edges.set(k, { v: [Math.min(p, q), Math.max(p, q)], tris: [] });
        edges.get(k).tris.push(i);
      });
    });
    // The triangles around each vertex: an edge is drawn after all of them, so none paints over it.
    const around = M.verts.map(() => []);
    M.tris.forEach((t, i) => t.v.forEach((k) => around[k].push(i)));
    let open = 0;
    const feature = [];
    edges.forEach((e) => {
      let cls = '';
      if (e.tris.length === 1) { cls = 'rim'; if (M.panels[M.tris[e.tris[0]].panel].id != null) open++; }   // zipper and webbing float, by design
      else {
        const [a, b] = e.tris.map((i) => M.tris[i]), pa = M.panels[a.panel], pb = M.panels[b.panel];
        if ((pa.band || '') !== (pb.band || '')) cls = 'roll';
        else if (a.panel !== b.panel || (!pa.shade && dot(a.n, b.n) < 0.88)) cls = 'seam';   // a face is one sheet, however its edge bows
      }
      if (cls) feature.push({ v: e.v, cls, tris: e.tris, near: [...new Set(around[e.v[0]].concat(around[e.v[1]]))] });
    });
    M.tris.forEach((t) => { if (!t.sn) t.sn = t.n; });
    const radius = Math.max(...M.verts.map(norm));
    return { verts: M.verts, tris: M.tris, panels: M.panels, edges: feature, closed, open, radius };
  }

  // ---- Wrap-around gusset (BD.gusset.form) ----

  // Least-squares plane z = a + b x + c y through points; returns (x, y) → z.
  function plane(pts) {
    let n = 0, sx = 0, sy = 0, sz = 0, sxx = 0, sxy = 0, syy = 0, sxz = 0, syz = 0;
    pts.forEach(([x, y, z]) => { n++; sx += x; sy += y; sz += z; sxx += x * x; sxy += x * y; syy += y * y; sxz += x * z; syz += y * z; });
    const det = (m) => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
    const A = [n, sx, sy, sx, sxx, sxy, sy, sxy, syy], D = det(A);
    let a = sz / n, b = 0, c = 0;
    if (Math.abs(D) >= 1e-6) {
      const col = (k, v) => A.map((x, i) => (i % 3 === k ? v[Math.floor(i / 3)] : x));
      const v = [sz, sxz, syz];
      a = det(col(0, v)) / D; b = det(col(1, v)) / D; c = det(col(2, v)) / D;
    }
    const at = (x, y) => a + b * x + c * y;
    at.normal = [-b, -c, 1];
    return at;
  }

  function wrap(M, mk, f, m, handles) {
    const n = f.a.length, ids = f.ids, h = f.h || f.t.map(BD.gusset.profile(f.widths));
    // At most ~90 rulings: plenty for the shape, light enough to redraw while dragging.
    // A clamshell (top 'clam') runs round the whole loop; its zipper gusset starts at pair zipAt.
    const stride = Math.max(1, Math.ceil((n - 1) / 90)), idx = [];
    for (let i = 0; i < n - 1; i += stride) idx.push(i);
    idx.push(n - 1);
    const clam = f.top === 'clam' && f.zipAt > 0;
    if (clam && !idx.includes(f.zipAt)) { idx.push(f.zipAt); idx.sort((x, y) => x - y); }
    const kz = clam ? idx.indexOf(f.zipAt) : -1, z0 = h[0];
    const A = idx.map((i) => [f.a[i].x, -f.a[i].y, h[i]]), B = idx.map((i) => [f.b[i].x, -f.b[i].y, 0]);
    const close = (c, z) => (c ? c.map((q) => [q.x, -q.y, z]) : []);
    const fc = close(f.frontClose, z0), bc = close(f.backClose, 0);
    const inner = (c) => c.slice(1, -1);
    const frontRing = A.concat(inner(fc)), backRing = B.concat(inner(bc));
    const cb = mean(backRing), cf = mean(frontRing), zAt = plane(frontRing);
    const front = [cf[0], cf[1], zAt(cf[0], cf[1])], back = [cb[0], cb[1], 0];
    const inside = [cb[0], cb[1], front[2] / 2];
    // A face is one sheet: shaded by its fitted plane, though its edge follows the gusset's width.
    M.fan(mk(ids.back, { key: 'back', shade: [0, 0, -1] }), backRing, back, inside);
    if (f.split) {
      // A split front (BD.faceSplit): Front A above the seam, Front B below, each its own panel and fabric.
      const [p0, p1] = f.split.line.map((q) => [q.x, -q.y]);
      cutRing(frontRing, p0, p1).sort((u, v) => mean(v)[1] - mean(u)[1]).forEach((ring, i) => {
        const c = mean(ring);
        M.fan(mk(f.split.ids[i], { key: i ? 'frontB' : 'frontA', shade: zAt.normal, lin: 'L-' + ids.front }), ring, [c[0], c[1], zAt(c[0], c[1])], inside);
      });
    } else M.fan(mk(ids.front, { key: 'front', shade: zAt.normal }), frontRing, front, inside);
    const g = mk(ids.gusset, { key: 'gusset' }), zipped = f.top === 'zip' && fc.length > 1 && bc.length > 1;
    // Where the zipper panel meets a gusset end, that end gets the panel's three divisions (strip, zipper, strip) so the mesh stays closed.
    const rung = (a, b) => { const L = norm(sub(a, b)), v1 = (1 - Math.min(f.zip || 0, L * 0.9) / L) / 2; return [lerp(b, a, v1), lerp(b, a, 1 - v1)]; };
    const split = (j) => (zipped && (j === 0 || j === A.length - 1)) || (clam && (j === 0 || j === kz));
    // A clamshell's zipper gusset: from the ruling at kz round to the last, each ruling cut into half, zipper, half.
    const zg = clam && { tb: mk(ids.topBack, { key: 'topBack' }), tz: mk(null, { key: 'zip', role: 'zip' }), tf: mk(ids.topFront, { key: 'topFront' }) };
    for (let i = 0; i < A.length - 1; i++) {
      const ref = [cb[0], cb[1], (A[i][2] + A[i + 1][2]) / 4];
      if (clam && i >= kz) {
        const rail = [i, i + 1].map((k) => { const [p, q] = rung(A[k], B[k]); return [B[k], p, q, A[k]]; });
        M.quad(zg.tb, rail[0][0], rail[1][0], rail[1][1], rail[0][1], ref);
        M.quad(zg.tz, rail[0][1], rail[1][1], rail[1][2], rail[0][2], ref);
        M.quad(zg.tf, rail[0][2], rail[1][2], rail[1][3], rail[0][3], ref);
        continue;
      }
      const poly = [A[i], A[i + 1], B[i + 1], B[i]];
      if (split(i + 1)) poly.splice(2, 0, ...rung(A[i + 1], B[i + 1]).reverse());
      if (split(i)) poly.push(...rung(A[i], B[i]));
      if (poly.length > 4) M.fan(g, poly, mean(poly), ref); else M.quad(g, ...poly, ref);
    }
    if (zipped) {
      // Zipper panel: a ruled strip between the closing edges, the zipper down its middle.
      const c2 = (c) => c.map((q) => ({ x: q[0], y: -q[1] }));
      const pr = BD.gusset.match(c2(fc), [0, polyLen(fc)], c2(bc), [0, polyLen(bc)], 1e9);
      const F = pr.a.map((q) => [q.x, -q.y, z0]), K = pr.b.map((q) => [q.x, -q.y, 0]);
      const tb = mk(ids.topBack, { key: 'topBack' }), tz = mk(null, { key: 'zip', role: 'zip' }), tf = mk(ids.topFront, { key: 'topFront' });
      const up = [cb[0], cb[1], z0 / 2];
      for (let j = 0; j < F.length - 1; j++) {
        const rail = [j, j + 1].map((k) => {
          const L = norm(sub(F[k], K[k])), e = Math.min(f.zip || 0, L * 0.9), v1 = (1 - e / L) / 2;
          return [K[k], lerp(K[k], F[k], v1), lerp(K[k], F[k], 1 - v1), F[k]];
        });
        M.quad(tb, rail[0][0], rail[1][0], rail[1][1], rail[0][1], up);
        M.quad(tz, rail[0][1], rail[1][1], rail[1][2], rail[0][2], up);
        M.quad(tf, rail[0][2], rail[1][2], rail[1][3], rail[0][3], up);
      }
    }
    const xs = frontRing.map((q) => q[0]), top = Math.max(...frontRing.map((q) => q[1]));
    if (handles) handles(M, { xc: (Math.min(...xs) + Math.max(...xs)) / 2, top, zf: z0, zb: 0 });
    return f.top === 'zip' || clam;
  }
  // A ring of 3D points cut by the line p0–p1 (in x, y) into the parts either side
  // of it. The cut ends on the ring's own vertices (the nearer of each crossing
  // edge's two), so the front still welds to the gusset beside it.
  function cutRing(ring, p0, p1) {
    const side = (q) => (p1[0] - p0[0]) * (q[1] - p0[1]) - (p1[1] - p0[1]) * (q[0] - p0[0]);
    const parts = [[], []];
    ring.forEach((q, i) => {
      const o = ring[(i + 1) % ring.length], a = side(q), b = side(o), k = a >= 0 ? 0 : 1;
      parts[k].push(q);
      if ((a >= 0) !== (b >= 0)) parts[Math.abs(a) <= Math.abs(b) ? 1 - k : k].push(Math.abs(a) <= Math.abs(b) ? q : o);
    });
    return parts.filter((x) => x.length > 2);
  }
  const polyLen = (pts) => pts.reduce((s, q, i) => s + (i ? norm(sub(q, pts[i - 1])) : 0), 0);

  // ---- Boxes, cylinders and tents, from their size ----

  function ringOf(m) {
    if (m.type === 'cyl') {
      return Array.from({ length: 72 }, (_, i) => { const a = i / 72 * 2 * Math.PI; return { x: m.rx * Math.cos(a), z: m.ry * Math.sin(a), side: 'side' }; });
    }
    const hw = m.W / 2, hd = m.D / 2, r = Math.max(0, Math.min(m.r || 0, hw - 0.01, hd - 0.01)), N = r > 0 ? 6 : 0;
    const out = [];
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], k) => {
      for (let i = 0; i <= N; i++) {
        const a = (k + (N ? i / N : 0)) * Math.PI / 2;
        out.push({ x: sx * (hw - r) + r * Math.cos(a), z: sz * (hd - r) + r * Math.sin(a) });
      }
    });
    // The side each stretch of the outline belongs to: where it faces.
    return out.map((q, i) => {
      const o = out[(i + 1) % out.length], mx = (q.x + o.x) / 2, mz = (q.z + o.z) / 2;
      return Object.assign(q, { side: Math.abs(mx) / hw > Math.abs(mz) / hd ? (mx > 0 ? 'right' : 'left') : (mz > 0 ? 'front' : 'back') });
    });
  }

  function prism(M, mk, m, handles) {
    m = Object.assign({}, m, { open: m.open || m.type === 'cyl' });   // a cylinder is a roll-top: open at the top
    const ids = m.ids || {}, ring = ringOf(m), H = m.H, roll = m.open && m.roll > 0 ? Math.min(m.roll, H * 0.8) : 0;
    const bands = roll ? [[0, H - roll, ''], [H - roll, H, 'roll']] : [[0, H, '']];
    const sides = {};
    const side = (label, band) => sides[label + band] = sides[label + band] || mk(ids[label] || ids.side || ids.front, { key: label, band });
    ring.forEach((q, i) => {
      const o = ring[(i + 1) % ring.length];
      bands.forEach(([y0, y1, band]) => {
        const poly = [[q.x, y0, q.z], [o.x, y0, o.z], [o.x, y1, o.z], [q.x, y1, q.z]], ref = [0, (y0 + y1) / 2, 0];
        // A closed top is split along the zipper: the end sides take its two corners so the mesh stays closed.
        if (!m.open && m.zip && Math.abs(q.x - o.x) < 1e-9 && y1 === H) {
          const e = Math.min(m.zipW || 0, m.D * 0.9);
          poly.splice(3, 0, ...[-e / 2, e / 2].filter((z) => (z - q.z) * (z - o.z) < 0).sort((a, b) => Math.abs(a - o.z) - Math.abs(b - o.z)).map((z) => [q.x, H, z]));
        }
        if (poly.length > 4) M.fan(side(q.side, band), poly, mean(poly), ref); else M.quad(side(q.side, band), ...poly, ref);
      });
    });
    M.fan(mk(ids.base || ids.side, { key: 'base' }), ring.map((q) => [q.x, 0, q.z]), [0, 0, 0], [0, H / 2, 0]);
    if (!m.open) {
      const hw = m.W / 2, hd = m.D / 2, up = [0, H / 2, 0];
      if (m.zip) {
        const e = Math.min(m.zipW || 0, m.D * 0.9), t = ids.top || ids.front;
        const tb = mk(t, { key: 'topBack' }), tz = mk(null, { key: 'zip', role: 'zip' }), tf = mk(t, { key: 'topFront' });
        M.quad(tb, [-hw, H, -hd], [hw, H, -hd], [hw, H, -e / 2], [-hw, H, -e / 2], up);
        M.quad(tz, [-hw, H, -e / 2], [hw, H, -e / 2], [hw, H, e / 2], [-hw, H, e / 2], up);
        M.quad(tf, [-hw, H, e / 2], [hw, H, e / 2], [hw, H, hd], [-hw, H, hd], up);
      } else M.fan(mk(ids.top || ids.side, { key: 'top' }), ring.map((q) => [q.x, H, q.z]), [0, H, 0], up);
    }
    if (handles) handles(M, { xc: 0, top: H, zf: m.D / 2, zb: -m.D / 2 });
    return !m.open;
  }

  // A boxed-corner pouch closed along its top: base W × D, the zipper along a
  // ridge W + D long, the sides gathered to it.
  function tent(M, mk, m) {
    const ids = m.ids || {}, hw = m.W / 2, hd = m.D / 2, rx = (m.W + m.D) / 2, H = m.H, ref = [0, H / 3, 0];
    M.quad(mk(ids.front, { key: 'front' }), [-hw, 0, hd], [hw, 0, hd], [rx, H, 0], [-rx, H, 0], ref);
    M.quad(mk(ids.back, { key: 'back' }), [-hw, 0, -hd], [hw, 0, -hd], [rx, H, 0], [-rx, H, 0], ref);
    M.tri(mk(ids.right, { key: 'right' }), [hw, 0, hd], [hw, 0, -hd], [rx, H, 0], ref);
    M.tri(mk(ids.left, { key: 'left' }), [-hw, 0, hd], [-hw, 0, -hd], [-rx, H, 0], ref);
    M.quad(mk(ids.base, { key: 'base' }), [-hw, 0, -hd], [hw, 0, -hd], [hw, 0, hd], [-hw, 0, hd], [0, H / 2, 0]);
    const e = Math.min(m.zipW || 0, m.D * 0.9);
    if (e > 0) M.quad(mk(null, { key: 'zip', role: 'zip' }), [-rx, H, -e / 2], [rx, H, -e / 2], [rx, H, e / 2], [-rx, H, e / 2], ref);
    return true;
  }

  // Webbing handles standing up from the top edge of the front (and back) face.
  function handlesOf(m, mk) {
    const count = m.handleCount != null ? m.handleCount : (m.handles ? 2 : 0);
    if (!(count > 0) || !m.handleSpacing) return null;
    return (M, at) => {
      const s = m.handleSpacing, drop = Math.max(10, (m.handleLength - s) / 2), w = Math.max(6, Math.min(40, m.handleWidth || 25));
      const pi = mk(null, { key: 'handle', role: 'handle', flat: true });
      [at.zf, at.zb].slice(0, Math.min(2, count)).forEach((z) => {
        const path = Array.from({ length: 13 }, (_, i) => {
          const t = i / 12, u = 1 - t;
          return [at.xc + (-s / 2) * (u * u) + (s / 2) * (t * t), at.top + 2 * u * t * 1.8 * drop];
        });
        for (let i = 0; i < path.length - 1; i++) {
          M.quad(pi, [path[i][0], path[i][1], z - w / 2], [path[i + 1][0], path[i + 1][1], z - w / 2], [path[i + 1][0], path[i + 1][1], z + w / 2], [path[i][0], path[i][1], z + w / 2], [at.xc, at.top / 2, 0]);
        }
      });
    };
  }


  // ---- Extras: pockets, padding, organiser and the shoulder strap (KEV-401) ----
  // Drawn from the bag's parameters (p) on top of the finished body: thin closed
  // boxes standing off a face (so the mesh stays watertight), each tied to its piece.

  // A face's fitted plane and outline box, from the panels named by `keys` (before recentring).
  function faceOf(M, keys) {
    const ps = M.panels.filter((pn) => keys.includes(pn.key)), vs = new Set();
    ps.forEach((pn) => pn.tris.forEach((i) => M.tris[i].v.forEach((k) => vs.add(k))));
    if (!vs.size) return null;
    const pts = [...vs].map((k) => M.verts[k]), at = plane(pts), xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    return { at, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }

  // A slab on a face: x0..x1, y0..y1 on the face, `t` thick toward `dir` (+1 front/out, -1 back/out).
  function slab(M, pi, F, x0, x1, y0, y1, t, dir) {
    const c = (x, y, h) => [x, y, F.at(x, y) + dir * h];
    const lo = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => c(x, y, 0)), hi = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => c(x, y, t));
    const ref = c((x0 + x1) / 2, (y0 + y1) / 2, t / 2);
    M.quad(pi, hi[0], hi[1], hi[2], hi[3], ref); M.quad(pi, lo[0], lo[1], lo[2], lo[3], ref);
    for (let i = 0; i < 4; i++) M.quad(pi, lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i], ref);
  }

  function extras(M, mk, m, p, result) {
    if (!p || !(m.wrap || m.type === 'box')) return;
    const has = (id) => result.pieces.some((pc) => pc.id === id);
    const front = faceOf(M, ['front', 'frontA', 'frontB']), back = faceOf(M, ['back']);
    const cut = (F, w, h, off, hostTop) => {
      const cx = (F.x0 + F.x1) / 2;
      return [Math.max(F.x0, cx - w / 2), Math.min(F.x1, cx + w / 2), hostTop - off - h, hostTop - off];
    };
    // Patch and zip pockets, on the face they were placed on, `offset` below its top.
    (p.pockets || []).forEach((pk, i) => {
      const F = pk.panel === 'back' ? back : front;
      if (!F || !(pk.w > 0) || !(pk.h > 0)) return;
      const n = i + 1, id = has('pk' + n) ? 'pk' + n : has('pk' + n + 'l') ? 'pk' + n + 'l' : null;
      const [x0, x1, y0, y1] = cut(F, pk.w, pk.h, pk.offset || 0, F.y1);
      if (x1 <= x0 || y1 <= F.y0) return;
      const dir = pk.panel === 'back' ? -1 : 1;
      slab(M, mk(id, { key: 'pocket' }), F, x0, x1, Math.max(F.y0, y0), y1, 3, dir);
      if (pk.type === 'zip') slab(M, mk(null, { key: 'zip', role: 'zip' }), F, x0, x1, y1 - 6, y1 - 2, 3.6, dir);
    });
    // Padding layers on the back panel (sling and tote totes with a padded back).
    const backPad = has('backfoam') ? 'backfoam' : has('backmesh') ? 'backmesh' : null;
    if (backPad && back) slab(M, mk(backPad, { key: 'padding' }), back, back.x0 + 6, back.x1 - 6, back.y0 + 6, back.y1 - 6, 8, -1);
    // The interior organiser: pen loop, stretch pocket, zip pocket on the inside of the back face.
    if (back && BD.organiser && BD.organiser.on(p)) {
      const lay = BD.organiser.layout(p, { w: back.x1 - back.x0, h: back.y1 - back.y0, rr: 0 });
      if (!lay.small) {
        const org = (s) => result.pieces.find((pc) => pc.id.indexOf('org-' + s) === 0), top = back.y1 - lay.m, cx = (back.x0 + back.x1) / 2;
        const put = (q, s, pcs) => q && slab(M, mk(org(s) ? org(s).id : null, { key: 'organiser' }), back, cx + q.u, cx + q.u + q.w, top - q.v - q.h, top - q.v, 3, 1);
        put(lay.pen, 'pen'); put(lay.stretch, 'stretch'); put(lay.mesh, 'mzbody');
        if (lay.wings) put({ u: -lay.Wu / 2, w: lay.Wu, v: lay.wings.vW, h: lay.wings.hP }, 'zip');
        if (lay.slip && lay.wings) put({ u: -lay.wings.wz / 2, w: lay.wings.wz, v: lay.slip.v, h: lay.slip.shp }, 'slip');
      }
    }
  }

  // A shoulder strap of webbing arching over the top from one side to the other
  // (the sling's, or the adjustable strap on any bag), with the sling's pad at its crown.
  function strap(M, mk, m, p, result, front, back) {
    if (!(m.sling || p.strap) || !front || !back) return;
    const web = Math.max(10, Math.min(60, p.webWidth || 25)), cx = (front.x0 + front.x1) / 2, half = (front.x1 - front.x0) / 2;
    if (m.hip) {
      // Hip pack: a waist belt runs out of each end at the height of the tabs, hugging the back.
      const ym = (back.y0 + back.y1) / 2, zf = front.at(cx, ym), zb = back.at(cx, ym) + 2 * Math.sign(back.at(cx, ym) - zf), pi = mk(null, { key: 'strap', role: 'handle', flat: true }), L = Math.min(220, half);
      [[back.x0 - L, back.x0], [back.x1, back.x1 + L]].forEach(([a, b]) => M.quad(pi, [a, ym - web / 2, zb], [b, ym - web / 2, zb], [b, ym + web / 2, zb], [a, ym + web / 2, zb], [cx, ym, zf]));
      return;
    }
    const z = (front.at(cx, front.y1) + back.at(cx, back.y1)) / 2, rise = Math.max(60, (front.y1 - front.y0) * 0.8), y0 = front.y1 - (front.y1 - front.y0) * 0.45;
    const path = Array.from({ length: 21 }, (_, i) => { const t = i / 20; return [cx - half + 2 * half * t, y0 + rise * 4 * t * (1 - t)]; });
    const ref = [cx, (front.y0 + front.y1) / 2, z];
    const band = (w, lift, pi, a, b) => {
      for (let i = a; i < b; i++) M.quad(pi, [path[i][0], path[i][1] + lift, z - w / 2], [path[i + 1][0], path[i + 1][1] + lift, z - w / 2], [path[i + 1][0], path[i + 1][1] + lift, z + w / 2], [path[i][0], path[i][1] + lift, z + w / 2], ref);
    };
    band(web, 0, mk(null, { key: 'strap', role: 'handle', flat: true }), 0, 20);
    if (result.pieces.some((pc) => pc.id === 'strappad')) {
      // The pad is a closed sleeve round the webbing: top, bottom, two sides and two ends.
      const pi = mk('strappad', { key: 'strapPad' }), w = web + 14, a = 7, b = 13, pt = (i, dy, dz) => [path[i][0], path[i][1] + dy, z + dz];
      for (let i = a; i < b; i++) {
        M.quad(pi, pt(i, 4, -w / 2), pt(i + 1, 4, -w / 2), pt(i + 1, 4, w / 2), pt(i, 4, w / 2), ref);
        M.quad(pi, pt(i, -3, -w / 2), pt(i + 1, -3, -w / 2), pt(i + 1, -3, w / 2), pt(i, -3, w / 2), ref);
        [-w / 2, w / 2].forEach((dz) => M.quad(pi, pt(i, -3, dz), pt(i + 1, -3, dz), pt(i + 1, 4, dz), pt(i, 4, dz), ref));
      }
      [a, b].forEach((i) => M.quad(pi, pt(i, -3, -w / 2), pt(i, -3, w / 2), pt(i, 4, w / 2), pt(i, 4, -w / 2), ref));
    }
  }

  // A roll-top backpack (KEV-406): two shoulder straps down the back from the anchors to the base,
  // the back pad behind them, a haul loop at the top. All on the wearer's side of the back face.
  function backpack(M, mk, m, p, result, back) {
    if (!m.pack || !back) return;
    const web = Math.max(10, Math.min(60, p.webWidth || 25)), cx = (back.x0 + back.x1) / 2, yTop = back.y1 - (m.roll || 0) - Math.max(0, p.packAnchorDrop || 0);
    const flat = back.x1 - back.x0, sp = Math.max(web + 10, Math.min(p.packAnchorSpacing, flat - web - 20));
    const yBot = back.y0 + 10, padded = p.packStrapWidth > web + 3, pw = padded ? Math.min(p.packStrapWidth, 80) : web;
    if (result.pieces.some((pc) => pc.id === 'backfoam')) slab(M, mk('backfoam', { key: 'padding' }), back, cx - flat / 2 + 20, cx + flat / 2 - 20, yBot + 25, yTop - 30, 8, -1);
    const strapId = null;
    [-1, 1].forEach((sgn) => {
      const x = cx + sgn * sp / 2;
      slab(M, mk(strapId, { key: 'strap', role: 'handle', flat: true }), back, x - web / 2, x + web / 2, yBot, yTop, 12, -1);
      if (padded) slab(M, mk('strappad', { key: 'strapPad' }), back, x - pw / 2, x + pw / 2, yTop - (yTop - yBot) * 0.75, yTop - 10, 18, -1);
    });
    if (p.packHaul) slab(M, mk(null, { key: 'haul', role: 'handle', flat: true }), back, cx - web / 2, cx + web / 2, back.y1 - 10, back.y1 + 50, 6, -1);
  }

  // result: a bag's result ({ mockup, pieces, fabrics }). Returns
  // { verts, tris, panels, edges, closed, open, radius, roles }, or null if the
  // style gives no 3D shape. Each tri is { v: [i, j, k], panel, n (outward), sn
  // (for shading) }; each panel { id (piece id or null), role, inId, inRole (the
  // side facing in), band, key, tris }; each edge worth drawing { v, cls ('rim',
  // 'seam', 'roll'), tris (that touch it), near (all around its ends) }.
  function build(result, params) {
    const m = result && result.mockup;
    if (!m || !(m.wrap || m.type === 'box' || m.type === 'cyl' || m.type === 'boxedTop') || !result.pieces || !result.pieces.length) return null;
    const byId = Object.fromEntries(result.pieces.map((pc) => [pc.id, pc]));
    const fallback = result.pieces[0].id;
    const M = Mesh();
    // A panel for piece `id`: its fabric role, and, for a lined bag, the lining piece on the inside.
    const mk = (id, o) => {
      o = o || {};
      // Zipper and webbing (given a role) are hardware, not pieces.
      if (o.role != null) id = null; else if (id == null || !byId[id]) id = fallback;
      // o.lin: the lining piece behind it when its id isn't 'L-' + id (a split front's one-piece lining).
      const lin = o.lin && byId[o.lin] ? o.lin : 'L-' + id, inId = id != null && byId[lin] ? lin : id;
      return M.panel(Object.assign({ id, role: id != null ? byId[id].material : 'shell', inId, inRole: inId != null ? byId[inId].material : 'shell' }, o));
    };
    const handles = handlesOf(m, mk);
    const closed = m.wrap ? wrap(M, mk, m.wrap, m, handles) : m.type === 'boxedTop' ? tent(M, mk, m) : prism(M, mk, m, handles);
    // Pockets, padding, organiser and strap: from the bag's parameters (the app's, unless given).
    const p = params || BD.state;
    if (p && typeof p === 'object') {
      try {
        extras(M, mk, m, p, result);
        strap(M, mk, m, p, result, faceOf(M, ['front', 'frontA', 'frontB']), faceOf(M, ['back']));
        backpack(M, mk, m, p, result, faceOf(M, ['back']));
      } catch (e) { /* the body alone is still a good preview */ }
    }
    const model = finish(M, closed);
    model.roles = [...new Set(model.panels.filter((p) => p.id != null).flatMap((p) => (closed ? [p.role] : [p.role, p.inRole])))];
    return model;
  }

  return { build, plane };
})();
