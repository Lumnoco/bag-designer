// Apparel defaults and sidebar sections. Values live under state.ap.
window.BD = window.BD || {};

(function () {
  const S = BD.schema;
  const A = BD.apparel;

  S.DEFAULTS.ap = {
    garment: 'jersey', fit: 'race', postureMode: 'preset', posture: 60,
    sleeve: 'setin', sleeveLength: 'short', shortSleeve: 200, longSleeveExtra: 20,
    mainFabric: 'lycra', sa: 6, hemAllow: 20, sleeveHemAllow: 20,
    zip: 'full', zipSize: '#5', zipTape: 0, zipReveal: 2, halfZipLength: 280,
    collarHeight: 35, collarCurve: 8, frontNeckAdj: 0, lengthAdj: 0, dropTail: 30,
    raglanNeckF: 35, raglanNeckB: 30,
    hemFinish: 'folded', sleeveHemFinish: 'folded', gripperReduction: 12, bandHeight: 30,
    pockets: 3, pocketHeight: 200, pocketTopAllow: 20, pocketElasticReduction: 10,
    profile: A.measure.blank('mens'), profileId: '',
    handles: {}
  };

  const ap = (p) => p.ap || {};
  const HEMS = [['folded', 'Folded hem'], ['raw', 'Raw / laser-cut'], ['elastic', 'Gripper elastic'], ['band', 'Fabric band']];
  const fitOptions = (p) => Object.entries(A.fit.PRESETS).map(([k, v]) => [k, v.name])
    .concat((ap(p).customFits || []).map((c) => [c.id, c.name + ' (custom)']));
  const fabricOptions = (p) => A.fabrics.list(ap(p)).map((fb) => [fb.id, fb.name]);

  S.SECTIONS.push(
    { title: 'Body measurements', cat: 'apparel', custom: 'profile' },
    { title: 'Fit & fabric', cat: 'apparel', fields: [
      { key: 'ap.fit', label: 'Fit', type: 'select', options: fitOptions, help: (p) => A.fit.preset(ap(p)).note },
      { key: 'ap.mainFabric', label: 'Main fabric', type: 'select', options: fabricOptions,
        help: (p) => { const fb = A.fabrics.get(ap(p), ap(p).mainFabric); return `${fb.stretchH}% / ${fb.stretchV}% stretch (across / length)`; } },
      { key: 'ap.postureMode', label: 'Riding posture', type: 'select', options: [['preset', 'From fit preset'], ['custom', 'Custom']] },
      { key: 'ap.posture', label: 'Posture (0 upright – 100 aggressive)', type: 'num', show: (p) => ap(p).postureMode === 'custom' }
    ] },
    { title: 'Neck & zip', cat: 'apparel', fields: [
      { key: 'ap.zip', label: 'Front opening', type: 'select', options: [['full', 'Full zip (separating)'], ['half', 'Half zip'], ['none', 'Pullover (no zip)']] },
      { key: 'ap.halfZipLength', label: 'Half-zip opening', type: 'len', show: (p) => ap(p).zip === 'half' },
      { key: 'ap.zipSize', label: 'Zipper size', type: 'select', show: (p) => ap(p).zip !== 'none', options: [['#3', '#3'], ['#5', '#5']] },
      { key: 'ap.collarHeight', label: 'Collar height', type: 'len' },
      { key: 'ap.collarCurve', label: 'Collar front rise', type: 'len', help: 'Curves the collar so it hugs the neck' },
      { key: 'ap.frontNeckAdj', label: 'Front neck depth adjust', type: 'lenSigned' }
    ] },
    { title: 'Body length & hem', cat: 'apparel', fields: [
      { key: 'ap.lengthAdj', label: 'Length adjust', type: 'lenSigned' },
      { key: 'ap.dropTail', label: 'Drop tail (extra at CB)', type: 'len' },
      { key: 'ap.hemFinish', label: 'Hem finish', type: 'select', options: HEMS },
      { key: 'ap.hemAllow', label: 'Hem allowance', type: 'len', show: (p) => ap(p).hemFinish === 'folded' || ap(p).sleeveHemFinish === 'folded' },
      { key: 'ap.gripperReduction', label: 'Elastic / band reduction %', type: 'num', show: (p) => /elastic|band/.test(ap(p).hemFinish + ap(p).sleeveHemFinish) },
      { key: 'ap.bandHeight', label: 'Band height (finished)', type: 'len', show: (p) => ap(p).hemFinish === 'band' || ap(p).sleeveHemFinish === 'band' }
    ] },
    { title: 'Rear pockets', cat: 'apparel', fields: [
      { key: 'ap.pockets', label: 'Pockets', type: 'select', num: true, options: [[0, 'None'], [2, '2'], [3, '3'], [4, '4']] },
      { key: 'ap.pocketHeight', label: 'Pocket depth', type: 'len', show: (p) => ap(p).pockets > 0 },
      { key: 'ap.pocketTopAllow', label: 'Top edge allowance', type: 'len', show: (p) => ap(p).pockets > 0, help: 'Fold-over for elastic; 0 if bound' },
      { key: 'ap.pocketElasticReduction', label: 'Top elastic reduction %', type: 'num', show: (p) => ap(p).pockets > 0 }
    ] },
    { title: 'Sleeves', cat: 'apparel', fields: [
      { key: 'ap.sleeve', label: 'Sleeve type', type: 'select', options: [['setin', 'Set-in'], ['raglan', 'Raglan']] },
      { key: 'ap.sleeveLength', label: 'Length', type: 'select', options: [['short', 'Short'], ['long', 'Long']] },
      { key: 'ap.raglanNeckF', label: 'Raglan neck point (front)', type: 'len', show: (p) => ap(p).sleeve === 'raglan', help: 'Distance from the shoulder/neck point along the neckline' },
      { key: 'ap.raglanNeckB', label: 'Raglan neck point (back)', type: 'len', show: (p) => ap(p).sleeve === 'raglan' },
      { key: 'ap.sleeveHemFinish', label: 'Sleeve hem finish', type: 'select', options: HEMS },
      { key: 'ap.shortSleeve', label: 'Short sleeve length', type: 'len', show: (p) => ap(p).sleeveLength === 'short', help: 'From the shoulder point' },
      { key: 'ap.longSleeveExtra', label: 'Extra reach length', type: 'len', show: (p) => ap(p).sleeveLength === 'long' },
      { key: 'ap.sleeveHemAllow', label: 'Sleeve hem allowance', type: 'len' }
    ] },
    { title: 'Seams', cat: 'apparel', fields: [
      { key: 'ap.sa', label: 'Seam allowance', type: 'len', help: 'Overlock ~6 mm; flatlock 0–3 mm' }
    ] }
  );
})();
