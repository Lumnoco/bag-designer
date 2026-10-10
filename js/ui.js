// Sidebar form: rendered from BD.schema, edits written back to BD.state.
window.BD = window.BD || {};

BD.ui = (function () {
  const U = BD.units;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const closed = {};
  let handlers = null;

  const labelOf = (fd, p) => typeof fd.label === 'function' ? fd.label(p) : fd.label;
  const shown = (x, p) => !x.show || x.show(p);
  const lenVal = (mm, p) => U.fmt(mm, p.units, { suffix: false, denom: p.denom });

  function input(key, type, value, label, extra) {
    const id = 'f-' + key.replace(/\./g, '-');
    return `<div class="row"><label for="${id}">${esc(label)}</label>` +
      `<input type="text" id="${id}" data-key="${key}" data-type="${type}" value="${esc(value)}" inputmode="decimal" autocomplete="off" spellcheck="false"></div>${extra || ''}`;
  }

  function select(key, value, label, options, num) {
    const id = 'f-' + key.replace(/\./g, '-');
    const opts = options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('');
    return `<div class="row"><label for="${id}">${esc(label)}</label><select id="${id}" data-key="${key}" data-type="${num ? 'selnum' : 'sel'}">${opts}</select></div>`;
  }

  function field(fd, p) {
    const label = labelOf(fd, p);
    const help = fd.help ? `<div class="row"><span class="help">${esc(fd.help)}</span></div>` : '';
    switch (fd.type) {
      case 'len': return input(fd.key, 'len', lenVal(p[fd.key], p), label + (p.units === 'mm' ? ' (mm)' : ' (in)'), help);
      case 'num': case 'int': return input(fd.key, fd.type, p[fd.key], label, help);
      case 'select': return select(fd.key, p[fd.key], label, fd.options, fd.num) + help;
      case 'bool': {
        const id = 'f-' + fd.key;
        return `<div class="row check"><label for="${id}">${esc(label)}</label><input type="checkbox" id="${id}" data-key="${fd.key}" data-type="bool"${p[fd.key] ? ' checked' : ''}></div>${help}`;
      }
    }
    return '';
  }

  function pocketsHTML(p) {
    const items = (p.pockets || []).map((pk, i) => `<div class="pocket">
      <div class="head"><span>Pocket ${i + 1}</span><button type="button" class="linkbtn del" data-act="delPocket" data-i="${i}">Remove</button></div>
      ${select(`pockets.${i}.type`, pk.type, 'Type', [['slip', 'Slip / patch'], ['zip', 'Zippered patch']])}
      ${select(`pockets.${i}.panel`, pk.panel, 'On panel', [['front', 'Front'], ['back', 'Back']])}
      ${input(`pockets.${i}.w`, 'len', lenVal(pk.w, p), 'Width')}
      ${input(`pockets.${i}.h`, 'len', lenVal(pk.h, p), 'Height')}
      ${input(`pockets.${i}.offset`, 'len', lenVal(pk.offset, p), 'Down from top')}
    </div>`).join('');
    return items + '<button type="button" class="linkbtn" data-act="addPocket">+ Add pocket</button>';
  }

  function render(el, p) {
    const focusKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    const scroll = el.scrollTop;
    el.innerHTML = BD.schema.SECTIONS.filter((s) => shown(s, p)).map((sec) => {
      const inner = sec.custom === 'pockets' ? pocketsHTML(p) : sec.fields.filter((fd) => shown(fd, p)).map((fd) => field(fd, p)).join('');
      return `<details class="sec" data-sec="${esc(sec.title)}"${closed[sec.title] ? '' : ' open'}><summary>${esc(sec.title)}</summary><div class="fields">${inner}</div></details>`;
    }).join('');
    el.scrollTop = scroll;
    if (focusKey) {
      const again = el.querySelector(`[data-key="${focusKey}"]`);
      if (again) again.focus();
    }
  }

  function parseVal(t, raw, p) {
    if (t === 'len') { const v = U.parse(raw, p.units); return isFinite(v) && v >= 0 ? v : null; }
    if (t === 'num') { const v = parseFloat(raw); return isFinite(v) && v >= 0 ? v : null; }
    if (t === 'int') { const v = parseInt(raw, 10); return isFinite(v) && v >= 0 && v <= 20 ? v : null; }
    return raw;
  }

  function setVal(p, key, v) {
    const parts = key.split('.');
    if (parts[0] === 'pockets') p.pockets[+parts[1]][parts[2]] = v;
    else p[key] = v;
  }

  // h = { get: () => state, changed: (rerender) => void, style: (newStyle) => void }
  function bind(el, h) {
    handlers = h;
    el.addEventListener('input', (e) => {
      const t = e.target;
      if (t.type !== 'text') return;
      const v = parseVal(t.dataset.type, t.value, h.get());
      t.classList.toggle('bad', v == null);
      if (v != null) { setVal(h.get(), t.dataset.key, v); h.changed(false); }
    });
    el.addEventListener('change', (e) => {
      const t = e.target, key = t.dataset.key, ty = t.dataset.type;
      if (!key) return;
      const p = h.get();
      if (ty === 'bool') setVal(p, key, t.checked);
      else if (ty === 'sel' || ty === 'selnum') {
        const v = ty === 'selnum' ? Number(t.value) : t.value;
        if (key === 'style') { h.style(v); return; }
        setVal(p, key, v);
      }
      h.changed(true);
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const p = h.get();
      p.pockets = p.pockets || [];
      if (b.dataset.act === 'addPocket') p.pockets.push({ type: 'slip', panel: 'front', w: Math.round(p.style === 'pouch' ? 120 : 180), h: Math.round(p.style === 'pouch' ? 70 : 150), offset: 25 });
      if (b.dataset.act === 'delPocket') p.pockets.splice(+b.dataset.i, 1);
      h.changed(true);
    });
    el.addEventListener('toggle', (e) => {
      const d = e.target;
      if (d.dataset && d.dataset.sec) closed[d.dataset.sec] = !d.open;
    }, true);
  }

  return { render, bind };
})();
