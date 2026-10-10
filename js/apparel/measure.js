// Body measurement profiles. All values are body measurements in mm
// (no ease). Optional fields can be left blank (0) and are derived.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};

BD.apparel.measure = (function () {
  // key, label, required, help
  const FIELDS = [
    ['height', 'Height', false, 'Used to derive missing lengths'],
    ['neck', 'Neck girth', true, 'Around the base of the neck'],
    ['chest', 'Chest girth', true, 'Fullest part, arms relaxed'],
    ['bust', 'Full bust', true, 'Fullest part of the bust', 'womens'],
    ['highBust', 'High bust', true, 'Under the arms, above the bust', 'womens'],
    ['waist', 'Waist girth', true, 'Natural waist'],
    ['hip', 'Hem girth (high hip)', true, 'Where the jersey hem sits'],
    ['backLength', 'Back length', true, 'Nape (prominent vertebra) to waist'],
    ['hemBelowWaist', 'Hem below waist', true, 'Waist down to where the hem should sit'],
    ['shoulder', 'Shoulder width', true, 'Shoulder point to shoulder point, across the back'],
    ['acrossBack', 'Across back', false, 'Between the armpit creases, mid shoulder blade'],
    ['acrossFront', 'Across front', false, 'Between the armpit creases, front'],
    ['shoulderSlope', 'Shoulder slope (°)', false, 'Degrees below horizontal; ~20 typical', null, 'deg'],
    ['armLength', 'Arm length', true, 'Shoulder point to wrist, arm slightly bent'],
    ['biceps', 'Biceps girth', true, 'Fullest part of the upper arm'],
    ['wrist', 'Wrist girth', true, ''],
    ['hpsToBust', 'Shoulder to bust point', false, 'High shoulder point to bust point', 'womens'],
    ['bustSpan', 'Bust span', false, 'Bust point to bust point', 'womens']
  ];

  const DEFAULTS = {
    mens: {
      height: 1780, neck: 390, chest: 1000, waist: 860, hip: 960, backLength: 450, hemBelowWaist: 140,
      shoulder: 460, acrossBack: 0, acrossFront: 0, shoulderSlope: 0, armLength: 630, biceps: 310, wrist: 175
    },
    womens: {
      height: 1680, neck: 345, chest: 900, bust: 920, highBust: 860, waist: 730, hip: 950, backLength: 410,
      hemBelowWaist: 140, shoulder: 390, acrossBack: 0, acrossFront: 0, shoulderSlope: 0, armLength: 580,
      biceps: 270, wrist: 155, hpsToBust: 0, bustSpan: 0
    }
  };

  function fields(block) { return FIELDS.filter((f) => !f[4] || f[4] === block); }

  // Fill derived values. Returns a new object; never mutates the profile.
  function resolve(profile) {
    const block = profile.block === 'womens' ? 'womens' : 'mens';
    const m = Object.assign({}, DEFAULTS[block], profile.m || {});
    const w = block === 'womens';
    const girth = w ? m.bust : m.chest;
    m.girth = girth; // circumference that drives the torso block
    if (w && !(m.chest > 0)) m.chest = m.bust;
    if (!(m.acrossBack > 0)) m.acrossBack = m.shoulder * (w ? 0.86 : 0.83);
    if (!(m.acrossFront > 0)) m.acrossFront = m.acrossBack - (w ? 15 : 20);
    if (!(m.shoulderSlope > 0)) m.shoulderSlope = w ? 21 : 20;
    if (w) {
      if (!(m.hpsToBust > 0)) m.hpsToBust = 0.155 * m.height;
      if (!(m.bustSpan > 0)) m.bustSpan = 0.195 * m.bust;
    }
    m.block = block;
    return m;
  }

  function validate(profile) {
    const m = Object.assign({}, profile.m || {});
    for (const [key, label, req, , only] of FIELDS) {
      if (only && only !== profile.block) continue;
      if (req && !(m[key] > 0)) return `${label} is required.`;
    }
    const r = resolve(profile);
    if (r.shoulder / 2 < r.neck / 5 + 30) return 'Shoulder width is too narrow for this neck girth.';
    if (r.waist > r.girth * 1.4 || r.waist < r.girth * 0.5) return 'Waist girth looks out of range for this chest/bust.';
    return null;
  }

  function blank(block) {
    return { name: block === 'womens' ? "Women's M" : "Men's M", block, m: Object.assign({}, DEFAULTS[block]) };
  }

  return { FIELDS, DEFAULTS, fields, resolve, validate, blank };
})();
