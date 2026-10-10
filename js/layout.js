// Rectangle shelf-packing used for fabric yardage and PDF page layout.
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
      placed.push({ ref: it.ref, x: shelf.x, y: shelf.y, w: it.w, h: it.h, rot: it.rot });
      shelf.x += it.w + gap;
    }
    const length = shelves.length ? y - gap : 0;
    return { placed, length, width, tooWide };
  }

  // Expand piece quantities and pack onto a fabric of the given width.
  // Pieces cut on a fold are laid out opened (twice as wide) for single-layer cutting.
  function fabric(pieces, width, p) {
    const items = [];
    pieces.forEach((pc) => {
      const w = pc.fold ? pc.w * 2 : pc.w;
      for (let i = 0; i < pc.qty; i++) items.push({ w, h: pc.h, grain: pc.grain, ref: { piece: pc, n: i + 1 } });
    });
    const res = pack(items, width, p.cutGap, p.allowRotate);
    res.buy = res.length * (1 + (p.waste || 0) / 100);
    return res;
  }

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

  return { pack, fabric, pages };
})();
