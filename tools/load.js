// Loads the app's scripts into a Node VM context, in the order index.html
// lists them, minus the browser-only glue, plus the Node-side modules the app
// page doesn't need (js/agent.js). Shared by the tests, the examples and
// tools/seam.js, so the list lives in one place.
//   const { load } = require('./tools/load');
//   const BD = load();
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
// Scripts that need a DOM (event wiring, the projector window).
const DOM_ONLY = new Set(['js/ui.js', 'js/home.js', 'js/app.js', 'js/handles.js', 'js/projector.js', 'js/handoff-ui.js']);
// Loaded after the page's scripts; the app page itself doesn't use them.
const EXTRA = ['js/agent.js', 'js/know.js'];

function scripts() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const page = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]).filter((s) => !DOM_ONLY.has(s));
  return page.concat(EXTRA.filter((s) => !page.includes(s)));
}

// A fresh BD namespace each call (tests that change state get their own).
function load() {
  const ctx = { console, Math, Blob, Date, JSON, setTimeout, clearTimeout, TextEncoder, TextDecoder, Response, CompressionStream, DecompressionStream };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of scripts()) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx.BD;
}

module.exports = { ROOT, DOM_ONLY, EXTRA, scripts, load };
