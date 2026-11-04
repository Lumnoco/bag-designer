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
