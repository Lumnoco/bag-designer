// The 3D preview: BD.model3d's mesh drawn as SVG. Triangles are sorted far to
// near (painter's algorithm), flat shaded from a light fixed to the camera,
// and coloured by their piece's fabric role through the same CSS variables as
// the pattern. Drag to turn it, click a panel to select that piece (the piece
// inspector opens), arrow keys turn it, + / − zoom, Home resets.
window.BD = window.BD || {};

BD.view3d = (function () {
  const HOME = { yaw: -32, pitch: 24, zoom: 1 };
  const LIGHT = [-0.45, 0.75, 0.55].map((c, _, v) => c / Math.hypot(...v));
  let host = null, svg = null, cap = null, key = null, big = false;
  let model = null, meta = null, view = Object.assign({}, HOME);
  let sel = null, hov = null, drag = null, raf = 0;

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  // Camera turn: yaw about the vertical, then pitch about the horizontal.
  // Returns a function taking a model vector to [screen x, screen y (down), depth (toward the viewer)].
  function camera(yaw, pitch) {
    const cy = Math.cos(yaw * Math.PI / 180), sy = Math.sin(yaw * Math.PI / 180), cp = Math.cos(pitch * Math.PI / 180), sp = Math.sin(pitch * Math.PI / 180);
    return (v) => {
      const x1 = v[0] * cy + v[2] * sy, z1 = -v[0] * sy + v[2] * cy, y2 = v[1] * cp - z1 * sp;
      return [x1, -y2, v[1] * sp + z1 * cp];
    };
  }

  // The mix that lights a triangle: toward white when it faces the light, black when it doesn't.
  function tone(light, inside) {
    const d = 0.42 + 0.58 * Math.max(0, light) - 0.72 - (inside ? 0.12 : 0);
    return d > 0 ? `color-mix(in srgb, var(--f) ${(100 - d * 55).toFixed(0)}%, #fff)` : `color-mix(in srgb, var(--f) ${(100 + d * 90).toFixed(0)}%, #000)`;
  }

  // Everything drawn for the current view, far to near: each visible triangle,
  // and each edge worth drawing just after the nearest triangle around its ends
  // (so a neighbour's outline never paints over it, and a nearer panel hides it).
  function frame() {
    const proj = camera(view.yaw, view.pitch), P = model.verts.map(proj), items = [];
    const depth = [], shown = [], look = [];
    model.tris.forEach((t, i) => {
      const pn = model.panels[t.panel], n = proj(t.n), facing = n[2] > 0, sn = proj(t.sn);
      depth[i] = (P[t.v[0]][2] + P[t.v[1]][2] + P[t.v[2]][2]) / 3;
      if (model.closed && !facing) return;
      const inside = !facing && !pn.flat;
      const role = inside ? pn.inRole : pn.role, id = inside ? pn.inId : pn.id;
      const p = t.v.map((k) => P[k][0].toFixed(1) + ',' + P[k][1].toFixed(1));
      const lit = (facing ? 1 : -1) * (sn[0] * LIGHT[0] - sn[1] * LIGHT[1] + sn[2] * LIGHT[2]);
      shown[i] = true; look[i] = { role, id };
      items.push({ d: depth[i], s: `<polygon class="t ${role}${id != null && id === sel ? ' sel' : ''}${id != null && id === hov ? ' hov' : ''}"${id != null ? ` data-id="${esc(id)}"` : ''} style="--c:${tone(lit, inside)}" points="${p.join(' ')}"/>` });
    });
    const eps = model.radius * 1e-4;
    model.edges.forEach((e) => {
      const seen = e.tris.filter((i) => shown[i]);
      if (!seen.length) return;
      const own = look[seen.reduce((a, i) => (depth[i] > depth[a] ? i : a), seen[0])];
      const d = Math.max(...e.near.filter((i) => shown[i]).map((i) => depth[i]));
      const [a, b] = e.v.map((k) => P[k]);
      items.push({ d: d + eps, s: `<path class="e ${own.role} ${e.cls}${own.id != null && own.id === sel ? ' sel' : ''}" d="M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}"/>` });
    });
    return items.sort((a, b) => a.d - b.d).map((x) => x.s).join('');
  }

  function draw() {
    raf = 0;
    if (!model || !svg) return;
    const R = model.radius * 1.1 / view.zoom;
    svg.setAttribute('viewBox', `${-R} ${-R} ${2 * R} ${2 * R}`);
    svg.classList.toggle('has-sel', sel != null);
    svg.innerHTML = frame();
    caption();
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };

  // What the pointer is over, or what is selected: the piece and its fabric.
  function caption() {
    const id = hov != null ? hov : sel, pc = id != null && meta.pieces[id];
    cap.textContent = pc ? `${pc.name} · ${pc.fabric}` : 'Drag to turn · click a panel';
    cap.classList.toggle('on', !!pc);
  }

  function build() {
    host.innerHTML = '<svg class="m3" xmlns="http://www.w3.org/2000/svg" tabindex="0" role="group" aria-label="3D preview. Drag or use the arrow keys to turn it; click a panel to select its piece."></svg>' +
      '<div class="m3-key"></div><div class="m3-btns"><button type="button" class="btn ghost sm" data-m3="reset" title="Back to the starting view">Reset view</button>' +
      '<button type="button" class="btn ghost sm" data-m3="big" aria-pressed="false" title="Fill the canvas with the preview">Enlarge</button></div><div class="m3-cap" aria-live="polite"></div>';
    svg = host.querySelector('svg.m3'); cap = host.querySelector('.m3-cap'); key = host.querySelector('.m3-key');
    host.classList.toggle('big', big);
    host.querySelector('[data-m3=big]').setAttribute('aria-pressed', String(big));
    host.querySelector('[data-m3=big]').textContent = big ? 'Shrink' : 'Enlarge';
  }

  function attach(el, o) {
    host = el;
    host.addEventListener('pointerdown', (e) => {
      const s = e.target.closest('svg.m3');
      if (!s || e.button || !model) return;
      drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch, moved: false, id: (e.target.closest('[data-id]') || { dataset: {} }).dataset.id };
      s.setPointerCapture(e.pointerId);
    });
    host.addEventListener('pointermove', (e) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        drag.moved = true;
        view.yaw = drag.yaw + dx * 0.5;
        view.pitch = Math.max(-89, Math.min(89, drag.pitch + dy * 0.5));
        schedule();
        return;
      }
      const t = e.target.closest && e.target.closest('svg.m3 [data-id]'), id = t ? t.dataset.id : null;
      if (id !== hov) { hov = id; schedule(); }
    });
    host.addEventListener('pointerleave', () => { if (hov != null && !drag) { hov = null; schedule(); } });
    const end = () => {
      const d = drag; drag = null;
      if (d && !d.moved && o.select && (d.id != null || sel != null)) o.select(d.id != null ? d.id : null);
    };
    host.addEventListener('pointerup', end);
    host.addEventListener('pointercancel', () => { drag = null; });
    host.addEventListener('wheel', (e) => {
      if (!model || !e.target.closest('svg.m3') || !(big || e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      view.zoom = Math.max(0.6, Math.min(4, view.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))));
      schedule();
    }, { passive: false });
    host.addEventListener('keydown', (e) => {
      if (!e.target.closest('svg.m3') || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
      if (k) { view.yaw += k[0]; view.pitch = Math.max(-89, Math.min(89, view.pitch + k[1])); }
      else if (e.key === '+' || e.key === '=') view.zoom = Math.min(4, view.zoom * 1.2);
      else if (e.key === '-') view.zoom = Math.max(0.6, view.zoom / 1.2);
      else if (e.key === 'Home' || e.key === '0') view = Object.assign({}, HOME);
      else return;
      e.preventDefault();
      schedule();
    });
    host.addEventListener('click', (e) => {
      const b = e.target.closest('[data-m3]');
      if (!b) return;
      if (b.dataset.m3 === 'reset') { view = Object.assign({}, HOME); schedule(); }
      else {
        big = !big;
        host.classList.toggle('big', big);
        b.setAttribute('aria-pressed', String(big));
        b.textContent = big ? 'Shrink' : 'Enlarge';
        schedule();
      }
    });
  }

  // Show a bag's result: build its mesh and draw it. Returns false if the
  // style has no 3D shape (the caller then falls back to the flat mockup).
  function show(result, fallbackHTML) {
    if (!host) return false;
    try { model = BD.model3d.build(result); } catch (e) { console.error(e); model = null; }
    if (!model) { svg = null; host.classList.remove('big'); host.innerHTML = fallbackHTML || ''; return false; }
    if (!svg || !host.contains(svg)) build();
    const fab = result.fabrics || {};
    meta = {
      pieces: Object.fromEntries(result.pieces.map((pc) => [pc.id, { name: pc.name, fabric: (fab[pc.material] && (fab[pc.material].name || fab[pc.material].label)) || pc.material }]))
    };
    key.innerHTML = model.roles.map((r) => `<span class="m3-chip"><i class="m3-sw ${r}"></i>${esc((fab[r] && fab[r].label) || r)}</span>`).join('');
    key.title = model.roles.map((r) => `${(fab[r] && fab[r].label) || r}${fab[r] && fab[r].name ? ': ' + fab[r].name : ''}`).join('\n');
    draw();
    return true;
  }

  // The selected piece changed elsewhere (the pattern, the inspector's ×).
  function mark(id) { sel = id; if (model && svg) schedule(); }
  const reset = () => { view = Object.assign({}, HOME); schedule(); };
  // A garment's flat sketch replaces the card's contents: forget the bag.
  const clear = () => { model = null; svg = null; };

  return { attach, show, mark, reset, clear, camera, tone };
})();
