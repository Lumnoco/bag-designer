// Fit calibration from a garment that already fits: lay it flat (or measure
// all the way round), enter chest / waist / hem / biceps and the centre-front
// length, and get a custom fit preset whose finished girths match those
// numbers for this design's panel fabrics, plus a length adjustment.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};

BD.apparel.calibrate = (function () {
  const ZONES = [['chest', 'chest', 'girth'], ['waist', 'waist', 'waist'], ['hem', 'hip', 'hip']];

  // c: { base, mode: 'flat'|'full', chest, waist, hem, biceps, cfLength, name }
  // (garment numbers in mm; 0 = not measured). Writes the fit into
  // state.ap.customFits (replacing c.replaceId if given), selects it and
  // sets ap.lengthAdj. Returns { fit, report: [[label, target, got]] } or { error }.
  function run(state, c) {
    const A = BD.apparel, ap = state.ap;
    const k = c.mode === 'full' ? 1 : 2;
    const M = A.measure.resolve(ap.profile);
    const side = (g) => ({ fab: A.fabrics.governing(ap, g), loft: A.fabrics.loft(ap, g) });
    const baseId = c.base || ap.fit;
    const base = A.fit.preset(Object.assign({}, ap, { fit: baseId }));
    const zones = ZONES.filter(([key]) => c[key] > 0).map(([key, zone, body]) => ({ zone, body: M[body], target: k * c[key] }));
    const sleeves = ap.garment !== 'vest' && ap.sleeve !== 'none';
    if (!zones.length && !(sleeves && c.biceps > 0) && !(c.cfLength > 0)) return { error: 'Enter at least one measurement from the garment.' };

    let fit = A.fit.calibrate(base, zones, side('front'), side('back'));
    // Zones you didn't measure follow the chest: same change in ease.
    if (c.chest > 0) {
      ['waist', 'hip'].filter((z) => !zones.some((q) => q.zone === z)).forEach((z) => {
        fit.ease[z] = base.ease[z] + (fit.ease.chest - base.ease.chest);
        fit.woven[z] = base.woven[z] + (fit.woven.chest - base.woven.chest);
      });
    }
    if (sleeves && c.biceps > 0) {
      const s = side('sleeve');
      const cal = fit.calibrated;
      fit = A.fit.calibrate(fit, [{ zone: 'biceps', body: M.biceps, target: k * c.biceps }], s, s);
      fit.calibrated = Object.assign(cal, fit.calibrated);
    }
    const id = c.replaceId || 'cal' + Date.now().toString(36);
    Object.assign(fit, {
      id, baseId, name: c.name || `Calibrated from garment — ${base.name}`,
      note: `Calibrated from a garment's measurements, starting from ${base.name}.`
    });
    ap.customFits = (ap.customFits || []).filter((f) => f.id !== id).concat([fit]);
    ap.fit = id;

    // Hit the centre-front length by adjusting body length.
    const prev = BD.state;
    BD.state = state;
    let r;
    try {
      for (let i = 0; i < 6; i++) {
        r = BD.engine.compute(state);
        if (r.error || !(c.cfLength > 0)) break;
        const err = c.cfLength - r.measures.cfLength;
        if (Math.abs(err) < 0.2) break;
        ap.lengthAdj = (ap.lengthAdj || 0) + err;
      }
    } finally { BD.state = prev; }
    if (r.error) return { error: r.error };

    const m = r.measures, report = [];
    const flat = (v) => v / k;
    if (c.chest > 0) report.push(['Chest', c.chest, flat(m.chest)]);
    if (c.waist > 0) report.push(['Waist', c.waist, flat(m.waist)]);
    if (c.hem > 0) report.push(['Hem', c.hem, flat(m.hip)]);
    if (sleeves && c.biceps > 0) report.push(['Biceps', c.biceps, flat(m.biceps)]);
    if (c.cfLength > 0) report.push(['CF length', c.cfLength, m.cfLength]);
    return { fit, report };
  }

  return { run };
})();
