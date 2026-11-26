// Zippered box pouch (dopp kit / packing cube).
// Finished dims: W = length along zipper, D = depth (front-to-back), H = height.
// opts.taperDrop (the sling): let the zipper drop down the sides of a tapered
// bag too; the pouch keeps drop 0 when tapered unless p.zipDropTaper is set (KEV-403),
// so its saved designs draft as before.
// p.clamshell (wrap gusset, KEV-381): the zipper runs on round the bottom
// corners, so the bag opens flat; the zipper panel becomes a zipper gusset
// (cut in half lengthwise for the zipper) and the gusset a short base gusset.
window.BD = window.BD || {};
BD.designs = BD.designs || {};

BD.designs.pouch = function (p, lining, opts) {
  opts = opts || {};
  const G = BD.geom, P = BD.parts;
  const f = (mm) => BD.units.fmt(mm, p.units);
  const { W, H, D, sa } = p;
  const z = P.zipper(p);
  const out = { pieces: [], seams: [], hardware: [], specs: [], warnings: [], hosts: {} };
  const add = (pc) => out.pieces.push(pc);
  // a, b: the two sides the seam joins (see BD.parts.edgePath).
  const seam = (name, length, count, bound, a, b) => out.seams.push({ name, length, count, bound, a, b });
  const last = () => out.seams[out.seams.length - 1], N = P.nth;
  const E = P.edge, Rv = P.rev, zip = { len: z.exposed, label: 'zipper' };
  // A face the interior organiser can be sewn to (BD.organiser): its piece, centre line and size.
  const inside = (piece, cx, top, dir, w, h, rr, faces, name) => ({ piece, cx, top, dir, w, h, rr, faces, name });

  out.specs.push(['Finished size', `${f(W)} L × ${f(D)} D × ${f(H)} H`]);
  out.specs.push(['Zipper', `${z.size} coil, tape ${f(z.tape)}, seam allowance at zipper ${f(z.zipSA)}`]);

  let zipSpan = W;
  let zipStripLen = W;
  let wrapIn = null, mock3d = {};   // what the 3D preview needs beyond the box: piece ids, or the wrap-gusset form
  // Curve handles (BD.bagEdits), given to the pieces once they are all made:
  // [piece id, () => handles in its drafting coordinates].
  const handleSpecs = [];

  if (p.construction === 'endPanels' || p.construction === 'wrapGusset') {
    // Shaped or tapered gusset (BD.gusset): the zipper panel takes the gusset end's width.
    // A shouldered front split (BD.faceSplit) takes darts out of the front's
    // run, so the front is its own piece and the gusset is drafted between the faces.
    const wantSh = p.construction === 'wrapGusset' && BD.faceSplit.kind(p) === 'shoulder';
    const shaped = p.construction === 'wrapGusset' && (!BD.gusset.plain(p, D) || wantSh);
    const clam = p.construction === 'wrapGusset' && !!p.clamshell;
    // zp: bent zipper panel strips (or a tapered clamshell's halves); zh: an untapered clamshell's half, cut 2.
    let ws = (D - z.exposed) / 2, zipW = D, trap = null, zp = null, zh = null;
    const zipNotches = {};   // a clamshell's notches on its zipper gusset's face edges, from its left end
    if (!shaped && ws < 8) out.warnings.push(`Zipper panel strips are only ${f(ws)} wide — increase depth or use a smaller zipper.`);

    if (p.construction === 'endPanels') {
      // Body wraps front + base + back; end panels close the ends.
      const L = 2 * H + D;
      add(P.piece({
        id: 'body', name: 'Body wrap (front + base + back)', grain: 'vertical',
        shape: G.rect(W, L, sa, sa, sa, sa),
        notches: [{ x: W / 2, y: 0 }, { x: W / 2, y: L }, { x: 0, y: H }, { x: 0, y: H + D }, { x: W, y: H }, { x: W, y: H + D }],
        marks: [
          { type: 'line', x1: 0, y1: H, x2: W, y2: H, style: 'fold', label: 'base edge' },
          { type: 'line', x1: 0, y1: H + D, x2: W, y2: H + D, style: 'fold', label: 'base edge' }
        ],
        isRect: true
      }));
      add(P.piece({
        id: 'end', name: 'End panel', qty: 2, shape: G.rect(D, H, sa, sa, sa, sa),
        notches: [{ x: D / 2, y: 0 }], isRect: true
      }));
      out.hosts.front = { pieceId: 'body', cx: W / 2, top: 0, dir: 1 };
      out.hosts.back = { pieceId: 'body', cx: W / 2, top: L, dir: -1 };
      out.inside = [inside('body', W / 2, 0, 1, W, H, 0, 1, 'front face'), inside('body', W / 2, L, -1, W, H, 0, 1, 'back face')];
      mock3d = { ids: { front: 'body', back: 'body', base: 'body', left: 'end', right: 'end', top: 'zstrip' } };
      seam('Zipper panel to body', W, 2, true, E('zstrip', 'bottom'), Rv('body', 'top'));
      // Sewn up (BD.sew): one strip to each end of the body; each end panel runs
      // round from its strip, across the zipper, down the other strip and the body's side.
      last().sew = [[N(E('zstrip', 'bottom'), 0), Rv('body', 'top')], [N(E('zstrip', 'bottom'), 1), Rv('body', 'bottom')]];
      // The whole end panel, from its zipper edge round: zipper panel end, then down the body's side.
      seam('End panel set-in', 2 * D + 2 * H, 2, true, E('end'),
        [E('zstrip', 'right'), zip, E('zstrip', 'left'), E('body', 'right')]);
      last().sew = [[N(E('end'), 0), [N(Rv('zstrip', 'right'), 0), zip, N(Rv('zstrip', 'left'), 1), Rv('body', 'right')]],
        [N(E('end'), 1), [N(Rv('zstrip', 'right'), 1), zip, N(Rv('zstrip', 'left'), 0), Rv('body', 'left')]]];
    } else {
      // Front/back faces with a gusset that wraps sides + base; zipper panel on top.
      const rMax = Math.max(0, Math.min(W, H) / 2 - 0.5), r = Math.max(0, Math.min(p.cornerRadius, rMax));
      // Corner handles (BD.bagEdits): the top and the bottom corners' radii, each mirrored left/right.
      const held = [], rt = BD.bagEdits.apply(p, 'corner.top', r, 0, rMax, held), rb = BD.bagEdits.apply(p, 'corner.base', r, 0, rMax, held);
      const R4 = (a, b) => (a === b ? a : { tl: a, tr: a, br: b, bl: b });
      // Width handles for the stations `edit` (BD.gusset.stations) on the gusset
      // band gus = [id, face edge, other edge] and, on a clamshell (c: half the
      // zipper gusset's share of the loop), on its zipper gusset halves `zips`.
      const widthHandles = (edit, c, gus, zips) => {
        const onG = [], onZ = [];
        edit.forEach((e) => {
          const Ts = e.t < 1e-9 ? (c ? [0] : [0, 1]) : Math.abs(e.t - 0.5) < 1e-9 ? [0.5] : [e.t, 1 - e.t];
          Ts.forEach((T) => {
            const h = { key: e.key, part: String(onG.length + onZ.length), value: e.value, range: e.range };
            if (!c) onG.push(Object.assign(h, { u: T }));
            else if (T > c + 1e-6 && T < 1 - c - 1e-6) onG.push(Object.assign(h, { u: (T - c) / (1 - 2 * c) }));
            else onZ.push(Object.assign(h, { u: ((T + c) % 1) / (2 * c) }));
          });
        });
        handleSpecs.push([gus[0], () => BD.bagEdits.onBand(p, gus[1], gus[2], onG)]);
        zips.forEach(([id, e, o]) => handleSpecs.push([id, () => BD.bagEdits.onBand(p, e, o, onZ)]));
      };
      const sa4 = { top: sa, right: sa, bottom: sa, left: sa };
      const face = G.roundedRect(W, H, R4(rt, rb), sa4);
      const Pf = G.perimeter(face.pts);
      const lz0 = W - 2 * rt;
      // A tapered front is the face inset all round; the zipper then stays on the top's straight.
      const t = shaped ? Math.max(0, Math.min(BD.gusset.inset(p), Math.min(W, H) / 2 - 15)) : 0;
      // Front face split (KEV-382): a shouldered one plans its darts on the front face.
      let sp = null;
      if (wantSh) {
        sp = BD.faceSplit.shoulder(p, W - 2 * t, H - 2 * t, Math.max(0, rt - t), Math.max(0, rb - t));
        if (sp.error) { out.warnings.push(sp.error); sp = null; }
      }
      const sep = t > 0 || !!sp;
      if (BD.faceSplit.kind(p)) out.split = { kind: BD.faceSplit.kind(p), plan: sp, off: { x: t, y: t }, error: wantSh && !sp };
      // The front's stitch line from s0 to s1 as the gusset meets it: less any dart openings.
      const clen = sp ? sp.len : (s0, s1) => s1 - s0;
      const maxDrop = Math.max(0, (Pf / 2 - lz0) / 2 - 10);
      // A clamshell's base gusset: the base between the corners unless set, at most half the way round.
      const Lb = clam ? Math.max(25, Math.min(p.baseGusset > 0 ? p.baseGusset : W - 2 * rb, Pf / 2)) : 0;
      const drop = clam ? (Pf - Lb - lz0) / 2 : t > 0 && !opts.taperDrop && !p.zipDropTaper ? 0 : Math.max(0, Math.min(p.zipDrop || 0, maxDrop));
      zipSpan = zipStripLen = lz0 + 2 * drop;
      const Lg = Pf - zipStripLen;
      // Arc length from the top centre to the middle of a top corner.
      const sTop = (w, rr) => w / 2 - rr + Math.PI * rr / 4, sTR = sTop(W, rt);
      // Notches on a run from the zipper end, s0 to s0 + len along the face, at arc lengths s from the top centre.
      const within = (list, s0, len, L) => list.map((s) => ((s - s0) % L + L) % L).filter((x) => x > 1 && x < len - 1);
      // Notches: top centre, zipper panel ends, bottom corners and base centre.
      // (rr: the top corners' radius, rv: the bottom's.)
      const sCorner = (w, h, rr, rv) => w / 2 - rr + Math.PI * rr / 2 + (h - rr - rv) + Math.PI * rv / 4;
      const sBR = sCorner(W, H, rt, rb);
      // Arc lengths from the top centre, clockwise, to the key points on a face's
      // right half: top straight end, side top, side bottom, base corner end, base centre.
      const kpos = (w, h, rr, rv) => { const q = Math.PI * rr / 2, qv = Math.PI * rv / 2, k0 = w / 2 - rr, k2 = k0 + q + h - rr - rv; return [k0, k0 + q, k2, k2 + qv, k2 + qv + w / 2 - rv]; };
      const sBL = Pf - sBR;
      add(P.piece({
        id: 'face', name: sep ? 'Back face' : 'Front / back face', qty: sep ? 1 : 2, shape: face,
        notches: [0, zipStripLen / 2, Pf - zipStripLen / 2, sBR, Pf / 2, sBL].concat(clam ? [sTR, Pf - sTR] : []).map((s) => ({ s })),
        isRect: rt === 0 && rb === 0
      }));
      const gx = clam ? within([sBR, Pf / 2, sBL], zipStripLen / 2, Lg, Pf) : [sBR, Pf / 2, sBL].map((s) => s - zipStripLen / 2);
      // The zipper's run on the back face, over the top from one end to the other (a clamshell's zipper gusset).
      const overRun = () => P.edgePath(face, [Pf - zipStripLen / 2, Pf + zipStripLen / 2]);
      const zipFaceNotches = within([0, sTR, Pf - sTR, sBR, sBL], Pf - zipStripLen / 2, zipStripLen, Pf);
      if (clam) zipNotches.back = zipNotches.front = zipFaceNotches;
      if (!shaped) {
        add(P.piece({
          id: 'gusset', name: clam ? 'Base gusset' : 'Side + base gusset', grain: 'horizontal',
          shape: G.rect(Lg, D, sa, sa, sa, sa),
          notches: gx.flatMap((x) => [{ x, y: 0 }, { x, y: D }]), isRect: true
        }));
        out.hosts.front = { pieceId: 'face', cx: W / 2, top: 0, dir: 1 };
        out.hosts.back = out.hosts.front;
        wrapIn = { back: { run: P.edgePath(face, [zipStripLen / 2, Pf - zipStripLen / 2]), close: P.edgePath(face, [Pf - zipStripLen / 2, zipStripLen / 2]) }, front: null, widths: [[0, D], [0.5, D]] };
        if (clam) wrapIn.zip = { back: { run: overRun() }, front: null, widths: wrapIn.widths };
        seam('Zipper panel ends to gusset', D, 2, true, E('gusset', 'left'), [E('zstrip', 'right'), zip, E('zstrip', 'left')]);
        // Sewn up (BD.sew): each gusset end takes one end of both strips.
        last().sew = [[E('gusset', 'left'), [N(Rv('zstrip', 'right'), 1), zip, N(Rv('zstrip', 'left'), 0)]],
          [E('gusset', 'right'), [N(Rv('zstrip', 'right'), 0), zip, N(Rv('zstrip', 'left'), 1)]]];
        // Face all round from one end of the zipper panel: gusset, then the zipper panel strip.
        seam('Face to gusset + zipper panel', Pf, 2, true, E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]),
          [E('gusset', 'top'), E('zstrip', 'bottom')]);
        // Sewn up: the front to the gusset's top edge and one strip, the back to its bottom edge and the other.
        last().sew = [[N(E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]), 0), [Rv('gusset', 'top'), N(Rv('zstrip', 'bottom'), 0)]],
          [N(E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]), 1), [Rv('gusset', 'bottom'), N(Rv('zstrip', 'bottom'), 1)]]];
        out.specs.push([clam ? 'Base gusset length (finished)' : 'Gusset length (finished)', f(Lg)]);
        // Width handles on the plain gusset (and a clamshell's plain zipper gusset halves).
        const flat = (L, h) => [[{ x: 0, y: 0 }, { x: L, y: 0 }], [{ x: 0, y: h }, { x: L, y: h }]];
        const [gt, gb] = flat(Lg, D), [zt, zb] = flat(zipStripLen, ws);
        if (clam) {
          widthHandles(BD.gusset.stations(p, D, (W / 2 - rt + Math.PI * rt / 2 + H / 2 - rt) / Pf, z.exposed + 6).edit, zipStripLen / (2 * Pf),
            ['gusset', gt, gb], [['zstrip', zb, zt]]);
        } else widthHandles(BD.gusset.stations(p, D, BD.gusset.along(wrapIn.back.run, { x: W, y: H / 2 }) / Lg, z.exposed + 6).edit, 0, ['gusset', gt, gb], []);
        out.faces = { W, H, r, rt, rb, t: 0, Wf: W, Hf: H, rf: r, rft: rt, rfb: rb, Pf, Pa: Pf, sb: zipStripLen / 2, sf: zipStripLen / 2, clam, fLen: clen };
      } else {
        // Corners and base centre on a face's gusset run, from the zipper panel round.
        const keys = (w, h, rr, rv, d) => [[w - rr, 0], [w, rr], [w, h - rv], [w - rv, h], [w / 2, h], [rv, h], [0, h - rv], [0, rr], [rr, 0]]
          .map(([x, y]) => ({ x: x + d, y: y + d }));
        const back = { run: P.edgePath(face, [zipStripLen / 2, Pf - zipStripLen / 2]), close: P.edgePath(face, [Pf - zipStripLen / 2, zipStripLen / 2]), keys: keys(W, H, rt, rb, 0) };
        let front = null, ff = null, a = zipStripLen, Pa = Pf, sa1 = sBR, Wf = W, rf = r, rft = rt, rfb = rb, seg = 0;
        // The front's stitch line between two arc lengths, and its key points, as
        // the gusset meets them: with shoulder darts closed (BD.faceSplit.shoulder).
        const frun = (s0, s1) => (sp ? sp.run(s0, s1) : P.edgePath(ff, [s0, s1]));
        const fkeys = (list) => list.map((q) => { const m = sp ? sp.key({ x: q.x - t, y: q.y - t }) : { x: q.x - t, y: q.y - t }; return { x: m.x + t, y: m.y + t }; });
        // Where a shoulder dart closes on the front's run (right side, left side).
        const darts = sp ? [sp.cut[0][0], sp.cut[1][0]] : [];
        if (sep) {
          Wf = W - 2 * t; rf = Math.max(0, r - t); rft = Math.max(0, rt - t); rfb = Math.max(0, rb - t);
          ff = G.roundedRect(Wf, H - 2 * t, R4(rft, rfb), sa4);
          Pa = G.perimeter(ff.pts); a = Wf - 2 * rft; sa1 = sCorner(Wf, H - 2 * t, rft, rfb);
          if (drop > 0) {
            // A zipper down the sides ends on the front where the back's end maps
            // to: the same fraction of the way between the same two key points.
            const Kb = kpos(W, H, rt, rb), Kf = kpos(Wf, H - 2 * t, rft, rfb), sb = zipStripLen / 2;
            while (seg < 3 && sb > Kb[seg + 1]) seg++;
            const span = Kb[seg + 1] - Kb[seg];
            a = 2 * (Kf[seg] + (span > 1e-9 ? (sb - Kb[seg]) / span : 0) * (Kf[seg + 1] - Kf[seg]));
          }
          front = { run: G.translate(frun(a / 2, Pa - a / 2), t, t), close: G.translate(frun(Pa - a / 2, Pa + a / 2), t, t), keys: fkeys(keys(Wf, H - 2 * t, rft, rfb, t)) };
          // A one-piece (lining) front sews the shoulder darts; the shell's is cut in two by BD.faceSplit.apply.
          const dm = sp && lining ? BD.faceSplit.dartMarks(sp) : { marks: [], notches: [] };
          add(P.piece({ id: 'front', name: 'Front face', qty: 1, shape: ff, marks: dm.marks,
            notches: [0, a / 2, Pa - a / 2, sa1, Pa / 2, Pa - sa1].concat(clam ? [sTop(Wf, rft), Pa - sTop(Wf, rft)] : []).map((s) => ({ s })).concat(dm.notches), isRect: rft === 0 && rfb === 0 && !sp }));
        }
        // Below a zipper drop, the gusset's key points start after the drop's segment.
        if (front && drop > 0) [back, front].forEach((x) => { x.keys = [x.run[0], ...x.keys.slice(seg + 1, 8 - seg), x.run[x.run.length - 1]]; });
        let widths, wZip = null, loopSt = null;
        if (clam) {
          // One width profile round the whole loop (top centre, sides, base
          // centre), shared out between the base gusset and the zipper gusset.
          loopSt = BD.gusset.stations(p, D, (W / 2 - rt + Math.PI * rt / 2 + H / 2 - rt) / Pf, z.exposed + 6, held);
          const c = zipStripLen / (2 * Pf), Wl = BD.gusset.loop(loopSt), flat = BD.gusset.uniform(loopSt);
          widths = flat ? [[0, loopSt[0][1]], [0.5, loopSt[0][1]]] : (u) => Wl(c + (1 - 2 * c) * u);
          wZip = flat ? widths : (u) => Wl(1 - c + 2 * c * u);
        } else {
          const tSide = BD.gusset.along(back.run, { x: W, y: H / 2 }) / Lg;
          widths = BD.gusset.stations(p, D, tSide, z.exposed + 6, held);
        }
        wrapIn = { back, front, widths };
        const g = BD.gusset.join(back, front, widths, sa4);
        if (!clam) widthHandles(widths.edit, 0, ['gusset', g.top, g.bot], []);
        if (sep) handleSpecs.push(['front', () => BD.bagEdits.corners(p, Wf, H - 2 * t, 0, 0, {
          top: { r: rft, value: rt, range: [-r, rMax - r] }, base: { r: rfb, value: rb, range: [-r, rMax - r] } })]);
        const fx = [sa1, Pa / 2, Pa - sa1].concat(darts);
        add(P.piece({ id: 'gusset', name: clam ? 'Base gusset' : 'Side + base gusset', grain: 'horizontal', shape: g.shape,
          notches: g.notches((clam ? within(fx, a / 2, Pa - a, Pa) : fx.map((s) => s - a / 2)).map((x) => clen(a / 2, a / 2 + x)), gx) }));
        out.hosts.front = { pieceId: sep ? 'front' : 'face', cx: Wf / 2, top: 0, dir: 1 };
        out.hosts.back = { pieceId: 'face', cx: W / 2, top: 0, dir: 1 };
        // The zipper panel spans the gusset's end. A front narrower across its
        // straight top (inset past the corner radius) makes its strips trapezoids.
        zipW = g.ends[0];
        ws = (zipW - z.exposed) / 2;
        // The faces' runs over the top, from one zipper end to the other.
        const over = (run, kk, cx, cy) => ({ run, keys: [run[0], ...kk.slice(8 - seg), { x: cx, y: cy }, ...kk.slice(0, seg + 1), run[run.length - 1]] });
        const overBack = () => over(overRun(), keys(W, H, rt, rb, 0), W / 2, 0);
        const overFront = () => over(G.translate(frun(Pa - a / 2, Pa + a / 2), t, t), fkeys(keys(Wf, H - 2 * t, rft, rfb, t)), ...(([q]) => [q.x, q.y])(fkeys([{ x: t + Wf / 2, y: t }])));
        if (clam) {
          // The zipper gusset: the band over the top, cut in half lengthwise
          // for the zipper (BD.gusset.zipGusset). Untapered, its halves are
          // the same piece; tapered, a front and a back half.
          const zg = BD.gusset.zipGusset(front ? overBack() : { run: overRun() }, front ? overFront() : null, wZip, z.exposed, { face: sa, zip: z.zipSA, ends: sa });
          if (front) zp = zg; else zh = zg;
          widthHandles(loopSt.edit, zipStripLen / (2 * Pf), ['gusset', g.top, g.bot],
            front ? [['zstripF', zg.front.top, zg.front.bot], ['zstripB', zg.back.bot, zg.back.top]] : [['zstrip', zg.back.bot, zg.back.top]]);
          wrapIn.zip = { back: front ? overBack() : { run: overRun() }, front: front ? overFront() : null, widths: wZip };
          ws = zg.ws;
          zipSpan = zg.lz;
          if (zg.wsMin < 3) out.warnings.push('The zipper gusset is narrower than the zipper somewhere — widen the gusset at the top.');
          if (zg.ease > 0.02) out.warnings.push(`The taper puts the zipper on a cone: its halves' zipper edges are ${Math.round(zg.ease * 100)}% off the zipper's length — ease them on, or taper less.`);
        } else if (front && drop > 0) {
          // Tapered with a drop: the zipper panel bends round the top corners, so
          // its strips are cut from the band over the top (BD.gusset.zipPanel).
          zp = BD.gusset.zipPanel(overBack(), overFront(), widths[0][1], z.exposed, { face: sa, zip: z.zipSA, ends: sa });
          ws = zp.ws;
          zipSpan = zp.lz;
          if (zp.ease > 0.02) out.warnings.push(`The taper puts the zipper on a cone: its strips' edges are ${Math.round(zp.ease * 100)}% off the zipper's length — ease them on, or taper less at the zipper.`);
        } else if (Math.abs(zipStripLen - a) > 1e-6) {
          const lz = (a + zipStripLen) / 2, dx = (zipStripLen - a) / 4;
          ws = Math.sqrt(Math.max(0, ws * ws - dx * dx));
          trap = { a, b: zipStripLen, lz, dx };
          zipSpan = lz;
        }
        if (ws < 8) out.warnings.push(`Zipper panel strips are only ${f(ws)} wide — widen the gusset at the zipper or use a smaller zipper.`);
        const zF = trap || zp ? 'zstripF' : 'zstrip', zB = trap || zp ? 'zstripB' : 'zstrip';
        seam('Zipper panel ends to gusset', zipW, 2, true, E('gusset', 'left'), [E(zF, 'right'), zip, E(zB, zp ? 'right' : 'left')]);
        // Sewn up (BD.sew): the front strip is copy 0 and the back strip copy 1
        // when they are one piece cut twice. Each gusset end takes one end of
        // both strips; bent strips (zp) have their face edges on the outside.
        const Fs = (e) => (zF === zB ? N(e, 0) : e), Bs = (e) => (zF === zB ? N(e, 1) : e);
        last().sew = zp ? [[E('gusset', 'left'), [Bs(Rv(zB, 'right')), zip, Fs(Rv(zF, 'right'))]], [E('gusset', 'right'), [Fs(Rv(zF, 'left')), zip, Bs(Rv(zB, 'left'))]]]
          : [[E('gusset', 'left'), [Bs(Rv(zB, 'right')), zip, Fs(Rv(zF, 'left'))]], [E('gusset', 'right'), [Fs(Rv(zF, 'right')), zip, Bs(Rv(zB, 'left'))]]];
        const backSide = [Rv('gusset', 'bottom'), Bs(Rv(zB, 'bottom'))];
        if (front) {
          const fside = sp ? sp.skip(a / 2, a / 2 + Pa).map((rg) => E('front', rg)) : E('front', [a / 2, a / 2 + Pa]);
          // The lining's front stays one piece and sews the shoulder darts (the shell's go into the
          // Front A / B seam): each dart folds its mouth shut, half onto half (BD.sew).
          if (sp && lining) {
            const rs = sp.skip(a / 2, a / 2 + Pa), mouths = rs.slice(1).map((r, i) => [rs[i][1], r[0]]);
            (out.finishes = out.finishes || []).push({ name: 'Shoulder darts', how: 'caught',
              sew: mouths.map(([g0, g1]) => [E('front', [g0, (g0 + g1) / 2]), Rv('front', [(g0 + g1) / 2, g1])]) });
          }
          seam('Front face to gusset + zipper panel', clen(a / 2, a / 2 + Pa), 1, true, fside, [E('gusset', 'top'), E(zF, zp ? 'top' : 'bottom')]);
          seam('Back face to gusset + zipper panel', Pf, 1, true, E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]), [Rv('gusset', 'bottom'), zp ? Rv(zB, 'bottom') : E(zB, 'bottom')]);
          last().sew = [[E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]), backSide]];
        } else {
          seam('Face to gusset + zipper panel', Pf, 2, true, E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]), [E('gusset', 'top'), E('zstrip', 'bottom')]);
          last().sew = [[N(E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]), 0), [E('gusset', 'top'), Fs(E(zF, 'bottom'))]],
            [N(E('face', [zipStripLen / 2, zipStripLen / 2 + Pf]), 1), backSide]];
        }
        out.specs.push([clam ? 'Base gusset length (finished)' : 'Gusset length (finished)', front ? `${f(clen(a / 2, Pa - a / 2))} front edge, ${f(Lg)} back edge` : f(Lg)]);
        if (clam) out.specs.push(['Gusset width', `${f(loopSt[0][1])} at the top, ${f(loopSt[1][1])} at the sides, ${f(loopSt[2][1])} at the base`]);
        else out.specs.push(['Gusset width', `${f(widths[0][1])} at the zipper, ${f(widths[1][1])} at the sides, ${f(widths[2][1])} at the base`]);
        if (t > 0) out.specs.push(['Front face', `${f(t)} smaller each side than the back`]);
        out.faces = { W, H, r, rt, rb, t, Wf, Hf: H - 2 * t, rf, rft, rfb, Pf, Pa, sb: zipStripLen / 2, sf: a / 2, clam, fLen: clen, sep, split: sp };
        if (clam && sep) zipNotches.front = within([0, sTop(Wf, rft), Pa - sTop(Wf, rft), sa1, Pa - sa1].concat(darts), Pa - a / 2, a, Pa).map((x) => clen(Pa - a / 2, Pa - a / 2 + x));
      }
      handleSpecs.push(['face', () => BD.bagEdits.corners(p, W, H, 0, 0, {
        top: { r: rt, value: rt, range: [-r, rMax - r] }, base: { r: rb, value: rb, range: [-r, rMax - r] } })]);
      out.warnings.push(...BD.bagEdits.warn(held, f));
      const fk = out.faces;
      // Below the shoulder darts, on a shouldered front.
      const yS = fk.split ? fk.split.yH + fk.split.half + 2 : 0;
      out.inside = fk.sep
        ? [inside('face', W / 2, 0, 1, W, H, Math.max(rt, rb), 1, 'back face'), inside('front', fk.Wf / 2, yS, 1, fk.Wf, fk.Hf - yS, Math.max(fk.rft, fk.rfb), 1, 'front face')]
        : [inside('face', W / 2, 0, 1, W, H, Math.max(rt, rb), 2, 'front and back faces')];
      if (clam) out.specs.push(['Clamshell zipper', `Round the bottom corners to a ${f(Lg)} base gusset; the bag opens flat`]);
      else if (drop > 0) out.specs.push(['Zipper drop down each side', f(drop)]);
    }

    if (wrapIn) {
      const o3 = {
        ids: { back: 'face', front: wrapIn.front ? 'front' : 'face', gusset: 'gusset', topFront: trap || zp ? 'zstripF' : 'zstrip', topBack: trap || zp ? 'zstripB' : 'zstrip' },
        top: 'zip', zip: z.exposed
      };
      // A clamshell's 3D form runs round the whole loop: base gusset, then zipper gusset.
      mock3d = { wrap: wrapIn.zip ? BD.gusset.loopForm(wrapIn, wrapIn.zip, o3) : BD.gusset.form(wrapIn.back, wrapIn.front, wrapIn.widths, o3) };
    }
    if (zp) {
      // Bent strips: the front strip's top sews to the front face and the back
      // strip's bottom to the back face; the zipper runs between them.
      const strip = (id, name, b, zipEdge, nTop, nBot) => {
        const lt = G.polyLength(b.top), lb = G.polyLength(b.bot);
        add(P.piece({ id, name, qty: 1, grain: 'horizontal', shape: b.shape, notches: b.notches(nTop || [lt / 2], nBot || [lb / 2]),
          note: `Zipper edge is the ${zipEdge} (smaller allowance).` }));
      };
      if (clam) {
        strip('zstripF', 'Zipper gusset — front half', zp.front, 'bottom', zipNotches.front, [zp.lz / 2]);
        strip('zstripB', 'Zipper gusset — back half', zp.back, 'top', [zp.lz / 2], zipNotches.back);
        out.specs.push(['Zipper gusset', `${f(ws)} half + ${f(z.exposed)} zipper + ${f(ws)} half at its ends, ${f(zp.lz)} long at the zipper`]);
      } else {
        strip('zstripF', 'Zipper panel strip — front', zp.front, 'bottom');
        strip('zstripB', 'Zipper panel strip — back', zp.back, 'top');
        out.specs.push(['Zipper panel', `${f(ws)} strip + ${f(z.exposed)} zipper + ${f(ws)} strip, ${f(zp.lz)} long at the zipper`]);
      }
      seam('Zipper to panel strips (topstitch)', zp.lz, 2, false, Rv('zstripF', 'bottom'), E('zstripB', 'top'));
    } else if (zh) {
      // An untapered clamshell's zipper gusset: its two halves are one piece, cut 2.
      add(P.piece({ id: 'zstrip', name: 'Zipper gusset half', qty: 2, grain: 'horizontal', shape: zh.back.shape,
        notches: zh.back.notches([zh.lz / 2], zipNotches.back), note: 'Zipper edge is the top (smaller allowance).' }));
      out.specs.push(['Zipper gusset', `${f(ws)} half + ${f(z.exposed)} zipper + ${f(ws)} half at its ends, ${f(zh.lz)} long at the zipper`]);
      seam('Zipper to gusset halves (topstitch)', zh.lz, 2, false, E('zstrip', 'top'), Rv('zstrip', 'top'));
    } else if (trap) {
      // Front and back strips: zipper edge lz on top, face edge a (front) or b (back) below.
      const strip = (id, name, edge) => {
        const d = (trap.lz - edge) / 2;
        const shape = G.builder(0, 0).line(trap.lz, 0, z.zipSA).line(trap.lz - d, ws, sa).line(d, ws, sa).close(sa);
        add(P.piece({ id, name, qty: 1, grain: 'horizontal', note: 'Zipper edge is the top (smaller allowance).',
          shape: G.nameEdges(shape, { top: [0, 1], right: [1, 2], bottom: [2, 3], left: [3, 4] }),
          notches: [{ x: trap.lz / 2, y: 0 }, { x: trap.lz / 2, y: ws }] }));
      };
      strip('zstripF', 'Zipper panel strip — front', trap.a);
      strip('zstripB', 'Zipper panel strip — back', trap.b);
      out.specs.push(['Zipper panel', `${f(ws)} strip + ${f(z.exposed)} zipper + ${f(ws)} strip; ${f(trap.a)} at the front, ${f(trap.b)} at the back`]);
      seam('Zipper to panel strips (topstitch)', trap.lz, 2, false, E('zstripF', 'top'), Rv('zstripB', 'top'));
    } else {
      add(P.piece({
        id: 'zstrip', name: clam ? 'Zipper gusset half' : 'Zipper panel strip', qty: 2, grain: 'horizontal',
        shape: G.rect(zipStripLen, ws, z.zipSA, sa, sa, sa),
        notches: [{ x: zipStripLen / 2, y: 0 }, { x: zipStripLen / 2, y: ws }].concat((zipNotches.back || []).filter((x) => Math.abs(x - zipStripLen / 2) > 1).map((x) => ({ x, y: ws }))), isRect: true,
        note: 'Zipper edge is the top (smaller allowance).'
      }));
      out.specs.push([clam ? 'Zipper gusset' : 'Zipper panel', `${f(ws)} ${clam ? 'half' : 'strip'} + ${f(z.exposed)} zipper + ${f(ws)} ${clam ? 'half' : 'strip'} = ${f(zipW)}`]);
      seam('Zipper to panel strips (topstitch)', zipStripLen, 2, false, E('zstrip', 'top'), Rv('zstrip', 'top'));
    }
    // A clamshell's seams by its own pieces' names: zipper gusset (halves) and base gusset.
    if (clam) out.seams.forEach((x) => { x.name = x.name.replace('Zipper panel ends to gusset', 'Zipper gusset ends to base gusset').replace('gusset + zipper panel', 'base gusset + zipper gusset').replace('panel strips', 'gusset halves'); });
  } else {
    // Boxed corners: two panels (or one folded) with a zipper along the top.
    const wt = W + D, hp = H + D / 2, c = D / 2;
    const fold = !!p.bottomFold;
    const shape = P.boxedPanel(wt, hp, c, { top: z.zipSA, side: sa, bottom: sa }, fold);
    const marks = fold ? [{ type: 'line', x1: 0, y1: hp, x2: wt, y2: hp, style: 'fold', label: 'fold (base)' }] : [];
    const notches = [{ x: wt / 2, y: 0 }];
    if (fold) notches.push({ x: wt / 2, y: 2 * hp });
    add(P.piece({ id: 'panel', name: fold ? 'Body (folded at base)' : 'Front / back panel', qty: fold ? 1 : 2, shape, notches, marks }));
    out.hosts.front = { pieceId: 'panel', cx: wt / 2, top: 0, dir: 1 };
    out.hosts.back = fold ? { pieceId: 'panel', cx: wt / 2, top: 2 * hp, dir: -1 } : out.hosts.front;
    // Only the middle W of the panel is flat; the outer D/2 each side folds into the box's sides.
    out.inside = fold ? [inside('panel', wt / 2, 0, 1, W, H, 0, 1, 'front face'), inside('panel', wt / 2, 2 * hp, -1, W, H, 0, 1, 'back face')]
      : [inside('panel', wt / 2, 0, 1, W, H, 0, 2, 'front and back faces')];
    mock3d = { ids: { front: 'panel', back: 'panel', left: 'panel', right: 'panel', base: 'panel', top: 'panel' } };
    zipSpan = wt;
    out.specs.push(['Boxed-corner cut-out', `${f(c)} square (from raw edges)`]);
    out.specs.push(['Top opening (flat)', f(wt)]);
    const bx = P.boxedSeams('panel', fold);
    seam('Zipper to panels (topstitch)', wt, 2, false, ...bx.top);
    seam('Side seams', hp - c, 2, true, ...bx.side);
    if (bx.sew.side) last().sew = bx.sew.side;
    if (!fold) seam('Base seam', wt - 2 * c, 1, true, ...bx.base);
    seam('Boxed corners', D, 2, true, ...bx.corner);
    if (bx.sew.corner) last().sew = bx.sew.corner;
  }

  handleSpecs.forEach(([id, fn]) => BD.bagEdits.give(out.pieces.find((pc) => pc.id === id), fn()));

  // The main zipper (BD.sew): an opening, as long as the zipper is sized for.
  out.seams.filter((x) => /^Zipper to /.test(x.name)).forEach((x) => { x.zip = zipSpan; });

  if (!lining) {
    const run = P.zipperRun(p, zipSpan, sa, 'main');
    run.pieces.forEach(add);
    out.hardware.push(...run.hardware);
    out.hardware.push(...P.webbingExtras(p));
  }

  out.mockup = Object.assign({ type: p.construction === 'boxedCorners' ? 'boxedTop' : 'box', W, D, H, zip: true, zipW: z.exposed }, mock3d);
  return out;
};
