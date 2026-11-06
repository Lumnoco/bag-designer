// Design form: rendered from BD.schema, edits written back to BD.state.
// Field keys are dotted paths into the state (e.g. "ap.profile.m.chest").
// The step rail lists the family's schema groups; the sidebar shows the open
// step's sections. Sections placed elsewhere render into a sheet, the Make
// panel or the Fabric layout tab. The piece inspector renders beside the canvas.
window.BD = window.BD || {};

BD.ui = (function () {
  const U = BD.units;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const closed = {}, activeGroup = {};   // activeGroup: open step per design (or family)
  let unitNow = 'in';   // unit suffix for length fields; set at the start of each render

  const val = (fn, p) => typeof fn === 'function' ? fn(p) : fn;
  const cat = (p) => p.category || 'bags';
  const shown = (x, p) => (!x.cat || x.cat === cat(p)) && (!x.show || x.show(p));
  const placed = (place, p) => BD.schema.SECTIONS.filter((s) => (s.place || '') === place && shown(s, p));
  const LEN = new Set(['len', 'lenSigned', 'lenOpt']);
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

  // Length fields carry the unit as a suffix inside the box; `unit` adds one to other fields.
  // Phones get the number pad only where it has every key the field takes: it has
  // no "/" for inch fractions, and the iPhone's has no minus sign.
  function box(key, type, value, attrs, unit) {
    const u = unit || (LEN.has(type) ? unitNow : '');
    const pad = !/Signed$/.test(type) && !(LEN.has(type) && unitNow !== 'mm');
    const el = `<input type="text"${attrs} data-key="${key}" data-type="${type}" value="${esc(value)}"${pad ? ' inputmode="decimal"' : ''} autocomplete="off" spellcheck="false">`;
    return u ? `<span class="inp">${el}<span class="unit" aria-hidden="true">${esc(u)}</span></span>` : el;
  }
  function input(key, type, value, label, extra, placeholder, unit) {
    return `<div class="row"><label for="${idOf(key)}">${esc(label)}</label>` +
      box(key, type, value, ` id="${idOf(key)}"${placeholder ? ` placeholder="${esc(placeholder)}"` : ''}`, unit) + `</div>${extra || ''}`;
  }

  // A choice shown as chips (radio buttons); options are [value, label, chip label].
  function chips(key, value, label, options, num) {
    const opts = options.map(([v, l, short]) => `<label class="chip-opt" title="${esc(l)}"><input type="radio" name="${idOf(key)}" data-key="${key}" data-type="${num ? 'selnum' : 'sel'}" value="${esc(v)}"${String(v) === String(value) ? ' checked' : ''}><span>${esc(short || l)}</span></label>`).join('');
    return `<div class="row choice" role="radiogroup" aria-label="${esc(label)}"><span class="lab">${esc(label)}</span><div class="opts">${opts}</div></div>`;
  }

  // Options are [value, label]; a fourth item puts the option in that group (consecutive ones share it).
  function select(key, value, label, options, num) {
    const opts = options.map(([v, l, , g], i) => (g && (i === 0 || options[i - 1][3] !== g) ? `<optgroup label="${esc(g)}">` : '') +
      `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(l)}</option>` +
      (g && (i === options.length - 1 || options[i + 1][3] !== g) ? '</optgroup>' : '')).join('');
    return `<div class="row"><label for="${idOf(key)}">${esc(label)}</label><select id="${idOf(key)}" data-key="${key}" data-type="${num ? 'selnum' : 'sel'}">${opts}</select></div>`;
  }

  // A field and its help text; the help shows while the field has focus.
  function field(fd, p) {
    const label = val(fd.label, p);
    const helpText = val(fd.help, p);
    const help = helpText ? `<span class="help">${esc(helpText)}</span>` : '';
    const v = getVal(p, fd.key);
    let html = '';
    switch (fd.type) {
      case 'len': case 'lenSigned': html = input(fd.key, fd.type, lenVal(v, p), label, '', '', fd.unit); break;
      case 'num': case 'int': html = input(fd.key, fd.type, v, label, '', '', fd.unit); break;
      case 'select': html = fd.chips ? chips(fd.key, v, label, val(fd.options, p), fd.num) : select(fd.key, v, label, val(fd.options, p), fd.num); break;
      case 'bool':
        html = `<div class="row check"><label for="${idOf(fd.key)}">${esc(label)}</label><input type="checkbox" id="${idOf(fd.key)}" data-key="${fd.key}" data-type="bool"${v ? ' checked' : ''}></div>`;
    }
    if (help && !fd.chips) html = html.replace('<label ', `<label title="${esc(helpText)}" `);
    return html ? `<div class="fld${help ? ' has-help' : ''}">${html}${help}</div>` : '';
  }

  function pocketsHTML(p) {
    const items = (p.pockets || []).map((pk, i) => `<div class="pocket">
      <div class="head"><span>Pocket ${i + 1}</span><button type="button" class="linkbtn del" data-act="delPocket" data-i="${i}">Remove</button></div>
      ${select(`pockets.${i}.type`, pk.type, 'Type', [['slip', 'Slip / patch'], ['zip', 'Zippered patch']])}
      ${select(`pockets.${i}.panel`, pk.panel, 'On panel', [['front', 'Front'], ['back', 'Back']])}
      ${select(`pockets.${i}.fabric`, BD.bagFabrics.pocketRole(pk), 'Fabric', BD.bagFabrics.choices(BD.bagFabrics.POCKET_ROLES))}
      ${input(`pockets.${i}.w`, 'len', lenVal(pk.w, p), 'Width')}
      ${input(`pockets.${i}.h`, 'len', lenVal(pk.h, p), 'Height')}
      ${input(`pockets.${i}.offset`, 'len', lenVal(pk.offset, p), 'Down from top')}
    </div>`).join('');
    return items + '<button type="button" class="linkbtn" data-act="addPocket">+ Add pocket</button>';
  }

  // Which bag pieces are cut from contrast (pockets choose in their own editor).
  function pieceFabricsHTML(p) {
    const BF = BD.bagFabrics;
    return BF.pieces(p).map((pc) => select(`pieceFabrics.${pc.id}`, pc.role, pc.name, BF.choices(BF.PIECE_ROLES))).join('') +
      '<p class="note">Pockets pick their fabric under Hardware &amp; pockets.</p>';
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
      ? input('ap.turnOfCloth', 'len', lenVal(a.turnOfCloth, p), 'Turn of cloth (bagged layers)') : '');
  }

  // Colour-block splits (apparel).
  function blocksHTML(p) {
    const F = BD.apparel.fabrics, a = p.ap;
    const fabOpts = F.list(a).map((fb) => [fb.id, fb.name]);
    const pieces = [['front', 'Front'], ['back', 'Back']].concat(a.garment === 'vest' ? [] : [['sleeve', 'Sleeves']]);
    const items = (a.blocks || []).map((bk, i) => `<div class="pocket">
      <div class="head"><span>Block ${i + 1}</span><button type="button" class="linkbtn del" data-act="delBlock" data-i="${i}">Remove</button></div>
      ${select(`ap.blocks.${i}.piece`, bk.piece, 'Split', pieces)}
      ${input(`ap.blocks.${i}.depth`, 'len', lenVal(bk.depth, p), 'Line below top')}
      ${input(`ap.blocks.${i}.curve`, 'lenSigned', lenVal(bk.curve || 0, p), 'Curve (dip at centre)')}
      ${select(`ap.blocks.${i}.fabric`, bk.fabric, 'Upper section fabric', fabOpts)}
    </div>`).join('');
    return items + '<button type="button" class="linkbtn" data-act="addBlock">+ Add colour block</button>' +
      '<p class="note">Splits the piece with a horizontal style line; the upper section is cut from its own fabric.</p>';
  }

  // Library items are shared, so their editors say which designs a change reaches.
  // kind is 'person', 'fabrics' or 'fits' (as in BD.store.usage).
  function usedBy(kind, id) {
    const users = BD.store.usage(kind, id), n = users.length;
    if (!n) return 'Not used by any design yet.';
    return `Used by ${n === 1 ? '1 design' : n + ' designs'}: ${users.map((e) => e.name).join(', ')}.`;
  }
  function sharedNote(kind, id) {
    const n = BD.store.usage(kind, id).length;
    return `<p class="note shared">${esc(usedBy(kind, id))}${n ? ` Changes here apply to ${n === 1 ? 'it' : 'all of them'}.` : ''}</p>`;
  }

  // Fabric cards for the Library: `k` is the list's key path ('ap.fabricLibrary' in a design).
  function fabricCards(list, k, p) {
    const F = BD.apparel.fabrics;
    return list.map((fb, i) => {
      const used = BD.store.usage('fabrics', fb.id).length;
      return `<div class="pocket">
      <div class="head"><span>${esc(fb.name)}</span>${list.length > 1 && !used ? `<button type="button" class="linkbtn del" data-act="delFabric" data-id="${esc(fb.id)}">Remove</button>` : ''}</div>
      ${input(`${k}.${i}.name`, 'text', fb.name, 'Name')}
      ${select(`${k}.${i}.kind`, fb.kind, 'Kind', F.KINDS)}
      ${input(`${k}.${i}.width`, 'len', lenVal(fb.width, p), 'Width')}
      ${input(`${k}.${i}.stretchH`, 'num', fb.stretchH, 'Stretch across', '', '', '%')}
      ${input(`${k}.${i}.stretchV`, 'num', fb.stretchV, 'Stretch lengthwise', '', '', '%')}
      ${input(`${k}.${i}.thickness`, 'num', fb.thickness, 'Thickness / loft', '', '', 'mm')}
      ${select(`${k}.${i}.permeability`, fb.permeability || 'med', 'Air permeability', [['low', 'Low (windproof)'], ['med', 'Medium'], ['high', 'High (venting)']])}
      <span class="help">${esc(usedBy('fabrics', fb.id))}</span>
    </div>`;
    }).join('');
  }
  const FABRIC_NOTE = '<p class="note">Stretch = % elongation under a comfortable pull; it and loft shape cycling tops (wovens and non-stretch fabrics always get positive ease). Bags use the name and width.</p>';

  // The Library's fabrics, from a design's sheet. Edits change every design using the fabric.
  function fabricsHTML(p) {
    return '<p class="note shared">These are the Library fabrics, shared by every design. Editing one changes every design that uses it.</p>' +
      fabricCards(BD.apparel.fabrics.list(p.ap), 'ap.fabricLibrary', p) +
      `<div class="btnrow"><button type="button" class="linkbtn" data-act="addFabric">+ Add fabric</button></div>` + FABRIC_NOTE;
  }

  // A person's measurements: `k` is the person's key path ('ap.profile' in a design).
  function personHTML(prof, k, p) {
    const M = BD.apparel.measure;
    const resolved = M.resolve(prof);
    const rows = M.fields(prof.block).map(([key, label, req, help, , kind]) => {
      const raw = prof.m[key];
      const auto = !req && !(raw > 0);
      if (kind === 'deg') return input(`${k}.m.${key}`, 'numOpt', auto ? '' : raw, label, '', auto ? `auto ${resolved[key].toFixed(0)}` : '');
      return input(`${k}.m.${key}`, req ? 'len' : 'lenOpt', auto ? '' : lenVal(raw, p), label, '', auto ? 'auto ' + lenVal(resolved[key], p) : '');
    }).join('');
    return input(`${k}.name`, 'text', prof.name || '', 'Name') +
      select(`${k}.block`, prof.block, 'Body block', [['mens', "Men's"], ['womens', "Women's"]]) +
      rows + '<p class="note">Body measurements, no ease. Leave optional fields blank to derive them.</p>';
  }

  // Body (apparel): the design points at a person in the Library.
  const KEY_MEASURES = [['chest', 'Chest'], ['waist', 'Waist'], ['hip', 'Hem girth'], ['backLength', 'Back length'], ['shoulder', 'Shoulder']];
  function profileHTML(p) {
    const prof = p.ap.profile, r = BD.apparel.measure.resolve(prof);
    const f = (mm) => U.fmt(mm, p.units, { denom: p.denom });
    const people = BD.store.lib.people.map((x) => [x.id, x.name]).concat([['__new', 'New person…']]);
    const keys = KEY_MEASURES.map(([key, label]) => (key === 'chest' && prof.block === 'womens' ? ['bust', 'Bust'] : [key, label]));
    return select('ap.profileId', p.ap.profileId, 'Person', people) +
      `<dl class="specs mini">${keys.map(([key, label]) => `<dt>${label}</dt><dd>${esc(f(r[key]))}</dd>`).join('')}</dl>` +
      `<p class="note">${prof.block === 'womens' ? "Women's" : "Men's"} block. Measurements live in the Library under People.</p>`;
  }
  // The open design's person, from the Measurements sheet.
  function personSheetHTML(p) { return sharedNote('person', p.ap.profileId) + personHTML(p.ap.profile, 'ap.profile', p); }

  // Fit preset editor (apparel): built-in presets are copied before editing.
  const FIT_ZONES = [['chest', 'Chest'], ['waist', 'Waist'], ['hip', 'Hem / hip'], ['biceps', 'Biceps'], ['wrist', 'Wrist']];
  // A custom fit's fields: `k` is the fit's key path ('ap.customFits.2' in a design).
  function fitFields(c, k, p) {
    const cell = (key, type, v, ph, unit) => box(key, type, v, ph ? ` aria-label="${esc(ph)}"` : '', unit);
    const grid = `<div class="grid3"><span></span><span class="gh">Knit ease</span><span class="gh">Woven ease</span>` +
      FIT_ZONES.map(([z, label]) => `<label>${label}</label>${cell(`${k}.ease.${z}`, 'numSigned', +(+c.ease[z]).toFixed(2), label + ' knit ease', '%')}${cell(`${k}.woven.${z}`, 'lenSigned', lenVal(c.woven[z], p), label + ' woven ease')}`).join('') + '</div>';
    return input(`${k}.name`, 'text', c.name, 'Name') + grid +
      `<p class="note">Knit ease is % of body girth at ${BD.apparel.fit.REF_STRETCH}% fabric stretch (negative = smaller than the body); wovens and non-stretch panels use the woven column.</p>` +
      input(`${k}.layering`, 'len', lenVal(c.layering || 0, p), 'Layering allowance') +
      input(`${k}.length`, 'numSigned', c.length, 'Knit length change', '', '', '%') +
      input(`${k}.armhole`, 'lenSigned', lenVal(c.armhole, p), 'Armhole depth adjust') +
      input(`${k}.shoulder`, 'lenSigned', lenVal(c.shoulder, p), 'Shoulder width adjust') +
      input(`${k}.capEase`, 'lenSigned', lenVal(c.capEase, p), 'Sleeve cap ease') +
      input(`${k}.posture`, 'pct01', Math.round(c.posture * 100), 'Default posture (0–100)');
  }
  // A built-in fit, read-only.
  function fitView(c, p) {
    const f = (mm) => U.fmt(mm, p.units, { denom: p.denom });
    return `<div class="grid3 ro"><span></span><span class="gh">Knit ease</span><span class="gh">Woven ease</span>` +
      FIT_ZONES.map(([z, label]) => `<span>${label}</span><span>${+(+c.ease[z]).toFixed(1)}%</span><span>${esc(f(c.woven[z]))}</span>`).join('') + '</div>' +
      `<dl class="specs mini"><dt>Layering</dt><dd>${esc(f(c.layering || 0))}</dd><dt>Knit length</dt><dd>${c.length}%</dd><dt>Armhole</dt><dd>${esc(f(c.armhole))}</dd>` +
      `<dt>Shoulder</dt><dd>${esc(f(c.shoulder))}</dd><dt>Cap ease</dt><dd>${esc(f(c.capEase))}</dd><dt>Posture</dt><dd>${Math.round(c.posture * 100)}</dd></dl>`;
  }
  function fitEditorHTML(p) {
    const a = p.ap, list = a.customFits || [];
    const i = list.findIndex((c) => c.id === a.fit);
    if (i < 0) {
      return `<p class="note">${esc(BD.apparel.fit.preset(a).name)} is a built-in preset. Make a copy to change its ease, armhole, shoulders, cap ease or posture.</p>` +
        `<div class="btnrow"><button type="button" class="linkbtn" data-act="customiseFit">Make an editable copy</button></div>`;
    }
    return sharedNote('fits', list[i].id) + fitFields(list[i], `ap.customFits.${i}`, p) +
      `<div class="btnrow"><button type="button" class="linkbtn" data-act="customiseFit">Duplicate</button><button type="button" class="linkbtn del" data-act="deleteFit" data-i="${i}">Delete this fit</button></div>`;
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
    const opt = (key, label, ph) => input(`ap.calib.${key}`, 'lenOpt', c[key] > 0 ? lenVal(c[key], p) : '', label, '', ph || 'not measured');
    const fits = Object.entries(BD.apparel.fit.PRESETS).map(([id, v]) => [id, v.name]).concat((a.customFits || []).map((f) => [f.id, f.name]));
    const rep = a.calibReport;
    const f = (mm) => U.fmt(mm, p.units, { denom: p.denom });
    const report = rep && rep.rows ? `<div class="calrep">${rep.rows.map(([l, t, g]) => `<div><span>${esc(l)}</span><span>${f(g)}</span><span class="${Math.abs(g - t) < 2 ? 'ok' : 'bad'}">target ${f(t)}</span></div>`).join('')}</div>` : '';
    return `<p class="note">Measure a garment that fits the way you want, in the same fabrics. Lay it flat with no tension. Blank fields keep the starting fit.</p>` +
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

  const CUSTOM = { pockets: pocketsHTML, pieceFabrics: pieceFabricsHTML, profile: profileHTML, person: personSheetHTML, layers: layersHTML, fabrics: fabricsHTML, blocks: blocksHTML, fitEditor: fitEditorHTML, calibrate: calibrateHTML };
  const inner = (sec, p) => (sec.custom ? CUSTOM[sec.custom](p) : sec.fields.filter((fd) => shown(fd, p)).map((fd) => field(fd, p)).join(''));

  // Collapsed-header summaries: the section's own, else its select values and ticked boxes.
  const CUSTOM_SUMMARY = {
    profile: (p, f) => `${p.ap.profile.name}, ${f(BD.apparel.measure.resolve(p.ap.profile).chest)} chest`,
    layers: (p) => {
      const a = p.ap, n = Object.values(a.panels || {}).filter((s) => s && s.length).length;
      return n ? `${n} panel${n > 1 ? 's' : ''} customised` : 'All ' + BD.apparel.fabrics.get(a, a.mainFabric).name;
    }
  };
  function summaryOf(sec, p) {
    const f = (mm) => U.fmt(mm, p.units, { denom: p.denom });
    if (sec.summary) return sec.summary(p, f);
    if (sec.custom) return CUSTOM_SUMMARY[sec.custom] ? CUSTOM_SUMMARY[sec.custom](p, f) : '';
    return sec.fields.filter((fd) => shown(fd, p)).map((fd) => {
      const v = getVal(p, fd.key);
      if (fd.type === 'bool') return v ? val(fd.label, p) : '';
      if (fd.type !== 'select' || v === '') return '';
      const o = val(fd.options, p).find(([k]) => String(k) === String(v));
      return o ? o[1].replace(/ \(.*\)$/, '') : '';
    }).filter(Boolean).slice(0, 3).join(', ');
  }

  // Re-render a container, keeping its scroll position and the focused field or step.
  // A text field keeps what's typed in it and the caret: a change to the field
  // before re-renders the form just after Tab or a click moves into this one,
  // and a fresh box would put the caret before its old value (KEV-397).
  function paint(el, html) {
    const a = document.activeElement;
    const mine = a && el.contains(a) && a.dataset ? a : null;
    const sel = mine && mine.dataset.key ? `[data-key="${mine.dataset.key}"]${mine.type === 'radio' ? ':checked' : ''}`
      : mine && mine.dataset.group ? `[data-group="${mine.dataset.group}"]` : mine && mine.dataset.jump ? `[data-jump="${mine.dataset.jump}"]` : null;
    const text = mine && mine.type === 'text' ? { v: mine.value, typed: mine.value !== mine.defaultValue, s: mine.selectionStart, e: mine.selectionEnd, d: mine.selectionDirection, bad: mine.classList.contains('bad') } : null;
    const scroll = el.scrollTop;
    el.innerHTML = html;
    el.scrollTop = scroll;
    if (sel) {
      const again = el.querySelector(sel);
      if (!again) return;
      again.focus();
      if (text && again.type === 'text') {
        // Only text the user typed is kept; a value the app changed itself shows.
        if (text.typed && again.value !== text.v) {
          again.value = text.v;
          // An unreadable entry gets its message back (and nothing is saved).
          if (text.bad) again.dispatchEvent(new Event('input', { bubbles: true }));
        }
        try { again.setSelectionRange(text.s, text.e, text.d || 'none'); } catch (e) { /* not a text box */ }
      }
    }
  }

  // The family's steps that have something to show, in order, and the open one.
  function steps(p) {
    const secs = placed('', p).concat(placed('sheet', p));
    return BD.schema.GROUPS[cat(p)].map(([id, label, title]) => ({ id, label, title: title || label, secs: secs.filter((s) => val(s.group, p) === id) }))
      .filter((s) => s.secs.some((x) => !x.place));
  }
  const stepKey = (p) => BD.store.current || cat(p);
  const openStep = (list, p) => list.find((s) => s.id === activeGroup[stepKey(p)]) || list[0];
  // A step's values: its sections' summaries.
  const stepSummary = (s, p) => s.secs.filter((x) => !x.place).map((x) => summaryOf(x, p)).filter(Boolean).join(' · ');

  // Step rail: every step with its values (the open one shows them in the sidebar), then Make.
  function renderRail(el, p) {
    const list = steps(p), on = openStep(list, p);
    const items = list.map((s, i) => {
      const sum = stepSummary(s, p), here = s === on;
      return `<button type="button" class="step${here ? ' on' : ''}" data-group="${s.id}"${here ? ' aria-current="step"' : ''} title="${esc(s.title + (sum ? ': ' + sum : ''))}">` +
        `<i aria-hidden="true">${i + 1}</i><b>${esc(s.label)}</b>${here || !sum ? '' : `<span class="sv">${esc(sum)}</span>`}</button>`;
    }).join('');
    paint(el, items + '<span class="sep" aria-hidden="true"></span><button type="button" class="step mk" data-make title="Pattern PDF, spec sheet and projector"><i aria-hidden="true">↗</i><b>Make</b><span class="sv">PDF, spec sheet, projector</span></button>');
  }

  // Sidebar: the open step's sections (folding when there are several), sheet links, then Next.
  function render(el, p) {
    unitNow = p.units;
    const list = steps(p), s = openStep(list, p), i = list.indexOf(s);
    const body = s.secs.filter((x) => !x.place);
    const secs = body.length === 1 ? `<div class="fields solo">${inner(body[0], p)}</div>` : body.map((sec) => {
      const key = cat(p) + ':' + sec.title;
      const isClosed = key in closed ? closed[key] : !!sec.collapsed;
      return `<details class="sec" data-sec="${esc(key)}"${isClosed ? '' : ' open'}><summary><span class="st">${esc(sec.title)}</span><span class="sum">${esc(summaryOf(sec, p))}</span></summary><div class="fields">${inner(sec, p)}</div></details>`;
    }).join('');
    const links = s.secs.filter((x) => x.place === 'sheet').map((x) => `<button type="button" class="linkbtn" data-sheet="${esc(x.title)}">${esc(x.link || x.title)}…</button>`).join('');
    const next = list[i + 1];
    const nav = next ? `<button type="button" class="btn sm" data-group="${next.id}">Next: ${esc(next.label)} →</button>`
      : '<button type="button" class="btn sm primary" data-make>Next: Make →</button>';
    paint(el, `<header class="stephead"><span>Step ${i + 1} of ${list.length}</span><h2 tabindex="-1">${esc(s.title)}</h2></header>` +
      `${secs}${links ? `<div class="sheetlinks">${links}</div>` : ''}<div class="stepnav">${nav}</div>`);
  }

  // Open a step without a click on the rail (the piece inspector's links).
  function showStep(p, id) { activeGroup[stepKey(p)] = id; }

  // Piece inspector: info from BD.inspect.facts; shapers = the fields that
  // shape the piece (BD.inspect.fields entries), or null while they're worked out.
  const short = (label) => label.replace(/ \([^)]*\)$/, '');
  function inspector(el, info, shapers, p) {
    const f = (mm) => U.fmt(mm, p.units, { denom: p.denom });
    const nw = (t) => `<span class="nw">${esc(t)}</span>`;
    const size = (w, h) => `${nw(f(w))} × ${nw(f(h))}`;
    // Allowances that print the same at this precision read as one.
    const sas = [];
    info.sa.forEach((x) => {
      const t = x.mm > 0 ? f(x.mm) : 'None', same = sas.find((y) => y.t === t);
      if (!same) sas.push({ t, where: x.where });
      else if (same.where) same.where += ', ' + x.where;
    });
    if (sas.length === 1) sas[0].where = 'all round';
    else if (sas[0].t === 'None') sas[0].where = 'most edges';
    const sa = sas.map((x) => `<span>${esc(x.t)}${x.where ? (x.t === 'None' ? (x.where === 'most edges' ? ' on ' : ' at ') : ' ') + esc(x.where) : ''}</span>`).join('');
    const rows = [['Cut', esc(`${info.cut} · ${info.fabric}`)], ['Cut size', size(info.cutW, info.cutH)],
      ['Finished', size(info.finW, info.finH) + (info.rect ? '' : ' · shaped')], ['Grain', esc(info.grain)]];
    if (info.curves) rows.push(['Curves', esc(`${info.curves.count} handles, ${info.curves.edited ? info.curves.edited + ' edited' : 'none edited'}`)]);
    if (info.bagEdits) {
      const sign = (v) => (v > 0 ? '+' : '−') + f(Math.abs(v));
      rows.push(['Handles', info.bagEdits.list.length
        ? info.bagEdits.list.map((e) => `<span>${esc(`${e.label} ${sign(e.dy)} (now ${f(e.value)})`)}</span>`).join('')
        : esc(`${info.bagEdits.count} to drag, none edited`)]);
    }
    const facts = rows.map(([k, v]) => `<dt>${k}</dt><dd><span>${v}</span></dd>`).join('') + `<dt>Seam allowance</dt><dd>${sa}</dd>`;
    let by;
    if (!shapers) by = '<p class="note in-wait">Checking which settings shape this piece…</p>';
    else if (!shapers.length) by = '<p class="note">No design setting changes this piece.</p>';
    else {
      // Labels lose their hints in brackets unless that would make two read the same.
      const n = {};
      shapers.forEach((fd) => { n[short(fd.label)] = (n[short(fd.label)] || 0) + 1; });
      const name = (fd) => (n[short(fd.label)] > 1 ? fd.label : short(fd.label));
      by = steps(p).map((s, i) => {
        const mine = shapers.filter((fd) => fd.step === s.id);
        return mine.length ? `<div class="in-step"><button type="button" class="in-stepname" data-group="${s.id}" title="Open the ${esc(s.title)} step"><i aria-hidden="true">${i + 1}</i>${esc(s.label)}</button>` +
          `<p class="in-fields">${mine.map((fd) => `<button type="button" class="linkbtn" data-jump="${esc(fd.key)}" title="${esc(fd.label)}">${esc(name(fd))}</button>`).join('')}</p></div>` : '';
      }).join('');
    }
    paint(el, `<header class="in-head"><div><span>Piece</span><h2 tabindex="-1">${esc(info.name)}</h2></div>` +
      '<button type="button" class="btn ghost sm" data-iclose aria-label="Close piece details" title="Close (Esc)">×</button></header>' +
      `<dl class="in-facts">${facts}</dl>${info.note ? `<p class="note">${esc(info.note)}</p>` : ''}` +
      `<h3 class="in-sub">Shaped by</h3><div class="in-by">${by}</div>`);
  }

  // Fields of every section placed at `place` ('make', 'layout'), without headers.
  function renderPlace(el, place, p) {
    unitNow = p.units;
    paint(el, placed(place, p).map((sec) => inner(sec, p)).join(''));
  }

  // A sheet section into el; false when that section no longer applies.
  function renderSheet(el, title, p) {
    unitNow = p.units;
    const sec = placed('sheet', p).find((s) => s.title === title);
    if (sec) paint(el, inner(sec, p));
    return !!sec;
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

  // Message under a field that can't be read; cleared once it parses.
  function flag(t, bad, p) {
    t.classList.toggle('bad', bad);
    if (bad) t.setAttribute('aria-invalid', 'true'); else t.removeAttribute('aria-invalid');
    const row = t.closest('.row');
    if (!row) return;
    let msg = row.nextElementSibling && row.nextElementSibling.classList.contains('err') ? row.nextElementSibling : null;
    if (!bad) { if (msg) msg.remove(); return; }
    if (!msg) {
      msg = document.createElement('div');
      msg.className = 'err';
      msg.id = t.id + '-err';
      row.after(msg);
      t.setAttribute('aria-describedby', msg.id);
    }
    const ty = t.dataset.type;
    msg.textContent = LEN.has(ty) ? `Enter a length like ${p.units === 'mm' ? '12 or 1/2in' : '1/2 or 12mm'}${ty === 'lenSigned' ? ' (negative is fine)' : ''}${ty === 'lenOpt' ? ', or leave it blank' : ''}.`
      : ty === 'int' ? 'Enter a whole number from 0 to 20.' : ty === 'pct01' ? 'Enter a number from 0 to 100.'
        : ty === 'numSigned' ? 'Enter a number.' : 'Enter a number, 0 or more' + (ty === 'numOpt' ? ', or leave it blank.' : '.');
  }

  // Typing and choosing in fields with data-key: h = { get, changed(rerender), style, person }.
  // style and person are only needed for a design's form.
  function bindFields(el, h) {
    el.addEventListener('input', (e) => {
      const t = e.target;
      if (t.type !== 'text') return;
      const v = parseVal(t.dataset.type, t.value, h.get());
      flag(t, v == null, h.get());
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
        if (key === 'ap.profileId') { h.person(v); return; }
        if (key === 'ap.template') { if (v) { BD.apparel.applyTemplate(p.ap, v); } h.changed(true); return; }
        const prof = /\.block$/.test(key) ? getVal(p, key.slice(0, -6)) : null;
        if (prof && prof.m) {
          // A person's body block: keep numbers the user entered; values still
          // at the old block's defaults switch to the new block's defaults.
          const D = BD.apparel.measure.DEFAULTS;
          const old = D[prof.block] || {}, next = D[v];
          const m = Object.assign({}, next);
          for (const k of Object.keys(prof.m)) if (prof.m[k] !== old[k]) m[k] = prof.m[k];
          prof.m = m;
        }
        setVal(p, key, v);
      }
      h.changed(true);
    });
  }

  // A design's form: fields plus its buttons, steps, sheet links and folding sections.
  // h adds sheet(title) and step() (repaint after a step change) to bindFields' handlers.
  function bind(el, h) {
    bindFields(el, h);
    el.addEventListener('click', (e) => {
      const step = e.target.closest('[data-group]');
      if (step) { activeGroup[stepKey(h.get())] = step.dataset.group; h.step(); return; }
      const sh = e.target.closest('[data-sheet]');
      if (sh) { h.sheet(sh.dataset.sheet); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const p = h.get();
      const act = b.dataset.act;
      if (act === 'addPocket' || act === 'delPocket') {
        p.pockets = p.pockets || [];
        if (act === 'addPocket') p.pockets.push({ type: 'slip', panel: 'front', w: Math.round(p.style === 'pouch' ? 120 : 180), h: Math.round(p.style === 'pouch' ? 70 : 150), offset: 25 });
        else p.pockets.splice(+b.dataset.i, 1);
      } else if (act === 'addLayer' || act === 'delLayer') {
        const F = BD.apparel.fabrics, g = b.dataset.g;
        p.ap.panels = p.ap.panels || {};
        const stack = JSON.parse(JSON.stringify(F.stack(p.ap, g)));
        if (act === 'addLayer') stack.push({ fabric: p.ap.mainFabric, attach: 'flat' });
        else stack.splice(+b.dataset.i, 1);
        p.ap.panels[g] = stack;
      } else if (act === 'addFabric') BD.store.addFabric();
      else if (act === 'delFabric') {
        const fb = BD.apparel.fabrics.list(p.ap).find((x) => x.id === b.dataset.id);
        if (!fb || !confirm(`Delete “${fb.name}” from the Library?`) || BD.store.removeItem('fabrics', fb.id).length) return;
      }
      else if (act === 'addBlock') { p.ap.blocks = (p.ap.blocks || []).concat([{ piece: 'front', depth: 160, curve: 0, fabric: p.ap.mainFabric }]); }
      else if (act === 'delBlock') { p.ap.blocks.splice(+b.dataset.i, 1); }
      else if (act === 'customiseFit') {
        const src = JSON.parse(JSON.stringify(BD.apparel.fit.preset(p.ap)));
        const copy = Object.assign(src, { id: 'fit' + Date.now().toString(36), name: src.name.replace(/ \(edited\)$/, '') + ' (edited)', baseId: src.baseId || p.ap.fit });
        delete copy.calibrated;
        p.ap.customFits.push(copy);
        p.ap.fit = copy.id;
      } else if (act === 'deleteFit') {
        const c = p.ap.customFits[+b.dataset.i];
        const others = BD.store.usage('fits', c.id).filter((x) => x.id !== BD.store.current);
        if (others.length) { alert(`“${c.name}” is also used by ${others.map((x) => x.name).join(', ')}. Switch those designs to another fit first.`); return; }
        if (!confirm(`Delete the fit “${c.name}”?`)) return;
        p.ap.customFits.splice(+b.dataset.i, 1);
        p.ap.fit = BD.apparel.fit.PRESETS[c.baseId] ? c.baseId : 'race';
      } else if (act === 'calibrate') {
        const prev = lastCalibrated(p.ap);
        const res = BD.apparel.calibrate.run(p, Object.assign({}, p.ap.calib, { base: calBase(p.ap), replaceId: prev ? prev.id : '' }));
        if (res.error) { alert(res.error); return; }
        p.ap.calibReport = { fit: res.fit.id, rows: res.report };
      }
      h.changed(true);
    });
    el.addEventListener('toggle', (e) => {
      const d = e.target;
      if (d.dataset && d.dataset.sec) closed[d.dataset.sec] = !d.open;
    }, true);
  }

  // Library editors, for the Library pages (p supplies units).
  const withUnits = (fn) => (...args) => { unitNow = args[args.length - 1].units; return fn(...args); };
  const editors = { person: withUnits(personHTML), fabrics: withUnits(fabricCards), fit: withUnits(fitFields), fitView, fabricNote: FABRIC_NOTE };

  return { render, renderRail, renderPlace, renderSheet, inspector, showStep, bind, bindFields, paint, editors, sharedNote, usedBy, getVal, setVal };
})();
