# Bag Designer

A parametric pattern drafter for bags made from technical fabrics. Enter finished
dimensions, seam allowance and zipper/webbing specs. It generates pattern pieces,
a cut list, notions totals, a fabric layout and a 1:1 tiled PDF.

## Running it

Open `index.html` in a browser. No install or build step is needed, and it works offline.
Designs autosave in the browser. **Save** / **Open…** read and write `.json` design files.

## Styles and constructions

| Style | Constructions |
| --- | --- |
| Zippered box pouch | Body wrap + end panels · Faces + wrap-around gusset · Boxed corners |
| Tote / open-top | Boxed corners · Faces + wrap-around gusset · Body wrap + end panels |
| Roll-top / stuff sack | Round, oval or rectangular base panel · Boxed corners; roll-top or drawcord |

Seam finishes are **bound**, **unlined raw edge** and **fully lined**. Lined designs get
lining pieces generated from the same rules, reduced by the "lining reduction" value.

## Key formulas

All values are stored in mm. Inch fields accept `3 5/8`, `3-5/8`, `3.625`. A unit suffix
overrides the current unit, so you can type `10mm` while working in inches.

- **Seam allowance at the zipper**: `(tape − coil)/2 − tape showing`. The fabric's raw
  edge sits at the edge of the zipper tape.
- **Zipper panel strips**: each strip is `(depth − coil − 2 × tape showing) / 2` finished.
- **Boxed corners**: the panel is `(W + D) × (H + D/2)` finished, and the corner cut-out is a
  `D/2` square measured from the raw edges. The cut-out size doesn't depend on seam allowance.
- **Wrap gusset**: the gusset length is the face perimeter (rounded corners use `2πr`)
  minus the zipper panel length.
- **Round/oval bases**: the body circumference is `πd` or Ramanujan's ellipse perimeter.
  Notches sit at the quarter points on both the base and the body.
- **Coil zipper, ends caught in seams**: span + 2 × SA + 50 mm to trim.
  **With end tabs**: span − 2 × tab + 20 mm (10 mm tucked into each tab).
- **Binding tape**: Σ bound seam lengths + overrun at each end, +5%.
- **Fabric**: first-fit shelf packing on the fabric width, plus the extra % you set.
  If rotation is off, pieces follow the lengthwise grain.

## PDF

Page 1 has test squares (1" and 5 cm), specs, the cut list, notions and a sheet plan.
Pieces that fit on one sheet are packed whole onto shared sheets. Larger pieces tile
across several sheets: trim the grey border where sheets join, butt the edges together
and match the diamonds. Turn off "Include plain rectangles in PDF" to print only
shaped pieces.

## Code map

`js/designs/*.js` holds one generator per style. Each returns pieces, seams, hardware
and specs. `js/parts.js` has shared zipper, pocket and webbing logic, and
`js/engine.js` adds pockets, lining, binding and yardage. `js/render.js` renders SVG,
and `js/pdfwriter.js` + `js/pdfexport.js` build the PDF with no dependencies.

## Apparel (cycling tops) — in progress

Switch **Category → Apparel** to draft tops from body measurements. The roadmap is in
[docs/apparel-plan.md](docs/apparel-plan.md).

- **Body measurements**: men's and women's blocks. Optional fields (across back/front,
  shoulder slope, bust point) are derived when blank. Profiles can be saved in the browser and
  are embedded in saved designs.
- **Fit presets** modelled on Voler's range: Aero, Race, Club, Casual, Tri, Wind and Thermal.
  Ease is a % of body girth at 40% fabric stretch. Negative ease scales with the fabric's actual
  stretch, and woven or non-stretch fabrics get the preset's positive woven ease instead.
- **Drafting**: proportional torso block with a riding-posture wedge (longer back, shorter
  front), drop tail and women's knit bust length. The set-in sleeve cap height is solved so
  the cap length equals the armhole length plus the target cap ease.
- **Seam checks**: side, shoulder, cap vs armhole, underarm, and collar vs neckline are compared
  on every change.
- **Custom fits**: *Fit preset editor* makes an editable copy of any preset (ease per zone for
  knits and wovens, layering, length, armhole, shoulder, cap ease, posture). Custom fits are
  saved in the design; *Save custom fits as this browser's default* starts new designs with them.
- **Calibrate from a garment**: measure a top that fits (laid flat or all the way round), enter
  chest, waist, hem, biceps and centre-front length, and *Create calibrated fit* builds a custom
  fit that reproduces those numbers in this design's fabrics, plus the length adjustment.
  Unmeasured waist/hem follow the chest. A non-stretch panel never goes below body + loft; the
  other panel takes up the difference.
- **Curve handles**: in *Pattern pieces*, click a front, back or sleeve piece to show the Bézier
  handles of its neckline, armhole, side seam, hem and sleeve cap. Drag a dot along its stem
  (double-click resets it, arrow keys nudge 1 mm, Shift = 5 mm). Edits are stored as offsets
  from the drafted position, so they carry over when measurements change. The seam checks update
  while you drag. The sleeve cap re-solves to the edited armhole and the side seams re-true.
- **Tests**: `node tests/run.js` covers the bag regression snapshot, geometry, and 168 apparel
  combinations.
