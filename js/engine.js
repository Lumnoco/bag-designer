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
      layouts[id] = BD.layout.fabric(list, fab.width, r.layoutOpts || p);
      layouts[id].label = fab.label;
      if (layouts[id].tooWide.length) {
        warnings.push(`${layouts[id].tooWide[0].ref.piece.name} is wider than the ${fab.label.toLowerCase()} fabric — add a seam or use wider fabric.`);
      }
    }

    return Object.assign({}, r, { p, warnings, checks, layouts, binding: r.binding || 0 });
  }

  return { compute };
})();
