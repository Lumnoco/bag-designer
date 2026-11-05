// Rectangle shelf-packing used for fabric yardage and PDF page layout, plus
// manual fabric layouts (pieces placed by hand, KEV-387) and overlap checks.
window.BD = window.BD || {};

BD.layout = (function () {
  // items: [{w, h, ref, grain}] ; respects grain when rotation is off
  // (piece "vertical" grain runs along the fabric length).
  function pack(items, width, gap, allowRotate) {
    const placed = [];
    const tooWide = [];
    const oriented = items.map((it) => {
      let w = it.w, h = it.h, rot = false;
      if (allowRotate) {
        const mx = Math.max(w, h), mn = Math.min(w, h);
        if (mx <= width) { rot = w !== mx; w = mx; h = mn; } else { rot = w !== mn; w = mn; h = mx; }
      } else if (it.grain === 'horizontal') { rot = true; w = it.h; h = it.w; }
      if (w > width + 0.01) tooWide.push(it);
      return { ref: it.ref, w, h, rot };
    }).sort((a, b) => b.h - a.h || b.w - a.w);

    const shelves = [];
    let y = 0;
    for (const it of oriented) {
      let shelf = shelves.find((s) => s.x + it.w <= width + 0.01 && it.h <= s.h + 0.01);
      if (!shelf) {
        shelf = { y, x: 0, h: it.h };
        shelves.push(shelf);
        y += it.h + gap;
      }
      placed.push({ ref: it.ref, x: shelf.x, y: shelf.y, w: it.w, h: it.h, rot: it.rot, deg: it.rot ? 270 : 0 });
      shelf.x += it.w + gap;
    }
    const length = shelves.length ? y - gap : 0;
    return { placed, length, width, tooWide };
  }

  // ---- Fabric layouts ----
  // A piece copy is drawn in its own frame, W × H (a fold piece opened out
  // is twice as wide), then turned by `deg` (0, 90, 180 or 270, clockwise on
  // screen) and moved to x, y on the fabric (x across the width, y along the
  // length). The automatic layout's old `rot` is deg 270.
  const frame = (pc) => ({ W: pc.fold ? pc.w * 2 : pc.w, H: pc.h });
  const DEGS = [0, 90, 180, 270];
  function turn(deg, W, H) {
    if (deg === 90) return (q) => ({ x: H - q.y, y: q.x });
    if (deg === 180) return (q) => ({ x: W - q.x, y: H - q.y });
    if (deg === 270) return (q) => ({ x: q.y, y: W - q.x });
    return (q) => ({ x: q.x, y: q.y });
  }
  const turnedSize = (deg, W, H) => (deg % 180 ? { w: H, h: W } : { w: W, h: H });
  const degOf = (pl) => (pl.deg != null ? pl.deg : pl.rot ? 270 : 0);
  // Piece frame → fabric, for a placed copy.
  function placeFn(pl) {
    const { W, H } = frame(pl.ref.piece), t = turn(degOf(pl), W, H);
    return (q) => { const a = t(q); return { x: a.x + pl.x, y: a.y + pl.y }; };
  }
  // SVG transform for a placed copy (same mapping as placeFn).
  function svgTransform(pl) {
    const { W, H } = frame(pl.ref.piece), d = degOf(pl);
    const m = { 0: '', 90: `matrix(0,1,-1,0,${H},0)`, 180: `matrix(-1,0,0,-1,${W},${H})`, 270: `matrix(0,-1,1,0,0,${W})` }[d];
    return `translate(${pl.x},${pl.y})${m ? ' ' + m : ''}`;
  }
  // The copy's cut outline(s) in its frame: a fold piece opened out is two
  // halves; every second copy of a pair is the mirror image.
  function outlines(pc, n) {
    if (pc.fold) return [pc.cut.map((q) => ({ x: pc.w + q.x, y: q.y })), pc.cut.map((q) => ({ x: pc.w - q.x, y: q.y }))];
    if (pc.pair && n % 2 === 0) return [pc.cut.map((q) => ({ x: pc.w - q.x, y: q.y }))];
    return [pc.cut];
  }
  const outlinesAt = (pl) => { const f = placeFn(pl); return outlines(pl.ref.piece, pl.ref.n).map((poly) => poly.map(f)); };

  // Copy keys, stable across edits: "<piece id>.<copy>", with "#2" on a repeated id.
  function copies(pieces) {
    const seen = {}, out = [];
    pieces.forEach((pc) => {
      const k = seen[pc.id] = (seen[pc.id] || 0) + 1;
      const id = k > 1 ? `${pc.id}#${k}` : pc.id;
      const { W, H } = frame(pc);
      for (let i = 0; i < pc.qty; i++) out.push({ w: W, h: H, grain: pc.grain, ref: { piece: pc, n: i + 1, key: `${id}.${i + 1}` } });
    });
    return out;
  }

  // Expand piece quantities and pack onto a fabric of the given width.
  // Pieces cut on a fold are laid out opened (twice as wide) for single-layer cutting.
  function fabric(pieces, width, p) {
    const res = pack(copies(pieces), width, p.cutGap, p.allowRotate);
    res.buy = res.length * (1 + (p.waste || 0) / 100);
    return res;
  }

  // ---- Overlaps, on the real cut outlines ----
  const E = 0.05;
  function cross(a, b, c, d) {
    const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y, den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) return false;   // parallel or collinear: touching, not crossing
    const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den, u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
    const lt = E / Math.hypot(rx, ry), lu = E / Math.hypot(sx, sy);
    return t > lt && t < 1 - lt && u > lu && u < 1 - lu;
  }
  function inside(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  }
  function nearEdge(p, poly) {
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[j], b = poly[i], dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L));
      if (Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y) < 0.5) return true;
    }
    return false;
  }
  function polysOverlap(A, B) {
    for (let i = 0; i < A.length; i++) {
      const a = A[i], b = A[(i + 1) % A.length];
      for (let j = 0; j < B.length; j++) if (cross(a, b, B[j], B[(j + 1) % B.length])) return true;
    }
    // No crossing edges: one may still sit wholly inside the other.
    const probe = (P, Q) => { const step = Math.max(1, Math.floor(P.length / 8)); for (let i = 0; i < P.length; i += step) if (!nearEdge(P[i], Q)) return inside(P[i], Q); return false; };
    return probe(A, B) || probe(B, A);
  }
  const boxesMeet = (a, b) => a.x < b.x + b.w - E && b.x < a.x + a.w - E && a.y < b.y + b.h - E && b.y < a.y + a.h - E;
  function overlaps(placed) {
    const shapes = placed.map(outlinesAt), out = [];
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
      if (!boxesMeet(placed[i], placed[j])) continue;
      if (shapes[i].some((A) => shapes[j].some((B) => polysOverlap(A, B)))) out.push([placed[i].ref.key, placed[j].ref.key]);
    }
    return out;
  }

  // ---- Manual layouts ----
  // saved: { at: { <copy key>: { x, y, deg, w, h } }, directional }, from
  // the design's `placements[<fabric>]`. A copy keeps its place when its size
  // is unchanged, or when it still fits inside the selvedges without running
  // into another kept copy; the rest (new copies too) are packed below.
  const NEAR = 0.5;
  function manual(pieces, width, p, saved) {
    const items = copies(pieces), at = (saved && saved.at) || {};
    const kept = [], rest = [], repacked = [], changed = [];
    // Unchanged copies keep their place first (overlaps and all: the user put them
    // there); a copy whose size changed stays only if it still fits among them.
    for (const it of items) {
      const s = at[it.ref.key];
      if (!s || !isFinite(s.x) || !isFinite(s.y)) { rest.push(it); if (s) repacked.push(it.ref); continue; }
      const deg = DEGS.includes(s.deg) ? s.deg : 0, sz = turnedSize(deg, it.w, it.h);
      const pl = { ref: it.ref, x: s.x, y: s.y, w: sz.w, h: sz.h, rot: deg % 180 !== 0, deg };
      const inBounds = pl.x >= -E && pl.y >= -E && pl.x + pl.w <= width + E;
      const same = Math.abs((s.w || 0) - it.w) < NEAR && Math.abs((s.h || 0) - it.h) < NEAR;
      if (!inBounds) { rest.push(it); repacked.push(it.ref); } else if (same) kept.push(pl); else changed.push([it, pl]);
    }
    for (const [it, pl] of changed) {
      if (kept.some((o) => boxesMeet(o, pl) && overlaps([o, pl]).length)) { rest.push(it); repacked.push(it.ref); } else kept.push(pl);
    }
    const fresh = items.filter((it) => !at[it.ref.key]).map((it) => it.ref);
    const bottom = kept.reduce((m, pl) => Math.max(m, pl.y + pl.h), 0);
    const r = pack(rest, width, p.cutGap, p.allowRotate);
    const dy = kept.length && rest.length ? bottom + p.cutGap : 0;
    r.placed.forEach((pl) => { pl.y += dy; });
    // Keep the pieces in cutting order, as the automatic layout lists them.
    const order = new Map(items.map((it, i) => [it.ref.key, i]));
    const placed = kept.concat(r.placed).sort((a, b) => order.get(a.ref.key) - order.get(b.ref.key));
    const length = placed.reduce((m, pl) => Math.max(m, pl.y + pl.h), 0);
    const tooWide = r.tooWide.concat(kept.filter((pl) => pl.w > width + E).map((pl) => ({ ref: pl.ref })));
    return { placed, length, width, tooWide, buy: length * (1 + (p.waste || 0) / 100), manual: true,
      repacked: repacked.filter((ref) => !fresh.includes(ref)), added: fresh, overlaps: overlaps(placed) };
  }

  // The layout for one fabric: manual when the design saved placements for it.
  function forFabric(pieces, width, p, saved) {
    const L = saved && saved.at && Object.keys(saved.at).length ? manual(pieces, width, p, saved) : fabric(pieces, width, p);
    // Directional fabric (nap or a one-way print): every copy should keep its top
    // pointing the same way as the grain-true layout (along the length).
    if (saved && saved.directional) {
      L.directional = true;
      L.againstNap = L.placed.filter((pl) => degOf(pl) !== (pl.ref.piece.grain === 'horizontal' ? 270 : 0)).map((pl) => pl.ref);
    }
    return L;
  }
  // Where every copy sits now, in the saved shape (to pin a layout before an edit).
  const snapshot = (L) => Object.fromEntries(L.placed.map((pl) => {
    const { W, H } = frame(pl.ref.piece);
    return [pl.ref.key, { x: r2(pl.x), y: r2(pl.y), deg: degOf(pl), w: r2(W), h: r2(H) }];
  }));
  const r2 = (v) => Math.round(v * 100) / 100;

  // Print layout. Pieces that fit on one sheet are packed whole onto
  // shared sheets; larger pieces each get their own tiled grid of sheets.
  // Returns groups: {type:'sheet', placed:[{ref,x,y,w,h,rot}]} or
  // {type:'tiled', ref, rot, w, h, cols, rows}. Coordinates exclude `inset`.
  function pages(pieces, pw, ph, inset) {
    const uw = pw - 2 * inset, uh = ph - 2 * inset, gap = 8;
    const groups = [], small = [];
    for (const pc of pieces) {
      const fitsA = pc.w <= uw && pc.h <= uh, fitsB = pc.h <= uw && pc.w <= uh;
      if (fitsA || fitsB) {
        // Keep pieces upright (readable labels) unless they only fit rotated.
        const rot = !fitsA;
        small.push({ ref: pc, rot, w: rot ? pc.h : pc.w, h: rot ? pc.w : pc.h });
      } else {
        const opt = (rot) => {
          const w = rot ? pc.h : pc.w, h = rot ? pc.w : pc.h;
          const cols = Math.ceil((w + 2 * inset) / pw), rows = Math.ceil((h + 2 * inset) / ph);
          return { type: 'tiled', ref: pc, rot, w, h, cols, rows, n: cols * rows };
        };
        const a = opt(false), b = opt(true);
        groups.push(b.n < a.n ? b : a);
      }
    }
    small.sort((a, b) => b.h - a.h || b.w - a.w);
    const sheets = [];
    for (const it of small) {
      let done = false;
      for (const sh of sheets) {
        const shelf = sh.shelves.find((s) => s.x + it.w <= uw + 0.01 && it.h <= s.h + 0.01);
        if (shelf) { sh.placed.push(Object.assign({ x: shelf.x, y: shelf.y }, it)); shelf.x += it.w + gap; done = true; break; }
        if (sh.y + it.h <= uh + 0.01) {
          sh.shelves.push({ y: sh.y, x: it.w + gap, h: it.h });
          sh.placed.push(Object.assign({ x: 0, y: sh.y }, it));
          sh.y += it.h + gap; done = true; break;
        }
      }
      if (!done) sheets.push({ type: 'sheet', placed: [Object.assign({ x: 0, y: 0 }, it)], shelves: [{ y: 0, x: it.w + gap, h: it.h }], y: it.h + gap });
    }
    return sheets.concat(groups);
  }

  // After the pieces change: only new copies get a saved place. A hand placement
  // that no longer fits, or whose piece is gone for now, stays saved, so undoing
  // the change brings it back.
  function settle(saved, L) {
    const now = snapshot(L);
    Object.keys(now).forEach((x) => { if (!(x in saved.at)) saved.at[x] = now[x]; });
    return saved;
  }

  return { pack, fabric, pages, manual, forFabric, snapshot, settle, copies, frame, turn, turnedSize, placeFn, svgTransform, outlines, outlinesAt, overlaps, degOf, DEGS };
})();
