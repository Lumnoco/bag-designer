// Seam-length checks: compare the two sides of each seam against the
// intended ease and flag anything outside tolerance.
window.BD = window.BD || {};
BD.apparel = BD.apparel || {};

BD.apparel.checks = (function () {
  // spec: { name, a, b, ease (intended b - a), tol }
  function run(specs) {
    const f = (mm) => BD.units.fmt(mm, BD.state.units, { denom: 16 });
    return specs.map((s) => {
      const ease = s.ease || 0, tol = s.tol == null ? 1.5 : s.tol;
      const diff = s.b - s.a;
      const ok = Math.abs(diff - ease) <= tol;
      const message = ok ? '' : `${s.name}: ${f(s.b)} vs ${f(s.a)} — difference ${f(diff)}${ease ? `, intended ${f(ease)}` : ''}. Adjust the curve or ease.`;
      return Object.assign({}, s, { diff, ok, message });
    });
  }
  return { run };
})();
