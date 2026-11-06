// Bag fabric roles. Every piece names its role in `material`; the design
// picks a Library fabric per role. Shell and lining keep their old keys and
// widths (BD.store.derive); the other roles look their fabric up here.
window.BD = window.BD || {};

BD.bagFabrics = (function () {
  // kinds: the Library fabrics a role's menu lists first. Role ids are CSS
  // classes on pieces, so they stay clear of apparel fabric ids ('mesh').
  const ROLES = [
    { id: 'shell', label: 'Shell', title: 'Shell fabric', key: 'shellFabric', kinds: ['non-stretch', 'woven'] },
    { id: 'lining', label: 'Lining', title: 'Lining fabric', key: 'liningFabric', kinds: ['woven', 'non-stretch'] },
    { id: 'contrast', label: 'Contrast', title: 'Contrast fabric', key: 'contrastFabric', kinds: ['non-stretch', 'woven'] },
    { id: 'stretchMesh', label: 'Mesh', title: 'Stretch mesh', key: 'meshFabric', kinds: ['mesh', 'knit'] },
    { id: 'padding', label: 'Padding', title: 'Padding / spacer', key: 'paddingFabric', kinds: ['high-loft', 'mesh'] }
  ];
  const ROLE = Object.fromEntries(ROLES.map((r) => [r.id, r]));
  const EXTRA = ['contrast', 'stretchMesh', 'padding'];   // the roles with no width of their own in a design
  // What a piece or a pocket may be cut from. Padding comes with the pieces that need it.
  const PIECE_ROLES = ['shell', 'contrast'], POCKET_ROLES = ['shell', 'contrast', 'stretchMesh'];
  const choices = (ids) => ids.map((id) => [id, id === 'stretchMesh' ? ROLE.stretchMesh.title : ROLE[id].label]);

  const list = (p) => BD.apparel.fabrics.list(p.ap);
  const find = (p, id) => list(p).find((f) => f.id === id) || null;

  // The Library fabric id for a role. A role without a fabric of its own gets
  // the first Library fabric that suits it and isn't the shell or lining.
  function fabricId(p, role) {
    const R = ROLE[role], id = p[R.key];
    if (role === 'shell' || role === 'lining' || find(p, id)) return id;
    const L = list(p), taken = [p.shellFabric, p.liningFabric];
    const pick = R.kinds.map((k) => L.find((f) => f.kind === k && !taken.includes(f.id))).find(Boolean);
    return (pick || find(p, p.shellFabric) || L[0]).id;
  }
  const fabric = (p, role) => find(p, fabricId(p, role));

  // The role a generated shell piece or a pocket is cut from (unknown roles fall back to shell).
  const pieceRole = (p, id) => { const r = (p.pieceFabrics || {})[id]; return PIECE_ROLES.includes(r) ? r : 'shell'; };
  const pocketRole = (pk) => (POCKET_ROLES.includes(pk.fabric) ? pk.fabric : 'shell');

  // Give a generator's shell pieces the roles the design chose for them.
  function assign(p, pieces) {
    pieces.forEach((pc) => { if (pc.material === 'shell') pc.material = pieceRole(p, pc.id); });
  }

  // The style's own pieces (no pockets or lining), with the roles they are cut from.
  function own(p) {
    try {
      return BD.faceSplit.apply(p, BD.designs[p.style](p, false)).pieces.map((pc) => ({ id: pc.id, name: pc.name, fixed: pc.material !== 'shell', role: pc.material === 'shell' ? pieceRole(p, pc.id) : pc.material }));
    } catch (e) { return []; }
  }
  // The pieces whose role the design may choose: [{ id, name, role }].
  const pieces = (p) => own(p).filter((pc) => !pc.fixed);

  // Whether the design's pieces or pockets use a role right now.
  // Answered from the settings, not by drafting: a step's show rules ask this
  // for every role on every render, and the agent's describe asks it for every
  // style and nudged setting. Only the sling sets a role on its own pieces
  // (padding); every other role comes from Fabric per piece, so a draft is
  // needed only to confirm a chosen piece is still there.
  function fixedRole(p, role) {
    return role === 'padding' && (((p.style === 'sling' || p.style === 'hippack') && (p.strapPadLength > 0 || p.backPadding !== 'none')) || (BD.designs.rolltop.backpack(p) && (p.packStrapWidth > p.webWidth + 3 || p.packBackPad)));
  }
  function uses(p, role) {
    if ((p.pockets || []).some((pk) => pocketRole(pk) === role) || BD.organiser.roles(p).includes(role)) return true;
    if (fixedRole(p, role)) return true;
    if (!Object.values(p.pieceFabrics || {}).includes(role)) return false;
    return own(p).some((pc) => pc.role === role);
  }
  // Every role the design points at, current pieces or not (for Library usage and files).
  function referenced(p) {
    const out = new Set(['shell', 'lining']);
    Object.keys(p.pieceFabrics || {}).forEach((id) => out.add(pieceRole(p, id)));
    (p.pockets || []).forEach((pk) => out.add(pocketRole(pk)));
    BD.organiser.roles(p).forEach((r) => out.add(r));
    own(p).forEach((pc) => out.add(pc.role));
    return ROLES.filter((r) => out.has(r.id)).map((r) => r.id);
  }

  // The result's fabrics: shell, then every role a piece uses, in ROLES order.
  function table(p, all) {
    const used = new Set(['shell'].concat(all.map((pc) => pc.material)));
    const out = {};
    ROLES.filter((r) => used.has(r.id)).forEach((r) => {
      const fab = fabric(p, r.id);
      const width = r.id === 'shell' ? p.fabricWidth : r.id === 'lining' ? p.liningWidth : fab ? fab.width : p.fabricWidth;
      out[r.id] = Object.assign({ label: r.label, width }, fab ? { name: fab.name } : {});
    });
    return out;
  }

  // Menu for a role's fabric: the fabrics that suit it first (in the role's kind order), then the rest.
  function options(p, role) {
    const kinds = ROLE[role].kinds;
    const opt = (fb, group) => [fb.id, `${fb.name}, ${BD.units.fmt(fb.width, p.units, { denom: p.denom })} wide`, '', group];
    const L = list(p), rest = L.filter((f) => !kinds.includes(f.kind));
    const fits = kinds.flatMap((k) => L.filter((f) => f.kind === k));
    return fits.map((f) => opt(f)).concat(rest.map((f) => opt(f, 'Other Library fabrics')));
  }

  return { ROLES, ROLE, EXTRA, PIECE_ROLES, POCKET_ROLES, choices, list, fabricId, fabric, pieceRole, pocketRole, assign, pieces, uses, referenced, table, options };
})();
