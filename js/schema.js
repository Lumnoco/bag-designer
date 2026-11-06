// Parameter defaults, per-style presets and the form schema.
window.BD = window.BD || {};

BD.schema = (function () {
  const IN = 25.4;

  const DEFAULTS = {
    name: 'Untitled pouch', category: 'bags', style: 'pouch', units: 'in', denom: 16,
    W: 10 * IN, H: 5 * IN, D: 4 * IN,
    construction: 'endPanels', bottomFold: false, cornerRadius: 0.75 * IN,
    gussetTop: 0, gussetSide: 0, gussetBase: 0, frontInset: 0, frontInsetPct: 0,
    // Front face split (BD.faceSplit, KEV-382): off until asked for.
    faceSplit: 'none', splitAt: 0, splitAngle: 0, splitShoulder: 1 * IN, splitTilt: 20,
    sa: 0.375 * IN, seamFinish: 'bound', bindTape: 0.875 * IN, bindOverlap: 0.5 * IN, liningEase: 3,
    zipSize: '#5', zipTape: 0, zipReveal: 3, zipEnds: 'intoSeam', tabLength: 0.75 * IN, zipPulls: 1, zipDrop: 0, zipDropTaper: false, clamshell: false, baseGusset: 0,
    topFinish: 'hem', hemDepth: 1 * IN, hemTurn: 0.375 * IN,
    webWidth: 1 * IN, handleCount: 2, handleLength: 22 * IN, handleAttach: 1.5 * IN, handleSpacing: 5 * IN,
    loopCount: 0, loopLength: 1 * IN, loopDring: false, strap: false, strapLength: 50 * IN,
    baseShape: 'round', baseDiameter: 7 * IN, baseL: 10 * IN, baseWd: 6 * IN,
    closure: 'rolltop', rollAllowance: 4 * IN, channelWidth: 1 * IN, rollStrapLength: 3 * IN, bodyPanels: 1,
    pockets: [],
    // Roll-top backpack carry (KEV-406): off until asked for; mm.
    carry: 'none', packStrapLength: 800, packStrapWidth: 2 * IN, packAnchorSpacing: 6 * IN, packAnchorDrop: 3 * IN, packBackPad: true, packHaul: true, packSternum: false,
    anchorDrop: 0, anchorAngle: 20, beltMin: 28 * IN, beltMax: 44 * IN, strapPadLength: 14 * IN, strapPadWidth: 2 * IN, backPadding: 'foam', backPocket: true, backPocketTop: 2 * IN, gearLoops: 2, quickSwap: false, expandZip: false, expandDepth: 1.5 * IN,
    shellFabric: 'bagShell', liningFabric: 'bagLining', fabricWidth: 56 * IN, liningWidth: 56 * IN,
    contrastFabric: '', meshFabric: '', paddingFabric: '', pieceFabrics: {}, allowRotate: true, cutGap: 0.25 * IN, waste: 10,
    paper: 'letter', printRects: true, rollLength: 0, unfold: false, pairs: 'mirror',
    drillMarks: false, reliefCuts: false, reliefRadius: 1.5 * IN, paperGuides: false,
    // Interior organiser (BD.organiser): off until asked for; the parts are the Tech Pouch's.
    organiser: false, orgStretch: true, orgElastic: true, orgZip: 'wings', orgCells: 4, orgSlip: true, orgSlipFuse: false, orgPen: true, orgFabric: 'auto'
  };

  // Loaded when switching style (unless that style was used before this session).
  const plainWrap = { cornerRadius: DEFAULTS.cornerRadius, gussetTop: 0, gussetSide: 0, gussetBase: 0, frontInset: 0, frontInsetPct: 0, zipDropTaper: false, clamshell: false, baseGusset: 0, faceSplit: 'none' };
  // Which organiser parts a type starts with: the Tech Pouch's kit, or the sling's mesh zip pocket.
  const kit = { orgStretch: true, orgZip: 'wings', orgSlip: true, orgPen: true };
  const PRESETS = {
    // The gusset shape, corner radius and zipper drop are in each preset so the
    // sling's don't carry over when switching type (each type remembers its own).
    pouch: { W: 10 * IN, H: 5 * IN, D: 4 * IN, construction: 'endPanels', zipEnds: 'intoSeam', ...plainWrap, zipDrop: 0, ...kit },
    tote: { W: 14 * IN, H: 15 * IN, D: 5 * IN, construction: 'boxedCorners', ...plainWrap, ...kit },
    // Peak Design Outdoor Sling 7L: 13 × 8.5 × 5.5 in, tapered, zipper over the top and down the sides.
    sling: { W: 13 * IN, H: 8.5 * IN, D: 5.5 * IN, construction: 'wrapGusset', zipEnds: 'intoSeam', ...plainWrap,
      cornerRadius: 1.5 * IN, zipDrop: 3.5 * IN, frontInset: 0.5 * IN, gussetTop: 3.5 * IN,
      orgStretch: false, orgZip: 'mesh', orgSlip: false, orgPen: false },
    // Hip / waist pack (BD.designs.hippack): the sling's body, worn on a waist belt.
    hippack: { W: 9 * IN, H: 5 * IN, D: 3 * IN, construction: 'wrapGusset', zipEnds: 'intoSeam', ...plainWrap,
      cornerRadius: 1 * IN, zipDrop: 1.25 * IN, frontInset: 0.25 * IN, anchorAngle: 0, strapPadLength: 0, backPocket: false, gearLoops: 0,
      orgStretch: false, orgZip: 'mesh', orgSlip: false, orgPen: false },
    rolltop: { H: 14 * IN, baseShape: 'round', baseDiameter: 7 * IN, closure: 'rolltop', cornerRadius: DEFAULTS.cornerRadius, ...kit }
  };

  const is = (k, ...v) => (p) => v.includes(p[k]);
  const isPouch = is('style', 'pouch'), isTote = is('style', 'tote'), isRoll = is('style', 'rolltop'), isSling = is('style', 'sling'), isHip = is('style', 'hippack');
  const slingish = (p) => isSling(p) || isHip(p);   // the sling's body: wrap gusset, zipper over the top, tabs at the ends
  const zipped = (p) => isPouch(p) || slingish(p);
  const wrap = (p) => slingish(p) || (!isRoll(p) && p.construction === 'wrapGusset');
  // A zippered wrap gusset can open clamshell-style (KEV-381).
  const clamOk = (p) => slingish(p) || (isPouch(p) && p.construction === 'wrapGusset');
  const clam = (p) => clamOk(p) && !!p.clamshell;
  const splitOn = (p) => wrap(p) && (p.faceSplit === 'block' || (p.faceSplit === 'shoulder' && zipped(p)));
  const splitSh = (p) => splitOn(p) && p.faceSplit === 'shoulder';
  const boxed = (p) => (p.style !== 'rolltop' && p.construction === 'boxedCorners') || (isRoll(p) && p.baseShape === 'boxedCorners');
  const hasZip = (p) => zipped(p) || (p.pockets || []).some((k) => k.type === 'zip');
  const fabricName = (p, id) => BD.apparel.fabrics.get(p.ap, id).name;
  // Bag fabric roles (BD.bagFabrics): a menu per role, shown while a piece uses it.
  const roleField = (role, show) => ({ key: BD.bagFabrics.ROLE[role].key, label: BD.bagFabrics.ROLE[role].title, type: 'select', show,
    options: (p) => BD.bagFabrics.options(p, role) });

  // Steps on the design rail, per family and in working order: [id, rail
  // label, panel heading]. Each sidebar section names its step with `group`.
  // Sections with `place` render elsewhere: 'sheet' opens from a link in its
  // step, 'make' sits in the Make panel and 'layout' on the Fabric layout tab.
  // `summary(p, f)` is the collapsed text, in the section header and on the
  // rail (f formats a length); without it the select values are used.
  const GROUPS = {
    bags: [['type', 'Type', 'Bag type'], ['size', 'Size', 'Finished size'], ['closure', 'Closure', 'Zipper & top edge'], ['hardware', 'Hardware & pockets'], ['seams', 'Seams', 'Seams & fabric']]
  };

  const SECTIONS = [
    { title: 'Design', group: (p) => (p.category === 'apparel' ? 'garment' : 'type'), fields: [
      { key: 'ap.template', label: 'Start from template', type: 'select', show: (p) => p.category === 'apparel',
        options: () => [['', 'Choose…']].concat(Object.entries(BD.apparel.templates).map(([k, v]) => [k, v.name])) },
      { key: 'ap.garment', label: 'Garment', type: 'select', show: (p) => p.category === 'apparel', options: [['jersey', 'Cycling jersey'], ['vest', 'Vest / gilet'], ['thermal', 'Thermal jersey / jacket']] },
      { key: 'style', label: 'Style', type: 'select', show: (p) => p.category !== 'apparel', options: [['pouch', 'Zippered box pouch'], ['tote', 'Tote / open-top'], ['rolltop', 'Roll-top / stuff sack'], ['sling', 'Sling bag'], ['hippack', 'Hip / waist pack']] },
      { key: 'construction', label: 'Construction', type: 'select', show: (p) => p.category !== 'apparel' && !isRoll(p) && !slingish(p),
        options: [['endPanels', 'Body wrap + end panels'], ['wrapGusset', 'Faces + wrap-around gusset'], ['boxedCorners', 'Boxed corners']] },
      { key: 'baseShape', label: 'Base', type: 'select', show: (p) => p.category !== 'apparel' && isRoll(p),
        options: [['round', 'Round'], ['oval', 'Oval'], ['rect', 'Rectangular panel'], ['boxedCorners', 'Boxed corners (no base panel)']] },
      { key: 'closure', label: 'Closure', type: 'select', show: (p) => p.category !== 'apparel' && isRoll(p), options: [['rolltop', 'Roll-top + buckle'], ['drawcord', 'Drawcord channel']] },
      { key: 'bottomFold', label: 'Cut as one piece, folded at base', type: 'bool', show: (p) => p.category !== 'apparel' && boxed(p) },
      { key: 'bodyPanels', label: 'Body panels', type: 'select', show: (p) => p.category !== 'apparel' && isRoll(p) && p.baseShape !== 'boxedCorners',
        options: [[1, '1 (one vertical seam)'], [2, '2 (two side seams)']], num: true }
    ] },
    { title: 'Finished dimensions', cat: 'bags', group: 'size',
      summary: (p, f) => (isRoll(p) ? `${p.baseShape === 'round' ? f(p.baseDiameter) + ' round' : f(p.baseL) + ' × ' + f(p.baseWd)}, ${f(p.H)} high` : `${f(p.W)} × ${f(p.H)} × ${f(p.D)}`), fields: [
      { key: 'W', label: (p) => isPouch(p) ? 'Length (along zipper)' : slingish(p) ? 'Length (end to end)' : 'Base width', type: 'len', show: (p) => !isRoll(p) },
      { key: 'D', label: (p) => slingish(p) ? 'Depth at the back' : 'Depth', type: 'len', show: (p) => !isRoll(p) },
      { key: 'H', label: (p) => isRoll(p) ? 'Usable height (below roll)' : 'Height', type: 'len' },
      { key: 'baseDiameter', label: 'Base diameter', type: 'len', show: (p) => isRoll(p) && p.baseShape === 'round' },
      { key: 'baseL', label: 'Base length', type: 'len', show: (p) => isRoll(p) && p.baseShape !== 'round' },
      { key: 'baseWd', label: 'Base width', type: 'len', show: (p) => isRoll(p) && p.baseShape !== 'round' },
      { key: 'cornerRadius', label: 'Corner radius', type: 'len',
        show: (p) => wrap(p) || (isRoll(p) && p.baseShape === 'rect') }
    ] },
    // Wrap-around gusset shape (BD.gusset): widths at three stations (0 = the depth) and a smaller front face.
    { title: 'Gusset shape', cat: 'bags', group: 'size', show: wrap,
      summary: (p, f) => {
        const w = [p.gussetTop, p.gussetSide, p.gussetBase].map((v) => (v > 0 ? v : p.D));
        const shape = w.every((v) => v === w[0]) ? `${f(w[0])} wide` : w.map(f).join(' / ') + ' wide';
        return shape + (BD.gusset.inset(p) > 0 ? `, front ${f(BD.gusset.inset(p))} smaller` : '');
      }, fields: [
      { key: 'gussetTop', label: (p) => zipped(p) && !clam(p) ? 'Width at zipper ends' : 'Width at top', type: 'len', help: '0 = the depth' },
      { key: 'gussetSide', label: 'Width at sides', type: 'len', help: '0 = the depth' },
      { key: 'gussetBase', label: 'Width at base centre', type: 'len', help: '0 = the depth' },
      { key: 'frontInset', label: 'Front face smaller by', type: 'len', help: 'Each side; tapers the bag thinner at the front', show: (p) => !(p.frontInsetPct > 0) },
      { key: 'frontInsetPct', label: 'Taper as % of width', type: 'num', unit: '%', help: 'Each side, of the face width; when set it replaces the fixed amount above' }
    ] },
    // Front face split (BD.faceSplit): a colour block, or a top that tilts onto the bag (zippered bags).
    { title: 'Front face split', cat: 'bags', group: 'size', show: wrap,
      summary: (p, f) => (splitOn(p) ? `${p.faceSplit === 'shoulder' ? 'Shouldered' : 'Colour block'}, ${p.splitAt > 0 ? f(p.splitAt) + ' below the top' : 'a third down'}` : 'None'), fields: [
      { key: 'faceSplit', label: 'Split the front face', type: 'select',
        options: (p) => [['none', 'No split'], ['block', 'Colour block (straight seam)']].concat(zipped(p) ? [['shoulder', 'Shouldered: top tilts onto the bag']] : []) },
      { key: 'splitAt', label: 'Seam below the top', type: 'len', show: splitOn, help: '0 = a third of the height, at the centre' },
      { key: 'splitAngle', label: 'Seam angle', type: 'num', unit: '°', show: is('faceSplit', 'block'), help: '+ rises to the right' },
      { key: 'splitShoulder', label: 'Shoulder dart width', type: 'len', show: splitSh, help: 'From each side to where Front B pivots' },
      { key: 'splitTilt', label: 'Shoulder dart angle', type: 'num', unit: '°', show: splitSh, help: 'Bigger tilts the top further onto the bag; the lining sews these as darts' }
    ] },
    { title: 'Seams', cat: 'bags', group: 'seams',
      summary: (p, f) => `${{ bound: 'Bound', raw: 'Raw edge', lined: 'Lined' }[p.seamFinish]}, ${f(p.sa)} SA`, fields: [
      { key: 'sa', label: 'Seam allowance', type: 'len' },
      { key: 'seamFinish', label: 'Seam finish', type: 'select', options: [['bound', 'Bound (binding tape)'], ['raw', 'Unlined raw edge'], ['lined', 'Fully lined']] },
      { key: 'bindTape', label: 'Binding tape width (flat)', type: 'len', show: is('seamFinish', 'bound') },
      { key: 'bindOverlap', label: 'Binding overrun per seam end', type: 'len', show: is('seamFinish', 'bound') },
      { key: 'liningEase', label: 'Lining reduction', type: 'len', show: is('seamFinish', 'lined'), help: 'Lining dims are this much smaller than shell' }
    ] },
    { title: 'Zipper', cat: 'bags', group: 'closure', show: hasZip,
      summary: (p) => `${p.zipSize} coil` + (zipped(p) ? `, ${p.zipEnds === 'tabs' ? 'end tabs' : 'ends in seams'}` : '') + (clam(p) ? ', clamshell' : ''), fields: [
      { key: 'zipSize', label: 'Coil size', type: 'select', options: [['#3', '#3'], ['#5', '#5'], ['#8', '#8'], ['#10', '#10']] },
      { key: 'zipTape', label: 'Tape width (0 = typical)', type: 'len' },
      { key: 'zipReveal', label: 'Tape showing beside coil', type: 'len', help: 'Sets the seam allowance at the zipper' },
      { key: 'zipEnds', label: 'Zipper ends', type: 'select', show: zipped, options: [['intoSeam', 'Caught in seams'], ['tabs', 'Fabric end tabs']] },
      { key: 'tabLength', label: 'End tab length', type: 'len', show: (p) => zipped(p) && p.zipEnds === 'tabs' },
      { key: 'zipPulls', label: 'Pulls', type: 'select', show: zipped, options: [[1, '1'], [2, '2 (double)']], num: true },
      { key: 'zipDrop', label: 'Extend zipper down sides', type: 'len', show: (p) => !clam(p) && (slingish(p) || (isPouch(p) && p.construction === 'wrapGusset' && (!(BD.gusset.inset(p) > 0) || p.zipDropTaper))) },
      { key: 'zipDropTaper', label: 'Allow the drop on a tapered pouch', type: 'bool', show: (p) => isPouch(p) && p.construction === 'wrapGusset' && !clam(p) && BD.gusset.inset(p) > 0 },
      { key: 'clamshell', label: 'Clamshell: zipper round the bottom corners', type: 'bool', show: clamOk,
        help: 'Opens flat; the gusset under the zipper is cut in half lengthwise. Two pulls let it open from either side.' },
      { key: 'baseGusset', label: 'Base gusset length', type: 'len', show: clam, help: '0 = the base between the corners' }
    ] },
    { title: 'Top edge', cat: 'bags', group: 'closure', show: (p) => !zipped(p),
      summary: (p, f) => (isRoll(p) ? (p.closure === 'rolltop' ? `${f(p.rollAllowance)} roll zone` : `${f(p.channelWidth)} drawcord channel`)
        : p.seamFinish === 'lined' ? 'Finished by the lining' : p.topFinish === 'bound' ? 'Bound' : `${f(p.hemDepth)} hem`), fields: [
      { key: 'topFinish', label: 'Top finish', type: 'select', show: (p) => isTote(p) && p.seamFinish !== 'lined', options: [['hem', 'Folded hem'], ['bound', 'Bound']] },
      { key: 'hemDepth', label: 'Hem depth', type: 'len', show: (p) => isTote(p) && p.seamFinish !== 'lined' && p.topFinish === 'hem' },
      { key: 'channelWidth', label: (p) => p.closure === 'rolltop' ? 'Stiffener channel' : 'Drawcord channel', type: 'len', show: isRoll },
      { key: 'hemTurn', label: 'Turn-under (0 for non-fray fabric)', type: 'len', show: (p) => isRoll(p) || (p.seamFinish !== 'lined' && p.topFinish === 'hem') },
      { key: 'rollAllowance', label: 'Roll zone', type: 'len', show: (p) => isRoll(p) && p.closure === 'rolltop' },
      { key: 'rollStrapLength', label: 'Buckle tab length', type: 'len', show: (p) => isRoll(p) && p.closure === 'rolltop' }
    ] },
    { title: 'Webbing & hardware', cat: 'bags', group: 'hardware',
      summary: (p, f) => [f(p.webWidth) + ' webbing', isTote(p) && p.handleCount ? p.handleCount + ' handles' : '', p.loopCount ? p.loopCount + ' loops' : '', p.strap && !slingish(p) ? 'strap' : ''].filter(Boolean).join(', '), fields: [
      { key: 'webWidth', label: 'Webbing width', type: 'len' },
      { key: 'handleCount', label: 'Handles', type: 'int', show: isTote },
      { key: 'handleLength', label: 'Handle length (finished)', type: 'len', show: (p) => isTote(p) && p.handleCount > 0 },
      { key: 'handleAttach', label: 'Handle attach overlap', type: 'len', show: (p) => isTote(p) && p.handleCount > 0 },
      { key: 'handleSpacing', label: 'Handle ends apart (c-c)', type: 'len', show: (p) => isTote(p) && p.handleCount > 0 },
      { key: 'loopCount', label: 'Loop tabs / grab loops', type: 'int' },
      { key: 'loopLength', label: 'Loop length (finished)', type: 'len', show: (p) => p.loopCount > 0 || (slingish(p) && p.gearLoops > 0) },
      { key: 'loopDring', label: 'D-ring in each loop', type: 'bool', show: (p) => p.loopCount > 0 },
      { key: 'strap', label: 'Adjustable shoulder strap', type: 'bool', show: (p) => !slingish(p) },
      { key: 'strapLength', label: 'Strap max length', type: 'len', show: (p) => p.strap || isSling(p) },
      { key: 'beltMax', label: 'Belt: largest waist', type: 'len', show: isHip, help: 'The belt webbing is cut for this' },
      { key: 'beltMin', label: 'Belt: smallest waist', type: 'len', show: isHip, help: 'The tail left over at this waist hangs past the ladder-lock' }
    ] },
    // Sling (BD.designs.sling): strap tabs, strap pad, back panel layers and pocket, gear loops.
    { title: 'Strap & back panel', cat: 'bags', group: 'hardware', show: slingish,
      summary: (p, f) => [isHip(p) ? `belt for ${f(p.beltMin)}–${f(p.beltMax)} waists` : '', `tabs ${p.anchorAngle || 0}° up`, p.strapPadLength > 0 ? `${f(p.strapPadLength)} pad` : '',
        { foam: 'padded back', spacer: 'spacer-mesh back' }[p.backPadding] || '', p.backPocket ? 'hidden pocket' : '', p.gearLoops > 0 ? `${p.gearLoops} gear loops` : '', p.quickSwap ? 'quick-swap strap' : '', p.expandZip ? 'expansion zip' : ''].filter(Boolean).join(', '), fields: [
      { key: 'anchorDrop', label: 'Strap tabs below top', type: 'len', help: '0 = halfway down the ends' },
      { key: 'anchorAngle', label: 'Strap tab angle', type: 'num', unit: '°', help: '0 = straight out of the end; tilts the tabs up' },
      { key: 'strapPadLength', label: 'Shoulder pad length (0 = none)', type: 'len', show: isSling },
      { key: 'strapPadWidth', label: 'Shoulder pad width', type: 'len', show: (p) => isSling(p) && p.strapPadLength > 0 },
      { key: 'backPadding', label: 'Back panel', type: 'select', options: [['foam', 'Foam + backing'], ['spacer', 'Spacer mesh'], ['none', 'Plain']] },
      { key: 'backPocket', label: 'Hidden back pocket (magnets)', type: 'bool' },
      { key: 'backPocketTop', label: 'Pocket opening below top', type: 'len', show: (p) => p.backPocket },
      { key: 'gearLoops', label: 'Gear loops under the bag', type: 'int' },
      { key: 'quickSwap', label: 'Quick-swap strap clips', type: 'bool', show: isSling, help: 'D-ring tabs and snap hooks, so the strap moves to the other shoulder' },
      { key: 'expandZip', label: 'Expansion zip', type: 'bool', help: 'An extra gusset band behind a zip, for more volume' },
      { key: 'expandDepth', label: 'Expansion depth', type: 'len', show: (p) => p.expandZip }
    ] },
    // Roll-top backpack (BD.designs.rolltop, KEV-406): shoulder straps, haul loop, back pad, sternum strap.
    { title: 'Backpack carry', cat: 'bags', group: 'hardware', show: (p) => isRoll(p) && p.closure === 'rolltop' && (p.baseShape === 'rect' || p.baseShape === 'boxedCorners'),
      summary: (p, f) => (p.carry === 'backpack' ? ['shoulder straps ' + f(p.packStrapWidth), p.packBackPad ? 'padded back' : '', p.packHaul ? 'haul loop' : '', p.packSternum ? 'sternum strap' : ''].filter(Boolean).join(', ') : 'Off'), fields: [
      { key: 'carry', label: 'Carry', type: 'select', options: [['none', 'None'], ['backpack', 'Backpack: shoulder straps']] },
      { key: 'packStrapLength', label: 'Strap max length', type: 'len', show: is('carry', 'backpack') },
      { key: 'packStrapWidth', label: 'Strap width', type: 'len', show: is('carry', 'backpack'), help: 'Wider than the webbing = a padded strap; the same = plain webbing' },
      { key: 'packAnchorSpacing', label: 'Strap anchors apart', type: 'len', show: is('carry', 'backpack'), help: 'Centre to centre, at the top of the back' },
      { key: 'packAnchorDrop', label: 'Anchors below the roll line', type: 'len', show: is('carry', 'backpack') },
      { key: 'packBackPad', label: 'Padded back panel', type: 'bool', show: is('carry', 'backpack') },
      { key: 'packHaul', label: 'Haul loop', type: 'bool', show: is('carry', 'backpack') },
      { key: 'packSternum', label: 'Sternum strap', type: 'bool', show: is('carry', 'backpack') }
    ] },
    // Interior organiser (BD.organiser): sewn to the lining, or inside an unlined bag.
    { title: 'Interior organiser', cat: 'bags', group: 'hardware', show: (p) => BD.organiser.available(p),
      summary: (p) => (!p.organiser ? 'Off' : [p.orgStretch ? 'stretch pocket' : '', { wings: 'wings + zip pocket', mesh: 'mesh zip pocket' }[p.orgZip] || '', p.orgZip === 'wings' && p.orgSlip ? 'slip pocket' : '',
        p.orgPen ? 'pen loop' : ''].filter(Boolean).join(', ') || 'No parts chosen'), fields: [
      { key: 'organiser', label: 'Add an organiser inside', type: 'bool',
        help: (p) => (p.seamFinish === 'lined' ? 'Sewn to the lining before it goes in' : slingish(p) && p.backPadding === 'foam' ? 'Sewn to the back panel\'s backing' : 'Sewn inside the shell: the stitching shows on the outside') },
      { key: 'orgStretch', label: 'Stretch mesh pocket', type: 'bool', show: (p) => p.organiser },
      { key: 'orgElastic', label: 'Elastic in the pocket fold', type: 'bool', show: (p) => p.organiser && p.orgStretch },
      { key: 'orgZip', label: 'Zip pocket', type: 'select', show: (p) => p.organiser, options: [['none', 'None'], ['wings', 'On accordion wings'], ['mesh', 'Mesh with small pockets']] },
      { key: 'orgCells', label: 'Small pockets inside it', type: 'int', show: (p) => p.organiser && p.orgZip === 'mesh' },
      { key: 'orgSlip', label: 'Slip pocket on the zip pocket', type: 'bool', show: (p) => p.organiser && p.orgZip === 'wings' },
      { key: 'orgSlipFuse', label: 'Fusible web in the slip pocket', type: 'bool', show: (p) => p.organiser && p.orgZip === 'wings' && p.orgSlip },
      { key: 'orgPen', label: 'Pen loop', type: 'bool', show: (p) => p.organiser },
      { key: 'orgFabric', label: 'Pocket fabric', type: 'select', show: (p) => p.organiser, options: [['auto', 'Lining (shell if unlined)'], ['shell', 'Shell'], ['contrast', 'Contrast']] }
    ] },
    { title: 'Pockets', cat: 'bags', group: 'hardware', custom: 'pockets',
      summary: (p) => { const n = (p.pockets || []).length; return n ? `${n} pocket${n > 1 ? 's' : ''}` : 'No pockets'; } },
    // Each role points at a Library fabric; shell and lining widths follow (BD.store.derive).
    { title: 'Fabric', cat: 'bags', group: 'seams',
      summary: (p) => [fabricName(p, p.shellFabric)].concat(p.seamFinish === 'lined' ? [`${fabricName(p, p.liningFabric)} lining`] : [],
        BD.bagFabrics.EXTRA.filter((r) => BD.bagFabrics.uses(p, r)).map((r) => `${fabricName(p, BD.bagFabrics.fabricId(p, r))} (${BD.bagFabrics.ROLE[r].label.toLowerCase()})`)).join(', '), fields: [
      roleField('shell'),
      roleField('lining', is('seamFinish', 'lined')),
      ...BD.bagFabrics.EXTRA.map((r) => roleField(r, (p) => BD.bagFabrics.uses(p, r)))
    ] },
    { title: 'Fabric per piece', cat: 'bags', group: 'seams', custom: 'pieceFabrics',
      summary: (p) => { const c = BD.bagFabrics.pieces(p).filter((pc) => pc.role !== 'shell'); return c.length ? `${c.length} in contrast` : 'All shell'; } },
    { title: 'Fabric layout', place: 'layout', fields: [
      { key: 'cutGap', label: 'Gap between pieces', type: 'len' },
      { key: 'waste', label: 'Extra fabric', type: 'num', unit: '%' },
      { key: 'allowRotate', label: 'Pieces may rotate 90°', type: 'bool', cat: 'bags' }
    ] },
    { title: 'PDF settings', place: 'make', fields: [
      { key: 'paper', label: 'Paper', type: 'select', chips: true,
        options: [['letter', 'US Letter (tiled)', 'US Letter'], ['a4', 'A4 (tiled)', 'A4'], ['a0', 'A0 (copy shop)', 'A0'], ['roll36', '36" plotter roll', '36" roll'], ['roll24', '24" plotter roll', '24" roll']],
        help: (p) => (/^(a0|roll)/.test(p.paper) ? 'Large format prints the pattern only — use Spec sheet for the cut list and notes.' : '') },
      { key: 'rollLength', label: 'Longest roll page (0 = one page)', type: 'len', show: (p) => /^roll/.test(p.paper), help: 'Pages are cut to the pattern length, up to 5 m' },
      { key: 'printRects', label: 'Include plain rectangles in PDF', type: 'bool' },
      { key: 'drillMarks', label: 'Drill marks (handle ends, pocket corners)', type: 'bool', cat: 'bags', help: 'Small circles to punch through the paper' },
      { key: 'reliefCuts', label: 'Relief-cut marks on tight curves', type: 'bool', cat: 'bags', help: 'Short snips into the seam allowance, 13–25 mm (½–1 in) apart' },
      { key: 'reliefRadius', label: 'Tight curve: radius under', type: 'len', cat: 'bags', show: (p) => p.reliefCuts, help: 'Thicker fabric needs snips on gentler curves' },
      { key: 'paperGuides', label: 'Print zipper and webbing guides', type: 'bool', cat: 'bags', help: 'A strip for each length to cut from the roll, with marks where the length matters' },
      { key: 'unfold', label: 'Print fold pieces opened out', type: 'bool', cat: 'apparel', help: 'Full-width pieces for single-layer cutting (centre line marked)' },
      { key: 'pairs', label: 'Pairs', type: 'select', chips: true, cat: 'apparel', options: [['mirror', 'Print once, cut a mirrored pair', 'Print once, mirror'], ['both', 'Print both halves']] }
    ] }
  ];

  // Default design names follow the type ("Untitled pouch"); apparel adds its garments.
  const TYPE_NAMES = { pouch: 'pouch', tote: 'tote', rolltop: 'roll-top', sling: 'sling', hippack: 'hip pack' };
  const typeOf = (p) => (p.category === 'apparel' ? (p.ap || {}).garment : p.style);
  const defaultName = (p) => 'Untitled ' + (TYPE_NAMES[typeOf(p)] || 'design');
  const isDefaultName = (n) => !n || n === 'Untitled bag' || n === 'Untitled design' || Object.values(TYPE_NAMES).some((t) => n === 'Untitled ' + t);

  return { DEFAULTS, PRESETS, GROUPS, SECTIONS, TYPE_NAMES, defaultName, isDefaultName };
})();
