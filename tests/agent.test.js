// Agent API (BD.agent) and its command line (tools/seam.js): the schema
// follows SECTIONS, checks are structured, and an empty pouch goes to a PDF
// with only the CLI.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const SEAM = path.join(__dirname, '..', 'tools', 'seam.js');
const IN = 25.4;

module.exports = ({ load, test, assert }) => {
  const BD = load();
  const A = BD.agent, S = BD.schema;
  const pouch = (o) => Object.assign(A.create('pouch'), o || {});

  test('agent: describe lists every schema field, with units, styles and options', () => {
    const d = A.describe(), ap = d.properties.ap.properties;
    for (const sec of S.SECTIONS) for (const fd of sec.fields || []) {
      const pr = /^ap\./.test(fd.key) ? ap[fd.key.slice(3)] : d.properties[fd.key];
      assert.ok(pr, `${fd.key} (${sec.title}) is missing from describe()`);
      if (fd.type === 'len') assert.equal(pr['x-unit'], 'mm', `${fd.key} unit`);
      if (fd.type === 'select' && Array.isArray(fd.options)) assert.equal(pr.enum.join(), fd.options.map((o) => (fd.num ? Number(o[0]) : o[0])).join(), `${fd.key} choices`);
    }
    for (const k of Object.keys(A.RANGES)) assert.ok(/^ap\./.test(k) ? ap[k.slice(3)] : d.properties[k], `range for ${k}, which is not a field`);
    assert.equal(d.properties.handleCount['x-appliesTo'].join(), 'tote/endPanels,tote/wrapGusset,tote/boxedCorners', 'handles are tote only');
    assert.equal(d.properties.clamshell['x-appliesTo'].join(), 'pouch/wrapGusset,sling,hippack', 'clamshell on a zippered wrap gusset');
    assert.ok(d.properties.orgCells['x-alsoWhen'].some((w) => w.set === 'organiser = true'), 'orgCells switches on with the organiser');
    assert.ok(ap.halfZipLength['x-alsoWhen'].some((w) => w.set === 'ap.zip = "half"'), 'half-zip length switches on with a half zip');
    assert.equal(d.properties.paper['x-options'][0].label, 'US Letter (tiled)');
    assert.ok(d.properties.shellFabric.enum.includes('bagShell'), 'fabric roles list Library fabrics');
    assert.equal(d.properties.W['x-labels'].sling, 'Length (end to end)');
    assert.ok(d.properties.gussetTop.description, 'help text');
    assert.equal(d.properties.sa.default, 9.525);
    assert.ok(ap.profile.properties.m.properties.chest['x-required']);
  });

  test('agent: check returns { field, problem, fix } for errors and warnings', () => {
    const ok = A.check(pouch());
    assert.ok(ok.ok && !ok.errors.length && !ok.warnings.length, JSON.stringify(ok));
    assert.equal(ok.seams.failed, 0);
    assert.ok(ok.seams.checked > 0);
    const every = (c) => c.errors.concat(c.warnings).every((e) => 'field' in e && e.problem && e.fix);
    const bad = A.check({ design: { style: 'pouch', seamFinish: 'glued', Wd: 3, handleCount: 3, W: 10 } });
    assert.ok(!bad.ok && every(bad));
    assert.ok(bad.errors.some((e) => e.field === 'seamFinish' && /lined/.test(e.fix)), 'bad choice lists the choices');
    assert.ok(bad.warnings.some((e) => e.field === 'Wd' && /"W"/.test(e.fix)), 'unknown key suggests the near one');
    assert.ok(bad.warnings.some((e) => e.field === 'handleCount' && /tote/.test(e.fix)), 'a tote setting on a pouch has no effect');
    assert.ok(bad.warnings.some((e) => e.field === 'W' && /0\.39 in/.test(e.fix)), '10 mm looks like inches');
    const zero = A.check(pouch({ D: 0 }));
    assert.ok(!zero.ok && zero.errors[0].field === 'D', JSON.stringify(zero.errors));
    const narrow = A.check(pouch({ seamFinish: 'bound', bindTape: 6 }));
    assert.ok(narrow.warnings.some((w) => w.field === 'bindTape' && /wider tape/i.test(w.fix)), JSON.stringify(narrow.warnings));
    // A seam whose sides differ is an error, not a warning.
    const run = BD.bags.checks.run;
    BD.bags.checks.run = (seams, pieces) => run(seams, pieces).map((c, i) => (i ? c : Object.assign({}, c, { ok: false, message: `${c.name}: sides differ.` })));
    try {
      const seam = A.check(pouch());
      assert.ok(!seam.ok && seam.seams.failed === 1 && /sides differ/.test(seam.errors[0].problem), JSON.stringify(seam));
    } finally { BD.bags.checks.run = run; }
    const top = A.create('jersey');
    top.ap.profile.m.chest = 0;
    const tc = A.check(top);
    assert.ok(!tc.ok && tc.errors[0].field === 'ap.profile.m.chest', JSON.stringify(tc.errors));
  });

  test('agent: summary gives sizes, volume, yardage and notions from the engine', () => {
    const p = pouch(), s = A.summary(p);
    BD.state = p;
    const r = BD.engine.compute(p);
    assert.equal(s.pieces.length, r.pieces.length);
    assert.equal(s.finished.length, p.W); assert.equal(s.finished.height, p.H); assert.equal(s.finished.depth, p.D);
    assert.equal(s.inside.length, p.W, 'unlined: inside = finished');
    assert.equal(String(s.volumeLitres), r.specs.find((x) => x[0] === 'Volume (approx.)')[1].replace(' L', ''));
    assert.near(s.fabrics[0].buy, r.layouts.shell.buy, 0.06, 'yardage');
    assert.near(s.totals.zipper.length, r.hardware.find((h) => /zipper — main/.test(h.item)).length, 0.06, 'zipper total');
    assert.ok(s.totals.binding.length > 0);
    assert.equal(s.checks.failed, 0);
    const lined = A.summary(pouch({ seamFinish: 'lined' }));
    assert.equal(lined.inside.depth, p.D - p.liningEase, 'lined: inside is the lining');
    const tote = A.summary(A.create('tote'));
    assert.equal(tote.totals.webbing.pieces, 2);
    const top = A.summary(A.create('vest'));
    assert.ok(top.pieces.length && top.fabrics.length && top.inside === null);
  });

  test('agent: fits says whether items fit and with how much room', () => {
    const f = A.fits(pouch(), [{ name: 'phone', L: 160, W: 78, H: 9 }, [300, 10, 10], [10 * IN, 4 * IN, 5 * IN]]);
    assert.ok(f.items[0].fits && f.items[0].tightest > 0, JSON.stringify(f.items[0]));
    assert.ok(!f.items[1].fits && f.items[1].room.length < 0, 'too long');
    assert.ok(f.items[2].fits && f.items[2].tightest === 0, 'the inside box exactly');
    assert.ok(f.together.itemsLitres > 0);
    // A rounded corner takes the corner of a full-size box away.
    const round = A.fits(pouch({ construction: 'wrapGusset', cornerRadius: 30 }), [[10 * IN, 2 * IN, 5 * IN]]);
    assert.ok(!round.items[0].fits, 'square box in rounded corners');
    const roll = A.fits(A.create('rolltop'), [[120, 120, 300], [400, 150, 150]]);
    assert.ok(roll.items[0].fits && roll.items[0].room.diagonal > 0, JSON.stringify(roll.items[0]));
    assert.ok(!roll.items[1].fits, 'too tall standing up, too wide lying down');
    assert.ok(A.fits(A.create('jersey'), [[1, 1, 1]]).error);
  });

  test('agent: preview draws the pieces 1:1 and the bag in 3D', () => {
    const v = A.preview(pouch());
    assert.ok(/^<svg[^>]*width="[\d.]+mm"/.test(v.pieces), v.pieces.slice(0, 120));
    assert.ok(v.pieces.includes('Zipper panel strip') && v.pieces.includes('<style>'));
    assert.ok(/^<svg class="m3"/.test(v.mockup) && v.mockup.includes('class="t shell"'));
    const t = A.preview(A.create('jersey'));
    assert.ok(/class="mockup flat"/.test(t.mockup), 'tops show their flats');
  });

  test('agent: compare lists what changed and the settings that shape it', () => {
    const a = pouch(), b = A.set(pouch(), 'W', '12in');
    assert.equal(b.W, 12 * IN);
    const c = A.compare(a, b);
    assert.equal(c.settings.map((s) => s.key).join(), 'W');
    const body = c.pieces.changed.find((x) => x.id === 'body');
    assert.near(body.finished.dw, 2 * IN, 0.06, 'body grows by the change');
    assert.ok(c.yardage[0].delta > 0 && c.notions.some((n) => /zipper — main/.test(n.item)));
    assert.near(c.sizes.finished.to.length - c.sizes.finished.from.length, 2 * IN, 0.01);
    assert.ok(c.shapedBy.body.some((x) => x.key === 'W' && x.changed) && c.shapedBy.body.some((x) => x.key === 'sa' && !x.changed), JSON.stringify(c.shapedBy.body));
    const lined = A.compare(a, pouch({ seamFinish: 'lined' }), { shapers: false });
    assert.ok(lined.pieces.added.some((x) => /^L-/.test(x.id)) && !lined.shapedBy);
  });

  test('agent: a design file round-trips and drafts like the app', async () => {
    for (const type of ['pouch', 'tote', 'rolltop', 'sling', 'vest']) {
      const p = A.create(type), q = A.design(JSON.parse(JSON.stringify(A.file(p))));
      assert.equal(JSON.stringify(A.summary(q)), JSON.stringify(A.summary(p)), `${type} file drafts the same`);
    }
    const buf = Buffer.from(await A.pdf(pouch())).toString('latin1');
    assert.ok(buf.startsWith('%PDF-1.4') && buf.trimEnd().endsWith('%%EOF'));
    const spec = Buffer.from(await A.pdf(pouch(), 'spec')).toString('latin1');
    assert.ok(spec.startsWith('%PDF-1.4'));
  });

  test('agent: CLI takes an empty pouch to a PDF with every check passing', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seam-'));
    const seam = (...a) => {
      try { return { code: 0, out: JSON.parse(execFileSync('node', [SEAM, ...a], { cwd: dir, encoding: 'utf8' })) }; } catch (e) { return { code: e.status, out: e.stdout ? JSON.parse(e.stdout) : null }; }
    };
    try {
      assert.equal(seam('new', 'pouch', 'p.json').out.check.ok, true);
      assert.equal(seam('describe', 'clamshell').out.type, 'boolean');
      const bad = seam('set', 'p.json', 'W=0');
      assert.ok(bad.code === 1 && bad.out.check.errors[0].field === 'W', JSON.stringify(bad));
      assert.equal(seam('pdf', 'p.json').code, 1, 'no PDF while there are errors');
      const set = seam('set', 'p.json', 'W=8in', 'H=5in', 'D=2.5in', 'construction=wrapGusset', 'clamshell=true', 'zipPulls=2', 'name=Cable pouch');
      assert.ok(set.code === 0 && set.out.check.ok && set.out.changed[0].value === 8 * IN, JSON.stringify(set.out));
      assert.equal(seam('check', 'p.json').code, 0);
      const fit = seam('fits', 'p.json', 'phone=163x78x9', 'charger=2.5x2.5x1.2in');
      assert.ok(fit.code === 0 && fit.out.items.every((x) => x.fits), JSON.stringify(fit.out));
      const sum = seam('summary', 'p.json').out;
      assert.ok(sum.construction === 'wrapGusset' && sum.checks.failed === 0 && sum.totals.zipper.length > 0);
      fs.copyFileSync(path.join(dir, 'p.json'), path.join(dir, 'a.json'));
      seam('set', 'p.json', 'frontInset=10');
      assert.ok(seam('compare', 'a.json', 'p.json', '--no-shapers').out.pieces.added.some((x) => x.id === 'front'));
      const pv = seam('preview', 'p.json', 'out').out;
      assert.ok(pv.wrote.length === 2 && pv.wrote.every((f) => fs.readFileSync(path.join(dir, f), 'utf8').startsWith('<svg')));
      const pdf = seam('pdf', 'p.json', 'p.pdf');
      assert.ok(pdf.code === 0 && pdf.out.check.ok && fs.readFileSync(path.join(dir, 'p.pdf'), 'latin1').startsWith('%PDF'), JSON.stringify(pdf.out));
      // The file is the app's own format, and drafts what the summary said.
      const raw = JSON.parse(fs.readFileSync(path.join(dir, 'p.json'), 'utf8'));
      assert.ok(raw.app === 'bag-designer' && raw.version === 1 && raw.design.style === 'pouch');
      assert.equal(A.summary(raw).checks.failed, 0);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
};
