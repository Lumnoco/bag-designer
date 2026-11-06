// Sewing instructions (KEV-393): the bag's seam list turned into an ordered
// "how to sew it", in plain language for someone who sews but doesn't draft.
// No DOM. Every seam the generators list is sewn in exactly one step (by its
// index in result.seams), and the lining's seams (the "Lining — …" checks) in
// one step each. The order follows the usual way bags are made:
//
//   prep      cut and mark; webbing, straps and the strap pad
//   pockets   pockets and the interior organiser, while their faces are flat
//   panels    the front split, back-panel layers, the back pocket, and the
//             tabs and loops basted where a seam will catch them
//   zipper    the main zipper into its strips, then the zipper panel's ends
//   assemble  the body seams that close the bag, then turn it out
//   finish    the lining, top hems and bindings, then the strap and cord
//
// BD.sewing.steps(result) → { steps, phases, seamStep }. A step is
//   { n, phase, kind, title, join, notches, finish, tips: [], seams: [{ index, name, count }],
//     lining: [check names], pieces: [ids], hosts: [ids] }
// kind: 'prep' | 'pocket' | 'organiser' | 'panel' | 'tab' | 'zipper' | 'seam' |
//       'turn' | 'lining' | 'hem' | 'binding' | 'final'.
// `hosts` are the pieces a pocket or organiser part is sewn onto; `pieces`
// every piece the step handles. BD.sewing.text(step) is one step as plain lines.
window.BD = window.BD || {};

BD.sewing = (function () {
  const PHASES = [
    ['prep', 'Get ready'], ['pockets', 'Pockets and organiser'], ['panels', 'Front and back panels'],
    ['zipper', 'Zipper'], ['assemble', 'Put the bag together'], ['finish', 'Finish']
  ];
  // Body seams in the order they close the bag (first match wins; unknown seams go last, in list order).
  const BODY = [/^Zipper panel to body/, /^Base seam/, /^Side seams/, /^Boxed corners/, /^Body vertical/,
    /^Front face to/, /^Face to/, /^Back face to/, /^End panel/, /^Base to body/];
  // Organiser seams: make each part, then sew it to the face (stretch pocket first: the wings hang in front of it).
  const ORG = [/^Zip pocket zipper/, /^Slip pocket bottom/, /^Slip pocket to zip pocket/, /^Zip pocket bottom/, /^Wing bottom/,
    /^Wings to zip pocket/, /^Stretch pocket to face/, /^Wing to face/, /^Mesh pocket zipper/, /^Small pockets to face/,
    /^Mesh pocket to face/, /^Mesh pocket facing/, /^Pen loop/];
  const ORG_MARKS = ['pen loop', 'stretch pocket', 'wing', 'zip pocket', 'mesh zip pocket', 'small pockets'];
  const rank = (list, name) => { const i = list.findIndex((re) => re.test(name)); return i < 0 ? list.length : i; };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`;
  const uniq = (a) => [...new Set(a)];

  function steps(r) {
    if (!r || r.error) return { error: (r && r.error) || 'No design.', steps: [], phases: [] };
    const p = r.p || BD.state || {};
    if ((p.category || 'bags') !== 'bags') return { error: 'Sewing steps are for bags.', steps: [], phases: [] };
    const f = (mm) => BD.units.fmt(mm, p.units || (BD.state && BD.state.units) || 'in');
    const pieces = r.pieces, seams = r.seams;
    const byId = (id) => pieces.find((x) => x.id === id);
    const pname = (id) => { const pc = byId(id); return pc ? pc.name : id; };
    const lined = p.seamFinish === 'lined', bound = p.seamFinish === 'bound';
    const hw = (re) => r.hardware.filter((h) => re.test(h.item));
    const mainZip = hw(/coil zipper — main/)[0];
    const spec = (k) => (r.specs.find((s) => s[0] === k) || [])[1];
    const out = [];
    const add = (o) => { const s = Object.assign({ n: 0, phase: '', kind: '', title: '', join: '', notches: '', finish: '', tips: [], seams: [], lining: [], pieces: [], hosts: [] }, o); out.push(s); return s; };

    // ---- What a seam joins, which notches meet, how it's finished ----
    const idsOf = (side) => (side ? [].concat(side).filter((e) => e.piece).map((e) => e.piece) : []);
    const sideName = (side) => uniq([].concat(side).map((e) => (e.piece ? pname(e.piece) : e.label === 'zipper' ? 'the zipper' : `the ${e.label}`))).join(' + ');
    function notchText(s) {
      if (!s.b) return '';
      if ([].concat(s.b).every((e) => e.len != null)) return 'Sew inside the placement marks on the face.';
      const A = BD.bags.checks.measure(pieces, s.a), B = BD.bags.checks.measure(pieces, s.b);
      if (A.error || B.error) return '';
      const na = A.notches.length, nb = B.notches.length;
      if (na === 1 && nb === 1) return `Match the notch on ${sideName(s.a)} to the one on ${sideName(s.b)}.`;
      if (na && nb) return na === nb ? `Match the ${plural(na, 'notch', 'notches')} on ${sideName(s.a)} to the ${na} on ${sideName(s.b)}, notch to notch.`
        : `Match the notches on ${sideName(s.a)} (${na}) and ${sideName(s.b)} (${nb}); a notch with no partner meets a corner or a join.`;
      if (na || nb) return `Line up the ${plural(na || nb, 'notch', 'notches')} on ${sideName(na ? s.a : s.b)} with the corners and joins on the other side.`;
      return 'No notches here: start with the ends together and keep the raw edges level.';
    }
    const bindText = spec('Bound seams') || `Sew at ${f(p.sa)}, then bind`;
    function finishText(s) {
      if (!s.b) return `Bind the edge with the ${f(p.bindTape)} tape folded over it; stitch close to the tape's inner edge, catching both sides.`;
      if (/\(baste/.test(s.name)) return 'Baste inside the seam allowance (about half its width), so the stitches hide in the next seam.';
      if (/\(stitch\)/.test(s.name)) return 'Edgestitch through all layers, about 2 mm (1/16 in) from the edge; backstitch at both ends.';
      if (/^Strap pad/.test(s.name)) return `Sew at ${f(p.sa)} right sides together; it is turned, so the allowance ends up inside.`;
      if (/\(topstitch\)/.test(s.name) || / zipper$/.test(s.name)) return 'Sew right sides together, fold the fabric back off the teeth, then topstitch 2–3 mm from the fold.';
      if (s.bound) return bindText + '.';
      if (lined) return `Sew at ${f(p.sa)}; the lining covers the allowance.`;
      return `Sew at ${f(p.sa)}. Unlined: zigzag or overlock the allowance if the fabric frays, or trim it to ${f(Math.min(p.sa, 6))}.`;
    }
    function seamStep(i, phase, kind, tips, extra) {
      const s = seams[i];
      const join = s.b ? `${sideName(s.a)} to ${sideName(s.b)}` : `Bind ${sideName(s.a)}`;
      return add(Object.assign({
        phase, kind, title: label(i), join, notches: notchText(s), finish: finishText(s),
        tips: [s.count > 1 ? `Sew ${s.count} of these.` : null].concat(tips || []).filter(Boolean),
        seams: [{ index: i, name: s.name, count: s.count }], pieces: uniq(idsOf(s.a).concat(idsOf(s.b)))
      }, extra));
    }
    // Two seams can share a name (organiser parts on faces of different sizes): name the part's face too.
    function label(i) {
      const s = seams[i];
      if (seams.filter((x) => x.name === s.name).length < 2) return s.name;
      const pc = byId(idsOf(s.a)[0]), tag = pc && (pc.name.match(/\(([^)]*)\)\s*$/) || [])[1];
      return tag ? `${s.name} — ${tag}` : `${s.name} (${seams.slice(0, i + 1).filter((x) => x.name === s.name).length})`;
    }

    // ---- Sort every seam into its group ----
    const groups = { strap: [], pocket: {}, back: [], org: [], split: [], zip: [], zipEnds: [], body: [], bind: [] };
    seams.forEach((s, i) => {
      const ids = idsOf(s.a).concat(idsOf(s.b));
      const pk = s.name.match(/^Pocket (\d+)/);
      if (pk) (groups.pocket[pk[1]] = groups.pocket[pk[1]] || []).push(i);
      else if (ids.some((id) => /^org-/.test(id)) || /^Pen loop/.test(s.name)) groups.org.push(i);
      else if (/^Back pocket/.test(s.name)) groups.back.push(i);
      else if (/^Strap pad/.test(s.name)) groups.strap.push(i);
      else if (/^Front A to Front B/.test(s.name)) groups.split.push(i);
      else if (/^Zipper to /.test(s.name)) groups.zip.push(i);
      else if (/^Zipper (panel|gusset) ends/.test(s.name)) groups.zipEnds.push(i);
      else if (!s.b) groups.bind.push(i);
      else groups.body.push(i);
    });
    const byRank = (list, a, b) => rank(list, seams[a].name) - rank(list, seams[b].name) || a - b;

    // ---- prep ----
    const failing = (r.checks || []).filter((c) => !c.ok).length;
    add({ phase: 'prep', kind: 'prep', title: 'Cut and mark the pieces', join: 'Every piece in the cut list',
      tips: [
        'Cut on the grain arrows. Snip each notch into the allowance, less than 3 mm (1/8 in) deep.',
        'Mark placement lines, drill marks and pocket rectangles on the right side with chalk or a washable pen before you move the paper.',
        'Label each piece on the wrong side (masking tape works on coated fabrics).',
        failing ? `${plural(failing, 'seam check')} fail${failing === 1 ? 's' : ''}: fix the design before cutting.` : 'Every seam check passes, so the pieces will meet.'
      ] });
    const webs = hw(/^Webbing/);
    if (webs.length) {
      add({ phase: 'prep', kind: 'prep', title: 'Cut the webbing', join: webs.map((h) => `${h.item.replace(/^Webbing /, '')}: ${h.qty} × ${f(h.length)}`).join('; '),
        tips: ['Cut nylon or polyester webbing with a hot knife, or seal the cut ends with a lighter so they don\'t fray.',
          webs.some((h) => /loop tabs|gear loops|buckle tab|D-ring tab/.test(h.item)) ? 'Fold the loops and tabs in half and baste across the raw ends now; it keeps them flat when a seam catches them.' : null].filter(Boolean) });
    }
    groups.strap.forEach((i) => seamStep(i, 'prep', 'seam', [
      'Sew the two pad layers right sides together along both long edges; leave the ends open.',
      byId('strapfoam') ? 'Turn it right side out and slide the foam in, centred between the stitch lines.' : 'Turn it right side out.',
      'Slide the strap webbing through the pad later, once the strap is made.'
    ]));
    if (hw(/adjustable strap/).length) {
      add({ phase: 'prep', kind: 'prep', title: 'Make the strap', join: 'Strap webbing, slider and snap hooks',
        tips: ['Thread one end through the slider\'s centre bar, fold back 25 mm (1 in) and box-stitch it.',
          'Thread the other end through a snap hook, back over the slider\'s outer bars and through the second hook; fold and box-stitch.'] });
    }

    // ---- pockets ----
    const markHost = (lbl) => pieces.filter((pc) => pc.marks.some((m) => m.type === 'rect' && m.label === lbl)).map((pc) => pc.id);
    (p.pockets || []).forEach((pk, k) => {
      const n = k + 1, host = markHost(`Pocket ${n}`);
      const list = groups.pocket[n] || [];
      delete groups.pocket[n];
      // No marked spot (the pocket didn't fit): its own seams are still sewn once.
      if (!host.length) { list.forEach((i) => seamStep(i, 'pockets', 'pocket', [])); return; }
      list.forEach((i) => seamStep(i, 'pockets', 'pocket', /zipper/.test(seams[i].name)
        ? ['Sew the upper facing to one side of the pocket zipper and the pocket body to the other, right sides together; topstitch both.', 'The zipper ends are caught later where the pocket\'s sides are stitched down.']
        : ['Bind the pocket\'s top edge before it goes on the bag.']));
      if (pk.type !== 'zip' && !bound) add({ phase: 'pockets', kind: 'pocket', title: `Hem the top of Pocket ${n}`, join: `Pocket ${n} — slip`, pieces: [`pk${n}`],
        finish: `Fold ${f(p.hemTurn)} then ${f(p.hemDepth)} to the wrong side along the hem fold; stitch close to the inner fold.` });
      add({ phase: 'pockets', kind: 'pocket', title: `Sew Pocket ${n} to the ${host.map(pname).join(' and ')}`, join: `Pocket ${n} to ${host.map(pname).join(', ')}`,
        notches: 'Lay it on the marked rectangle; the drill marks are its corners.',
        finish: 'Fold the side and bottom allowances under and edgestitch round three sides; bartack the top corners.',
        tips: ['Do this while the face is still flat: it is much harder once the bag is sewn.'],
        pieces: list.length ? uniq(list.flatMap((i) => idsOf(seams[i].a).concat(idsOf(seams[i].b)))) : [`pk${n}`], hosts: host });
    });

    // Pocket seams no listed pocket claimed are still sewn, once each.
    Object.keys(groups.pocket).forEach((n) => groups.pocket[n].forEach((i) => seamStep(i, 'pockets', 'pocket', [])));

    if (groups.org.length) {
      const host = uniq(ORG_MARKS.flatMap(markHost));
      const where = host.map(pname).join(' and ');
      const intro = add({ phase: 'pockets', kind: 'organiser', title: 'Plan the organiser', join: `Organiser parts on the ${where}`,
        tips: [lined ? 'It goes on the lining, before the lining is sewn together.' : host.includes('backing') ? 'It goes on the back panel\'s backing, before the backing is basted to the back face.' : 'It goes on the shell\'s inside: the stitching shows on the outside, so match the thread.',
          'Everything stays at least 12 mm (1/2 in) inside the stitch line, so no seam of the bag catches it.'],
        hosts: host });
      intro.pieces = [];
      groups.org.slice().sort((a, b) => byRank(ORG, a, b)).forEach((i) => {
        const s = seams[i], ids = idsOf(s.a).concat(idsOf(s.b));
        const notes = uniq(ids).map((id) => byId(id)).filter((pc) => pc && pc.note && /stitch|sew|fold|baste/i.test(pc.note)).map((pc) => pc.note);
        const tabs = /zipper/i.test(s.name) && pieces.some((pc) => /^ztab-/.test(pc.id) && /organiser/.test(pc.name)) ? ['Sew the zipper end tabs on first.'] : [];
        const toFace = s.b && [].concat(s.b).some((e) => e.len != null && /face/.test(e.label));
        seamStep(i, 'pockets', 'organiser', tabs.concat(/^Pen loop/.test(s.name) ? [hw(/pen loop/)[0] && hw(/pen loop/)[0].note].filter(Boolean) : notes.slice(0, 1)),
          toFace ? { hosts: host, join: `${sideName(s.a)} to the ${where}` } : {});
      });
    }

    // ---- panels: split front, back panel, back pocket, tabs and loops ----
    groups.split.forEach((i) => seamStep(i, 'panels', 'panel', [
      'Sew this first; from here on Front A + Front B are one front face.',
      byId('frontB') && byId('frontB').marks.some((m) => m.style === 'snip') ? 'Front B pivots at each dart point: snip into its allowance at the pivot mark, stopping short of the stitch line, and turn the corner there.' : null
    ].filter(Boolean)));
    const layers = ['backfoam', 'backing', 'spacer'].map(byId).filter(Boolean);
    if (layers.length) {
      add({ phase: 'panels', kind: 'panel', title: 'Layer the back panel', join: `${layers.map((pc) => pc.name).join(' + ')} on the Back face`,
        finish: 'Baste the layers together inside the seam allowance, all the way round.',
        tips: layers.map((pc) => pc.note).filter(Boolean), pieces: layers.map((pc) => pc.id).concat(['face']) });
    }
    // Back pocket: finish the opening (binding seam, or a hem), then baste it over the back panel.
    if (byId('bpocket')) {
      const open = groups.back.filter((i) => !seams[i].b), baste = groups.back.filter((i) => seams[i].b);
      open.forEach((i) => seamStep(i, 'panels', 'pocket', ['Slip a magnet into the binding at its mark before you stitch it closed.']));
      if (!open.length) add({ phase: 'panels', kind: 'pocket', title: 'Hem the back pocket opening', join: 'Hidden back pocket', pieces: ['bpocket'],
        finish: `Fold ${f(p.hemTurn)} then ${f(p.hemDepth)} under and stitch, with a magnet in the hem at its mark.` });
      baste.forEach((i) => seamStep(i, 'panels', 'pocket', ['Sew the other magnet onto the back face at its mark first.', 'Its sides and base are caught in the gusset seam later.'], { hosts: ['face'] }));
    } else groups.back.forEach((i) => seamStep(i, 'panels', 'pocket', []));
    const tabMarks = (lbl) => pieces.filter((pc) => pc.marks.some((m) => m.label === lbl)).map((pc) => pc.id);
    const qsTabs = hw(/D-ring tab/).length > 0;
    if ((hw(/buckle tab/).length || qsTabs) && tabMarks(qsTabs ? 'D-ring tab' : 'buckle tab').length) {
      add({ phase: 'panels', kind: 'tab', title: 'Baste the strap tabs to the back face', join: qsTabs ? 'Two D-ring tabs on the Back face' : 'Buckle tab and strap end on the Back face',
        notches: 'Lay each on its marked place, raw ends to the raw edge, between the notches.',
        finish: 'Baste inside the seam allowance; the back face–gusset seam catches them.',
        tips: [qsTabs ? 'Each tab folds round a D-ring; the snap hooks clip on later.' : 'The buckle tab folds round the buckle\'s female half; the strap end is the other side.', 'They point into the bag now and out of the seam once it is turned.'],
        pieces: ['face'] });
    }
    if (hw(/gear loops/).length && tabMarks('loop').length) {
      add({ phase: 'panels', kind: 'tab', title: 'Baste the gear loops to the front face', join: `${hw(/gear loops/)[0].qty} gear loops on the ${pname(tabMarks('loop')[0])}`,
        notches: 'Lay each folded loop on its marked rectangle, raw ends at the raw edge.', finish: 'Baste inside the seam allowance; the front face–gusset seam catches them.', pieces: tabMarks('loop') });
    }
    const loops = hw(/loop tabs/)[0];
    if (loops) {
      add({ phase: 'panels', kind: 'tab', title: 'Baste the loop tabs', join: `${loops.qty} loop tab${loops.qty > 1 ? 's' : ''}${p.loopDring ? ' with D-rings' : ''}`,
        notches: 'Put each where you want it on a body seam, on the right side of the piece, raw ends to the raw edge.',
        finish: 'Baste inside the seam allowance; the next seam there catches it.', tips: p.loopDring ? ['Thread the D-ring onto the tab before you fold it.'] : [] });
    }

    // ---- zipper ----
    const ztabs = pieces.filter((pc) => /^ztab-/.test(pc.id) && !/organiser|mesh pocket/.test(pc.name));
    if (mainZip) {
      add({ phase: 'zipper', kind: 'zipper', title: 'Get the zipper ready', join: `${mainZip.item}, ${f(mainZip.length)}`,
        tips: [mainZip.note, ztabs.length ? 'Sew the end tabs on: fold each tab over a zipper end and stitch across.' : null, p.zipPulls > 1 ? 'Thread both pulls on, facing each other.' : null,
          'Basting tape along the tape edges keeps the zipper from shifting as you sew.'].filter(Boolean), pieces: ztabs.map((pc) => pc.id) });
    }
    groups.zip.forEach((i) => seamStep(i, 'zipper', 'zipper', [
      'Use a zipper foot. Lay each strip right sides together with the zipper, raw edge at the edge of the tape.',
      p.clamshell ? 'Clamshell: the zipper gusset halves were cut for this zipper; match their ends to the zipper\'s stops.' : null
    ].filter(Boolean)));
    groups.zipEnds.forEach((i) => seamStep(i, 'zipper', 'zipper', [
      'This closes the zipper panel and gusset into one loop. Open the zipper a little and check the pull sits inside the loop.',
      'Sew slowly over the coil; the seam is the zipper stop.'
    ]));

    // ---- assemble ----
    const body = groups.body.slice().sort((a, b) => byRank(BODY, a, b));
    body.forEach((i, k) => {
      const nm = seams[i].name, tips = [];
      if (k === 0 && mainZip) tips.push('Open the zipper at least halfway before this seam: the bag turns through it.');
      if (/^Boxed corners/.test(nm)) tips.push('Pinch each corner so the side seam sits on the base seam (or the fold), then sew straight across.');
      if (/gusset/.test(nm)) tips.push('Sew with the gusset on top. Snip its allowance on the curves (the orange snip marks) so it lies flat round the corners.');
      if (/^Front face/.test(nm) && body.some((j) => /^Back face/.test(seams[j].name))) tips.push('Sew the front first; the back is the last and fiddliest.');
      if (/^Face to/.test(nm)) tips.push('Sew one face all the way round, then the other.');
      if (/^End panel/.test(nm)) tips.push('Clip the body\'s allowance at the corner notches so it pivots round the end panel.');
      if (/^Body vertical/.test(nm) && spec('Cord exit')) tips.push(spec('Cord exit') + ' for the drawcord.');
      if (/^Back face/.test(nm) && (tabMarks('buckle tab').length || tabMarks('D-ring tab').length)) tips.push('The strap tabs are caught here: check they point into the bag.');
      seamStep(i, 'assemble', 'seam', tips);
    });
    add({ phase: 'assemble', kind: 'turn', title: 'Turn the bag right side out', join: mainZip ? 'Through the open zipper' : 'Through the top',
      tips: ['Push the corners out with a blunt point (a chopstick), not scissors.', lined ? 'The lining goes in next.' : 'Check every seam from the outside before you finish the top.'] });

    // ---- finish ----
    const hemTop = p.style === 'tote' || p.style === 'rolltop';
    const handles = hw(/— handles/)[0];
    const handleHost = pieces.filter((pc) => pc.marks.some((m) => m.label === 'handle' || /handle/.test(m.label || ''))).map((pc) => pc.id);
    if (lined) {
      const linSeams = (r.checks || []).filter((c) => /^Lining — /.test(c.name)).map((c) => c.name);
      const zipLin = linSeams.filter((n) => /^Lining — Zipper to /.test(n));
      const lf = byId('L-front');
      if (lf && lf.marks.some((m) => m.label === 'dart')) {
        add({ phase: 'finish', kind: 'lining', title: 'Sew the lining front\'s darts', join: 'Lining — Front face',
          finish: 'Fold each dart right sides together, legs on top of each other, and sew from the notch at the edge to the drill mark at the point.',
          tips: ['Tie the thread ends at the point instead of backstitching, so it lies flat.'], pieces: ['L-front'] });
      }
      const LIN = [/^Zipper (panel|gusset) ends/].concat(BODY), lr = (n) => rank(LIN, n.replace(/^Lining — /, ''));
      const main = linSeams.filter((n) => !zipLin.includes(n)).sort((a, b) => lr(a) - lr(b));
      main.forEach((n, k) => add({ phase: 'finish', kind: 'lining', title: n, join: n.replace(/^Lining — /, 'Lining: '),
        finish: `Sew at ${f(p.sa)}, the same way as the shell.`,
        notches: 'Match the notches as on the shell.',
        tips: [k === 0 ? 'Make the lining just like the shell, without the zipper, pockets or tabs.' : null,
          hemTop && k === main.length - 1 ? `Leave a gap of about ${f(150)} in this seam for turning.` : null].filter(Boolean),
        lining: [n] }));
      if (mainZip) {
        add({ phase: 'finish', kind: 'lining', title: 'Put the lining in', join: 'Lining to the back of the zipper tape',
          finish: 'Fold the lining\'s zipper edges under and slip-stitch them to the zipper tape by hand, or stitch from the outside just past the first topstitching.',
          tips: ['Leave the lining wrong side out and push it into the bag, wrong sides together, matching seam to seam at the corners.',
            'Keep the lining clear of the coil so the pull runs freely.'], lining: zipLin });
      } else if (p.style === 'tote') {
        add({ phase: 'finish', kind: 'lining', title: 'Sew the lining to the top', join: 'Shell top edge to lining top edge',
          notches: 'Match side seam to side seam.',
          finish: `Shell right side out inside the lining (lining right side in), right sides together; sew round the top at ${f(p.sa)}. Turn through the gap, close it, push the lining in and topstitch the top edge.`,
          tips: handles ? ['Baste the handles to the shell\'s top at the handle marks first, between the layers, so this seam catches them.'] : [], lining: zipLin });
      } else {
        add({ phase: 'finish', kind: 'lining', title: 'Put the lining in', join: 'Lining inside the shell, wrong sides together',
          finish: 'Baste the top edges of shell and lining together inside the seam allowance.', tips: ['Match seam to seam so the lining doesn\'t twist.'], lining: zipLin });
      }
    }
    if (p.style === 'rolltop') {
      const roll = p.closure !== 'drawcord';
      add({ phase: 'finish', kind: 'hem', title: roll ? 'Sew the roll-top channel' : 'Sew the drawcord channel', join: roll ? 'Top edge, stiffeners and buckle tabs' : 'Top edge and drawcord',
        finish: `Fold the top over along the channel marks and stitch close to the fold edge to make a ${f(p.channelWidth)} channel.`,
        tips: roll ? ['Slide a stiffener into each half of the channel, then stitch across the ends to close them in.', 'Catch a buckle tab in each end of the channel (male half on one, female on the other).']
          : ['Thread the drawcord through the channel from the gap in the vertical seam, then add the cord lock.'] });
    } else if (p.style === 'tote' && !lined && !groups.bind.length) {
      add({ phase: 'finish', kind: 'hem', title: 'Hem the top', join: 'Top edge',
        finish: `Fold ${f(p.hemTurn)} then ${f(p.hemDepth)} to the inside and stitch close to the inner fold.` });
    }
    if (handles && !lined) {
      const after = groups.bind.length ? 'before you bind the top' : 'after the hem';
      add({ phase: 'finish', kind: groups.bind.length ? 'tab' : 'hem', title: groups.bind.length ? 'Baste the handles' : 'Sew on the handles',
        join: `${handles.qty} handles on the ${uniq(handleHost).map(pname).join(', ') || 'top edge'}`,
        notches: 'Line each end up on its handle marks (drill marks show the ends).',
        finish: groups.bind.length ? 'Baste each end to the inside of the top edge.' : 'Box-stitch each end (a square with an X) through the hem.',
        tips: [`Sew them ${after}. Check the handles aren't twisted.`], pieces: handleHost });
    }
    groups.bind.forEach((i) => seamStep(i, 'finish', 'binding', [
      'Start at a side seam, fold the tape\'s end under, and overlap it where it meets.',
      handles && !lined ? 'Then fold the handles up over the binding and box-stitch them.' : null
    ].filter(Boolean)));
    if (hw(/shoulder strap$/).length) {
      const hostId = (r.pieces.find((pc) => pc.marks.some((m) => m.label === 'strap anchor (top)')) || {}).id;
      const inSeam = pieces.some((pc) => pc.marks.some((m) => m.label === 'bottom tab (in base seam)'));
      add({ phase: 'panels', kind: 'tab', title: 'Sew the straps and back panel to the back', join: 'Back: strap anchors, haul loop, bottom tabs and back pad',
        notches: 'Line the webbing up on the anchor marks; the pad goes over the top ends.',
        finish: 'Box-stitch each strap\'s top end (a square with an X) on its anchor mark' + (hw(/haul loop/).length ? ', and the haul loop on its mark' : '') + '.'
          + (inSeam ? ' Baste each bottom tab on its mark pointing in, so the base seam catches it.' : ' Box-stitch each bottom tab on its mark above the corner.')
          + (pieces.some((pc) => pc.id === 'backpanel') ? ' Then sew the padded back panel over the anchors, all round its marks.' : ''),
        tips: ['Do this on the flat back before the body goes together.', 'Check the straps aren\'t twisted and both anchors are the same distance from the top.'], pieces: hostId ? [hostId] : [] });
    }
    const finals = [];
    if (hw(/shoulder strap$/).length) finals.push('Thread each strap through its pad and its ladder-lock (from the back, up and over), and box-stitch the end through the strap\'s top.');
    if (hw(/sternum strap/).length) finals.push('Thread each sternum tab on a shoulder strap and clip the buckle together.');
    if (hw(/sling strap/).length) finals.push('Thread the strap through the strap pad, the slider and ' + (hw(/D-ring tab/).length ? 'a snap hook at each end' : 'the buckle\'s male half') + '; box-stitch the end through the slider\'s centre bar.');
    if (hw(/waist belt/).length) finals.push('Thread the belt through the ladder-lock on its tab and back out, and sew the male buckle half to the free end; clip the buckle and check it at your largest and smallest waist.');
    if (hw(/Shock cord/).length) finals.push('Lace the shock cord through the gear loops and add the cord lock.');
    if (hw(/adjustable strap/).length) finals.push('Clip the strap on.');
    if (mainZip) finals.push('Run the zipper end to end; trim the zipper ends to length if they show.');
    add({ phase: 'finish', kind: 'final', title: 'Finishing touches', join: 'The whole bag', tips: finals.concat(['Trim the threads and look at it.']) });

    out.forEach((s, i) => { s.n = i + 1; });
    // Phases appear in their fixed order; steps already are.
    const order = PHASES.map((x) => x[0]);
    out.sort((a, b) => order.indexOf(a.phase) - order.indexOf(b.phase) || a.n - b.n).forEach((s, i) => { s.n = i + 1; });
    const seamStepOf = {};
    out.forEach((s) => s.seams.forEach((x) => { seamStepOf[x.index] = s.n; }));
    return { steps: out, phases: PHASES.filter(([id]) => out.some((s) => s.phase === id)).map(([id, title]) => ({ id, title, steps: out.filter((s) => s.phase === id).map((s) => s.n) })), seamStep: seamStepOf };
  }

  // One step as plain lines (spec sheet, command line).
  function text(s) {
    return [`${s.n}. ${s.title}`].concat(s.join ? [`Join: ${s.join}`] : [], s.notches ? [`Notches: ${s.notches}`] : [], s.finish ? [`Finish: ${s.finish}`] : [], s.tips.map((t) => `- ${t}`));
  }

  return { PHASES, steps, text };
})();
