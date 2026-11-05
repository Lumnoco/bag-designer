// Generic pipeline: validate → build (category-specific) → seam checks →
// fabric yardage for every fabric the design uses.
window.BD = window.BD || {};

BD.engine = (function () {
  function compute(p) {
    const cat = BD.categories[p.category || 'bags'];
    if (!cat) return { error: `Unknown category "${p.category}".` };
    const err = cat.validate ? cat.validate(p) : null;
    if (err) return { error: err };

    const r = cat.build(p);
    const warnings = r.warnings.slice();
    const checks = r.checks || [];
    checks.filter((c) => !c.ok).forEach((c) => warnings.push(c.message));

    // Yardage per fabric (pieces reference a fabric id via `material`).
    const layouts = {};
    for (const id of Object.keys(r.fabrics)) {
      const fab = r.fabrics[id];
      const list = r.pieces.filter((x) => x.material === id);
      if (!list.length) continue;
      // Manual placements (KEV-387) are kept per fabric; none means the automatic layout.
      const saved = p.placements && p.placements[id];
      const L = layouts[id] = BD.layout.forFabric(list, fab.width, r.layoutOpts || p, saved);
      L.label = fab.label;
      if (L.tooWide.length) {
        warnings.push(`${L.tooWide[0].ref.piece.name} is wider than the ${fab.label.toLowerCase()} fabric — add a seam or use wider fabric.`);
      }
      const nm = (ref) => ref.piece.name + (ref.piece.qty > 1 ? ` (${ref.n})` : '');
      const byKey = new Map(L.placed.map((pl) => [pl.ref.key, pl.ref]));
      (L.overlaps || []).forEach(([a, b]) => warnings.push(`${fab.label} layout: ${nm(byKey.get(a))} overlaps ${nm(byKey.get(b))}.`));
      if (L.againstNap && L.againstNap.length) {
        warnings.push(`${fab.label} layout: ${L.againstNap.map(nm).join(', ')} ${L.againstNap.length > 1 ? 'are' : 'is'} turned against the direction of the ${fab.label.toLowerCase()} fabric.`);
      }
    }

    return Object.assign({}, r, { p, warnings, checks, layouts, binding: r.binding || 0 });
  }

  return { compute };
})();
