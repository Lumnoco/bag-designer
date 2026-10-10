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

  // ---- Layer stacks ----
  // a.panels[group] = [{ fabric: id, attach: 'flat' | 'bagged' }, ...] (face first).
  const GROUPS = [['front', 'Front'], ['back', 'Back'], ['side', 'Side panels'], ['sleeve', 'Sleeves'], ['collar', 'Collar'], ['pockets', 'Rear pockets'], ['trim', 'Bands, binding & flaps']];

  function stack(a, group) {
    const s = (a.panels || {})[group];
    return s && s.length ? s : [{ fabric: a.mainFabric, attach: 'flat' }];
  }

  // The fabric that governs ease for a panel: the least stretchy flat-lined
  // layer (any woven / non-stretch layer wins).
  function governing(a, group) {
    const layers = stack(a, group).filter((l, i) => i === 0 || l.attach !== 'bagged').map((l) => get(a, l.fabric));
    const woven = layers.filter(isWovenLike);
    const pool = woven.length ? woven : layers;
    return pool.reduce((m, f) => (f.stretchH < m.stretchH ? f : m), pool[0]);
  }

  // Total wall thickness of every layer in the panel (mm).
  function loft(a, group) { return stack(a, group).reduce((t, l) => t + (get(a, l.fabric).thickness || 0), 0); }

  function warnings(a, group, label) {
    const out = [];
    const layers = stack(a, group).filter((l, i) => i === 0 || l.attach !== 'bagged').map((l) => get(a, l.fabric));
    if (layers.length > 1) {
      const hi = Math.max(...layers.map((f) => f.stretchH)), lo = Math.min(...layers.map((f) => f.stretchH));
      if (hi - lo >= 25) out.push(`${label}: flat-lined layers stretch very differently (${lo}% vs ${hi}%) — the panel will behave like the least stretchy layer.`);
    }
    return out;
  }

  return { LIBRARY, KINDS, GROUPS, isWovenLike, list, get, stack, governing, loft, warnings };
})();
