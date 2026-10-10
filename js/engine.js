// Runs a design generator and assembles everything the UI/exports need:
// pockets, lining, binding totals, yardage, warnings.
window.BD = window.BD || {};

BD.engine = (function () {
  function compute(p) {
    const f = (mm) => BD.units.fmt(mm, BD.state.units);
    const gen = BD.designs[p.style];
    const warnings = [];

    const dimKeys = p.style === 'rolltop'
      ? ['H', p.baseShape === 'round' ? 'baseDiameter' : 'baseL', ...(p.baseShape === 'round' ? [] : ['baseWd'])]
      : ['W', 'H', 'D'];
    for (const k of [...dimKeys, 'sa']) {
      if (!(p[k] > 0)) return { error: `"${k}" must be greater than zero.` };
    }

    const shell = gen(p, false);
    const pieces = shell.pieces.slice();
    let seams = shell.seams.slice();
    const hardware = shell.hardware.slice();
    const specs = shell.specs.slice();
    warnings.push(...shell.warnings);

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

    // Lining: rerun the generator with slightly smaller dims.
    const lined = p.seamFinish === 'lined';
    if (lined) {
      const e = p.liningEase || 0;
      const q = Object.assign({}, p, {
        W: p.W - e, H: p.H - e, D: p.D - e, baseDiameter: p.baseDiameter - e,
        baseL: p.baseL - e, baseWd: p.baseWd - e, cornerRadius: Math.max(0, p.cornerRadius - e / 2)
      });
      gen(q, true).pieces.filter((x) => x.lineable).forEach((x) => {
        x.id = 'L-' + x.id; x.name = 'Lining — ' + x.name; x.material = 'lining';
        pieces.push(x);
      });
    }

    // Binding tape.
    const bound = p.seamFinish === 'bound';
    seams.forEach((s) => { s.bound = bound && s.bound; });
    let binding = 0;
    if (bound) {
      binding = seams.filter((s) => s.bound).reduce((t, s) => t + s.count * (s.length + 2 * p.bindOverlap), 0) * 1.05;
      hardware.unshift({ item: `Binding tape ${f(p.bindTape)}`, qty: 1, length: binding, note: 'All bound seams + overrun each end, +5%' });
      const trim = p.bindTape / 2 - 2;
      specs.push(['Bound seams', trim < p.sa - 1
        ? `Sew at ${f(p.sa)}, trim to ${f(Math.max(3, trim))}, then bind`
        : `Sew at ${f(p.sa)}, then bind (tape covers ${f(p.bindTape / 2)} each side)`]);
      if (trim < 3) warnings.push('Binding tape is very narrow for these seams — use wider tape.');
    }

    if (shell.mockup && shell.mockup.type !== 'cyl' && p.style !== 'rolltop') {
      const m = shell.mockup;
      const v = m.W * m.D * m.H * (m.type === 'boxedTop' ? 0.7 : 1) / 1e6;
      specs.push(['Volume (approx.)', `${v.toFixed(1)} L`]);
    }

    // Fabric yardage.
    const layouts = {};
    const shellPieces = pieces.filter((x) => x.material === 'shell');
    layouts.shell = BD.layout.fabric(shellPieces, p.fabricWidth, p);
    if (lined) layouts.lining = BD.layout.fabric(pieces.filter((x) => x.material === 'lining'), p.liningWidth, p);
    for (const k in layouts) {
      const L = layouts[k];
      if (L.tooWide.length) warnings.push(`${L.tooWide[0].ref.piece.name} is wider than the ${k} fabric — add a seam or use wider fabric.`);
    }

    return { p, pieces, seams, hardware, specs, warnings, mockup: shell.mockup, layouts, binding };
  }

  return { compute };
})();
