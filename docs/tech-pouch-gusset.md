# Tech Pouch Gusset A: reference check for shaped gussets (KEV-380)

Source: LearnMYOG *Tech Pouch* (12 Dec 2024), Large Format A0 PDF. The outline of GUSSET A was read
from the PDF's vector paths (1:1 scale, checked against the 4 cm test square: 113.386 pt). The
pattern includes a 3/8" seam allowance; the piece is cut in half lengthwise for the zipper, which is
left out here (the zipper split is KEV-381).

| | Pattern (cut) | Finished |
| --- | --- | --- |
| Length | 559.4 mm | 540.3 mm |
| Width at the ends | 92.9 mm | 73.7 mm |
| Width at the corner notch (30% along) | 66.5 mm | 47.5 mm |
| Width at the centre | 63.3 mm | 44.3 mm |

Drafted with `BD.gusset.band` from those three finished widths (stations at 0, 0.30 and 0.5 of the
length) and the pattern's edge length, then cut with the same 3/8" allowance:

- cut length 559.23 mm against the pattern's 559.36 mm;
- each long edge within **1.26 mm** of the pattern's along the whole piece.

The test is `gusset: a width profile reproduces the Tech Pouch Gusset A outline` in
`tests/gusset.test.js`, which holds the PDF's Bézier control points. The pattern's own curve leaves
the ends at a slight angle (about 3.6°); the profile runs flat at the ends, which is where most of the
1.26 mm comes from.

## Zipper split and Gusset B (KEV-381, clamshell zipper)

The pattern draws Gusset A whole, split by a straight line at y = 1411.1 pt for the zipper ("Cut
GUSSET A in half lengthwise"). Each half is sewn to the zipper at 3/8" with its raw edge on the coil's
centre line ("stitching precisely in the center on the zipper tape"), so 2 × 3/8" of zipper shows
between the two stitch lines. GUSSET B on the same sheet is a 558 × 270 pt rectangle: 7.75" × 3.75"
cut, 7" × 3" finished, notched at the middle of each edge. Its 7" is FRONT B's base straight between
the bottom corners, which is the app's default base gusset.

Drafted with `BD.gusset.zipGusset` (the same three stations, the 3/8" zipper allowance and a 3/4"
zipper between the stitch lines), then cut with 3/8" all round:

| | Pattern (cut) | Drafted (cut) |
| --- | --- | --- |
| Upper half, width along its length | PDF outline | within **1.18 mm** |
| Lower half, width along its length | PDF outline | within **1.34 mm** |
| Each half's zipper edge | straight | straight |
| Gusset B | 196.85 × 95.25 mm | 196.85 × 92.86 mm |

Gusset B comes out 2.4 mm narrower than the pattern's because the app makes it exactly Gusset A's end
width (73.8 mm finished), so the two meet edge to edge; the pattern's B is 3" (76.2 mm) finished,
about 1.2 mm wider at each side than A's ends, which is eased in when sewing.

The app's own zipper puts each half's raw edge on the tape edge (exposed = coil + 2 × the tape
showing), not on the coil's centre line, so the test passes the pattern's zipper numbers directly to
`zipGusset`. The test is `gusset: the clamshell zipper gusset reproduces the Tech Pouch Gusset A
halves and Gusset B`.
