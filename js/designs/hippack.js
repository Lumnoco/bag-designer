// Hip / waist pack: the sling's body (BD.designs.sling: wrap gusset, taper,
// zipper over the top and down the sides, optional clamshell and padded back)
// worn on a waist belt instead of a shoulder strap. The belt is one webbing:
// a ladder-lock on the tab at one end, the male buckle half on the belt's
// free end, the female half on the tab at the other end. Both tabs are the
// sling's strap tabs, caught in the end seams, so the paper guides and 3D
// anchor points are the same.
window.BD = window.BD || {};
BD.designs = BD.designs || {};

BD.designs.hippack = function (p, lining) {
  const P = BD.parts, f = (mm) => BD.units.fmt(mm, p.units);
  const q = Object.assign({}, p, { style: 'sling', strapPadLength: 0, quickSwap: false, strapLength: 0, gearLoops: p.gearLoops });
  const out = BD.designs.sling(q, lining);
  out.mockup = Object.assign({}, out.mockup, { hip: true });
  if (lining) return out;

  const web = p.webWidth, sa = p.sa, tabOut = Math.max(25, web), tabLen = 2 * (tabOut + sa);
  // The sling's strap, buckle tab and slider give way to the belt's hardware.
  out.hardware = out.hardware.filter((h) => !/sling strap|buckle tab|Side-release buckle|tri-glide/.test(h.item));
  out.specs = out.specs.filter(([k]) => k !== 'Strap' && k !== 'Strap anchors');
  const labels = { 'buckle tab': 'ladder-lock tab', 'strap end': 'buckle tab' };
  out.pieces.forEach((pc) => pc.marks.forEach((m) => { if (m.type === 'path' && labels[m.label]) m.label = labels[m.label]; }));

  const lo = Math.min(p.beltMin, p.beltMax), hi = Math.max(p.beltMin, p.beltMax);
  // Round the waist at its largest: the pack takes its width W in front, the belt the rest; plus the folds at the lock and the buckle.
  const beltLen = Math.max(200, hi - p.W) + 2 * tabOut + sa + 150;
  out.hardware.push(
    { item: `Webbing ${f(web)} — waist belt`, qty: 1, length: beltLen,
      note: `For a waist up to ${f(hi)}: that less the pack's ${f(p.W)} width, plus the tabs and 150 mm for the lock and buckle folds, so it errs long. At ${f(lo)} about ${f(hi - lo)} of tail hangs past the ladder-lock.` },
    { item: `Webbing ${f(web)} — belt tab`, qty: 2, length: tabLen, note: 'Fold round the ladder-lock bar or the female buckle; both ends in the seam',
      guide: P.guide('Belt tab guide', web, [[sa, 'seam line'], [tabLen / 2, 'fold (lock / buckle bar)'], [tabLen - sa, 'seam line']]) },
    { item: `Side-release buckle ${f(web)}`, qty: 1, note: 'Female half on one belt tab, male half on the belt\'s free end' },
    { item: `Ladder-lock ${f(web)}`, qty: 1, note: 'On the other belt tab; the belt threads through it to adjust' });
  out.specs.push(['Waist belt', `${f(web)} webbing for ${f(lo)}–${f(hi)} waists; side-release buckle and ladder-lock; tabs caught in the end seams`]);
  return out;
};
