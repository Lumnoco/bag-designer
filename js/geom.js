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
    const api = {
      line(x2, y2, s) {
        const last = pts[pts.length - 1];
        if (Math.hypot(x2 - last.x, y2 - last.y) < EPS) return api;
        pts.push({ x: x2, y: y2 });
        sa.push(s);
        return api;
      },
      // Arc around (cx,cy) from angle a0 to a1 (degrees, clockwise-positive on screen).
      arc(cx, cy, r, a0, a1, s, steps) {
        if (r < EPS) return api;
        const n = steps || Math.max(6, Math.ceil(Math.abs(a1 - a0) / 7.5));
        for (let i = 1; i <= n; i++) {
          const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
          api.line(cx + r * Math.cos(a), cy + r * Math.sin(a), s);
        }
        return api;
      },
      close(s) {
        const first = pts[0], last = pts[pts.length - 1];
        if (Math.hypot(first.x - last.x, first.y - last.y) < EPS) {
          pts.pop();
          // the edge that ended at the duplicate now ends at pts[0]; keep its sa
        } else {
          sa.push(s);
        }
        return { pts, sa };
      }
    };
    return api;
  }

  function rect(w, h, saTop, saRight, saBottom, saLeft) {
    return builder(0, 0).line(w, 0, saTop).line(w, h, saRight).line(0, h, saBottom).close(saLeft);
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
    return { pts, sa: pts.map(() => s) };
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
    return out;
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

  return { builder, rect, roundedRect, ellipse, ellipsePerimeter, signedArea, offset, perimeter, pointAt, nearestEdge, bbox };
})();
