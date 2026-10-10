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
    profile: A.measure.blank('mens'), profileId: '',
    handles: {}
  };

  const ap = (p) => p.ap || {};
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
      { key: 'ap.hemAllow', label: 'Hem allowance', type: 'len', help: 'Use 0 for raw / laser-cut edges' }
    ] },
    { title: 'Sleeves', cat: 'apparel', fields: [
      { key: 'ap.sleeveLength', label: 'Length', type: 'select', options: [['short', 'Short'], ['long', 'Long']] },
      { key: 'ap.shortSleeve', label: 'Short sleeve length', type: 'len', show: (p) => ap(p).sleeveLength === 'short', help: 'From the shoulder point' },
      { key: 'ap.longSleeveExtra', label: 'Extra reach length', type: 'len', show: (p) => ap(p).sleeveLength === 'long' },
      { key: 'ap.sleeveHemAllow', label: 'Sleeve hem allowance', type: 'len' }
    ] },
    { title: 'Seams', cat: 'apparel', fields: [
      { key: 'ap.sa', label: 'Seam allowance', type: 'len', help: 'Overlock ~6 mm; flatlock 0–3 mm' }
    ] }
  );
})();
