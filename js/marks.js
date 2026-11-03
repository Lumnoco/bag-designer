// Piece marks that follow settings: drill marks (generators always add them,
// this drops them unless the setting is on) and relief-cut snips on tight
// curves (computed from the drafted outline). Both are off by default, so
// designs saved before they existed draft exactly as they did.
window.BD = window.BD || {};

BD.marks = (function () {
  const G = BD.geom;
  const SNIP_DEEP = 3;       // snips are under 1/8" (3.2 mm) deep
  const SNIP_STOP = 2;       // and stop this far short of the stitch line
  const GAP_MIN = 13, GAP_MAX = 25;   // snips 1/2"-1" apart along a curve
  const RADIUS = 1.5 * 25.4;          // "tight": curves under this radius

  // Snips across the seam allowance of every curve tighter than `maxR`, as
  // line marks (style 'snip') from the cut line inward, in piece coordinates.
  // A vertex is on a tight curve when the outline turns there by 1-45 degrees
  // (sharper is a corner, not a curve) over a local radius under the limit.
  function relief(pc, maxR) {
    const pts = pc.finished, n = pts.length;
    if (n < 3 || !(maxR > 0)) return [];
    const seg = [], cum = [0];
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      seg.push({ len: Math.hypot(b.x - a.x, b.y - a.y), dx: b.x - a.x, dy: b.y - a.y });
      cum.push(cum[i] + seg[i].len);
    }
    const tight = pts.map((_, i) => {
      const e0 = seg[(i - 1 + n) % n], e1 = seg[i];
      if (e0.len < 1e-6 || e1.len < 1e-6) return false;
      const turn = Math.abs(Math.atan2(e0.dx * e1.dy - e0.dy * e1.dx, e0.dx * e1.dx + e0.dy * e1.dy));
      return turn > 0.0175 && turn < 0.785 && (e0.len + e1.len) / 2 / (2 * Math.sin(turn / 2)) < maxR;
    });
    // Runs of consecutive tight vertices, as an arc-length start and length.
    const runs = [];
    if (tight.every(Boolean)) runs.push({ s0: 0, L: cum[n] });
    else {
      for (let i = 0; i < n; i++) {
        if (!tight[i] || tight[(i - 1 + n) % n]) continue;
        const before = seg[(i - 1 + n) % n].len / 2;
        let j = i, L = before;
        while (tight[(j + 1) % n]) { L += seg[j].len; j = (j + 1) % n; }
        runs.push({ s0: cum[i] - before, L: L + seg[j].len / 2 });
      }
    }
    const marks = [];
    runs.forEach((r) => {
      if (r.L < 4) return;
      let k = Math.max(1, Math.ceil(r.L / GAP_MAX));
      while (k > 1 && r.L / k < GAP_MIN) k--;
      for (let m = 0; m < k; m++) {
        const at = G.pointAt(pts, r.s0 + r.L / k * (m + 0.5)), sa = pc.saList[at.edge], depth = Math.min(SNIP_DEEP, sa - SNIP_STOP);
        if (!(depth >= 1)) continue;
        // Too close to a notch to tell the two apart.
        if (pc.notches.some((q) => Math.hypot(q.x - at.x, q.y - at.y) < 4)) continue;
        marks.push({ type: 'line', style: 'snip', x1: at.x + at.nx * sa, y1: at.y + at.ny * sa, x2: at.x + at.nx * (sa - depth), y2: at.y + at.ny * (sa - depth) });
      }
    });
    return marks;
  }

  // Settings on `p`: drillMarks, reliefCuts (+ reliefRadius). Edits the pieces' marks in place.
  function apply(p, pieces) {
    pieces.forEach((pc) => {
      if (!p.drillMarks) pc.marks = pc.marks.filter((m) => m.type !== 'drill');
      if (!p.reliefCuts || pc.isRect) return;
      const snips = relief(pc, p.reliefRadius > 0 ? p.reliefRadius : RADIUS);
      if (!snips.length) return;
      pc.marks.push(...snips);
      pc.note = (pc.note ? pc.note + ' ' : '') + 'Snip the orange relief marks (shallow, stopping short of the stitch line).';
    });
  }

  return { relief, apply, RADIUS, GAP_MIN, GAP_MAX, SNIP_DEEP, SNIP_STOP };
})();
