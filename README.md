# Seam Allowance

A parametric pattern drafter for bags and cycling tops made from technical fabrics
(formerly "Bag Designer"; the repository keeps its old name).
For bags, enter finished dimensions, seam allowance and zipper/webbing specs; for tops,
body measurements, a fit and fabrics. It generates pattern pieces, a cut list, notions
totals, a fabric layout, 1:1 PDFs (Letter/A4 tiles, A0, plotter rolls), a spec sheet and
a projector view.

## Running it

Open `index.html` in a browser. No install or build step is needed, and it works offline.

**As an app (KEV-398).** Served over http(s) (the Vercel site), Seam Allowance installs as an app
and opens with no connection. On iPhone/iPad, Safari's **Share → Add to Home Screen**; on Android or
desktop Chrome/Edge, **Install app** at the foot of the Home nav (or the browser's install menu). The
hint never pops up by itself and *Don't show again* hides it. Designs stay in the same browser storage
either way. `sw.js` is network-first: online it always fetches, so a deploy shows up on the next load;
offline it serves the copy cached on the last visit. Before merging app changes to `main`, run
`node tools/sw-version.js` to stamp the worker's cache version (`--check` reports a stale stamp), and
`node tools/pwa-check.js` (Playwright Chromium) to check registration, offline loading, updates and
that file:// is unchanged. `node tools/icons.js` redraws `icons/`. On file:// none of this runs.

**Home** has a shelf for each family (Bags: box pouch, tote, roll-top, sling; Cycling tops: jersey,
vest, thermal jacket) and your recent designs, which you can open, duplicate or delete. Every
design autosaves in the browser on its own. A design's type can switch within its family (a pouch
can become a tote); to go from a bag to a top, start a new design.

The **Library** holds what designs share: **People** (body measurements), **Fabrics** (used by
bags and tops alike) and **Fits**. A design points at library items instead of keeping copies, so
editing one changes every design that uses it; each editor lists those designs. Items in use can't
be deleted.

The Library's **Maker profile** says who is sewing: skill level, the machine (domestic or
industrial, how many layers it sews through, the model), notions on hand (coil zipper sizes bought
by the yard, webbing widths, anything else) and preferred units (the same setting as the header's
in/mm switch). Each design's **Make** panel ends with **How did it turn out?**: build notes for
what worked and what to change next time. They save with the design, show on its Home card and go
along in Save as file; a duplicate keeps them.

For an agent or anything else without a DOM, `BD.store` reads these back as plain data:
`maker()` (the profile plus `units` and `denom`), `buildNotes(idOrState)` (`{ worked, change,
updated }`, or null when empty) and `builds()` (every design with notes, newest first:
`{ id, name, category, type, worked, change, updated }`). `setMaker(o)` and `setBuildNotes(state, o)`
write them.

In a design, **File → Open file…** adds a saved `.json` design (its fabrics, fit and person join
the Library, reusing equal ones), and **Save as file** writes a `.json` that carries copies of what
the design uses, so it opens in any browser. The header switches between inches and millimetres
(with the inch precision beside it) for the whole app.

A design is worked through in **steps**, listed on the rail at the left in the usual working order
(bags: Type, Size, Closure, Hardware & pockets, Seams; tops: Garment, Body, Fit & fabric, Details,
Style lines, Seams). Any step opens with one click, and the steps that aren't open show their
current values, so you can check one without opening it (on windows narrower than about 1180 px
the values show on hover). The open step's settings fill the panel beside the rail; when a step has
several sections, the folded ones show their values too. *Next* walks the steps in order and ends
at Make. The fabric library, measurements, fit editor and garment calibration open as sheets from
links in their step. On narrow windows the steps run across the top and the page scrolls.

Click a piece in *Pattern pieces* (or Tab to it and press Enter) to open the **piece inspector**
beside the canvas: the piece's cut count and fabric, cut and finished size, grain, seam allowance
(by edge where it varies) and, for tops, its curve edits (for bags, its handle edits). Under *Shaped by* it lists the settings
that change the piece, grouped by step; click one to open its step (or the Measurements sheet) with
that field focused. The list is worked out by nudging each setting on a copy of the design and
seeing which pieces change, so it always matches the engine; it takes a moment on tops and
refreshes after edits. Clicking the background, pressing Escape or × closes the panel. On narrow
windows it opens under the canvas.

**3D preview** (bags): the card at the canvas's corner shows the bag as a solid, built from the same
geometry as the pieces: a shaped or tapered wrap gusset has its real curved band, a smaller front
sits over the back face, and the zipper and handles show. Each panel takes its piece's fabric colour
(shell, contrast, mesh, padding; a lined bag shows its lining inside), with a key of the fabrics
used. Drag to turn it, or use the arrow keys (+ and − zoom, Home resets); **Reset view** returns to
the start, **Enlarge** fills the canvas, and the *Preview* button above hides it. Click a panel to
select its piece and open the piece inspector (the rest dims); selecting a piece on the canvas
lights it in 3D too. Tops show their flat sketch instead.

Browser storage keys all start with `bagDesigner.`: `designs` (the list) and `design.<id>`,
`profiles` (people), `fabrics`, `fits`, `settings`, `maker` (the maker profile) and `projector`. Build
notes are a `buildNotes` key inside each design, and a bag's curve handle edits a `bagHandles` key;
designs and files without them open as before. Before multi-design storage the
app kept one autosave in `bagDesigner.v1`; the first start moves it into the list (plus the other
family's settings if those were edited) and leaves it in place. It keeps holding the open design in
the old shape, so an older copy of the app still opens your latest work.

## Working with an AI (any chat AI, no setup)

**Design with AI** (in the header) works with any chat AI on a phone or a computer: *Copy for AI*
copies instructions (`docs/AGENTS.md` when the app is served over http(s), a short built-in
version from a file) plus the open design; paste it into the chat and say what you want. Paste the
whole reply back into the same sheet: the app finds the design in it (a JSON block or a link),
runs `BD.agent.check`, shows what changed (`compare`) and only adds it, as a new design, when you
say so. **File → Copy link…** makes a link that opens the design on any device
(`#/import/<design>`: deflate-raw + base64url after the `#`, so it never reaches a server). Tops
leave body measurements out of both unless you tick the box. The logic is `js/handoff.js`
(`BD.handoff`), the sheet `js/handoff-ui.js`.

## Working with an AI (command line)

Any AI that can run Node (a coding assistant, or a chat AI with a code sandbox), or a person, can
draft a bag through `tools/seam.js`: no API key, no account, nothing to install beyond Node. The AI chooses settings; the app does every
size, total and judgement, so the AI never estimates a size itself. Every command prints JSON and
every number is millimetres (a length you `set` may carry a unit: `10in`, `3 5/8in`, `25cm`).

An AI should read [`docs/AGENTS.md`](docs/AGENTS.md) first: the loop, the questions to ask, defaults
for technical fabrics, a glossary and what isn't supported yet.

```
node tools/seam.js new pouch pouch.json            # start from a type's preset
node tools/seam.js describe [key]                  # JSON Schema of the settings
node tools/seam.js set pouch.json W=8in construction=wrapGusset clamshell=true
node tools/seam.js check pouch.json                # errors and warnings: { field, problem, fix }
node tools/seam.js fits pouch.json phone=163x78x9 charger=60x60x30
node tools/seam.js starts                          # starting points by use, each with why
node tools/seam.js start cameraCube cam.json camera=130x100x90:snug
node tools/seam.js size-for pouch.json phone=163x78x9 charger=60x60x30 --write
node tools/seam.js summary pouch.json              # pieces, inside size, litres, yardage, notions
node tools/seam.js compare old.json pouch.json     # what changed, and what shapes each piece
node tools/seam.js preview pouch.json out/         # pieces (1:1 SVG) and the 3D mockup
node tools/seam.js pdf pouch.json [--spec]         # pattern PDF or spec sheet
node tools/seam.js steps pouch.json [4]            # sewing steps in order; with n, step n and what's next
```

- **describe** is built from the step sections in `js/schema.js` and `js/apparel/schema.js`, so it
  can't drift from the app: per setting its type, unit, choices with their labels, help, default
  (per style where it differs), a sensible range, the step it's on, `x-appliesTo` (the styles and
  constructions it works on, from the sections' show rules) and `x-alsoWhen` (single changes that
  switch it on, e.g. `organiser = true`).
- **check** exits 1 while there are errors. Errors: a choice that doesn't exist, a value that isn't a
  number, a size of 0, a seam whose two sides don't match. Warnings: a misspelt setting (with the
  near one), a setting with no effect on this style, a number outside its range (often inches
  typed as mm) and the engine's own warnings, each pointed at the setting that answers it.
- **fits** tries each item (L × W × H) every way round inside the bag, against a conservative
  inside: the lining when lined, the front face of a tapered bag, the narrowest gusset width and the
  corner radius; a roll-top's round, oval or rectangular base. It gives the room left each way and
  the items' total volume against the bag's.
- **starts / start / size-for** (`js/know.js`, `BD.know`): starting points by use (toiletry pouch,
  camera cube, tech pouch, pencil case, market tote, stuff sack, dry bag, sling) and sizing for the
  contents: each item gets room (`snug` 6 mm, `easy` 15 mm, `roomy` 30 mm), they're packed in up to
  three layers for the least fabric, and W/H/D (or the base) are set and grown until each item fits
  and goes in through the zipper. The design keeps a `brief` (`start`, `items`, `shoulder`), and
  **check** then also warns about an item that doesn't fit or won't pass the zipper opening, a
  handle drop too short for a shoulder, a pocket wider or taller than its face, a zipper light for
  the use, and more layers at a seam than the Maker profile's machine sews.
- **pdf** refuses while `check` has errors (`--force` writes it anyway).
- **steps** gives the order to sew a bag in (below); `steps <file> 4` answers "I'm on step 4, what
  now?" with that step, the next one, and what's done and left.

The file is the app's own `.json` (what *Save as file* writes), so *File → Open file…* opens it.
`js/agent.js` (`BD.agent`) has the same calls for scripts: `describe()`, `design(file)`,
`create(type)`, `set(p, key, value)`, `check(p)`, `summary(p)`, `fits(p, items)`, `sizeFor(p, items)`,
`starts()`, `start(id, items)`, `preview(p)`,
`compare(a, b)`, `pdf(p, kind)`, `steps(p, at)` and `file(p)`.

## Styles and constructions

| Style | Constructions |
| --- | --- |
| Zippered box pouch | Body wrap + end panels · Faces + wrap-around gusset · Boxed corners |
| Tote / open-top | Boxed corners · Faces + wrap-around gusset · Body wrap + end panels |
| Roll-top / stuff sack | Round, oval or rectangular base panel · Boxed corners; roll-top or drawcord |
| Sling bag | Faces + wrap-around gusset, tapered, zipper over the top and down the sides; optional quick-swap strap clips (D-rings + snap hooks) and an expansion zip (extra gusset band behind a zip) |

Seam finishes are **bound**, **unlined raw edge** and **fully lined**. Lined designs get
lining pieces generated from the same rules, reduced by the "lining reduction" value.

Each piece is cut from a fabric **role**: shell, lining, contrast, stretch mesh or padding. Under
*Seams & fabric*, **Fabric per piece** sets any of the style's pieces (gusset, end panels, zipper
strips, a roll-top base…) to contrast, and each pocket picks shell, contrast or stretch mesh. The
design picks a Library fabric per role; a role's menu lists the fabrics that suit it first (wovens
and non-stretch for shell, lining and contrast; mesh and knits for stretch mesh) and the rest under
*Other Library fabrics*. Only the roles a piece uses show. Every fabric gets its own layout,
yardage, cut-list colour, projector layout and spec-sheet line. Padding is used by the sling's
back panel and strap pad.

**Fabric layout**: each fabric's cutting layout is packed automatically (shelf packing by bounding box,
with the gap, extra % and optional 90° rotation above it). To place pieces by hand, drag a piece on the
*Fabric layout* tab, or select it and use the arrow keys (Shift moves further); R or *Turn 90°* turns it,
Shift+R or *Turn 180°* turns it round. Pieces snap to a small grid (5 mm or ⅛ in) and to the selvedges and
their neighbours' edges, spaced by the cut gap (hold Alt to place freely), and stay between the selvedges.
Overlaps are checked on the real cut outlines, so a curved gusset can nest against a face; overlapping
pieces are outlined in red and listed in the warnings. **Directional fabric** (nap or a one-way print)
warns about any piece turned away from the grain-true direction. The first edit pins the whole layout;
the placements are saved with the design (and in its `.json`) per fabric and per piece copy, as
`placements: { <fabric>: { at: { "<piece id>.<copy>": { x, y, deg, w, h } }, directional } }`. When the
pieces change, the ones whose size is unchanged keep their place, a resized one stays if it still fits,
and the rest are packed below; the tab says which. **Reset to automatic** drops a fabric's placements.
Yardage, the spec sheet and the projector's cutting layout follow the manual layout. Designs without
`placements` use the automatic layout exactly as before.

**Seam checks**: every bag seam knows the two piece edges it joins. Both sides are measured on
the drafted pieces; a seam is flagged if they differ by more than 1 mm, or if a notch on one side
doesn't meet a notch or corner on the other (where both sides carry notches along that stretch).
Bound edges are checked against the binding tape planned for them, and lined bags check the
lining's seams too. Results show in the stats bar, the cut list and the spec sheet, and any
failure appears as a warning.

**Shaped and tapered gussets** (wrap-around gusset, pouch and tote): under *Size*, **Gusset shape**
sets the gusset's width at the zipper ends (the top, on a tote), at the sides and at the base centre
(0 = the depth), and how much smaller the front face is at each side. A width profile gives curved
gusset edges, sized so each still meets its face. A smaller front tapers the bag thinner at the front:
the front and back become separate pieces, and the gusset becomes a curved band laid flat from the 3D
shape between them. On a pouch the zipper panel then sits on the top's straight (no zipper drop),
and a front inset past the corner radius makes its two strips trapezoids. Checked against the
LearnMYOG Tech Pouch's Gusset A (see `docs/tech-pouch-gusset.md`).

**Front face split** (wrap-around gusset; under *Size*, after the LearnMYOG Tech Pouch's Front A /
Front B): a seam across the front face cuts it into **Front A** (the top) and **Front B** (the main
face). **Seam below the top** sets its height at the centre (0 = a third of the height). Two kinds:
- **Colour block** (pouch, sling, tote): a straight seam, tilted by **Seam angle**. The panels are
  the face cut in two, so the gusset doesn't change.
- **Shouldered** (pouch and sling): the top of the face tilts onto the top of the bag. A dart at
  each top corner, its apex **Shoulder dart width** in from the side and its legs **Shoulder dart
  angle** apart on the side, is taken out of the face. Front A's edge runs up each upper leg and
  Front B's down each lower leg (its angled shoulders), both the same length. Front B pivots at
  each apex, where a relief snip (`P` snip mark, labelled *pivot*) goes into its allowance. The
  face's run round the gusset is shorter by the two dart openings, and the gusset (and a clamshell's
  zipper gusset) is drafted to that run. A lined bag's front lining is one piece that sews the two
  darts (legs drawn, notched at the stitch line, drill mark at the apex). The darts need the
  straight of the sides; if they don't fit, the bag warns and drafts the front whole.
Front A and Front B appear under *Fabric per piece* (shell or contrast), the seam checks cover the
split seam and the face–gusset seams, pockets and an unlined organiser go on Front B, and the 3D
preview draws both panels in their fabrics (on a shouldered front the top sits lower by the dart
openings). Not yet checked against the Tech Pouch pattern itself.

**Sling** (after the Peak Design Outdoor Sling 7L: 13 × 8½ × 5½ in): the pouch's faces and wrap-around
gusset, with the back face ½ in bigger all round than the front, the gusset narrower at the zipper
ends, and the zipper over the top and 3½ in down each side. With a taper the zipper panel bends
round the top corners, so its two strips are cut from that band too, each held to the zipper's
length at its ends; a strong taper warns when the strips are more than 2% off the zipper. Under
*Hardware & pockets*, **Strap & back panel** sets:
- **Strap tabs**: one at each end, caught in the back face–gusset seam (halfway down by default,
  always below the zipper), tilted up by the tab angle. The back face shows each tab's place, with
  notches on the face and gusset. The notions list the strap webbing (max length + 150 mm), a buckle
  tab, a side-release buckle and a slider; the strap can be worn on either shoulder.
- **Shoulder pad**: two shell layers round a padding strip (0 = no pad).
- **Back panel**: foam (padding role, 3 mm inside the stitch line) between the back face and a
  backing, spacer mesh over the back face, or plain.
- **Hidden back pocket**: the back face below an opening line, its sides and base basted into the
  gusset seam, with two magnet marks (place squares and drill marks) on the pocket and back face.
- **Gear loops**: webbing loops in the front face–gusset seam under the bag, with a shock cord and
  cord lock to cinch a jacket.
**Interior organiser** (after the LearnMYOG Tech Pouch and the sling's inside pocket): under *Hardware
& pockets*, tick **Add an organiser inside** on a pouch, tote or sling (not the roll-top, which has no
flat inside face). Everything is sewn flat inside each face's outline, 12 mm or more in from the stitch
line (more round a big corner radius), so none of it is caught in a seam of the bag. Sizes come from the
face. The parts, each on or off:
- **Stretch mesh pocket**: mesh folded in half with ½ in flat elastic in the fold (optional), basted
  down and stitched up the middle into two pockets. It sits at the bottom of the face.
- **Zip pocket on accordion wings**: two trapezoid wings, each folded in half and sewn along the slanted
  edge, hold a zip pocket between them like a page; the wings' outer edges are stitched to the face.
  The pocket zipper has end tabs and a paper guide. The wing shows its fold and an accordion crease
  (`P.pleat`). It hangs in front of the stretch pocket.
- **Slip pocket** on the zip pocket, 20 mm above its bottom edge and divided in the middle (fusible web
  in it, optional). It needs a face about 6¼ in (155 mm) high with the pen loop, 4¼ in (110 mm) without.
- **Mesh zip pocket** instead of the wings (the sling's start): a patch pocket of mesh with a zipper and
  a facing, holding 2–6 small mesh pockets.
- **Pen loop**: 1½ in elastic across the top left, stitched into two loops (drill marks at the stitch
  positions).
Where it attaches: a lined bag's lining (before it goes in); the sling's back-panel backing when it has
foam (the back face when spacer or plain); an unlined pouch or tote's shell, where the stitching shows
on the outside (the setting says so). A face too small for a part leaves it out and warns. The pieces
use the fabric roles: mesh is `stretchMesh`; the rest are lining (shell on an unlined bag), or shell or
contrast by *Pocket fabric*. They show in the cut list, fabric layouts, PDF, spec sheet, projector and
piece inspector; the 3D preview does not draw them.

**Clamshell zipper** (wrap-around gusset pouch and the sling; under *Closure*, **Clamshell**): the
zipper runs over the top, down both sides and round the bottom corners, so the bag opens flat, as
in the LearnMYOG Tech Pouch. The gusset under the zipper (the *zipper gusset*, the Tech Pouch's
Gusset A) is drafted as one band and cut in half lengthwise for the zipper, the zipper's seam
allowance on each cut edge; a short *base gusset* (Gusset B) closes the loop, notched to the face's
base centre and joined to the zipper gusset's ends. **Base gusset length** is 0 for the base
between the bottom corners (25 mm up to half the way round). In clamshell mode the gusset widths
run round the whole bag: **Width at top** (the zipper's middle), at the sides and at the base
centre, so a narrow top and a deep base give a wedge. With equal faces the band is straight, its
halves are one piece (cut 2) with a straight zipper edge, and the zipper is the centre line's
length, shorter than the curved face edges. With a smaller front the band bends, so there are a
front and a back half, each zipper edge held to the zipper's length at its ends (over 2% off
warns). The zipper and its paper guide are sized to the zipper line; set **Pulls** to 2 to open
from either side. On the sling the strap tabs move into the back face–zipper gusset seam (notched
on the back half) and the gear loops stay on the base gusset. The tote has no main zipper, so it
has no clamshell. Checked against the Tech Pouch's Gusset A halves and Gusset B (see
`docs/tech-pouch-gusset.md`).

**Curve handles on bags** (wrap-around gusset: pouch, tote, sling, with or without a taper,
clamshell, split front or lining): in *Pattern pieces*, click the gusset or a face (Tab to it and
press Enter works too) to show its dots, as on a top's curves.
- **Gusset widths**: a dot on the gusset's front edge at each width station (both zipper ends or a
  tote's top, both sides, the base centre). Drag it out or in to widen or narrow the gusset there; the
  gusset re-solves its length and bend so each edge still meets its face. On a clamshell the stations
  run round the loop: the top centre and (usually) the sides sit on the zipper gusset halves, the
  base on the base gusset. The stations stay where they are along the gusset (moving or adding
  stations is not offered). A width is held between half and twice its drafted width (and never
  narrower than the zipper plus 6 mm), with a warning when an edit hits a limit.
- **Face corners**: a dot at the middle of each corner's curve; drag it along the diagonal to change
  the radius. Left and right move together (the faces, the gusset profile, the zipper and the split
  seams are all drafted symmetric), the top corners and the bottom corners separately; a tote has only
  bottom corners (its top is square). The front of a tapered bag, Front A / Front B of a split front
  and the lining all follow the same edit. Radii are held between 0 and half the face's smaller side.

Double-click a dot (or press it twice quickly) to reset it; arrow keys nudge the last dot 1 mm
(Shift = 5 mm) along its line; *Reset this piece* and *Reset all curve edits* are in the bar over the
pattern, and the seam checks there update while you drag. The piece inspector lists a piece's edits
(*Handles*). Edits are stored in the design as offsets, `bagHandles: { <key>: { dx: 0, dy } }` (only
`dy` counts: the change in mm; keys `gusset.top`, `gusset.side`, `gusset.base`, `corner.top`,
`corner.base`), so they carry over when other settings change; designs and files without
`bagHandles` draft exactly as before. They travel in *Save as file*, and `tools/seam.js check`
accepts them (`compare` lists them as `bagHandles`, `fits` reads the edited inside).

**How to sew it** (bags; in the Make panel, on the spec sheet, and `steps` on the command line):
`js/bags/sewing.js` (`BD.sewing.steps(result)`) turns the seam list into ordered steps, in plain
language. Each step says what to join, which notches to match (counted on the drafted pieces), the
finish (bound, raw or lined, baste, edgestitch or topstitch) and short tips. The order: cut and
mark, webbing and the strap; pockets and the organiser while their faces are flat; the front split,
back-panel layers, back pocket, and tabs and loops basted where a seam catches them; the zipper into
its strips and the zipper panel closed into a loop; the body seams; turn it out; then the lining
(a drop-in lining slip-stitched to the zipper tape, or a tote's lining sewn round the top and turned
through a gap), top hems, channels and bindings, and the strap and cord. Every seam in
`result.seams` is in exactly one step (`seams: [{ index, name, count }]`), and each lining seam
check in one lining step. Tops have no steps yet.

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
- **Gusset width profile**: a monotone cubic through the station widths (ends, sides at mid-side,
  base centre), mirrored about the centre and flat at the ends and centre, so the edge never bulges
  past a width you set. The centre line is solved (by bisection, like the sleeve-cap height) so each
  curved edge, `∫ √(1 + (w′/2)²)`, equals the face run it joins.
- **Tapered gusset**: the front face is the back inset by `t` (corner radius `r − t`, or square past
  it). Points on the two face runs are matched by how far along they are between corners; the front
  run sits `w` above the back. The strip of triangles between them is laid flat one triangle at a
  time, keeping every side length, so the flat edges measure exactly the front and back runs and
  each end measures `√(w² + offset²)`. With a width profile too, the flat band keeps that bend and
  its length and bend are re-solved so both edges still fit. Where the band's own bend can't make up
  the two edges' difference before it folds over itself (a narrow band on a shouldered front, say),
  it is bent evenly along its length instead.
- **Tapered zipper panel**: strips are `(gusset end − zipper) / 2`; when the front's top straight
  is shorter than the back's, each strip is a trapezoid from its face's straight to their average.
- **Clamshell**: the zipper gusset spans the face perimeter less the base gusset `Lb`; one width
  profile `W(T)` runs round the loop (`T` = fraction of the back face's perimeter from the top
  centre), the base gusset taking `T ∈ [c, 1 − c]` and the zipper gusset the rest (`c` = half the
  zipper gusset's share). The zipper gusset band is cut along the middle of its rulings, `zipper / 2`
  either side taken out, so each half is `(w − zipper) / 2` wide plus the zipper allowance. Each
  half's zipper edge is brought to the zipper's length by swinging its ends round the face edge's
  ends, so the halves' ends plus the zipper still meet the base gusset's ends exactly.
- **Round/oval bases**: the body circumference is `πd` or Ramanujan's ellipse perimeter.
  Notches sit at the quarter points on both the base and the body.
- **Coil zipper, ends caught in seams**: span + 2 × SA + 50 mm to trim.
  **With end tabs**: span − 2 × tab + 20 mm (10 mm tucked into each tab).
- **Binding tape**: Σ bound seam lengths + overrun at each end, +5%.
- **Fabric**: first-fit shelf packing on the fabric width, plus the extra % you set (gap, extra %
  and rotation sit on the *Fabric layout* tab).
  If rotation is off, pieces follow the lengthwise grain.

## PDF, spec sheet and projector

All three are in the **Make** panel (the Make button in the header, the rail's last item, or
*Next* on the last step), each with its own settings: paper, roll length, plain rectangles,
unfolding and pairs sit with the pattern PDF.

- **Export PDF** with *Paper* set to US Letter or A4: page 1 has test squares (1" and 5 cm),
  specs, the cut list, notions and a sheet plan. Pieces that fit on one sheet are packed whole
  onto shared sheets. Larger pieces tile across several sheets: trim the grey border where sheets
  join, butt the edges together and match the diamonds.
- *Paper* A0, 36" or 24" plotter roll: pattern pages only, each with a title band and 10 cm / 4"
  scale bars. Roll pages are cut to the pattern's length (one page up to 5 m, or set *Longest roll
  page*); pieces too big for a page tile as above.
- **Spec sheet**: Letter/A4 (A4 when working in mm) with the technical flats, body measurements,
  the fit's ease table, seam checks, specs, cut list, notions, seams, yardage and a small-scale
  overview of every piece.
- Turn off *Include plain rectangles in PDF* to print only shaped pieces.
- Bags have three optional marks in the same settings (all off by default; designs saved before
  them draft as they did, and they show on screen and in the projector too):
  **Drill marks** are small rings with a crosshair, to punch through the paper, at the free end of
  each webbing handle and the corners of each pocket (also dots on the spec-sheet overview).
  **Relief-cut marks** are short orange snips from the cut line into the seam allowance wherever
  the stitch line curves tighter than a radius you set (1½" to start; thick fabric wants gentler
  curves too). They are 13–25 mm apart, under 3 mm deep and stop at least 2 mm short of the
  stitch line (the Tech Pouch's "less than 1/8 in"). **Zipper and webbing guides** print a strip
  at the cut length and width of each zipper (main, pocket) and each handle and loop webbing, with
  ticks at the seam lines, tab edges, bag edge or fold, and the centre; they tile like any piece
  and are not in the cut list.
- Apparel: *Print fold pieces opened out* prints "cut on fold" pieces full width with the centre
  line marked, and *Pairs → Print both halves* prints a mirrored copy of every pair. Both are for
  single-layer cutting and also apply to the on-screen pattern and the projector. The fabric layout
  always shows fold pieces opened out and every second copy of a pair mirrored.
- **Projector**: full-screen, high-contrast 1:1 view for projecting onto the cutting mat. Show one
  fabric's cutting layout (selvedges drawn) or a single piece. Calibrate once: measure the projected
  square and enter what it measures. The scale is saved in this browser, and `[` / `]` fine-tune
  it. Drag or use the arrow keys to pan; M mirrors, R rotates 90°, G toggles a 10 cm / 4" grid,
  L toggles labels, H hides the toolbar, Esc closes. Line weight and colours (white or yellow on
  black, black on white) are in the toolbar.

## Code map

`js/designs/*.js` holds one generator per bag style. Each returns pieces, seams, hardware
and specs. `js/parts.js` has shared zipper, pocket and webbing logic, and
`js/bags/finalize.js` adds pockets, lining, binding and the seam checks from `js/bags/checks.js`.
`js/marks.js` applies the mark settings (drops drill marks, computes relief snips).
`js/bags/fabrics.js` holds the bag fabric roles (a piece's role is its `material`; the design's
`pieceFabrics` and each pocket's `fabric` choose it).
`js/bags/organiser.js` (`BD.organiser`) builds the interior organiser. A generator lists the faces it
offers in `out.inside` (`{ piece, cx, top, dir, w, h, rr, faces, name }`: the host piece's id and centre
line in drafting coordinates, `dir` -1 for the upside-down half of a folded piece, the face's finished
size and corner radius, and how many cut copies carry it); the sling points it at `backing` when it has
foam, and a lined bag gets the lining run's list with `L-` ids. `layout(p, host)` sizes every part from
the face; `build` returns the pieces, seams, notions and specs and adds the placement marks to the
host. Its seams pair real edges (wing slant against wing slant, wing inner edge against the zip
pocket's two sides, a pocket's zipper edges) or a piece's outline against `{ len, label }` for the
stretch of face it is stitched to, so `BD.bags.checks` measures them like any other.
`js/bags/split.js` (`BD.faceSplit`) splits the front face. `shoulder(p, w, h, r)` plans the darts on
a pouch face (`cut`: the dart openings as arc ranges; `skip(s0, s1)` the stitch-line ranges between
them; `run(s0, s1)` the front's run as the gusset meets it, Front A moved down onto Front B; `key(q)`
the same for a key point); the pouch draws the gusset's front run through it and records `out.split`.
`apply(p, out)` then cuts the shell's front (`front`, or a shared `face`, which becomes the back face)
with `G.splitShape` into `frontA` and `frontB` (the seam tagged `split`), remaps every seam side on the
front by arc length, and moves notches, marks, pocket hosts and organiser faces; finalize and *Fabric
per piece* call it after the generator. The lining run is never split.
`js/bags/edits.js` (`BD.bagEdits`) holds the bag curve handles: `delta(p, key)` and `apply(p, key,
base, lo, hi, held)` read an edit (held to its limits; `warn(held, f)` words the warning); the
generators give their pieces handles with `onBand(p, edge, other, at)` (width dots on a band's face
edge) and `corners(p, w, h, ox, oy, which)` (corner dots on a `G.roundedRect` face), then `give(pc,
list)`. A bag handle is `{ id, key, label, x, y, J, tangent, range, value, edited, bag: true }`
(piece coordinates; `J` maps the stored `{ dx, dy }` to a move on the pattern, `range` limits `dy`).
`BD.gusset.stations` adds the width edits and reports each station in `.edit`; the pouch and tote
apply the corner edits (top and bottom radii), and `BD.faceSplit.apply` hands the front's corner
dots to Front A or Front B. The lining's pieces carry none (they follow the shell's edits).
`js/bags/gusset.js` (`BD.gusset`) shapes wrap-around gussets: `profile(stations)` is the width at
fraction `t` of the length (`[[t, w], …]`, t from 0 at an end to 0.5 at the centre); `match`
pairs points on the front and back face runs; `unroll(a, b)` lays the ruled surface between two
matched 3D polylines flat; `join(back, front, stations, sa)` returns the gusset (`top` edge to the
front face, `bottom` to the back, `left`/`right` ends) and `notches(frontS, backS)` by arc length.
`pairs(back, front)` gives the matched points and `form(back, front, stations, opts)` the 3D form of
the bag for the preview (below). `zipPanel(back, front, h, zip, sa)` cuts a tapered zipper panel
into front strip, zipper and back strip. For a clamshell, `loop(stations)` is the width round the
whole bag, `zipGusset(back, front, widths, zip, sa)` lays the zipper gusset flat as one band
(`widths` stations or a function of `t`) and cuts it into a front and a back half, and
`loopForm(base, zip, opts)` gives the 3D form of the whole loop. `js/designs/sling.js` builds on
`BD.designs.pouch(p, lining, { taperDrop: true })` (the pouch keeps no zipper drop when
tapered unless `zipDropTaper` is set, KEV-403; the taper can be `frontInset` mm or `frontInsetPct` % of the width, read via `BD.gusset.inset(p)`), so a sling has the same face, front, gusset and zipper strip pieces and the same 3D form;
the pouch result's `faces` has the faces' sizes and the zipper ends.
A bag seam is `{ name, length, count, bound, a, b }`: `a` and `b` are the sides it joins, each
`P.edge(pieceId, edge)` (or `P.rev(…)` to run against the outline), a list of those sewn end to end,
or `{ len, label }` for a span that isn't a piece (the zipper between two strips); `b` is null for
binding. An edge is a name from `G.nameEdges` (every `G.rect` has top/right/bottom/left;
`P.boxedPanel` names its sides, base and cut-outs), an edge tag, an arc-length range `[s0, s1]`, or
the whole outline. `P.edgeLength(pieceOrShape, edge)` measures one on the current outline, so a
generator can size a piece to another (e.g. a gusset to `edgeLength(face, 'gusset')`).
**Piece marks** are plain objects in a piece's `marks`, in the generator's drafting coordinates
(`P.piece` shifts them with the cut outline); `render.prims` draws them for the screen, PDF and
projector alike, and they open out and mirror with the piece. Types: `line` (`style: 'fold'`,
`'place'`), `path`, `rect` (placement), and
- `P.drill(x, y, label?)`: a drill mark. Generators can always add them; the Drill marks setting
  decides whether they show. Handle ends (`P.handleMarks`) and pockets add them already.
- `P.pleat(x1, y1, x2, y2, dx, dy, label?)`: a pleat. The crease, the line it folds onto (the
  crease moved by `dx, dy`) and arrows between them, labelled "pleat: fold to line". For a fold
  with a direction but no landing line, add `to: { x, y }` to a `line` mark: arrows only.
- Relief snips are `line` marks with `style: 'snip'`, made by `BD.marks.relief(piece, radius)`
  for any shaped piece when the setting is on; a generator doesn't add them.
- Paper guides: give a hardware item `guide: P.guide(label, width, [[distance, 'tick label'], …])`.
  With the setting on, `BD.output.guides(result, state)` turns each such item with a `length`
  into a strip for the PDF page plan.

**3D preview.** `BD.model3d.build(result)` makes a welded triangle mesh (mm, X across, Y up, Z toward
the front) in *panels*: each panel is one piece's id plus its fabric role (`piece.material`) and,
for a lined bag, the lining piece on its inside; hardware (zipper, webbing) is a panel with no id.
It reads `result.mockup`, which a style fills in one of two ways:
- the **wrap-gusset form**: `mockup.wrap = BD.gusset.form(back, front, stations, { ids, top, zip })`,
  where `back` and `front` are `{ run, close, keys }` as for `join` (`close` is the rest of that face's
  outline, round from the run's end to its start; `front` is null when the faces are the same),
  `ids` names the piece for `back`, `front`, `gusset` and the two zipper strips (`topFront`,
  `topBack`), and `top` is `'zip'` (a zipper panel closes the top) or `'open'`. The back face is
  drawn at height 0, the front face at the gusset width `w(t)`, and each pair of matched points
  is a ruling of the gusset surface between them, so a shaped or tapered gusset needs nothing more.
  Pouch and tote use it for every wrap-gusset design, plain or shaped, and any style that calls
  `join` can pass the same arguments to `form`. A clamshell uses
  `BD.gusset.loopForm(base, zip, opts)` instead (`top: 'clam'`): the pairs run round the whole
  loop, `h[i]` is the width at pair `i`, and pairs from `zipAt` on are the zipper gusset, drawn as
  half, zipper, half;
- or **dimensions**: `type: 'box'` (`W, D, H`, optional corner radius `r`, `open`, or `zip` + `zipW`
  for a zippered top), `'cyl'` (`rx, ry, H`) or `'boxedTop'` (`W, D, H`), with `ids` naming the
  piece for `front`, `back`, `left`, `right`, `base`, `top` (or one `side`), plus optional `roll`
  (a roll zone, drawn as a dashed line) and `handleCount, handleSpacing, handleLength, handleWidth`.

A style with neither keeps the old flat isometric mockup (`render.mockupView`). `BD.view3d` sorts
triangles far to near (painter's algorithm), culls back faces on closed bags, shades each triangle
from a light fixed to the camera and colours it with the same CSS variables as the pattern, so
light and dark both work; it draws only the edges worth seeing (open edges, joins between panels,
creases, the roll line).

Apparel lives in `js/apparel/`
(measurements, fit, fabrics, block, sleeve, style lines, `designs/top.js`, calibration).
`js/engine.js` runs the category, the seam checks and yardage. `js/render.js` renders SVG,
`js/output.js` prepares printed pieces (unfold / both halves), and `js/pdfwriter.js` +
`js/pdfexport.js` build the PDFs with no dependencies. `js/inspect.js` gives the piece
inspector its facts and probes which settings shape each piece. `js/model3d.js` (`BD.model3d`)
turns a bag's `result.mockup` into the 3D preview's mesh and `js/view3d.js` (`BD.view3d`) draws it.
`js/bags/sewing.js` (`BD.sewing`) orders the sewing steps from the seam list, pockets, organiser and hardware.
`js/agent.js` (`BD.agent`) is the agent API behind `tools/seam.js`; the app page doesn't load it. `tools/load.js` loads
the app's scripts into Node (the list in `index.html` minus the browser-only ones, plus `js/agent.js`) for the tests, the
examples and the command line. `js/handles.js` (piece selection and curve handles) and `js/projector.js` are browser-only. `js/store.js` keeps designs and the Library in browser
storage and migrates old data; `js/home.js` draws Home and the Library pages, and `js/app.js` routes
between them and the design workspace.

## Apparel (cycling tops)

Start a jersey, vest or thermal jacket from Home to draft tops from body measurements. The roadmap is in
[docs/apparel-plan.md](docs/apparel-plan.md). [docs/freesewing-crosscheck.md](docs/freesewing-crosscheck.md) compares the
torso block and sleeve with FreeSewing's Brian and Bibi, and lists two armhole items to settle against a jersey that fits.

- **Body measurements**: men's and women's blocks, kept per person in the Library. A design picks
  a person; *Edit measurements* opens them in a sheet. Optional fields (across back/front,
  shoulder slope, bust point) are derived when blank.
- **Fit presets** modelled on Voler's range: Aero, Race, Club, Casual, Tri, Wind and Thermal.
  Ease is a % of body girth at 40% fabric stretch. Negative ease scales with the fabric's actual
  stretch, and woven or non-stretch fabrics get the preset's positive woven ease instead.
- **Drafting**: proportional torso block with a riding-posture wedge (longer back, shorter
  front), drop tail and women's knit bust length. The set-in sleeve cap height is solved so
  the cap length equals the armhole length plus the target cap ease.
- **Seam checks**: side, shoulder, cap vs armhole, underarm, and collar vs neckline are compared
  on every change.
- **Custom fits**: *Fit preset editor* makes an editable copy of any preset (ease per zone for
  knits and wovens, layering, length, armhole, shoulder, cap ease, posture). Custom fits live in
  the Library under Fits.
- **Calibrate from a garment**: measure a top that fits (laid flat or all the way round), enter
  chest, waist, hem, biceps and centre-front length, and *Create calibrated fit* builds a custom
  fit that reproduces those numbers in this design's fabrics, plus the length adjustment.
  Unmeasured waist/hem follow the chest. A non-stretch panel never goes below body + loft; the
  other panel takes up the difference.
- **Curve handles** (bags have their own, under *Styles and constructions*): in *Pattern pieces*, click a front, back or sleeve piece to show the Bézier
  handles of its neckline, armhole, side seam, hem and sleeve cap. Drag a dot along its stem
  (double-click resets it, arrow keys nudge 1 mm, Shift = 5 mm). Edits are stored as offsets
  from the drafted position, so they carry over when measurements change. The seam checks update
  while you drag. The sleeve cap re-solves to the edited armhole and the side seams re-true.
- **Garments and construction**: jersey (short or long sleeve), vest / gilet and thermal jacket;
  set-in or raglan sleeves; full zip (1- or 2-way), half zip or pullover; collar, storm flap, zip
  garage; rear pockets; folded, raw, gripper, band or bound hems and cuffs; bound vest armholes.
- **Fabrics and layers**: the Library's fabrics (knit, woven, non-stretch, mesh, high-loft)
  and a layer stack per panel (flat-lined or bagged). Ease comes from the least stretchy flat-lined
  layer, loft adds 2π × thickness, and every layer gets its own cut-list entry and yardage.
- **Style lines**: under-arm side panels, princess seams (the women's woven bust dart moves into
  them) and colour-block splits.
- **Tests**: `node tests/run.js` covers the bag regression snapshot, geometry, hundreds of apparel
  combinations, calibration, curve handles (tops and bags), unfolding, every paper size, the spec sheet, the piece
  inspector, storage (migrating the old autosave and opening old `.json` files must draft
  identically) and the agent API and command line, from a new pouch to its PDF.
- **Browser smoke pass** (dev only, not run by `node tests/run.js`): `node tools/smoke.js` serves the
  repo and drives Home, the Library, a pouch, a sling (clamshell + organiser) and a jersey through
  the piece inspector (click, Enter, Space, Escape), the 3D preview (drag, arrow keys), a sheet,
  the Make dialog, PDF export (the download must be a PDF) and the projector, at 1280, 1024, 760
  and 390 px. It reports page errors, sideways scrolling and failed checks, and saves screenshots.
  `--browser all` (or `chromium,firefox,webkit`) for Firefox and WebKit (Safari's engine),
  `--widths 390`, `--scheme dark`, `--out <dir>`. With `axe-core` installed where Node finds it (or
  `--axe path/to/axe.min.js`) it also lists accessibility violations. Needs Playwright and its
  browsers (`npm i -g playwright && npx playwright install`); nothing of it loads in the app.
- **Example**: `examples/ornot-alpha-vest/` rebuilds an Ornot Alpha-style vest (men's XL, women's
  XS) calibrated to the published garment measurements: `node examples/ornot-alpha-vest/build.js`.
