// Bring-your-own-AI hand-off (KEV-395): the no-setup path that works with any
// chat AI on any device. No DOM; the buttons and dialog are js/handoff-ui.js.
//
//   encode(file)      Promise<payload> for #/import/<payload>: "z." + base64url
//                     of deflate-raw JSON (CompressionStream), or "j." + base64url
//                     JSON where the browser has no CompressionStream
//   decode(payload)   Promise<file>; throws an Error with a plain message
//   link(payload, at) the open-in-app link (at = the page's URL)
//   extract(text)     the design in an AI's reply (a link, a ```json block or a
//                     bare { … }, even inside chat text) →
//                     { ok, kind: 'link'|'json', payload|file } or { ok: false, error }
//   read(text)        Promise of extract(), with links decoded → { ok, file, kind } | { ok: false, error }
//   primer()          Promise<text>: docs/AGENTS.md over http(s), else FALLBACK
//   prompt(primer, file) what "Design with AI" copies
//   hasMeasurements(file), withoutMeasurements(file)
//   review(file, base) { check, compare } from BD.agent, run so the open design
//                     and the Library are left as they were
//
// The design always rides after the "#", which browsers never send to a server.
window.BD = window.BD || {};

BD.handoff = (function () {
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const g = typeof globalThis !== 'undefined' ? globalThis : window;

  // ---- base64url of bytes ----
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function toB64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '') + (i + 2 < bytes.length ? B64[n & 63] : '');
    }
    return s;
  }
  function fromB64(s) {
    s = s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    if (/[^A-Za-z0-9_-]/.test(s) || s.length % 4 === 1) throw new Error('The link is damaged (it has characters a design link never has). Copy the whole link again.');
    const out = new Uint8Array(Math.floor(s.length * 3 / 4));
    let j = 0;
    for (let i = 0; i < s.length; i += 4) {
      const n = (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | ((i + 2 < s.length ? B64.indexOf(s[i + 2]) : 0) << 6) | (i + 3 < s.length ? B64.indexOf(s[i + 3]) : 0);
      out[j++] = (n >> 16) & 255;
      if (i + 2 < s.length) out[j++] = (n >> 8) & 255;
      if (i + 3 < s.length) out[j++] = n & 255;
    }
    return out;
  }
  const utf8 = (s) => new TextEncoder().encode(s);
  const unutf8 = (b) => new TextDecoder('utf-8', { fatal: true }).decode(b);

  async function pipe(bytes, Stream, mode, max) {
    const reader = new Blob([bytes]).stream().pipeThrough(new Stream(mode)).getReader(), parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length;
      // A crafted link could inflate to gigabytes; stop well before that freezes the tab.
      if (max && n > max) { reader.cancel(); throw new RangeError('too big'); }
      parts.push(value);
    }
    const out = new Uint8Array(n);
    let at = 0;
    parts.forEach((v) => { out.set(v, at); at += v.length; });
    return out;
  }
  // A design file is a few kB; these are far above any real one.
  const MAX_LINK = 200000, MAX_FILE = 2000000;

  // ---- Links ----
  async function encode(file) {
    const bytes = utf8(JSON.stringify(file));
    if (typeof g.CompressionStream === 'function') {
      try { return 'z.' + toB64(await pipe(bytes, g.CompressionStream, 'deflate-raw')); } catch (e) { /* fall through */ }
    }
    return 'j.' + toB64(bytes);
  }
  async function decode(payload) {
    const m = String(payload || '').trim().match(/^([zj])\.([A-Za-z0-9_-]*)/);
    if (!m || !m[2]) throw new Error('That isn\'t a Seam Allowance design link.');
    if (m[2].length > MAX_LINK) throw new Error('That link is far longer than any design, so it wasn\'t opened.');
    let bytes = fromB64(m[2]);
    if (m[1] === 'z') {
      if (typeof g.DecompressionStream !== 'function') throw new Error('This browser is too old to open compressed design links. Update it, or ask for the design as a JSON block instead.');
      try { bytes = await pipe(bytes, g.DecompressionStream, 'deflate-raw', MAX_FILE); } catch (e) {
        if (e instanceof RangeError) throw new Error('That link opens to far more than any design, so it wasn\'t opened.');
        throw new Error('The link is cut short or damaged, so the design can\'t be read. Copy the whole link again.');
      }
    }
    let text;
    try { text = unutf8(bytes); } catch (e) { throw new Error('The link is damaged, so the design can\'t be read. Copy the whole link again.'); }
    const r = parse(text);
    if (!r.ok) throw new Error(r.error);
    return r.file;
  }
  const link = (payload, at) => String(at || '').replace(/#.*$/, '') + '#/import/' + payload;

  // ---- Reading an AI's reply ----
  // A parsed object → a design file, or why it isn't one.
  function asFile(o) {
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, error: 'That JSON isn\'t a design (it should be one { … } object).' };
    const d = o.design && typeof o.design === 'object' ? o.design : o;
    if (!('category' in d || 'style' in d || 'ap' in d)) {
      return { ok: false, error: 'That JSON is only part of a design: it has no "style" (a bag) or "category" (a top). Ask the AI for the whole design file in one ```json block.' };
    }
    if (d.category != null && d.category !== 'bags' && d.category !== 'apparel') return { ok: false, error: `"category" is ${JSON.stringify(d.category)}; a design's category is "bags" or "apparel".` };
    return { ok: true, file: { app: 'bag-designer', version: 1, design: d } };
  }
  function parse(text) {
    let o;
    try { o = JSON.parse(text); } catch (e) {
      const open = (text.match(/[{[]/g) || []).length, shut = (text.match(/[}\]]/g) || []).length;
      return { ok: false, error: open > shut
        ? 'The JSON stops part-way (the reply was probably cut off). Ask the AI to send the whole design again, in one ```json block.'
        : `The JSON is broken (${e.message}). Ask the AI to send the whole design again, in one \`\`\`json block, with no comments.` };
    }
    return asFile(o);
  }
  // The outermost { … } spans of a text, strings respected; an unclosed one runs to the end.
  function objects(text) {
    const out = [];
    let depth = 0, start = -1, str = false, esc = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
      if (c === '"' && depth) str = true;
      else if (c === '{') { if (!depth++) start = i; }
      else if (c === '}' && depth) { if (!--depth) out.push(text.slice(start, i + 1)); }
    }
    if (depth) out.push(text.slice(start));
    return out;
  }
  function extract(text) {
    text = String(text || '');
    if (!text.trim()) return { ok: false, error: 'Paste the AI\'s reply first.' };
    // A link wins: it can't be half a design.
    const links = [...text.matchAll(/#\/import\/([zj]\.[A-Za-z0-9_-]+)/g)];
    if (links.length) return { ok: true, kind: 'link', payload: links[links.length - 1][1] };
    // Fenced blocks, then bare objects; the last one that is a design wins (replies end with the answer).
    const fences = [...text.matchAll(/```[ \t]*([A-Za-z0-9]*)[^\n]*\n([\s\S]*?)(?:```|$)/g)].map((m) => m[2]).filter((b) => /^\s*[{[]/.test(b));
    const cands = fences.length ? fences : objects(text);
    if (!cands.length) return { ok: false, error: 'There\'s no design in that text. Ask the AI to reply with the whole design file in one ```json block (or a Seam Allowance link).' };
    let first = null;
    for (let i = cands.length - 1; i >= 0; i--) {
      const r = parse(cands[i].trim());
      if (r.ok) return { ok: true, kind: 'json', file: r.file };
      if (!first) first = r;
    }
    return first;
  }
  async function read(text) {
    const x = extract(text);
    if (!x.ok || x.kind !== 'link') return x;
    try { return { ok: true, kind: 'link', file: await decode(x.payload) }; } catch (e) { return { ok: false, error: e.message }; }
  }

  // ---- What "Design with AI" copies ----
  const FALLBACK = [
    '# Seam Allowance: designing a sewing pattern with me',
    '',
    'You are helping me design a bag or cycling top in Seam Allowance, a pattern drafting app. The app does all the maths (piece sizes, seam checks, yardage); you only choose settings.',
    '',
    'Rules:',
    '- The design is the JSON file below. Every length is in millimetres (1 in = 25.4 mm), even when "units" is "in".',
    '- Change only settings that already appear in the file, and keep its shape: { "app", "version", "design": { … } }.',
    '- "style" is the bag type (pouch, tote, rolltop, sling, hippack); "carry": "backpack" on a rolltop with a rect or boxedCorners base adds shoulder straps; "construction" is how it is built. Tops have "category": "apparel" and their settings under "ap".',
    '- If something I ask for can\'t be done with these settings, say so instead of inventing new ones.',
    '- Reply with a one-line summary of what you changed, then the whole changed file in one ```json code block. No comments inside the JSON.',
    '',
    'I will paste your reply back into the app, which checks it and shows me what changed before I keep it.'
  ].join('\n');
  async function primer() {
    const proto = g.location && g.location.protocol;
    if ((proto === 'http:' || proto === 'https:') && typeof g.fetch === 'function') {
      try {
        const r = await g.fetch('docs/AGENTS.md', { cache: 'no-cache' });
        const t = r.ok ? await r.text() : '';
        if (t.trim() && !/^\s*</.test(t)) return t.trim();
      } catch (e) { /* offline or missing: the fallback */ }
    }
    return FALLBACK;
  }
  const prompt = (primerText, file) => [
    primerText,
    '',
    '---',
    '',
    file ? 'Here is my current design:' : 'I don\'t have a design yet. Start one from what I describe, as a design file in one ```json block.',
    file ? '```json\n' + JSON.stringify(file, null, 1) + '\n```' : '',
    '',
    'What I want:',
    ''
  ].filter((l, i, a) => l || a[i - 1] !== '').join('\n');

  // ---- Body measurements (tops) ----
  const hasMeasurements = (file) => {
    const d = file && (file.design || file);
    return !!(d && d.category === 'apparel' && d.ap && d.ap.profile && d.ap.profile.m && Object.keys(d.ap.profile.m).length);
  };
  // The same file with the person's measurements replaced by the standard
  // block's (the block, men's or women's, stays: it shapes the draft).
  function withoutMeasurements(file) {
    const f = clone(file), d = f.design || f;
    if (d.ap && d.ap.profile) {
      const block = d.ap.profile.block === 'womens' ? 'womens' : 'mens';
      d.ap.profile = { block, name: `Standard ${block === 'womens' ? 'women\'s' : 'men\'s'} (measurements left out)` };
      delete d.ap.profileId;
    }
    return f;
  }

  // ---- Checking a reply against the open design ----
  // BD.agent opens designs into the Library (and sets BD.state while it
  // drafts). Here that is undone afterwards: nothing joins the Library until
  // the person says Add.
  function sandbox(fn) {
    const ST = BD.store, lib = ST.lib, keep = { state: BD.state, current: ST.current };
    const n = { fabrics: lib.fabrics.length, fits: lib.fits.length, people: lib.people.length };
    const arrays = { fabrics: lib.fabrics, fits: lib.fits, people: lib.people };
    try { return fn(); } finally {
      let grew = false;
      for (const k of Object.keys(n)) { lib[k] = arrays[k]; if (lib[k].length > n[k]) { grew = true; lib[k].length = n[k]; } }
      if (grew) ST.saveLibrary();
      BD.state = keep.state; ST.current = keep.current;
    }
  }
  function review(file, base) {
    return sandbox(() => {
      const out = { check: null, compare: null };
      try { out.check = BD.agent.check(clone(file)); } catch (e) {
        out.check = { ok: false, errors: [{ field: null, problem: 'The app could not read this design: ' + (e && e.message || e), fix: 'Ask the AI to send the whole design file again.' }], warnings: [] };
      }
      const sameKind = (x) => ((x.design || x).category || 'bags');
      if (base && out.check.ok && sameKind(base) === sameKind(file)) {
        try {
          out.compare = BD.agent.compare(clone(base), clone(file), { shapers: false });
          // Which changed settings are lengths (mm), so they can show in the person's units.
          const sc = BD.agent.describe(), prop = (k) => (/^ap\./.test(k) ? sc.properties.ap.properties[k.slice(3)] : sc.properties[k]);
          (out.compare.settings || []).forEach((x) => { const pr = prop(x.key); x.mm = !!(pr && pr['x-unit'] === 'mm'); });
        } catch (e) { out.compare = null; }
      }
      return out;
    });
  }

  // What leaves the app: the design without the person's own build notes.
  function forSharing(file) {
    if (!file) return file;
    const f = clone(file), d = f.design || f;
    delete d.buildNotes;
    return f;
  }

  return { encode, decode, link, extract, read, parse, primer, prompt, FALLBACK, hasMeasurements, withoutMeasurements, forSharing, review, toB64, fromB64, MAX_LINK, MAX_FILE };
})();
