// 2D geometry helpers. Coordinates are mm, y pointing down (SVG style).
// A "shape" is { pts: [{x,y}...], sa: [n] } where sa[i] is the seam
// allowance of the edge from pts[i] to pts[i+1] (wrapping).
window.BD = window.BD || {};

BD.geom = (function () {
  const EPS = 1e-6;

  // Incremental outline builder so each edge can carry its own seam allowance.
  function builder(x, y) {
    const pts = [{ x, y }];
    const sa = [];
    const tags = [];
    const api = {
      line(x2, y2, s, tag) {
        const last = pts[pts.length - 1];
        if (Math.hypot(x2 - last.x, y2 - last.y) < EPS) return api;
        pts.push({ x: x2, y: y2 });
        sa.push(s);
        tags.push(tag || null);
        return api;
      },
      // Arc around (cx,cy) from angle a0 to a1 (degrees, clockwise-positive on screen).
      arc(cx, cy, r, a0, a1, s, steps, tag) {
        if (r < EPS) return api;
        const n = steps || Math.max(6, Math.ceil(Math.abs(a1 - a0) / 7.5));
        for (let i = 1; i <= n; i++) {
          const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
          api.line(cx + r * Math.cos(a), cy + r * Math.sin(a), s, tag);
        }
        return api;
      },
      // Cubic Bezier from the current point via control points c1, c2 to p.
      curve(c1, c2, p, s, tag, steps) {
        const p0 = pts[pts.length - 1];
        const n = steps || Math.max(8, Math.ceil(bezLength(p0, c1, c2, p) / 6));
        for (let i = 1; i <= n; i++) {
          const q = bez(p0, c1, c2, p, i / n);
          api.line(q.x, q.y, s, tag);
        }
        return api;
      },
      // Append an existing polyline (first point should equal the current point).
      path(list, s, tag) { list.forEach((q) => api.line(q.x, q.y, s, tag)); return api; },
      last() { return pts[pts.length - 1]; },
      close(s, tag) {
        const first = pts[0], last = pts[pts.length - 1];
        if (Math.hypot(first.x - last.x, first.y - last.y) < EPS) {
          pts.pop();
          // the edge that ended at the duplicate now ends at pts[0]; keep its sa/tag
        } else {
          sa.push(s);
          tags.push(tag || null);
        }
        return { pts, sa, tags };
      }
    };
    return api;
  }

  function rect(w, h, saTop, saRight, saBottom, saLeft) {
    const shape = builder(0, 0).line(w, 0, saTop).line(w, h, saRight).line(0, h, saBottom).close(saLeft);
    return nameEdges(shape, { top: [0, 1], right: [1, 2], bottom: [2, 3], left: [3, 4] });
  }

  // Name runs of the stitch line for seam pairing (see BD.parts.edgePath):
  // { top: [0, 1] } runs from pts[0] to pts[1]; an end index of pts.length
  // means back round to pts[0]. Adds to any names the shape already has.
  function nameEdges(shape, idx) {
    shape.edges = Object.assign({}, shape.edges, idx);
    return shape;
  }

  // Rounded rectangle starting at the top-centre point, running clockwise.
  // r: {tl,tr,br,bl}; sa: {top,right,bottom,left}. Arcs take the sa of the
  // edge that follows them clockwise, except bottom arcs which use bottom sa.
  function roundedRect(w, h, r, sa) {
    const R = typeof r === 'number' ? { tl: r, tr: r, br: r, bl: r } : r;
    const b = builder(w / 2, 0);
    b.line(w - R.tr, 0, sa.top);
    b.arc(w - R.tr, R.tr, R.tr, -90, 0, sa.top);
    b.line(w, h - R.br, sa.right);
    b.arc(w - R.br, h - R.br, R.br, 0, 90, sa.bottom);
    b.line(R.bl, h, sa.bottom);
    b.arc(R.bl, h - R.bl, R.bl, 90, 180, sa.bottom);
    b.line(0, R.tl, sa.left);
    b.arc(R.tl, R.tl, R.tl, 180, 270, sa.top);
    return b.close(sa.top);
  }

  // Ellipse centred at (a,b) so its bbox starts at 0,0. Starts at angle a0deg.
  function ellipse(a, b, s, n, a0deg) {
    n = n || 144;
    const off = (a0deg || 0) * Math.PI / 180;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = off + (i / n) * Math.PI * 2;
      pts.push({ x: a + a * Math.cos(t), y: b + b * Math.sin(t) });
    }
    return { pts, sa: pts.map(() => s), tags: pts.map(() => null) };
  }

  function ellipsePerimeter(a, b) {
    return Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
  }

  function signedArea(pts) {
    let A = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      A += p.x * q.y - q.x * p.y;
    }
    return A / 2;
  }

  function edgeInfo(pts, i, sign) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const dx = (q.x - p.x) / len, dy = (q.y - p.y) / len;
    // outward normal depends on winding
    const nx = sign > 0 ? dy : -dy, ny = sign > 0 ? -dx : dx;
    return { p, q, dx, dy, nx, ny, len };
  }

  // Offset each edge outward by its own distance; join with mitres.
  function offset(shape) {
    const { pts, sa } = shape;
    const n = pts.length;
    const sign = signedArea(pts) > 0 ? 1 : -1;
    const edges = pts.map((_, i) => edgeInfo(pts, i, sign));
    const out = [];
    for (let i = 0; i < n; i++) {
      const e0 = edges[(i - 1 + n) % n], e1 = edges[i];
      const s0 = sa[(i - 1 + n) % n], s1 = sa[i];
      const q0 = { x: e0.p.x + e0.nx * s0, y: e0.p.y + e0.ny * s0 };
      const q1 = { x: e1.p.x + e1.nx * s1, y: e1.p.y + e1.ny * s1 };
      const cross = e0.dx * e1.dy - e0.dy * e1.dx;
      if (Math.abs(cross) < 1e-9) {
        out.push({ x: pts[i].x + e1.nx * s1, y: pts[i].y + e1.ny * s1 });
      } else {
        const t = ((q1.x - q0.x) * e1.dy - (q1.y - q0.y) * e1.dx) / cross;
        out.push({ x: q0.x + t * e0.dx, y: q0.y + t * e0.dy });
      }
    }
    return removeLocalLoops(out);
  }

  // Mitred offsets can fold into tiny loops where short edges meet at a kink.
  // Cut out any loop spanning a few edges by joining at the crossing point.
  function removeLocalLoops(pts, span) {
    span = span || 8;
    let changed = true, guard = 0;
    while (changed && guard++ < 50) {
      changed = false;
      const n = pts.length;
      outer: for (let i = 0; i < n; i++) {
        for (let k = 2; k <= Math.min(span, n - 2); k++) {
          const j = (i + k) % n;
          const h = segIntersectRaw(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n]);
          if (h && h.t > 1e-9 && h.t < 1 - 1e-9 && h.u > 1e-9 && h.u < 1 - 1e-9) {
            const keep = [];
            for (let m = 0; m < n; m++) {
              const d = (m - i + n) % n;
              if (d >= 1 && d <= k) continue;      // drop vertices inside the loop
              keep.push(pts[m]);
              if (m === i) keep.push({ x: h.x, y: h.y });
            }
            pts = keep;
            changed = true;
            break outer;
          }
        }
      }
    }
    return pts;
  }
  function segIntersectRaw(a, b, c, d) {
    const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
    const den = r.x * s.y - r.y * s.x;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
    const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
    return { t, u, x: a.x + r.x * t, y: a.y + r.y * t };
  }

  function perimeter(pts) {
    let L = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      L += Math.hypot(q.x - p.x, q.y - p.y);
    }
    return L;
  }

  // Point at arc-length s from pts[0] (wrapping), with outward normal & edge index.
  function pointAt(pts, s) {
    const sign = signedArea(pts) > 0 ? 1 : -1;
    const L = perimeter(pts);
    s = ((s % L) + L) % L;
    for (let i = 0; i < pts.length; i++) {
      const e = edgeInfo(pts, i, sign);
      if (s <= e.len + EPS) {
        return { x: e.p.x + e.dx * s, y: e.p.y + e.dy * s, nx: e.nx, ny: e.ny, edge: i };
      }
      s -= e.len;
    }
    const e = edgeInfo(pts, 0, sign);
    return { x: e.p.x, y: e.p.y, nx: e.nx, ny: e.ny, edge: 0 };
  }

  // Outward normal of the edge nearest a point (for notches placed by coordinate).
  function nearestEdge(pts, x, y) {
    const sign = signedArea(pts) > 0 ? 1 : -1;
    let best = null;
    for (let i = 0; i < pts.length; i++) {
      const e = edgeInfo(pts, i, sign);
      const t = Math.max(0, Math.min(e.len, (x - e.p.x) * e.dx + (y - e.p.y) * e.dy));
      const px = e.p.x + e.dx * t, py = e.p.y + e.dy * t;
      const d = Math.hypot(px - x, py - y);
      if (!best || d < best.d) best = { d, x: px, y: py, nx: e.nx, ny: e.ny, edge: i };
    }
    return best;
  }

  function bbox(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) {
      if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y;
      if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y;
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }


  // ---- Bezier curves ----
  function bez(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
    };
  }
  function bezSample(p0, p1, p2, p3, n) {
    const out = [];
    for (let i = 0; i <= n; i++) out.push(bez(p0, p1, p2, p3, i / n));
    return out;
  }
  function bezLength(p0, p1, p2, p3) { return polyLength(bezSample(p0, p1, p2, p3, 48)); }

  // ---- Polylines (open) ----
  function polyLength(pts) {
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return L;
  }
  // Point at arc length s along an open polyline, with unit direction.
  function alongPolyline(pts, s) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (s <= L || i === pts.length - 1) {
        const t = L ? Math.max(0, Math.min(1, s / L)) : 0;
        return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: (b.x - a.x) / (L || 1), dy: (b.y - a.y) / (L || 1), i };
      }
      s -= L;
    }
    return { x: pts[0].x, y: pts[0].y, dx: 1, dy: 0, i: 0 };
  }

  // ---- Transforms (return new arrays) ----
  const rotatePt = (p, c, ang) => {
    const co = Math.cos(ang), si = Math.sin(ang), dx = p.x - c.x, dy = p.y - c.y;
    return { x: c.x + dx * co - dy * si, y: c.y + dx * si + dy * co };
  };
  function rotate(pts, c, ang) { return pts.map((p) => rotatePt(p, c, ang)); }
  function translate(pts, dx, dy) { return pts.map((p) => ({ x: p.x + dx, y: p.y + dy })); }
  // Mirror a shape about the vertical line x = x0, keeping winding and edge data aligned.
  function mirrorX(shape, x0) {
    const n = shape.pts.length;
    const pts = shape.pts.map((p) => ({ x: 2 * x0 - p.x, y: p.y })).reverse();
    // reversed edge i runs from old pt (n-1-i) to old pt (n-2-i) = old edge (n-2-i)
    const idx = (i) => ((n - 2 - i) % n + n) % n;
    return { pts, sa: pts.map((_, i) => shape.sa[idx(i)]), tags: pts.map((_, i) => (shape.tags || [])[idx(i)] || null) };
  }

  // ---- Intersections ----
  function segIntersect(a, b, c, d) {
    const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
    const den = r.x * s.y - r.y * s.x;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
    const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
    if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
    return { t, u, x: a.x + r.x * t, y: a.y + r.y * t };
  }
  function selfIntersects(pts) {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        const hit = segIntersect(a, b, pts[j], pts[(j + 1) % n]);
        if (hit && hit.t > 1e-6 && hit.t < 1 - 1e-6) return true;
      }
    }
    return false;
  }

  // ---- Edge tags ----
  // Ordered points of every edge carrying `tag` (assumes one contiguous run).
  function tagPath(shape, tag) {
    const n = shape.pts.length, tags = shape.tags || [];
    let start = -1;
    for (let i = 0; i < n; i++) if (tags[i] === tag && tags[(i - 1 + n) % n] !== tag) { start = i; break; }
    if (start < 0) return tags.every((t) => t === tag) && n ? shape.pts.concat([shape.pts[0]]) : [];
    const out = [shape.pts[start]];
    for (let k = 0, i = start; k < n && tags[i] === tag; k++, i = (i + 1) % n) out.push(shape.pts[(i + 1) % n]);
    return out;
  }
  function tagLength(shape, tag) {
    let L = 0;
    const n = shape.pts.length;
    for (let i = 0; i < n; i++) if ((shape.tags || [])[i] === tag) {
      const p = shape.pts[i], q = shape.pts[(i + 1) % n];
      L += Math.hypot(q.x - p.x, q.y - p.y);
    }
    return L;
  }
  // Reassign seam allowance from a tag -> sa map (tags missing from the map keep their sa).
  function applySA(shape, map) {
    return { pts: shape.pts, tags: shape.tags, sa: shape.sa.map((s, i) => { const t = (shape.tags || [])[i]; return t != null && map[t] != null ? map[t] : s; }) };
  }

  // Split a closed shape with an open path crossing its boundary twice.
  // Returns [left, right]; new edges along the path get (sa, tag).
  function splitShape(shape, path, sa, tag) {
    const n = shape.pts.length, P = shape.pts;
    const hits = [];
    for (let k = 0; k < path.length - 1; k++) {
      for (let i = 0; i < n; i++) {
        const h = segIntersect(path[k], path[k + 1], P[i], P[(i + 1) % n]);
        if (h) hits.push({ s: k + h.t, edge: i, et: h.u, x: h.x, y: h.y });
      }
    }
    if (hits.length < 2) return null;
    hits.sort((a, b) => a.s - b.s);
    const h0 = hits[0], h1 = hits[hits.length - 1];
    const inner = [{ x: h0.x, y: h0.y }];
    for (let k = Math.floor(h0.s) + 1; k <= Math.floor(h1.s) && k < path.length; k++) inner.push(path[k]);
    inner.push({ x: h1.x, y: h1.y });
    // Walk the boundary from hit a to hit b (forward), carrying edge data.
    const walk = (a, b) => {
      const pts = [{ x: a.x, y: a.y }], sas = [], tg = [];
      let e = a.edge;
      const sameEdgeForward = a.edge === b.edge && b.et > a.et;
      if (!sameEdgeForward) {
        for (let guard = 0; guard <= n; guard++) {
          pts.push(P[(e + 1) % n]); sas.push(shape.sa[e]); tg.push((shape.tags || [])[e] || null);
          e = (e + 1) % n;
          if (e === b.edge) break;
        }
      }
      pts.push({ x: b.x, y: b.y }); sas.push(shape.sa[b.edge]); tg.push((shape.tags || [])[b.edge] || null);
      return { pts, sas, tg };
    };
    const build = (w, cut) => {
      // w ends where cut starts; cut runs back to w's start.
      const pts = w.pts.slice(0, -1).concat(cut.slice(0, -1));
      const sas = w.sas.concat(cut.slice(0, -1).map(() => sa));
      const tg = w.tg.concat(cut.slice(0, -1).map(() => tag || null));
      return clean({ pts, sa: sas, tags: tg });
    };
    const A = build(walk(h0, h1), inner.slice().reverse());
    const B = build(walk(h1, h0), inner);
    return [A, B];
  }
  // Portion of an open polyline between arc lengths s0 and s1 (s0 < s1).
  function subPath(pts, s0, s1) {
    const out = [];
    let acc = 0;
    const a = alongPolyline(pts, s0), b = alongPolyline(pts, s1);
    out.push({ x: a.x, y: a.y });
    for (let i = 1; i < pts.length; i++) {
      acc += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      if (acc > s0 + 1e-9 && acc < s1 - 1e-9) out.push(pts[i]);
    }
    out.push({ x: b.x, y: b.y });
    return out;
  }
  // Rigid transform (rotation + translation) taking a0→b0 and the direction a0→a1 onto b0→b1.
  function rigid(a0, a1, b0, b1) {
    const ang = Math.atan2(b1.y - b0.y, b1.x - b0.x) - Math.atan2(a1.y - a0.y, a1.x - a0.x);
    return (p) => { const q = rotatePt(p, a0, ang); return { x: q.x - a0.x + b0.x, y: q.y - a0.y + b0.y }; };
  }
  // Round the corner at index k of an open polyline with a quadratic blend of reach r.
  function filletAt(pts, k, r) {
    const before = pts.slice(0, k + 1), after = pts.slice(k);
    const L1 = polyLength(before), L2 = polyLength(after);
    const r1 = Math.min(r, L1 * 0.45), r2 = Math.min(r, L2 * 0.45);
    const p0 = alongPolyline(before, L1 - r1), p2 = alongPolyline(after, r2), c = pts[k];
    const head = subPath(before, 0, L1 - r1), tail = subPath(after, r2, L2);
    const blend = [];
    for (let i = 1; i < 12; i++) {
      const t = i / 12, u = 1 - t;
      blend.push({ x: u * u * p0.x + 2 * u * t * c.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * c.y + t * t * p2.y });
    }
    return head.concat(blend, tail);
  }
  const reversed = (pts) => pts.slice().reverse();

  // Replace the part of a tag run between arc lengths s0..s1 (measured from the
  // run's start) with `mid` points; new edges get (sa, tag2). Used for darts.
  function replaceInTag(shape, tag, s0, s1, mid, sa, tag2) {
    const n = shape.pts.length, tags = shape.tags;
    let start = -1;
    for (let i = 0; i < n; i++) if (tags[i] === tag && tags[(i - 1 + n) % n] !== tag) { start = i; break; }
    if (start < 0) return shape;
    const pts = [], sas = [], tg = [];
    // Emit everything before the run, then the run with the replacement.
    for (let k = 0; k < n; k++) {
      const i = (start + k) % n;
      if (tags[i] !== tag) { pts.push(shape.pts[i]); sas.push(shape.sa[i]); tg.push(tags[i]); continue; }
    }
    // Rebuild run separately for clarity.
    const run = tagPath(shape, tag);
    const L = polyLength(run);
    const head = subPath(run, 0, s0), tail = subPath(run, s1, L);
    const runPts = [], runSa = [], runTg = [];
    const saRun = shape.sa[start], push = (p, s, t) => { runPts.push(p); runSa.push(s); runTg.push(t); };
    head.slice(0, -1).forEach((p) => push(p, saRun, tag));
    push(head[head.length - 1], sa, tag2);
    mid.forEach((p) => push(p, sa, tag2));
    tail.slice(0, -1).forEach((p, i) => push(p, saRun, tag));
    // The run's last point belongs to the next (non-tag) edge, which `pts` already starts with.
    const out = { pts: runPts.concat(pts), sa: runSa.concat(sas), tags: runTg.concat(tg) };
    return clean(out);
  }

  // Drop zero-length edges.
  function clean(shape) {
    const pts = [], sa = [], tags = [];
    const n = shape.pts.length;
    for (let i = 0; i < n; i++) {
      const p = shape.pts[i], q = shape.pts[(i + 1) % n];
      if (Math.hypot(q.x - p.x, q.y - p.y) < 1e-6) continue;
      pts.push(p); sa.push(shape.sa[i]); tags.push(shape.tags[i]);
    }
    return { pts, sa, tags };
  }

  return {
    builder, rect, nameEdges, roundedRect, ellipse, ellipsePerimeter, signedArea, offset, perimeter, pointAt, nearestEdge, bbox,
    bez, bezSample, bezLength, polyLength, alongPolyline, rotatePt, rotate, translate, mirrorX,
    segIntersect, selfIntersects, tagPath, tagLength, applySA, splitShape, clean, subPath, rigid, filletAt, reversed, replaceInTag
  };
})();
