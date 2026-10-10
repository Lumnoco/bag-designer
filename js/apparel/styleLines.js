// Style lines on the bodice / sleeve "parts" list. A part is
// { id, name, role: 'front'|'back'|'sleeve'|'side', group, shape, fold, pair }
// in the shared drafting frame (CB/CF on x = 0). Operations split parts and
// tag the new seams so checks and seam allowances follow automatically.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};

BD.apparel.styleLines = (function () {
  const G = BD.geom;
  const CENTER = ['cf', 'cb', 'cfZip', 'cfFold'];
  const hasAny = (shape, tags) => shape.tags.some((t) => tags.includes(t));
  const orient = (path, firstIsStart) => (firstIsStart(path) ? path : G.reversed(path));

  // x of the side seam at height y (clamped to the seam's ends).
  function sideFn(shape) {
    const s = G.tagPath(shape, 'side');
    return (y) => {
      if (y <= s[0].y) return s[0].x;
      for (let i = 1; i < s.length; i++) if (y <= s[i].y) { const a = s[i - 1], b = s[i]; return a.x + (b.x - a.x) * (y - a.y) / ((b.y - a.y) || 1); }
      return s[s.length - 1].x;
    };
  }

  // Cut a strip of width w off the side seam (parallel to it).
  function stripOff(shape, w) {
    const side = G.tagPath(shape, 'side');
    // Start just above the lowest armhole crossing so the line can't also
    // cut the upper armhole (the armhole bulges back out toward the shoulder).
    const x0 = side[0].x - w, arm = G.tagPath(shape, 'armhole');
    let yTop = side[0].y - 120;
    for (let i = 1; i < arm.length; i++) {
      const a = arm[i - 1], b = arm[i];
      if ((a.x - x0) * (b.x - x0) <= 0 && a.x !== b.x) yTop = Math.max(yTop, a.y + (b.y - a.y) * (x0 - a.x) / (b.x - a.x) - 4);
    }
    const path = [{ x: x0, y: yTop }].concat(side.map((p) => ({ x: p.x - w, y: p.y })), [{ x: side[side.length - 1].x - w, y: side[side.length - 1].y + 120 }]);
    const parts = G.splitShape(shape, path, null, 'panel');
    if (!parts) return null;
    const main = hasAny(parts[0], CENTER) ? parts[0] : parts[1];
    return { main, strip: main === parts[0] ? parts[1] : parts[0] };
  }

  // Side panels: strips off the front and back side seams joined into one
  // under-arm panel. The front strip is kept exactly as cut; the back strip
  // is wrapped onto the front side-seam curve (x' = sideF(y) + offset from
  // the back side seam). Front and back side seams are the same length, so
  // both panel edges match their seams and every horizontal width (girth) is
  // preserved.
  // `drop` {y0, y1, d}: undo the women's woven bust lengthening on the front
  // strip, leaving that intake as a dart in the front panel seam.
  function sidePanels(parts, wF, wB, drop) {
    const fi = parts.findIndex((p) => p.role === 'front' && p.shape.tags.includes('side'));
    const bi = parts.findIndex((p) => p.role === 'back' && p.shape.tags.includes('side'));
    if (fi < 0 || bi < 0) return { ok: false };
    const F = parts[fi].shape, B = parts[bi].shape;
    const sB = sideFn(B);
    const fs = stripOff(F, wF), bs = stripOff(B, wB);
    if (!fs || !bs) return { ok: false };
    if (drop && drop.d) fs.strip = unshift(fs.strip, drop);
    const sF = sideFn(fs.strip);
    const wrapB = (p) => ({ x: sF(p.y) + (sB(p.y) - p.x), y: p.y });
    // Each strip minus its side-seam run is an open chain (top edges, panel
    // seam, hem) running from the side seam's end back to its start; edges
    // keep their own tags (armhole, raglan, hem…).
    const chain = (shape, fn, panelTag, raglanTag) => {
      const n = shape.pts.length, tg = shape.tags;
      let s0 = -1;
      for (let i = 0; i < n; i++) if (tg[i] === 'side' && tg[(i - 1 + n) % n] !== 'side') { s0 = i; break; }
      let e = s0; while (tg[e % n] === 'side') e++;
      const pts = [], tags = [];
      for (let k = e; k < s0 + n; k++) { pts.push(fn(shape.pts[k % n])); tags.push(tg[k % n] === 'panel' ? panelTag : tg[k % n] === 'raglan' ? raglanTag : tg[k % n]); }
      pts.push(fn(shape.pts[s0]));
      const sideTop = shape.pts[s0].y < shape.pts[e % n].y;    // run goes top → bottom
      return { pts, tags, sideTop };
    };
    const cf = chain(fs.strip, (q) => q, 'panelF', 'raglanF'), cb = chain(bs.strip, wrapB, 'panelB', 'raglanB');
    // Front chain from the underarm round to the hem side point; back chain the other way.
    const rev = (c) => ({ pts: c.pts.slice().reverse(), tags: c.tags.slice().reverse() });
    const fc = cf.sideTop ? rev(cf) : cf;       // underarm → … → hem side
    const bc = cb.sideTop ? cb : rev(cb);       // hem side → … → underarm
    const pts = fc.pts.concat(bc.pts.slice(1, -1)), tags = fc.tags.concat(bc.tags);
    const side = G.clean({ pts, sa: pts.map(() => null), tags });
    parts[fi] = Object.assign({}, parts[fi], { shape: fs.main });
    parts[bi] = Object.assign({}, parts[bi], { shape: bs.main });
    parts.push({ id: 'side', origin: 'side', name: 'Side panel', role: 'side', group: 'side', shape: side, pair: true });
    return { ok: true, check: [
      { name: 'Side panel seam (front)', a: G.tagLength(fs.main, 'panel'), b: G.tagLength(side, 'panelF'), tol: 2 },
      { name: 'Side panel seam (back)', a: G.tagLength(bs.main, 'panel'), b: G.tagLength(side, 'panelB'), tol: 2 }] };
  }

  // Smooth curve through points (Catmull-Rom → Bezier), sampled.
  function spline(pts) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
      const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
      out.push(...G.bezSample(p1, c1, c2, p2, 20).slice(1));
    }
    return out;
  }
  const extend = (path, d) => {
    const a = G.alongPolyline(path, 0), z = G.alongPolyline(path, G.polyLength(path));
    return [{ x: path[0].x - a.dx * d, y: path[0].y - a.dy * d }].concat(path, [{ x: z.x + z.dx * d, y: z.y + z.dy * d }]);
  };

  // Princess line on a bodice part: from the armhole (or mid-shoulder)
  // through `apex` to the hem. Returns [centrePart, sidePart] or null.
  function princess(part, o) {
    const s = part.shape;
    const hem = G.tagPath(s, 'hem');
    const hemY = Math.max(...hem.map((p) => p.y));
    // Try a few start points: a line leaving the armhole almost tangentially
    // can graze it twice; keep the first split that gives two clean pieces.
    const fracs = o.from === 'shoulder' ? [0.5, 0.4, 0.6] : [0.42, 0.5, 0.34, 0.6, 0.26];
    // Raglan fronts have no shoulder seam, and side panels can take the whole
    // lower armhole: fall back to the raglan seam.
    const want = o.from === 'shoulder' ? 'shoulder' : 'armhole';
    const tag = G.tagLength(s, want) > 30 ? want : G.tagLength(s, 'raglan') > 30 ? 'raglan' : null;
    if (!tag) return null;
    for (const fr of fracs) {
      const start = G.alongPolyline(G.tagPath(s, tag), G.tagLength(s, tag) * fr);
      const line = spline([{ x: start.x, y: start.y }, o.apex, { x: o.waistX, y: o.waistY }, { x: o.hemX, y: hemY + 5 }]);
      const cut = G.splitShape(s, extend(line, 1.5), null, 'princess');
      if (!cut || G.selfIntersects(cut[0].pts) || G.selfIntersects(cut[1].pts)) continue;
      const centre = hasAny(cut[0], CENTER) ? cut[0] : cut[1];
      const side = centre === cut[0] ? cut[1] : cut[0];
      return [Object.assign({}, part, { shape: centre, name: part.name + ' (centre)' }),
        { id: part.id + 'Side', origin: part.origin, name: part.name + ' (side)', role: part.role, group: part.group, shape: side, pair: true }];
    }
    return null;
  }

  // Undo the block's woven bust lengthening on a shape: the block moved
  // points down by d·smooth((y−y0)/(y1−y0)); invert it by fixed-point iteration.
  function unshift(shape, u) {
    if (!u || !u.d) return shape;
    const sm = (y) => { const t = (y - u.y0) / Math.max(1, u.y1 - u.y0); return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); };
    return { pts: shape.pts.map((p) => { let yo = p.y; for (let i = 0; i < 12; i++) yo = p.y - u.d * sm(yo); return { x: p.x, y: yo }; }), sa: shape.sa, tags: shape.tags };
  }

  // Rotate the part of `shape` below the bust point about `apex`, closing a
  // side bust dart into the princess seam. The angle is solved so the side
  // seam ends up exactly `targetLen` long (the back's side seam).
  function rotateDart(shape, apex, sideY, intake, targetLen) {
    const ramp = (y) => { const t = (y - apex.y) / 25; return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); };
    const side = G.tagPath(shape, 'side');
    const sx = side.reduce((m, p) => (Math.abs(p.y - sideY) < Math.abs(m.y - sideY) ? p : m), side[0]);
    const r = Math.hypot(sx.x - apex.x, sx.y - apex.y) || 1;
    const rot = (ang) => ({ pts: shape.pts.map((p) => (p.y <= apex.y ? p : G.rotatePt(p, apex, ang * ramp(p.y)))), sa: shape.sa, tags: shape.tags });
    if (targetLen == null) return rot(-intake / r);
    let lo = 0, hi = -2.5 * intake / r;             // more negative = more closing
    if (G.tagLength(rot(hi), 'side') > targetLen) return rot(hi);
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (G.tagLength(rot(mid), 'side') > targetLen) lo = mid; else hi = mid;
    }
    return rot((lo + hi) / 2);
  }

  // Horizontal colour-block split of every part with `role`, at `depth`
  // below the top of the part group, sagging by `curve` at the centre.
  function block(parts, role, depth, curve, id, name) {
    const out = [], checks = [];
    const group = parts.filter((p) => p.role === role);
    if (!group.length) return { parts, checks };
    const top = Math.min(...group.map((p) => Math.min(...p.shape.pts.map((q) => q.y))));
    const xMax = Math.max(...group.map((p) => Math.max(...p.shape.pts.map((q) => Math.abs(q.x))))) + 40;
    const xMin = role === 'sleeve' ? -xMax : -40;
    const y = top + depth;
    const line = [];
    for (let i = 0; i <= 40; i++) { const x = xMin + (xMax - xMin) * i / 40; const u = (x - xMin) / (xMax - xMin); line.push({ x, y: y + curve * (role === 'sleeve' ? 4 * u * (1 - u) : (1 - u * u)) }); }
    parts.forEach((p) => {
      if (p.role !== role) { out.push(p); return; }
      const cut = G.splitShape(p.shape, line, null, 'block');
      if (!cut) { out.push(p); return; }
      const upperIs0 = Math.min(...cut[0].pts.map((q) => q.y)) < Math.min(...cut[1].pts.map((q) => q.y));
      const upper = upperIs0 ? cut[0] : cut[1], lower = upperIs0 ? cut[1] : cut[0];
      out.push(Object.assign({}, p, { shape: lower }));
      out.push(Object.assign({}, p, { id: p.id + '-' + id, name: `${p.name} — ${name}`, shape: upper, group: id }));
      checks.push({ name: `${p.name} colour-block seam`, a: G.tagLength(lower, 'block'), b: G.tagLength(upper, 'block'), tol: 0.5 });
    });
    return { parts: out, checks };
  }

  return { sidePanels, princess, rotateDart, unshift, block, sideFn, spline };
})();
