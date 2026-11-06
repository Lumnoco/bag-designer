// "Design with AI" (KEV-395): copy the primer and the open design for any chat
// AI, paste its reply back (checked, with what changed, before it's kept), and
// open-in-app links (#/import/<design>). The logic is BD.handoff (js/handoff.js).
//   BD.handoffUI.open(focus)  the sheet; focus 'link' starts at Share a link
//   BD.handoffUI.openLink(p)  what the #/import/<p> route does
window.BD = window.BD || {};

BD.handoffUI = (function () {
  const H = BD.handoff, ST = BD.store, U = BD.units;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  let dlg = null, pending = null;   // pending: { file, base } after a good check

  // The open design as a file, or null on Home / the Library.
  const current = () => (document.body.dataset.view === 'design' && ST.current && BD.state ? { app: 'bag-designer', version: 1, design: ST.exportDesign(BD.state) } : null);
  const shareable = (file) => H.forSharing(file && H.hasMeasurements(file) && !$('aiMeasure').checked ? H.withoutMeasurements(file) : file);
  const f = (mm) => U.fmt(mm, ST.settings.units, { denom: ST.settings.denom });
  const isHttp = () => /^https?:$/.test(location.protocol);

  function build() {
    dlg = document.createElement('dialog');
    dlg.id = 'aiSheet';
    dlg.className = 'sheet ai';
    dlg.setAttribute('aria-labelledby', 'aiTitle');
    dlg.innerHTML = `<div class="sheet-in">
      <header class="sheet-head"><h2 id="aiTitle">Design with AI</h2><button type="button" class="btn ghost sm" data-close>Done</button></header>
      <div class="sheet-body">
        <p class="note">Works with any chat AI (ChatGPT, Gemini, Copilot, Claude…) on a phone or a computer. No account or key here; your designs stay in this browser until you copy one.</p>
        <label class="ai-measure" id="aiMeasureRow" hidden><input type="checkbox" id="aiMeasure"> Include body measurements</label>
        <p class="note ai-warn" id="aiMeasureNote" hidden>This top is drafted from a person's body measurements. They're left out unless you tick the box: the copy then uses standard measurements.</p>
        <section class="ai-sec" aria-labelledby="aiS1">
          <h3 id="aiS1">1. Copy for your AI</h3>
          <p class="note" id="aiCopyNote"></p>
          <button type="button" class="btn primary" id="aiCopy">Copy for AI</button>
          <p class="note" id="aiCopyState" role="status"></p>
          <textarea id="aiCopyText" class="ai-text" rows="5" readonly hidden aria-label="Text to copy"></textarea>
        </section>
        <section class="ai-sec" aria-labelledby="aiS2">
          <h3 id="aiS2">2. Paste the AI's reply</h3>
          <p class="note">The whole reply is fine: the app finds the design (a link or a JSON block) inside it.</p>
          <textarea id="aiReply" class="ai-text" rows="6" placeholder="Paste the reply here" aria-label="The AI's reply"></textarea>
          <div class="btnrow"><button type="button" class="btn" id="aiCheck">Check reply</button></div>
          <div id="aiResult" role="status" aria-live="polite"></div>
        </section>
        <section class="ai-sec" id="aiLinkSec" aria-labelledby="aiS3">
          <h3 id="aiS3">Share a link</h3>
          <p class="note">A link that opens this design in Seam Allowance on any device. The design rides in the link after the #, which is never sent to a server.</p>
          <button type="button" class="btn" id="aiLink">Copy link</button>
          <p class="note" id="aiLinkState" role="status"></p>
          <textarea id="aiLinkText" class="ai-text" rows="3" readonly hidden aria-label="Link to copy"></textarea>
        </section>
      </div></div>`;
    document.body.appendChild(dlg);
    dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
    $('aiCopy').addEventListener('click', copyForAI);
    $('aiCheck').addEventListener('click', check);
    $('aiLink').addEventListener('click', copyLink);
    $('aiReply').addEventListener('input', () => { pending = null; });
  }

  // Clipboard, or the text shown selected for a manual copy where the browser refuses.
  async function copy(text, area, state, done) {
    area.hidden = true;
    try {
      await navigator.clipboard.writeText(text);
      state.textContent = done;
      return;
    } catch (e) { /* fall back below */ }
    area.value = text;
    area.hidden = false;
    area.focus(); area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    state.textContent = ok ? done : 'Your browser didn\'t allow copying. The text is selected below: copy it (long-press on a phone, Ctrl+C on a PC).';
  }

  async function copyForAI() {
    const file = shareable(current());
    $('aiCopyState').textContent = 'Copying…';
    const text = H.prompt(await H.primer(), file);
    await copy(text, $('aiCopyText'), $('aiCopyState'), 'Copied. Paste it into your AI, say what you want to change, then paste its reply below.');
  }

  async function copyLink() {
    const file = shareable(current());
    if (!file) return;
    const url = H.link(await H.encode(file), location.href);
    await copy(url, $('aiLinkText'), $('aiLinkState'), (isHttp() ? 'Link copied.' : 'Link copied. This copy of the app runs from a file, so the link opens only on this computer; the website\'s link works anywhere.') + ` (${url.length} characters)`);
  }

  // ---- Reading a reply ----
  function problemList(items, cls) {
    return `<ul class="ai-list ${cls}">${items.map((x) => `<li><b>${esc(x.problem)}</b>${x.fix ? `<br><span>${esc(x.fix)}</span>` : ''}</li>`).join('')}</ul>`;
  }
  const show = (v, mm) => (typeof v === 'number' && mm ? f(v) : typeof v === 'object' ? JSON.stringify(v) : String(v));
  const size = (s) => (s ? `${f(s.w)} × ${f(s.h)}` : '');
  function changes(c) {
    if (!c) return '';
    const rows = [];
    c.settings.forEach((x) => rows.push(`${esc(x.title)}: ${esc(show(x.from, x.mm))} → <b>${esc(show(x.to, x.mm))}</b>`));
    c.pieces.added.forEach((x) => rows.push(`New piece: <b>${esc(x.name)}</b>`));
    c.pieces.removed.forEach((x) => rows.push(`Piece removed: ${esc(x.name)}`));
    c.pieces.changed.forEach((x) => rows.push(`${esc(x.name)}: ${x.cut ? `cut ${size(x.cut.from)} → <b>${size(x.cut.to)}</b>` : x.qty ? `cut ${esc(x.qty.from)} → <b>${esc(x.qty.to)}</b>` : esc(x.outline || 'changed')}`));
    if (c.sizes && c.sizes.volumeLitres) rows.push(`Volume: ${c.sizes.volumeLitres.from} → <b>${c.sizes.volumeLitres.to} L</b>`);
    (c.yardage || []).forEach((y) => rows.push(`${esc(y.role)} fabric to buy: ${f(y.from)} → <b>${f(y.to)}</b>`));
    if ((c.notions || []).length) rows.push(`Notions: ${c.notions.map((n) => esc(n.item)).join(', ')} changed`);
    if (!rows.length) return '<p class="note">No changes from your design.</p>';
    return `<h4>What changed</h4><ul class="ai-list">${rows.map((r) => `<li>${r}</li>`).join('')}</ul>`;
  }

  async function check() {
    const out = $('aiResult');
    pending = null;
    out.innerHTML = '<p class="note">Checking…</p>';
    const r = await H.read($('aiReply').value);
    if (!r.ok) { out.innerHTML = `<p class="ai-bad">${esc(r.error)}</p>`; return; }
    // A top shared without measurements comes back with the standard block's:
    // compare it against the same stripped design, and put the person back on Add.
    const raw = current(), stripped = !!(raw && H.hasMeasurements(raw) && !H.hasMeasurements(r.file));
    const base = stripped ? H.withoutMeasurements(raw) : raw, rv = H.review(r.file, base);
    const c = rv.check, name = r.file.design.name || 'Untitled';
    if (!c.ok) {
      out.innerHTML = `<p class="ai-bad">This reply can't be used yet: ${c.errors.length === 1 ? 'one problem' : c.errors.length + ' problems'}. Nothing was changed.</p>${problemList(c.errors, 'bad')}
        <div class="btnrow"><button type="button" class="btn" id="aiProblems">Copy problems for the AI</button></div><p class="note" id="aiProblemsState" role="status"></p>`;
      $('aiProblems').addEventListener('click', () => copy('The app found problems with that design. Please fix them and send the whole design file again in one ```json block:\n' +
        c.errors.map((e) => `- ${e.problem} ${e.fix || ''}`.trim()).join('\n'), $('aiCopyText'), $('aiProblemsState'), 'Copied. Paste it into your AI.'));
      return;
    }
    pending = { file: r.file, base, person: stripped ? { profile: raw.design.ap.profile, profileId: raw.design.ap.profileId } : null };
    out.innerHTML = `<p class="ai-ok">“${esc(name)}” checks out${c.seams ? `: ${c.seams.passed} of ${c.seams.checked} seams match` : ''}.</p>
      ${base ? changes(rv.compare) : ''}
      ${c.warnings.length ? `<h4>Worth a look</h4>${problemList(c.warnings, 'warn')}` : ''}
      <div class="btnrow"><button type="button" class="btn primary" id="aiAdd">Add to my designs</button><button type="button" class="btn ghost" id="aiDiscard">Discard</button></div>
      <p class="note">Adding keeps your current design as it is and opens this one as a new design.</p>`;
    $('aiAdd').addEventListener('click', add);
    $('aiDiscard').addEventListener('click', () => { pending = null; out.innerHTML = ''; $('aiReply').value = ''; });
  }

  function add() {
    if (!pending) return;
    const d = JSON.parse(JSON.stringify(pending.file.design));
    if (pending.base && d.name && d.name === pending.base.design.name) d.name += ' (AI)';
    if (pending.person && d.ap && !H.hasMeasurements({ design: d })) {
      d.ap.profile = JSON.parse(JSON.stringify(pending.person.profile));
      if (pending.person.profileId) d.ap.profileId = pending.person.profileId;
    }
    const id = ST.importFile(d);
    pending = null;
    $('aiReply').value = ''; $('aiResult').innerHTML = '';
    dlg.close();
    location.hash = '#/design/' + id;
  }

  function open(focus) {
    if (!dlg) build();
    const file = current(), top = !!(file && H.hasMeasurements(file));
    $('aiMeasureRow').hidden = $('aiMeasureNote').hidden = !top;
    if (!top) $('aiMeasure').checked = false;
    $('aiLinkSec').hidden = !file;
    $('aiCopyNote').textContent = file ? `Copies instructions for the AI and “${file.design.name || 'this design'}”. Paste it into a chat, then say what you want.`
      : 'Copies instructions for the AI. Paste them into a chat and describe the bag or top you want. (Open a design first to have the AI change it.)';
    ['aiCopyState', 'aiLinkState'].forEach((k) => { $(k).textContent = ''; });
    $('aiCopyText').hidden = $('aiLinkText').hidden = true;
    if (!dlg.open) dlg.showModal();
    if (focus === 'link' && file) { $('aiLinkSec').scrollIntoView({ block: 'start' }); $('aiLink').focus(); }
  }

  // #/import/<payload>: never adds on its own. The link opens in the paste-back
  // box, checked, and nothing joins the Library until the person presses Add.
  function openLink(payload) {
    location.replace('#/');
    open();
    $('aiReply').value = location.href.replace(/#.*$/, '') + '#/import/' + (payload || '');
    check();
  }

  document.querySelectorAll('[data-ai]').forEach((b) => b.addEventListener('click', () => open(b.dataset.ai)));
  return { open, openLink };
})();
