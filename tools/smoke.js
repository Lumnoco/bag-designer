#!/usr/bin/env node
// Browser smoke pass (dev only; not part of `node tests/run.js` and never loaded by the app).
// Serves the repo, then drives Home, the Library, a pouch, a sling (clamshell +
// organiser) and a jersey through the piece inspector, 3D preview, Make dialog,
// a sheet, PDF export and the projector, at several window widths. Reports page
// errors, horizontal overflow, failed checks and (with axe-core installed) axe
// violations; saves a screenshot per screen.
//
//   node tools/smoke.js                                  chromium at 1280,1024,760,390
//   node tools/smoke.js --browser all                    chromium, firefox and webkit
//   node tools/smoke.js --browser webkit --widths 390
//   node tools/smoke.js --axe path/to/axe.min.js         (else require.resolve('axe-core'))
//   node tools/smoke.js --out /tmp/shots
//   node tools/smoke.js --scheme dark                    (prefers-color-scheme for the run)
//
// Needs Playwright with its browsers (`npm i -g playwright && npx playwright install`).
// Exit code 1 when any check fails.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const arg = (name, dflt) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : dflt; };
const BROWSERS = (arg('browser', 'chromium') === 'all' ? 'chromium,firefox,webkit' : arg('browser', 'chromium')).split(',');
const WIDTHS = arg('widths', '1280,1024,760,390').split(',').map(Number);
const SCHEME = arg('scheme', 'light');
const OUT = arg('out', path.join(require('os').tmpdir(), 'seam-smoke'));
let AXE = arg('axe', '');
if (!AXE) try { AXE = require.resolve('axe-core/axe.min.js'); } catch (e) { AXE = ''; }

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
function serve() {
  const srv = http.createServer((req, res) => {
    const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv)));
}

async function main() {
  const pw = require('playwright');
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}/`;
  fs.mkdirSync(OUT, { recursive: true });
  const fails = [], notes = [], axeHits = {};
  for (const bn of BROWSERS) {
    let browser;
    try { browser = await pw[bn].launch(); } catch (e) { fails.push(`${bn}: could not launch (${e.message.split('\n')[0]})`); continue; }
    for (const w of WIDTHS) {
      const ctx = await browser.newContext({ viewport: { width: w, height: w < 500 ? 844 : 860 }, acceptDownloads: true, colorScheme: SCHEME });
      const pg = await ctx.newPage();
      const tag = `${bn}@${w}` + (SCHEME === 'light' ? '' : '-' + SCHEME);
      const errs = [];
      pg.on('pageerror', (e) => errs.push(e.message));
      pg.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
      const check = (ok, what) => { if (!ok) fails.push(`${tag}: ${what}`); };
      const shot = (name) => pg.screenshot({ path: path.join(OUT, `${tag}-${name}.png`) }).catch(() => {});
      async function overflow(name) {
        const o = await pg.evaluate(() => {
          const W = document.documentElement.clientWidth, wide = [];
          if (document.documentElement.scrollWidth > W + 1) {
            for (const el of document.querySelectorAll('body *')) {
              const r = el.getBoundingClientRect();
              if (r.right > W + 1 && r.width && getComputedStyle(el).position !== 'fixed' && !el.closest('.canvas, .tbl-wrap, .tabs, .rail')) wide.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + [...el.classList].join('.')) + ' → ' + Math.round(r.right));
            }
          }
          return { sw: document.documentElement.scrollWidth, W, wide: wide.slice(0, 4) };
        });
        check(o.sw <= o.W + 1, `${name}: page scrolls sideways (${o.sw} > ${o.W}) ${o.wide.join(', ')}`);
      }
      async function axe(name) {
        if (!AXE) return;
        await pg.addScriptTag({ path: AXE });
        const v = await pg.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations
          .map((x) => ({ id: x.id, impact: x.impact, n: x.nodes.length, t: x.nodes.slice(0, 3).map((n) => n.target.join(' ')) })));
        for (const x of v) {
          const k = `${x.id} (${x.impact})`;
          axeHits[k] = axeHits[k] || new Set();
          axeHits[k].add(`${name}: ${x.n}× e.g. ${x.t.join(' | ')}`);
        }
      }
      // The step holding a field: click through the rail until the sidebar shows it.
      async function setField(key, value) {
        const groups = await pg.$$eval('#rail [data-group]', (b) => b.map((x) => x.dataset.group));
        for (const g of groups) {
          await pg.click(`#rail [data-group="${g}"]`);
          const f = pg.locator(`#sidebar [data-key="${key}"]`).first();
          if (!(await f.count())) continue;
          await pg.evaluate((k) => { const t = document.querySelector(`#sidebar [data-key="${k}"]`); const d = t.closest('details'); if (d) d.open = true; }, key);
          if (typeof value === 'boolean') await f.setChecked(value);
          else if (await f.evaluate((x) => x.tagName === 'SELECT')) await f.selectOption(String(value));
          else { await f.fill(String(value)); await f.press('Tab'); }
          await pg.waitForTimeout(50);
          return true;
        }
        check(false, `no field ${key}`);
        return false;
      }
      async function design(type, name, setup) {
        await pg.goto(base + '#/');
        await pg.click(`[data-new="${type}"]`);
        await pg.waitForSelector('#pattern .piece');
        if (setup) await setup();
        await pg.waitForTimeout(100);
        check(!(await pg.locator('#warnings .warn', { hasText: 'Could not build' }).count()), `${name}: build error`);
        await overflow(name);
        await shot(name);
        await axe(name);
        // Piece inspector: click a piece, Escape closes; Enter on a focused piece opens it and moves focus in.
        const pc = pg.locator('#pattern .piece').first();
        await pc.click({ force: true });
        check(await pg.isVisible('#inspector'), `${name}: inspector opens on click`);
        await overflow(name + ' inspector');
        await shot(name + '-inspector');
        if (w === WIDTHS[0]) await axe(name + ' inspector');
        await pg.keyboard.press('Escape');
        check(!(await pg.isVisible('#inspector')), `${name}: Escape closes the inspector`);
        await pc.focus();
        await pg.keyboard.press('Enter');
        check(await pg.isVisible('#inspector'), `${name}: Enter on a piece opens the inspector`);
        check(await pg.evaluate(() => !!document.activeElement.closest('#inspector')), `${name}: focus moves into the inspector`);
        await pg.keyboard.press('Escape');
        check(await pg.evaluate(() => !!(document.activeElement.closest && document.activeElement.closest('.piece'))), `${name}: Escape returns focus to the piece`);
        await pc.focus();
        await pg.keyboard.press(' ');
        check(await pg.isVisible('#inspector'), `${name}: Space on a piece opens the inspector`);
        await pg.keyboard.press('Escape');
      }

      // Feature support the CSS relies on.
      await pg.goto(base + '#/');
      const feat = await pg.evaluate(() => ({ has: CSS.supports('selector(:has(a))'), clamp: CSS.supports('-webkit-line-clamp', '2'), dialog: typeof HTMLDialogElement === 'function', mix: CSS.supports('color', 'color-mix(in srgb, red 50%, blue)') }));
      if (w === WIDTHS[0]) notes.push(`${bn}: :has ${feat.has}, line-clamp ${feat.clamp}, <dialog> ${feat.dialog}, color-mix ${feat.mix}`);
      check(feat.has && feat.clamp && feat.dialog, `missing CSS/HTML feature ${JSON.stringify(feat)}`);

      // Home and Library.
      await pg.waitForSelector('[data-new]');
      await overflow('home'); await shot('home'); await axe('home');
      for (const lib of ['people', 'fabrics', 'fits']) {
        await pg.goto(base + '#/' + lib);
        await pg.waitForTimeout(150);
        check(await pg.locator('#hub').evaluate((h) => h.textContent.trim().length > 0), `${lib}: page is empty`);
        await overflow(lib); await shot(lib); await axe(lib);
      }

      await design('bags:pouch', 'pouch');
      // 3D preview: drag turns it; arrow keys turn it.
      const m3 = pg.locator('#mockup svg.m3');
      if (await m3.count() && await m3.isVisible()) {
        const before = await m3.innerHTML(), bx = await m3.boundingBox();
        await pg.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2);
        await pg.mouse.down(); await pg.mouse.move(bx.x + bx.width / 2 + 40, bx.y + bx.height / 2 + 10, { steps: 5 }); await pg.mouse.up();
        await pg.waitForTimeout(100);
        check((await m3.innerHTML()) !== before, 'pouch: dragging the 3D preview turns it');
        const b2 = await m3.innerHTML();
        await m3.focus(); await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(100);
        check((await m3.innerHTML()) !== b2, 'pouch: arrow key turns the 3D preview');
      } else if (w >= 760) check(false, 'pouch: no 3D preview shown');
      else notes.push(`${tag}: 3D preview not visible at this width`);

      // A sheet: the first step with a sheet link.
      let sheet = false;
      for (const g of await pg.$$eval('#rail [data-group]', (b) => b.map((x) => x.dataset.group))) {
        await pg.click(`#rail [data-group="${g}"]`);
        const l = pg.locator('#sidebar [data-sheet]').first();
        if (!(await l.count())) continue;
        await l.click();
        sheet = await pg.evaluate(() => document.getElementById('sheet').open);
        await overflow('sheet'); await shot('sheet'); if (w === WIDTHS[0]) await axe('sheet');
        await pg.keyboard.press('Escape');
        check(!(await pg.evaluate(() => document.getElementById('sheet').open)), 'sheet: Escape closes it');
        break;
      }
      check(sheet, 'pouch: a sheet opens from its step');

      // Make dialog, PDF download, projector.
      await pg.click('header [data-make]');
      check(await pg.evaluate(() => document.getElementById('make').open), 'Make dialog opens');
      await overflow('make'); await shot('make'); if (w === WIDTHS[0]) await axe('make');
      const dl = pg.waitForEvent('download', { timeout: 20000 }).catch(() => null);
      await pg.click('#btnPdf');
      const d = await dl;
      check(d && /\.pdf$/i.test(d.suggestedFilename()), 'PDF export fires a .pdf download');
      if (d) { const p = await d.path().catch(() => null); check(p && fs.readFileSync(p, 'latin1').startsWith('%PDF'), 'PDF download is a PDF'); }
      await pg.keyboard.press('Escape');
      check(!(await pg.evaluate(() => document.getElementById('make').open)), 'Escape closes the Make dialog');
      await pg.click('header [data-make]');
      await pg.click('#btnProjector');
      await pg.waitForTimeout(300);
      check(await pg.isVisible('.projector'), 'projector opens');
      check(await pg.evaluate(() => !!document.activeElement.closest('.projector')), 'focus moves into the projector');
      await shot('projector');
      if (w === WIDTHS[0]) await axe('projector');
      // Leave fullscreen first if the browser entered it, then Escape closes the projector.
      await pg.evaluate(() => document.fullscreenElement && document.exitFullscreen()).catch(() => {});
      await pg.keyboard.press('Escape');
      await pg.waitForTimeout(200);
      check(!(await pg.isVisible('.projector')), 'Escape closes the projector');
      check(await pg.evaluate(() => document.activeElement !== document.body), 'focus returns from the projector');

      // Output tabs: arrow keys move between them; inch boxes keep the full keyboard (for 1/2).
      await pg.focus('[data-tab="pattern"]');
      await pg.keyboard.press('ArrowRight');
      check(await pg.evaluate(() => document.activeElement.dataset.tab === 'cutlist' && document.activeElement.getAttribute('aria-selected') === 'true' && !document.getElementById('tab-cutlist').hidden), 'ArrowRight moves to the next output tab');
      await pg.keyboard.press('ArrowLeft');
      await pg.click('#rail [data-group="size"]');
      check(await pg.evaluate(() => document.querySelector('#sidebar [data-key="W"]').getAttribute('inputmode') === null), 'inch length boxes keep the full keyboard');

      await design('bags:sling', 'sling', async () => { await setField('clamshell', true); await setField('organiser', true); });
      check(await pg.evaluate(() => BD.state.clamshell && BD.state.organiser), 'sling: clamshell and organiser on');
      await design('apparel:jersey', 'jersey');

      // Keyboard: Tab from the top reaches the steps and the pieces.
      await pg.goto(base + '#/'); await pg.click('[data-new="bags:pouch"]'); await pg.waitForSelector('#pattern .piece');
      await pg.evaluate(() => { document.activeElement.blur(); window.scrollTo(0, 0); });
      const seen = [];
      for (let i = 0; i < 80; i++) {
        await pg.keyboard.press('Tab');
        seen.push(await pg.evaluate(() => { const a = document.activeElement; return a.closest('#rail') ? 'rail' : a.closest('#sidebar') ? 'sidebar' : a.closest('#pattern .piece') ? 'piece' : a.closest('#mockup') ? 'mockup' : a.tagName; }));
      }
      // WebKit only tabs to form fields unless the user turns on full keyboard access, so a miss there is a note.
      const kb = (ok, what) => (bn === 'webkit' && !ok ? notes.push(`${tag}: ${what} (Safari tabs only to fields by default)`) : check(ok, what));
      kb(seen.includes('rail'), 'Tab reaches the step rail');
      kb(seen.includes('piece'), 'Tab reaches the pieces');

      check(!errs.length, 'page errors: ' + [...new Set(errs)].slice(0, 3).join(' | '));
      await ctx.close();
      console.log(`${tag} done`);
    }
    await browser.close();
  }
  srv.close();
  console.log('\n' + notes.join('\n'));
  const ax = Object.entries(axeHits);
  if (AXE) console.log(`\naxe: ${ax.length ? '' : 'no violations'}` + ax.map(([k, v]) => `\n  ${k}\n    ${[...v].slice(0, 6).join('\n    ')}`).join(''));
  else console.log('\naxe: skipped (install axe-core or pass --axe)');
  console.log(fails.length ? `\n${fails.length} failed:\n  ` + fails.join('\n  ') : '\nall checks passed');
  console.log(`screenshots: ${OUT}`);
  process.exit(fails.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
