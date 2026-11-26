// Bag category: validation, pockets, lining, binding, volume and seam checks
// on top of the per-style generators in js/designs/.
window.BD = window.BD || {};
BD.categories = BD.categories || {};

BD.categories.bags = {
  validate(p) {
    const dimKeys = p.style === 'rolltop'
      ? ['H', p.baseShape === 'round' ? 'baseDiameter' : 'baseL', ...(p.baseShape === 'round' ? [] : ['baseWd'])]
      : ['W', 'H', 'D'];
    for (const k of [...dimKeys, 'sa']) {
      if (!(p[k] > 0)) return `"${k}" must be greater than zero.`;
    }
    return null;
  },

  build(p) {
    const f = (mm) => BD.units.fmt(mm, p.units);
    const gen = BD.designs[p.style];
    // The shell's front face cut in two when the design splits it (BD.faceSplit); the lining's stays one piece.
    const shell = BD.faceSplit.apply(p, gen(p, false));
    BD.bagFabrics.assign(p, shell.pieces);
    const pieces = shell.pieces.slice();
    let seams = shell.seams.slice();
    // Edges finished without a seam (hems, openings; BD.sew), and the lining's below.
    let finishes = (shell.finishes || []).slice();
    const hardware = shell.hardware.slice();
    const specs = shell.specs.slice();
    const warnings = shell.warnings.slice();

    // Pockets + their placement marks on the host pieces.
    const pk = BD.parts.pockets(p, shell.hosts);
    pieces.push(...pk.pieces);
    Object.keys(pk.marks).forEach((id) => {
      const host = pieces.find((x) => x.id === id);
      if (!host) return;
      pk.marks[id].forEach((m) => host.marks.push(Object.assign({}, m, { x: m.x + host.tx, y: m.y + host.ty })));
    });
    seams = seams.concat(pk.seams);
    hardware.push(...pk.hardware);
    warnings.push(...pk.warnings);

    // Lining: rerun the generator with slightly smaller dims.
    const lined = p.seamFinish === 'lined';
    let liningSeams = [], faces = shell.inside || [];   // the faces an interior organiser can go on
    if (lined) {
      const e = p.liningEase || 0;
      const q = Object.assign({}, p, {
        W: p.W - e, H: p.H - e, D: p.D - e, baseDiameter: p.baseDiameter - e,
        baseL: p.baseL - e, baseWd: p.baseWd - e, cornerRadius: Math.max(0, p.cornerRadius - e / 2),
        gussetTop: p.gussetTop > 0 ? p.gussetTop - e : 0, gussetSide: p.gussetSide > 0 ? p.gussetSide - e : 0, gussetBase: p.gussetBase > 0 ? p.gussetBase - e : 0
      });
      const lin = gen(q, true);
      lin.pieces.filter((x) => x.lineable).forEach((x) => {
        x.id = 'L-' + x.id; x.name = 'Lining — ' + x.name; x.material = 'lining';
        delete x.handles;   // the lining follows the shell's edits (BD.bagEdits); its pieces carry no handles of their own
        pieces.push(x);
      });
      liningSeams = BD.bags.checks.lining(lin.seams);
      const has = new Set(pieces.map((x) => x.id));
      const L = (e) => Object.assign({}, e, { piece: 'L-' + e.piece });
      (lin.finishes || []).forEach((x) => {
        if (x.sew) {   // edges caught together (BD.sew): keep the pairs on lining pieces
          const sew = x.sew.map((pair) => pair.map((sd) => [].concat(sd).map(L))).filter((pair) => pair.flat().every((e) => has.has(e.piece)));
          if (sew.length) finishes.push(Object.assign({}, x, { name: 'Lining — ' + x.name, sew }));
          return;
        }
        const edges = [].concat(x.edges).map(L).filter((e) => has.has(e.piece));
        if (edges.length) finishes.push(Object.assign({}, x, { name: 'Lining — ' + x.name, edges }));
      });
      faces = (lin.inside || []).map((h) => Object.assign({}, h, { piece: 'L-' + h.piece }));
    }

    // Interior organiser: sewn to the lining's (or the shell's) inside, after the pockets.
    const org = BD.organiser.build(p, faces, pieces);
    pieces.push(...org.pieces);
    seams = seams.concat(org.seams);
    hardware.push(...org.hardware);
    specs.push(...org.specs);
    warnings.push(...org.warnings);

    // Binding tape.
    const bound = p.seamFinish === 'bound';
    seams.forEach((s) => { s.bound = bound && s.bound; });
    let binding = 0;
    if (bound) {
      binding = seams.filter((s) => s.bound).reduce((t, s) => t + s.count * (s.length + 2 * p.bindOverlap), 0) * 1.05;
      hardware.unshift({ item: `Binding tape ${f(p.bindTape)}`, qty: 1, length: binding, note: 'All bound seams + overrun each end, +5%' });
      // Paper guide (KEV-404): the longest single seam's strip, once per bound seam run, rather than the whole roll.
      const runs = seams.filter((s) => s.bound), longest = Math.max(...runs.map((s) => s.length)) + 2 * p.bindOverlap;
      if (runs.length) {
        const g = BD.parts.guide('Binding tape guide (longest seam)', p.bindTape, [[p.bindOverlap, 'seam starts'], [longest - p.bindOverlap, 'seam ends']]);
        g.length = longest; g.qty = runs.reduce((t, s) => t + s.count, 0);
        hardware[0].guide = g;
      }
      const trim = p.bindTape / 2 - 2;
      specs.push(['Bound seams', trim < p.sa - 1
        ? `Sew at ${f(p.sa)}, trim to ${f(Math.max(3, trim))}, then bind`
        : `Sew at ${f(p.sa)}, then bind (tape covers ${f(p.bindTape / 2)} each side)`]);
      if (trim < 3) warnings.push('Binding tape is very narrow for these seams — use wider tape.');
    }

    if (shell.mockup && shell.mockup.type !== 'cyl' && p.style !== 'rolltop') {
      const m = shell.mockup;
      const v = (m.volume || m.W * m.D * m.H * (m.type === 'boxedTop' ? 0.7 : 1)) / 1e6;
      specs.push(['Volume (approx.)', `${v.toFixed(1)} L`]);
    }

    BD.marks.apply(p, pieces);
    const fabrics = BD.bagFabrics.table(p, pieces);
    // Seam checks: shell seams plus the lining's own (not listed, same construction).
    const checks = BD.bags.checks.run(seams.concat(liningSeams), pieces, p.units);
    return { pieces, seams, liningSeams, finishes, hardware, specs, warnings, mockup: shell.mockup, fabrics, binding, checks };
  }
};
