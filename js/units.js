// Unit handling. Everything is stored internally in millimetres;
// inches are a display/input concern only.
window.BD = window.BD || {};

BD.units = (function () {
  const MM_PER_IN = 25.4;

  function gcd(a, b) { return b ? gcd(b, a % b) : a; }

  // Format a length in mm for display in the given unit system.
  // opts.denom: fraction denominator for inches (8 or 16)
  // opts.suffix: append unit marker (default true)
  function fmt(mm, unit, opts) {
    opts = opts || {};
    const suffix = opts.suffix !== false;
    if (mm == null || !isFinite(mm)) return '—';
    if (unit === 'mm') {
      const v = Math.round(mm * 10) / 10;
      return (Number.isInteger(v) ? String(v) : v.toFixed(1)) + (suffix ? ' mm' : '');
    }
    return fmtIn(mm, opts.denom || 16) + (suffix ? '"' : '');
  }

  // Fractional inches, e.g. 3 5/8
  function fmtIn(mm, denom) {
    const neg = mm < 0;
    let ticks = Math.round(Math.abs(mm) / MM_PER_IN * denom);
    const whole = Math.floor(ticks / denom);
    let num = ticks - whole * denom;
    let out;
    if (num === 0) out = String(whole);
    else {
      const g = gcd(num, denom);
      const frac = (num / g) + '/' + (denom / g);
      out = whole ? whole + ' ' + frac : frac;
    }
    return (neg ? '-' : '') + out;
  }

  // Parse user input into mm. Accepts "3 5/8", "3-5/8", "3.625", "5/8",
  // with optional unit suffix (", in, mm, cm, m) which overrides the
  // current display unit. Returns NaN when unparseable.
  function parse(str, unit) {
    if (typeof str === 'number') return unit === 'mm' ? str : str * MM_PER_IN;
    let s = String(str).trim().toLowerCase();
    if (!s) return NaN;
    let u = unit;
    const m = s.match(/(mm|cm|m|in|inch|inches|"|”)\s*$/);
    if (m) {
      const tag = m[1];
      u = (tag === 'mm' || tag === 'cm' || tag === 'm') ? tag : 'in';
      s = s.slice(0, m.index).trim();
    }
    let val;
    const mixed = s.match(/^(-?\d+(?:\.\d+)?)[\s-]+(\d+)\/(\d+)$/);
    const frac = s.match(/^(-?\d+)\/(\d+)$/);
    if (mixed) val = parseFloat(mixed[1]) + (parseInt(mixed[2], 10) / parseInt(mixed[3], 10)) * (mixed[1].startsWith('-') ? -1 : 1);
    else if (frac) val = parseInt(frac[1], 10) / parseInt(frac[2], 10);
    else if (/^-?\d*\.?\d+$/.test(s)) val = parseFloat(s);
    else return NaN;
    switch (u) {
      case 'mm': return val;
      case 'cm': return val * 10;
      case 'm': return val * 1000;
      default: return val * MM_PER_IN;
    }
  }

  // Fabric yardage display: yards to 1/8 yd, or metres to 0.1 m (rounded up).
  function fmtYardage(mm, unit) {
    if (unit === 'mm') {
      const m = Math.ceil(mm / 100) / 10;
      return m.toFixed(1) + ' m';
    }
    const yd = Math.ceil(mm / (MM_PER_IN * 36) * 8) / 8;
    return fmtIn(yd * MM_PER_IN, 8) + ' yd';
  }

  // Long lengths (webbing, binding): inches + total in yards, or cm/m.
  function fmtLong(mm, unit, denom) {
    if (unit === 'mm') return mm >= 1000 ? (Math.round(mm / 10) / 100).toFixed(2) + ' m' : Math.round(mm) + ' mm';
    const inches = mm / MM_PER_IN;
    const base = fmtIn(mm, denom || 8) + '"';
    return inches >= 36 ? base + ' (' + (inches / 36).toFixed(2) + ' yd)' : base;
  }

  return { MM_PER_IN, fmt, fmtIn, parse, fmtYardage, fmtLong };
})();
