# FreeSewing cross-check: torso block and sleeve

Compared 2026-10-30 against FreeSewing 4.10.2 (MIT): `brian` (basic block, straight sides), `bibi` (knit top block) and, for a sanity check only, `breanna`. Run in node, outside this repo. No FreeSewing code or data is in this repo; only the numbers below.

## Bottom line

- **No broken geometry found.** Shoulder slope and shoulder point, back neck depth, back length, finished girths and the sleeve-cap-to-armhole match all agree with FreeSewing, or are exact (our cap length equals armhole + cap ease to 0.0 mm; FreeSewing lands within 2 mm).
- **Two things need a look**, both about the armhole:
  1. **Our armhole is 9–12% longer than FreeSewing's** for the same body, which makes our sleeve cap about 35–40 mm taller. The cause is the derived across-back default (0.83 × shoulder for men, 0.86 for women) against FreeSewing's 0.98. Not provably wrong, but it is the biggest difference in this report. See N1.
  2. **Men's underarm sits 14–19 mm higher than FreeSewing's** on the same body (women's matches to within 1 mm). Our men's constant looks about 15 mm shallow. See N2.
- **Everything else is a design choice** (waist and hem shaping, back/front split, neck shape, sleeve width). Details below.
- **Likely bugs: none confirmed.**

Neither FreeSewing block is "the truth": they are general-purpose blocks, not cycling blocks. Use them as a second opinion, and settle N1 and N2 against a jersey that fits (the app's *Calibrate from a garment* does this).

![Men's default, ours (blue) over FreeSewing Brian (red dashed)](freesewing-overlay-mens.svg)

## How the two sides were matched

**Ours:** a custom "Zero" fit (ease 0 on chest, waist, hip, biceps, wrist; length, armhole, shoulder and cap ease 0), upright posture 0 (no posture wedges), no drop tail, single-layer lycra, no zip, collar or pockets, short set-in sleeve. Girths come out body + 3 mm because the app adds a fabric-thickness term (2π × 0.5 mm).

**FreeSewing:** every ease set to 0, seam allowance 0, everything else left at its shipped default (armhole depth option 2%, across-back factor 98%, sleeve cap ease 0%). Two details: FreeSewing's library sleeve treats a biceps ease of exactly 0 as "not set" and uses 15% (`options.bicepsEase || 0.15` in its source), so I passed 0.0001 instead. Bibi was set to length `hips` and drafted to full bust, not high bust, to match ours.

| Our field | FreeSewing measurement | Note |
|:---|:---|:---|
| neck | `neck` | |
| chest (men) / bust (women) | `chest` | FreeSewing's women's `chest` is the full bust |
| highBust, hpsToBust, bustSpan | same names | women only |
| waist | `waist` | |
| hip ("hem girth, high hip") and hemBelowWaist | `hips` and `waistToHips` | both define a girth at a stated height below the waist |
| backLength (nape to waist) | `hpsToWaistBack` = backLength + neck/20 | FreeSewing's back neck sits 5% of neck below HPS, which is our nape point, so both start at the same place. Back length therefore matches by construction. |
| shoulder | `shoulderToShoulder` | |
| shoulderSlope | `shoulderSlope` | both: degrees below horizontal, measured from HPS |
| armLength, biceps, wrist | `shoulderToWrist`, `biceps`, `wrist` | |
| acrossBack, acrossFront | none | FreeSewing uses 98% of shoulder width at the armhole mid-point |
| (none) | `waistToArmpit` | **we have no such field.** Taken from FreeSewing's own sample bodies, interpolated at the same chest girth. For women's default I also ran a second estimate scaled to torso length ("alt. armpit"). |
| (none) | seat, seatBack, waistToSeat, hpsToWaistFront | same interpolation; only shapes Bibi's hem and waist curves |

Profiles. **Men's default:** neck 390, chest 1000, waist 860, hem girth 960, back length 450, shoulder 460, slope 20°, biceps 310, arm 630. **Women's default:** neck 345, bust 920, high bust 860, waist 730, hem girth 950, back length 410, shoulder 390, slope 21°, biceps 270, arm 580. **Larger men's** is FreeSewing's own size-44 body, so its missing measurements are real, not interpolated: neck 440, chest 1158, waist 919, hem girth 973, back length 496, shoulder 496, slope 20°, biceps 405, arm 660. A fourth run uses FreeSewing's own size-34 women's body as a check on the women's armhole question: neck 340, bust 925, high bust 865, waist 750, hem girth 900, back length 378, shoulder 415, slope 21°, biceps 270, arm 590.

All figures mm. HPS = high point of shoulder. "Ours − FreeSewing" uses the first FreeSewing column. Back length is equal by construction (see mapping). Neck depth is n/a for Bibi because its neckline is a style option, not a body-fitted neck.

## Men's default

| mm | Ours | FreeSewing Brian | FreeSewing Bibi | Ours − FreeSewing Brian |
|:---|---:|---:|---:|---:|
| Chest girth (finished) | 1003 | 1000 | 1000 | +3 |
| Waist girth | 863 | 1000 | 950 | −137 |
| Hem girth (at side seams) | 963 | 1000 | 988 | −37 |
| Chest half: back / front | 257 / 245 | 250 / 250 | 250 / 250 |  |
| Back length, HPS to hem at CB | 610 | 610 | 610 | 0 |
| Underarm level, below HPS | 249.5 | 263.7 | 263.7 | −14.2 |
| Armhole depth (shoulder point to underarm) | 193.4 | 209.6 | 209.6 | −16.2 |
| Armhole length, back | 238.7 | 219.6 | 219.6 | +19.1 |
| Armhole length, front | 242.1 | 220.0 | 222.5 | +22.1 |
| Armhole length, total | 481 | 440 | 442 | +41 |
| Armhole mid-point from CB (back) | 191 | 225 | 225 | −34 |
| Shoulder length (HPS to shoulder point) | 163.9 | 158.3 | 158.3 | +5.6 |
| Shoulder slope (°) | 20.0 | 20.0 | 20.0 | 0.0 |
| Neck half-width (CB to HPS) | 76.0 | 81.3 | 81.3 | −5.3 |
| Neck depth below HPS, back | 19.5 | 19.5 | n/a | 0.0 |
| Neck depth below HPS, front | 77.0 | 62.6 | n/a | +14.4 |
| Sleeve cap height | 163 | 128 | 125 | +35 |
| Sleeve cap length | 481 | 438 | 442 | +43 |
| Cap length minus armhole length | 0.0 | −1.5 | −0.5 | +1.5 |
| Sleeve width at biceps | 313 | 334 | 343 | −21 |

- **Waist and hem girth: design choice.** Ours shapes the side seam to the waist and hem measurements (863 and 963 vs body 860 and 960). Brian is a straight box (no shaping at all). Bibi takes out only part of the chest-to-waist difference (950). A fitted knit at zero ease should follow the body, so ours is right for this purpose.
- **Back/front split: design choice.** Ours puts 6 mm more per quarter on the back for men (8 mm more on the front for women); FreeSewing splits equally.
- **Armhole length and mid-point: needs a look (N1).**
- **Underarm level and armhole depth: needs a look (N2).**
- **Shoulder: fine.** Slope and shoulder-point x agree exactly. Ours is 5.6 mm longer only because our neck is narrower (below).
- **Neck: design choice.** Ours is narrower (76 vs 81 mm half-width) and deeper at the front (77 vs 63 mm). Opening circumference is about the same (398 vs 391 mm for a 390 mm neck). Back depth is identical (neck/20).
- **Sleeve cap height: follows from N1.** Our cap is 35 mm taller because the armhole it has to fit is 41 mm longer and we hold biceps width fixed. FreeSewing instead widens the sleeve (334 vs 313 mm) to fit its cap. Holding width fixed is a design choice. With N1 fixed our cap is about 120–140 mm (see the reproduction table).
- **Cap vs armhole: fine.** Ours 0.0 mm, FreeSewing within 2 mm.

## Women's default

| mm | Ours | FreeSewing Bibi | Bibi, alt. armpit | Ours − FreeSewing Bibi |
|:---|---:|---:|---:|---:|
| Chest girth (finished) | 923 | 920 | 920 | +3 |
| Waist girth | 733 | 874 | 874 | −141 |
| Hem girth (at side seams) | 953 | 956 | 956 | −3 |
| Chest half: back / front | 223 / 239 | 230 / 230 | 230 / 230 |  |
| Back length, HPS to hem at CB | 567 | 567 | 567 | 0 |
| Underarm level, below HPS | 227.3 | 261.2 | 247.0 | −33.9 |
| Armhole depth (shoulder point to underarm) | 178.1 | 213.9 | 199.7 | −35.8 |
| Armhole length, back | 212.8 | 231.7 | 217.9 | −18.9 |
| Armhole length, front | 234.4 | 234.6 | 221.0 | −0.2 |
| Armhole length, total | 447 | 466 | 439 | −19 |
| Armhole mid-point from CB (back) | 168 | 191 | 191 | −23 |
| Shoulder length (HPS to shoulder point) | 137.1 | 131.9 | 131.9 | +5.2 |
| Shoulder slope (°) | 21.0 | 21.0 | 21.0 | 0.0 |
| Neck half-width (CB to HPS) | 67.0 | 71.9 | 71.9 | −4.9 |
| Neck depth below HPS, back | 17.3 | n/a | n/a |  |
| Neck depth below HPS, front | 69.5 | n/a | n/a |  |
| Sleeve cap height | 160 | 153 | 138 | +7 |
| Sleeve cap length | 447 | 465 | 437 | −18 |
| Cap length minus armhole length | 0.0 | −1.6 | −1.6 | +1.6 |
| Sleeve width at biceps | 273 | 320 | 314 | −47 |

"Bibi, alt. armpit" re-runs Bibi with `waistToArmpit` scaled to our (longer) back length instead of taken at the same bust. It is the sensitivity band on every armhole row: our women's default has a 410 mm nape-to-waist back length against 378 mm on FreeSewing's size-34 body (similar bust), so FreeSewing's armpit height is genuinely uncertain here. **The cleaner test is the next table**, with FreeSewing's own body.

### Check: FreeSewing's own size-34 body

| mm | Ours | FreeSewing Bibi | Ours − FreeSewing Bibi |
|:---|---:|---:|---:|
| Chest girth (finished) | 928 | 925 | +3 |
| Waist girth | 753 | 879 | −126 |
| Hem girth (at side seams) | 903 | 944 | −41 |
| Chest half: back / front | 224 / 240 | 231 / 231 |  |
| Back length, HPS to hem at CB | 520 | 520 | 0 |
| Underarm level, below HPS | 227.6 | 228.4 | −0.8 |
| Armhole depth (shoulder point to underarm) | 173.3 | 175.9 | −2.6 |
| Armhole length, back | 202.3 | 188.3 | +14.0 |
| Armhole length, front | 223.2 | 191.4 | +31.8 |
| Armhole length, total | 426 | 380 | +46 |
| Armhole mid-point from CB (back) | 179 | 203 | −25 |
| Shoulder length (HPS to shoulder point) | 151.6 | 146.4 | +5.2 |
| Shoulder slope (°) | 21.0 | 21.0 | 0.0 |
| Neck half-width (CB to HPS) | 66.0 | 70.8 | −4.8 |
| Neck depth below HPS, back | 17.0 | n/a |  |
| Neck depth below HPS, front | 68.7 | n/a |  |
| Sleeve cap height | 146 | 107 | +39 |
| Sleeve cap length | 426 | 381 | +44 |
| Cap length minus armhole length | 0.0 | 1.6 | −1.6 |
| Sleeve width at biceps | 273 | 298 | −25 |

- **Women's underarm level: fine.** On FreeSewing's own body ours is 227.6 mm below HPS against Bibi's 228.4. So the men's gap (N2) is not a general problem with the formula, only with the men's constant.
- **Armhole length: N1 again.** On the same body ours is 46 mm (12%) longer in total, and the armhole mid-point is 25 mm further in.
- **Front armhole longer than back by 21 mm (ours) vs 3 mm (Bibi): design choice.** Our women's front is wider (bust split, 16 mm per quarter) and has bust-length shaping.
- **Waist and hem girth: design choice, as for men.** Bibi's waist (874) barely shapes in from the chest (920); ours follows the body (733 vs 730).
- **Sleeve width and cap height: same pattern as men.**
- **Breanna (not in the tables): inconclusive.** I drafted it, but its total armhole came out 49 mm (size-34 body) to 124 mm (women's default) shorter than Bibi's. It needs bust measurements I only interpolated (`bustFront`, `highBustFront`, `hpsToWaistFront`), and it is a woven block with bust darts. I could not tell which of those explains the gap, so I used it for no verdict. UNVERIFIED why.

## Larger men's (FreeSewing size 44)

| mm | Ours | FreeSewing Brian | FreeSewing Bibi | Ours − FreeSewing Brian |
|:---|---:|---:|---:|---:|
| Chest girth (finished) | 1161 | 1158 | 1158 | +3 |
| Waist girth | 922 | 1158 | 1100 | −236 |
| Hem girth (at side seams) | 976 | 1158 | 1112 | −182 |
| Chest half: back / front | 296 / 284 | 290 / 290 | 290 / 290 |  |
| Back length, HPS to hem at CB | 661 | 661 | 661 | 0 |
| Underarm level, below HPS | 271.8 | 290.7 | 290.7 | −18.9 |
| Armhole depth (shoulder point to underarm) | 212.8 | 233.8 | 233.8 | −21.0 |
| Armhole length, back | 275.7 | 255.5 | 255.5 | +20.2 |
| Armhole length, front | 279.4 | 256.1 | 259.6 | +23.3 |
| Armhole length, total | 555 | 512 | 515 | +43 |
| Armhole mid-point from CB (back) | 206 | 243 | 243 | −37 |
| Shoulder length (HPS to shoulder point) | 172.4 | 166.4 | 166.4 | +6.0 |
| Shoulder slope (°) | 20.0 | 20.0 | 20.0 | 0.0 |
| Neck half-width (CB to HPS) | 86.0 | 91.7 | 91.7 | −5.7 |
| Neck depth below HPS, back | 22.0 | 22.0 | n/a | 0.0 |
| Neck depth below HPS, front | 85.3 | 70.7 | n/a | +14.6 |
| Sleeve cap height | 165 | 127 | 125 | +39 |
| Sleeve cap length | 555 | 511 | 517 | +45 |
| Cap length minus armhole length | 0.0 | −1.0 | 1.8 | +1.0 |
| Sleeve width at biceps | 408 | 425 | 434 | −17 |

Same pattern as the default: armhole about 8% longer (N1), underarm 19 mm higher (N2), cap 39 mm taller, girths and shoulder in line. Girths: ours follows the body (922 waist vs 919 body). Bibi's waist (1100) and hem (1112) are wider than the body because it barely shapes a man's drop between chest and waist, so ignore Bibi for the men's waist and hem rows.

## Verdicts on each difference

| # | Difference | Verdict | Size | Why |
|:--|:---|:---|:---|:---|
| N1 | Armhole mid-point sits 34 mm (men) / 23–25 mm (women) further in than FreeSewing's, so the armhole is longer and the cap taller | **Needs a look** | armhole +41 mm men, +46 mm women (FS body); cap +35 mm | `measure.js` derives across back as 0.83 × shoulder (men) and 0.86 (women); `block.js` puts the armhole mid-point there. FreeSewing uses 0.98 × shoulder. The two define the point differently (armpit-crease width vs near the shoulder tip). Reproduction below. |
| N2 | Men's underarm 14–19 mm higher than FreeSewing's on the same body | **Needs a look** | −14 mm (default), −19 mm (size 44) | `scye` in `designs/top.js` is girth/8 + 105 (men) vs + 95 (women). Women's matches FreeSewing within 1 mm; men's would match with about + 120. At zero ease our men's underarm is also about 10 mm above FreeSewing body's armpit height (waist-to-underarm 220 vs 210 mm), and fit presets then raise it further (Race −15). Could be deliberate for a snug jersey. |
| N3 | Default shoulder slope 20° / 21° vs 13° on FreeSewing's sample bodies | Design choice, but sensitive | armhole length +37 mm when 20° → 13° | Both sides measure it the same way, so the geometry agrees. Our block fixes the underarm level, so a flatter shoulder deepens the armhole and lengthens it a lot. Worth knowing when someone enters a measured slope. |
| N4 | Waist and hem shaping | Design choice | up to −140 mm waist girth vs FreeSewing | Ours follows body waist and hem; Brian doesn't shape; Bibi only partly. |
| N5 | Back/front girth split (+6 / −8 mm per quarter) | Design choice | 12–16 mm per quarter | Anatomical (back wider on men, bust on women). |
| N6 | Neck: narrower, deeper at front | Design choice | −5 mm half-width, +14 mm front depth | Opening circumference is about the same as FreeSewing's. Explains the 5 mm longer shoulder. |
| N7 | Sleeve width fixed at the fit target, cap height solved | Design choice | biceps −21 mm (men) | FreeSewing widens the sleeve to fit the cap. |
| N8 | Women's front armhole 21 mm longer than back (Bibi: 3 mm) | Design choice | | Bust-shaped front. |
| — | Shoulder slope and point, back neck depth, back length, finished girths, cap = armhole + ease | **Agree** | ≤ 3 mm | |

## Reproduction (N1, N2, N3)

Run from the repo root. It loads the app the same way `tests/run.js` does, drafts the men's default at zero ease, and prints total armhole length, armhole depth and cap height.

```js
const fs = require('fs'), vm = require('vm');
const skip = new Set(['js/ui.js', 'js/app.js', 'js/handles.js', 'js/projector.js']);
const ctx = { console, Math, Blob, Date, JSON, setTimeout, clearTimeout }; ctx.window = ctx; vm.createContext(ctx);
for (const m of fs.readFileSync('index.html', 'utf8').matchAll(/<script src="([^"]+)"><\/script>/g))
  if (!skip.has(m[1])) vm.runInContext(fs.readFileSync(m[1], 'utf8'), ctx, { filename: m[1] });
const BD = ctx.BD, Z = (v) => ({ chest: v, waist: v, hip: v, biceps: v, wrist: v });
function run(m, armhole) {
  const p = JSON.parse(JSON.stringify(BD.schema.DEFAULTS)); p.category = 'apparel'; p.units = 'mm';
  Object.assign(p.ap, { zip: 'none', dropTail: 0, pockets: 0, collarHeight: 0, postureMode: 'custom', posture: 0, fit: 'zero',
    customFits: [{ id: 'zero', name: 'Zero', ease: Z(0), woven: Z(0), layering: 0, length: 0, armhole: armhole || 0, shoulder: 0, capEase: 0, posture: 0 }] });
  p.ap.profile = BD.apparel.measure.blank('mens'); Object.assign(p.ap.profile.m, m); BD.state = p;
  let b, s; const bd = BD.apparel.block.draft, sd = BD.apparel.sleeve.draft;
  BD.apparel.block.draft = (t, h) => (b = bd(t, h)); BD.apparel.sleeve.draft = (o) => (s = sd(o));
  BD.engine.compute(p); BD.apparel.block.draft = bd; BD.apparel.sleeve.draft = sd;
  const r = (x) => Math.round(x * 10) / 10;
  return { armholeTotal: r(b.armholeF + b.armholeB), depth: r(b.armholeDepth), capHeight: r(s.capHeight) };
}
console.log(run({}));                                   // as is
console.log(run({ acrossBack: 451, acrossFront: 431 })); // N1: across back = 0.98 x shoulder
console.log(run({ acrossBack: 451, acrossFront: 431 }, 14.7)); // N1 + N2: underarm lowered to FreeSewing's level
console.log(run({ shoulderSlope: 13 }));                // N3
```

Output when I ran it (`node` v26.4.0):

| Run | Armhole total | Depth | Cap height |
|:---|---:|---:|---:|
| as is | 480.9 | 193.4 | 163.0 |
| across back 451 (0.98 × shoulder) | 416.9 | 193.4 | 120.2 |
| across back 451 and underarm +14.7 mm | 445.5 | 208.1 | 139.9 |
| shoulder slope 13° | 517.6 | 213.9 | 186.0 |
| *FreeSewing Brian, same body* | *439.6* | *209.6* | *128.2* |

So moving across back to FreeSewing's 0.98 and the underarm to FreeSewing's level lands within 6 mm of FreeSewing's armhole length (445.5 vs 439.6) and within 12 mm of its cap height.

## Not covered

Posture wedges, drop tail, half and full zips, raglan, vests, knit stretch scaling and fit presets have no FreeSewing equivalent, so they were switched off or left out. Nothing here was checked against a real garment. The FreeSewing numbers for the missing `waistToArmpit` rest on interpolating FreeSewing's own sample bodies; the size-44 and size-34 runs avoid that assumption.
