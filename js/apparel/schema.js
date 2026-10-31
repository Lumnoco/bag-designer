// Apparel defaults and sidebar sections. Values live under state.ap.
window.BD = window.BD || {};

(function () {
  const S = BD.schema;
  const A = BD.apparel;

  S.DEFAULTS.ap = {
    garment: 'jersey', fit: 'race', postureMode: 'preset', posture: 60,
    sleeve: 'setin', sleeveLength: 'short', shortSleeve: 200, longSleeveExtra: 20,
    mainFabric: 'lycra', sa: 6, hemAllow: 20, sleeveHemAllow: 20,
    zip: 'full', zipSize: '#5', zipTape: 0, zipChain: 0, zipReveal: 2, halfZipLength: 280,
    collarHeight: 35, collarCurve: 8, frontNeckAdj: 0, lengthAdj: 0, dropTail: 30,
    raglanNeckF: 35, raglanNeckB: 30,
    hemFinish: 'folded', sleeveHemFinish: 'folded', gripperReduction: 12, bandHeight: 30,
    pockets: 3, pocketHeight: 200, pocketTopAllow: 20, pocketElasticReduction: 10,
    panels: {}, turnOfCloth: 2, fabricLibrary: JSON.parse(JSON.stringify(A.fabrics.LIBRARY)),
    cutIn: 15, armholeDrop: 15, armholeFinish: 'bound', neckFinish: 'bound', bindWidth: 10, bindReduction: 8, bindStyle: 'double',
    zipTwoWay: false, stormFlap: false, stormFlapWidth: 30, zipGarage: false,
    sidePanels: false, sidePanelFront: 40, sidePanelBack: 40, princessFront: 'none', princessBack: 'none', blocks: [],
    profile: A.measure.blank('mens'), profileId: '',
    customFits: [], calib: { mode: 'flat', base: '', chest: 0, waist: 0, hem: 0, biceps: 0, cfLength: 0, name: '' }, calibReport: null,
    handles: {}
  };

  Object.assign(S.TYPE_NAMES, { jersey: 'jersey', vest: 'vest', thermal: 'thermal jersey' });

  const ap = (p) => p.ap || {};
  const HEMS = [['folded', 'Folded hem'], ['raw', 'Raw / laser-cut'], ['elastic', 'Gripper elastic'], ['band', 'Fabric band'], ['bound', 'Bound']];
  const fitOptions = (p) => Object.entries(A.fit.PRESETS).map(([k, v]) => [k, v.name])
    .concat((ap(p).customFits || []).map((c) => [c.id, c.name + ' (custom)']));
  const fabricOptions = (p) => A.fabrics.list(ap(p)).map((fb) => [fb.id, fb.name]);

  S.GROUPS.apparel = [['garment', 'Garment'], ['body', 'Body'], ['fit', 'Fit & fabric'], ['details', 'Details'], ['style', 'Style lines'], ['seams', 'Seams']];
  const hemName = (v) => HEMS.find(([k]) => k === v)[1];

  S.SECTIONS.push(
    { title: 'Body measurements', cat: 'apparel', group: 'body', custom: 'profile' },
    { title: 'Measurements', link: 'Edit measurements', cat: 'apparel', group: 'body', place: 'sheet', custom: 'person' },
    { title: 'Fit & fabric', cat: 'apparel', group: 'fit',
      summary: (p) => `${A.fit.preset(ap(p)).name}, ${A.fabrics.get(ap(p), ap(p).mainFabric).name}` + (ap(p).postureMode === 'custom' ? `, posture ${ap(p).posture}` : ''), fields: [
      { key: 'ap.fit', label: 'Fit', type: 'select', options: fitOptions, help: (p) => A.fit.preset(ap(p)).note },
      { key: 'ap.mainFabric', label: 'Main fabric', type: 'select', options: fabricOptions,
        help: (p) => { const fb = A.fabrics.get(ap(p), ap(p).mainFabric); return `${fb.stretchH}% / ${fb.stretchV}% stretch (across / length)`; } },
      { key: 'ap.postureMode', label: 'Riding posture', type: 'select', options: [['preset', 'From fit preset'], ['custom', 'Custom']] },
      { key: 'ap.posture', label: 'Posture (0 upright – 100 aggressive)', type: 'num', show: (p) => ap(p).postureMode === 'custom' }
    ] },
    { title: 'Panels & layers', cat: 'apparel', group: 'fit', custom: 'layers', collapsed: true },
    { title: 'Fabric library', group: (p) => (p.category === 'apparel' ? 'fit' : 'seams'), place: 'sheet', custom: 'fabrics' },
    { title: 'Fit preset editor', link: 'Edit this fit', cat: 'apparel', group: 'fit', place: 'sheet', custom: 'fitEditor' },
    { title: 'Calibrate from a garment', cat: 'apparel', group: 'fit', place: 'sheet', custom: 'calibrate' },
    { title: 'Neck & zip', cat: 'apparel', group: 'details',
      summary: (p, f) => ({ full: 'Full zip', half: 'Half zip', none: 'Pullover' }[ap(p).zip]) + (ap(p).collarHeight > 0 ? `, ${f(ap(p).collarHeight)} collar` : ', no collar'), fields: [
      { key: 'ap.zip', label: 'Front opening', type: 'select', options: [['full', 'Full zip (separating)'], ['half', 'Half zip'], ['none', 'Pullover (no zip)']] },
      { key: 'ap.halfZipLength', label: 'Half-zip opening', type: 'len', show: (p) => ap(p).zip === 'half' },
      { key: 'ap.zipSize', label: 'Zipper size', type: 'select', show: (p) => ap(p).zip !== 'none', options: [['#3', '#3'], ['#5', '#5']] },
      { key: 'ap.zipChain', label: 'Coil (chain) width (0 = typical)', type: 'num', unit: 'mm', show: (p) => ap(p).zip !== 'none', help: 'e.g. YKK #5 coil ≈ 5.8 mm' },
      { key: 'ap.zipTape', label: 'Tape width (0 = typical)', type: 'len', show: (p) => ap(p).zip !== 'none' },
      { key: 'ap.zipTwoWay', label: '2-way zipper', type: 'bool', show: (p) => ap(p).zip === 'full' },
      { key: 'ap.stormFlap', label: 'Internal storm flap', type: 'bool', show: (p) => ap(p).zip !== 'none' },
      { key: 'ap.stormFlapWidth', label: 'Storm flap width', type: 'len', show: (p) => ap(p).zip !== 'none' && ap(p).stormFlap },
      { key: 'ap.zipGarage', label: 'Zip garage at collar', type: 'bool', show: (p) => ap(p).zip !== 'none' },
      { key: 'ap.collarHeight', label: 'Collar height', type: 'len' },
      { key: 'ap.collarCurve', label: 'Collar front rise', type: 'len', show: (p) => ap(p).collarHeight > 0, help: 'Curves the collar so it hugs the neck' },
      { key: 'ap.neckFinish', label: 'Neck finish (no collar)', type: 'select', show: (p) => !(ap(p).collarHeight > 0), options: [['bound', 'Bound'], ['folded', 'Folded'], ['raw', 'Raw']] },
      { key: 'ap.frontNeckAdj', label: 'Front neck depth adjust', type: 'lenSigned' }
    ] },
    { title: 'Body length & hem', cat: 'apparel', group: 'details', collapsed: true,
      summary: (p, f) => `${hemName(ap(p).hemFinish)}, ${f(ap(p).dropTail)} drop tail`, fields: [
      { key: 'ap.lengthAdj', label: 'Length adjust', type: 'lenSigned' },
      { key: 'ap.dropTail', label: 'Drop tail (extra at CB)', type: 'len' },
      { key: 'ap.hemFinish', label: 'Hem finish', type: 'select', options: HEMS },
      { key: 'ap.hemAllow', label: 'Hem allowance', type: 'len', show: (p) => ap(p).hemFinish === 'folded' || ap(p).sleeveHemFinish === 'folded' },
      { key: 'ap.gripperReduction', label: 'Elastic / band reduction', type: 'num', unit: '%', show: (p) => /elastic|band/.test(ap(p).hemFinish + ap(p).sleeveHemFinish) },
      { key: 'ap.bandHeight', label: 'Band height (finished)', type: 'len', show: (p) => ap(p).hemFinish === 'band' || ap(p).sleeveHemFinish === 'band' }
    ] },
    { title: 'Rear pockets', cat: 'apparel', group: 'details', collapsed: true,
      summary: (p, f) => (ap(p).pockets > 0 ? `${ap(p).pockets} pockets, ${f(ap(p).pocketHeight)} deep` : 'No rear pockets'), fields: [
      { key: 'ap.pockets', label: 'Pockets', type: 'select', num: true, options: [[0, 'None'], [2, '2'], [3, '3'], [4, '4']] },
      { key: 'ap.pocketHeight', label: 'Pocket depth', type: 'len', show: (p) => ap(p).pockets > 0 },
      { key: 'ap.pocketTopAllow', label: 'Top edge allowance', type: 'len', show: (p) => ap(p).pockets > 0, help: 'Fold-over for elastic; 0 if bound' },
      { key: 'ap.pocketElasticReduction', label: 'Top elastic reduction', type: 'num', unit: '%', show: (p) => ap(p).pockets > 0 }
    ] },
    { title: 'Armholes', cat: 'apparel', group: 'details', collapsed: true, show: (p) => ap(p).garment === 'vest', fields: [
      { key: 'ap.armholeFinish', label: 'Armhole finish', type: 'select', options: [['bound', 'Bound'], ['folded', 'Folded'], ['raw', 'Raw / laser-cut'], ['elastic', 'Elastic']] },
      { key: 'ap.cutIn', label: 'Shoulder cut-in', type: 'len', help: 'Narrows the shoulder for arm freedom' },
      { key: 'ap.armholeDrop', label: 'Armhole drop', type: 'len', help: 'Lowers the underarm for layering' }
    ] },
    { title: 'Binding', cat: 'apparel', group: 'details', collapsed: true,
      summary: (p, f) => `${ap(p).bindStyle === 'single' ? 'Single-layer' : 'Double-fold'}, ${f(ap(p).bindWidth)} wide`, show: (p) => [ap(p).hemFinish, ap(p).sleeveHemFinish, ap(p).armholeFinish].includes('bound') || !(ap(p).collarHeight > 0), fields: [
      { key: 'ap.bindStyle', label: 'Binding style', type: 'select', options: [['double', 'Double-fold (cut 4× width)'], ['single', 'Single-layer, raw edge inside (cut 3×)']],
        help: (p) => (ap(p).bindStyle === 'single' ? 'For knits that don\'t fray — less bulk with high-loft fabrics' : '') },
      { key: 'ap.bindWidth', label: 'Binding width (finished)', type: 'len' },
      { key: 'ap.bindReduction', label: 'Binding reduction', type: 'num', unit: '%', help: 'Binding is cut shorter than the edge so it hugs' }
    ] },
    { title: 'Sleeves', cat: 'apparel', group: 'details', collapsed: true, show: (p) => ap(p).garment !== 'vest', fields: [
      { key: 'ap.sleeve', label: 'Sleeve type', type: 'select', options: [['setin', 'Set-in'], ['raglan', 'Raglan']] },
      { key: 'ap.sleeveLength', label: 'Length', type: 'select', options: [['short', 'Short'], ['long', 'Long']] },
      { key: 'ap.raglanNeckF', label: 'Raglan neck point (front)', type: 'len', show: (p) => ap(p).sleeve === 'raglan', help: 'Distance from the shoulder/neck point along the neckline' },
      { key: 'ap.raglanNeckB', label: 'Raglan neck point (back)', type: 'len', show: (p) => ap(p).sleeve === 'raglan' },
      { key: 'ap.sleeveHemFinish', label: 'Sleeve hem finish', type: 'select', options: HEMS },
      { key: 'ap.shortSleeve', label: 'Short sleeve length', type: 'len', show: (p) => ap(p).sleeveLength === 'short', help: 'From the shoulder point' },
      { key: 'ap.longSleeveExtra', label: 'Extra reach length', type: 'len', show: (p) => ap(p).sleeveLength === 'long' },
      { key: 'ap.sleeveHemAllow', label: 'Sleeve hem allowance', type: 'len' }
    ] },
    { title: 'Style lines', cat: 'apparel', group: 'style',
      summary: (p) => [ap(p).sidePanels && 'Side panels', ap(p).princessFront !== 'none' && 'front princess', ap(p).princessBack !== 'none' && 'back princess'].filter(Boolean).join(', ') || 'No style lines', fields: [
      { key: 'ap.sidePanels', label: 'Under-arm side panels', type: 'bool' },
      { key: 'ap.sidePanelFront', label: 'Side panel width (front)', type: 'len', show: (p) => ap(p).sidePanels },
      { key: 'ap.sidePanelBack', label: 'Side panel width (back)', type: 'len', show: (p) => ap(p).sidePanels },
      { key: 'ap.princessFront', label: 'Front princess seam', type: 'select', options: [['none', 'None'], ['armhole', 'From armhole'], ['shoulder', 'From shoulder']] },
      { key: 'ap.princessBack', label: 'Back princess seam', type: 'select', options: [['none', 'None'], ['armhole', 'From armhole'], ['shoulder', 'From shoulder']] }
    ] },
    { title: 'Colour blocks', cat: 'apparel', group: 'style', custom: 'blocks',
      summary: (p) => { const n = (ap(p).blocks || []).length; return n ? `${n} colour block${n > 1 ? 's' : ''}` : 'No colour blocks'; } },
    { title: 'Seams', cat: 'apparel', group: 'seams', summary: (p, f) => `${f(ap(p).sa)} SA`, fields: [
      { key: 'ap.sa', label: 'Seam allowance', type: 'len', help: 'Overlock ~6 mm; flatlock 0–3 mm' }
    ] }
  );
})();
