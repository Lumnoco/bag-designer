#!/usr/bin/env node
// Seam Allowance from the command line, for an AI (or a person) working on a
// design file. Every command prints JSON; every number is millimetres. The
// app does all the sizes, totals and checks (BD.agent in js/agent.js).
//
//   node tools/seam.js help
const fs = require('fs');
const path = require('path');
const { ROOT, load } = require('./load');

const HELP = `Seam Allowance command line. Lengths are millimetres; a length you set may
carry a unit instead ("10in", "3 5/8in", "25cm").

  describe [key]                    JSON Schema of a design (or one setting)
  new <type> <file>                 start a design: pouch, tote, rolltop, sling, hippack;
                                    jersey, vest, thermal
  set <file> key=value [...]        change settings (dotted keys: ap.zip=half,
                                    pockets='[{"type":"slip",...}]'), then check
  check <file>                      errors and warnings, each { field, problem, fix };
                                    exits 1 if there are errors
  summary <file>                    pieces, finished and inside size, volume,
                                    yardage, zipper/webbing totals, seam checks
  fits <file> [name=]LxWxH[unit] …  does each item fit inside, with how much room
  starts                            starting points by use (toiletry, cameraCube, …),
                                    each with its settings and why
  start <id> <file> [items…]        start a design from one; with items, sized to fit
  size-for <file> items… [--snug=easy] [--write]
                                    the inside size and W/H/D the items need, with
                                    room (an item may end :snug, :easy or :roomy);
                                    --write saves the sizes and items to the file
  preview <file> [dir]              write <name>-pieces.svg (1:1) and <name>-mockup.svg
  pdf <file> [out.pdf] [--spec]     write the pattern PDF (or the spec sheet);
                                    refuses while check has errors (--force to override)
  sew <file>                        sew the pieces up on paper: every edge sewn once,
                                    finished or an opening; ends and notches meet; it
                                    closes into a bag. Problems are { seam|piece,
                                    problem, fix }; exits 1 if there are errors
  steps <file> [n]                  the sewing steps in order (bags); with n, step n,
                                    the next step and what's done and left
  compare <a> <b> [--no-shapers]    what changed from a to b, and the settings
                                    that shape each changed piece

A design file is what the app's File → Save as file writes; open it in the app
with File → Open file….`;

const out = (o) => process.stdout.write(JSON.stringify(o, null, 2) + '\n');
// Exit codes are set, not forced: process.exit() right after a write can cut off
// long JSON going into a pipe. fail() unwinds to the catch at the bottom.
class Exit extends Error { constructor(code) { super('exit'); this.code = code; } }
function fail(msg, code) { out({ error: msg }); throw new Exit(code || 2); }
const done = (code) => { process.exitCode = code; };

function readDesign(file) {
  if (!file) fail('Give a design file.');
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { fail(`Can't read ${file}: ${e.message}`); }
  return raw;
}
const write = (file, data) => fs.writeFileSync(file, typeof data === 'string' || data instanceof Uint8Array ? data : JSON.stringify(data, null, 2) + '\n');
const base = (file, p) => (p && p.name ? p.name.replace(/[^\w.-]+/g, '-').replace(/^-|-$/g, '') : '') || path.basename(file, '.json');

// "phone=160x78x9", "8x4x2in", "16 x 8 x 1 cm", "camera=130x100x90:snug" → { name, L, W, H[, snug] } in mm.
function parseItem(BD, s, i) {
  const sn = String(s).match(/:(snug|easy|roomy)\s*$/);
  if (sn) s = String(s).slice(0, sn.index);
  const m = String(s).match(/^(?:([^=]+)=)?\s*(.+)$/);
  const unit = (m[2].match(/(mm|cm|m|in|")\s*$/) || [])[1];
  const dims = m[2].replace(/(mm|cm|m|in|")\s*$/, '').split(/\s*[x×*]\s*/i).map((d) => BD.units.parse(d + (unit || 'mm'), 'mm'));
  return Object.assign({ name: m[1] ? m[1].trim() : `Item ${i + 1}`, L: dims[0], W: dims[1], H: dims[2] }, sn ? { snug: sn[1] } : {});
}

(async () => {
  const args = process.argv.slice(2), flags = new Set(args.filter((a) => /^--/.test(a))), pos = args.filter((a) => !/^--/.test(a));
  const opt = (k) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : undefined; };
  const cmd = pos.shift();
  if (!cmd || cmd === 'help' || flags.has('--help')) { process.stdout.write(HELP + '\n'); return; }
  const BD = load(), A = BD.agent;

  switch (cmd) {
    case 'describe': {
      const d = A.describe();
      if (!pos[0]) return out(d);
      const pr = pos[0].split('.').reduce((o, k) => o && ((o.properties && o.properties[k]) || (o.items && o.items.properties && o.items.properties[k])), d);
      return pr ? out(Object.assign({ key: pos[0] }, pr)) : fail(`"${pos[0]}" is not a setting.`);
    }
    case 'new': {
      const [type, file] = pos;
      if (!type || !file) fail('Usage: new <type> <file>');
      let p;
      try { p = A.create(type); } catch (e) { fail(e.message); }
      write(file, A.file(p));
      return out({ wrote: file, type, check: A.check(p) });
    }
    case 'set': {
      const file = pos.shift();
      let p = A.design(readDesign(file));
      const changed = [];
      for (const kv of pos) {
        const i = kv.indexOf('=');
        if (i < 1) fail(`Use key=value, not "${kv}".`);
        const key = kv.slice(0, i);
        try { p = A.set(p, key, kv.slice(i + 1)); } catch (e) { fail(e.message); }
        changed.push({ key, value: key.split('.').reduce((o, k) => (o == null ? o : o[k]), p) });
      }
      write(file, A.file(p));
      const c = A.check(p);
      out({ wrote: file, changed, check: c });
      return done(c.ok ? 0 : 1);
    }
    case 'check': {
      const c = A.check(readDesign(pos[0]));
      out(c);
      return done(c.ok ? 0 : 1);
    }
    case 'summary': return out(A.summary(readDesign(pos[0])));
    case 'fits': {
      const raw = readDesign(pos.shift());
      if (!pos.length) fail('Give items as LxWxH (mm, or add a unit: 8x4x1in).');
      const r = A.fits(raw, pos.map((s, i) => parseItem(BD, s, i)));
      out(r);
      return done(r.error ? 2 : r.items.every((x) => x.fits) ? 0 : 1);
    }
    case 'starts': return out(A.starts());
    case 'start': {
      const [id, file, ...items] = pos;
      if (!id || !file) fail('Usage: start <id> <file> [items…]. Run starts for the ids.');
      let p;
      try { p = A.start(id, items.map((s, i) => parseItem(BD, s, i)), { snug: opt('snug') }); } catch (e) { fail(e.message); }
      write(file, A.file(p));
      const st = A.starts().find((x) => x.id === id);
      const size = Object.fromEntries(Object.entries(A.summary(p).finished).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 10) / 10 : v]));
      return out({ wrote: file, start: id, why: st.why, size, check: A.check(p) });
    }
    case 'size-for': {
      const file = pos.shift();
      const p = A.design(readDesign(file));
      if (!pos.length) fail('Give items as LxWxH (mm, or add a unit: 8x4x1in), optionally ending :snug, :easy or :roomy.');
      const r = A.sizeFor(p, pos.map((s, i) => parseItem(BD, s, i)), { snug: opt('snug') });
      if (r.error) fail(r.error);
      const res = Object.assign({}, r);
      delete res.design;
      if (flags.has('--write')) { write(file, A.file(r.design)); res.wrote = file; res.check = A.check(r.design); }
      return out(res);
    }
    case 'preview': {
      const file = pos[0], dir = pos[1] || path.dirname(file), p = A.design(readDesign(file));
      const css = fs.readFileSync(path.join(ROOT, 'css', 'app.css'), 'utf8');
      const v = A.preview(p, { css });
      if (v.error) fail(v.error);
      fs.mkdirSync(dir, { recursive: true });
      const name = base(file, p), files = [path.join(dir, name + '-pieces.svg')];
      write(files[0], v.pieces);
      if (v.mockup) { files.push(path.join(dir, name + '-mockup.svg')); write(files[1], v.mockup); }
      return out({ wrote: files });
    }
    case 'pdf': {
      const file = pos[0], p = A.design(readDesign(file)), spec = flags.has('--spec');
      const c = A.check(p);
      if (!c.ok && !flags.has('--force')) { out({ error: 'The design has errors; fix them first (or use --force).', check: c }); return done(1); }
      const dest = pos[1] || path.join(path.dirname(file), base(file, p) + (spec ? '-spec' : '') + '.pdf');
      const buf = Buffer.from(await A.pdf(p, spec ? 'spec' : 'pattern'));
      write(dest, buf);
      return out({ wrote: dest, bytes: buf.length, paper: p.paper, check: { ok: c.ok, errors: c.errors.length, warnings: c.warnings.length, seams: c.seams } });
    }
    case 'sew': {
      const r = A.sew(readDesign(pos[0]));
      out(r);
      return done(r.ok ? 0 : 1);
    }
    case 'steps': {
      const r = A.steps(readDesign(pos[0]), pos[1]);
      out(r);
      return done(r.error ? 2 : 0);
    }
    case 'compare': {
      if (pos.length < 2) fail('Usage: compare <a> <b>');
      return out(A.compare(readDesign(pos[0]), readDesign(pos[1]), { shapers: !flags.has('--no-shapers') }));
    }
    default: fail(`Unknown command "${cmd}". Run: node tools/seam.js help`);
  }
})().catch((e) => {
  if (e instanceof Exit) return done(e.code);
  out({ error: String(e && e.stack || e) });
  done(2);
});
