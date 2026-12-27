'use strict';
// The screen. kit.js supplies $, el, t, num, download, readText, onFiles, seal and start.
const docs = { old: null, new: null }; // { name, lines, date, pictures }
let result = null, show = 'check', message = null, side = null, isExample = false;
const opened = new Set(); // folded stretches that are opened

// ---------- reading ----------
async function read(file) {
  if (/\.pdf$/i.test(file.name)) throw Object.assign(new Error('pdf'), { code: 'pdf' });
  let doc;
  if (/\.(txt|md)$/i.test(file.name)) doc = { lines: Calc.fromText(await readText(file)), pictures: [] };
  else {
    const d = await Docx.read(new Uint8Array(await file.arrayBuffer())), pictures = [];
    for (const name of new Set(d.blocks.flatMap((b) => b.images).filter(Boolean))) {
      const bytes = await d.image(name);
      if (bytes) pictures.push([...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].join());
    }
    doc = { lines: Calc.fromBlocks(d.blocks), pictures, date: d.modified };
  }
  if (!doc.lines.length) throw Object.assign(new Error('empty'), { code: 'empty' });
  return { ...doc, name: file.name, date: doc.date || file.lastModified };
}
async function open(files) {
  const at = side;
  side = null;
  if (isExample) { docs.old = docs.new = null; isExample = false; }
  message = null;
  const got = [];
  for (const f of files.slice(0, 2)) {
    try { got.push(await read(f)); } catch (e) { message = [`bad_${['oldDoc', 'notDocx', 'pdf', 'damaged', 'empty'].includes(e.code) ? e.code : 'damaged'}`, { name: f.name }]; }
  }
  if (got.length === 2) {
    got.sort((a, b) => a.date - b.date);
    [docs.old, docs.new] = got;
    message = ['order'];
  } else if (got.length) docs[at || (docs.old && !docs.new ? 'new' : 'old')] = got[0];
  compare();
}
function compare() {
  result = null;
  opened.clear();
  if (docs.old && docs.new) {
    try { result = Calc.compare(docs.old.lines, docs.new.lines); } catch (e) { if (e.code !== 'tooLong') throw e; message = ['bad_tooLong']; }
    if (result) show = result.check ? 'check' : 'different';
  } else if (!message && (docs.old || docs.new)) message = ['needOther'];
  render();
}

// ---------- pieces of a row ----------
const SHOWN = ['volume', 'mass', 'time', 'temp', 'rcf', 'rpm', 'molar', 'percent', 'times', 'cycles', 'ratio', 'ph', 'number'];
const dimName = (d) => t('dim_' + (SHOWN.includes(d) ? d : /^(mass|units|substance)\/volume$/.test(d) ? 'molar' : 'other'));
const said = (k) => k.text.trim() + (k.fromColumn ? ` ${k.unit}` : '');
const signed = (n) => (n > 0 ? '+' : '−') + num(Math.abs(n));
const effect = (c) => (c.plus !== undefined ? signed(c.plus) + (c.dim === 'temp' ? ' °C' : '') : c.factor ? `×${num(c.factor, c.factor < 0.1 ? 4 : 2)}` : '');
const notes = (r) => [
  ...r.stale.map((s) => t(s.now ? 'stale' : 'staleGone', { n: s.number, now: s.now })),
  ...(r.shifted || []).map((k) => t('shifted', { x: k.text.trim() })),
  ...(r.beside || []).map((k) => t('beside', { x: k.text.trim() })),
  ...r.not.map((n) => t(n.added ? 'notAdded' : 'notRemoved', { w: n.word })),
];
const doubts = (c) => [...(c.big ? [t('big')] : []), ...[c.from, c.to].filter((k) => k?.unsure).map((k) => t('unsure', { x: k.text.trim() }))];

// The text of one side, with the changed tokens marked. Text between two marked tokens is marked too.
function sideText(line, r, which) {
  const box = el(line.heading ? 'h4' : 'p', { className: 'text' });
  if (line.label) box.append(el('span', { className: 'step' }, line.label), ' ');
  const marked = new Set(r.type === 'changed' || r.type === 'moved' ? r.ops.flatMap((o) => o[which === 'old' ? 'del' : 'ins'] || []) : []);
  const cells = line.cells.map(() => []);
  for (const k of line.toks) if (k.type !== 'cell') cells[k.cell].push(k);
  line.cells.forEach((text, c) => {
    const out = line.cells.length > 1 ? el('span', { className: 'cell' }) : box;
    let at = 0;
    for (let i = 0; i < cells[c].length; i++) {
      const k = cells[c][i];
      if (!marked.has(k)) continue;
      let j = i, big = k.type === 'amount';
      while (cells[c][j + 1] && marked.has(cells[c][j + 1]) && (cells[c][j + 1].type === 'amount') === big) j++;
      out.append(text.slice(at, k.at), el(which === 'old' ? 'del' : 'ins', { className: big ? 'amount' : '' }, text.slice(k.at, cells[c][j].end)));
      at = cells[c][j].end;
      i = j;
    }
    out.append(text.slice(at));
    if (out !== box) box.append(out);
  });
  return box;
}
function middle(r) {
  const out = [];
  if (r.type === 'added' || r.type === 'removed' || r.type === 'moved') {
    out.push(el('p', { className: 'tag' }, t({ added: 'isAdded', removed: 'isRemoved', moved: 'isMoved' }[r.type]), ...(r.type === 'moved' && r.old.label ? [' ', el('span', {}, `(${t('wasStep', { n: r.old.label })})`)] : [])));
  }
  for (const c of r.amounts) {
    const e = effect(c);
    out.push(el('div', { className: 'amt' }, el('span', { className: 'dim' }, dimName(c.dim)),
      el('p', { className: 'val' }, ...(c.from ? [el('span', { className: 'was' }, said(c.from))] : []), c.from && c.to ? ' → ' : '', ...(c.to ? [el('span', { className: 'is' }, said(c.to))] : []), ...(c.from && c.to ? [] : [' ', el('span', { className: 'eff' }, t(c.to ? 'onlyNew' : 'onlyOld'))])),
      ...(e ? [el('span', { className: 'eff' }, e)] : []), ...doubts(c).map((x) => el('p', { className: 'alert' }, x))));
  }
  for (const x of notes(r)) out.push(el('p', { className: 'alert' }, x));
  for (const n of r.notation) out.push(el('div', { className: 'quiet' }, `${said(n.from)} = ${said(n.to)}`, el('br'), t('sameAmount')));
  if (r.renumbered) out.push(el('p', { className: 'quiet' }, t('renumbered')));
  if (r.type === 'changed' && !out.length) out.push(el('p', { className: 'quiet' }, t('textOnly')));
  return out;
}
const row = (r) => el('article', { className: `cols line ${r.type}` },
  el('div', { className: 'old' }, ...(r.old ? [sideText(r.old, r, 'old')] : [])),
  el('div', { className: 'spine' }, ...middle(r)),
  el('div', { className: 'new' }, ...(r.new ? [sideText(r.new, r, 'new')] : [])));

// ---------- the page ----------
function sheet() {
  const wanted = (r) => show === 'all' || (show === 'check' ? r.check : r.type !== 'same');
  const out = [];
  let fold = [];
  const close = (next) => {
    if (!fold.length) return;
    const rows = fold, key = `${show}${rows[0].index}`;
    fold = [];
    if (opened.has(key)) { out.push(...rows.map((x) => row(x.r))); return; }
    // The heading above the next change stays visible.
    let head = -1;
    if (next) rows.forEach((x, i) => { if (x.r.type === 'same' && x.r.new.heading) head = i; });
    const hidden = rows.length - (head >= 0 ? 1 : 0), clean = rows.every((x) => x.r.type === 'same');
    if (head >= 0 && hidden === 0) { out.push(row(rows[0].r)); return; }
    const b = el('button', { type: 'button', onclick: () => { opened.add(key); sheetOut(); } }, t(`${clean ? 'skipped' : 'hidden'}_${hidden === 1 ? 1 : 'n'}`, { n: num(hidden) }));
    out.push(el('div', { className: 'cols fold' }, el('div', { className: 'old' }), el('div', { className: 'spine' }, b), el('div', { className: 'new' })));
    if (head >= 0) out.push(row(rows[head].r));
  };
  result.rows.forEach((r, index) => { if (wanted(r)) { close(true); out.push(row(r)); } else fold.push({ r, index }); });
  if (!out.length && show === 'check') return [el('p', { className: 'empty' }, t(result.different ? 'nothingHere' : 'none'))];
  close(false);
  return out;
}
function sheetOut() { $('sheet').replaceChildren(...(result ? sheet() : [])); }

function render() { // also called by kit.js at the start and after a change of language
  const any = docs.old || docs.new;
  $('start').hidden = !!result;
  $('work').hidden = !result;
  $('privacy').hidden = !!result;
  $('example').hidden = !!any;
  $('swap').hidden = !any;
  $('clear').disabled = !any;
  $('slots').className = `cols${result ? ' small' : ''}`;
  $('status').textContent = message ? t(...message) : '';
  for (const s of ['old', 'new']) {
    $(`${s}Name`).textContent = docs[s]?.name || '';
    $(`${s}Choose`).textContent = t(docs[s] ? 'other_file' : 'choose');
    $(`${s}Text`).setAttribute('aria-label', t('pasteLabel'));
    $(`${s}Text`).placeholder = t('pasteLabel');
  }
  sheetOut();
  if (!result) return;
  const n = result.amounts;
  $('verdict').textContent = !result.different ? t('none') : t(n === 0 ? 'amounts_0' : n === 1 ? 'amounts_1' : 'amounts_n', { n: num(n) });
  const parts = ['changed', 'added', 'removed', 'moved'].filter((k) => result[k]).map((k) => t(`${k}_n`, { n: num(result[k]) }));
  $('lines').textContent = parts.length ? `${t('linesIntro')} ${parts.join(', ')}.` : '';
  const [a, b] = [docs.old.pictures, docs.new.pictures], onlyA = a.filter((x) => !b.includes(x)).length, onlyB = b.filter((x) => !a.includes(x)).length;
  $('figures').hidden = !(onlyA + onlyB);
  $('figures').textContent = t('figures', { a: onlyA, b: onlyB });
  $('show').setAttribute('aria-label', t('show'));
  $('show').replaceChildren(...[['check', result.check], ['different', result.different], ['all', null]].map(([k, c]) => {
    const btn = el('button', { type: 'button', onclick: () => { show = k; render(); $('show').querySelector('[aria-pressed=true]').focus(); } }, t('show_' + k) + (c === null ? '' : ` (${num(c)})`));
    btn.setAttribute('aria-pressed', show === k);
    return btn;
  }));
}

function csv() {
  const text = (l) => (l ? l.cells.join(' | ') : ''), out = [];
  for (const r of result.rows) {
    if (r.type === 'same') continue;
    const line = (what, from, to, note) => out.push([t({ added: 'isAdded', removed: 'isRemoved', moved: 'isMoved', changed: 'isChanged' }[r.type]), r.old?.label || '', r.new?.label || '', what, from, to, note, text(r.old), text(r.new)]);
    for (const c of r.amounts) line(dimName(c.dim), c.from ? said(c.from) : '', c.to ? said(c.to) : '', [effect(c), ...doubts(c)].filter(Boolean).join('; '));
    for (const n of r.notation) line(dimName(n.to.dim), said(n.from), said(n.to), t('sameAmount'));
    for (const x of notes(r)) line('', '', '', x);
    if (!r.amounts.length && !r.notation.length && !notes(r).length) line('', '', '', r.renumbered ? t('renumbered') : '');
  }
  return Kit.toCsv([['type', 'oldStep', 'newStep', 'what', 'from', 'to', 'note', 'oldText', 'newText'].map((k) => t('c_' + k)), ...out], lang);
}

// ---------- buttons ----------
$('example').onclick = () => {
  for (const s of ['old', 'new']) { const e = Example[lang][s]; docs[s] = { name: e.name, lines: Calc.fromText(e.text), pictures: [] }; }
  isExample = true;
  message = null;
  compare();
};
$('swap').onclick = () => { [docs.old, docs.new] = [docs.new, docs.old]; message = null; compare(); };
$('save').onclick = () => download(t('outFile'), csv());
$('print').onclick = () => print();
for (const s of ['old', 'new']) {
  $(`${s}Paste`).onclick = () => { const box = $(`${s}Box`); box.hidden = !box.hidden; $(`${s}Paste`).setAttribute('aria-expanded', !box.hidden); if (!box.hidden) $(`${s}Text`).focus(); };
  $(`${s}Text`).oninput = () => seal(); // pasted text is private too
  $(`${s}Use`).onclick = () => {
    const lines = Calc.fromText($(`${s}Text`).value);
    if (!lines.length) { $(`${s}Text`).focus(); return; }
    if (isExample) { docs.old = docs.new = null; isExample = false; }
    docs[s] = { name: t('pasted'), lines, pictures: [] };
    message = null;
    $(`${s}Box`).hidden = true;
    $(`${s}Paste`).setAttribute('aria-expanded', false);
    compare();
  };
}
// kit.js handles the files; these only remember which side they were meant for.
$('files').addEventListener('change', () => { side = 'old'; }, true);
$('files2').onchange = async (e) => { const list = [...e.target.files]; e.target.value = ''; if (list.length) { seal(); side = 'new'; await open(list); } };
addEventListener('drop', (e) => { side = e.target.closest?.('[data-side]')?.dataset.side || null; }, true);
onFiles(open);
start();
