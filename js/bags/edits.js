// Curve handles on bag pieces (KEV-386): drag a gusset's width stations and a
// wrap-gusset face's corners in Pattern pieces. Edits live in the design as
// `bagHandles: { <key>: { dx: 0, dy } }`, the same {dx, dy} offsets the apparel
// handles store (state.ap.handles); for a bag handle only `dy` counts: the
// change in that width or radius from the drafted one, mm. Being offsets they
// carry over when other settings change (a lining, drafted smaller, takes the
// same offsets). A design without the key drafts exactly as before.
//   gusset.top   width at the gusset's ends (zipper ends; a tote's top; a clamshell's top centre)
//   gusset.side  width at the sides
//   gusset.base  width at the base centre
//   corner.top   both top corners' radius (pouch, sling)
//   corner.base  both bottom corners' radius
// Corners are mirrored left/right: the faces, gusset profile, zipper and
// split seams are all drafted symmetric about the centre line.
// The generators read the edits (width(), radius()) and give the pieces their
// handles (onBand(), corners()); BD.handles drags them in the browser.
window.BD = window.BD || {};

BD.bagEdits = (function () {
  const LABEL = {
    'gusset.top': 'Gusset width at the ends', 'gusset.side': 'Gusset width at the sides', 'gusset.base': 'Gusset width at the base',
    'corner.top': 'Top corner radius', 'corner.base': 'Bottom corner radius'
  };
  const KEYS = Object.keys(LABEL);
  const all = (p) => (p && p.bagHandles && typeof p.bagHandles === 'object' ? p.bagHandles : {});
  // The stored change for a key (mm), 0 when unedited or unreadable.
  const delta = (p, key) => { const e = all(p)[key], v = e && +e.dy; return isFinite(v) ? v : 0; };
  const any = (p, prefix) => KEYS.some((k) => (!prefix || k.startsWith(prefix)) && delta(p, k));

  // A width or radius after its edit, held to [lo, hi]; `held` collects the keys that hit a limit.
  function apply(p, key, base, lo, hi, held) {
    const d = delta(p, key);
    if (!d) return base;
    const v = base + d, c = Math.max(lo, Math.min(hi, v));
    if (held && Math.abs(c - v) > 0.05) held.push({ key, value: c, wanted: v });
    return c;
  }
  // Warnings for edits held to a limit.
  const warn = (held, f) => held.map((h) => `${LABEL[h.key]} is held to ${f(h.value)} (dragged to ${f(Math.max(0, h.wanted))}) — that's as far as it goes on this bag.`);

  // A handle at drafting point (x, y) (give() moves it to piece coordinates).
  // (ux, uy): how the point moves for 1 mm of the edit; value: the width or
  // radius with the edit; range: the allowed edit [lo, hi] (mm of change).
  function make(key, part, x, y, ux, uy, value, range, p) {
    // Column 1 is unused (the tangent keeps only dy) but keeps J invertible.
    return { id: key + (part ? '.' + part : ''), key, label: LABEL[key], x, y, J: [-uy || 1e-6, ux, ux, uy], tangent: { x: 0, y: 1 }, range, value, edited: !!delta(p, key), bag: true };
  }
  const shift = (list, pc) => list.map((h) => Object.assign(h, { x: h.x + pc.tx, y: h.y + pc.ty, ax: h.x + pc.tx, ay: h.y + pc.ty }));
  // Add handles (drafting coordinates) to a piece made by BD.parts.piece.
  function give(pc, list) {
    if (!pc || !list.length) return;
    pc.handles = (pc.handles || []).concat(shift(list, pc));
  }

  // Width handles on a band (a gusset or a zipper gusset half): `edge` is the
  // band's face edge as an open polyline left to right (drafting coordinates)
  // and `other` its opposite edge. at: [{ key, u (0..1 along the edge), range,
  // value }]. A width change moves the face edge by half of it (the band is
  // centred on its middle line), outward, away from `other`.
  function onBand(p, edge, other, at) {
    const G = BD.geom, L = G.polyLength(edge), Lo = G.polyLength(other);
    return at.filter((a) => a.u > -1e-9 && a.u < 1 + 1e-9).map((a, i) => {
      const s = Math.max(0, Math.min(L, a.u * L)), q = G.alongPolyline(edge, s);
      const q0 = G.alongPolyline(edge, Math.max(0, s - 1)), q1 = G.alongPolyline(edge, Math.min(L, s + 1));
      let nx = -(q1.y - q0.y), ny = q1.x - q0.x;
      const l = Math.hypot(nx, ny) || 1;
      nx /= l; ny /= l;
      const o = G.alongPolyline(other, Math.max(0, Math.min(Lo, a.u * Lo)));
      if (nx * (q.x - o.x) + ny * (q.y - o.y) < 0) { nx = -nx; ny = -ny; }
      return make(a.key, a.part || String(i), q.x, q.y, nx / 2, ny / 2, a.value, a.range, p);
    });
  }

  // Corner handles on a face drafted as G.roundedRect(w, h, { tl, tr, br, bl })
  // at (ox, oy): one at the middle of each corner's arc, moving along the
  // diagonal as the radius changes. which: { top: { r (this face's radius),
  // range, value (the edited radius) }, base: {…} }; corners missing from
  // `which` get none. (An inset front's corner stays square until the edited
  // radius passes the inset; its dot still moves as the back's would.)
  function corners(p, w, h, ox, oy, which) {
    const c = 1 - Math.SQRT1_2, out = [];
    [['top', 'R', w, 0, -1, 1], ['top', 'L', 0, 0, 1, 1], ['base', 'R', w, h, -1, -1], ['base', 'L', 0, h, 1, -1]].forEach(([k, side, cx, cy, sx, sy]) => {
      const o = which[k];
      if (!o) return;
      out.push(make('corner.' + k, side, ox + cx + sx * o.r * c, oy + cy + sy * o.r * c, sx * c, sy * c, o.value, o.range, p));
    });
    return out;
  }

  // The edits in a design, for the piece inspector and the agent API: [{ key, label, dy }].
  const list = (p) => KEYS.filter((k) => delta(p, k)).map((k) => ({ key: k, label: LABEL[k], dy: delta(p, k) }));

  return { LABEL, KEYS, all, delta, any, apply, warn, make, give, onBand, corners, list };
})();
