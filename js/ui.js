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
    for (let i = 0; i < parts.length - 1; i++) {
      if (o[parts[i]] == null) o[parts[i]] = /^\d+$/.test(parts[i + 1]) ? [] : {};
      o = o[parts[i]];
    }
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

  // Panel layer stacks (apparel): face layer first, then inner layers.
  function layersHTML(p) {
    const F = BD.apparel.fabrics, a = p.ap;
    const fabOpts = F.list(a).map((fb) => [fb.id, fb.name]);
    const groups = F.GROUPS.filter(([g]) => !(g === 'sleeve' && a.garment === 'vest') && !(g === 'pockets' && !(a.pockets > 0)) && !(g === 'collar' && !(a.collarHeight > 0)) && !(g === 'side' && !a.sidePanels));
    const blocks = groups.map(([g, label]) => {
      const custom = a.panels && a.panels[g] && a.panels[g].length;
      const stack = F.stack(a, g);
      const rows = stack.map((l, i) => {
        const sel = select(`ap.panels.${g}.${i}.fabric`, l.fabric, i === 0 ? 'Face' : `Layer ${i + 1}`, fabOpts);
        const att = i === 0 ? '' : select(`ap.panels.${g}.${i}.attach`, l.attach || 'flat', 'Attached', [['flat', 'Flat-lined (sewn as one)'], ['bagged', 'Bagged (separate lining)']]);
        const del = i === 0 ? '' : `<button type="button" class="linkbtn del" data-act="delLayer" data-g="${g}" data-i="${i}">Remove layer</button>`;
        return sel + att + del;
      }).join('');
      const gov = F.governing(a, g);
      return `<div class="pocket"><div class="head"><span>${esc(label)}</span><button type="button" class="linkbtn" data-act="addLayer" data-g="${g}">+ Layer</button></div>${rows}` +
        `<span class="help">${custom ? '' : 'Main fabric. '}Ease from ${esc(gov.name)}${stack.length > 1 ? `; ${stack.length} layers` : ''}</span></div>`;
    }).join('');
    return blocks + (Object.values(a.panels || {}).some((s) => s && s.some((l) => l.attach === 'bagged'))
      ? input('ap.turnOfCloth', 'len', lenVal(a.turnOfCloth, p), 'Turn of cloth (bagged layers)' + unitTag(p)) : '');
  }

  // Colour-block splits (apparel).
  function blocksHTML(p) {
    const F = BD.apparel.fabrics, a = p.ap;
    const fabOpts = F.list(a).map((fb) => [fb.id, fb.name]);
    const pieces = [['front', 'Front'], ['back', 'Back']].concat(a.garment === 'vest' ? [] : [['sleeve', 'Sleeves']]);
    const items = (a.blocks || []).map((bk, i) => `<div class="pocket">
      <div class="head"><span>Block ${i + 1}</span><button type="button" class="linkbtn del" data-act="delBlock" data-i="${i}">Remove</button></div>
      ${select(`ap.blocks.${i}.piece`, bk.piece, 'Split', pieces)}
      ${input(`ap.blocks.${i}.depth`, 'len', lenVal(bk.depth, p), 'Line below top' + unitTag(p))}
      ${input(`ap.blocks.${i}.curve`, 'lenSigned', lenVal(bk.curve || 0, p), 'Curve (dip at centre)' + unitTag(p))}
      ${select(`ap.blocks.${i}.fabric`, bk.fabric, 'Upper section fabric', fabOpts)}
    </div>`).join('');
    return items + '<button type="button" class="linkbtn" data-act="addBlock">+ Add colour block</button>' +
      '<div class="row"><span class="help">Splits the piece with a horizontal style line; the upper section is cut from its own fabric.</span></div>';
  }

  // Editable fabric library (apparel), embedded in the design.
  function fabricsHTML(p) {
    const F = BD.apparel.fabrics, a = p.ap;
    const list = F.list(a);
    const items = list.map((fb, i) => `<div class="pocket">
      <div class="head"><span>${esc(fb.name)}</span>${list.length > 1 ? `<button type="button" class="linkbtn del" data-act="delFabric" data-i="${i}">Remove</button>` : ''}</div>
      ${input(`ap.fabricLibrary.${i}.name`, 'text', fb.name, 'Name')}
      ${select(`ap.fabricLibrary.${i}.kind`, fb.kind, 'Kind', F.KINDS)}
      ${input(`ap.fabricLibrary.${i}.stretchH`, 'num', fb.stretchH, 'Stretch across (%)')}
      ${input(`ap.fabricLibrary.${i}.stretchV`, 'num', fb.stretchV, 'Stretch lengthwise (%)')}
      ${input(`ap.fabricLibrary.${i}.thickness`, 'num', fb.thickness, 'Thickness / loft (mm)')}
      ${input(`ap.fabricLibrary.${i}.width`, 'len', lenVal(fb.width, p), 'Width' + unitTag(p))}
      ${select(`ap.fabricLibrary.${i}.permeability`, fb.permeability || 'med', 'Air permeability', [['low', 'Low (windproof)'], ['med', 'Medium'], ['high', 'High (venting)']])}
    </div>`).join('');
    return items + `<div class="btnrow"><button type="button" class="linkbtn" data-act="addFabric">+ Add fabric</button>` +
      `<button type="button" class="linkbtn" data-act="saveFabrics">Save as this browser's default</button></div>` +
      `<div class="row"><span class="help">Stretch = % elongation under a comfortable pull. Wovens and non-stretch fabrics always get positive ease.</span></div>`;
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

  // Fit preset editor (apparel): built-in presets are copied before editing.
  const FIT_ZONES = [['chest', 'Chest'], ['waist', 'Waist'], ['hip', 'Hem / hip'], ['biceps', 'Biceps'], ['wrist', 'Wrist']];
  function fitEditorHTML(p) {
    const a = p.ap, list = a.customFits || [];
    const i = list.findIndex((c) => c.id === a.fit);
    const share = list.length ? `<button type="button" class="linkbtn" data-act="saveFits">Save custom fits as this browser's default</button>` : '';
    if (i < 0) {
      return `<div class="row"><span class="help">${esc(BD.apparel.fit.preset(a).name)} is a built-in preset. Make a copy to change its ease, armhole, shoulders, cap ease or posture.</span></div>` +
        `<div class="btnrow"><button type="button" class="linkbtn" data-act="customiseFit">Make an editable copy</button>${share}</div>`;
    }
    const c = list[i], k = `ap.customFits.${i}`;
    const cell = (key, type, v, ph) => `<input type="text" data-key="${key}" data-type="${type}" value="${esc(v)}" inputmode="decimal" autocomplete="off" spellcheck="false"${ph ? ` aria-label="${esc(ph)}"` : ''}>`;
    const grid = `<div class="grid3"><span></span><span class="gh">Knit ease %</span><span class="gh">Woven ease${unitTag(p)}</span>` +
      FIT_ZONES.map(([z, label]) => `<label>${label}</label>${cell(`${k}.ease.${z}`, 'numSigned', +(+c.ease[z]).toFixed(2), label + ' knit ease')}${cell(`${k}.woven.${z}`, 'lenSigned', lenVal(c.woven[z], p), label + ' woven ease')}`).join('') + '</div>';
    return input(`${k}.name`, 'text', c.name, 'Name') + grid +
      `<div class="row"><span class="help">Knit ease is % of body girth at ${BD.apparel.fit.REF_STRETCH}% fabric stretch (negative = smaller than the body); wovens and non-stretch panels use the woven column.</span></div>` +
      input(`${k}.layering`, 'len', lenVal(c.layering || 0, p), 'Layering allowance' + unitTag(p)) +
      input(`${k}.length`, 'numSigned', c.length, 'Knit length change %') +
      input(`${k}.armhole`, 'lenSigned', lenVal(c.armhole, p), 'Armhole depth adjust' + unitTag(p)) +
      input(`${k}.shoulder`, 'lenSigned', lenVal(c.shoulder, p), 'Shoulder width adjust' + unitTag(p)) +
      input(`${k}.capEase`, 'lenSigned', lenVal(c.capEase, p), 'Sleeve cap ease' + unitTag(p)) +
      input(`${k}.posture`, 'pct01', Math.round(c.posture * 100), 'Default posture (0–100)') +
      `<div class="btnrow"><button type="button" class="linkbtn" data-act="customiseFit">Duplicate</button><button type="button" class="linkbtn del" data-act="deleteFit" data-i="${i}">Delete this fit</button>${share}</div>`;
  }

  // Calibration from a garment that fits (apparel).
  // A re-run replaces the fit the last calibration made (if still selected).
  function lastCalibrated(a) {
    const rep = a.calibReport;
    return rep && rep.fit === a.fit ? (a.customFits || []).find((f) => f.id === a.fit) : null;
  }
  const calBase = (a) => (a.calib && a.calib.base) || (lastCalibrated(a) ? lastCalibrated(a).baseId : a.fit);

  function calibrateHTML(p) {
    const a = p.ap, c = a.calib || {};
    const flat = c.mode !== 'full';
    const sleeves = a.garment !== 'vest' && a.sleeve !== 'none';
    const opt = (key, label, ph) => input(`ap.calib.${key}`, 'lenOpt', c[key] > 0 ? lenVal(c[key], p) : '', label + unitTag(p), '', ph || 'not measured');
    const fits = Object.entries(BD.apparel.fit.PRESETS).map(([id, v]) => [id, v.name]).concat((a.customFits || []).map((f) => [f.id, f.name]));
    const rep = a.calibReport;
    const f = (mm) => U.fmt(mm, p.units, { denom: p.denom });
    const report = rep && rep.rows ? `<div class="calrep">${rep.rows.map(([l, t, g]) => `<div><span>${esc(l)}</span><span>${f(g)}</span><span class="${Math.abs(g - t) < 2 ? 'ok' : 'bad'}">target ${f(t)}</span></div>`).join('')}</div>` : '';
    return `<div class="row"><span class="help">Measure a garment that fits the way you want, in the same fabrics. Lay it flat with no tension. Blank fields keep the starting fit.</span></div>` +
      select('ap.calib.mode', c.mode || 'flat', 'Measured', [['flat', 'Laid flat (half width)'], ['full', 'All the way round']]) +
      select('ap.calib.base', calBase(a), 'Start from', fits) +
      opt('chest', flat ? 'Chest, flat at the underarm' : 'Chest girth') +
      opt('waist', flat ? 'Waist, flat' : 'Waist girth') +
      opt('hem', flat ? 'Hem, flat' : 'Hem girth') +
      (sleeves ? opt('biceps', flat ? 'Sleeve, flat at the biceps' : 'Biceps girth') : '') +
      opt('cfLength', 'Centre-front length incl. collar') +
      input('ap.calib.name', 'text', c.name || '', 'Name the new fit', '', 'Calibrated from garment') +
      `<div class="btnrow"><button type="button" class="linkbtn" data-act="calibrate">Create calibrated fit</button></div>${report}`;
  }

  function render(el, p) {
    const focusKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.key : null;
    const scroll = el.scrollTop;
    const secs = BD.schema.SECTIONS.filter((s) => shown(s, p));
    const ordered = secs.filter((s) => !s.last).concat(secs.filter((s) => s.last));
    el.innerHTML = ordered.map((sec) => {
      const inner = sec.custom === 'pockets' ? pocketsHTML(p)
        : sec.custom === 'profile' ? profileHTML(p)
          : sec.custom === 'layers' ? layersHTML(p)
            : sec.custom === 'fabrics' ? fabricsHTML(p)
              : sec.custom === 'blocks' ? blocksHTML(p)
              : sec.custom === 'fitEditor' ? fitEditorHTML(p)
                : sec.custom === 'calibrate' ? calibrateHTML(p)
          : sec.fields.filter((fd) => shown(fd, p)).map((fd) => field(fd, p)).join('');
      const isClosed = sec.title in closed ? closed[sec.title] : !!sec.collapsed;
      return `<details class="sec" data-sec="${esc(sec.title)}"${isClosed ? '' : ' open'}><summary>${esc(sec.title)}</summary><div class="fields">${inner}</div></details>`;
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
    if (t === 'numSigned') { const v = parseFloat(s); return isFinite(v) ? v : null; }
    if (t === 'pct01') { const v = parseFloat(s); return isFinite(v) && v >= 0 && v <= 100 ? v / 100 : null; }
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
        if (key === 'ap.template') { if (v) { BD.apparel.applyTemplate(p.ap, v); } h.changed(true); return; }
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
      } else if (act === 'addLayer' || act === 'delLayer') {
        const F = BD.apparel.fabrics, g = b.dataset.g;
        p.ap.panels = p.ap.panels || {};
        const stack = JSON.parse(JSON.stringify(F.stack(p.ap, g)));
        if (act === 'addLayer') stack.push({ fabric: p.ap.mainFabric, attach: 'flat' });
        else stack.splice(+b.dataset.i, 1);
        p.ap.panels[g] = stack;
      } else if (act === 'addFabric' || act === 'delFabric') {
        const F = BD.apparel.fabrics;
        p.ap.fabricLibrary = JSON.parse(JSON.stringify(F.list(p.ap)));
        if (act === 'addFabric') p.ap.fabricLibrary.push({ id: 'f' + Date.now().toString(36), name: 'New fabric', kind: 'knit', stretchH: 40, stretchV: 30, thickness: 0.5, permeability: 'med', width: 1500 });
        else p.ap.fabricLibrary.splice(+b.dataset.i, 1);
      } else if (act === 'saveFabrics') { h.fabrics.saveDefault(p.ap.fabricLibrary); return; }
      else if (act === 'addBlock') { p.ap.blocks = (p.ap.blocks || []).concat([{ piece: 'front', depth: 160, curve: 0, fabric: p.ap.mainFabric }]); }
      else if (act === 'delBlock') { p.ap.blocks.splice(+b.dataset.i, 1); }
      else if (act === 'customiseFit') {
        const src = JSON.parse(JSON.stringify(BD.apparel.fit.preset(p.ap)));
        const copy = Object.assign(src, { id: 'fit' + Date.now().toString(36), name: src.name.replace(/ \(edited\)$/, '') + ' (edited)', baseId: src.baseId || p.ap.fit });
        delete copy.calibrated;
        p.ap.customFits = (p.ap.customFits || []).concat([copy]);
        p.ap.fit = copy.id;
      } else if (act === 'deleteFit') {
        const c = p.ap.customFits[+b.dataset.i];
        if (!confirm(`Delete the fit “${c.name}”?`)) return;
        p.ap.customFits.splice(+b.dataset.i, 1);
        p.ap.fit = BD.apparel.fit.PRESETS[c.baseId] ? c.baseId : 'race';
      } else if (act === 'saveFits') { h.fits.saveDefault(p.ap.customFits || []); return; }
      else if (act === 'calibrate') {
        const prev = lastCalibrated(p.ap);
        const res = BD.apparel.calibrate.run(p, Object.assign({}, p.ap.calib, { base: calBase(p.ap), replaceId: prev ? prev.id : '' }));
        if (res.error) { alert(res.error); return; }
        p.ap.calibReport = { fit: res.fit.id, rows: res.report };
      }
      else if (act === 'updateProfile') h.profiles.update();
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
