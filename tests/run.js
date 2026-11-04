#!/usr/bin/env node
// Dependency-free test runner. Loads the app's scripts (tools/load.js: the
// list index.html uses, minus DOM glue) into a VM context and runs tests.
//   node tests/run.js            run all tests
//   node tests/run.js --update   rewrite snapshots
//   node tests/run.js apparel    run tests whose name contains "apparel"
const fs = require('fs');
const path = require('path');
const { load } = require('../tools/load');

const args = process.argv.slice(2);
const UPDATE = args.includes('--update');
const FILTER = args.find((a) => !a.startsWith('--')) || '';
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

class AssertionError extends Error {}
const assert = {
  ok(v, msg) { if (!v) throw new AssertionError(msg || 'expected truthy'); },
  near(a, b, tol, msg) { if (!(Math.abs(a - b) <= tol)) throw new AssertionError(`${msg || 'values differ'}: ${a.toFixed(3)} vs ${b.toFixed(3)} (tol ${tol})`); },
  equal(a, b, msg) { if (a !== b) throw new AssertionError(`${msg || 'not equal'}: ${a} !== ${b}`); }
};

// Snapshot helper: deep-compares JSON-able data against tests/<name>.snapshot.json
function snapshot(name, data) {
  const file = path.join(__dirname, name + '.snapshot.json');
  const text = JSON.stringify(data, null, 1);
  if (UPDATE || !fs.existsSync(file)) { fs.writeFileSync(file, text + '\n'); return 'written'; }
  const old = fs.readFileSync(file, 'utf8').trim();
  if (old !== text) {
    const a = old.split('\n'), b = text.split('\n');
    const i = a.findIndex((l, k) => l !== b[k]);
    throw new AssertionError(`snapshot ${name} differs at line ${i + 1}:\n  - ${a[i]}\n  + ${b[i]}\n(run with --update if intended)`);
  }
  return 'ok';
}

const ctx = { load, test, assert, snapshot };
for (const f of fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js')).sort()) require(path.join(__dirname, f))(ctx);

(async () => {
  let pass = 0, fail = 0;
  for (const t of tests.filter((t) => t.name.includes(FILTER))) {
    try {
      const r = await t.fn();
      pass++;
      console.log(`  ok   ${t.name}${r ? ' (' + r + ')' : ''}`);
    } catch (e) {
      fail++;
      console.log(`  FAIL ${t.name}\n       ${String(e && e.stack || e).split('\n').slice(0, e instanceof AssertionError ? 6 : 4).join('\n       ')}`);
    }
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
