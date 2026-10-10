// Style elements shared by apparel designs: collar, CF zipper, hems.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};

BD.apparel.style = (function () {
  const G = BD.geom;

  // Half stand collar from CB (x=0, fold) to CF. The neck edge rises by
  // `curve` at CF so the collar hugs the neck; its length equals `neckHalf`.
  function collar(neckHalf, height, curve) {
    const neckEdge = (X) => {
      const pts = [];
      for (let i = 0; i <= 40; i++) { const x = X * i / 40; pts.push({ x, y: -curve * Math.pow(x / X, 2) }); }
      return pts;
    };
    let X = neckHalf;
    for (let i = 0; i < 8; i++) X *= neckHalf / G.polyLength(neckEdge(X));
    const edge = neckEdge(X);
    const b = G.builder(0, 0).path(edge.slice(1), null, 'collarNeck');
    const cf = edge[edge.length - 1];
    b.line(cf.x, cf.y - height, null, 'collarCF');
    const top = edge.slice().reverse().map((p) => ({ x: p.x, y: p.y - height }));
    b.path(top.slice(1), null, 'collarTop');
    return b.close(null, 'cb');
  }

  // Zipper for a centre-front opening of finished length `len`.
  function frontZip(p, len, kind) {
    const f = (mm) => BD.units.fmt(mm, BD.state.units);
    const z = BD.parts.zipper(p);
    const inch = 25.4;
    if (kind === 'full') {
      const stock = Math.ceil(len / inch) * inch;
      const two = !!p.zipTwoWay;
      return [
        { item: `${z.size} ${two ? '2-way ' : ''}separating zipper (full length)`, qty: 1, length: len, note: `Finished CF ${f(len)} — buy ${f(stock)} or the next stocked length and shorten from the top${two ? '; two sliders, bottom one reversed' : ''}` },
        { item: `${z.size} zipper pull`, qty: two ? 2 : 1, note: 'Usually supplied with the zipper' }
      ];
    }
    return [
      { item: `${z.size} coil zipper — half zip`, qty: 1, length: len + 50, note: `Opening ${f(len)} + 25 mm trim each end; bottom stop at the end of the opening` },
      { item: `${z.size} zipper pull`, qty: 1 }
    ];
  }

  // y of an open polyline at x (linear interpolation on the first crossing).
  function yAt(path, x) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      if ((a.x - x) * (b.x - x) <= 0 && a.x !== b.x) return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
    }
    return null;
  }

  // Rear pocket panel: the back's lower part, cut along the hem curve raised
  // by `height`. Returns the panel shape plus divider / placement marks.
  function rearPockets(back, o) {
    const hem = G.tagPath(back, 'hem');                       // side → CB
    const top = hem.map((p) => ({ x: p.x, y: p.y - o.height }));
    const a = G.alongPolyline(top, 0), z = G.alongPolyline(top, G.polyLength(top));
    const path = [{ x: top[0].x - a.dx * 40, y: top[0].y - a.dy * 40 }].concat(top, [{ x: z.x + z.dx * 20, y: z.y + z.dy * 20 }]);
    const parts = G.splitShape(back, path, null, 'pocketTop');
    if (!parts) return null;
    const panel = parts[0].tags.includes('hem') ? parts[0] : parts[1];
    const topEdge = G.tagPath(panel, 'pocketTop');
    const halfW = Math.max(...topEdge.map((p) => p.x));
    const full = 2 * halfW, n = o.count;
    const marks = [];
    for (let k = 1; k < n; k++) {
      const x = -full / 2 + k * full / n;
      if (x < -0.5) continue;
      const xs = Math.max(0.5, x);
      const y0 = yAt(topEdge, xs), y1 = yAt(hem, xs);
      if (y0 == null || y1 == null) continue;
      marks.push({ type: 'line', x1: xs, y1: y0, x2: xs, y2: y1, style: 'place', label: x < 1 ? 'divider (CB)' : 'divider' });
    }
    return { panel, marks, topPath: topEdge, topLen: G.polyLength(topEdge) };
  }

  // Fabric hem band: finished length `len` (already reduced), height h, folded double.
  // Cut on fold at CB when `foldCB`; ends get `endSA` (zip) otherwise `sa`.
  function band(len, h, sa, endSA, foldCB, name, notchAt) {
    const L = foldCB ? len / 2 : len;
    const shape = G.builder(0, 0).line(L, 0, sa, 'bandEdge').line(L, 2 * h, endSA, 'bandEnd')
      .line(0, 2 * h, sa, 'bandEdge').close(foldCB ? 0 : endSA, foldCB ? 'cb' : 'bandEnd');
    const marks = [{ type: 'line', x1: 0, y1: h, x2: L, y2: h, style: 'fold', label: 'fold' }];
    return { shape, marks, notches: (notchAt || []).map((x) => ({ x, y: 0 })), name };
  }

  return { collar, frontZip, rearPockets, band, yAt };
})();
