#!/usr/bin/env node
// Stamps sw.js's VERSION with a short hash of what deploys (index.html, css/, js/, the manifest
// and icons/), so a deploy that changes the app ships a byte-different worker: browsers install it,
// it re-fetches the shell and drops the old cache (KEV-398). Run before merging to main:
//   node tools/sw-version.js           stamp it
//   node tools/sw-version.js --check   exit 1 when the stamp is stale
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const SW = path.join(ROOT, 'sw.js');
const walk = (p) => fs.statSync(p).isDirectory() ? fs.readdirSync(p).sort().flatMap((f) => walk(path.join(p, f))) : [p];
const files = ['index.html', 'manifest.webmanifest', 'css', 'js', 'icons'].flatMap((f) => walk(path.join(ROOT, f)));
const h = crypto.createHash('sha256');
for (const f of files) h.update(path.relative(ROOT, f)).update('\0').update(fs.readFileSync(f)).update('\0');
const version = h.digest('hex').slice(0, 10);

const src = fs.readFileSync(SW, 'utf8');
const now = (src.match(/^const VERSION = '([^']*)';/m) || [])[1];
if (process.argv.includes('--check')) {
  console.log(now === version ? `sw.js VERSION ${now} is current` : `sw.js VERSION ${now} is stale; shell hash is ${version}`);
  process.exit(now === version ? 0 : 1);
}
fs.writeFileSync(SW, src.replace(/^const VERSION = '[^']*';/m, `const VERSION = '${version}';`));
console.log(`sw.js VERSION ${now} → ${version}`);
