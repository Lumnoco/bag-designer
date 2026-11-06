# Designing a bag with Seam Allowance: a primer for AI helpers

Read this before you help someone design a bag in Seam Allowance. The person may never have drafted
a pattern. Your job is to ask a few questions, choose settings, and pass the result on. **The app
does every size, check and total.** Don't estimate a measurement, a yardage or whether something
fits: ask the app and quote its answer.

You need Node and this repository. Nothing else: no key, no account. Every command prints JSON.
Every number is millimetres. A length you `set` can carry a unit instead (`10in`, `3 5/8in`, `25cm`).
Scripts can call the same functions through `BD.agent` (`js/agent.js`).

## The loop

1. **Pick a starting point.** Choose the type closest to what they want (see the
   [question guide](#question-guide)). It starts with that type's preset sizes.
2. **Adjust.** Set what their answers decide. Leave everything else at its default.
3. **Check.** Run `check` after every change. Act on each `fix`. Errors stop the PDF. Before the PDF,
   run `sew` too: it sews the pieces up on paper (see below).
4. **Fix**, then check again, until there are no errors. Read the warnings out to them.
5. **Preview.** Use `fits` with the things they want to carry, `summary` for size, volume, fabric and
   notions, and `preview` for the pieces and a 3D mockup.
6. **Hand off.** Write the PDF (`pdf`), and give them the design file. *File → Open file…* in the
   app opens it, and they can keep editing there.

```bash
node tools/seam.js new pouch pouch.json
node tools/seam.js set pouch.json W=9in H=6in D=3in construction=wrapGusset clamshell=true seamFinish=lined
node tools/seam.js check pouch.json
node tools/seam.js sew pouch.json
node tools/seam.js fits pouch.json phone=163x78x9 charger=60x60x30
node tools/seam.js summary pouch.json
node tools/seam.js preview pouch.json out/
node tools/seam.js pdf pouch.json
node tools/seam.js pdf pouch.json --spec
```

Other commands. `starts` lists starting points by use and `start` begins one, sized to its contents when you give items; `size-for` works out W/H/D from a contents list; `steps` gives the sewing order, and `steps <file> 4` answers "I'm on step 4, what now?"

```bash
node tools/seam.js describe
node tools/seam.js describe clamshell
node tools/seam.js new pouch start.json
node tools/seam.js compare start.json pouch.json
node tools/seam.js starts
node tools/seam.js start toiletry kit.json phone=163x78x9
node tools/seam.js size-for pouch.json phone=163x78x9 charger=60x60x30
node tools/seam.js steps pouch.json
node tools/seam.js steps pouch.json 4
node tools/seam.js help
```

- **Settings come from `describe`.** It lists every setting with its type, unit, choices, default,
  usual range, the step it's on, `x-appliesTo` (which styles it works on) and `x-alsoWhen` (what
  switches it on). This primer doesn't repeat that list. Look a setting up before you use it.
- **Always run `check <file>` after `set`.** `check` exits 1 while there are errors. A wrong choice
  or a misspelt setting only shows up there. A warning that a setting "has no effect" means it doesn't
  apply to this style.
- **Sizes are finished sizes** (the outside of the sewn bag). Seam allowance is added for you.
- **`sew <file>` sews the bag up on paper.** It joins the pieces along their seams and checks three
  things: every edge is sewn exactly once, hemmed or bound, or part of an opening; edges sewn end to end
  meet, the notches meet and no seam is twisted; and the pieces close into a bag with just the openings
  it should have, each zipper as long as the opening it closes. Each problem names the seam or the piece,
  what's wrong and a fix. It exits 1 while there are errors. A problem here is a drafting bug, not
  something to fix with settings: tell the person and report it. Garments aren't sewn yet.
- Lists and objects are JSON:
  `pockets='[{"type":"slip","panel":"front","w":150,"h":180,"offset":50}]'`,
  `pieceFabrics='{"gusset":"contrast"}'` (piece ids are in `summary`).

## Question guide

Ask only questions whose answers change the design. Ask one or two at a time, in plain words, and
use the defaults for everything else. Say which defaults you picked so they can change them.

Read the maker profile first: `BD.store.maker()` gives `skill`, `machine` (`machine.kind`,
`machine.layers`, `machine.model`), `notions` (`notions.zippers`, `notions.webbing` in mm) and `units`. In the app it is under
*Library → Maker profile*. Don't ask what it already answers. When the profile is empty, ask about
skill and machine only if the design depends on them.

| Ask | The answer drives |
| --- | --- |
| **What goes in it?** Get each item's L × W × H. | `fits` with those items, then `W`, `H`, `D` until each item fits with room. Many small things: `organiser` (its parts: `orgStretch`, `orgZip`, `orgSlip`, `orgPen`) or `pockets`. |
| **How is it carried?** | In the hand or over the shoulder: style `tote` with `handleCount`, `handleLength`. Across the body: style `sling`. Round the waist: style `hippack` with `beltMin`, `beltMax`. On the back: style `rolltop` with `closure=rolltop`, `baseShape=rect` (or `boxedCorners`) and `carry=backpack`, then `packStrapLength`, `packStrapWidth`, `packAnchorSpacing`, `packAnchorDrop`, `packBackPad`, `packHaul`, `packSternum`. Any bag on a strap: `strap`, `strapLength`. Clipped to something: `loopCount`, `loopDring`. |
| **Where is it used?** Rain, grit, rough ground. | Rain: style `rolltop` (`closure=rolltop`). A zipper lets water in, so keep it on top and keep `zipDrop` short. Abrasion: a tougher `shellFabric`, or the gusset or base in contrast through `pieceFabrics` and `contrastFabric`. |
| **How does it open?** | Zipper on top: style `pouch`. Opens flat like a book: `clamshell` (with `construction=wrapGusset`). Wider zip opening: `zipDrop`. Open from either side: `zipPulls=2`. Open top: `tote`. Roll or cinch closed: `rolltop` with `closure`. |
| **Shape?** Boxy, slim at the front, rounded. | `construction`, `cornerRadius`; a front thinner than the back: `frontInset`; a curved gusset: `gussetTop`, `gussetSide`, `gussetBase`; a two-tone front: `faceSplit`. |
| **Skill level** (`skill`) | Beginner: `construction=boxedCorners` or `endPanels`, `zipEnds=tabs`, no `clamshell`, `faceSplit=none`. Advanced: anything. |
| **Machine** (`machine.kind`, `machine.layers`) | A domestic machine, or few layers: avoid stacks of layers. Choose `lined` or `raw` over `bound` (binding adds two layers at every seam), use narrow webbing (`webWidth`) and keep `loopCount` low. |
| **Notions on hand** (`notions`) | `zipSize` from their zippers, `webWidth` from their webbing. |
| **Units** (`units`) | Set `units` on the design so the PDF and spec sheet use theirs. |

## Defaults for technical fabrics

For ripstop nylon, X-Pac-style laminates, Cordura and similar. The app's defaults already follow
these. Change them only for a reason.

- **Seam allowance (`sa`):** 3/8 in (9.5 mm). Use 1/4 in (6 mm) for small pouches, and 1/2 in (12 mm)
  for fabric that frays a lot.
- **Zipper (`zipSize`):** #3 for small pouches and inside pockets. #5 for most pouches, slings and
  totes (the default). #8 for big bags or zippers that get pulled hard. #10 for luggage.
- **Seam finish (`seamFinish`):**
  - `bound`: binding tape over the inside seams. Neat, strong and light, and the default.
  - `raw`: nothing over the seams. Only for fabric that doesn't fray (laminates, heat-cut edges).
  - `lined`: a full lining.
- **When to line:** when the inside should be clean or soft, when the shell frays badly, or when an
  organiser shouldn't show stitching on the outside. A lining adds weight and sewing time. A light,
  bound bag is usually better for the outdoors.
- **Shell and lining fabrics:** these come from the Library (`shellFabric`, `liningFabric` and the
  other roles). `describe shellFabric` lists them.

## Glossary

- **Face:** the big front or back panel.
- **Gusset:** the strip between the front and back faces that gives a bag its depth.
  - A **wrap-around gusset** runs round the sides and base in one piece (`construction=wrapGusset`).
  - **End panels:** the body wraps round the bag, and small panels close each end (`construction=endPanels`).
- **Boxed corner:** depth made by sewing across each bottom corner of a flat bag
  (`construction=boxedCorners`).
- **Taper:** the bag is thinner at one place than another. It can be thinner at the zipper ends
  (`gussetTop`), or thinner at the front than the back (`frontInset`).
- **Shaped gusset:** a gusset whose width changes along its length, so its edges curve.
- **Split face:** the front face cut in two by a seam (`faceSplit`). It can be a straight colour
  block (`block`), or a top panel that tilts onto the top of the bag (`shoulder`).
- **Clamshell:** the zipper runs round the bottom corners, so the bag opens flat (`clamshell`).
- **Binding:** a strip of tape folded over a raw seam edge to finish it (`seamFinish=bound`).
- **Lining:** a second, inner bag sewn inside the shell (`seamFinish=lined`).
- **Seam allowance:** the fabric between the cut edge and the stitching line (`sa`).
- **Notch:** a small mark on a cut edge. Notches on two pieces line up when you sew them together.
- **Organiser:** pockets sewn flat inside a face: a mesh pocket, a zip pocket, a slip pocket and a pen
  loop (`organiser`).
- **Webbing:** strong woven tape for handles, straps and loops (`webWidth`).
- **Roll-top:** a top you roll down and buckle shut, which keeps rain out (style `rolltop`).

## Honest limits

What the app does today:

- **Bags:** box pouch, tote, roll-top or drawcord stuff sack, sling and hip / waist pack (`hippack`).
- **Bag features:**
  - wrap-around, end-panel and boxed-corner constructions
  - tapered and shaped gussets
  - split faces, the clamshell zipper and the organiser
  - patch and zip pockets, handles, straps and loops
  - bound, raw and lined finishes
- **Cycling tops:** jersey, vest and thermal (`new jersey`, `new vest`, `new thermal`).
- **Output:** a 3D preview, PDFs and a spec sheet.

When they ask for something it can't do, say so, and offer the closest thing it can do:

| They want | Not supported yet | Closest today |
| --- | --- | --- |
| A backpack | No backpack type (`new backpack` fails). Only a roll-top backpack, about 20 L; no hip belt, frame, or chest-and-load-lifter harness. | A `rolltop` with `carry=backpack`, a rect or boxed-corner base and a buckle closure. |
| A barrel bag (round ends) | Zippered bags have flat end panels. | A long `pouch` with `construction=endPanels`, a `#8` zipper and `strap=true`. |
| A backpack with a hip belt | `hippack` has a waist belt, but nothing carries weight on it. | Use `hippack` for a waist pack only. |
| A padded laptop sleeve, or rigid sides | Only the sling's back panel takes foam (`backPadding`). | A `pouch` with a thick lining fabric. Add the foam by hand. |
| Pockets on the gusset, or outside zip pockets on the ends | `pockets` go on the front or back face. | A pocket on a face, or the `organiser`. |
| Exact copies of a brand's bag | It drafts from sizes, not copies. | Their sizes in `W`, `H`, `D`, and the nearest options. |

If `check` or a warning says a combination doesn't work, believe it, and offer what it suggests.
Never edit the numbers in a PDF or a piece by hand to get round a check.
