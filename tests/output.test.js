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
};
