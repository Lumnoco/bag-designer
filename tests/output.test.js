// Phase 6: unfold / both-halves printing, large-format PDFs, spec sheet.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const G = BD.geom, A = BD.apparel;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const area = (pts) => Math.abs(G.signedArea(pts));

  function apparel(template, o) {
    const p = clone(BD.schema.DEFAULTS);
    p.category = 'apparel'; p.units = 'mm';
    p.ap.profile = A.measure.blank((o && o.block) || 'mens');
    A.applyTemplate(p.ap, template);
    Object.assign(p, (o && o.st) || {});
    Object.assign(p.ap, (o && o.ap) || {});
    BD.state = p;
    return { p, r: BD.engine.compute(p) };
  }
  function bag(style) {
    const p = Object.assign(clone(BD.schema.DEFAULTS), BD.schema.PRESETS[style], { style, units: 'in' });
    BD.state = p;
    return { p, r: BD.engine.compute(p) };
  }
  function bagWith(style, o) {
    const p = Object.assign(clone(BD.schema.DEFAULTS), BD.schema.PRESETS[style], { style, units: 'in' }, o);
    BD.state = p;
    return { p, r: BD.engine.compute(p) };
  }
  // A 100 x 60 mm piece cut on the fold along its left edge.
  function foldPiece(marks) {
    const shape = G.builder(0, 0).line(100, 0, 5).line(100, 60, 5).line(0, 60, 5).close(0, 'fold');
    return BD.parts.piece({ id: 'fp', name: 'Fold piece', shape, fold: 'fold', marks, qty: 1 });
  }
  const pdfText = async (blob) => Buffer.from(await blob.arrayBuffer()).toString('latin1');
  const boxes = (buf) => [...buf.matchAll(/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => ({ w: +m[1] * 25.4 / 72, h: +m[2] * 25.4 / 72 }));
  const ascii = (s) => s.replace(/[—–]/g, '-').replace(/[^\x20-\x7e]/g, '?').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  test('output: fold pieces open out to full, symmetric pieces', () => {
    for (const template of ['raceJersey', 'windVest', 'thermalJacket']) {
      const { p, r } = apparel(template);
      const folds = r.pieces.filter((pc) => pc.primary !== false && pc.fold);
      assert.ok(folds.length >= 2, template + ' has fold pieces');
      for (const pc of folds) {
        const u = BD.output.unfold(pc);
        const tag = `${template} ${pc.name}`;
        assert.ok(u, tag + ' unfolds');
        assert.near(area(u.finished), 2 * area(pc.finished), area(pc.finished) * 0.002, tag + ' area doubles');
        assert.near(u.finW, 2 * pc.finW, 0.5, tag + ' width doubles');
        assert.near(u.finH, pc.finH, 0.5, tag + ' height kept');
        assert.ok(!G.selfIntersects(u.finished) && !G.selfIntersects(u.cut), tag + ' clean outline');
        assert.ok(!u.fold && u.qty === pc.qty, tag + ' no fold, same qty');
        assert.ok(u.marks.some((m) => m.style === 'fold' && /centre/.test(m.label)), tag + ' centre line marked');
        assert.ok(u.notches.length >= pc.notches.length, tag + ' notches mirrored');
      }
      p.unfold = true;
      assert.ok(BD.output.pieces(r, p).every((pc) => !pc.fold), template + ': no fold pieces left');
    }
  });

  test('output: "print both halves" gives a mirrored copy of each pair', () => {
    const { p, r } = apparel('raceJersey', { ap: { sleeve: 'raglan', sidePanels: true } });
    p.pairs = 'both';
    const pairs = r.pieces.filter((pc) => pc.primary !== false && pc.pair);
    const out = BD.output.pieces(r, p);
    assert.equal(out.length, r.pieces.filter((pc) => pc.primary !== false).length + pairs.length, 'one extra per pair');
    for (const pc of pairs) {
      const [a, b] = out.filter((q) => q.halfOf === pc.id);
      assert.ok(a && b, pc.name + ' both halves');
      assert.equal(a.qty + b.qty, pc.qty, pc.name + ' qty split');
      assert.near(area(b.finished), area(a.finished), 0.01, pc.name + ' same area');
      assert.near(b.w, a.w, 0.01, pc.name + ' same width');
      // Mirror image: x reflected inside the same bounding box.
      const ax = a.finished.map((q) => q.x).sort((m, n) => m - n), bx = b.finished.map((q) => a.w - q.x - (a.w - b.w)).sort((m, n) => m - n);
      assert.near(ax[0] + ax[ax.length - 1], bx[0] + bx[bx.length - 1], 0.6, pc.name + ' mirrored');
    }
  });

  test('output: PDFs for every paper size place every printable piece once', async () => {
    const designs = [['jersey', apparel('raceJersey')], ['vest', apparel('insulatedVest', { block: 'womens' })], ['thermal', apparel('thermalJacket', { st: { unfold: true, pairs: 'both' } })], ['pouch', bag('pouch')], ['rolltop', bag('rolltop')]];
    for (const [name, { p, r }] of designs)
      for (const paper of Object.keys(BD.pdfPapers)) {
        const st = Object.assign({}, p, { paper });
        BD.state = st;
        const P = BD.pdfPapers[paper];
        const plan = BD.pdfPlan(r, st, P);
        const placed = plan.groups.flatMap((g) => (g.type === 'sheet' ? g.placed.map((pl) => pl.ref) : [g.ref]));
        assert.equal(placed.length, plan.printable.length, `${name} ${paper}: every piece placed`);
        assert.equal(new Set(placed).size, placed.length, `${name} ${paper}: no piece twice`);
        const buf = await pdfText(BD.pdfExport(r, st));
        assert.ok(buf.startsWith('%PDF-1.4') && buf.trimEnd().endsWith('%%EOF'), `${name} ${paper}: malformed`);
        const pages = boxes(buf);
        if (P.large) {
          assert.equal(pages.length, plan.total || 1, `${name} ${paper}: pattern pages only`);
          pages.forEach((b) => { assert.near(b.w, P.w, 0.1, `${name} ${paper} width`); if (!P.roll) assert.near(b.h, P.h, 0.1, `${name} ${paper} height`); else assert.ok(b.h <= 5080, `${name} ${paper} roll page too long`); });
          assert.ok(!/Cut list/.test(buf), `${name} ${paper}: no cover on large format`);
        } else assert.ok(/Cut list/.test(buf), `${name} ${paper}: cover`);
        for (const pc of plan.printable) assert.ok(buf.includes(`(${ascii(pc.name)}) Tj`), `${name} ${paper}: ${pc.name} labelled`);
      }
  });

  test('output: short roll pages tile tall pieces', async () => {
    const { p, r } = apparel('thermalJacket', { st: { paper: 'roll24', rollLength: 400, unfold: true } });
    const plan = BD.pdfPlan(r, p, BD.pdfPapers.roll24);
    assert.ok(plan.groups.some((g) => g.type === 'tiled'), 'some pieces tiled');
    const pages = boxes(await pdfText(BD.pdfExport(r, p)));
    assert.equal(pages.length, plan.total);
    pages.forEach((b) => assert.ok(b.h <= 400 + 0.1, 'page length ' + b.h.toFixed(1)));
  });

  test('output: spec sheet builds with flats, measurements and checks', async () => {
    for (const [name, { p, r }] of [['jersey', apparel('raceJersey')], ['vest', apparel('insulatedVest')], ['tote', bag('tote')]]) {
      for (const paper of ['letter', 'a0']) {
        const buf = await pdfText(BD.pdfSpec(r, Object.assign({}, p, { paper })));
        assert.ok(buf.startsWith('%PDF-1.4') && buf.trimEnd().endsWith('%%EOF'), name + ' spec');
        boxes(buf).forEach((b) => assert.ok(b.w < 220, name + ': spec sheet is Letter/A4'));
        assert.ok(/Cut list/.test(buf) && /Pattern pieces \\\(overview/.test(buf), name + ' content');
        if (name !== 'tote') assert.ok(/Body measurements/.test(buf) && /Seam checks/.test(buf) && /\(FRONT\)/.test(buf), name + ' apparel content');
      }
    }
  });

  test('marks: drill marks sit at handle ends and pocket corners, and only when switched on', () => {
    const o = { construction: 'endPanels', pockets: [{ type: 'slip', panel: 'front', w: 150, h: 100, offset: 40 }] };
    const off = bagWith('tote', o), on = bagWith('tote', Object.assign({ drillMarks: true }, o));
    const drills = (r) => r.pieces.flatMap((pc) => pc.marks.filter((m) => m.type === 'drill'));
    assert.equal(drills(off.r).length, 0, 'none by default');
    const body = on.r.pieces.find((pc) => pc.id === 'body'), dots = body.marks.filter((m) => m.type === 'drill');
    assert.equal(dots.length, 2 * 2 * 2 + 4, 'two handles at both ends, two corners each, plus four pocket corners');
    const has = (x, y) => dots.some((d) => Math.hypot(d.x - x, d.y - y) < 1e-6);
    const pk = body.marks.find((m) => m.type === 'rect' && m.label === 'Pocket 1');
    [[pk.x, pk.y], [pk.x + pk.w, pk.y], [pk.x, pk.y + pk.h], [pk.x + pk.w, pk.y + pk.h]].forEach(([x, y]) => assert.ok(has(x, y), 'pocket corner ' + x.toFixed(1) + ',' + y.toFixed(1)));
    body.marks.filter((m) => m.type === 'rect' && m.label === 'handle').forEach((h) => {
      const end = h.y < body.h / 2 ? h.y + h.h : h.y;
      assert.ok(has(h.x, end) && has(h.x + h.w, end), 'both corners of the free end of the handle');
    });
    // The draft itself is untouched: same pieces and the same marks apart from the dots.
    off.r.pieces.forEach((pc, i) => {
      const q = on.r.pieces[i];
      assert.equal(JSON.stringify([pc.cut, pc.finished, pc.notches]), JSON.stringify([q.cut, q.finished, q.notches]), pc.name + ' outline');
      assert.equal(JSON.stringify(pc.marks), JSON.stringify(q.marks.filter((m) => m.type !== 'drill')), pc.name + ' other marks');
    });
    // One drawing for screen, PDF and projector: a closed ring plus a crosshair.
    const prims = BD.render.prims(body, 'in', 16).filter((q) => q.t === 'poly' && q.cls === 'drill');
    assert.equal(prims.length, 3 * dots.length, 'ring + two cross strokes per drill mark');
    const ring = prims.find((q) => q.closed), c = ring.pts.reduce((a, q) => ({ x: a.x + q.x / ring.pts.length, y: a.y + q.y / ring.pts.length }), { x: 0, y: 0 });
    assert.ok(has(c.x, c.y), 'ring centred on a drill mark');
    assert.near(Math.hypot(ring.pts[0].x - c.x, ring.pts[0].y - c.y), 1.5, 1e-6, 'ring radius');
  });

  test('marks: drill marks reach the pattern PDF in every paper size and the spec sheet overview', async () => {
    const o = { construction: 'boxedCorners', pockets: [{ type: 'slip', panel: 'front', w: 150, h: 100, offset: 40 }] };
    const off = bagWith('tote', o), on = bagWith('tote', Object.assign({ drillMarks: true }, o));
    for (const paper of Object.keys(BD.pdfPapers)) {
      const a = await pdfText(BD.pdfExport(off.r, Object.assign({}, off.p, { paper }))), b = await pdfText(BD.pdfExport(on.r, Object.assign({}, on.p, { paper })));
      // Each drill mark is a 16-sided ring and two crosshair strokes.
      assert.ok(b.length > a.length + 4 * 400, `${paper}: PDF draws the drill marks`);
    }
    const a = await pdfText(BD.pdfSpec(off.r, Object.assign({}, off.p))), b = await pdfText(BD.pdfSpec(on.r, Object.assign({}, on.p)));
    assert.ok(b.length > a.length, 'spec sheet overview shows the dots');
  });

  test('marks: opening out a fold piece mirrors its drill marks', () => {
    const P = BD.parts, pc = foldPiece([P.drill(30, 20), P.drill(60, 45, 'pen loop')]);
    const u = BD.output.unfold(pc), dots = u.marks.filter((m) => m.type === 'drill'), centre = u.marks.find((m) => /centre/.test(m.label));
    assert.equal(dots.length, 4, 'each dot and its mirror');
    dots.forEach((d) => assert.ok(dots.some((e) => Math.abs(d.x + e.x - 2 * centre.x1) < 1e-6 && Math.abs(d.y - e.y) < 1e-6), 'mirror of ' + d.x.toFixed(1)));
    assert.equal(dots.filter((d) => d.label === 'pen loop').length, 2, 'label kept');
  });

  test('marks: a pleat shows the crease, the line it folds onto and arrows between them', async () => {
    const P = BD.parts;
    // Generators draft in their own coordinates; P.piece shifts the marks with the cut outline.
    const shape = G.rect(100, 60, 5, 5, 5, 5);
    const pc = P.piece({ id: 'wing', name: 'Wing', shape, marks: [P.pleat(10, 20, 90, 20, 0, 15), P.pleat(10, 40, 90, 40, 0, -12, 'tuck to line'), { type: 'line', style: 'fold', x1: 10, y1: 50, x2: 90, y2: 50, to: { x: 0, y: 8 }, label: 'fold up' }] });
    const [a, b, c] = pc.marks;
    assert.near(a.x1, 10 + pc.tx, 1e-9, 'marks shift with the piece');
    assert.near(a.to.y, 15, 1e-9, 'the offset does not');
    const prims = BD.render.prims(pc, 'mm', 1);
    const polys = (cls) => prims.filter((q) => q.t === 'poly' && q.cls === cls);
    const texts = prims.filter((q) => q.t === 'text').map((q) => q.s);
    assert.ok(texts.includes('pleat: fold to line') && texts.includes('tuck to line') && texts.includes('fold up'), 'labels: ' + texts.join(' | '));
    // Two pleats: crease and landing line each; the fold line has its own crease.
    assert.equal(polys('fold').length, 3, 'creases');
    assert.equal(polys('place').length, 2, 'landing lines only for pleats');
    const landing = polys('place').find((q) => Math.abs(q.pts[0].y - (20 + pc.ty + 15)) < 1e-6);
    assert.ok(landing && Math.abs(landing.pts[0].x - (10 + pc.tx)) < 1e-6 && Math.abs(landing.pts[1].x - (90 + pc.tx)) < 1e-6, 'landing line is the crease moved by the offset');
    // Arrows (grain strokes): shaft + head per arrow, two arrows per mark. The shaft ends on the landing line.
    const shafts = polys('grain').filter((q) => q.pts.length === 2 && Math.abs(q.pts[0].x - q.pts[1].x) < 1e-9 && Math.abs(q.pts[0].y - (20 + pc.ty)) < 1e-9);
    assert.equal(shafts.length, 2, 'two arrows from the first crease');
    shafts.forEach((q) => assert.near(q.pts[1].y, 20 + pc.ty + 15, 1e-9, 'arrow reaches the landing line'));
    assert.equal(polys('grain').filter((q) => q.pts.length === 3).length, 6 + 2, 'one head per arrow (six) plus the two ends of the grain arrow');
    // Shows in the PDF too.
    const { p } = bagWith('pouch', {});
    const buf = await pdfText(BD.pdfExport({ pieces: [pc], hardware: [], specs: [], warnings: [], seams: [], checks: [], layouts: {}, fabrics: null }, Object.assign({}, p, { paper: 'a4', printRects: true })));
    assert.ok(buf.includes('(tuck to line) Tj'), 'pleat label in the PDF');
  });

  test('marks: opening out a fold piece mirrors pleats and fold arrows', () => {
    const P = BD.parts;
    const pc = foldPiece([P.pleat(10, 20, 90, 20, 0, 15), P.pleat(30, 10, 30, 50, 12, 0), { type: 'line', style: 'fold', x1: 10, y1: 55, x2: 90, y2: 55, to: { x: 0, y: -6 } }]);
    const u = BD.output.unfold(pc), centre = u.marks.find((m) => /centre/.test(m.label));
    // Horizontal creases keep their offset; the vertical crease that pointed right now has a twin pointing left.
    assert.equal(u.marks.filter((m) => m.type === 'pleat').length, 4, 'every pleat doubled');
    const vert = u.marks.filter((m) => m.type === 'pleat' && Math.abs(m.x1 - m.x2) < 1e-9);
    assert.equal(vert.length, 2);
    assert.ok(vert.some((m) => m.to.x > 0) && vert.some((m) => m.to.x < 0), 'opposite ways');
    vert.forEach((m) => assert.near(Math.abs(m.to.x), 12, 1e-9, 'same depth'));
    u.marks.filter((m) => m.type === 'pleat' && Math.abs(m.y1 - m.y2) < 1e-9).forEach((m) => assert.near(m.to.y, 15, 1e-9, 'horizontal creases keep their offset'));
    u.marks.filter((m) => m.type === 'line' && m.to).forEach((m) => assert.near(m.to.y, -6, 1e-9, 'fold arrow keeps its way'));
    assert.ok(centre, 'centre line');
  });

  test('marks: relief snips go on tight curves only, shallow, 13-25 mm apart, stopping short of the stitch line', () => {
    const snips = (pc) => pc.marks.filter((m) => m.style === 'snip');
    const dist = (pt, poly) => Math.min(...poly.map((a, i) => { const b = poly[(i + 1) % poly.length], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(a.x + t * dx - pt.x, a.y + t * dy - pt.y); }));
    const tote = { construction: 'wrapGusset' };   // face corners: 0.75 in radius
    const none = bagWith('tote', tote), on = bagWith('tote', Object.assign({ reliefCuts: true }, tote));
    assert.equal(none.r.pieces.flatMap(snips).length, 0, 'off by default');
    const face = on.r.pieces.find((pc) => pc.id === 'face'), list = snips(face);
    assert.equal(list.length, 4, 'two snips round each of the two bottom corners');
    assert.ok(on.r.pieces.filter((pc) => pc.id !== 'face').every((pc) => !snips(pc).length), 'straight pieces get none');
    list.forEach((m) => {
      const a = { x: m.x1, y: m.y1 }, b = { x: m.x2, y: m.y2 }, d = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(dist(a, face.cut) < 1e-6, 'starts on the cut line');
      assert.ok(d >= 1 && d < 3.175, 'under 1/8 in deep: ' + d.toFixed(2));
      assert.ok(dist(b, face.finished) >= BD.marks.SNIP_STOP - 1e-6, 'stops short of the stitch line');
    });
    const gap = Math.hypot(list[0].x1 - list[1].x1, list[0].y1 - list[1].y1);
    assert.ok(gap >= 13 && gap <= 25.5, 'spacing on one corner ' + gap.toFixed(1));
    assert.ok(/relief/.test(face.note), 'piece note says what the marks are');
    // The draft itself is untouched.
    none.r.pieces.forEach((pc, i) => assert.equal(JSON.stringify([pc.cut, pc.finished, pc.notches, pc.marks]), JSON.stringify([on.r.pieces[i].cut, on.r.pieces[i].finished, on.r.pieces[i].notches, on.r.pieces[i].marks.filter((m) => m.style !== 'snip')]), pc.name));
    // Threshold: a gentler corner has none until the limit is raised.
    const wide = { construction: 'wrapGusset', cornerRadius: 2 * 25.4, reliefCuts: true };
    assert.equal(bagWith('tote', wide).r.pieces.flatMap(snips).length, 0, 'a 2 in radius is not tight');
    assert.ok(bagWith('tote', Object.assign({ reliefRadius: 3 * 25.4 }, wide)).r.pieces.flatMap(snips).length >= 4, 'tight once the limit is 3 in');
    assert.equal(bagWith('tote', { construction: 'wrapGusset', cornerRadius: 0, reliefCuts: true }).r.pieces.flatMap(snips).length, 0, 'square corners are corners, not curves');
  });

  test('marks: snips shorten with a narrow seam allowance and keep clear of notches', () => {
    const P = BD.parts, ring = (sa, notches) => P.piece({ id: 'r', name: 'R', shape: G.roundedRect(100, 60, 15, { top: sa, right: sa, bottom: sa, left: sa }), notches });
    const depth = (pc) => { const m = BD.marks.relief(pc, 38.1)[0]; return m && Math.hypot(m.x1 - m.x2, m.y1 - m.y2); };
    assert.near(depth(ring(9.5)), 3, 1e-6, '3/8 in allowance: full 3 mm');
    assert.near(depth(ring(4)), 2, 1e-6, '4 mm allowance: stops 2 mm short');
    assert.equal(depth(ring(2.5)), undefined, 'too narrow to snip');
    const pc = ring(9.5), all = BD.marks.relief(pc, 38.1), first = all[0];
    const q = G.nearestEdge(pc.finished, first.x1, first.y1);
    const noted = ring(9.5, [{ x: q.x - pc.tx, y: q.y - pc.ty }]);
    assert.equal(BD.marks.relief(noted, 38.1).length, all.length - 1, 'a snip on top of a notch is left out');
  });

  test('marks: paper guides are cut-length strips for each zipper and webbing item, planned onto every paper size', async () => {
    const o = { construction: 'endPanels', loopCount: 2, handleCount: 2, pockets: [{ type: 'zip', panel: 'front', w: 200, h: 150, offset: 40 }] };
    const off = bagWith('tote', o), on = bagWith('tote', Object.assign({ paperGuides: true }, o));
    assert.equal(BD.output.guides(off.r, off.p).length, 0, 'off by default');
    const items = on.r.hardware.filter((h) => h.guide), guides = BD.output.guides(on.r, on.p);
    assert.equal(guides.length, items.length, 'one guide per item that has one');
    assert.ok(items.length === 4, 'binding tape, handles, loop tabs and the pocket zipper: ' + items.map((h) => h.item).join(' | '));
    guides.forEach((g, i) => {
      const h = items[i];
      assert.near(g.w, h.guide.length || h.length, 1e-6, g.name + ' is the cut length');
      assert.near(g.h, h.guide.w, 1e-6, g.name + ' is the item width');
      assert.equal(g.qty, h.guide.qty || h.qty, g.name + ' quantity');
      assert.equal(g.marks.length, h.guide.marks.length, g.name + ' ticks');
      g.marks.forEach((m, k) => { assert.near(m.x1, h.guide.marks[k].at, 1e-6, g.name + ' tick position'); assert.ok(m.x1 >= 0 && m.x1 <= g.w, g.name + ' tick inside'); });
    });
    // KEV-404: binding tape is one guide for the longest seam (not the whole roll), counted once per bound seam run.
    const bind = guides.find((g) => /Binding/.test(g.name)), bound = on.r.seams.filter((x) => x.bound);
    assert.ok(bind && bind.w < on.r.hardware[0].length, 'binding guide is one seam, not the roll');
    assert.near(bind.w, Math.max(...bound.map((x) => x.length)) + 2 * on.p.bindOverlap, 1e-6, 'binding guide: longest seam plus the overrun');
    assert.equal(bind.qty, bound.reduce((t, x) => t + x.count, 0), 'binding guide: one per seam run');
    const handle = guides.find((g) => /handle/.test(g.name)), hw = on.r.hardware.find((h) => /handles/.test(h.item));
    assert.near(handle.marks[0].x1, on.p.handleAttach, 1e-6, 'handle: bag edge one attach length in');
    assert.near(handle.w - handle.marks[2].x1, on.p.handleAttach, 1e-6, 'handle: and from the other end');
    assert.near(handle.marks[1].x1, hw.length / 2, 1e-6, 'handle: centre');
    const zip = guides.find((g) => /Pocket 1/.test(g.name));
    assert.near(zip.marks[0].x1 + zip.marks[2].x1, zip.w, 1e-6, 'zipper: seam lines are symmetric');
    assert.near(zip.marks[0].x1, 10 + on.p.sa, 1e-6, 'zipper: seam line past the 10 mm trim and the allowance');
    // Not part of the pattern or the cut list.
    assert.equal(on.r.pieces.length, off.r.pieces.length, 'cut list unchanged');
    // Drawing: outline, ticks with labels, title and cut length.
    const prims = BD.render.prims(handle, 'in', 16);
    assert.equal(prims.filter((q) => q.t === 'poly' && q.cls === 'guide').length, 1 + 2 * handle.marks.length, 'outline + two stubs per tick');
    const texts = prims.filter((q) => q.t === 'text').map((q) => q.s);
    assert.ok(texts.includes('Webbing handle guide') && texts.some((t) => /^Cut length 25" · cut 2$/.test(t)) && texts.includes('bag edge') && texts.includes('centre'), texts.join(' | '));
    // PDF page plan: every guide placed once, labelled, on every paper size; none without the setting.
    for (const paper of Object.keys(BD.pdfPapers)) {
      const P = BD.pdfPapers[paper], st = Object.assign({}, on.p, { paper }), stOff = Object.assign({}, off.p, { paper });
      const plan = BD.pdfPlan(on.r, st, P), placed = plan.groups.flatMap((g) => (g.type === 'sheet' ? g.placed.map((pl) => pl.ref) : [g.ref]));
      guides.forEach((g) => assert.equal(placed.filter((q) => q.name === g.name).length, 1, `${paper}: ${g.name} placed once`));
      assert.equal(new Set(placed).size, placed.length, `${paper}: no piece twice`);
      assert.ok(plan.total > BD.pdfPlan(off.r, stOff, P).total || P.large, `${paper}: guides take sheets`);
      const buf = await pdfText(BD.pdfExport(on.r, st));
      guides.forEach((g) => assert.ok(buf.includes(`(${ascii(g.name)}) Tj`), `${paper}: ${g.name} labelled`));
      if (P.large) assert.equal(boxes(buf).length, plan.total, paper + ': pattern pages only');
    }
    // Zipper ends: tabs mark where the tab ends, otherwise the seam lines.
    const tabs = bagWith('pouch', { construction: 'wrapGusset', zipEnds: 'tabs', paperGuides: true }), seam = bagWith('pouch', { construction: 'wrapGusset', paperGuides: true });
    assert.equal(BD.output.guides(tabs.r, tabs.p).find((g) => /Zipper/.test(g.name)).marks.map((m) => m.label).join(), 'tab edge,centre,tab edge');
    const sg = BD.output.guides(seam.r, seam.p).find((g) => /Zipper/.test(g.name));
    assert.equal(sg.marks.map((m) => m.label).join(), 'seam line,centre,seam line');
    assert.near(sg.marks[0].x1, 25 + seam.p.sa, 1e-6, '25 mm trim + seam allowance');
    // Apparel has no roll items.
    const jersey = apparel('raceJersey');
    assert.equal(BD.output.guides(jersey.r, Object.assign({}, jersey.p, { paperGuides: true })).length, 0, 'apparel');
  });
  test('spec sheet prints the maker\'s build notes (KEV-404), and nothing when there are none', async () => {
    const a = bagWith('tote', {}), none = await pdfText(BD.pdfSpec(a.r, a.p));
    assert.ok(!none.includes('Build notes'), 'no heading without notes');
    const p = Object.assign({}, a.p, { buildNotes: { worked: 'Binding went on cleanly', change: 'Longer handles', updated: 1 } });
    const buf = await pdfText(BD.pdfSpec(a.r, p));
    assert.ok(buf.includes('(Build notes) Tj') && buf.includes('Binding went on cleanly') && buf.includes('Longer handles'), 'notes printed');
  });
};

