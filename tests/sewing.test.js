// Sewing steps (KEV-393): for every style × construction × finish (and the
// clamshell, split fronts, shaped and tapered gussets, pockets and the
// organiser) the steps sew every seam exactly once, install a zipper before
// the seams that close over it, attach pockets before their face is closed,
// and leave the lining and bindings to the end.
const IN = 25.4;

module.exports = ({ load, test, assert }) => {
  const BD = load();
  function run(style, o) {
    const p = Object.assign(JSON.parse(JSON.stringify(BD.schema.DEFAULTS)), BD.schema.PRESETS[style], { style }, o);
    BD.state = Object.assign(p, { units: 'mm' });
    return { p, r: BD.engine.compute(p) };
  }

  const POCKETS = [{ type: 'zip', panel: 'front', w: 150, h: 100, offset: 30 }, { type: 'slip', panel: 'back', w: 120, h: 80, offset: 20 }];
  const EXTRAS = { pockets: POCKETS, loopCount: 2, loopDring: true, strap: true };
  const ORG = { organiser: true, orgZip: 'wings', orgSlipFuse: true }, MESH = { organiser: true, orgZip: 'mesh', orgCells: 4 };
  const M = [];
  for (const seamFinish of ['bound', 'raw', 'lined']) {
    for (const construction of ['endPanels', 'wrapGusset', 'boxedCorners']) {
      M.push(['pouch', { construction, seamFinish }], ['pouch', Object.assign({ construction, seamFinish, zipEnds: 'tabs', cornerRadius: 0 }, EXTRAS)]);
      for (const topFinish of ['hem', 'bound']) M.push(['tote', { construction, seamFinish, topFinish }], ['tote', Object.assign({ construction, seamFinish, topFinish, cornerRadius: 0 }, EXTRAS)]);
      M.push(['pouch', Object.assign({ construction, seamFinish, H: 230 }, ORG)], ['tote', Object.assign({ construction, seamFinish, topFinish: 'bound', cornerRadius: 30 }, MESH)]);
    }
    M.push(['pouch', { construction: 'boxedCorners', seamFinish, bottomFold: true }], ['tote', { construction: 'boxedCorners', seamFinish, bottomFold: true }]);
    for (const baseShape of ['round', 'oval', 'rect', 'boxedCorners']) {
      for (const closure of ['rolltop', 'drawcord']) M.push(['rolltop', { baseShape, seamFinish, closure, bodyPanels: closure === 'drawcord' ? 2 : 1 }]);
    }
    M.push(['rolltop', Object.assign({ baseShape: 'round', seamFinish }, EXTRAS)]);
    // Shaped and tapered gussets.
    for (const o of [{ gussetTop: 110, gussetSide: 80, gussetBase: 120 }, { frontInset: 12 }, { frontInset: 25, cornerRadius: 0 }]) {
      M.push(['pouch', Object.assign({ construction: 'wrapGusset', seamFinish }, o)], ['tote', Object.assign({ construction: 'wrapGusset', seamFinish }, o)]);
    }
    // Sling: plain, untapered, with everything, with the organiser on the backing or the lining.
    for (const o of [{}, { frontInset: 0, gussetTop: 0, zipDrop: 0 }, { backPadding: 'spacer', zipEnds: 'tabs' }, { backPadding: 'none', backPocket: false, gearLoops: 0, strapPadLength: 0 }, EXTRAS, ORG, MESH, { quickSwap: true }, { expandZip: true, quickSwap: true }, { expandZip: true, frontInset: 0 }]) {
      M.push(['sling', Object.assign({ seamFinish }, o)]);
    }
    // Clamshell.
    for (const o of [{}, { frontInset: 12, gussetTop: 60, gussetBase: 110 }, { baseGusset: 150, zipEnds: 'tabs', zipPulls: 2 }, { expandZip: true }]) {
      M.push(['pouch', Object.assign({ construction: 'wrapGusset', clamshell: true, seamFinish }, o)], ['sling', Object.assign({ clamshell: true, seamFinish }, o)]);
    }
    // Split fronts: a colour block and a shouldered top (darts), with pockets and the organiser.
    M.push(['pouch', { construction: 'wrapGusset', seamFinish, faceSplit: 'block', splitAngle: 8 }],
      ['pouch', Object.assign({ construction: 'wrapGusset', seamFinish, faceSplit: 'shoulder', H: 230 }, ORG, { pockets: POCKETS })],
      ['pouch', { construction: 'wrapGusset', clamshell: true, seamFinish, faceSplit: 'shoulder', frontInset: 10, cornerRadius: 20 }],
      ['tote', { construction: 'wrapGusset', seamFinish, faceSplit: 'block' }], ['sling', Object.assign({ seamFinish, faceSplit: 'shoulder' }, MESH)]);
  }

  // Pockets on split faces and a pocket wider than its face: every pocket seam is still sewn once.
  M.push(['pouch', { construction: 'wrapGusset', faceSplit: 'block', splitAt: 45, pockets: POCKETS }],
    ['pouch', { construction: 'wrapGusset', faceSplit: 'shoulder', seamFinish: 'lined', pockets: POCKETS }],
    ['tote', { construction: 'endPanels', pockets: [{ type: 'zip', panel: 'front', w: 2000, h: 900, offset: 10 }] }]);
  const shellIds = (s) => s.pieces.filter((id) => !/^L-/.test(id));
  test(`sewing: every bag's steps follow its seams (${M.length} cases)`, () => {
    for (const [style, o] of M) {
      const { p, r } = run(style, o), tag = style + ' ' + JSON.stringify(o);
      assert.ok(!r.error, `${tag}: ${r.error}`);
      const o2 = BD.sewing.steps(r), S = o2.steps;
      assert.ok(!o2.error && S.length > 3, `${tag}: ${o2.error || 'too few steps'}`);
      S.forEach((s, i) => assert.ok(s.n === i + 1 && s.title && s.phase && (s.join || s.tips.length), `${tag}: step ${i + 1} is incomplete`));

      // Every seam exactly once, and every lining seam once.
      const sewn = S.flatMap((s) => s.seams.map((x) => x.index)).sort((a, b) => a - b);
      assert.equal(JSON.stringify(sewn), JSON.stringify(r.seams.map((_, i) => i)), `${tag}: seams sewn`);
      S.forEach((s) => s.seams.forEach((x) => assert.ok(s.finish && (r.seams[x.index].b === null || s.notches), `${tag}: ${s.title} has no finish or notches`)));
      const lin = r.checks.filter((c) => /^Lining — /.test(c.name)).map((c) => c.name).sort();
      assert.equal(JSON.stringify(S.flatMap((s) => s.lining).sort()), JSON.stringify(lin), `${tag}: lining seams sewn`);
      if (p.seamFinish === 'lined') assert.ok(lin.length && S.some((s) => s.kind === 'lining'), `${tag}: lined bag has lining steps`);

      const stepOf = (i) => S.find((s) => s.seams.some((x) => x.index === i)).n;
      const touches = (i, re) => [].concat(r.seams[i].a, r.seams[i].b || []).some((e) => (e.piece && re.test(e.piece)) || e.label === 'zipper');
      // Zippers before the seams that close over them.
      const zipIx = r.seams.map((s, i) => i).filter((i) => /^Zipper to /.test(r.seams[i].name));
      const lastZip = Math.max(0, ...zipIx.map(stepOf));
      r.seams.forEach((s, i) => {
        if (!zipIx.includes(i) && touches(i, /^zstrip/)) assert.ok(stepOf(i) > lastZip, `${tag}: "${s.name}" before the zipper`);
      });
      if (zipIx.length) assert.ok(S.findIndex((s) => s.kind === 'zipper') < S.findIndex((s) => s.phase === 'assemble'), `${tag}: zipper before assembly`);
      // Pocket and organiser zippers before the rest of their part.
      r.seams.forEach((s, i) => {
        const m = s.name.match(/^(Pocket \d+|Zip pocket|Mesh pocket) zipper/);
        if (!m) return;
        const part = m[1].startsWith('Pocket') ? `${m[1]} ` : /^Zip/.test(m[1]) ? 'Wing|Zip pocket bottom|Slip pocket to' : 'Mesh pocket (to|facing)';
        r.seams.forEach((t, j) => { if (j !== i && new RegExp(`^(${part})`).test(t.name) && idsOf(t).some((id) => idsOf(s).includes(id) || /^org-/.test(id))) assert.ok(stepOf(j) > stepOf(i), `${tag}: ${t.name} before ${s.name}`); });
        if (m[1].startsWith('Pocket')) { const at = S.find((x) => x.kind === 'pocket' && x.title.startsWith(`Sew ${m[1]} to`)); assert.ok(at && at.n > stepOf(i), `${tag}: ${m[1]} attached after its zipper`); }
      });
      // Pockets and organiser parts go on before their host face is closed.
      const closes = (id) => S.filter((s) => ['seam', 'binding'].includes(s.kind) && shellIds(s).includes(id)).concat(/^L-/.test(id) ? S.filter((s) => s.kind === 'lining') : []);
      const placed = S.filter((s) => s.hosts.length && ['pocket', 'organiser'].includes(s.kind));
      (p.pockets || []).forEach((_, k) => assert.ok(placed.some((s) => s.title.startsWith(`Sew Pocket ${k + 1} to`)), `${tag}: Pocket ${k + 1} is attached`));
      if (r.pieces.some((pc) => /^org-/.test(pc.id))) assert.ok(placed.some((s) => s.kind === 'organiser'), `${tag}: organiser is attached`);
      placed.forEach((s) => s.hosts.forEach((h) => {
        const first = closes(h)[0];
        assert.ok(!first || first.n > s.n, `${tag}: "${s.title}" (step ${s.n}) after its host ${h} is closed at step ${first && first.n}`);
      }));
      // Lining and bindings last: after the first, only lining, binding, hems and the finishing touches.
      const k0 = S.findIndex((s) => s.kind === 'lining' || s.kind === 'binding');
      if (k0 >= 0) S.slice(k0).forEach((s) => assert.ok(['lining', 'binding', 'hem', 'final'].includes(s.kind), `${tag}: "${s.title}" (${s.kind}) after the lining or binding`));
      r.seams.forEach((s, i) => { if (s.b === null && !/^Pocket|^Back pocket/.test(s.name)) assert.equal(S[stepOf(i) - 1].kind, 'binding', `${tag}: ${s.name} is a binding step`); });
      // Phases run in order.
      const order = BD.sewing.PHASES.map((x) => x[0]);
      S.forEach((s, i) => assert.ok(!i || order.indexOf(s.phase) >= order.indexOf(S[i - 1].phase), `${tag}: phase order at ${s.n}`));
    }
  });
  const idsOf = (s) => [].concat(s.a, s.b || []).filter((e) => e.piece).map((e) => e.piece);

  test('sewing: plain-language text, and tops have none yet', () => {
    const { r } = run('pouch', { construction: 'wrapGusset', seamFinish: 'raw' });
    const S = BD.sewing.steps(r).steps;
    const face = S.find((s) => s.title === 'Front face to gusset + zipper panel' || s.title === 'Face to gusset + zipper panel');
    assert.ok(face && /notch/.test(face.notches) && /Open the zipper/.test(face.tips.join(' ')), 'first body seam opens the zipper');
    assert.ok(BD.sewing.text(face)[0].startsWith(`${face.n}. `), 'text starts with the number');
    const top = JSON.parse(JSON.stringify(BD.schema.DEFAULTS)); top.category = 'apparel';
    BD.state = top;
    assert.ok(BD.sewing.steps(BD.engine.compute(top)).error, 'apparel says it has no steps');
  });

  test('sewing: agent steps(p, at) coaches mid-build', () => {
    const p = BD.agent.create('sling');
    const all = BD.agent.steps(p);
    assert.ok(all.total === all.steps.length && all.total > 8, 'all steps');
    const at = BD.agent.steps(p, 4);
    assert.equal(at.step.n, 4, 'step 4');
    assert.equal(at.next.n, 5, 'next is 5');
    assert.equal(at.done.length + 1 + at.remaining.length, all.total, 'done + this + left');
    assert.ok(BD.agent.steps(p, all.total + 1).error, 'out of range');
    assert.ok(BD.agent.steps(BD.agent.create('jersey')).error, 'tops have no steps');
  });

  test('sewing: spec sheet prints the steps', async () => {
    const { p, r } = run('tote', { construction: 'wrapGusset', seamFinish: 'lined', faceSplit: 'block' });
    const buf = Buffer.from(await BD.pdfSpec(r, p).arrayBuffer()).toString('latin1');
    assert.ok(/\(How to sew it\) Tj/.test(buf) && /\(1\. Cut and mark the pieces\) Tj/.test(buf), 'steps on the spec sheet');
  });
};
