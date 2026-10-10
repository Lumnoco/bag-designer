// Builds the printable PDF: cover/spec pages + 1:1 tiled pattern pages.
window.BD = window.BD || {};

BD.pdfExport = function (res, st) {
  const [PW, PH] = st.paper === 'a4' ? [210, 297] : [215.9, 279.4];
  const M = 10, pw = PW - 2 * M, ph = PH - 2 * M;
  const unit = st.units, denom = st.denom;
  const f = (mm) => BD.units.fmt(mm, unit, { denom });
  const fl = (mm) => BD.units.fmtLong(mm, unit, denom);
  const doc = BD.PDFWriter();
  const labels = res.fabrics ? Object.fromEntries(Object.entries(res.fabrics).map(([k, v]) => [k, v.label])) : null;

  const STY = {
    cut: { w: 0.35, c: [0, 0, 0] }, notch: { w: 0.35, c: [0, 0, 0] },
    seam: { w: 0.2, d: [2, 1.2], c: [0.4, 0.4, 0.4] },
    fold: { w: 0.25, d: [4, 1, 1, 1], c: [0.1, 0.3, 0.75] },
    place: { w: 0.25, d: [1, 1], c: [0.8, 0.25, 0.1] },
    grain: { w: 0.25, c: [0.25, 0.25, 0.25] },
    foldedge: { w: 0.5, d: [6, 2, 1, 2], c: [0.1, 0.3, 0.75] }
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

  // ---- Cover / spec pages (simple text flow) ----
  let pg, y;
  const newPage = () => { pg = doc.addPage(PW, PH); y = M + 4; };
  const need = (h) => { if (y + h > PH - M) newPage(); };
  const line = (s, size, o) => { size = size || 3.2; need(size * 1.6); pg.fill(0.1, 0.1, 0.1).text((o && o.x) || M, y, s, size, o); y += size * 1.55; };
  const clip = (s, width, size) => { const max = Math.floor(width / (size * 0.52)); s = String(s); return s.length > max ? s.slice(0, max - 2) + '..' : s; };
  const table = (cols, rows, size) => {
    size = size || 2.9;
    need(size * 4);
    let x = M;
    cols.forEach((c) => { pg.fill(0.1, 0.1, 0.1).text(x, y, c.h, size, { bold: true }); x += c.w; });
    y += size * 0.6;
    pg.width(0.2).dash([]).stroke(0.5, 0.5, 0.5).poly([{ x: M, y }, { x: PW - M, y }]);
    y += size * 1.4;
    rows.forEach((r) => {
      need(size * 1.6);
      let xx = M;
      r.forEach((cell, i) => { pg.fill(0.15, 0.15, 0.15).text(xx, y, clip(cell, cols[i].w - 2, size), size); xx += cols[i].w; });
      y += size * 1.5;
    });
    y += size;
  };

  newPage();
  line(st.name || 'Bag pattern', 7, { bold: true });
  if (st.category === 'apparel') {
    const ga = { jersey: 'Cycling jersey', vest: 'Vest / gilet', thermal: 'Thermal jersey / jacket' }[st.ap.garment] || 'Top';
    const prof = st.ap.profile || {};
    line(`${ga} - ${prof.name || (prof.block === 'womens' ? "Women's" : "Men's")} - seam allowance ${f(st.ap.sa)} - ${new Date().toLocaleDateString()}`, 3.2);
  } else {
    const styleLabel = { pouch: 'Zippered box pouch', tote: 'Tote', rolltop: st.closure === 'drawcord' ? 'Stuff sack' : 'Roll-top bag' }[st.style];
    line(`${styleLabel} - seam allowance ${f(st.sa)} - ${st.seamFinish} seams - ${new Date().toLocaleDateString()}`, 3.2);
  }
  y += 2;
  line('Print pattern pages at 100% / "Actual size". Check the test squares:', 3.2, { bold: true });
  const sq = (x, s, label) => { pg.width(0.3).dash([]).stroke(0, 0, 0).rect(x, y, s, s); pg.fill(0.1, 0.1, 0.1).text(x + s / 2, y + s / 2 + 1, label, 2.8, { anchor: 'middle' }); };
  sq(M, 25.4, '1 inch'); sq(M + 35, 50, '5 cm');
  y += 56;

  line('Specifications', 4.2, { bold: true });
  res.specs.forEach(([k, v]) => line(`${k}: ${v}`, 3));
  if (res.warnings.length) { y += 2; line('Warnings', 4.2, { bold: true }); res.warnings.forEach((w) => line('! ' + w, 3)); }
  y += 3;
  line('Cut list', 4.2, { bold: true });
  table([{ h: 'Piece', w: 72 }, { h: 'Qty', w: 12 }, { h: 'Material', w: 20 }, { h: 'Cut size (W x H)', w: 40 }, { h: 'Finished', w: pw - 144 }],
    res.pieces.map((pc) => [pc.name, pc.pair ? `${pc.qty / 2} pr` : pc.qty, (labels && labels[pc.material]) || pc.material, pc.isRect ? `${f(pc.w)} x ${f(pc.h)}` : `${f(pc.w)} x ${f(pc.h)} (shaped)`, `${f(pc.finW)} x ${f(pc.finH)}`]));
  line('Hardware & notions', 4.2, { bold: true });
  table([{ h: 'Item', w: 70 }, { h: 'Qty', w: 12 }, { h: 'Cut length', w: 36 }, { h: 'Note', w: pw - 118 }],
    res.hardware.map((h) => [h.item, h.qty, h.length ? fl(h.length) : '', h.note || '']));
  line('Seams', 4.2, { bold: true });
  table([{ h: 'Seam', w: 90 }, { h: 'Count', w: 16 }, { h: 'Length', w: 36 }, { h: 'Finish', w: pw - 142 }],
    res.seams.map((s) => [s.name, s.count, f(s.length), s.bound ? 'bound' : '']));
  line('Fabric', 4.2, { bold: true });
  for (const k in res.layouts) {
    const L = res.layouts[k];
    line(`${L.label || k}: ${BD.units.fmtYardage(L.buy, unit)} of ${f(L.width)} wide (layout uses ${f(L.length)} + ${st.waste}%)`, 3);
  }

  // ---- Pattern tiles ----
  const printable = res.pieces.filter((pc) => pc.primary !== false && (st.printRects || !pc.isRect));
  if (!printable.length) {
    y += 3; line('All pieces are plain rectangles - cut directly from the list above.', 3.2, { bold: true });
    return doc.build();
  }
  const INSET = 4;
  const groups = BD.layout.pages(printable, pw, ph, INSET);
  const total = groups.reduce((t, g) => t + (g.type === 'sheet' ? 1 : g.n), 0);
  const tileName = (r, c) => String.fromCharCode(65 + r) + (c + 1);
  const drawPlaced = (p, pl, ox, oy) => {
    const pc = pl.ref;
    const tf = pl.rot ? (q) => ({ x: ox + q.y, y: oy + pc.w - q.x }) : (q) => ({ x: ox + q.x, y: oy + q.y });
    drawPrims(p, BD.render.prims(pc, unit, denom, labels), tf, pl.rot ? 90 : 0);
  };
  const frame = (p, label, k) => {
    p.width(0.15).dash([]).stroke(0.6, 0.6, 0.6).rect(M, M, pw, ph);
    p.fill(0.1, 0.1, 0.1).text(M, M - 4, label, 4, { bold: true });
    p.fill(0.4, 0.4, 0.4).text(PW - M, M - 4, `${st.name || 'Bag'} - sheet ${k}/${total} - print at 100%`, 2.6, { anchor: 'end' });
  };

  // Sheet plan on the cover
  need(20);
  y += 3; line(`Pattern sheets (${total})`, 4.2, { bold: true });
  let k = 0;
  groups.forEach((g) => {
    if (g.type === 'sheet') {
      k++;
      line(`Sheet ${k}: ${g.placed.map((pl) => pl.ref.name).join(', ')}`, 3);
    } else {
      const k0 = k + 1; k += g.n;
      const cw = Math.min(14, 60 / g.cols), chh = cw * ph / pw;
      need(g.rows * chh + 10);
      line(`Sheets ${k0}-${k}: ${g.ref.name} - ${g.cols} across x ${g.rows} down. Trim the grey border where sheets join, butt edges, match diamonds.`, 3);
      for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
        pg.width(0.2).dash([]).stroke(0.6, 0.6, 0.6).rect(M + 4 + c * cw, y + r * chh, cw, chh);
        pg.fill(0.45, 0.45, 0.45).text(M + 5 + c * cw, y + r * chh + 3, tileName(r, c), 2.2);
      }
      y += g.rows * chh + 4;
    }
  });

  k = 0;
  for (const g of groups) {
    if (g.type === 'sheet') {
      k++;
      const p = doc.addPage(PW, PH);
      p.save().clip(M, M, pw, ph);
      g.placed.forEach((pl) => drawPlaced(p, pl, M + INSET + pl.x, M + INSET + pl.y));
      p.restore();
      frame(p, `Sheet ${k}`, k);
      continue;
    }
    const x0 = (g.cols * pw - g.w) / 2, y0 = (g.rows * ph - g.h) / 2;
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
      k++;
      const p = doc.addPage(PW, PH);
      p.save().clip(M, M, pw, ph);
      drawPlaced(p, g, M - c * pw + x0, M - r * ph + y0);
      p.restore();
      frame(p, `${g.ref.name}  ${tileName(r, c)}`, k);
      // Half-diamonds on shared edges; neighbours complete the diamond.
      const d = 5, mx = M + pw / 2, my = M + ph / 2;
      const half = (pts, label, lx, ly) => { p.fill(0.75, 0.75, 0.75).poly(pts, true, 'fill'); p.fill(0.3, 0.3, 0.3).text(lx, ly, label, 2.6, { anchor: 'middle' }); };
      if (c < g.cols - 1) half([{ x: M + pw, y: my - d }, { x: M + pw - d, y: my }, { x: M + pw, y: my + d }], tileName(r, c + 1), M + pw - d - 4, my + 1);
      if (c > 0) half([{ x: M, y: my - d }, { x: M + d, y: my }, { x: M, y: my + d }], tileName(r, c - 1), M + d + 4, my + 1);
      if (r < g.rows - 1) half([{ x: mx - d, y: M + ph }, { x: mx, y: M + ph - d }, { x: mx + d, y: M + ph }], tileName(r + 1, c), mx, M + ph - d - 2);
      if (r > 0) half([{ x: mx - d, y: M }, { x: mx, y: M + d }, { x: mx + d, y: M }], tileName(r - 1, c), mx, M + d + 4);
    }
  }
  return doc.build();
};
