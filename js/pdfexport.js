// Printable PDFs.
//   BD.pdfExport(res, st)  pattern. Letter / A4: cover (test squares, specs,
//                          cut list, sheet plan) + 1:1 tiled sheets. A0 and
//                          plotter rolls: pattern pages only.
//   BD.pdfSpec(res, st)    spec sheet on Letter / A4: flats, measurements,
//                          fit, specs, seam checks, cut list, notions, overview,
//                          and for bags the sewing steps (BD.sewing).
window.BD = window.BD || {};

(function () {
  const PAPERS = {
    letter: { w: 215.9, h: 279.4, name: 'US Letter' },
    a4: { w: 210, h: 297, name: 'A4' },
    a0: { w: 841, h: 1189, name: 'A0', large: true },
    roll36: { w: 914.4, h: 0, name: '36" plotter roll', large: true, roll: true },
    roll24: { w: 609.6, h: 0, name: '24" plotter roll', large: true, roll: true }
  };
  const MAX_PAGE = 5000;           // PDF pages top out at 200 in (5080 mm)
  const M = 10, INSET = 4;

  const STY = {
    cut: { w: 0.35, c: [0, 0, 0] }, notch: { w: 0.35, c: [0, 0, 0] },
    seam: { w: 0.2, d: [2, 1.2], c: [0.4, 0.4, 0.4] },
    fold: { w: 0.25, d: [4, 1, 1, 1], c: [0.1, 0.3, 0.75] },
    place: { w: 0.25, d: [1, 1], c: [0.8, 0.25, 0.1] },
    grain: { w: 0.25, c: [0.25, 0.25, 0.25] },
    foldedge: { w: 0.5, d: [6, 2, 1, 2], c: [0.1, 0.3, 0.75] },
    drill: { w: 0.25, c: [0.8, 0.25, 0.1] },
    snip: { w: 0.5, c: [0.8, 0.25, 0.1] },
    guide: { w: 0.4, c: [0.8, 0.25, 0.1] }
  };

  function drawPrims(pg, list, tf, angle) {
    for (const q of list) {
      if (q.t === 'poly') {
        const s = STY[q.cls.split(' ')[0]] || STY.cut;
        pg.width(s.w).dash(s.d || []).stroke(...s.c).poly(q.pts.map(tf), q.closed);
      } else {
        const p = tf({ x: q.x, y: q.y });
        pg.fill(0.1, 0.1, 0.1).text(p.x, p.y, q.s, q.size, { anchor: q.anchor, bold: q.bold, angle: angle - (q.angle || 0) });
      }
    }
  }

  const paperOf = (st) => PAPERS[st.paper] || PAPERS.letter;
  const smallPaper = (st) => (paperOf(st).large ? (st.units === 'mm' ? PAPERS.a4 : PAPERS.letter) : paperOf(st));
  function fmts(res, st) {
    const unit = st.units, denom = st.denom;
    return {
      unit, denom,
      f: (mm) => BD.units.fmt(mm, unit, { denom }),
      fl: (mm) => BD.units.fmtLong(mm, unit, denom),
      labels: res.fabrics ? Object.fromEntries(Object.entries(res.fabrics).map(([k, v]) => [k, v.label])) : null
    };
  }
  const subtitle = (st, f) => {
    if (st.category === 'apparel') {
      const ga = { jersey: 'Cycling jersey', vest: 'Vest / gilet', thermal: 'Thermal jersey / jacket' }[st.ap.garment] || 'Top';
      const prof = st.ap.profile || {};
      return `${ga} - ${prof.name || (prof.block === 'womens' ? "Women's" : "Men's")} - seam allowance ${f(st.ap.sa)} - ${new Date().toLocaleDateString()}`;
    }
    const styleLabel = { pouch: 'Zippered box pouch', tote: 'Tote', sling: 'Sling bag', hippack: 'Hip / waist pack', rolltop: st.closure === 'drawcord' ? 'Stuff sack' : BD.designs.rolltop.backpack(st) ? 'Roll-top backpack' : 'Roll-top bag' }[st.style];
    return `${styleLabel} - seam allowance ${f(st.sa)} - ${st.seamFinish} seams - ${new Date().toLocaleDateString()}`;
  };

  // ---- Text flow for cover / spec pages ----
  function flow(doc, PW, PH) {
    const pw = PW - 2 * M;
    const w = { pg: null, y: 0, pw, PW, PH };
    w.newPage = () => { w.pg = doc.addPage(PW, PH); w.y = M + 4; };
    w.need = (h) => { if (w.y + h > PH - M) w.newPage(); };
    w.line = (s, size, o) => { size = size || 3.2; w.need(size * 1.6); w.pg.fill(0.1, 0.1, 0.1).text((o && o.x) || M, w.y, s, size, o); w.y += size * 1.55; };
    w.head = (s) => { w.need(14); w.line(s, 4.2, { bold: true }); };
    const clip = (s, width, size) => { const max = Math.floor(width / (size * 0.52)); s = String(s); return s.length > max ? s.slice(0, max - 2) + '..' : s; };
    w.wrap = (s, size, x, o2) => {
      const max = Math.max(20, Math.floor((PW - M - x) / (size * (o2 && o2.bold ? 0.56 : 0.52))));
      let line = '';
      String(s).split(/\s+/).forEach((word) => {
        if (line && (line + ' ' + word).length > max) { w.line(line, size, Object.assign({ x }, o2)); line = word; } else line = line ? line + ' ' + word : word;
      });
      if (line) w.line(line, size, Object.assign({ x }, o2));
    };
    w.table = (cols, rows, size) => {
      size = size || 2.9;
      w.need(size * 4);
      let x = M;
      cols.forEach((c) => { w.pg.fill(0.1, 0.1, 0.1).text(x, w.y, c.h, size, { bold: true }); x += c.w; });
      w.y += size * 0.6;
      w.pg.width(0.2).dash([]).stroke(0.5, 0.5, 0.5).poly([{ x: M, y: w.y }, { x: PW - M, y: w.y }]);
      w.y += size * 1.4;
      rows.forEach((r) => {
        w.need(size * 1.6);
        let xx = M;
        r.forEach((cell, i) => { w.pg.fill(0.15, 0.15, 0.15).text(xx, w.y, clip(cell, cols[i].w - 2, size), size); xx += cols[i].w; });
        w.y += size * 1.5;
      });
      w.y += size;
    };
    w.squares = () => {
      const sq = (x, s, label) => { w.pg.width(0.3).dash([]).stroke(0, 0, 0).rect(x, w.y, s, s); w.pg.fill(0.1, 0.1, 0.1).text(x + s / 2, w.y + s / 2 + 1, label, 2.8, { anchor: 'middle' }); };
      sq(M, 25.4, '1 inch'); sq(M + 35, 50, '5 cm');
      w.y += 56;
    };
    return w;
  }

  // Specs, warnings, cut list, notions, seams and fabric.
  function summary(w, res, st, c) {
    const { f, fl, labels } = c, pw = w.pw;
    w.head('Specifications');
    res.specs.forEach(([k, v]) => w.line(`${k}: ${v}`, 3));
    if (res.warnings.length) { w.y += 2; w.head('Warnings'); res.warnings.forEach((x) => w.line('! ' + x, 3)); }
    w.y += 3;
    w.head('Cut list');
    w.table([{ h: 'Piece', w: 72 }, { h: 'Qty', w: 12 }, { h: 'Material', w: 20 }, { h: 'Cut size (W x H)', w: 40 }, { h: 'Finished', w: pw - 144 }],
      res.pieces.map((pc) => [pc.name, pc.pair ? `${pc.qty / 2} pr` : pc.qty, (labels && labels[pc.material]) || pc.material, pc.isRect ? `${f(pc.w)} x ${f(pc.h)}` : `${f(pc.w)} x ${f(pc.h)} (shaped)`, `${f(pc.finW)} x ${f(pc.finH)}`]));
    w.head('Hardware & notions');
    w.table([{ h: 'Item', w: 70 }, { h: 'Qty', w: 12 }, { h: 'Cut length', w: 36 }, { h: 'Note', w: pw - 118 }],
      res.hardware.map((h) => [h.item, h.qty, h.length ? fl(h.length) : '', h.note || '']));
    w.head('Seams');
    w.table([{ h: 'Seam', w: 90 }, { h: 'Count', w: 16 }, { h: 'Length', w: 36 }, { h: 'Finish', w: pw - 142 }],
      res.seams.map((s) => [s.name, s.count, f(s.length), s.bound ? 'bound' : '']));
    w.head('Fabric');
    for (const k in res.layouts) {
      const L = res.layouts[k];
      const fab = (res.fabrics || {})[k];
      w.line(`${L.label || k}${fab && fab.name ? ` (${fab.name})` : ''}: ${BD.units.fmtYardage(L.buy, c.unit)} of ${f(L.width)} wide (layout uses ${f(L.length)} + ${st.waste}%)`, 3);
    }
  }

  // ---- Pattern pages ----
  // Sheet plan: which printable pieces go on which page of `paper`.
  function planPages(res, st, paper) {
    const MT = paper.large ? 22 : M;                              // title band on large formats
    const maxH = paper.roll ? Math.min(MAX_PAGE, st.rollLength > 0 ? st.rollLength : MAX_PAGE) : paper.h;
    const pw = paper.w - 2 * M, ph = maxH - MT - M;
    const printable = BD.output.pieces(res, st, (pc) => st.printRects || !pc.isRect).concat(BD.output.guides(res, st));
    const groups = printable.length ? BD.layout.pages(printable, pw, ph, INSET) : [];
    const total = groups.reduce((t, g) => t + (g.type === 'sheet' ? 1 : g.n), 0);
    return { paper, groups, total, printable, pw, ph, MT };
  }

  function drawPages(doc, plan, st, c) {
    const { paper, groups, total, pw, ph, MT } = plan;
    const large = !!paper.large, PW = paper.w;
    const tileName = (r, cc) => String.fromCharCode(65 + r) + (cc + 1);
    const drawPlaced = (p, pl, ox, oy) => {
      const pc = pl.ref;
      const tf = pl.rot ? (q) => ({ x: ox + q.y, y: oy + pc.w - q.x }) : (q) => ({ x: ox + q.x, y: oy + q.y });
      drawPrims(p, BD.render.prims(pc, c.unit, c.denom, c.labels), tf, pl.rot ? 90 : 0);
    };
    const frame = (p, label, k, h) => {
      p.width(0.15).dash([]).stroke(0.6, 0.6, 0.6).rect(M, MT, pw, h);
      if (!large) {
        p.fill(0.1, 0.1, 0.1).text(M, M - 4, label, 4, { bold: true });
        p.fill(0.4, 0.4, 0.4).text(PW - M, M - 4, `${st.name || 'Bag'} - sheet ${k}/${total} - print at 100%`, 2.6, { anchor: 'end' });
        return;
      }
      // Large format: title, page count and scale bars in the top band.
      p.fill(0.1, 0.1, 0.1).text(M, M + 3, `${st.name || 'Pattern'} - ${label}`, 6, { bold: true });
      p.fill(0.35, 0.35, 0.35).text(M, M + 9, `Sheet ${k} of ${total} - ${paper.name} - print at 100% / actual size, no scaling. Check the scale bars.`, 3.2);
      const bar = (x, y, L, ticks, lab) => {
        p.width(0.35).dash([]).stroke(0, 0, 0).poly([{ x, y }, { x: x + L, y }]);
        for (let i = 0; i <= ticks; i++) p.poly([{ x: x + L * i / ticks, y: y - (i % ticks ? 1.5 : 3) }, { x: x + L * i / ticks, y }]);
        p.fill(0.1, 0.1, 0.1).text(x + L + 2, y + 1, lab, 3);
      };
      bar(PW - M - 130, M + 3, 100, 10, '10 cm');
      bar(PW - M - 130, M + 10, 4 * 25.4, 4, '4 in');
    };
    let k = 0;
    for (const g of groups) {
      if (g.type === 'sheet') {
        k++;
        const used = Math.max(...g.placed.map((pl) => pl.y + pl.h)) + 2 * INSET;
        const h = paper.roll ? Math.min(ph, used) : ph;
        const p = doc.addPage(PW, paper.roll ? MT + h + M : paper.h);
        p.save().clip(M, MT, pw, h);
        g.placed.forEach((pl) => drawPlaced(p, pl, M + INSET + pl.x, MT + INSET + pl.y));
        p.restore();
        frame(p, `Sheet ${k}`, k, h);
        continue;
      }
      const h = paper.roll ? Math.min(ph, g.h + 2 * INSET) : ph;
      const x0 = (g.cols * pw - g.w) / 2, y0 = (g.rows * h - g.h) / 2;
      for (let r = 0; r < g.rows; r++) for (let cc = 0; cc < g.cols; cc++) {
        k++;
        const p = doc.addPage(PW, paper.roll ? MT + h + M : paper.h);
        p.save().clip(M, MT, pw, h);
        drawPlaced(p, g, M - cc * pw + x0, MT - r * h + y0);
        p.restore();
        frame(p, `${g.ref.name}  ${tileName(r, cc)}`, k, h);
        // Half-diamonds on shared edges; neighbours complete the diamond.
        const d = 5, mx = M + pw / 2, my = MT + h / 2;
        const half = (pts, label, lx, ly) => { p.fill(0.75, 0.75, 0.75).poly(pts, true, 'fill'); p.fill(0.3, 0.3, 0.3).text(lx, ly, label, 2.6, { anchor: 'middle' }); };
        if (cc < g.cols - 1) half([{ x: M + pw, y: my - d }, { x: M + pw - d, y: my }, { x: M + pw, y: my + d }], tileName(r, cc + 1), M + pw - d - 4, my + 1);
        if (cc > 0) half([{ x: M, y: my - d }, { x: M + d, y: my }, { x: M, y: my + d }], tileName(r, cc - 1), M + d + 4, my + 1);
        if (r < g.rows - 1) half([{ x: mx - d, y: MT + h }, { x: mx, y: MT + h - d }, { x: mx + d, y: MT + h }], tileName(r + 1, cc), mx, MT + h - d - 2);
        if (r > 0) half([{ x: mx - d, y: MT }, { x: mx, y: MT + d }, { x: mx + d, y: MT }], tileName(r - 1, cc), mx, MT + d + 4);
      }
    }
  }

  // Sheet plan text (+ tile maps) on the cover.
  function sheetPlan(w, plan) {
    w.need(20);
    w.y += 3; w.head(`Pattern sheets (${plan.total})`);
    const tileName = (r, c) => String.fromCharCode(65 + r) + (c + 1);
    let k = 0;
    plan.groups.forEach((g) => {
      if (g.type === 'sheet') { k++; w.line(`Sheet ${k}: ${g.placed.map((pl) => pl.ref.name).join(', ')}`, 3); return; }
      const k0 = k + 1; k += g.n;
      const cw = Math.min(14, 60 / g.cols), chh = cw * plan.ph / plan.pw;
      w.need(g.rows * chh + 10);
      w.line(`Sheets ${k0}-${k}: ${g.ref.name} - ${g.cols} across x ${g.rows} down. Trim the grey border where sheets join, butt edges, match diamonds.`, 3);
      for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
        w.pg.width(0.2).dash([]).stroke(0.6, 0.6, 0.6).rect(M + 4 + c * cw, w.y + r * chh, cw, chh);
        w.pg.fill(0.45, 0.45, 0.45).text(M + 5 + c * cw, w.y + r * chh + 3, tileName(r, c), 2.2);
      }
      w.y += g.rows * chh + 4;
    });
  }

  BD.pdfExport = function (res, st) {
    const paper = paperOf(st);
    const c = fmts(res, st);
    const doc = BD.PDFWriter();
    const plan = planPages(res, st, paper);
    if (paper.large) {
      // Pattern only; the spec sheet is its own Letter / A4 export.
      if (!plan.total) { const w = flow(doc, smallPaper(st).w, smallPaper(st).h); w.newPage(); w.line('All pieces are plain rectangles - cut them from the spec sheet cut list.', 3.2, { bold: true }); }
      drawPages(doc, plan, st, c);
      return doc.build();
    }
    const w = flow(doc, paper.w, paper.h);
    w.newPage();
    w.line(st.name || 'Bag pattern', 7, { bold: true });
    w.line(subtitle(st, c.f), 3.2);
    w.y += 2;
    w.line('Print pattern pages at 100% / "Actual size". Check the test squares:', 3.2, { bold: true });
    w.squares();
    summary(w, res, st, c);
    if (!plan.total) { w.y += 3; w.line('All pieces are plain rectangles - cut directly from the list above.', 3.2, { bold: true }); return doc.build(); }
    sheetPlan(w, plan);
    drawPages(doc, plan, st, c);
    return doc.build();
  };

  // ---- Spec sheet ----
  const FLAT_FILL = { knit: [0.84, 0.92, 0.91], mesh: [0.93, 0.96, 0.95], woven: [0.72, 0.84, 0.82], 'non-stretch': [0.72, 0.84, 0.82], 'high-loft': [0.97, 0.91, 0.81] };
  function drawFlats(w, mock) {
    const P = BD.flats.prims(mock), b = P.box;
    const boxW = w.pw, boxH = 78;
    const s = Math.min(boxW / b.w, boxH / b.h);
    const ox = M + (boxW - b.w * s) / 2 - b.x * s, oy = w.y - b.y * s;
    const tf = (q) => ({ x: ox + q.x * s, y: oy + q.y * s });
    const pg = w.pg;
    P.items.forEach((q) => {
      const pts = q.pts.map(tf);
      const kind = (q.cls.match(/fl-(knit|mesh|woven|non-stretch|high-loft)/) || [])[1];
      if (/fl-fill|fl-collar/.test(q.cls) && kind) {
        pg.fill(...FLAT_FILL[kind]).width(/fl-collar/.test(q.cls) ? 0.3 : 0.01).dash([]).stroke(0.2, 0.35, 0.33).poly(pts, true, /fl-collar/.test(q.cls) ? 'both' : 'fill');
      } else if (q.cls === 'fl-line') pg.width(0.35).dash([]).stroke(0.12, 0.25, 0.24).poly(pts, false);
      else if (q.cls === 'fl-seam') pg.width(0.25).dash([1.2, 0.8]).stroke(0.12, 0.25, 0.24).poly(pts, false);
      else if (q.cls === 'fl-zip') pg.width(0.6).dash([1, 0.7]).stroke(0.1, 0.1, 0.1).poly(pts, false);
      else if (q.cls === 'fl-vent') {
        // Dot pattern over high-permeability panels.
        const bb = BD.geom.bbox(pts), step = 2.2;
        pg.fill(0.25, 0.4, 0.38);
        for (let y = bb.y + step / 2; y < bb.y + bb.h; y += step) for (let x = bb.x + step / 2; x < bb.x + bb.w; x += step) {
          let inside = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
            const a = pts[i], bq = pts[j];
            if ((a.y > y) !== (bq.y > y) && x < (bq.x - a.x) * (y - a.y) / (bq.y - a.y) + a.x) inside = !inside;
          }
          if (inside) pg.rect(x - 0.2, y - 0.2, 0.4, 0.4, 'fill');
        }
      }
    });
    P.labels.forEach((l) => { const p = tf(l); pg.fill(0.35, 0.35, 0.35).text(p.x, p.y, l.s, 2.8, { anchor: 'middle', bold: true }); });
    w.y += b.h * s + 4;
    w.line('Fill: pale = knit, deeper = woven / non-stretch, tan = high-loft; dots = high air permeability (venting).', 2.6);
    w.y += 3;
  }

  function drawOverview(w, res, st, c) {
    // Shaped pieces, and plain ones that carry drill marks.
    const pcs = BD.output.pieces(res, st, (pc) => !pc.isRect || pc.marks.some((m) => m.type === 'drill'));
    if (!pcs.length) return;
    const items = pcs.map((pc) => ({ w: pc.w, h: pc.h, ref: pc }));
    const maxW = Math.max(...pcs.map((p) => p.w)), sumW = pcs.reduce((t, p) => t + p.w + 20, 0);
    // Pick the packing width that draws the pieces largest in the box.
    const boxH = 110;
    let best = null;
    for (let i = 0; i <= 10; i++) {
      const packed = BD.layout.pack(items, maxW + (Math.max(sumW, maxW) - maxW) * i / 10, 20, false);
      const usedW = Math.max(...packed.placed.map((pl) => pl.x + pl.w));
      const s = Math.min(w.pw / usedW, boxH / packed.length);
      if (!best || s > best.s) best = { packed, s };
    }
    const { packed, s } = best;
    w.need(packed.length * s + 14);
    w.head(`Pattern pieces (overview, about 1:${Math.round(1 / s)})`);
    const ox = M, oy = w.y;
    packed.placed.forEach((pl) => {
      const pc = pl.ref, tf = (q) => ({ x: ox + (pl.x + q.x) * s, y: oy + (pl.y + q.y) * s });
      w.pg.width(0.25).dash([]).stroke(0, 0, 0).poly(pc.cut.map(tf), true);
      w.pg.width(0.15).dash([1, 0.6]).stroke(0.45, 0.45, 0.45).poly(pc.finished.map(tf), true);
      const name = pc.name.replace(/ — .*/, '').replace(/ \((short|long)\)/, '');
      const size = Math.max(1.6, Math.min(2.6, (pc.finW * s * 0.9) / (name.length * 0.52)));
      const ctr = tf({ x: pc.w / 2, y: pc.h / 2 });
      w.pg.fill(0.1, 0.1, 0.1).text(ctr.x, ctr.y, name, size, { anchor: 'middle' });
      // Drill marks as dots (the rings would be a speck at this scale).
      const dot = Math.max(0.5, 1.5 * s);
      pc.marks.filter((m) => m.type === 'drill').forEach((m) => { const q = tf(m); w.pg.fill(0.8, 0.25, 0.1).rect(q.x - dot / 2, q.y - dot / 2, dot, dot, 'fill'); });
    });
    w.y += packed.length * s + 6;
  }

  // How to sew it (KEV-393): BD.sewing's steps on their own pages, wrapped to the width.
  function sewSteps(w, res) {
    const o = BD.sewing && BD.sewing.steps(res);
    if (!o || o.error || !o.steps.length) return;
    const wrap = w.wrap;
    w.newPage();
    w.head('How to sew it');
    w.line('Follow the steps in order. Each says what to join, which notches to match and how to finish it.', 3);
    o.phases.forEach((ph) => {
      w.y += 2;
      w.need(20);
      w.line(ph.title, 3.8, { bold: true });
      ph.steps.forEach((n) => {
        const s = o.steps[n - 1];
        w.need(14);
        wrap(`${s.n}. ${s.title}`, 3.1, M, { bold: true });
        [['Join', s.join], ['Notches', s.notches], ['Finish', s.finish]].filter((x) => x[1]).forEach(([k, v]) => wrap(`${k}: ${v}`, 2.8, M + 5));
        s.tips.forEach((t) => wrap(`- ${t}`, 2.8, M + 5));
        w.y += 1.5;
      });
    });
  }

  // The maker's own build notes (KEV-392) for this design, if any: what worked, what to change.
  function buildNotes(w, st) {
    const n = BD.store && BD.store.buildNotes ? BD.store.buildNotes(st) : null;
    if (!n) return;
    w.y += 3; w.need(24);
    w.head('Build notes');
    [['What worked', n.worked], ['What to change next time', n.change]].filter((x) => x[1]).forEach(([k, v]) => {
      w.need(12); w.line(k, 3.1, { bold: true });
      v.split(/\n+/).forEach((para) => w.wrap(para, 2.9, M + 3));
      w.y += 1.5;
    });
  }

  BD.pdfSpec = function (res, st) {
    const paper = smallPaper(st);
    const c = fmts(res, st), f = c.f;
    const doc = BD.PDFWriter();
    const w = flow(doc, paper.w, paper.h);
    w.newPage();
    w.line(`${st.name || 'Design'} - spec sheet`, 7, { bold: true });
    w.line(subtitle(st, f), 3.2);
    w.y += 3;
    const apparel = st.category === 'apparel';
    if (apparel && res.mockup && res.mockup.type === 'flat') drawFlats(w, res.mockup);
    if (apparel) {
      const A = BD.apparel, prof = st.ap.profile, R = A.measure.resolve(prof);
      w.head(`Body measurements - ${prof.name || (prof.block === 'womens' ? "Women's block" : "Men's block")}`);
      const rows = A.measure.fields(prof.block).map(([key, label, , , , kind]) => {
        const auto = !(prof.m[key] > 0);
        return [label, kind === 'deg' ? `${(+R[key]).toFixed(0)} deg` : f(R[key]), auto ? 'derived' : ''];
      });
      const half = Math.ceil(rows.length / 2), cw = w.pw / 2;
      const cols = [{ h: 'Measurement', w: cw * 0.55 }, { h: 'Body', w: cw * 0.3 }, { h: '', w: cw * 0.15 }];
      w.table(cols.concat(cols), rows.slice(0, half).map((r, i) => r.concat(rows[half + i] || ['', '', ''])), 2.8);
      const pre = A.fit.preset(st.ap);
      w.head(`Fit - ${pre.name}`);
      w.table([{ h: 'Zone', w: 40 }, { h: 'Knit ease (at 40% stretch)', w: 55 }, { h: 'Woven / non-stretch ease', w: 55 }, { h: '', w: w.pw - 150 }],
        [['chest', 'Chest'], ['waist', 'Waist'], ['hip', 'Hem / hip'], ['biceps', 'Biceps'], ['wrist', 'Wrist']].map(([z, l]) => [l, `${pre.ease[z] >= 0 ? '+' : ''}${(+pre.ease[z]).toFixed(1)}%`, `+${f(pre.woven[z])}`, '']), 2.8);
      w.line(`Layering ${f(pre.layering || 0)} - knit length ${pre.length >= 0 ? '+' : ''}${pre.length}% - armhole ${f(pre.armhole)} - shoulder ${f(pre.shoulder)} - cap ease ${f(pre.capEase)}${Object.keys(st.ap.handles || {}).length ? ` - ${Object.keys(st.ap.handles).length} curve edits` : ''}`, 2.8);
      w.y += 2;
    }
    if ((res.checks || []).length) {
      w.head('Seam checks');
      w.table([{ h: 'Seam', w: 70 }, { h: 'Side A', w: 30 }, { h: 'Side B', w: 30 }, { h: 'Difference', w: 40 }, { h: '', w: w.pw - 170 }],
        res.checks.map((k) => [k.name, f(k.a), f(k.b), f(k.diff) + (k.ease ? ` (target ${f(k.ease)})` : ''), k.ok ? 'ok' : 'CHECK']), 2.8);
    }
    summary(w, res, st, c);
    w.y += 3;
    drawOverview(w, res, st, c);
    if (!apparel) sewSteps(w, res);
    buildNotes(w, st);
    return doc.build();
  };

  BD.pdfPapers = PAPERS;
  BD.pdfPlan = planPages;
})();
