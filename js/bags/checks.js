// Bag seam checks: every seam names the two sides it joins (see
// BD.parts.edgePath). Measure both sides on the drafted pieces, then flag a
// seam whose sides differ in length, or whose notches don't meet.
window.BD = window.BD || {};
BD.bags = BD.bags || {};

BD.bags.checks = (function () {
  const G = BD.geom;
  // 1 mm: drafted lengths agree to a few hundredths of a mm (curves are sampled
  // as short chords), while a pencil line is ~0.5 mm wide and a stitch 2.5-3 mm,
  // so anything over 1 mm is a drafting mistake you'd feel when sewing, not rounding.
  const TOL = 1;
  const CORNER = Math.cos(20 * Math.PI / 180);

  // Nearest point of an open polyline to (x, y): { s (arc length), d (distance) }.
  function project(path, x, y) {
    let acc = 0, best = { s: 0, d: Infinity };
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], L = Math.hypot(b.x - a.x, b.y - a.y);
      if (!L) continue;
      const dx = (b.x - a.x) / L, dy = (b.y - a.y) / L;
      const t = Math.max(0, Math.min(L, (x - a.x) * dx + (y - a.y) * dy));
      const d = Math.hypot(a.x + dx * t - x, a.y + dy * t - y);
      if (d < best.d - 1e-9) best = { s: acc + t, d };
      acc += L;
    }
    return best;
  }

  // Lay a side's edges end to end: its length, notch positions and stops
  // (ends, joins between edges and corners), all as distances along the seam.
  function measure(pieces, side) {
    const out = { length: 0, notches: [], stops: [0], names: [] };
    for (const ref of [].concat(side)) {
      if (ref.len != null) { out.length += ref.len; out.stops.push(out.length); out.names.push(ref.label || 'gap'); continue; }
      const pc = pieces.find((x) => x.id === ref.piece);
      const path = pc && BD.parts.edgePath(pc, ref.edge, ref.rev);
      if (!path) return { error: `no ${pc ? `edge "${ref.edge}" on ` : 'piece '}${pc ? pc.name : `"${ref.piece}"`}` };
      let at = out.length;
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i], c = path[i + 1];
        at += Math.hypot(b.x - a.x, b.y - a.y);
        if (!c) continue;
        const u = Math.hypot(b.x - a.x, b.y - a.y), v = Math.hypot(c.x - b.x, c.y - b.y);
        if (u && v && ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) / (u * v) < CORNER) out.stops.push(at);
      }
      pc.notches.forEach((n) => { const q = project(path, n.x, n.y); if (q.d < 0.05) out.notches.push(out.length + q.s); });
      out.length = at;
      out.stops.push(at);
      if (!out.names.includes(pc.name)) out.names.push(pc.name);
    }
    return out;
  }

  // Notches on side x that should meet side y but don't. A notch is compared
  // only when y has notches on the same stretch of x (between x's corners and
  // joins); then it must land on one of y's notches or corners.
  function misses(x, y) {
    const near = (list, s) => list.some((t) => Math.abs(t - s) <= TOL);
    return x.notches.filter((s) => {
      const lo = Math.max(...x.stops.filter((t) => t < s - TOL), 0);
      const hi = Math.min(...x.stops.filter((t) => t > s + TOL), x.length);
      return y.notches.some((t) => t > lo + TOL && t < hi - TOL) && !near(y.notches, s) && !near(y.stops, s);
    });
  }

  // One check per seam with two sides (or one side against its binding tape),
  // in the same shape as the apparel checks: { name, a, b, diff, ok, message }.
  function run(seams, pieces, units) {
    const f = (mm) => BD.units.fmt(mm, units, { denom: 16 });
    return seams.filter((s) => s.a).map((s) => {
      const A = measure(pieces, s.a), B = s.b ? measure(pieces, s.b) : null;
      const err = A.error || (B && B.error);
      if (err) return { name: s.name, a: 0, b: 0, diff: 0, tol: TOL, ok: false, message: `${s.name}: ${err}.` };
      const a = A.length, b = B ? B.length : s.length, diff = b - a;
      const off = B ? misses(A, B).map((t) => [A, t]).concat(misses(B, A).map((t) => [B, t])) : [];
      const ok = Math.abs(diff) <= TOL && !off.length;
      const message = ok ? '' : Math.abs(diff) > TOL
        ? (B ? `${s.name}: ${A.names.join(' + ')} is ${f(a)} but ${B.names.join(' + ')} is ${f(b)} — ${f(Math.abs(diff))} apart.`
          : `${s.name}: the edge is ${f(a)} but ${f(b)} is planned for it.`)
        : `${s.name}: the notch ${f(off[0][1])} along ${off[0][0].names.join(' + ')} doesn't meet a notch or corner on the other side.`;
      return { name: s.name, a, b, diff, tol: TOL, ok, message };
    });
  }

  // The lining reruns the generator, so its seams name the unprefixed pieces.
  function lining(seams) {
    const L = (side) => side && [].concat(side).map((e) => (e.piece ? Object.assign({}, e, { piece: 'L-' + e.piece }) : e));
    return seams.map((s) => Object.assign({}, s, { name: 'Lining — ' + s.name, a: L(s.a), b: L(s.b) }, s.sew ? { sew: s.sew.map((x) => x.map(L)) } : {}));
  }

  return { TOL, run, measure, lining };
})();
