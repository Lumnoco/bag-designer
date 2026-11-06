#!/usr/bin/env node
// Install/offline check (KEV-398; dev only, not part of `node tests/run.js`). Copies what Vercel
// deploys (per .vercelignore) to a temp folder, serves it the way Vercel does
// (cache-control: max-age=0, must-revalidate) and drives Chromium through:
//   1. the service worker registers and controls the page; the manifest parses and Chrome
//      reports no installability errors;
//   2. with the server stopped, the page (and a #/ route) still loads from the cache;
//   3. a changed file is served on the next online load even with the same VERSION;
//   4. after a file change plus a VERSION bump, the new worker takes over, the old cache is gone
//      and offline loads serve the new file;
//   5. file:// loads with no worker, no manifest link and no console errors.
//   node tools/pwa-check.js
// Needs Playwright with Chromium. Exit code 1 when any check fails.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'seam-pwa-'));
const deployed = fs.readFileSync(path.join(ROOT, '.vercelignore'), 'utf8').split('\n')
  .filter((l) => l.startsWith('!/')).map((l) => l.slice(2));
for (const f of deployed) fs.cpSync(path.join(ROOT, f), path.join(DIR, f), { recursive: true });

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let server;
function serve(port) {
  server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(DIR, p);
    if (!f.startsWith(DIR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'public, max-age=0, must-revalidate' });
    res.end(fs.readFileSync(f));
  });
  return new Promise((r) => server.listen(port || 0, '127.0.0.1', () => r(server.address().port)));
}
const stop = () => new Promise((r) => { server.closeAllConnections(); server.close(r); });

let failed = 0;
const check = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) failed++; };
const bump = (rel, text) => fs.appendFileSync(path.join(DIR, rel), text);
const setVersion = (v) => { const f = path.join(DIR, 'sw.js'); fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/^const VERSION = '[^']*';/m, `const VERSION = '${v}';`)); };
const fetchText = (page, u) => page.evaluate((u) => fetch(u).then((r) => r.text()), u);

(async () => {
  const port = await serve();
  const URL0 = `http://127.0.0.1:${port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // 1. registers, controls, manifest
  await page.goto(URL0);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  check(await page.evaluate(() => !!navigator.serviceWorker.controller), 'service worker controls the page');
  const v1 = await page.evaluate(() => caches.keys());
  check(v1.length === 1 && /^seam-allowance-/.test(v1[0]), 'one app cache: ' + v1.join(', '));
  const cdp = await ctx.newCDPSession(page);
  const man = await cdp.send('Page.getAppManifest');
  check(man.errors.length === 0 && /manifest\.webmanifest$/.test(man.url), 'manifest parses with no errors');
  const parsed = JSON.parse(man.data);
  check(parsed.name === 'Seam Allowance' && parsed.display === 'standalone' && parsed.start_url === './', 'manifest name/display/start_url');
  for (const ic of parsed.icons) {
    const st = await page.evaluate((u) => fetch(u).then((r) => r.status + ' ' + r.headers.get('content-type')), ic.src);
    check(/^200 image\//.test(st), `icon ${ic.src} (${ic.sizes}, ${ic.purpose}) → ${st}`);
  }
  try {
    const inst = await cdp.send('Page.getInstallabilityErrors');
    check(inst.installabilityErrors.length === 0, 'Chrome installability errors: ' + (JSON.stringify(inst.installabilityErrors.map((e) => e.errorId)) || '[]'));
  } catch (e) { console.log('skip installability (' + e.message + ')'); }

  // 2. offline
  await stop();
  await page.reload();
  check(await page.evaluate(() => !!(window.BD && document.querySelector('.hubnav') && document.querySelector('#hub').children.length)), 'offline: Home renders from cache');
  await page.goto(URL0 + '#/fabrics');
  check(await page.evaluate(() => document.querySelector('[data-nav="fabrics"]').classList.contains('on')), 'offline: #/fabrics route renders');

  // 3. same VERSION, changed file → network-first serves it online
  await serve(port);
  bump('js/pwa.js', '\n// MARK-A\n');
  await page.reload();
  check((await fetchText(page, 'js/pwa.js')).includes('MARK-A'), 'online: changed js/pwa.js served without a VERSION bump');

  // 4. changed file + VERSION bump → new worker, old cache dropped, offline serves the new file
  bump('css/app.css', '\n/* MARK-B */\n');
  setVersion('check-2');
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await page.waitForFunction(() => caches.keys().then((k) => k.length === 1 && k[0] === 'seam-allowance-check-2'), null, { timeout: 15000 })
    .then(() => check(true, 'new VERSION installed; old cache deleted'), () => check(false, 'new VERSION installed; old cache deleted'));
  await page.reload();
  await stop();
  await page.reload();
  check((await fetchText(page, 'css/app.css')).includes('MARK-B'), 'offline after bump: new css/app.css served from cache');
  check((await fetchText(page, 'js/pwa.js')).includes('MARK-A'), 'offline after bump: new js/pwa.js served from cache');
  check(await page.evaluate(() => !!window.BD), 'offline after bump: app loads');
  check(errors.length === 0, 'no page errors over http' + (errors.length ? ': ' + errors.join(' | ') : ''));

  // 5. file:// unchanged
  const fpage = await browser.newPage();
  const ferr = [];
  fpage.on('pageerror', (e) => ferr.push(e.message));
  fpage.on('console', (m) => { if (m.type() === 'error') ferr.push(m.text()); });
  await fpage.goto('file://' + path.join(ROOT, 'index.html'));
  await fpage.waitForTimeout(500);
  const f = await fpage.evaluate(() => ({ bd: !!window.BD, sw: !!(navigator.serviceWorker && navigator.serviceWorker.controller), man: !!document.querySelector('link[rel=manifest]'), hint: !!document.querySelector('.install') }));
  check(f.bd && !f.sw && !f.man && !f.hint, 'file://: app loads with no worker, manifest link or install hint');
  check(ferr.length === 0, 'file://: no console errors' + (ferr.length ? ': ' + ferr.join(' | ') : ''));

  await browser.close();
  fs.rmSync(DIR, { recursive: true, force: true });
  console.log(failed ? `${failed} check(s) failed` : 'all PWA checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
