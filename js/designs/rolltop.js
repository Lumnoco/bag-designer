// Roll-top dry bag / drawcord stuff sack.
// Base: round (diameter), oval (L x Wd), rect (L x Wd, corner radius) or
// boxed corners. H = usable body height (below the roll zone).
window.BD = window.BD || {};
BD.designs = BD.designs || {};

BD.designs.rolltop = function (p, lining) {
  const G = BD.geom, P = BD.parts;
  const f = (mm) => BD.units.fmt(mm, p.units);
  const { sa, H } = p;
  const out = { pieces: [], seams: [], hardware: [], specs: [], warnings: [], hosts: {} };
  const add = (pc) => out.pieces.push(pc);
  // a, b: the two sides the seam joins (see BD.parts.edgePath).
  const seam = (name, length, count, bound, a, b) => out.seams.push({ name, length, count, bound, a, b });
  const E = P.edge, Rv = P.rev;

  const roll = p.closure === 'rolltop';
  const R = roll ? p.rollAllowance : 0;
  const Hb = H + R;
  const topAllow = lining ? sa : p.channelWidth + p.hemTurn;
  const channelMarks = (x0, x1, y, dir) => lining ? [] : [
    { type: 'line', x1: x0, y1: y, x2: x1, y2: y, style: 'fold', label: roll ? 'stiffener channel fold' : 'drawcord channel fold' },
    ...(p.hemTurn > 0 ? [{ type: 'line', x1: x0, y1: y - dir * p.channelWidth, x2: x1, y2: y - dir * p.channelWidth, style: 'fold', label: 'turn under' }] : [])
  ];
  const rollMark = (x0, x1, y) => roll ? [{ type: 'line', x1: x0, y1: y, x2: x1, y2: y, style: 'place', label: 'roll zone above' }] : [];

  let C, area, mock, ids;
  const shape = p.baseShape;

  if (shape === 'boxedCorners') {
    const L = p.baseL, D = p.baseWd;
    const wt = L + D, hp = Hb + D / 2, c = D / 2;
    const fold = !!p.bottomFold;
    const marks = [...channelMarks(0, wt, 0, 1), ...rollMark(0, wt, R)];
    if (fold) marks.push({ type: 'line', x1: 0, y1: hp, x2: wt, y2: hp, style: 'fold', label: 'fold (base)' },
      ...channelMarks(0, wt, 2 * hp, -1), ...rollMark(0, wt, 2 * hp - R));
    add(P.piece({ id: 'panel', name: fold ? 'Body (folded at base)' : 'Front / back panel', qty: fold ? 1 : 2, marks,
      shape: P.boxedPanel(wt, hp, c, { top: topAllow, side: sa, bottom: sa }, fold) }));
    out.hosts.front = { pieceId: 'panel', cx: wt / 2, top: R, dir: 1 };
    out.hosts.back = fold ? { pieceId: 'panel', cx: wt / 2, top: 2 * hp - R, dir: -1 } : out.hosts.front;
    ids = { front: 'panel', back: 'panel', left: 'panel', right: 'panel', base: 'panel' };
    C = 2 * wt; area = L * D;
    out.specs.push(['Base (approx.)', `${f(L)} × ${f(D)}`]);
    out.specs.push(['Boxed-corner cut-out', `${f(c)} square (from raw edges)`]);
    const bx = P.boxedSeams('panel', fold);
    seam('Side seams', hp - c, 2, true, ...bx.side);
    if (!fold) seam('Base seam', wt - 2 * c, 1, true, ...bx.base);
    seam('Boxed corners', D, 2, true, ...bx.corner);
    mock = { type: 'box', W: L, D, H: Hb, open: true };
  } else {
    let base, notchS;
    if (shape === 'rect') {
      const L = p.baseL, Wd = p.baseWd;
      const r = Math.max(0, Math.min(p.cornerRadius, Math.min(L, Wd) / 2 - 0.5));
      base = G.roundedRect(L, Wd, r, { top: sa, right: sa, bottom: sa, left: sa });
      C = G.perimeter(base.pts);
      const s1 = L / 2 - r + Math.PI * r / 4;
      const s2 = L / 2 - r + Math.PI * r / 2 + (Wd - 2 * r) / 2;
      const s3 = L / 2 - r + Math.PI * r / 2 + (Wd - 2 * r) + Math.PI * r / 4;
      notchS = [0, s1, s2, s3, C / 2, C - s3, C - s2, C - s1];
      area = L * Wd - (4 - Math.PI) * r * r;
      out.specs.push(['Base', `${f(L)} × ${f(Wd)}${r ? `, ${f(r)} corners` : ''}`]);
      mock = { type: 'box', W: L, D: Wd, H: Hb, open: true, r };
      ids = { side: 'body', base: 'base' };
    } else {
      const a = shape === 'oval' ? p.baseL / 2 : p.baseDiameter / 2;
      const b = shape === 'oval' ? p.baseWd / 2 : a;
      base = G.ellipse(a, b, sa, 144, 0);
      C = shape === 'oval' ? G.ellipsePerimeter(a, b) : 2 * Math.PI * a;
      notchS = [0, C / 4, C / 2, 3 * C / 4];
      area = Math.PI * a * b;
      out.specs.push(['Base', shape === 'oval' ? `${f(2 * a)} × ${f(2 * b)} oval` : `${f(2 * a)} diameter`]);
      mock = { type: 'cyl', rx: a, ry: b, H: Hb };
      ids = { side: 'body', base: 'base' };
    }
    // Base notches: use the sampled outline's own perimeter so marks land exactly.
    const Cp = G.perimeter(base.pts);
    add(P.piece({ id: 'base', name: 'Base', shape: base, isRect: false, notches: notchS.map((s) => ({ s: s * Cp / C })),
      note: 'Notch 0 = body seam. Match remaining notches to body notches.' }));

    const panels = p.bodyPanels === 2 ? 2 : 1;
    const Wb = C / panels;
    const bodyNotches = notchS.filter((s) => s > 0.5 && s < Wb - 0.5).map((x) => ({ x, y: Hb }));
    add(P.piece({
      id: 'body', name: panels === 2 ? 'Body panel (half)' : 'Body tube', qty: panels,
      shape: G.rect(Wb, Hb, topAllow, sa, sa, sa), notches: bodyNotches, isRect: true,
      marks: [...channelMarks(0, Wb, 0, 1), ...rollMark(0, Wb, R)]
    }));
    out.hosts.front = { pieceId: 'body', cx: Wb / 2, top: R, dir: 1 };
    out.hosts.back = out.hosts.front;
    seam('Body vertical seam', Hb, panels, true, E('body', 'right'), Rv('body', 'left'));
    // Base all round from notch 0 (the body seam), against the body's bottom edge(s) left to right.
    seam('Base to body', C, 1, true, E('base'), panels === 2 ? [Rv('body', 'bottom'), Rv('body', 'bottom')] : Rv('body', 'bottom'));
  }

  out.specs.push(['Body circumference', f(C)]);
  out.specs.push(['Body height', `${f(H)} usable${roll ? ` + ${f(R)} roll zone = ${f(Hb)}` : ''}`]);
  out.specs.push(['Volume (approx.)', `${(area * H / 1e6).toFixed(1)} L`]);
  if (roll && R < 3 * p.channelWidth) out.warnings.push(`Roll zone (${f(R)}) is less than 3× the stiffener channel — aim for at least 3 full rolls for water resistance.`);

  if (!lining) {
    if (roll) {
      const stiff = C / 2 - 2 * sa - 10;
      out.hardware.push({ item: 'Stiffener strip (HDPE / plastic)', qty: 2, length: stiff, note: `${f(Math.max(0, p.channelWidth - 4))} wide — one per side of the flattened top` });
      out.hardware.push({ item: `Side-release buckle ${f(p.webWidth)}`, qty: 1 });
      out.hardware.push({ item: `Webbing ${f(p.webWidth)} — buckle tabs`, qty: 2, length: p.rollStrapLength + 50, note: 'One at each end of the channel; male on one, female on the other',
        guide: P.guide('Buckle tab webbing guide', p.webWidth, [[p.rollStrapLength, 'strap length (rest is for the fold)']]) });
    } else {
      out.hardware.push({ item: 'Drawcord', qty: 1, length: C + 400, note: 'Circumference + 200 mm tails each side' });
      out.hardware.push({ item: 'Cord lock', qty: 1 });
      out.specs.push(['Cord exit', `Stop the vertical seam at the channel fold — leave ${f(p.channelWidth)} open`]);
    }
    out.hardware.push(...P.webbingExtras(p));
  }

  out.mockup = Object.assign(mock, { roll: R, closure: p.closure, ids });
  return out;
};
