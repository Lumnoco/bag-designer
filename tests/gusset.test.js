// Shaped and tapered gussets (BD.gusset): the width profile, the flattened
// band, and a reference outline measured from a published pattern.
const IN = 25.4, PT = IN / 72;

// LearnMYOG Tech Pouch (12 Dec 2024), Large Format A0 PDF: the vector outline
// of GUSSET A, in PDF points (1:1, checked against the pattern's 4 cm test
// square, which is 113.386 pt). The piece is drawn as two halves, split along
// y = 1411.1 for the zipper; this is the outside edge of each half, left end
// to centre (the right half mirrors it about x = 1663.14). Cut line, 3/8"
// (27 pt) seam allowance all round.
const GUSSET_A = {
  x0: 870.349, x1: 2455.93, xc: 1663.14, sa: 27, split: 1411.1,
  upper: [[[870.349, 1542.94], [899.299, 1542.94]],
    [[899.299, 1542.94], [1017.47, 1535.44], [1228.78, 1513.12], [1356.37, 1505.62]],
    [[1356.37, 1505.62], [1458.47, 1499.62], [1662.95, 1501.11], [1663.14, 1501.11]]],
  lower: [[[870.349, 1279.72], [899.299, 1279.72]],
    [[899.299, 1279.72], [1017.47, 1287.22], [1228.78, 1309.54], [1356.37, 1317.04]],
    [[1356.37, 1317.04], [1458.47, 1323.04], [1662.95, 1321.55], [1663.14, 1321.55]]]
};

module.exports = ({ load, test, assert }) => {
  const BD = load();
  const G = BD.geom, U = BD.gusset, P = BD.parts;

  test('gusset: width profile passes through its stations, flat at the ends and centre', () => {
    const st = [[0, 100], [0.3, 60], [0.5, 80]], w = U.profile(st);
    st.forEach(([t, v]) => assert.near(w(t), v, 1e-9, `width at ${t}`));
    assert.near(w(0.8), w(0.2), 1e-9, 'mirrored about the centre');
    assert.near(w(0.001), 100, 0.01, 'flat at the end');
    assert.near(w(0.499), 80, 0.01, 'flat at the centre');
    for (let t = 0; t <= 0.5; t += 0.01) assert.ok(w(t) >= 60 - 1e-9 && w(t) <= 100 + 1e-9, `no bulge past the stations at ${t.toFixed(2)}`);
    assert.near(U.profile([[0, 50], [0.2, 50], [0.5, 50]])(0.37), 50, 1e-12, 'constant');
  });

  test('gusset: a straight band solves its length so each curved edge measures the target', () => {
    const sa = { top: 10, right: 10, bottom: 10, left: 10 };
    const g = U.band({ length: 500, widths: [[0, 110], [0.25, 70], [0.5, 120]], sa });
    assert.near(P.edgeLength(g.shape, 'top'), 500, 1e-6, 'top edge');
    assert.near(P.edgeLength(g.shape, 'bottom'), 500, 1e-6, 'bottom edge');
    assert.near(g.ends[0], 110, 1e-9, 'end width');
    const bb = G.bbox(g.shape.pts);
    assert.ok(bb.w < 500 && bb.w > 490, `centre line is shorter than the curved edges (${bb.w.toFixed(2)})`);
    assert.near(bb.h, 120, 1e-6, 'widest at the base');
  });

  test('gusset: a cone frustum unrolls exactly to an annular sector', () => {
    // Back circle radius 100 at z 0, front radius 80 at z 60: a half turn of the band.
    const R1 = 100, R2 = 80, h = 60, n = 180, a = [], b = [];
    for (let i = 0; i <= n; i++) {
      const th = Math.PI * i / n;
      a.push({ x: R2 * Math.cos(th), y: R2 * Math.sin(th), z: h });
      b.push({ x: R1 * Math.cos(th), y: R1 * Math.sin(th), z: 0 });
    }
    const f = U.unroll(a, b), slant = Math.hypot(R1 - R2, h);
    assert.near(G.polyLength(f.a), G.polyLength(a.map((q) => ({ x: q.x, y: q.y }))), 1e-6, 'front edge keeps its length');
    assert.near(G.polyLength(f.b), G.polyLength(b), 1e-6, 'back edge keeps its length');
    f.a.forEach((q, i) => assert.near(Math.hypot(q.x - f.b[i].x, q.y - f.b[i].y), slant, 1e-6, 'ruling length'));
    // Flat, the band is part of a ring about the cone's apex, radius R·slant/(R1 − R2).
    const ext = (q, o) => ({ x: o.x + (o.x - q.x) * R2 / (R1 - R2), y: o.y + (o.y - q.y) * R2 / (R1 - R2) });
    const apex = ext(f.b[0], f.a[0]), apex2 = ext(f.b[n], f.a[n]);
    assert.near(Math.hypot(apex.x - apex2.x, apex.y - apex2.y), 0, 1e-6, 'rulings meet at the apex');
    const R = (q) => Math.hypot(q.x - apex.x, q.y - apex.y);
    f.b.forEach((q) => assert.near(R(q), R1 * slant / (R1 - R2), 1e-6, 'outer radius'));
    const turn = Math.acos(((f.b[0].x - apex.x) * (f.b[n].x - apex.x) + (f.b[0].y - apex.y) * (f.b[n].y - apex.y)) / R(f.b[0]) / R(f.b[n]));
    // Each 1° step is a flat isosceles trapezoid; its legs meet at the apex.
    assert.near(turn, n * 2 * Math.asin(Math.sin(Math.PI / n / 2) * (R1 - R2) / slant), 1e-9, 'sector angle');
    assert.near(turn, Math.PI * (R1 - R2) / slant, 1e-4, 'sector angle of the smooth cone');
  });

  test('gusset: a width profile reproduces the Tech Pouch Gusset A outline within 2 mm', () => {
    const A = GUSSET_A, sa = A.sa * PT;
    const bez = (s, t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * s[0][k] + 3 * u * u * t * s[1][k] + 3 * u * t * t * s[2][k] + t * t * t * s[3][k]); };
    const trace = (segs) => segs.flatMap((s) => (s.length === 2 ? s : Array.from({ length: 200 }, (_, i) => bez(s, (i + 1) / 200))));
    const upper = trace(A.upper), lower = trace(A.lower);
    const at = (line, x) => {     // y at x on a traced edge, mirrored past the centre
      x = x > A.xc ? 2 * A.xc - x : x;
      const i = line.findIndex((q) => q[0] >= x), p = line[Math.max(0, i - 1)], q = line[i];
      return p[1] + (q[1] - p[1]) * (x - p[0]) / ((q[0] - p[0]) || 1);
    };
    const width = (x) => (at(upper, x) - at(lower, x)) * PT;
    // Stations: the finished widths at the ends, at the corner notch (where the
    // pattern's curves join) and at the centre.
    const fin = (x) => width(x) - 2 * sa, xs = A.x0 + A.sa;
    const len = (A.xc - xs) * 2 * PT;
    const widths = [[0, fin(xs)], [(1356.37 - xs) * PT / len, fin(1356.37)], [0.5, fin(A.xc)]];
    // The finished edge measures what the pattern's edge does between the seam lines.
    const edge = [{ x: xs, y: at(upper, xs) }].concat(upper.filter((q) => q[0] > xs).map((q) => ({ x: q[0], y: q[1] })));
    const target = 2 * G.polyLength(edge) * PT;
    const g = U.band({ length: target, widths, sa: { top: sa, right: sa, bottom: sa, left: sa } });
    const pc = P.piece({ id: 'gusset', name: 'Gusset A', shape: g.shape });
    assert.near(pc.w, (A.x1 - A.x0) * PT, 1, 'cut length');
    // Width of the drafted cut outline along its length, against the pattern's.
    const cutWidth = (x) => {
      const ys = [];
      for (let i = 0; i < pc.cut.length; i++) {
        const p = pc.cut[i], q = pc.cut[(i + 1) % pc.cut.length];
        if ((p.x - x) * (q.x - x) <= 0 && p.x !== q.x) ys.push(p.y + (q.y - p.y) * (x - p.x) / (q.x - p.x));
      }
      return Math.max(...ys) - Math.min(...ys);
    };
    let worst = 0;
    for (let x = 15; x <= pc.w - 15; x += 2) worst = Math.max(worst, Math.abs(cutWidth(x) - width(A.x0 + x / PT)) / 2);
    assert.ok(worst < 2, `each edge within 2 mm of the pattern's (worst ${worst.toFixed(2)} mm)`);
  });

  // KEV-381: Gusset A as the app drafts a clamshell's zipper gusset (one band,
  // cut in half lengthwise for the zipper), and Gusset B, the base gusset that
  // closes the loop. GUSSET B on the same sheet: a rectangle 558 x 270 pt
  // (7.75 x 3.75 in) cut, notched at the middle of each edge.
  test('gusset: the clamshell zipper gusset reproduces the Tech Pouch Gusset A halves and Gusset B', () => {
    const A = GUSSET_A, sa = A.sa * PT;
    const bez = (s, t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * s[0][k] + 3 * u * u * t * s[1][k] + 3 * u * t * t * s[2][k] + t * t * t * s[3][k]); };
    const trace = (segs) => segs.flatMap((s) => (s.length === 2 ? s : Array.from({ length: 200 }, (_, i) => bez(s, (i + 1) / 200))));
    const upper = trace(A.upper), lower = trace(A.lower);
    const at = (line, x) => {
      x = x > A.xc ? 2 * A.xc - x : x;
      const i = line.findIndex((q) => q[0] >= x), p = line[Math.max(0, i - 1)], q = line[i];
      return p[1] + (q[1] - p[1]) * (x - p[0]) / ((q[0] - p[0]) || 1);
    };
    // The pattern's zipper: each half sewn to it at 3/8" with its raw edge on
    // the coil's centre line ("stitching precisely in the center on the zipper
    // tape"), so 2 x 3/8" of zipper shows between the stitch lines and the
    // finished widths are the whole piece's less its outer allowances.
    const zipSA = 0.375 * IN, zip = 2 * zipSA;
    const fin = (x) => (at(upper, x) - at(lower, x)) * PT - 2 * sa - 2 * zipSA + zip, xs = A.x0 + A.sa;
    const len = (A.xc - xs) * 2 * PT;
    const widths = [[0, fin(xs)], [(1356.37 - xs) * PT / len, fin(1356.37)], [0.5, fin(A.xc)]];
    const edge = [{ x: xs, y: at(upper, xs) }].concat(upper.filter((q) => q[0] > xs).map((q) => ({ x: q[0], y: q[1] })));
    const target = 2 * G.polyLength(edge) * PT;
    const z = U.zipGusset({ run: [{ x: 0, y: 0 }, { x: target, y: 0 }] }, null, widths, zip, { face: sa, zip: zipSA, ends: sa });
    assert.near(z.ease, 0, 1e-9, 'straight band: the zipper edges are the centre line');
    // Width of a cut outline along its length.
    const cutWidth = (pc, x) => {
      const ys = [];
      for (let i = 0; i < pc.cut.length; i++) {
        const p = pc.cut[i], q = pc.cut[(i + 1) % pc.cut.length];
        if ((p.x - x) * (q.x - x) <= 0 && p.x !== q.x) ys.push(p.y + (q.y - p.y) * (x - p.x) / (q.x - p.x));
      }
      return Math.max(...ys) - Math.min(...ys);
    };
    const worst = {};
    for (const [name, half, pdf] of [['upper', z.front, (x) => (at(upper, x) - A.split) * PT], ['lower', z.back, (x) => (A.split - at(lower, x)) * PT]]) {
      const pc = P.piece({ id: name, name, shape: half.shape });
      assert.near(pc.w, (A.x1 - A.x0) * PT, 1, `${name} half: cut length`);
      // The zipper edge is straight: the pattern's split line.
      const zz = name === 'upper' ? half.bot : half.top;
      assert.ok(zz.every((q) => Math.abs(q.y - zz[0].y) < 1e-6), `${name} half: straight zipper edge`);
      worst[name] = 0;
      for (let x = 15; x <= pc.w - 15; x += 2) worst[name] = Math.max(worst[name], Math.abs(cutWidth(pc, x) - pdf(A.x0 + x / PT)));
      assert.ok(worst[name] < 2, `${name} half within 2 mm of the pattern's (worst ${worst[name].toFixed(2)} mm)`);
    }
    // Gusset B: the face's base straight (7 in, the pattern's notch to notch on
    // FRONT B) at the zipper gusset's end width.
    const B = U.band({ length: 7 * IN, widths: [[0, z.front.ends[0] + z.back.ends[0] + zip], [0.5, z.front.ends[0] + z.back.ends[0] + zip]], sa: { top: sa, right: sa, bottom: sa, left: sa } });
    const pb = P.piece({ id: 'B', name: 'Gusset B', shape: B.shape });
    assert.near(pb.w, 558 * PT, 0.01, 'Gusset B cut length');
    assert.ok(Math.abs(pb.h - 270 * PT) < 3, `Gusset B cut width ${pb.h.toFixed(2)} mm against the pattern's ${(270 * PT).toFixed(2)} mm`);
    assert.near(B.ends[0], fin(xs), 0.01, 'Gusset B ends = Gusset A ends');
    console.log(`    Tech Pouch: halves within ${worst.upper.toFixed(2)} / ${worst.lower.toFixed(2)} mm, Gusset B ${pb.w.toFixed(2)} x ${pb.h.toFixed(2)} mm (pattern ${(558 * PT).toFixed(2)} x ${(270 * PT).toFixed(2)})`);
  });

  // Bags with a shaped or tapered gusset.
  const run = (style, o) => {
    const p = Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS[style], { style, construction: 'wrapGusset', units: 'mm' }, o);
    BD.state = p;
    const r = BD.engine.compute(p);
    assert.ok(!r.error, r.error);
    return { p, r, pc: (id) => r.pieces.find((x) => x.id === id) };
  };

  test('gusset: a tapered pouch gets its own front and back faces, and the gusset fits both', () => {
    const { p, r, pc } = run('pouch', { frontInset: 10 });
    const front = pc('front'), back = pc('face'), g = pc('gusset');
    assert.ok(front && front.qty === 1 && back.qty === 1, 'one of each face');
    assert.near(front.finW, p.W - 20, 1e-6, 'front is inset each side');
    const zs = r.pieces.find((x) => x.id === 'zstrip').finW;
    assert.near(P.edgeLength(g, 'top'), G.perimeter(front.finished) - zs, 0.01, 'top edge = front face less the zipper panel');
    assert.near(P.edgeLength(g, 'bottom'), G.perimeter(back.finished) - zs, 0.01, 'bottom edge = back face less the zipper panel');
    assert.near(P.edgeLength(g, 'left'), Math.hypot(p.D, 10), 1e-6, 'ends slope from the back face in to the front');
    assert.ok(r.checks.every((c) => c.ok), r.checks.filter((c) => !c.ok).map((c) => c.message).join(' | '));
  });

  test('gusset: shaped and tapered bags build their PDF', async () => {
    for (const [style, o] of [['pouch', { frontInset: 25, cornerRadius: 0, gussetBase: 120 }], ['tote', { gussetTop: 90, gussetSide: 140, frontInset: 20 }]]) {
      const { p, r } = run(style, Object.assign({ paper: 'letter' }, o));
      const buf = Buffer.from(await BD.pdfExport(r, p).arrayBuffer()).toString('latin1');
      assert.ok(buf.startsWith('%PDF-1.4') && buf.trimEnd().endsWith('%%EOF'), `${style}: malformed PDF`);
    }
  });

  test('gusset: the piece inspector finds the gusset fields among what shapes each piece', () => {
    const p = Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS.pouch, { style: 'pouch', construction: 'wrapGusset' });
    BD.state = p;
    const by = BD.inspect.shapers(p), keys = (id) => by[id].map((fd) => fd.key);
    ['gussetTop', 'gussetSide', 'gussetBase', 'frontInset'].forEach((k) => assert.ok(keys('gusset').includes(k), `gusset shaped by ${k} (got ${keys('gusset').join(', ')})`));
    assert.ok(keys('face').includes('frontInset') && !keys('face').includes('gussetSide'), `face: ${keys('face').join(', ')}`);
    assert.ok(keys('zstrip').includes('gussetTop') && !keys('zstrip').includes('gussetBase'), `zipper strip: ${keys('zstrip').join(', ')}`);
  });

  test('gusset (KEV-403): taper as a percentage of the width = the same fixed inset; zero changes nothing', () => {
    const a = run('pouch', { frontInset: 12.5 }), b = run('pouch', { frontInsetPct: 5, W: 250 }), c = run('pouch', { frontInset: 12.5, W: 250 });
    assert.near(b.pc('front').finW, 250 - 25, 1e-6, '5% of 250 each side');
    const sig = (x) => JSON.stringify(x.r.pieces.map((q) => [q.id, q.qty, q.finished]));
    assert.ok(sig(b) === sig(c), 'percent = its fixed equivalent');
    assert.ok(a.pc('front'), 'fixed inset still works');
    const pct = run('pouch', { frontInset: 20, frontInsetPct: 0 }), fixed = run('pouch', { frontInset: 20 });
    assert.ok(sig(pct) === sig(fixed), 'pct 0 leaves the fixed inset in charge');
    assert.ok(run('pouch', { frontInset: 20, frontInsetPct: 4, W: 250 }).pc('front').finW === 250 - 20, 'a set percent replaces the fixed amount');
  });

  test('gusset (KEV-403): zipper drop and taper together on the pouch', () => {
    const o = { frontInset: 10, zipDrop: 30 };
    const off = run('pouch', o), on = run('pouch', Object.assign({ zipDropTaper: true }, o));
    const ids = (x) => x.r.pieces.map((q) => q.id);
    assert.ok(ids(off).includes('zstrip') && !ids(off).includes('zstripF'), 'flag off: no drop on a taper, as before');
    assert.ok(ids(on).includes('zstripF') && ids(on).includes('zstripB'), 'flag on: front and back zipper strips bent round the top corners');
    assert.ok(on.r.pieces.find((q) => q.id === 'zstripF').finW > off.r.pieces.find((q) => q.id === 'zstrip').finW + 30, 'zipper strips run on down the sides');
    const g = on.pc('gusset'), front = on.pc('front'), back = on.pc('face');
    assert.ok(front && g, 'front face and gusset');
    assert.ok(on.r.checks.every((c) => c.ok), on.r.checks.filter((c) => !c.ok).map((c) => c.message).join(' | '));
    const pctOn = run('pouch', { frontInsetPct: 4, zipDrop: 30, zipDropTaper: true });
    assert.ok(pctOn.r.checks.every((c) => c.ok), 'percent taper with drop');
    assert.ok(back.finW > front.finW, 'back wider than the tapered front');
  });

  test('gusset: the bag steps show the gusset fields for the wrap-around gusset only', () => {
    const shown = (o) => BD.schema.SECTIONS.find((s) => s.title === 'Gusset shape').show(Object.assign({}, BD.schema.DEFAULTS, o));
    assert.ok(shown({ style: 'pouch', construction: 'wrapGusset' }) && shown({ style: 'tote', construction: 'wrapGusset' }), 'wrap gusset');
    assert.ok(!shown({ style: 'pouch', construction: 'endPanels' }) && !shown({ style: 'rolltop', construction: 'wrapGusset' }), 'others');
    const drop = BD.schema.SECTIONS.find((s) => s.title === 'Zipper').fields.find((fd) => fd.key === 'zipDrop');
    assert.ok(!drop.show(Object.assign({}, BD.schema.DEFAULTS, { style: 'pouch', construction: 'wrapGusset', frontInset: 10 })), 'no zipper drop on a tapered pouch unless allowed');
    assert.ok(drop.show(Object.assign({}, BD.schema.DEFAULTS, { style: 'pouch', construction: 'wrapGusset', frontInset: 10, zipDropTaper: true })), 'drop shown once allowed');
  });
};
