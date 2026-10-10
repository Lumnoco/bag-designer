// Unit tests for geometry utilities used by apparel drafting.
module.exports = ({ load, test, assert }) => {
  const BD = load();
  const G = BD.geom;
  const area = (pts) => Math.abs(G.signedArea(pts));

  test('geom: builder records tags per edge', () => {
    const s = G.builder(0, 0).line(100, 0, 6, 'shoulder').line(100, 50, 6, 'side').line(0, 50, 20, 'hem').close(0, 'cf');
    assert.equal(s.tags.join(','), 'shoulder,side,hem,cf');
    assert.near(G.tagLength(s, 'side'), 50, 1e-9);
    assert.near(G.tagLength(s, 'hem'), 100, 1e-9);
  });

  test('geom: bezier endpoints, length of a straight bezier', () => {
    const p0 = { x: 0, y: 0 }, p3 = { x: 90, y: 0 };
    const q = G.bez(p0, { x: 30, y: 0 }, { x: 60, y: 0 }, p3, 1);
    assert.near(q.x, 90, 1e-9);
    assert.near(G.bezLength(p0, { x: 30, y: 0 }, { x: 60, y: 0 }, p3), 90, 1e-6);
    // quarter circle approximation (k = 0.5523) has length ≈ πr/2
    const r = 100, k = 0.5523 * r;
    assert.near(G.bezLength({ x: r, y: 0 }, { x: r, y: k }, { x: k, y: r }, { x: 0, y: r }), Math.PI * r / 2, 0.2);
  });

  test('geom: builder.curve samples into tagged edges', () => {
    const s = G.builder(0, 0).curve({ x: 0, y: 50 }, { x: 50, y: 100 }, { x: 100, y: 100 }, 6, 'armhole').line(100, 0, 6, 'side').close(6, 'top');
    assert.ok(s.tags.filter((t) => t === 'armhole').length >= 8, 'curve sampled');
    assert.near(G.polyLength(G.tagPath(s, 'armhole')), G.tagLength(s, 'armhole'), 1e-9);
  });

  test('geom: mirrorX keeps edge data with its edge', () => {
    const s = G.builder(0, 0).line(100, 0, 1, 'a').line(100, 50, 2, 'b').line(0, 50, 3, 'c').close(4, 'd');
    const m = G.mirrorX(s, 0);
    assert.near(area(m.pts), area(s.pts), 1e-9);
    for (const t of ['a', 'b', 'c', 'd']) assert.near(G.tagLength(m, t), G.tagLength(s, t), 1e-9, 'tag ' + t);
    const i = m.tags.indexOf('b');
    assert.equal(m.sa[i], 2);
    // winding preserved so offsets still grow outward
    const cut = G.offset(m);
    assert.ok(area(cut) > area(m.pts));
  });

  test('geom: splitShape divides area and tags the new seam', () => {
    const s = G.rect(200, 100, 5, 5, 5, 5);
    const parts = G.splitShape(s, [{ x: 80, y: -10 }, { x: 120, y: 110 }], 6, 'panel');
    assert.ok(parts, 'split happened');
    const [a, b] = parts;
    assert.near(area(a.pts) + area(b.pts), 20000, 1e-6);
    assert.near(G.tagLength(a, 'panel'), Math.hypot(40 * 100 / 120, 100), 1e-6);
    assert.near(G.tagLength(b, 'panel'), G.tagLength(a, 'panel'), 1e-9);
    assert.ok(!G.selfIntersects(a.pts) && !G.selfIntersects(b.pts));
  });

  test('geom: selfIntersects detects a bow-tie', () => {
    assert.ok(G.selfIntersects([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }]));
    assert.ok(!G.selfIntersects(G.rect(10, 10, 0, 0, 0, 0).pts));
  });

  test('geom: rotate about a point', () => {
    const [q] = G.rotate([{ x: 10, y: 0 }], { x: 0, y: 0 }, Math.PI / 2);
    assert.near(q.x, 0, 1e-9); assert.near(q.y, 10, 1e-9);
  });
};
