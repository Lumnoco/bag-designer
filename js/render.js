// Drawing. Pieces are first converted to backend-neutral primitives
// (poly / text) so the SVG preview and the PDF share one source of truth.
window.BD = window.BD || {};

BD.render = (function () {
  const U = BD.units;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // Double-headed (grain) unless `single`: then the head is only at x2,y2.
  function arrow(x1, y1, x2, y2, head, single) {
    const a = Math.atan2(y2 - y1, x2 - x1), h = head;
    const tip = (x, y, dir) => [
      { x: x - dir * h * Math.cos(a - 0.45), y: y - dir * h * Math.sin(a - 0.45) }, { x, y },
      { x: x - dir * h * Math.cos(a + 0.45), y: y - dir * h * Math.sin(a + 0.45) }];
    return [
      { t: 'poly', cls: 'grain', pts: [{ x: x1, y: y1 }, { x: x2, y: y2 }] },
      { t: 'poly', cls: 'grain', pts: tip(x2, y2, 1) }
    ].concat(single ? [] : [{ t: 'poly', cls: 'grain', pts: tip(x1, y1, -1) }]);
  }

  // Drill mark: a small ring with a crosshair, to punch through the paper.
  function drillMark(x, y) {
    const r = 1.5, a = 2.6;
    return [
      { t: 'poly', cls: 'drill', closed: true, pts: Array.from({ length: 16 }, (_, i) => ({ x: x + r * Math.cos(Math.PI * i / 8), y: y + r * Math.sin(Math.PI * i / 8) })) },
      { t: 'poly', cls: 'drill', pts: [{ x: x - a, y }, { x: x + a, y }] },
      { t: 'poly', cls: 'drill', pts: [{ x, y: y - a }, { x, y: y + a }] }
    ];
  }

  function inside(pts, x, y) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  }

  // Arrows from a fold line (m.x1..y2) to where it lands: `m.to` is the offset
  // from the crease to the line it folds onto. Two arrows, a quarter and
  // three quarters along, as long as that offset (at most 30 mm).
  function foldWay(m) {
    const len = Math.hypot(m.to.x, m.to.y);
    if (!len) return [];
    const L = Math.min(len, 30), ux = m.to.x / len, uy = m.to.y / len;
    return [0.25, 0.75].flatMap((fr) => {
      const x = m.x1 + (m.x2 - m.x1) * fr, y = m.y1 + (m.y2 - m.y1) * fr;
      return arrow(x, y, x + ux * L, y + uy * L, Math.min(3, L / 3), true);
    });
  }

  // "Cut on fold" bracket along the fold edge, with a rotated label.
  function foldMarks(pc, fs) {
    const G = BD.geom;
    const path = G.tagPath({ pts: pc.finished, tags: pc.tags }, pc.fold);
    if (path.length < 2) return [];
    const L = G.polyLength(path);
    const mid = G.alongPolyline(path, L / 2);
    let n = { x: -mid.dy, y: mid.dx };
    if (!inside(pc.finished, mid.x + n.x * 4, mid.y + n.y * 4)) n = { x: -n.x, y: -n.y };
    const out = [{ t: 'poly', cls: 'foldedge', pts: path }];
    const off = Math.min(14, Math.max(6, pc.finW * 0.06));
    const ends = [0.2, 0.8].map((fr) => G.alongPolyline(path, L * fr));
    ends.forEach((q) => {
      out.push({ t: 'poly', cls: 'grain', pts: [{ x: q.x + n.x * off, y: q.y + n.y * off }, { x: q.x + n.x * 1.5, y: q.y + n.y * 1.5 }] });
      const tip = { x: q.x + n.x * 1.5, y: q.y + n.y * 1.5 }, h = 3;
      out.push({ t: 'poly', cls: 'grain', pts: [{ x: tip.x + n.x * h + q.dx * h * 0.5, y: tip.y + n.y * h + q.dy * h * 0.5 }, tip, { x: tip.x + n.x * h - q.dx * h * 0.5, y: tip.y + n.y * h - q.dy * h * 0.5 }] });
    });
    out.push({ t: 'poly', cls: 'grain', pts: ends.map((q) => ({ x: q.x + n.x * off, y: q.y + n.y * off })) });
    let ang = Math.atan2(mid.dy, mid.dx) * 180 / Math.PI;
    if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;
    out.push({ t: 'text', cls: 'mark', x: mid.x + n.x * (off + fs * 0.7), y: mid.y + n.y * (off + fs * 0.7), s: 'CUT ON FOLD', size: fs * 0.6, anchor: 'middle', angle: ang });
    return out;
  }

  // A paper guide (BD.output.guides): the strip outline at cut length, a tick
  // across it at each mark (a stub at both edges, so the title stays clear),
  // the title and the cut length.
  function guidePrims(pc, f) {
    const out = [], w = pc.w, h = pc.h, stub = h * 0.22;
    out.push({ t: 'poly', cls: 'guide', closed: true, pts: [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }] });
    for (const m of pc.marks) {
      out.push({ t: 'poly', cls: 'guide', pts: [{ x: m.x1, y: 0 }, { x: m.x1, y: stub }] }, { t: 'poly', cls: 'guide', pts: [{ x: m.x1, y: h - stub }, { x: m.x1, y: h }] });
      if (m.label) out.push({ t: 'text', cls: 'mark', x: m.x1 + 1.2, y: stub - 0.9, s: m.label, size: Math.min(2.8, stub * 0.7) });
    }
    const size = Math.min(5, h * 0.2, (w * 0.9) / (pc.name.length * 0.58)), sub = `Cut length ${f(w)}${pc.qty > 1 ? ` · cut ${pc.qty}` : ''}`;
    out.push({ t: 'text', cls: 'label', x: w / 2, y: h / 2 - size * 0.1, s: pc.name, size, bold: true, anchor: 'middle' });
    out.push({ t: 'text', cls: 'label', x: w / 2, y: h / 2 + size * 1.2, s: sub, size: size * 0.7, anchor: 'middle' });
    return out;
  }

  // Primitives for one piece, in its own mm coordinates (cut bbox at 0,0).
  // `labels` optionally maps material ids to display names.
  function prims(pc, unit, denom, labels) {
    const f = (mm) => U.fmt(mm, unit, { denom });
    if (pc.guide) return guidePrims(pc, f);
    const out = [];
    out.push({ t: 'poly', cls: 'cut ' + pc.material, pts: pc.cut, closed: true });
    out.push({ t: 'poly', cls: 'seam', pts: pc.finished, closed: true });
    for (const n of pc.notches) {
      const L = Math.min(6, Math.max(3, n.sa * 0.7));
      const cx = n.x + n.nx * n.sa, cy = n.y + n.ny * n.sa;
      out.push({ t: 'poly', cls: 'notch', pts: [{ x: cx + n.nx * 1.5, y: cy + n.ny * 1.5 }, { x: cx - n.nx * L, y: cy - n.ny * L }] });
    }
    const fs = Math.max(2.4, Math.min(7, Math.min(pc.w, pc.h) / 9));
    for (const m of pc.marks) {
      if (m.type === 'line') {
        out.push({ t: 'poly', cls: m.style, pts: [{ x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 }] });
        if (m.to) out.push(...foldWay(m));
        if (m.label) out.push({ t: 'text', x: Math.min(m.x1, m.x2) + 3, y: Math.min(m.y1, m.y2) - 1.2, s: m.label, size: fs * 0.55, cls: 'mark' });
      } else if (m.type === 'pleat') {
        // Crease, the line it lands on, and arrows between them.
        out.push({ t: 'poly', cls: 'fold', pts: [{ x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 }] });
        out.push({ t: 'poly', cls: 'place', pts: [{ x: m.x1 + m.to.x, y: m.y1 + m.to.y }, { x: m.x2 + m.to.x, y: m.y2 + m.to.y }] });
        out.push(...foldWay(m));
        const label = m.label != null ? m.label : 'pleat: fold to line';
        if (label) out.push({ t: 'text', x: Math.min(m.x1, m.x2) + 3, y: Math.min(m.y1, m.y2) - 1.2, s: label, size: fs * 0.55, cls: 'mark' });
      } else if (m.type === 'path') {
        out.push({ t: 'poly', cls: m.style, pts: m.pts });
        if (m.label) out.push({ t: 'text', x: m.pts[0].x + 3, y: m.pts[0].y - 1.2, s: m.label, size: fs * 0.55, cls: 'mark' });
      } else if (m.type === 'drill') {
        out.push(...drillMark(m.x, m.y));
        if (m.label) out.push({ t: 'text', x: m.x + 3, y: m.y - 1.2, s: m.label, size: fs * 0.55, cls: 'mark' });
      } else if (m.type === 'rect') {
        out.push({ t: 'poly', cls: m.style, closed: true, pts: [{ x: m.x, y: m.y }, { x: m.x + m.w, y: m.y }, { x: m.x + m.w, y: m.y + m.h }, { x: m.x, y: m.y + m.h }] });
        if (m.label) out.push({ t: 'text', x: m.x + m.w / 2, y: m.y + m.h / 2 + fs * 0.2, s: m.label, size: Math.min(fs * 0.55, m.w / 6), anchor: 'middle', cls: 'mark' });
      }
    }
    if (pc.fold) out.push(...foldMarks(pc, fs));
    // Grain arrow
    if (pc.grain === 'horizontal') {
      const L = Math.min(pc.w * 0.35, 110), y = pc.h * 0.72;
      out.push(...arrow(pc.w * 0.5 - L / 2, y, pc.w * 0.5 + L / 2, y, Math.min(4, L / 6)));
    } else {
      const L = Math.min(pc.h * 0.45, 110), x = pc.w * 0.16;
      out.push(...arrow(x, pc.h / 2 - L / 2, x, pc.h / 2 + L / 2, Math.min(4, L / 6)));
    }
    // Label block
    const cx = pc.w / 2, cy = pc.h / 2;
    const lines = [
      { s: pc.name, size: fs, bold: true },
      { s: `${pc.pair ? `Cut ${pc.qty / 2} pair (mirror)` : `Cut ${pc.qty}${pc.fold ? ' on fold' : ''}`} · ${pc.layers && pc.layers.length > 1 ? pc.layers.map((l) => (labels && labels[l.fabric]) || l.fabric).join(' + ') : (labels && labels[pc.material]) || pc.material}`, size: fs * 0.8 },
      { s: `Cut ${f(pc.w)} × ${f(pc.h)}`, size: fs * 0.7 }
    ];
    // Shrink the whole block if the longest line would overflow the piece.
    const fit = Math.min(1, ...lines.map((l) => (pc.finW * 0.9) / (l.s.length * l.size * (l.bold ? 0.58 : 0.54))));
    let y = cy - (lines.length - 1) * fs * fit * 0.6;
    for (const l of lines) {
      out.push({ t: 'text', x: cx, y, s: l.s, size: l.size * fit, anchor: 'middle', bold: l.bold, cls: 'label' });
      y += fs * fit * 1.2;
    }
    return out;
  }

  const ptsAttr = (pts) => pts.map((p) => p.x.toFixed(2) + ',' + p.y.toFixed(2)).join(' ');

  function toSVG(list) {
    return list.map((q) => {
      if (q.t === 'poly') {
        const tag = q.closed ? 'polygon' : 'polyline';
        return `<${tag} class="${q.cls}" points="${ptsAttr(q.pts)}"/>`;
      }
      const rot = q.angle ? ` transform="rotate(${q.angle.toFixed(1)} ${q.x.toFixed(2)} ${q.y.toFixed(2)})"` : '';
      return `<text class="${q.cls}${q.bold ? ' b' : ''}" x="${q.x.toFixed(2)}" y="${q.y.toFixed(2)}" font-size="${q.size.toFixed(2)}" text-anchor="${q.anchor || 'start'}"${rot}>${esc(q.s)}</text>`;
    }).join('');
  }

  function scaleBar(x, y, unit) {
    const L = unit === 'mm' ? 100 : 4 * 25.4;
    const label = unit === 'mm' ? '100 mm' : '4"';
    return `<g class="scalebar"><polyline points="${x},${y} ${x + L},${y}"/>` +
      `<polyline points="${x},${y - 3} ${x},${y + 3}"/><polyline points="${x + L},${y - 3} ${x + L},${y + 3}"/>` +
      `<text x="${x + L / 2}" y="${y - 4}" font-size="5" text-anchor="middle">${label}</text></g>`;
  }

  // Curve handles for the selected piece (piece coordinates). Radii are
  // set in screen pixels by BD.handles after the SVG is in the page.
  // A bag's handle (BD.bagEdits) shows the line it slides on instead of a stem.
  function handlesSVG(pc) {
    const line = (x1, y1, x2, y2, cls) => `<line class="${cls}" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" vector-effect="non-scaling-stroke"/>`;
    return '<g class="handles">' + (pc.handles || []).map((h) => {
      let stem;
      if (h.bag) {
        const l = Math.hypot(h.J[1], h.J[3]) || 1, ux = h.J[1] / l * 8, uy = h.J[3] / l * 8;
        stem = line(h.x - ux, h.y - uy, h.x + ux, h.y + uy, 'h-stem h-axis');
      } else stem = line(h.ax, h.ay, h.x, h.y, 'h-stem');
      const tip = h.bag ? `${h.label}${h.edited ? ' (edited)' : ''}` : `${h.id}${h.tangent ? ' (slides along its tangent)' : ''}`;
      return stem + `<circle class="h-pt${h.edited ? ' edited' : ''}${h.tangent ? ' slide' : ''}" data-h="${esc(h.id)}" cx="${h.x.toFixed(2)}" cy="${h.y.toFixed(2)}" r="2"><title>${esc(tip)} — drag; double-click to reset</title></circle>`;
    }).join('') + '</g>';
  }

  // All pieces laid out for on-screen review.
  // view (optional): { selected: piece id, keep: previous view.layout to
  // reuse (no re-packing while dragging), pin: { id, x, y } keeps that
  // piece's drafting origin fixed on screen }. Fills view.layout.
  function patternView(res, unit, denom, zoom, view) {
    view = view || {};
    const pcs = res.pieces.filter((pc) => pc.primary !== false);
    const labels = res.fabrics ? Object.fromEntries(Object.entries(res.fabrics).map(([k, v]) => [k, v.label])) : null;
    // Layout keys: piece id, made unique if a design repeats one.
    const seen = {}, key = new Map();
    pcs.forEach((pc) => { const n = seen[pc.id] = (seen[pc.id] || 0) + 1; key.set(pc, n > 1 ? `${pc.id}#${n}` : pc.id); });
    let layout = view.keep && pcs.every((pc) => view.keep.at[key.get(pc)]) ? view.keep : null;
    if (!layout) {
      const maxW = Math.max(...pcs.map((x) => x.w));
      const items = pcs.map((pc) => ({ w: pc.w, h: pc.h, ref: pc }));
      const sumW = pcs.reduce((t, x) => t + x.w + 30, 0);
      // Try a few packing widths; keep the one closest to a 1.6:1 landscape view.
      let packed = null, bestScore = Infinity;
      for (let i = 0; i <= 8; i++) {
        const w = maxW + (Math.max(sumW, maxW) - maxW) * i / 8;
        const res = BD.layout.pack(items, w, 30, false);
        const used = Math.max(...res.placed.map((pl) => pl.x + pl.w));
        const score = Math.abs(Math.log((used / Math.max(res.length, 1)) / 1.6));
        if (score < bestScore - 1e-9) { bestScore = score; packed = res; packed.width = used; }
      }
      layout = { W: packed.width + 40, H: packed.length + 60, at: {} };
      packed.placed.forEach((pl) => { layout.at[key.get(pl.ref)] = { x: pl.x + 20, y: pl.y + 40 }; });
    }
    view.layout = layout;
    const W = layout.W, H = layout.H;
    const body = pcs.map((pc) => {
      let { x, y } = layout.at[key.get(pc)];
      if (view.pin && view.pin.id === pc.id) { x = view.pin.x - pc.tx; y = view.pin.y - pc.ty; }
      const sel = view.selected === pc.id;
      return `<g class="piece${sel ? ' sel' : ''}${pc.handles && pc.handles.length ? ' editable' : ''}" tabindex="0" role="button" aria-label="${esc(pc.name)}" aria-pressed="${sel ? 'true' : 'false'}" data-id="${esc(pc.id)}" data-ox="${(x + pc.tx).toFixed(3)}" data-oy="${(y + pc.ty).toFixed(3)}" transform="translate(${x},${y})"><title>${esc(pc.name)}${pc.note ? ' — ' + esc(pc.note) : ''}</title>${toSVG(prims(pc, unit, denom, labels))}${sel ? handlesSVG(pc) : ''}</g>`;
    }).join('');
    const size = zoom ? `width="${(W * zoom).toFixed(0)}" style="max-width:none;display:block"` : 'width="100%" style="display:block"';
    return `<svg class="pattern" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ${size}>${scaleBar(20, 22, unit)}${body}</svg>`;
  }

  // Fabric cutting layout, drawn with fabric length running left→right.
  // opts (optional, the Fabric layout tab): { edit: true makes each copy a
  // draggable, focusable group (data-k = copy key), selected: copy key,
  // id: fabric id }. Overlapping copies are outlined.
  function fabricView(L, unit, title, opts) {
    opts = opts || {};
    const Wf = L.width, len = Math.max(L.length, 50);
    const pad = 12;
    // Long layouts run left→right; short cuts show the fabric width across.
    const across = len <= Wf;
    const bad = new Set((L.overlaps || []).flat().concat((L.againstNap || []).map((r) => r.key)));
    const body = L.placed.map((pl) => {
      const pc = pl.ref.piece, k = pl.ref.key;
      const sx = across ? pl.x + pl.w / 2 : pl.y + pl.h / 2;
      const sy = across ? pl.y + pl.h / 2 : Wf - (pl.x + pl.w / 2);
      const poly = BD.layout.outlines(pc, pl.ref.n).map((pts) => `<polygon class="cut ${pc.material}" points="${ptsAttr(pts)}"/>`).join('');
      const name = esc(pc.name.replace(/^Lining — /, '')) + (pc.qty > 1 ? ' (' + pl.ref.n + ')' : '');
      const cls = `lay-pc${opts.selected === k ? ' sel' : ''}${bad.has(k) ? ' bad' : ''}`;
      const attrs = opts.edit ? ` class="${cls}" data-k="${esc(k)}" tabindex="0" role="button" aria-label="${name}${opts.selected === k ? ', selected' : ''}"` : (bad.has(k) ? ' class="lay-pc bad"' : '');
      return { sel: opts.selected === k, g: `<g transform="${BD.layout.svgTransform(pl)}"${attrs}>${opts.edit ? `<title>${name} — drag to move; R turns 90°</title>` : ''}${poly}</g>`,
        t: `<text class="label" x="${sx}" y="${sy}" font-size="${Math.max(9, Math.min(22, Math.min(pl.w, pl.h) / 7))}" text-anchor="middle" data-for="${esc(k)}">${name}</text>` };
    });
    const bw = across ? Wf : len, bh = across ? len : Wf;
    const fs = Math.max(14, Math.min(28, bw / 40));
    const vbW = bw + pad * 2, vbH = bh + pad * 2 + fs * 1.8;
    return `<svg class="fabric${opts.edit ? ' editing' : ''}" xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad - fs * 1.8} ${vbW} ${vbH}"${opts.id ? ` data-fabric="${esc(opts.id)}"` : ''}>` +
      `<text class="label b" x="0" y="${-fs * 0.7}" font-size="${fs}">${esc(title)} — ${U.fmt(Wf, unit, { denom: 8 })} wide (${across ? 'selvedges left & right' : 'selvedges top & bottom'}), uses ${U.fmt(L.length, unit, { denom: 8 })}</text>` +
      `<rect class="bolt" x="0" y="0" width="${bw}" height="${bh}"/>` +
      `<g class="lay-fabric"${across ? '' : ` transform="translate(0,${Wf}) rotate(-90)"`}>${body.filter((b) => !b.sel).concat(body.filter((b) => b.sel)).map((b) => b.g).join('')}</g><g class="lay-labels">${body.map((b) => b.t).join('')}</g></svg>`;
  }

  // Rough isometric mockup.
  function mockupView(m) {
    if (!m) return '';
    const c = Math.cos(Math.PI / 6), s = Math.sin(Math.PI / 6);
    const P = (x, y, z) => ({ x: (x - y) * c, y: (x + y) * s - z });
    const pl = (pts, cls) => `<polygon class="${cls}" points="${ptsAttr(pts)}"/>`;
    const ln = (pts, cls) => `<polyline class="${cls}" points="${ptsAttr(pts)}"/>`;
    const parts = [];
    let all = [];
    if (m.type === 'cyl') {
      const n = 72, rx = m.rx, ry = m.ry, H = m.H;
      const ring = (z) => Array.from({ length: n }, (_, i) => { const t = i / n * 2 * Math.PI; return P(rx * Math.cos(t), ry * Math.sin(t), z); });
      const bot = ring(0), top = ring(H), roll = ring(H - (m.roll || 0));
      let iMin = 0, iMax = 0;
      bot.forEach((p, i) => { if (p.x < bot[iMin].x) iMin = i; if (p.x > bot[iMax].x) iMax = i; });
      const arc = (ringPts, a, b) => { const o = []; for (let i = a; ; i = (i + 1) % n) { o.push(ringPts[i]); if (i === b) break; } return o; };
      // front = the half with larger screen y
      const avgY = (pts) => pts.reduce((t, p) => t + p.y, 0) / pts.length;
      const arcA = arc(bot, iMax, iMin), arcB = arc(bot, iMin, iMax);
      const frontBot = avgY(arcA) > avgY(arcB) ? arcA : arcB;
      const side = [...frontBot, ...frontBot.map((p) => ({ x: p.x, y: p.y - H })).reverse()];
      parts.push(pl(top, 'mk-inner'), pl(side, 'mk-face'));
      if (m.roll) parts.push(ln(frontBot.map((p) => ({ x: p.x, y: p.y - (H - m.roll) })), 'mk-roll'));
      parts.push(pl(top, 'mk-rim'));
      all = [...bot, ...top];
    } else if (m.type === 'boxedTop') {
      const { W, D, H } = m;
      const a = P(W, 0, 0), b = P(W, D, 0), cc = P(0, D, 0), r1 = P(-D / 2, D / 2, H), r2 = P(W + D / 2, D / 2, H);
      parts.push(pl([cc, b, r2, r1], 'mk-face'), pl([a, b, r2], 'mk-side'));
      parts.push(ln([r1, r2], 'mk-zip'));
      all = [a, b, cc, r1, r2, P(0, 0, 0)];
    } else {
      const { W, D, H } = m;
      const v = (x, y, z) => P(x, y, z);
      const top = [v(0, 0, H), v(W, 0, H), v(W, D, H), v(0, D, H)];
      if (m.open) {
        parts.push(pl([v(0, 0, 0), v(W, 0, 0), v(W, 0, H), v(0, 0, H)], 'mk-inner'));
        parts.push(pl([v(0, 0, 0), v(0, D, 0), v(0, D, H), v(0, 0, H)], 'mk-inner'));
        if (m.handles) parts.push(handle(v, W, 0, H, m));
      }
      parts.push(pl([v(0, D, 0), v(W, D, 0), v(W, D, H), v(0, D, H)], 'mk-face'));
      parts.push(pl([v(W, 0, 0), v(W, D, 0), v(W, D, H), v(W, 0, H)], 'mk-side'));
      if (m.roll) parts.push(ln([v(0, D, H - m.roll), v(W, D, H - m.roll), v(W, 0, H - m.roll)], 'mk-roll'));
      if (m.open) {
        parts.push(pl(top, 'mk-rim'));
        if (m.handles) parts.push(handle(v, W, D, H, m));
      } else {
        parts.push(pl(top, 'mk-top'));
        if (m.zip) parts.push(ln([v(0, D / 2, H), v(W, D / 2, H)], 'mk-zip'));
      }
      all = [v(0, 0, 0), v(W, D, 0), v(0, D, 0), v(W, 0, 0), ...top];
      if (m.handles) all.push(v(W / 2, D, H + Math.max(0, (m.handleLength - m.handleSpacing) / 2)));
    }
    const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0;
    const pad = Math.max(w, h) * 0.08;
    return `<svg class="mockup" xmlns="http://www.w3.org/2000/svg" viewBox="${x0 - pad} ${y0 - pad} ${w + 2 * pad} ${h + 2 * pad}">${parts.join('')}</svg>`;
  }

  function handle(v, W, y, H, m) {
    const s = m.handleSpacing, drop = Math.max(10, (m.handleLength - s) / 2);
    const a = v(W / 2 - s / 2, y, H), b = v(W / 2 + s / 2, y, H), top = v(W / 2, y, H + drop * 1.3);
    return `<path class="mk-handle" d="M${a.x},${a.y} Q${top.x},${top.y} ${b.x},${b.y}"/>`;
  }

  return { prims, toSVG, patternView, fabricView, mockupView };
})();
