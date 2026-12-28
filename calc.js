'use strict';
// The comparison, without anything from the screen, so that test.js can run it.
// lines -> tokens (words and amounts) -> which old line belongs to which new line -> what changed inside a line.
const Calc = (() => {
  // ---------- units ----------
  // [kind, [factor to the base unit, names...]...]. One-letter and mixed-case names count exactly as written (M is not m).
  const UNITS = [
    ['volume', [1, 'l', 'L', 'liter', 'litre', 'liters', 'litres'], [0.1, 'dl', 'dL'], [0.01, 'cl', 'cL'], [1e-3, 'ml', 'mL', 'milliliter', 'millilitre', 'milliliters'], [1e-6, 'µl', 'µL', 'ul', 'uL', 'microliter', 'microlitre', 'microliters'], [1e-9, 'nl', 'nL']],
    ['mass', [1e3, 'kg'], [1, 'g', 'gr', 'gram', 'grams'], [1e-3, 'mg', 'milligram'], [1e-6, 'µg', 'ug', 'mcg', 'microgram'], [1e-9, 'ng', 'nanogram'], [1e-12, 'pg']],
    ['time', [1, 's', 'sec', 'secs', 'second', 'seconds', 'seconde', 'seconden'], [60, 'min', 'mins', 'minute', 'minutes', 'minuut', 'minuten'], [3600, 'h', 'hr', 'hrs', 'hour', 'hours', 'u', 'uur', 'uren'], [86400, 'dag', 'dagen', 'day', 'days'], [604800, 'week', 'weken', 'weeks']],
    ['temp', [1, '°C', '° C', '℃', 'graden Celsius', 'graden C', 'graden', 'degrees Celsius', 'degrees C']],
    ['rcf', [1, 'x g', '× g', '* g', 'xg', '×g', '*g', 'rcf', 'g-kracht']],
    ['rpm', [1, 'rpm', 'tpm', 'toeren', 'r/min', 'rev/min']],
    ['molar', [1, 'M', 'molair', 'molar'], [1e-3, 'mM'], [1e-6, 'µM', 'uM'], [1e-9, 'nM'], [1e-12, 'pM']],
    ['substance', [1, 'mol'], [1e-3, 'mmol'], [1e-6, 'µmol', 'umol'], [1e-9, 'nmol'], [1e-12, 'pmol'], [1e-15, 'fmol']],
    ['percent', [1, '%', 'procent', 'percent']],
    ['times', [1, 'x', 'X', '×', 'keer', 'maal', 'times']],
    ['cycles', [1, 'cycli', 'cyclus', 'cycles', 'cycle']],
    ['units', [1, 'U', 'IU', 'units', 'unit', 'eenheden'], [1e-3, 'mU'], [1e3, 'kU']],
    ['length', [1, 'm', 'meter'], [0.01, 'cm'], [1e-3, 'mm'], [1e-6, 'µm', 'um'], [1e-9, 'nm']],
    ['dalton', [1, 'Da'], [1e3, 'kDa']],
    ['bases', [1, 'bp', 'nt'], [1e3, 'kb', 'kbp']],
    ['voltage', [1, 'V', 'volt'], [1e3, 'kV']], ['current', [1, 'A'], [1e-3, 'mA']], ['power', [1, 'W', 'watt']],

  ];
  const unit = new Map();
  for (const [dim, ...sizes] of UNITS) for (const [factor, ...names] of sizes) for (const n of names) unit.set(n, { dim, factor, id: names[0] });
  const quote = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/ /g, '\\s?');
  const names = [...unit.keys()].sort((a, b) => b.length - a.length);
  const END = '(?![\\p{L}\\p{N}])';
  const one = `(?:${names.map(quote).join('|')})`;
  const UNIT = new RegExp(`(\\s*-?\\s*)(${one})(?:\\s?/\\s?(${one}))?${END}`, 'uy');
  function findUnit(name) {
    const s = name.replace(/[μ]/g, 'µ').replace(/º/g, '°').replace(/\s+/g, ' ');
    const hit = unit.get(s) || unit.get(s.replace(/ /g, '')) || unit.get([...unit.keys()].find((k) => k.replace(/ /g, '') === s.replace(/ /g, '')));
    return hit || (s.length > 2 ? unit.get(s.toLowerCase()) : null);
  }
  function unitAt(text, at) {
    for (const s of [text, text.toLowerCase()]) { // 'Min' and 'SEC' only when the exact spelling is unknown
      UNIT.lastIndex = at;
      const m = UNIT.exec(s);
      if (!m || s !== text && m[2].length < 3) continue;
      const a = findUnit(m[2]), b = m[3] && findUnit(m[3]);
      if (!a) continue;
      if (!b) return { ...a, end: at + m[0].length };
      const dim = a.dim === 'substance' && b.dim === 'volume' ? 'molar' : `${a.dim}/${b.dim}`;
      return { dim, factor: a.factor / b.factor, id: `${a.id}/${b.id}`, end: at + m[0].length };
    }
    return null;
  }

  // ---------- numbers ----------
  const SUPER = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const NUM = '(?:\\d{1,3}(?:[\\u00a0\\u202f\\u2009]\\d{3})+(?!\\d)|\\d{1,3}(?: 000)+(?!\\d)|\\d+(?:[.,]\\d+)*)';
  const POWER = '10(?:\\^\\s?[-−]?\\d+|[⁻⁺]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)';
  const VALUE = `(?:(?:${NUM}\\s?[x×*·]\\s?)?${POWER}|${NUM}(?:[eE][-+]?\\d+)?)`;
  const RANGE = new RegExp(`([-−–+]?)(${VALUE})(?:(\\s?(?:-|–|—|−|±|\\+/-)\\s?|\\s(?:tot|to|t/m|à)\\s)([-−]?)(${VALUE}))?`, 'uy');
  const DATE = new RegExp(`(?:\\d{4}([-/.])\\d{1,2}\\1\\d{1,2}|\\d{1,2}([-/.])\\d{1,2}\\2\\d{2,4})${END}`, 'uy');
  const RATIO = new RegExp(`\\d+(?:\\s?[:/]\\s?\\d+)+${END}`, 'uy');
  const PH = new RegExp(`pH\\s*(?:[=:]|van|of)?\\s*(${NUM})${END}`, 'uy');
  const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}'’⁰¹²³⁴⁵⁶⁷⁸⁹₀-₉]*(?:[-‑–][\p{L}\p{N}][\p{L}\p{N}\p{M}'’]*)*/uy;
  const NAMED = [
    ['temp', 'room', /(?:kamertemperatuur|room temperature)(?![\p{L}\p{N}-])/iuy], ['temp', 'room', /RT(?![\p{L}\p{N}-])/uy],
    ['temp', 'ice', /(?:op|on|in) (?:ijs|ice)(?![\p{L}\p{N}-])/iuy],
    ['time', 'overnight', /(?:overnight|o\/n|een nacht|gedurende de nacht)(?![\p{L}\p{N}-])/iuy],
  ];
  const SPELLED = {};
  [['een', 'één', 'one'], ['twee', 'two'], ['drie', 'three'], ['vier', 'four'], ['vijf', 'five'], ['zes', 'six'], ['zeven', 'seven'], ['acht', 'eight'], ['negen', 'nine'], ['tien', 'ten'], ['elf', 'eleven'], ['twaalf', 'twelve']]
    .forEach((w, i) => w.forEach((x) => { SPELLED[x] = i + 1; }));
  const POINTS_TO = /^(stap|stappen|step|steps|figuur|figuren|figure|figures|fig|tabel|table|bijlage|appendix|hoofdstuk|chapter|paragraaf|section|pagina|page|versie|version|punt)$/i;
  const STEP = /^(stap|stappen|step|steps|punt)$/i;
  const NOT = new Set(['niet', 'geen', 'nooit', 'zonder', 'not', 'no', 'never', 'without', "don't", 'don’t', 'cannot']);

  const LINK = new Set('de het een en of in op bij van met aan toe voor door over uit naar gedurende tot per na dan the a an and or at on by of with to for from into in during per after then'.split(' '));

  // Does this document write 2,5 or 2.5? Needed for 1.500, which is 1.5 or 1500.
  function decimalSign(text) {
    const n = (re) => (text.match(re) || []).length;
    const comma = n(/(?<![\d.,])\d+,\d{1,2}(?![\d.,]*\d)/g), dot = n(/(?<![\d.,])\d+\.\d{1,2}(?![\d.,]*\d)/g);
    return comma > dot ? ',' : dot > comma ? '.' : null;
  }
  function parse(s, sign, dim) { // -> [number, unsure]
    let factor = 1, unsure = false;
    const power = s.match(new RegExp(`^(?:(.*?)\\s?[x×*·]\\s?)?(${POWER})$`, 'u'));
    if (power) {
      const e = power[2].slice(2).replace(/[\s^⁺]/g, '').replace(/[⁻−]/g, '-').replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => SUPER.indexOf(c));
      factor = 10 ** Number(e);
      if (!power[1]) return [factor, false];
      s = power[1];
    }
    s = s.replace(/[\s\u00a0\u202f\u2009]/g, '');
    const seps = s.match(/[.,]/g) || [];
    if (seps.length > 1) {
      const last = seps[seps.length - 1];
      s = seps.every((c) => c === last) ? s.replaceAll(last, '') : s.replaceAll(last === ',' ? '.' : ',', '').replace(',', '.');
    } else if (seps.length && /^[1-9]\d{0,2}[.,]\d{3}$/.test(s)) {
      const thousands = dim === 'rpm' || dim === 'rcf' || (sign && s.includes(sign === ',' ? '.' : ','));
      unsure = !thousands && !sign;
      s = s.replace(/[.,]/, thousands ? '' : '.');
    } else s = s.replace(',', '.');
    return [Number(s) * factor, unsure];
  }

  // ---------- tokens ----------
  const tidy = (s) => s.normalize('NFC').replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/[‐‑–—−]/g, '-').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/μ/g, 'µ');
  const round = (n) => Number(n.toPrecision(10));

  // One cell or paragraph -> [{ type: 'word' | 'mark' | 'amount' | 'ref', text, key, like, at, end, ... }]
  // key: equal keys mean the same; like: the same without the number, to recognise a step whose amounts changed.
  function tokens(text, { sign = null, columnUnit = null } = {}) {
    const out = [], raw = text, spin = /centrif|spin|draai|pellet/i.test(text);
    text = text.replace(/μ/g, 'µ').replace(/º/g, '°'); // look-alikes, same length
    const add = (type, at, end, key, more = {}) => { out.push({ type, at, end, text: raw.slice(at, end), key, like: key, ...more }); return end; };
    const amount = (at, end, dim, values, more = {}) => add('amount', at, end, `${dim}:${values.map((v) => (typeof v === 'number' ? round(v) : v)).join('~')}`, { dim, values, like: `#${dim}`, ...more });
    const at = (re, i) => { re.lastIndex = i; return re.exec(text); };
    // The word in front of a number, also through 'steps 3, 4 and 5'.
    const pointer = () => {
      let k = out.length - 1;
      while (k >= 1 && /^([.,]|en|and|of|or|-|t\/m|tot|to)$/.test(out[k].text) && (out[k - 1].type === 'ref' || out[k].text === '.')) k--;
      return out[k]?.type === 'ref' ? out[k].of : out[k]?.type === 'word' && POINTS_TO.test(out[k].text) ? out[k].text : null;
    };
    function number(i) {
      const date = at(DATE, i);
      if (date) return add('word', i, i + date[0].length, tidy(date[0]));
      const ratio = at(RATIO, i);
      if (ratio) return amount(i, i + ratio[0].length, 'ratio', [ratio[0].replace(/\s/g, '').replaceAll('/', ':')]);
      const m = at(RANGE, i);
      if (!m) return 0;
      let [, minus, a, sep, minus2, b] = m, end = i + m[0].length;
      if (b && /^\s*[-–]$/.test(sep || '') && /\p{L}/u.test(text[end] || '') && !unitAt(text, end)) { b = undefined; end = i + minus.length + a.length; } // 5-10x stays a range, 16-18S does not
      let u = unitAt(text, end);
      if (!u && /[\p{L}\p{N}]/u.test(text[end] || '')) return 0; // 27F, 2nd: a name and not an amount
      if (!u && /^['’′]/.test(text.slice(end))) return 0; // 5'-GCT
      if (minus && u?.dim !== 'temp') return 0;
      const of = !u && pointer();
      if (of) return add('ref', i, end, tidy(m[0]).replace(/\s/g, ''), { of, step: STEP.test(of), numbers: [a, b].filter(Boolean), like: '#ref' });
      const fromColumn = !u && columnUnit && !text.slice(0, i).trim() && !text.slice(end).trim();
      if (fromColumn) u = { ...columnUnit, end };
      if (u?.dim === 'mass' && u.id === 'g' && spin && parse(a, sign)[0] >= 50) u = { ...unit.get('rcf'), end: u.end };
      const dim = u?.dim || 'number', f = u?.factor || 1;
      const [x, ux] = parse(a, sign, dim), [y, uy] = b ? parse(b, sign, dim) : [];
      const values = [x * f * (/[-−–]/.test(minus) ? -1 : 1)];
      if (b) { if (/[±+]/.test(sep)) values.push('±'); values.push(y * f * (minus2 ? -1 : 1)); }
      return amount(i, u?.end ?? end, dim, values, { unit: u?.id, unsure: !!(ux || uy), ...(fromColumn && { fromColumn: true }) });
    }
    for (let i = 0; i < text.length;) {
      if (/\s/.test(text[i])) { i++; continue; }
      const free = !/[\p{L}\p{N}]/u.test(text[i - 1] || '');
      let end = 0;
      if (free) {
        for (const [dim, name, re] of NAMED) if (!end && at(re, i)) end = amount(i, re.lastIndex, dim, [name]);
        const ph = !end && at(PH, i);
        if (ph) { const [v, unsure] = parse(ph[1], sign, 'ph'); end = amount(i, i + ph[0].length, 'ph', [v], { unsure }); }
        if (!end && /[\d\-−–+]/.test(text[i])) end = number(i);
      }
      if (!end) {
        const w = at(WORD, i);
        if (w) {
          const n = SPELLED[w[0].toLowerCase()], u = n && unitAt(text, i + w[0].length);
          if (u && u.dim !== 'times' && u.id.length > 0 && /^\s/.test(text.slice(i + w[0].length))) end = amount(i, u.end, u.dim, [n * u.factor], { unit: u.id });
          else end = add('word', i, i + w[0].length, tidy(w[0]));
        } else { const c = String.fromCodePoint(text.codePointAt(i)); end = add('mark', i, i + c.length, tidy(c)); }
      }
      // 1 h 30 min and 1 min 30 s are one time
      const [p, q] = out.slice(-2);
      if (q?.type === 'amount' && p?.type === 'amount' && p.dim === 'time' && q.dim === 'time' && p.unit !== q.unit && [p, q].every((x) => x.values.length === 1 && typeof x.values[0] === 'number')
        && unit.get(p.unit)?.factor > unit.get(q.unit)?.factor && !text.slice(p.end, q.at).trim()) {
        out.length -= 2;
        amount(p.at, q.end, 'time', [p.values[0] + q.values[0]], { unit: `${p.unit}+${q.unit}` });
      }
      i = end;
    }
    return out;
  }

  // ---------- lines ----------
  const TYPED = /^\s*((?:stap|step)\s+\d+(?:\.\d+)*\s*[.):]?|\d+(?:\.\d+)*[.)]|[a-z][.)])\s+(?=\S)/i;
  const plainLabel = (s) => (s || '').replace(/^(stap|step)\s+/i, '').replace(/[.):\s]+$/, '');

  // Paragraphs from docx.js -> lines. A table row is one line with several cells.
  function fromBlocks(blocks) {
    const lines = [];
    let row = null;
    for (const b of blocks) {
      if (b.kind === 'toc') continue;
      if (b.table) {
        if (row?.table !== b.table || row.row !== b.row) lines.push(row = { table: b.table, row: b.row, cells: [], label: '' });
        while (row.cells.length <= b.cell) row.cells.push('');
        row.cells[b.cell] = [row.cells[b.cell], b.label && !row.cells[b.cell] && b.cell ? b.label : '', b.text.replace(/\s+/g, ' ').trim()].filter(Boolean).join(' ');
        if (b.label && !b.cell) row.label = b.label;
        continue;
      }
      row = null;
      b.text.split('\n').forEach((s, i) => { if (s.trim()) lines.push(line(s, i ? '' : b.label, b.kind === 'heading' || b.kind === 'title')); });
    }
    return lines.filter((l) => l.cells.some((c) => c.trim()));
  }
  function line(s, label, heading) {
    s = s.replace(/\t/g, ' ').trim();
    const typed = !label && (s.match(TYPED) || (heading && s.match(/^(\d+(?:\.\d+)*)\s+(?=\S)/)));
    return { cells: [typed ? s.slice(typed[0].length) : s], label: label || (typed ? typed[1].trim() : ''), ...(heading && { heading: true }) };
  }
  // Plain or pasted text. Tabs make a table row, '# ' makes a heading, and a line that goes on in lower case belongs to the line before (copied from a PDF).
  function fromText(text) {
    const lines = [];
    let table = 0, row = 0, open = false;
    for (const raw of text.replace(/^\uFEFF/, '').split(/\r\n?|\n/)) {
      if (!raw.trim()) { open = false; row = 0; continue; }
      if (/\S.*\t/.test(raw)) {
        if (!row) table++;
        lines.push({ table: `t${table}`, row: row++, cells: raw.split('\t').map((c) => c.trim()), label: '' });
        open = false;
        continue;
      }
      row = 0;
      const h = raw.match(/^#{1,6}\s+(.+)/), last = lines[lines.length - 1];
      if (!h && open && /^\s*[\p{Ll}(]/u.test(raw) && !TYPED.test(raw) && !/[.:;!?]\s*$/.test(last.cells[0])) { last.cells[0] += ' ' + raw.trim(); continue; }
      lines.push(line(h ? h[1] : raw.replace(/^\s*[•▪◦·*-]\s+/, ''), '', !!h));
      open = !h;
    }
    return lines;
  }
  function prepare(lines) {
    const sign = decimalSign(lines.flatMap((l) => l.cells).join('\n'));
    let section = 0, head = null;
    return lines.map((l, index) => {
      if (l.heading) section++;
      if (l.table && (head?.table !== l.table || l.row === 0)) head = { table: l.table, units: l.cells.map((c) => {
        const m = c.match(/[([]\s*([^()[\]]+?)\s*[)\]]\s*$/) || c.match(/\s(?:in|per)\s+(\S+)\s*$/), u = m && unitAt(m[1], 0);
        return u && u.end === m[1].length ? u : null;
      }) };
      const toks = [];
      l.cells.forEach((c, cell) => {
        if (cell) toks.push({ type: 'cell', key: '|', like: '|', text: '', cell, at: 0, end: 0 });
        for (const k of tokens(c, { sign, columnUnit: l.table && l.row > 0 ? head.units[cell] : null })) toks.push({ ...k, cell });
      });
      const bag = (f) => { const m = new Map(); let n = 0; for (const k of toks) if (k.type !== 'mark' && k.type !== 'cell') { const v = f(k).toLowerCase(); m.set(v, (m.get(v) || 0) + 1); n++; } return { m, n }; };
      return { ...l, index, section, number: plainLabel(l.label), toks, key: toks.map((k) => k.key).join(' '), like: bag((k) => k.like), exact: bag((k) => k.key) };
    });
  }

  // ---------- which line belongs to which ----------
  const overlap = (a, b) => { if (!a.n || !b.n) return 0; let s = 0; for (const [k, n] of a.m) s += Math.min(n, b.m.get(k) || 0); return 2 * s / (a.n + b.n); };
  const alike = (a, b) => (a.key === b.key ? 1 : (!!a.heading !== !!b.heading || !!a.table !== !!b.table ? 0.85 : 1) * (0.85 * overlap(a.like, b.like) + 0.12 * overlap(a.exact, b.exact) + (a.number && a.number === b.number ? 0.02 : 0)));
  const ENOUGH = 0.45, MOVED = 0.75;

  function align(A, B) {
    const pair = new Map(); // old index -> new index
    const only = (L) => { const m = new Map(); L.forEach((l, i) => m.set(l.key, m.has(l.key) ? -1 : i)); return m; };
    const inB = only(B), shared = [...only(A)].filter(([k, i]) => i >= 0 && inB.get(k) >= 0).map(([k, i]) => [i, inB.get(k)]).sort((x, y) => x[0] - y[0]);
    // longest series of identical lines in the same order
    const tails = [], back = [];
    shared.forEach(([, j], k) => { let lo = 0, hi = tails.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (shared[tails[mid]][1] < j) lo = mid + 1; else hi = mid; } back[k] = lo ? tails[lo - 1] : -1; tails[lo] = k; });
    const anchors = [];
    for (let k = tails[tails.length - 1] ?? -1; k >= 0; k = back[k]) anchors.unshift(shared[k]);
    let a0 = 0, b0 = 0;
    for (const [i, j] of [...anchors, [A.length, B.length]]) { between(a0, i, b0, j); if (i < A.length) pair.set(i, j); a0 = i + 1; b0 = j + 1; }
    function between(a, aEnd, b, bEnd) {
      const n = aEnd - a, m = bEnd - b;
      if (!n || !m) return;
      if (n * m > 9e6) throw Object.assign(new Error('tooLong'), { code: 'tooLong' });
      const w = m + 1, best = new Float32Array((n + 1) * w), gain = new Float32Array(n * m);
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
        const g = gain[i * m + j] = alike(A[a + i], B[b + j]) - ENOUGH;
        best[i * w + j] = Math.max(best[(i + 1) * w + j], best[i * w + j + 1], g > 0 ? g + best[(i + 1) * w + j + 1] : 0);
      }
      for (let i = 0, j = 0; i < n && j < m;) {
        const g = gain[i * m + j], here = best[i * w + j];
        if (g > 0 && here === Math.fround(g + best[(i + 1) * w + j + 1])) { pair.set(a + i, b + j); i++; j++; } else if (here === best[(i + 1) * w + j]) i++; else j++;
      }
    }
    const taken = new Set(pair.values()), moved = new Set(), options = [];
    for (const x of A) if (!pair.has(x.index) && x.like.n >= 3) for (const y of B) if (!taken.has(y.index)) { const s = alike(x, y); if (s >= MOVED) options.push([s, x.index, y.index]); }
    for (const [, i, j] of options.sort((x, y) => y[0] - x[0])) if (!pair.has(i) && !taken.has(j)) { pair.set(i, j); taken.add(j); moved.add(j); }
    return { pair, moved };
  }

  // ---------- what changed inside a line ----------
  // Words count for more than amounts: '10 µl A and 5 µl B' against '5 µl A and 10 µl B' has two changed amounts.
  const weight = (k) => ({ mark: 0.3, cell: 4, amount: 0.9, ref: 0.9 }[k.type] ?? (k.text.length > 3 ? 2 : 1));
  // -> [{ same: [[old, new]...] } | { del: [...], ins: [...] }]
  function diff(a, b) {
    const n = a.length, m = b.length, w = m + 1, best = new Float32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i * w + j] = a[i].key === b[j].key ? weight(a[i]) + best[(i + 1) * w + j + 1] : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
    const ops = [];
    const last = (kind) => { const o = ops[ops.length - 1]; if (o && kind in o) return o; const x = kind === 'same' ? { same: [] } : { del: [], ins: [] }; ops.push(x); return x; };
    let i = 0, j = 0;
    while (i < n || j < m) {
      if (i < n && j < m && a[i].key === b[j].key) last('same').same.push([a[i++], b[j++]]);
      else if (j >= m || (i < n && best[(i + 1) * w + j] >= best[i * w + j + 1])) last('del').del.push(a[i++]);
      else last('del').ins.push(b[j++]);
    }
    // A lone comma or short word between two changed parts reads better as part of the change.
    for (let k = 1; k < ops.length - 1; k++) {
      const [p, o, q] = ops.slice(k - 1, k + 2);
      if (!o.same || o.same.some(([x]) => x.type === 'cell' || x.type === 'amount' || x.type === 'ref' || x.text.length > 3) || o.same.length > 2) continue;
      if (!p.del.length || !p.ins.length || !q.del.length || !q.ins.length || [p, q].some((x) => [...x.del, ...x.ins].every((y) => y.type === 'amount' || y.type === 'ref'))) continue;
      ops.splice(k - 1, 3, { del: [...p.del, ...o.same.map((x) => x[0]), ...q.del], ins: [...p.ins, ...o.same.map((x) => x[1]), ...q.ins] });
      k--;
    }
    return ops;
  }

  const DIFFERENCE = new Set(['temp', 'ph']);
  function change(from, to) {
    const c = { dim: (to || from).dim, from: from || null, to: to || null, unsure: !!(from?.unsure || to?.unsure) };
    const [x, y] = [from, to].map((k) => (k && k.values.length === 1 && typeof k.values[0] === 'number' ? k.values[0] : null));
    if (from && to && from.dim === to.dim && x !== null && y !== null) {
      if (DIFFERENCE.has(c.dim)) c.plus = round(y - x);
      else if (x > 0 && y > 0) { c.factor = round(y / x); c.big = c.factor > 9.999 || c.factor < 0.10001; }
    }
    return c;
  }
  function inside(x, y) {
    const ops = diff(x.toks, y.toks), kept = [], amounts = [], notation = [], refs = [], left = [], extra = [];
    for (const o of ops) {
      if (o.same) { for (const [p, q] of o.same) if (p.type === 'amount') { kept.push([p, q]); if ((p.unit || '') !== (q.unit || '')) notation.push({ from: p, to: q }); } continue; }
      const del = o.del.filter((k) => k.type === 'amount'), ins = o.ins.filter((k) => k.type === 'amount');
      const r1 = o.del.filter((k) => k.type === 'ref'), r2 = o.ins.filter((k) => k.type === 'ref');
      while (r1.length && r2.length) refs.push([r1.shift(), r2.shift()]);
      for (const p of [...del]) { const q = ins.find((k) => k.dim === p.dim); if (q) { amounts.push(change(p, q)); del.splice(del.indexOf(p), 1); ins.splice(ins.indexOf(q), 1); } }
      while (del.length && ins.length) amounts.push(change(del.shift(), ins.shift()));
      left.push(...del); extra.push(...ins);
    }
    // The same amount elsewhere in the sentence is only fine if it still belongs to the same word.
    const shifted = [], next = (toks, k, step) => { let i = toks.indexOf(k) + step; while (toks[i]?.type === 'mark') i += step; return toks[i]?.type === 'word' ? toks[i].key.toLowerCase() : ''; };
    const near = (toks, k) => [next(toks, k, 1), next(toks, k, -1)];
    for (const same of [true, false]) for (const p of [...left]) {
      const q = extra.find((k) => (same ? k.key === p.key : k.dim === p.dim));
      if (!q) continue;
      if (!same) amounts.push(change(p, q));
      else { kept.push([p, q]); const [a1, a0] = near(x.toks, p), [b1, b0] = near(y.toks, q); if (!(a1 && a1 === b1) && !(a0 && a0 === b0)) shifted.push(q); }
      left.splice(left.indexOf(p), 1); extra.splice(extra.indexOf(q), 1);
    }
    amounts.push(...left.map((p) => change(p, null)), ...extra.map((q) => change(null, q)));
    amounts.sort((p, q) => { const pos = (c) => (c.to ? c.to.cell * 1e6 + c.to.at : c.from.cell * 1e6 + c.from.at); return pos(p) - pos(q); });
    // Another word right behind an unchanged amount, or in the same table row: possibly another substance.
    const fixed = new Map(ops.flatMap((o) => (o.same || []).filter(([p]) => p.type === 'amount'))), beside = [];
    const words = (toks, k) => (x.table ? toks : toks.slice(toks.indexOf(k) + 1).filter((z) => z.type !== 'mark').slice(0, 2)).filter((z) => z.type === 'word' && !LINK.has(z.text.toLowerCase()));
    const del = new Set(ops.flatMap((o) => o.del || [])), ins = new Set(ops.flatMap((o) => o.ins || []));
    for (const [p, q] of fixed) if (words(x.toks, p).some((z) => del.has(z)) || words(y.toks, q).some((z) => ins.has(z))) beside.push(q);
    const nots = (toks) => toks.filter((k) => k.type === 'word' && NOT.has(tidy(k.text).toLowerCase())).map((k) => k.text.toLowerCase());
    const n1 = nots(x.toks), n2 = nots(y.toks);
    const not = [...n2.filter((w) => !n1.includes(w)).map((word) => ({ word, added: true })), ...n1.filter((w) => !n2.includes(w)).map((word) => ({ word, added: false }))];
    return { ops, kept, amounts, notation, refs, shifted, beside: x.table ? beside.slice(0, 1) : beside, not: n1.length !== n2.length ? not : [] };
  }

  // ---------- everything together ----------
  const compare = (oldLines, newLines) => pairwise(prepare(oldLines), prepare(newLines));
  function pairwise(A, B) {
    const { pair, moved } = align(A, B), from = new Map([...pair].map(([i, j]) => [j, i]));
    // Where did the old step with this number go? null: unknown, '' : removed, otherwise its new number.
    const nowAt = (number, line) => {
      let c = A.filter((l) => l.number === number && !l.heading);
      if (c.length > 1) c = c.filter((l) => l.section === line.section);
      if (c.length !== 1) return null;
      const j = pair.get(c[0].index);
      return j === undefined ? '' : B[j].number || null;
    };
    const rows = [];
    let i = 0;
    const gone = (until) => { for (; i < until; i++) if (!pair.has(i)) rows.push({ type: 'removed', old: A[i], new: null, amounts: [], notation: [], not: [], stale: [] }); };
    for (const y of B) {
      const k = from.get(y.index);
      if (k === undefined) { rows.push({ type: 'added', old: null, new: y, amounts: [], notation: [], not: [], stale: [] }); continue; }
      const x = A[k], d = inside(x, y), stale = [];
      if (!moved.has(y.index)) { gone(k); i = k + 1; }
      for (const o of d.ops) for (const [p] of o.same || []) if (p.type === 'ref' && p.step) for (const n of p.numbers) { const now = nowAt(n, x); if (now !== null && now !== n) stale.push({ number: n, now }); }
      const renumbered = d.refs.length > 0 && d.refs.every(([p, q]) => p.step && p.numbers.length === q.numbers.length && p.numbers.every((n, z) => nowAt(n, x) === q.numbers[z]));
      const changed = d.ops.some((o) => o.del);
      rows.push({ type: moved.has(y.index) ? 'moved' : changed || d.notation.length || stale.length ? 'changed' : 'same', old: x, new: y, ...d, changed, renumbered, stale });
    }
    gone(A.length);
    for (const r of rows) r.check = r.type === 'added' || r.type === 'removed' || ['amounts', 'stale', 'not', 'shifted', 'beside'].some((k) => r[k]?.length);
    const count = (type) => rows.filter((r) => r.type === type).length;
    return { rows, amounts: rows.reduce((s, r) => s + r.amounts.length, 0), added: count('added'), removed: count('removed'), moved: count('moved'), changed: count('changed'),
      check: rows.filter((r) => r.check).length, different: rows.filter((r) => r.type !== 'same').length };
  }
  // Three or more versions: follows every step, and every amount in it, from the first version to the last.
  // -> [{ lines: [line or null per version], events: [what happened per version], tracks: [[amount or null per version]...] }]
  function history(versions) {
    const V = versions.map(prepare), n = V.length, blank = (v) => Array.from({ length: n }, () => v);
    const begin = (line, j) => { const s = { lines: blank(null), events: blank(null), tracks: [], last: j }; s.lines[j] = line; s.tracks = line.toks.filter((k) => k.type === 'amount').map((k) => { const x = blank(null); x[j] = k; return x; }); return s; };
    let steps = V[0].map((l) => begin(l, 0));
    for (let j = 1; j < n; j++) {
      const byOld = new Map(steps.filter((s) => s.last === j - 1).map((s) => [s.lines[j - 1].index, s])), order = [];
      const ended = steps.filter((s) => s.last < j - 1), result = pairwise(V[j - 1], V[j]);
      // continues step s, last seen in version i, with a line of version j
      const go = (s, i, row) => {
        for (const [p, q] of [...row.kept, ...row.amounts.filter((c) => c.from && c.to).map((c) => [c.from, c.to])]) { const x = s.tracks.find((y) => y[i] === p); if (x) x[j] = q; }
        const linked = new Set(s.tracks.map((x) => x[j]));
        for (const k of row.new.toks) if (k.type === 'amount' && !linked.has(k)) { // an amount that came back continues its old row
          const old = s.tracks.find((x) => !x[j] && !x[i] && x.some((y) => y?.key === k.key)), x = old || blank(null);
          x[j] = k;
          if (!old) s.tracks.push(x);
        }
        s.lines[j] = row.new; s.events[j] = row; s.last = j;
      };
      for (const row of result.rows) {
        if (row.type === 'added') {
          let best = null, score = MOVED;
          for (const s of ended) if (s.last < j - 1) { const x = alike(s.lines[s.last], row.new); if (x >= score && s.lines[s.last].like.n >= 3) { best = s; score = x; } }
          if (best) { const i = best.last, d = inside(best.lines[i], row.new); go(best, i, { type: 'returned', old: best.lines[i], new: row.new, ...d, stale: [], changed: d.ops.some((o) => o.del) }); order.push(best); } else { const s = begin(row.new, j); s.events[j] = row; order.push(s); }
          continue;
        }
        const s = byOld.get(row.old.index);
        if (row.type === 'removed') s.events[j] = row; else go(s, j - 1, row);
        order.push(s);
      }
      // Steps that ended earlier stay behind the step that they followed.
      steps.forEach((s, i) => { if (order.includes(s)) return; let k = i - 1; while (k >= 0 && !order.includes(steps[k])) k--; order.splice(k < 0 ? 0 : order.indexOf(steps[k]) + 1, 0, s); });
      steps = order;
    }
    for (const s of steps) {
      s.tracks = s.tracks.filter((x) => new Set(x.map((k, j) => (s.lines[j] ? k?.key ?? '' : null)).filter((k) => k !== null)).size > 1);
      s.different = s.events.some((e) => e && e.type !== 'same');
    }
    return steps;
  }
  return { compare, history, fromBlocks, fromText, tokens, decimalSign };
})();
globalThis.Calc = Calc;
