# Plan: Apparel tops — cycling jerseys, wind vests, thermal jackets

## Context
Bag Designer currently drafts bags from finished box dimensions. The next step is cycling tops drafted
from **body measurements**:
- **Garments:** jersey (short/long sleeve), wind vest/gilet, thermal jersey/jacket.
- **Body blocks:** men's and women's.
- **Fit presets:** modelled on Voler's range. Voler lists **Aero, Race, Club, Casual, Tri, Wind outerwear
  and Thermal outerwear**. "Party fit" isn't on their list, so Casual is the roomiest; a Relaxed preset can be added as a custom preset.
- **Fabrics:** stretch knits (negative ease), woven/low-stretch (positive ease), and different fabrics per panel.
- **Construction:** raglan and set-in sleeves, cycling details (drop tail, rear pockets, gripper, collar, zip),
  and style lines.
- **Fit tuning:** editable fit presets, plus calibration from a garment that already fits.
- **Curves:** parametric, with handles you can drag.
- **Output:** Letter/A4 tiles plus large-format PDF and a projector mode.

You also asked for **non-stretch materials and layered panels**, as on the
[Ornot Alpha vest](https://www.ornotbike.com/products/mens-alpha-riding-vest-azul). That vest has a
windproof face with a high-loft, air-permeable Polartec Alpha layer behind it at the front, Alpha alone
on the back for venting, an Alpha collar and a 2-way zip.

This is a large build. It ships in phases, each one usable and committed, and the bag designs must keep
producing identical output.

## Architecture

### Reuse as-is
- `BD.geom` (`js/geom.js`): `builder`, `offset` (per-edge seam allowance), `pointAt`, `perimeter`, `bbox`.
- `BD.parts.piece()` (`js/parts.js`): piece normalization; `zipper()` / `zipperRun()` handle the CF zipper.
- `BD.layout.pack/fabric/pages` (`js/layout.js`): yardage and print packing.
- `BD.render.prims/toSVG/patternView/fabricView` (`js/render.js`), `BD.pdfExport` + `BD.PDFWriter`.
- `BD.ui` schema-driven form and list editors (`js/ui.js`). The pockets editor is the template for the
  fabric and style-line editors.
- `BD.units` parse/format.

### Foundation changes (Phase 0, no change to bag output)
1. **Edge tags.** `builder.line/curve(..., sa, tag)` stores `tags[]` next to `sa[]`. Tags name seams
   (`side`, `shoulder`, `armhole`, `neck`, `hem`, `cf`, `cb`, `raglan`, `cap`, `underarm`).
   Seam allowance is assigned **by tag** from a seam-type map: overlock 6 mm, flatlock 0–3 mm,
   coverstitch hem 20 mm, laser/raw 0. Seams are defined as `{name, a:[piece,tag], b:[piece,tag], ease}`.
2. **Curves in `js/geom.js`.** Cubic Bézier evaluate, sample, arc length, split at t, and t-at-length.
   Polygon helpers for mirror, rotate about a point, and **split a polygon by a path** (for style lines,
   raglan and darts). Self-intersection test.
3. **Category switch.** `state.category = 'bags' | 'apparel'`. The bag-specific parts of `engine.compute`
   (dimension checks, pocket hosts, lining rerun, volume) move to `js/bags/finalize.js`. `engine.js` keeps
   only the generic steps: run the generator, notions, seam checks, and yardage for **N fabrics** (today's
   `shell`/`lining` become fabric ids).
4. **Test runner, no dependencies.** `tests/run.js` loads the scripts into `node:vm`, the same way as the
   scratchpad smoke test. It starts with a **bag regression snapshot**: cut sizes, seams and hardware for
   the 11 existing configurations must stay identical.

### New modules (`js/apparel/`)
| File | Responsibility |
|---|---|
| `measure.js` | Measurement profiles (see below). Optional fields are derived from chest/height using proportional (Aldrich-style) formulas, with range validation. Profiles are saved in localStorage and also embedded in the design JSON so designs stay portable. |
| `fit.js` | The 7 presets as editable ease tables, custom presets, `easeFor(zone, fabric, preset)`, and `calibrate(profile, garmentMeasurements, fabric)` → custom preset. |
| `block.js` | Half front/back torso block from **garment targets**. Returns named points plus Bézier curves with handle ids (neckline, armhole, side shaping, hem). Applies the posture wedge. |
| `sleeve.js` | Set-in sleeve: bisection on cap height so cap length = armhole + target cap ease. Raglan: convert the block (see below). |
| `style.js` | Collar, CF zip/half zip, storm flap, zip garage, drop-tail hem curve, rear pocket panel, gripper bands, side panels, princess lines, horizontal colour-block splits, bust dart (woven only). |
| `designs/jersey.js`, `vest.js`, `thermal.js` | Each combines block + sleeve + style and returns the existing result shape `{pieces, seams, hardware, specs, warnings, mockup}`. |
| `checks.js` | Walks every tagged seam pair and reports length difference against intended ease (side, shoulder, armhole↔cap, raglan, collar↔neckline, zipper↔CF). Over-tolerance results become warnings. |
| `js/handles.js` | Drag handles in the pattern view (below). |
| `js/flats.js` | Technical flat sketch (front + back) replacing the isometric mockup for garments, with panels coloured by fabric. |
| `js/projector.js` | Projector mode (see Outputs). |

### Drafting model
- **Measurements:**
  - Common: height, neck, chest, waist, high hip/hem girth, back length (nape→waist), waist→hip,
    shoulder width, across back, arm length, biceps, wrist.
  - Women's adds: full bust, high bust, HPS→bust point, bust span.
- **Ease:** each preset stores ease per zone (chest, waist, hip, biceps, neck) as a **% of body at a
  reference stretch of 40% horizontal**.
  - Negative ease scales with the panel fabric's actual stretch: `e = e_ref × stretch/40`.
  - Woven panels instead use the preset's `wovenEase` in cm.
  - Presets also hold posture, length offsets, a shoulder adjustment (Tri +1.5 cm) and armhole depth.
- **Starting values** (chest/waist/hip/biceps; editable, to be calibrated):
  | Preset | Ease | Notes |
  |---|---|---|
  | Aero | −10 / −10 / −8 / −12 % | |
  | Race | −5 / −5 / −4 / −8 % | |
  | Club | +2 / +2 / +2 / −2 % | About a size up from Race, matching Voler's description |
  | Casual | +8 / +10 / +8 / +5 % | |
  | Tri | Aero values | Shoulders +1.5 cm |
  | Wind | Woven +6 cm, stretch panels −5 % | |
  | Thermal | +4 % plus 4 cm layering allowance | |
- **Mixed fabrics per panel:** each panel group (front, back, side panel, sleeve) gets its share of the
  body circumference × its own ease. Vertical reduction comes from the main fabric for the whole garment,
  so seam lengths still match. `checks.js` flags any seam that doesn't.
- **Fabric library (`js/apparel/fabrics.js`):** saved per device like profiles, and embedded in design JSON.
  - Each entry: name, kind (`knit`, `woven`, `non-stretch`, `mesh`, `high-loft`), stretch H/V %,
    thickness/loft in mm, air permeability (low/med/high, shown on flats as venting zones), width, notes.
  - Starter entries:
    | Fabric | Kind | Stretch H/V |
    |---|---|---|
    | Lycra jersey | knit | 50/40 |
    | Thermal Roubaix | knit | 40/30, 2 mm loft |
    | Mesh | mesh | |
    | Stretch-woven windproof | woven | 10/0 |
    | Non-stretch windproof hardface | non-stretch | 0/0 |
    | Alpha-style high-loft knit | high-loft | 30/20, 3 mm loft, high permeability |
- **Layer stacks per panel:** each panel group holds an ordered stack, e.g. Front =
  `[hardface (face), high-loft (inner)]`, Back = `[high-loft]`.
  - Attach method per layer: **flat-lined** (basted together at the edges and sewn as one) or **bagged**
    (sewn separately, like a lining; the inner layer is reduced by a turn-of-cloth amount).
    Bag linings can later move onto the same model.
  - Ease is set by the **least-stretchy flat-lined layer** in the stack, so a non-stretch face gets the
    preset's woven ease even under Aero/Race.
  - **Loft ease:** each layer adds 2π × its thickness to the panel's circumference share.
  - The cut list shows one entry per layer (e.g. "Front — Hardface: 1 pair", "Front — Alpha: 1 pair").
    The pattern prints once, labelled with every fabric in its stack, and yardage is computed per fabric.
  - Checks:
    - Warn when a non-stretch panel would get negative ease.
    - Flag high-loft seams as bulky and suggest flatlock or binding.
    - Flag a layer stack whose layers stretch very differently but are flat-lined together.
- **Garment templates:** a dropdown preloads a full setup:
  - Race jersey
  - Club jersey
  - Wind vest (woven front, mesh back)
  - **Insulated vest** (hardface + high-loft front, high-loft back and collar, bound armholes/hem,
    2-way zip)
  - Thermal jacket
- **Zippers:** add 2-way separating zippers (two sliders, reversed bottom pull) next to one-way
  zippers and half zips.
- **Posture slider (0 upright → 1 aggressive):**
  - Adds back length through a wedge across the shoulder blades and removes front length below the chest.
  - Pitches the sleeve forward (rotates the cap high point forward).
  - Lowers the front neck and sets the drop tail.
  - Each preset sets a default value.
- **Women's block:**
  - Knits: no dart. Extra front length over the bust is derived from (bust − high bust) so the hem
    stays level.
  - Wovens: a side bust dart, or one rotated into a princess seam when that style line is on
    (rotate the polygon about the bust point).
- **Raglan:**
  1. Draft the set-in block and sleeve.
  2. Draw the raglan line from a neckline point (offset from HPS) to an armhole notch.
  3. Cut the shoulder section off the bodice.
  4. Split the sleeve at its centre line.
  5. Rotate each bodice section onto its half-sleeve, matching the shoulder point to the cap top and the
     notch by arc length.
  6. Result: a two-piece raglan sleeve with an overarm seam.
- **Cycling details:**
  - Collar: band length = traced neckline, height, front curve, shoulder notches.
  - Zipper length = CF length from collar top to the hem fold.
  - Rear pockets: the panel follows the back's side edges, with fullness per pocket, divider stitch lines
    and a top-edge elastic length.
  - Gripper or elastic: hem circumference × (1 − reduction %).
  - Vest armholes: cut-in shoulder and lowered underarm; binding length = armhole × (1 − reduction).

### Drag handles
- Each curve control point has a stable id, e.g. `front.armhole.c1`.
- Your edits are stored as **offsets from the parametric position** (`state.handles[id] = {dx, dy}`),
  so a tweak survives measurement changes.
- Points that must stay tangent (armhole/neckline at CF/CB and the underarm) only slide along their
  tangent.
- Click a piece to show its handles. While you drag, the piece and the seam-check panel update live.
  There's a reset per curve and per piece.

### Outputs
- **Pieces:** new `fold` (place on fold) and `pair` (cut 1 pair, mirrored) flags, drawn as fold brackets
  and labels. An "unfold for single-layer cutting" option prints full width, which is common for lycra.
- **PDF paper sizes:** Letter, A4, **A0**, **36″ roll** (one page per piece row, custom length).
  Large-format output is pattern-only; a separate **Spec sheet** export (Letter/A4) carries the cover
  content.
- **Projector mode:**
  - Full-screen, high-contrast, 1:1.
  - Calibrate by measuring a projected 10 cm square on the mat; the scale is stored per device in
    localStorage.
  - Pan/zoom, mirror flip, 90° rotate, line weight, and show one fabric or piece at a time.

## Phases
All phases are implemented (see the README for how each feature works).

| Phase | Scope |
|---|---|
| 0 | Foundations: edge tags, Bézier/polygon tools, category switch, generic N-fabric engine, `tests/run.js` with the bag regression snapshot. |
| 1 | Profiles UI (men's/women's), fit presets, knit block, **basic jersey**: set-in short sleeve, CF full zip, collar, folded hem. Seam checks and flats. |
| 2 | Cycling details: posture, drop tail, rear pockets, gripper hem and sleeve bands, long sleeve, **raglan**. |
| 3 | **Wind vest**, **insulated vest** and **thermal jacket**: sleeveless armhole and binding, storm flap, zip garage, 2-way zip, non-stretch and woven ease, fabric library, **layer stacks** (flat-lined or bagged, loft ease, per-layer cut list and yardage), garment templates, women's woven bust dart. |
| 4 | Style lines: side panels, princess seams with dart rotation, horizontal colour-block splits. |
| 5 | Fit calibration from a garment, custom presets, drag handles with live checks. |
| 6 | Large-format PDF, spec-sheet export, unfold/pair handling, projector mode. |

Each phase ends with tests passing, a browser check, and a commit.

## Critical files
- **Modify:**
  - `js/geom.js` (curves, tags, split)
  - `js/parts.js` (tags, `fold`/`pair`)
  - `js/engine.js` (generic engine)
  - `js/schema.js` (category + apparel sections; may split into `schema-bags.js` / `schema-apparel.js`)
  - `js/ui.js` (profile, fabric, preset and calibration editors)
  - `js/app.js` (category switch, profile storage)
  - `js/render.js` (fold/pair marks, handles layer, flats)
  - `js/pdfexport.js` (paper sizes, spec sheet)
  - `index.html`, `css/app.css`
- **Add:**
  - `js/apparel/*` (`measure.js`, `fit.js`, `fabrics.js`, `block.js`, `sleeve.js`, `style.js`, `checks.js`, `designs/jersey.js`, `designs/vest.js`, `designs/thermal.js`)
  - `js/bags/finalize.js`, `js/handles.js`, `js/flats.js`, `js/projector.js`
  - `tests/run.js`, `tests/bags.snapshot.json`
  - README section on the drafting model

## Verification
- `node tests/run.js`:
  - The bag snapshot is unchanged.
  - Apparel invariants hold across men's/women's × 7 fits × set-in/raglan × the 3 garments:
    - Side and shoulder seams match within 1 mm.
    - Cap ease is within ±2 mm of target.
    - Collar = neckline.
    - Zipper = CF length.
    - Finished chest = target.
    - No self-intersecting outlines.
    - The PDF builds.
  - Layer-stack cases:
    - A non-stretch face forces positive ease.
    - Loft ease adds 2π × thickness.
    - The insulated-vest template's cut list has one entry per layer, and its yardage splits by fabric.
- Rasterize sample PDF pages (scratchpad Swift script) and inspect them, including A0 and roll sizes.
- Browser pane (`.claude/launch.json` server):
  - Click through each garment and fit.
  - Drag an armhole handle and watch the cap-ease check update.
  - Test projector calibration and mirror flip.
- **Your step:** print the test squares, then sew a test jersey in your size to calibrate the presets.
  The preset numbers are starting points, not validated fits.
