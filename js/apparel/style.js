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
      return [
        { item: `${z.size} separating zipper (full length)`, qty: 1, length: len, note: `Finished CF ${f(len)} — buy ${f(stock)} or the next stocked length and shorten from the top` },
        { item: `${z.size} zipper pull`, qty: 1, note: 'Usually supplied with the zipper' }
      ];
    }
    return [
      { item: `${z.size} coil zipper — half zip`, qty: 1, length: len + 50, note: `Opening ${f(len)} + 25 mm trim each end; bottom stop at the end of the opening` },
      { item: `${z.size} zipper pull`, qty: 1 }
    ];
  }

  return { collar, frontZip };
})();
