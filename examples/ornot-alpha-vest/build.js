#!/usr/bin/env node
// Ornot Alpha Riding Vest clone — men's XL and women's XS, calibrated to
// Ornot's published garment measurements:
//   A = CF length incl. collar, B = chest flat with no tension.
// Writes a design file (open in the app with Open…) and a Letter PDF per size.
//   node examples/ornot-alpha-vest/build.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const OUT = __dirname;
const IN = 25.4;

function load() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const ctx = { console, Math, Blob, Date, JSON };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]).filter((s) => !/ui\.js|app\.js/.test(s)))
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx.BD;
}

// Garment targets: chest = 2 × B (Ornot). Ornot doesn't publish waist or hem
// girths, so those are estimated from the product photos (a straight-ish
// layering vest): waist = chest − waistIn, hem = chest − hemIn (inches).
// Body measurements: chest/bust from the middle of Ornot's size range; the
// other girths and lengths are typical proportions for that size (edit in the
// app's Body measurements section if yours differ).
const SIZES = [
  {
    file: 'ornot-alpha-vest-mens-XL', name: "Ornot Alpha vest clone — Men's XL",
    block: 'mens', A: 23 * IN, B: 23 * IN, waistIn: 3, hemIn: 1.5, collar: 55, sideFront: 55, sideBack: 25,
    m: { height: 73 * IN, neck: 17 * IN, chest: 43 * IN, waist: 38 * IN, hip: 41 * IN, backLength: 18.5 * IN, hemBelowWaist: 140,
      shoulder: 19 * IN, armLength: 26 * IN, biceps: 14.5 * IN, wrist: 7.25 * IN }
  },
  {
    file: 'ornot-alpha-vest-womens-XS', name: "Ornot Alpha vest clone — Women's XS",
    block: 'womens', A: 20 * IN, B: 17 * IN, waistIn: 3.5, hemIn: 0, collar: 50, sideFront: 45, sideBack: 20,
    m: { height: 64.5 * IN, neck: 13 * IN, chest: 34 * IN, bust: 34 * IN, highBust: 32.5 * IN, waist: 26 * IN, hip: 34.5 * IN,
      backLength: 15.75 * IN, hemBelowWaist: 130, shoulder: 14.75 * IN, armLength: 22.5 * IN, biceps: 10 * IN, wrist: 6 * IN }
  }
];

(async () => {
  const BD = load();
  const A = BD.apparel, G = BD.geom;
  for (const sz of SIZES) {
    const st = JSON.parse(JSON.stringify(BD.schema.DEFAULTS));
    st.category = 'apparel'; st.units = 'in'; st.denom = 16; st.paper = 'letter'; st.printRects = false;
    st.name = sz.name;
    const ap = st.ap;
    A.applyTemplate(ap, 'insulatedVest');
    Object.assign(ap, {
      // Non-stretch windproof face flat-lined to Alpha on the front; Alpha back,
      // Alpha under-arm side panels and Alpha collar; Lycra bindings.
      panels: {
        front: [{ fabric: 'hardface', attach: 'flat' }, { fabric: 'alpha', attach: 'flat' }],
        back: [{ fabric: 'alpha', attach: 'flat' }], side: [{ fabric: 'alpha', attach: 'flat' }],
        collar: [{ fabric: 'alpha', attach: 'flat' }], trim: [{ fabric: 'lycra', attach: 'flat' }]
      },
      sidePanels: true, sidePanelFront: sz.sideFront, sidePanelBack: sz.sideBack,
      collarHeight: sz.collar, zip: 'full', zipTwoWay: true, zipSize: '#5', zipChain: 5.8, zipGarage: true,
      armholeFinish: 'bound', hemFinish: 'bound', pockets: 0, dropTail: 25
    });
    ap.profile = { name: sz.block === 'mens' ? "Men's XL (Ornot chart)" : "Women's XS (Ornot chart)", block: sz.block,
      m: Object.assign({}, A.measure.DEFAULTS[sz.block], sz.m) };

    // Calibrate ease so the garment hits chest = 2 × B and the estimated waist/hem.
    const M = A.measure.resolve(ap.profile);
    const fab = (g) => ({ fab: A.fabrics.governing(ap, g), loft: A.fabrics.loft(ap, g) });
    const chestT = 2 * sz.B;
    const fit = A.fit.calibrate(A.fit.PRESETS.thermal, [
      { zone: 'chest', body: M.girth, target: chestT },
      { zone: 'waist', body: M.waist, target: chestT - sz.waistIn * IN },
      { zone: 'hip', body: M.hip, target: chestT - sz.hemIn * IN }
    ], fab('front'), fab('back'),
    { id: 'ornotAlpha', name: `Ornot Alpha (calibrated to ${sz.B / IN}" flat chest)`, note: 'Calibrated to Ornot garment measurements.' });
    ap.customFits = [fit];
    ap.fit = 'ornotAlpha';

    // Hit length A (CF incl. collar) by adjusting body length.
    BD.state = st;
    let r;
    for (let i = 0; i < 4; i++) {
      r = BD.engine.compute(st);
      const zip = r.hardware.find((h) => /separating zipper/.test(h.item));
      const err = sz.A - zip.length;
      if (Math.abs(err) < 0.2) break;
      ap.lengthAdj = (ap.lengthAdj || 0) + err;
    }
    if (r.error) throw new Error(r.error);

    const zip = r.hardware.find((h) => /separating zipper/.test(h.item));
    const chest = r.specs.find((s) => s[0] === 'Finished chest')[1];
    console.log(`\n${sz.name}`);
    console.log(`  A (CF incl. collar): ${(zip.length / IN).toFixed(2)}"  target ${sz.A / IN}"`);
    console.log(`  Finished chest: ${chest}  target ${2 * sz.B / IN}" (B = ${sz.B / IN}")`);
    console.log(`  Finished waist: ${r.specs.find((s) => s[0] === 'Finished waist')[1]}  target ${2 * sz.B / IN - sz.waistIn}"; hem: ${r.specs.find((s) => s[0] === 'Finished hem girth')[1]}  target ${2 * sz.B / IN - sz.hemIn}"`);
    console.log(`  Seam checks: ${r.checks.filter((c) => c.ok).length}/${r.checks.length} ok${r.checks.some((c) => !c.ok) ? ' — ' + r.checks.filter((c) => !c.ok).map((c) => c.message).join(' | ') : ''}`);
    if (r.warnings.length) console.log('  Notes: ' + r.warnings.join(' | '));

    const design = Object.assign({}, st);
    fs.writeFileSync(path.join(OUT, sz.file + '.json'), JSON.stringify({ app: 'bag-designer', version: 1, design }, null, 2));
    const buf = Buffer.from(await BD.pdfExport(r, st).arrayBuffer());
    fs.writeFileSync(path.join(OUT, sz.file + '.pdf'), buf);
    console.log(`  Wrote ${sz.file}.json and ${sz.file}.pdf (${(buf.length / 1024).toFixed(0)} KB)`);
  }
})();
