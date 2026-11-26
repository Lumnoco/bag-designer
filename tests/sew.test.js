// Virtual sewing (KEV-407, js/sew.js): every bag the app drafts sews up on
// paper, and broken patterns don't.
const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');
const os = require('os');

module.exports = ({ load, test, assert }) => {
  const BD = load(), A = BD.agent, P = BD.parts;
  const says = (r, re) => r.errors.some((e) => re.test(e.problem));
  const fails = (r, re, what) => {
    assert.ok(!r.ok, `${what}: should fail`);
    assert.ok(says(r, re), `${what}: expected a problem like ${re}, got:\n  ${r.errors.map((e) => e.problem).join('\n  ')}`);
  };
  const clean = (r, what) => assert.ok(r.ok, `${what}:\n  ${r.errors.slice(0, 6).map((e) => e.problem).join('\n  ')}`);
  // A drafted design to break by hand.
  const draft = (type, o) => BD.engine.compute(A.design(Object.assign(A.create(type), o || {})));
  const seamOf = (r, re) => r.seams.find((s) => re.test(s.name));

  const variants = [];
  for (const style of ['pouch', 'tote']) for (const c of ['endPanels', 'wrapGusset', 'boxedCorners']) variants.push([`${style}/${c}`, style, { construction: c }]);
  for (const b of ['round', 'oval', 'rect', 'boxedCorners']) variants.push([`rolltop/${b}`, 'rolltop', { baseShape: b }]);
  variants.push(['sling', 'sling', {}], ['hippack', 'hippack', {}]);

  test('sew: every style, construction and base sews up, bound, raw and lined', () => {
    let n = 0;
    for (const [name, type, o] of variants) for (const seamFinish of ['bound', 'raw', 'lined']) {
      const r = A.sew(Object.assign(A.create(type), o, { seamFinish }));
      clean(r, `${name} ${seamFinish}`);
      assert.ok(r.sewn.shells.length === (seamFinish === 'lined' ? 2 : 1), `${name} ${seamFinish}: ${r.sewn.shells.length} shells`);
      n++;
    }
    return `${n} designs`;
  });

  test('sew: every starting point sews up; garments are not sewn yet', () => {
    for (const s of A.starts()) clean(A.sew(A.start(s.id, [])), `start ${s.id}`);
    const dir = path.join(__dirname, '..', 'examples', 'ornot-alpha-vest');
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const r = A.sew(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
      assert.ok(r.ok && /garment was not sewn/.test(r.warnings[0].problem), `${f}: ${JSON.stringify(r).slice(0, 200)}`);
    }
    return `${A.starts().length} starts`;
  });

  test('sew: options that add or move pieces still sew up', () => {
    const pk = [{ type: 'zip', panel: 'front', w: 120, h: 100, offset: 30 }, { type: 'slip', panel: 'back', w: 120, h: 100, offset: 30 }];
    const combos = [
      ['pouch', { construction: 'boxedCorners', bottomFold: true }], ['tote', { construction: 'boxedCorners', bottomFold: true }],
      ['rolltop', { baseShape: 'boxedCorners', bottomFold: true }], ['pouch', { construction: 'wrapGusset', clamshell: true, seamFinish: 'lined' }],
      ['pouch', { construction: 'wrapGusset', zipDrop: 30 }], ['pouch', { construction: 'wrapGusset', frontInset: 10 }],
      ['pouch', { construction: 'wrapGusset', gussetTop: 40 }], ['pouch', { zipEnds: 'tabs' }],
      ['pouch', { pockets: pk }], ['tote', { construction: 'wrapGusset', pockets: pk }], ['rolltop', { pockets: pk }],
      ['tote', { topFinish: 'bound' }], ['tote', { organiser: true, seamFinish: 'lined' }], ['rolltop', { bodyPanels: 2 }],
      ['rolltop', { baseShape: 'rect', carry: 'backpack', packBackPad: true, packHaul: true }],
      ['rolltop', { baseShape: 'boxedCorners', carry: 'backpack', packBackPad: true }],
      ['sling', { expandZip: true }], ['sling', { backPadding: 'spacer' }], ['sling', { organiser: true }],
      ['pouch', { construction: 'wrapGusset', faceSplit: 'block' }], ['tote', { construction: 'wrapGusset', faceSplit: 'block' }],
      ['pouch', { construction: 'wrapGusset', faceSplit: 'shoulder' }], ['sling', { faceSplit: 'shoulder' }],
      // The lining's front sews the shoulder darts itself; an untapered sling or hip pack splits its shared face (and clamshell halves).
      ['pouch', { construction: 'wrapGusset', faceSplit: 'shoulder', seamFinish: 'lined' }], ['sling', { faceSplit: 'shoulder', seamFinish: 'lined' }],
      ['sling', { frontInset: 0 }], ['hippack', { frontInset: 0, seamFinish: 'lined' }], ['sling', { frontInset: 0, clamshell: true }], ['sling', { clamshell: true }]
    ];
    for (const [t, o] of combos) clean(A.sew(Object.assign(A.create(t), o)), `${t} ${JSON.stringify(o)}`);
    return `${combos.length} designs`;
  });

  test('sew: the sling\'s expansion zip is a closed seam, not an opening', () => {
    // Unzipped, the band only lets the bag grow: the main zipper stays the one way in.
    for (const seamFinish of ['bound', 'raw', 'lined']) for (const o of [{}, { frontInset: 0 }]) {
      const r = A.sew(Object.assign(A.create('sling'), { expandZip: true, seamFinish }, o)), what = `sling expandZip ${seamFinish} ${JSON.stringify(o)}`;
      clean(r, what);
      r.sewn.shells.forEach((sh) => assert.ok(sh.openings.length === 1 && /Zipper to panel strips/.test(sh.openings[0]), `${what}: openings ${sh.openings}`));
    }
    // Leaving the band's ends unsewn opens a hole that isn't an opening.
    const r = draft('sling', { expandZip: true });
    r.finishes = r.finishes.filter((f) => !/Expansion band ends/.test(f.name));
    fails(A.sew(r), /left raw|hole that isn't one of the bag's openings/, 'band ends left open');
  });

  test('sew: a design with a seam left out has raw edges', () => {
    const r = draft('pouch');
    r.seams = r.seams.filter((s) => s.name !== 'End panel set-in');
    fails(A.sew(r), /End panel \(piece 1 of 2\) isn't sewn to anything/, 'no end panel seam');
    fails(A.sew(r), /left raw/, 'no end panel seam');
  });

  test('sew: an edge sewn into two seams is double-sewn', () => {
    const r = draft('tote', { construction: 'boxedCorners' });
    r.seams.push(Object.assign({}, seamOf(r, /^Base seam/), { name: 'Extra base seam' }));
    fails(A.sew(r), /base edge is sewn twice, by Base seam and Extra base seam/, 'base sewn twice');
  });

  test('sew: an open top that is neither hemmed nor bound is a raw edge', () => {
    const r = draft('tote');
    r.finishes = [];
    const s = A.sew(r);
    fails(s, /top edge isn't sewn, finished or part of an opening/, 'no hem');
    fails(s, /no opening/, 'no hem');
  });

  test('sew: a seam sewn the wrong way round is twisted', () => {
    const r = draft('rolltop', { baseShape: 'round' });
    seamOf(r, /Body vertical seam/).b = P.edge('body', 'left');   // right side to wrong side: a Möbius tube
    fails(A.sew(r), /Body vertical seam is twisted/, 'twisted body seam');
  });

  test('sew: edges sewn end to end that do not meet are caught', () => {
    const r = draft('pouch');
    const s = seamOf(r, /End panel set-in/);
    s.sew = s.sew.map(([a, b]) => [a, [b[3], b[1], b[2], b[0]]]);   // the body's side first, then the zipper panel
    fails(A.sew(r), /End panel set-in: .* sewn end to end along one side, but their ends don't meet/, 'edges out of order');
  });

  test('sew: a zipper that is not an opening leaves no way in; a short one is caught', () => {
    const r = draft('pouch', { construction: 'wrapGusset' });
    const z = seamOf(r, /^Zipper to /);
    delete z.zip;
    fails(A.sew(r), /no opening/, 'zipper sewn shut');
    const q = draft('pouch', { construction: 'wrapGusset' });
    seamOf(q, /^Zipper to /).zip -= 20;
    fails(A.sew(q), /the zipper is sized for \d+ mm but the opening it closes is \d+ mm/, 'short zipper');
  });

  test('sew: two openings that run into each other, and a stray piece, are caught', () => {
    const r = draft('tote', { construction: 'endPanels' });
    const E = P.edge;
    r.finishes = [{ name: 'Front hem', how: 'hem', edges: [E('body', 'top'), P.nth(E('end', 'top'), 0)], count: 1, opening: 'Front' },
      { name: 'Back hem', how: 'hem', edges: [E('body', 'bottom'), P.nth(E('end', 'top'), 1)], count: 1, opening: 'Back' }];
    fails(A.sew(r), /Back and Front run into each other|Front and Back run into each other/, 'openings joined');
    const q = draft('pouch');
    q.pieces.push(P.piece({ id: 'stray', name: 'Stray patch', shape: BD.geom.rect(50, 50, 10, 10, 10, 10) }));
    fails(A.sew(q), /Stray patch isn't sewn to anything/, 'stray piece');
  });

  test('sew: pieces glued by the wrong edges do not close into a bag', () => {
    // The base seam sewn to the back panel's zipper edge instead of its base: the panels make a ring.
    const r = draft('pouch', { construction: 'boxedCorners' });
    seamOf(r, /^Base seam/).b = P.rev('panel', 'top');
    fails(A.sew(r), /make a tube or a ring, not a bag with 1 opening/, 'base to zipper edge');
  });

  test('sew: the CLI prints { ok, errors, warnings } and exits 0 on a sound design', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seam-sew-'));
    try {
      const SEAM = path.join(__dirname, '..', 'tools', 'seam.js'), file = path.join(dir, 'p.json');
      assert.equal(spawnSync('node', [SEAM, 'new', 'sling', file], { encoding: 'utf8' }).status, 0, 'new');
      const r = spawnSync('node', [SEAM, 'sew', file], { encoding: 'utf8' });
      assert.equal(r.status, 0, r.stdout.slice(0, 300));
      const o = JSON.parse(r.stdout);
      assert.ok(o.ok === true && Array.isArray(o.errors) && Array.isArray(o.warnings) && o.sewn.shells.length === 1, r.stdout.slice(0, 300));
      assert.ok(/sew <file>/.test(spawnSync('node', [SEAM, 'help'], { encoding: 'utf8' }).stdout), 'sew is in the help');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
};
