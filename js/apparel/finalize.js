// Apparel category hooks for the generic engine.
window.BD = window.BD || {};
BD.categories = BD.categories || {};

BD.categories.apparel = {
  validate(p) {
    if (!p.ap || !p.ap.profile) return 'No body measurements.';
    if (!BD.apparel.designs[p.ap.garment]) return `Unknown garment "${p.ap.garment}".`;
    return BD.apparel.measure.validate(p.ap.profile);
  },

  build(p) {
    const a = p.ap;
    const r = BD.apparel.designs[a.garment](a);
    const fab = BD.apparel.fabrics.get(a, a.mainFabric);
    r.fabrics = { main: { label: fab.name, width: fab.width } };
    r.checks = BD.apparel.checks.run(r.checkSpecs || []);
    // Knits must keep their stretch running around the body: never rotate.
    r.layoutOpts = { cutGap: p.cutGap, waste: p.waste, allowRotate: false };
    return r;
  }
};
