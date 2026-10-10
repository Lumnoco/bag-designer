// Fabric library for apparel. Stretch is % elongation under comfortable
// pull (H = around the body / crosswise, V = lengthwise).
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};

BD.apparel.fabrics = (function () {
  const LIBRARY = [
    { id: 'lycra', name: 'Lycra jersey', kind: 'knit', stretchH: 50, stretchV: 40, thickness: 0.5, permeability: 'med', width: 1500 },
    { id: 'roubaix', name: 'Thermal Roubaix', kind: 'knit', stretchH: 40, stretchV: 30, thickness: 2, permeability: 'med', width: 1500 },
    { id: 'mesh', name: 'Mesh', kind: 'mesh', stretchH: 40, stretchV: 20, thickness: 0.5, permeability: 'high', width: 1500 },
    { id: 'stretchWoven', name: 'Stretch-woven windproof', kind: 'woven', stretchH: 10, stretchV: 0, thickness: 0.3, permeability: 'low', width: 1450 },
    { id: 'hardface', name: 'Non-stretch windproof hardface', kind: 'non-stretch', stretchH: 0, stretchV: 0, thickness: 0.2, permeability: 'low', width: 1450 },
    { id: 'alpha', name: 'Alpha-style high-loft knit', kind: 'high-loft', stretchH: 30, stretchV: 20, thickness: 3, permeability: 'high', width: 1500 }
  ];

  const KINDS = [['knit', 'Knit (stretch)'], ['woven', 'Woven / stretch-woven'], ['non-stretch', 'Non-stretch'], ['mesh', 'Mesh'], ['high-loft', 'High-loft insulation']];

  // Wovens and non-stretch fabrics never take negative ease.
  const isWovenLike = (fab) => fab.kind === 'woven' || fab.kind === 'non-stretch';

  function list(state) { return (state && state.fabricLibrary && state.fabricLibrary.length) ? state.fabricLibrary : LIBRARY; }
  function get(state, id) { const L = list(state); return L.find((f) => f.id === id) || L[0]; }

  return { LIBRARY, KINDS, isWovenLike, list, get };
})();
