// Sidebar form: rendered from BD.schema, edits written back to BD.state.
// Field keys are dotted paths into the state (e.g. "ap.profile.m.chest").
window.BD = window.BD || {};

BD.ui = (function () {
  const U = BD.units;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const closed = {};
  let handlers = null;

  const val = (fn, p) => typeof fn === 'function' ? fn(p) : fn;
  const shown = (x, p) => (!x.cat || x.cat === (p.category || 'bags')) && (!x.show || x.show(p));
  const lenVal = (mm, p) => U.fmt(mm, p.units, { suffix: false, denom: p.denom });

  function getVal(p, key) { return key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), p); }
  function setVal(p, key, v) {
    const parts = key.split('.');
    let o = p;
    for (let i = 0; i < parts.length - 1; i++) { if (o[parts[i]] == null) o[parts[i]] = {}; o = o[parts[i]]; }
    o[parts[parts.length - 1]] = v;
  }
  const idOf = (key) => 'f-' + key.replace(/\./g, '-');

  function input(key, type, value, label, extra, placeholder) {
    return `<div class="row"><label for="${idOf(key)}">${esc(label)}</label>` +
      `<input type="text" id="${idOf(key)}" data-key="${key}" data-type="${type}" value="${esc(value)}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''} inputmode="decimal" autocomplete="off" spellcheck="false"></div>${extra || ''}`;
  }

  function select(key, value, label, options, num) {
    const opts = options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('');
    return `<div class="row"><label for="${idOf(key)}">${esc(label)}</label><select id="${idOf(key)}" data-key="${key}" data-type="${num ? 'selnum' : 'sel'}">${opts}</select></div>`;
  }

  const unitTag = (p) => (p.units === 'mm' ? ' (mm)' : ' (in)');

  function field(fd, p) {
    const label = val(fd.label, p);
    const helpText = val(fd.help, p);
    const help = helpText ? `<div class="row"><span class="help">${esc(helpText)}</span></div>` : '';
    const v = getVal(p, fd.key);
    switch (fd.type) {
      case 'len': case 'lenSigned': return input(fd.key, fd.type, lenVal(v, p), label + unitTag(p), help);
      case 'num': case 'int': return input(fd.key, fd.type, v, label, help);
      case 'select': return select(fd.key, v, label, val(fd.options, p), fd.num) + help;
      case 'bool':
        return `<div class="row check"><label for="${idOf(fd.key)}">${esc(label)}</label><input type="checkbox" id="${idOf(fd.key)}" data-key="${fd.key}" data-type="bool"${v ? ' checked' : ''}></div>${help}`;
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

  // Body-measurement profile editor (apparel).
  function profileHTML(p) {
    const M = BD.apparel.measure;
    const prof = p.ap.profile;
    const saved = handlers ? handlers.profiles.list() : [];
    const linked = saved.find((s) => s.id === p.ap.profileId);
    const resolved = M.resolve(prof);
    const rows = M.fields(prof.block).map(([key, label, req, help, , kind]) => {
      const raw = prof.m[key];
      const auto = !req && !(raw > 0);
      if (kind === 'deg') return input(`ap.profile.m.${key}`, 'numOpt', auto ? '' : raw, label, '', auto ? `auto ${resolved[key].toFixed(0)}` : '');
      return input(`ap.profile.m.${key}`, req ? 'len' : 'lenOpt', auto ? '' : lenVal(raw, p), label + unitTag(p), '', auto ? 'auto ' + lenVal(resolved[key], p) : '');
    }).join('');
    return select('ap.profileId', p.ap.profileId || '', 'Profile', [['', 'This design only'], ...saved.map((s) => [s.id, s.name])]) +
      select('ap.profile.block', prof.block, 'Body block', [['mens', "Men's"], ['womens', "Women's"]]) +
      rows +
      `<div class="btnrow"><button type="button" class="linkbtn" data-act="saveProfile">Save as new profile…</button>` +
      (linked ? `<button type="button" class="linkbtn" data-act="updateProfile">Update “${esc(linked.name)}”</button><button type="button" class="linkbtn del" data-act="deleteProfile">Delete</button>` : '') +
      `</div><div class="row"><span class="help">Leave optional fields blank to derive them. Saved profiles stay in this browser and travel inside saved designs.</span></div>`;
  }

  function render(el, p) {
    const focusKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    const scroll = el.scrollTop;
    const secs = BD.schema.SECTIONS.filter((s) => shown(s, p));
    const ordered = secs.filter((s) => !s.last).concat(secs.filter((s) => s.last));
    el.innerHTML = ordered.map((sec) => {
      const inner = sec.custom === 'pockets' ? pocketsHTML(p)
        : sec.custom === 'profile' ? profileHTML(p)
          : sec.fields.filter((fd) => shown(fd, p)).map((fd) => field(fd, p)).join('');
      return `<details class="sec" data-sec="${esc(sec.title)}"${closed[sec.title] ? '' : ' open'}><summary>${esc(sec.title)}</summary><div class="fields">${inner}</div></details>`;
    }).join('');
    el.scrollTop = scroll;
    if (focusKey) {
      const again = el.querySelector(`[data-key="${focusKey}"]`);
      if (again) again.focus();
    }
  }

  function parseVal(t, raw, p) {
    const s = String(raw).trim();
    if (t === 'lenOpt' || t === 'numOpt') { if (!s) return 0; t = t === 'lenOpt' ? 'len' : 'num'; }
    if (t === 'len' || t === 'lenSigned') { const v = U.parse(s, p.units); return isFinite(v) && (v >= 0 || t === 'lenSigned') ? v : null; }
    if (t === 'num') { const v = parseFloat(s); return isFinite(v) && v >= 0 ? v : null; }
    if (t === 'int') { const v = parseInt(s, 10); return isFinite(v) && v >= 0 && v <= 20 ? v : null; }
    return raw;
  }

  // h = { get, changed(rerender), style(newStyle), profiles: {list, save, update, remove, load} }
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
        if (key === 'ap.profileId') { h.profiles.load(v); return; }
        if (key === 'ap.profile.block') {
          // Keep numbers the user entered; values still at the old block's
          // defaults switch to the new block's defaults.
          const prof = p.ap.profile, D = BD.apparel.measure.DEFAULTS;
          const old = D[prof.block] || {}, next = D[v];
          const m = Object.assign({}, next);
          for (const k of Object.keys(prof.m)) if (prof.m[k] !== old[k]) m[k] = prof.m[k];
          prof.m = m;
        }
        setVal(p, key, v);
      }
      h.changed(true);
    });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const p = h.get();
      const act = b.dataset.act;
      if (act === 'addPocket' || act === 'delPocket') {
        p.pockets = p.pockets || [];
        if (act === 'addPocket') p.pockets.push({ type: 'slip', panel: 'front', w: Math.round(p.style === 'pouch' ? 120 : 180), h: Math.round(p.style === 'pouch' ? 70 : 150), offset: 25 });
        else p.pockets.splice(+b.dataset.i, 1);
      } else if (act === 'saveProfile') {
        const name = prompt('Name this profile', p.ap.profile.name || 'My measurements');
        if (!name) return;
        h.profiles.save(name);
      } else if (act === 'updateProfile') h.profiles.update();
      else if (act === 'deleteProfile') { if (!confirm('Delete this saved profile? Designs that embed it keep their copy.')) return; h.profiles.remove(); }
      h.changed(true);
    });
    el.addEventListener('toggle', (e) => {
      const d = e.target;
      if (d.dataset && d.dataset.sec) closed[d.dataset.sec] = !d.open;
    }, true);
  }

  return { render, bind, getVal, setVal };
})();
