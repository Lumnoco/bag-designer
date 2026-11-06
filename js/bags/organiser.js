// Interior organiser (KEV-383), after the LearnMYOG Tech Pouch and the Peak
// Design Outdoor Sling: parts sewn to the inside of a face, sized from it.
//   stretch pocket  mesh folded in half (flat elastic in the fold), basted down, stitched
//                   down the middle into two pockets
//   wings + zip     two trapezoid wings, each folded in half and sewn along the slanted
//                   edge, hold a zip pocket between them like an accordion page; the wings'
//                   outer edges are stitched to the face
//   slip pocket     on the zip pocket, 20 mm above its bottom edge, divided in the middle
//   mesh zip pocket (the sling) a patch pocket of mesh with a zipper, holding small mesh pockets
//   pen loop        wide flat elastic across the top, stitched into two loops
// Each generator lists the faces it offers in `out.inside`: { piece, cx, top, dir, w, h, rr,
// faces, name } (the host's id and centre line in drafting coordinates, dir -1 when the face
// is the upside-down half of a folded piece; w x h the face's finished size, rr its corner
// radius, faces how many cut copies of the piece carry it). A lined bag offers the lining's
// faces, an unlined one the shell's (the sling its foam backing). Everything sits inside the
// face's outline, so none of it is caught in a seam of the bag.
window.BD = window.BD || {};

BD.organiser = (function () {
  const G = BD.geom, P = BD.parts;
  const IN = 25.4;
  const OSA = 6;                          // allowance on parts basted flat (1/4")
  const PEN = { h: 1.5 * IN, loops: 2, loopW: 28 };
  const ELASTIC = 0.5 * IN;               // flat elastic in the stretch pocket's fold
  const SLIP_UP = 20;                     // slip pocket sits this far above the zip pocket's bottom edge
  const FACING = 20;                      // mesh zip pocket's facing above the zipper
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const available = (p) => (p.category || 'bags') === 'bags' && p.style !== 'rolltop';
  const on = (p) => !!p.organiser && available(p);
  const zipKind = (p) => (p.orgZip === 'wings' || p.orgZip === 'mesh' ? p.orgZip : 'none');
  // The role the plain-fabric parts (wings, pockets, tabs) are cut from.
  const fabricRole = (p) => (p.orgFabric === 'shell' ? 'shell' : p.orgFabric === 'contrast' ? 'contrast' : p.seamFinish === 'lined' ? 'lining' : 'shell');

  // The fabric roles the organiser's parts use (for the Fabric step and the Library).
  function roles(p) {
    if (!on(p)) return [];
    const out = [];
    if (p.orgStretch || zipKind(p) === 'mesh') out.push('stretchMesh');
    if (zipKind(p) !== 'none') out.push(fabricRole(p));
    return out;
  }

  // ---- Sizes from a face ----
  // Positions are u across (0 = the face's centre) and v down from the top of the
  // usable box, which sits `m` inside the face's outline all round.
  function layout(p, h) {
    const m = Math.max(12, 0.3 * (h.rr || 0) + 4.5);   // keeps the box's bottom corners inside a rounded corner
    const Wu = h.w - 2 * m, Hu = h.h - 2 * m;
    const L = { m, Wu, Hu, warnings: [] };
    if (Wu < 70 || Hu < 45) { L.small = true; return L; }
    const z = P.zipper(p), zip = zipKind(p), sa = p.sa;
    const skip = (what, why) => L.warnings.push(`${what} left out of {faces}: ${why}.`);
    let vz = 0;
    if (p.orgPen) {
      L.pen = { u: -Wu / 2, v: 0, w: Math.min(PEN.loops * PEN.loopW, Wu / 2), h: PEN.h };
      vz = PEN.h + 8;
    }
    const Zh = Hu - vz;
    L.vz = vz; L.Zh = Zh;
    let stretchRoom = Zh;
    if (zip === 'mesh') {
      if (Zh < 70 || Wu < 100) skip('The mesh zip pocket', 'the face is too small');
      else {
        const Wm = Math.min(Wu, clamp(Wu * 0.62, 90, 240));
        const hm = Math.min(Zh, clamp(Zh * (p.orgStretch ? 0.58 : 0.92), 70, 170));
        const body = Math.max(10, hm - FACING - z.exposed);
        const n = clamp(p.orgCells | 0, 2, 6), Wc = Wm - 2 * OSA, hc = clamp(body * 0.6, 28, 90);
        L.mesh = { u: -Wm / 2, v: vz, w: Wm, h: hm, body, n, Wc, hc, vc: vz + hm - OSA - hc };
        stretchRoom = Zh - hm - 8;
      }
    } else if (zip === 'wings') {
      const hO = Math.min(Zh, clamp(Zh * 0.9, 45, 180)), slant = Math.min(hO * 0.2, 25), hP = hO - slant;
      const ww = clamp(Wu * 0.13, 18, 45), wz = Wu - 2 * ww;
      if (Zh < 45 || wz < 70) skip('The wings and zip pocket', 'the face is too small');
      else {
        L.wings = { vW: Hu - hO, hO, hP, ww, wz, slant };
        if (p.orgSlip) {
          const avail = hP - z.exposed - SLIP_UP - 8;
          if (avail < 20) skip('The slip pocket', 'the zip pocket is too short for it — use a taller face or turn off the pen loop');
          else L.slip = { shp: Math.min(avail, 75), v: Hu - hO + hP - SLIP_UP - Math.min(avail, 75) };
        }
      }
    }
    if (p.orgStretch) {
      if (stretchRoom < 35) skip('The stretch pocket', 'there is no room below the other parts');
      else { const ph = Math.min(stretchRoom, clamp(Zh * 0.55, 35, 130)); L.stretch = { u: -Wu / 2, v: Hu - ph, w: Wu, h: ph }; }
    }
    return L;
  }

  // ---- Pieces for one face size ----
  // ctx: { p, F (cut copies of the face), tag (id and name suffix when faces differ), role, f }
  function pieces(L, ctx) {
    const p = ctx.p, F = ctx.F, sa = p.sa, z = P.zipper(p), role = ctx.role;
    const id = (s) => 'org-' + s + ctx.id, nm = (s) => 'Organiser — ' + s + ctx.tag;
    const out = { pieces: [], seams: [], hardware: [], specs: [], warnings: [] };
    const add = (o) => { const pc = P.piece(Object.assign({ lineable: false, isRect: true }, o)); out.pieces.push(pc); return pc; };
    const seam = (name, length, count, a, b) => out.seams.push({ name, length, count: count * F, bound: false, a, b });
    const E = P.edge, Rv = P.rev, f = ctx.f;
    const Line = (x1, y1, x2, y2, style, label) => ({ type: 'line', style, x1, y1, x2, y2, label });
    const parts = [];

    if (L.stretch) {
      const { w: Wu, h: ph } = L.stretch, e = p.orgElastic;
      const sh = G.rect(Wu, 2 * ph, OSA, OSA, OSA, OSA);
      const pc = add({ id: id('stretch'), name: nm('stretch pocket'), qty: F, material: 'stretchMesh', grain: 'horizontal', shape: sh,
        marks: [Line(0, ph, Wu, ph, 'fold', e ? 'fold, elastic in the fold' : 'fold (pocket top)'), Line(Wu / 2, 0, Wu / 2, 2 * ph, 'place', 'stitch down the middle')],
        notches: [{ x: Wu / 2, y: 0 }, { x: Wu / 2, y: 2 * ph }],
        note: `Fold in half${e ? ' with the elastic along the fold' : ''}, baste the raw edges to the face inside ${f(OSA)} of the edge, then stitch down the middle into two pockets${e ? ' with a bartack through the elastic' : ''}. Ballpoint needle; basting tape in the allowance keeps the mesh from stretching.` });
      seam('Stretch pocket to face (baste)', G.perimeter(pc.finished), 1, E(id('stretch')), { len: G.perimeter(pc.finished), label: 'face' });
      if (e) out.hardware.push({ item: `Flat elastic ${f(ELASTIC)} — stretch pocket fold`, qty: F, length: Wu, note: 'Along the pocket fold; bartack through it at the middle' });
      parts.push(`stretch pocket ${f(Wu)} × ${f(ph)}`);
    }

    if (L.wings) {
      const { hO, hP, ww, wz, slant } = L.wings;
      // A wing is the folded flap's outline mirrored about its fold: outer edge (basted to the face) 2·hO, inner edge (to the pocket) 2·hP.
      const wsh = G.builder(0, -hO).line(ww, -hP, sa).line(ww, 0, sa).line(ww, hP, sa).line(0, hO, sa).line(0, 0, OSA).close(OSA);
      G.nameEdges(wsh, { slantTop: [0, 1], inner: [1, 3], slantBot: [3, 4], outer: [4, 6] });
      const crease = ww / 2, cy = (hO + hP) / 2;
      const wing = add({ id: id('wing'), name: nm('wing'), qty: 2 * F, shape: wsh, isRect: false,
        marks: [Line(0, 0, ww, 0, 'fold', 'fold in half'), P.pleat(crease, -cy, crease, cy, -ww / 4, 0, 'accordion crease')],
        notches: [{ x: 0, y: 0 }, { x: ww, y: 0 }],
        note: 'Fold in half right sides together, sew the slanted edge only, turn out and topstitch three sides. Outer edge stitched flat to the face, inner edge sewn to the zip pocket.' });
      const slantLen = P.edgeLength(wing, 'slantTop'), inLen = P.edgeLength(wing, 'inner'), outLen = P.edgeLength(wing, 'outer');
      seam('Wing bottom seam', slantLen, 2, E(id('wing'), 'slantTop'), Rv(id('wing'), 'slantBot'));
      seam('Wing to face (stitch)', outLen, 2, E(id('wing'), 'outer'), { len: outLen, label: 'face, both layers' });

      const zs = G.rect(wz, hP, z.zipSA, sa, sa, sa);
      add({ id: id('zip'), name: nm('zip pocket panel'), qty: 2 * F, shape: zs,
        marks: [Line(0, 0, wz, 0, 'place', 'zipper'), ...(L.slip ? [{ type: 'rect', x: 0, y: hP - SLIP_UP - L.slip.shp, w: wz, h: L.slip.shp, style: 'place', label: 'slip pocket' }] : [])],
        note: 'Sew one panel to each side of the zipper, then the bottom edge (French seam if you like); the sides are sewn to the wings.' });
      seam('Zip pocket zipper', wz, 1, E(id('zip'), 'top'), Rv(id('zip'), 'top'));
      seam('Zip pocket bottom', wz, 1, E(id('zip'), 'bottom'), Rv(id('zip'), 'bottom'));
      seam('Wings to zip pocket sides', inLen, 2, E(id('wing'), 'inner'), [E(id('zip'), 'right'), E(id('zip'), 'left')]);

      const run = P.zipperRun(Object.assign({}, p, { zipEnds: 'tabs', zipPulls: 1 }), wz, sa, 'organiser pocket');
      run.pieces.forEach((pc) => { pc.id += ctx.id; pc.name += ctx.tag; pc.qty *= F; pc.material = role; out.pieces.push(pc); });
      run.hardware.forEach((h) => { h.qty *= F; out.hardware.push(h); });
      parts.push(`zip pocket ${f(wz)} × ${f(hP)} on ${f(ww)} wings`);

      if (L.slip) {
        const shp = L.slip.shp;
        add({ id: id('slip'), name: nm('slip pocket'), qty: F, shape: G.rect(wz, 2 * shp, sa, sa, sa, sa),
          marks: [Line(0, shp, wz, shp, 'fold', 'fold (pocket top)'), Line(wz / 2, shp, wz / 2, 2 * shp, 'place', 'stitch down the middle')],
          note: `Fold in half, sew the bottom edge, turn out${p.orgSlipFuse ? '; fuse the web inside first' : ''}. Baste on the zip pocket ${f(SLIP_UP)} above its bottom edge, then stitch down the middle.` });
        seam('Slip pocket bottom', wz, 1, E(id('slip'), 'top'), Rv(id('slip'), 'bottom'));
        seam('Slip pocket to zip pocket (baste sides)', 4 * shp, 1, [E(id('slip'), 'right'), E(id('slip'), 'left')], { len: 4 * shp, label: 'zip pocket' });
        if (p.orgSlipFuse) out.hardware.push({ item: 'Fusible web, medium weight — slip pocket', qty: F, note: `Cut to the slip pocket without allowance: ${f(wz - 2 * sa)} × ${f(2 * shp - 2 * sa)}` });
        parts.push(`slip pocket ${f(wz)} × ${f(shp)}`);
      }
    }

    if (L.mesh) {
      const { w: Wm, h: hm, body, n, Wc, hc } = L.mesh;
      add({ id: id('mzface'), name: nm('mesh pocket facing'), qty: F, shape: G.rect(Wm, FACING, OSA, OSA, z.zipSA, OSA),
        note: 'Zipper edge is the bottom (smaller allowance).' });
      add({ id: id('mzbody'), name: nm('mesh zip pocket'), qty: F, material: 'stretchMesh', shape: G.rect(Wm, body, z.zipSA, OSA, OSA, OSA),
        note: 'Zipper edge is the top (smaller allowance).' });
      const cells = G.rect(Wc, 2 * hc, OSA, OSA, OSA, OSA);
      const stitches = Array.from({ length: n - 1 }, (_, i) => Line(Wc * (i + 1) / n, 0, Wc * (i + 1) / n, 2 * hc, 'place', i ? '' : 'stitch lines'));
      const cp = add({ id: id('mcells'), name: nm('small mesh pockets'), qty: F, material: 'stretchMesh', grain: 'horizontal', shape: cells,
        marks: [Line(0, hc, Wc, hc, 'fold', 'fold (pocket top)'), ...stitches],
        note: `Fold in half, baste the raw edges to the face, then stitch ${n - 1} lines to make ${n} small pockets.` });
      seam('Mesh pocket zipper', Wm, 1, E(id('mzface'), 'bottom'), E(id('mzbody'), 'top'));
      const bodyEdges = [E(id('mzbody'), 'right'), E(id('mzbody'), 'bottom'), E(id('mzbody'), 'left')];
      seam('Mesh pocket to face (stitch)', 2 * body + Wm, 1, bodyEdges, { len: 2 * body + Wm, label: 'face' });
      seam('Mesh pocket facing to face (stitch)', 2 * FACING + Wm, 1, [E(id('mzface'), 'left'), E(id('mzface'), 'top'), E(id('mzface'), 'right')], { len: 2 * FACING + Wm, label: 'face' });
      seam('Small pockets to face (baste)', G.perimeter(cp.finished), 1, E(id('mcells')), { len: G.perimeter(cp.finished), label: 'face' });
      const run = P.zipperRun(Object.assign({}, p, { zipEnds: 'intoSeam', zipPulls: 1 }), Wm, OSA, 'mesh pocket');
      run.pieces.forEach((pc) => { pc.id += ctx.id; pc.name += ctx.tag; pc.qty *= F; pc.material = role; out.pieces.push(pc); });
      run.hardware.forEach((h) => { h.qty *= F; out.hardware.push(h); });
      parts.push(`mesh zip pocket ${f(Wm)} × ${f(hm)} with ${n} small pockets`);
    }

    if (L.pen) {
      out.hardware.push({ item: `Flat elastic ${f(PEN.h)} — pen loop`, qty: F, length: L.pen.w + 2 * OSA,
        note: `Stitch the top edge flat; fold the bottom edge under ${f(OSA)} and sew at the position marks, spreading the slack; then stitch down the middle into ${PEN.loops} loops` });
      seam('Pen loop elastic to face (top and bottom)', L.pen.w, 2, { len: L.pen.w, label: 'elastic' }, { len: L.pen.w, label: 'face' });
      parts.push(`pen loop (${PEN.loops} loops)`);
    }
    out.parts = parts;
    return out;
  }

  // ---- Marks on a host face ----
  function marks(L, host, hp) {
    const X = (u) => host.cx + host.dir * u + hp.tx, Y = (v) => host.top + host.dir * (L.m + v) + hp.ty;
    const rect = (u, v, w, h, label) => { const a = [X(u), X(u + w)], b = [Y(v), Y(v + h)]; return { type: 'rect', x: Math.min(...a), y: Math.min(...b), w: Math.abs(a[1] - a[0]), h: Math.abs(b[1] - b[0]), style: 'place', label }; };
    const line = (u1, v1, u2, v2, label) => ({ type: 'line', style: 'place', x1: X(u1), y1: Y(v1), x2: X(u2), y2: Y(v2), label });
    const dr = (u, v, label) => P.drill(X(u), Y(v), label);
    const out = [];
    if (L.pen) {
      const q = L.pen;
      out.push(rect(q.u, q.v, q.w, q.h, 'pen loop'), line(q.u + q.w / 2, q.v, q.u + q.w / 2, q.v + q.h, ''),
        dr(q.u, q.v + q.h, 'pen loop'), dr(q.u + q.w / 2, q.v + q.h), dr(q.u + q.w, q.v + q.h));
    }
    if (L.stretch) {
      const q = L.stretch;
      out.push(rect(q.u, q.v, q.w, q.h, 'stretch pocket'), line(0, q.v, 0, q.v + q.h, ''),
        dr(q.u, q.v), dr(q.u + q.w, q.v), dr(0, q.v, 'bartack'), dr(0, q.v + q.h));
    }
    if (L.wings) {
      const q = L.wings, x0 = -L.Wu / 2, x1 = L.Wu / 2;
      [[x0, 1], [x1, -1]].forEach(([x, s], i) => {
        const xi = x + s * q.ww;
        out.push({ type: 'path', style: 'place', label: i ? '' : 'wing',
          pts: [[x, q.vW], [xi, q.vW], [xi, q.vW + q.hP], [x, q.vW + q.hO], [x, q.vW]].map(([u, v]) => ({ x: X(u), y: Y(v) })) },
        dr(x, q.vW), dr(x, q.vW + q.hO));
      });
      out.push(rect(x0 + q.ww, q.vW, q.wz, q.hP, 'zip pocket'));
    }
    if (L.mesh) {
      const q = L.mesh;
      out.push(rect(q.u, q.v, q.w, q.h, 'mesh zip pocket'), dr(q.u, q.v), dr(q.u + q.w, q.v), dr(q.u, q.v + q.h), dr(q.u + q.w, q.v + q.h));
      out.push(rect(-q.Wc / 2, q.vc, q.Wc, q.hc, 'small pockets'));
      for (let i = 1; i < q.n; i++) out.push(line(-q.Wc / 2 + q.Wc * i / q.n, q.vc, -q.Wc / 2 + q.Wc * i / q.n, q.vc + q.hc, ''));
    }
    return out;
  }

  // The organiser for every host face. `hosts` come from the generator (see the head
  // of this file); `all` is the bag's pieces so far (their marks are added to).
  function build(p, hosts, all) {
    const out = { pieces: [], seams: [], hardware: [], specs: [], warnings: [] };
    if (!on(p)) return out;
    const f = (mm) => BD.units.fmt(mm, p.units);
    const groups = [];
    hosts.forEach((h) => {
      const hp = all.find((x) => x.id === h.piece);
      if (!hp) return;
      const L = layout(p, h);
      if (L.small) { out.warnings.push(`The ${h.name} is too small for the interior organiser.`); return; }
      marks(L, h, hp).forEach((m) => hp.marks.push(m));
      // Faces that come out the same size share their pieces.
      const r2 = (v) => Math.round(v * 100);
      const key = JSON.stringify([L.pen && r2(L.pen.w), L.stretch && [r2(L.stretch.w), r2(L.stretch.h)], L.wings && [L.wings.hO, L.wings.hP, L.wings.ww, L.wings.wz].map(r2),
        L.slip && r2(L.slip.shp), L.mesh && [L.mesh.w, L.mesh.h, L.mesh.body, L.mesh.n, L.mesh.Wc, L.mesh.hc].map(r2)]);
      let g = groups.find((x) => x.key === key);
      if (!g) g = groups[groups.push({ key, L, hosts: [], F: 0 }) - 1];   // faces of the same size share their pieces and warnings
      g.hosts.push(h); g.F += h.faces || 1;
    });
    groups.forEach((g) => g.L.warnings.forEach((w) => out.warnings.push(w.replace('{faces}', 'the ' + g.hosts.map((h) => h.name).join(' and ')))));
    groups.forEach((g, i) => {
      const role = fabricRole(p);
      const tag = groups.length > 1 ? ` (${g.hosts.map((h) => h.name).join(', ')})` : '';
      const r = pieces(g.L, { p, F: g.F, id: groups.length > 1 ? '-' + (i + 1) : '', tag, role, f });
      // Sewn flat inside its face, not part of the bag's shell (BD.sew).
      r.pieces.forEach((pc) => { if (pc.material === 'shell') pc.material = role; pc.sew = { how: 'applied', onto: g.hosts[0].piece }; });
      out.pieces.push(...r.pieces); out.seams.push(...r.seams); out.hardware.push(...r.hardware); out.warnings.push(...r.warnings);
      if (r.parts.length) out.specs.push([`Interior organiser${groups.length > 1 ? ' — ' + g.hosts.map((h) => h.name).join(', ') : ''}`, r.parts.join('; ') + (g.F > 1 ? `, on each of ${g.F} faces` : '')]);
    });
    if (out.pieces.length || out.hardware.length) {
      const lined = p.seamFinish === 'lined';
      out.specs.push(['Organiser attaches to', lined ? 'The lining, before it is sewn in' : (hosts[0] && hosts[0].piece === 'backing' ? 'The back panel\'s backing, before it is basted to the back face' : 'The shell\'s inside — the stitching shows on the outside')]);
    }
    return out;
  }

  return { available, on, roles, layout, build, fabricRole, OSA };
})();
