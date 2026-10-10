// Technical flat sketch (front + back) assembled from the drafted halves.
window.BD = window.BD || {};

BD.flats = (function () {
  const G = BD.geom;
  const CENTER = new Set(['cb', 'cf', 'cfFold', 'cfZip']);
  const attr = (pts) => pts.map((p) => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
  const mirror = (pts) => pts.map((p) => ({ x: -p.x, y: p.y }));
  const shift = (pts, dx) => pts.map((p) => ({ x: p.x + dx, y: p.y }));

  // Outer edges of a half shape (everything except the centre line and armhole).
  function outerRuns(shape) {
    const runs = [];
    let cur = null;
    const n = shape.pts.length;
    for (let i = 0; i < n; i++) {
      if (CENTER.has(shape.tags[i]) || shape.tags[i] === 'armhole') { cur = null; continue; }
      if (!cur) { cur = [shape.pts[i]]; runs.push(cur); }
      cur.push(shape.pts[(i + 1) % n]);
    }
    return runs;
  }

  // Schematic sleeve for the flat: fills the armhole and hangs outward.
  function sleevePts(m, side, shape) {
    const arm = G.tagPath(shape || m.front, 'armhole');          // shoulder point → underarm
    const sp = arm[0], ua = arm[arm.length - 1];
    const th = (m.sleeveAngle || 50) * Math.PI / 180;
    const d = { x: Math.sin(th), y: Math.cos(th) };
    const n = { x: -d.y, y: d.x };                                 // across the sleeve, toward the body
    const outer = { x: sp.x + d.x * m.sleeveLength, y: sp.y + d.y * m.sleeveLength };
    const inner = { x: outer.x + n.x * m.sleeveHemFlat, y: outer.y + n.y * m.sleeveHemFlat };
    const pts = [sp, outer, inner, ua].concat(arm.slice(1, -1).reverse());
    return side > 0 ? pts : mirror(pts);
  }

  function view(m, shape, dx, isFront) {
    const cls = 'fl-' + ((isFront ? m.kindFront : m.kindBack) || m.kind || 'knit');
    const sCls = 'fl-' + (m.kindSleeve || m.kind || 'knit');
    const vent = isFront ? m.ventFront : m.ventBack;
    const parts = [];
    const sl = m.sleeves ? [sleevePts(m, 1, shape), sleevePts(m, -1, shape)].map((s) => shift(s, dx)) : [];
    sl.forEach((s) => parts.push(`<polygon class="${sCls} fl-fill" points="${attr(s)}"/>`));
    const half = shift(shape.pts, dx), half2 = shift(mirror(shape.pts), dx);
    parts.push(`<polygon class="${cls} fl-fill" points="${attr(half)}"/>`, `<polygon class="${cls} fl-fill" points="${attr(half2)}"/>`);
    if (vent) parts.push(`<polygon class="fl-vent" points="${attr(half)}"/>`, `<polygon class="fl-vent" points="${attr(half2)}"/>`);
    const sideReg = isFront ? m.sideRegionFront : m.sideRegionBack;
    if (sideReg) parts.push(`<polygon class="fl-${m.kindSide} fl-fill fl-sidepanel" points="${attr(shift(sideReg, dx))}"/>`, `<polygon class="fl-${m.kindSide} fl-fill fl-sidepanel" points="${attr(shift(mirror(sideReg), dx))}"/>`);
    const line = (pts) => parts.push(`<polyline class="fl-line" points="${attr(shift(pts, dx))}"/>`, `<polyline class="fl-line" points="${attr(shift(mirror(pts), dx))}"/>`);
    outerRuns(shape).forEach(line);
    const arm = G.tagPath(shape, 'armhole');
    if (m.sleeves) {
      const s4 = sleevePts(m, 1, shape).slice(0, 4);           // sp → outer → inner → underarm
      line(s4);
      if (!m.raglan) line(arm);
      else line((isFront ? m.raglan.armFront : m.raglan.armBack) || []);
    } else line(arm);
    // Collar band following the neckline.
    const neck = G.tagPath(shape, 'neck');
    if (neck.length > 1 && m.collarHeight > 0) {
      const up = neck.map((p) => ({ x: p.x, y: p.y - m.collarHeight * 0.85 }));
      const band = neck.concat(up.slice().reverse());
      const cCls = 'fl-' + (m.kindCollar || m.kind || 'knit');
      parts.push(`<polygon class="${cCls} fl-collar" points="${attr(shift(band, dx))}"/>`, `<polygon class="${cCls} fl-collar" points="${attr(shift(mirror(band), dx))}"/>`);
    }
    const seam = (pts) => parts.push(`<polyline class="fl-seam" points="${attr(shift(pts, dx))}"/>`, `<polyline class="fl-seam" points="${attr(shift(mirror(pts), dx))}"/>`);
    if (m.raglan) seam(isFront ? m.raglan.front : m.raglan.back);
    ((isFront ? m.styleFront : m.styleBack) || []).forEach(seam);
    if (!isFront && m.pockets) {
      seam(m.pockets.top);
      m.pockets.marks.forEach((mk) => seam([{ x: mk.x1, y: mk.y1 }, { x: mk.x2, y: mk.y2 }]));
    }
    if (isFront && m.zip !== 'none') {
      const cfTop = neck.length ? Math.min(...neck.map((p) => p.y)) : 0;
      const neckCF = neck.length ? neck[0].y : 0;
      const bottom = m.zip === 'half' ? neckCF + m.halfZip : Math.max(...shape.pts.map((p) => p.y));
      parts.push(`<line class="fl-zip" x1="${dx}" y1="${cfTop - m.collarHeight * 0.85}" x2="${dx}" y2="${bottom}"/>`);
    }
    return parts.join('');
  }

  function render(m) {
    const allF = m.front.pts.concat(mirror(m.front.pts), sleevePts(m, 1, m.front), sleevePts(m, -1, m.front));
    const xs = allF.map((p) => p.x);
    const halfW = Math.max(...xs.map(Math.abs));
    const gap = halfW * 0.25;
    const backDx = 2 * halfW + gap;
    const all = allF.concat(shift(allF, backDx), m.back.pts.map((p) => ({ x: p.x, y: p.y })));
    const ys = all.map((p) => p.y);
    const y0 = Math.min(...ys) - (m.collarHeight || 0) - 10, y1 = Math.max(...ys) + 40;
    const x0 = -halfW - 10, x1 = backDx + halfW + 10;
    const label = (x, t) => `<text class="fl-label" x="${x}" y="${y1 - 8}" text-anchor="middle" font-size="${(x1 - x0) / 34}">${t}</text>`;
    const defs = '<defs><pattern id="flVent" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="4.5" r="1.3" class="fl-vent-dot"/></pattern></defs>';
    return `<svg class="mockup flat" xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${x1 - x0} ${y1 - y0}">` + defs +
      view(m, m.front, 0, true) + view(m, m.back, backDx, false) + label(0, 'FRONT') + label(backDx, 'BACK') + '</svg>';
  }

  return { render };
})();
