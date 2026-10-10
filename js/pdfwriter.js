// Minimal vector PDF writer (no dependencies). Page coordinates are mm,
// y pointing down; converted to PDF points on output.
window.BD = window.BD || {};

BD.PDFWriter = function () {
  const K = 72 / 25.4;
  const pages = [];

  const ascii = (s) => String(s)
    .replace(/[×]/g, 'x').replace(/[—–]/g, '-').replace(/[·•]/g, '-')
    .replace(/[″”“]/g, '"').replace(/[’‘]/g, "'").replace(/\(°\)/g, '(deg)').replace(/°/g, ' deg').replace(/→/g, '->').replace(/←/g, '<-')
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  const n = (v) => (Math.round(v * 1000) / 1000).toString();

  function textWidth(s, size, bold) { return String(s).length * size * (bold ? 0.56 : 0.52); }

  function addPage(wmm, hmm) {
    const ops = [];
    const X = (x) => n(x * K), Y = (y) => n((hmm - y) * K);
    const pg = {
      w: wmm, h: hmm, ops,
      save() { ops.push('q'); return pg; },
      restore() { ops.push('Q'); return pg; },
      width(mm) { ops.push(n(mm * K) + ' w'); return pg; },
      dash(arr) { ops.push('[' + (arr || []).map((v) => n(v * K)).join(' ') + '] 0 d'); return pg; },
      stroke(r, g, b) { ops.push(`${n(r)} ${n(g)} ${n(b)} RG`); return pg; },
      fill(r, g, b) { ops.push(`${n(r)} ${n(g)} ${n(b)} rg`); return pg; },
      poly(pts, closed, mode) {
        if (!pts.length) return pg;
        ops.push(X(pts[0].x) + ' ' + Y(pts[0].y) + ' m');
        for (let i = 1; i < pts.length; i++) ops.push(X(pts[i].x) + ' ' + Y(pts[i].y) + ' l');
        ops.push(mode === 'fill' ? (closed ? 'h f' : 'f') : mode === 'both' ? 'h B' : (closed ? 'h S' : 'S'));
        return pg;
      },
      rect(x, y, w, h, mode) {
        ops.push(`${X(x)} ${Y(y + h)} ${n(w * K)} ${n(h * K)} re ${mode === 'fill' ? 'f' : mode === 'both' ? 'B' : 'S'}`);
        return pg;
      },
      clip(x, y, w, h) { ops.push(`${X(x)} ${Y(y + h)} ${n(w * K)} ${n(h * K)} re W n`); return pg; },
      // size in mm (cap-ish height); angle in degrees CCW on page
      text(x, y, s, size, o) {
        o = o || {};
        const pt = size * K;
        let dx = 0;
        const w = textWidth(s, size, o.bold);
        if (o.anchor === 'middle') dx = -w / 2; else if (o.anchor === 'end') dx = -w;
        const a = (o.angle || 0) * Math.PI / 180, c = Math.cos(a), si = Math.sin(a);
        const px = x * K + dx * K * c, py = (hmm - y) * K + dx * K * si;
        ops.push(`BT /${o.bold ? 'F2' : 'F1'} ${n(pt)} Tf ${n(c)} ${n(si)} ${n(-si)} ${n(c)} ${n(px)} ${n(py)} Tm (${ascii(s)}) Tj ET`);
        return pg;
      },
      textWidth
    };
    pages.push(pg);
    return pg;
  }

  function build() {
    const objs = [];
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    const kids = [];
    pages.forEach((pg, i) => {
      const pId = 5 + i * 2, cId = pId + 1;
      kids.push(pId + ' 0 R');
      const stream = pg.ops.join('\n');
      objs[pId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(pg.w * K)} ${n(pg.h * K)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${cId} 0 R >>`;
      objs[cId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    });
    objs[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;
    let out = '%PDF-1.4\n';
    const offsets = [];
    for (let i = 1; i < objs.length; i++) {
      offsets[i] = out.length;
      out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
    }
    const xref = out.length;
    out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
    for (let i = 1; i < objs.length; i++) out += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new Blob([out], { type: 'application/pdf' });
  }

  return { addPage, build, textWidth };
};
