// docs/AGENTS.md (KEV-391), the primer any AI reads before helping design a
// bag: every command it shows runs, and every setting, choice, CLI command
// and call it names exists, so the primer can't drift from the app.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DOC = path.join(ROOT, 'docs', 'AGENTS.md');
const SEAM = path.join(ROOT, 'tools', 'seam.js');

module.exports = ({ load, test, assert }) => {
  const BD = load();
  const text = fs.readFileSync(DOC, 'utf8');
  const blocks = [...text.matchAll(/```bash\n([\s\S]*?)```/g)].map((m) => m[1]);
  const prose = text.replace(/```[\s\S]*?```/g, '');
  const ticks = [...prose.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);

  // The CLI's commands, read from its own help.
  const help = spawnSync('node', [SEAM, 'help'], { encoding: 'utf8' }).stdout;
  const COMMANDS = new Set([...help.matchAll(/^ {2}([a-z][a-z-]*)\b/gm)].map((m) => m[1]).concat('help'));

  const d = BD.agent.describe();
  const prop = (key) => key.split('.').reduce((o, k) => o && o.properties && o.properties[k], d);
  const choices = new Set(Object.values(d.properties).flatMap((p) => p.enum || []).map(String));
  const maker = BD.store.maker();
  const makerKey = (key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' && k in o ? o[k] : undefined), maker) !== undefined;
  const CHECK_FIELDS = Object.keys(BD.agent.check(BD.agent.create('pouch'))).concat('field', 'problem', 'fix');
  const call = (s) => s.replace(/\(\)$/, '').split('.').reduce((o, k) => o && o[k], { BD });

  test('AGENTS.md: every command it shows is a CLI command and runs cleanly', () => {
    const lines = blocks.join('\n').split('\n').map((l) => l.replace(/\s+#.*$/, '').trim()).filter(Boolean);
    assert.ok(lines.length >= 8, `only ${lines.length} commands found`);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seam-primer-'));
    try {
      for (const line of lines) {
        const m = line.match(/^node tools\/seam\.js\s+(\S+)(.*)$/);
        assert.ok(m, `not a seam.js command: ${line}`);
        assert.ok(COMMANDS.has(m[1]), `"${m[1]}" is not a seam.js command`);
        // Run as a shell would split it: single-quoted args stay whole.
        const args = [...m[2].matchAll(/(?:[^\s']+|'[^']*')+/g)].map((a) => a[0].replace(/'/g, ''));
        const r = spawnSync('node', [SEAM, m[1]].concat(args), { cwd: dir, encoding: 'utf8' });
        assert.equal(r.status, 0, `${line}\n${(r.stdout || '').slice(0, 400)}${r.stderr || ''}`);
        if (m[1] !== 'help') assert.ok(!JSON.parse(r.stdout).error, `${line}: ${r.stdout.slice(0, 300)}`);
      }
      assert.ok(fs.existsSync(path.join(dir, 'Untitled-pouch.pdf')), 'the loop ends with a PDF');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  test('AGENTS.md: every setting, choice and call it names exists', () => {
    const unknown = [];
    for (const t of ticks) {
      if (/^[\d#]/.test(t) && choices.has(t)) continue;                 // a choice such as #8
      if (/^\d/.test(t)) { assert.ok(BD.units.parse(t, 'mm') > 0, `"${t}" is not a length`); continue; }
      if (/^[\w.]+\/[\w./]+$/.test(t)) { assert.ok(fs.existsSync(path.join(ROOT, t)), `${t} does not exist`); continue; }
      if (/^BD\.\w+$/.test(t)) { assert.ok(call(t), `${t} does not exist`); continue; }
      if (/\(\)$/.test(t)) { assert.ok(typeof call(t) === 'function', `${t} is not a function`); continue; }
      const cmd = t.match(/^([a-z]+)(?: (.+))?$/);
      if (cmd && COMMANDS.has(cmd[1]) && cmd[2]) {                      // `new backpack`, `describe shellFabric`
        if (cmd[1] === 'describe') assert.ok(prop(cmd[2]), `describe ${cmd[2]}: not a setting`);
        if (cmd[1] === 'new') assert.ok(cmd[2] === 'backpack' || d['x-types'].bags.concat(d['x-types'].apparel).includes(cmd[2]), `new ${cmd[2]}`);
        continue;
      }
      const kv = t.match(/^([\w.]+)=(.*)$/);
      if (kv) {
        const pr = prop(kv[1]);
        assert.ok(pr, `"${kv[1]}" (in \`${t}\`) is not a setting`);
        const v = kv[2].replace(/^'|'$/g, '');
        if (pr.enum) assert.ok(pr.enum.map(String).includes(v), `${kv[1]} has no choice "${v}"`);
        else if (pr.type === 'boolean') assert.ok(/^(true|false)$/.test(v), `${t}: not true or false`);
        else if (pr.type === 'number' && pr['x-unit'] === 'mm') assert.ok(BD.units.parse(v, 'mm') > 0, `${t}: not a length`);
        else JSON.parse(v);
        continue;
      }
      if (COMMANDS.has(t)) continue;
      if (/^[A-Za-z][\w.]*$/.test(t) && (prop(t) || choices.has(t) || COMMANDS.has(t) || makerKey(t))) continue;
      if (CHECK_FIELDS.includes(t)) continue;
      if (/^x-\w+$/.test(t) && JSON.stringify(d).includes(`"${t}"`)) continue;   // describe's annotations
      unknown.push(t);
    }
    assert.ok(!unknown.length, `not a setting, choice, command or call: ${unknown.map((t) => '`' + t + '`').join(', ')}`);
    // The things the primer leans on are named in it.
    for (const k of ['W', 'H', 'D', 'sa', 'zipSize', 'seamFinish', 'clamshell', 'organiser', 'faceSplit', 'frontInset', 'strap'])
      assert.ok(ticks.includes(k) || ticks.some((t) => t.startsWith(k + '=')), `the primer should name ${k}`);
    for (const c of COMMANDS) assert.ok(text.includes(`seam.js ${c}`) || ticks.includes(c), `the primer should show ${c}`);
  });
};
