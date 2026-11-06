// Bring-your-own-AI hand-off (KEV-395): open-in-app links round-trip, a design
// is found inside chat text, and bad or partial replies get a plain message.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const H = BD.handoff, A = BD.agent;
  const file = (type, o) => A.file(Object.assign(A.create(type), o || {}));
  const same = (a, b, msg) => assert.equal(JSON.stringify(a), JSON.stringify(b), msg);

  test('handoff: base64url round-trips every byte length', () => {
    for (let n = 0; n < 40; n++) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255);
      same([...H.fromB64(H.toB64(b))], [...b], `length ${n}`);
      assert.ok(!/[+/=]/.test(H.toB64(b)), 'url-safe');
    }
  });

  test('handoff: a link round-trips a bag and a top, compressed and plain', async () => {
    const vm = require('vm');
    for (const f of [file('pouch', { W: 300, name: 'Café pouch ✂' }), file('jersey')]) {
      const z = await H.encode(f);
      assert.ok(z.startsWith('z.'), 'compressed where CompressionStream exists');
      assert.ok(z.length < JSON.stringify(f).length * 0.7, `compressed is shorter: ${z.length}`);
      same(await H.decode(z), f, 'z round trip');
      const j = 'j.' + H.toB64(new TextEncoder().encode(JSON.stringify(f)));
      same(await H.decode(j), f, 'j round trip');
      const url = H.link(z, 'https://example.com/app/index.html#/design/d1');
      assert.equal(url, 'https://example.com/app/index.html#/import/' + z);
      const x = H.extract(`Here you go: ${url}. Enjoy!`);
      assert.ok(x.ok && x.kind === 'link' && x.payload === z, JSON.stringify(x).slice(0, 200));
      same((await H.read(`Open this:\n${url}\n`)).file, f, 'read decodes the link');
    }
    // Without CompressionStream the link is plain base64url JSON.
    const ctx = { BD: {}, TextEncoder, TextDecoder, Blob, Response };
    ctx.window = ctx; ctx.globalThis = ctx;
    vm.createContext(ctx);
    vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'handoff.js'), 'utf8'), ctx);
    const f = file('tote'), p = await ctx.BD.handoff.encode(f);
    assert.ok(p.startsWith('j.'), p.slice(0, 10));
    same(await ctx.BD.handoff.decode(p), f, 'plain fallback round trip');
    let msg = '';
    try { await ctx.BD.handoff.decode(await H.encode(f)); } catch (e) { msg = e.message; }
    assert.ok(/too old/.test(msg), 'no DecompressionStream says so: ' + msg);
  });

  test('handoff: bad links give a plain message', async () => {
    const z = await H.encode(file('pouch'));
    const why = async (p) => { try { await H.decode(p); return ''; } catch (e) { return e.message; } };
    assert.ok(/cut short|damaged/.test(await why(z.slice(0, Math.floor(z.length / 2)))), 'truncated');
    assert.ok(/isn't a Seam Allowance design link/.test(await why('hello')), 'not a link');
    assert.ok(/damaged/.test(await why('j.a$b')), 'bad characters');
    assert.ok(/only part of a design/.test(await why('j.' + H.toB64(new TextEncoder().encode('{"W":300}')))), 'partial');
  });

  test('handoff: finds the design in chat text', () => {
    const f = file('pouch', { W: 250 }), json = JSON.stringify(f, null, 2);
    const chat = (body) => `Sure! I made it wider.\n\n${body}\n\nLet me know if you want a pocket.`;
    let r = H.extract(chat('```json\n' + json + '\n```'));
    assert.ok(r.ok && r.kind === 'json', JSON.stringify(r).slice(0, 200));
    same(r.file, f, 'fenced block');
    r = H.extract(chat('```\n' + json + '\n```'));
    same(r.file, f, 'fence without a language');
    r = H.extract(chat(JSON.stringify(f)));
    same(r.file, f, 'bare object');
    r = H.extract(chat('```json\n' + JSON.stringify(f.design) + '\n```'));
    same(r.file, f, 'bare design gets wrapped in a file');
    // An example object first, the answer last: the last design wins.
    r = H.extract('Settings look like `{ "W": 10 }`.\n```json\n{"note": "x"}\n```\nFinal:\n```json\n' + json + '\n```');
    same(r.file, f, 'last design wins');
    // Braces inside strings don't confuse the bare-object scan.
    const named = file('pouch', { name: 'Odd } name {' });
    same(H.extract('ok ' + JSON.stringify(named) + ' done').file, named, 'braces in strings');
  });

  test('handoff: bad or partial replies get a plain message, never a design', () => {
    const json = JSON.stringify(file('pouch'), null, 2);
    const err = (t) => { const r = H.extract(t); assert.ok(!r.ok && !r.file, 'no design for ' + t.slice(0, 40)); return r.error; };
    assert.ok(/Paste/.test(err('   ')), 'empty');
    assert.ok(/no design in that text/.test(err('Sorry, I can\'t help with that.')), 'no JSON');
    assert.ok(/cut off/.test(err('```json\n' + json.slice(0, json.length / 2))), 'cut off in a fence');
    assert.ok(/cut off/.test(err('Here: ' + json.slice(0, 200))), 'cut off bare');
    assert.ok(/broken/.test(err('```json\n{ "style": "pouch", // wider\n "W": 300 }\n```')), 'comments in JSON');
    assert.ok(/only part of a design/.test(err('```json\n{ "W": 300, "H": 200 }\n```')), 'just some settings');
    assert.ok(/category/.test(err('```json\n{ "category": "hats", "style": "x" }\n```')), 'unknown category');
    assert.ok(/one \{ … \} object/.test(err('```json\n[1, 2]\n```')), 'an array');
  });

  test('handoff: review checks and compares without touching the Library or the open design', () => {
    const ST = BD.store, base = file('pouch'), open = BD.state;
    const n = [ST.lib.fabrics.length, ST.lib.fits.length, ST.lib.people.length].join();
    const wider = JSON.parse(JSON.stringify(base));
    wider.design.W += 50;
    // A fabric the Library doesn't have rides along; it must not join yet.
    wider.design.ap.fabricLibrary.push({ id: 'newShell', name: 'X-Pac VX21', kind: 'non-stretch', thickness: 0.4, width: 1400 });
    wider.design.shellFabric = 'newShell';
    const rv = H.review(wider, base);
    assert.ok(rv.check.ok, JSON.stringify(rv.check.errors));
    const w = rv.compare.settings.find((s) => s.key === 'W');
    assert.ok(w && w.to - w.from === 50 && w.mm, JSON.stringify(rv.compare.settings));
    assert.ok(rv.compare.pieces.changed.length, 'pieces changed');
    assert.equal([ST.lib.fabrics.length, ST.lib.fits.length, ST.lib.people.length].join(), n, 'Library unchanged');
    assert.ok(BD.state === open, 'open design unchanged');
    const bad = H.review({ app: 'bag-designer', version: 1, design: { style: 'pouch', seamFinish: 'glued' } }, base);
    assert.ok(!bad.check.ok && bad.check.errors[0].field === 'seamFinish' && !bad.compare, 'errors stop it');
    const top = H.review(file('jersey'), base);
    assert.ok(top.check.ok && !top.compare, 'a top is not compared with a bag');
  });

  test('handoff: tops can leave body measurements out', () => {
    const f = file('jersey');
    assert.ok(H.hasMeasurements(f) && !H.hasMeasurements(file('pouch')));
    const g = H.withoutMeasurements(f);
    assert.ok(!H.hasMeasurements(g), 'no measurements');
    assert.ok(!JSON.stringify(g.design.ap.profile).includes('chest') && !g.design.ap.profileId, 'no measurements or person id');
    assert.equal(g.design.ap.profile.block, f.design.ap.profile.block, 'keeps the block');
    assert.ok(H.hasMeasurements(f), 'the original is untouched');
    assert.ok(H.review(g, null).check.ok, 'still drafts, from standard measurements');
  });

  test('handoff: the prompt carries the primer, the design and the reply format', async () => {
    const f = file('pouch'), t = H.prompt(await H.primer(), f);
    assert.ok(t.startsWith('# Seam Allowance'), 'fallback primer off http');
    assert.ok(/```json\n\{/.test(t) && t.includes('"style": "pouch"'), 'design in a json block');
    assert.ok(/What I want:\n$/.test(t), 'ends ready for the request');
    same(H.extract(t).file, f, 'the copied text reads back as the same design');
    assert.ok(/don't have a design yet/.test(H.prompt('P', null)));
  });

  test('handoff: oversized links and inflate bombs are refused before they freeze the tab', async () => {
    const rejects = async (pr, re) => { let msg = null; try { await pr; } catch (e) { msg = e.message; } assert.ok(msg && re.test(msg), `rejected with ${re}: ${msg}`); };
    await rejects(H.decode('j.' + 'A'.repeat(H.MAX_LINK + 4)), /far longer than any design/);
    // A few kB of compressed zeros that would inflate to ~10 MB.
    const zeros = new Uint8Array(10 * 1000 * 1000);
    const z = await new Response(new Blob([zeros]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
    const bomb = 'z.' + H.toB64(new Uint8Array(z));
    assert.ok(bomb.length < H.MAX_LINK, 'the bomb itself is short');
    await rejects(H.decode(bomb), /far more than any design/);
  });

  test('handoff: build notes never leave the app; the design otherwise travels whole', () => {
    const f = file('pouch', { W: 280 });
    f.design.buildNotes = { worked: 'private', change: 'private', updated: 1 };
    const s = H.forSharing(f);
    assert.ok(!('buildNotes' in s.design), 'stripped');
    assert.ok('buildNotes' in f.design, 'the original is untouched');
    s.design.buildNotes = f.design.buildNotes;
    same(s, f, 'nothing else changed');
  });
};
