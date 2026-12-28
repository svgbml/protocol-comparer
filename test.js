// node --test    (only invented data; fixtures/ holds two invented Word files)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const TOOL = require('./tool.js');
for (const f of ['kit-text', 'kit', 'docx', 'calc', 'example', 'text']) require(`./${f}.js`);
const read = (f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');

// ---------- the comparison ----------

const amounts = (text, o) => Calc.tokens(text, o).filter((k) => k.type === 'amount').map((k) => k.key);
const compare = (a, b) => Calc.compare(Calc.fromText(a), Calc.fromText(b));
const changes = (r) => r.rows.flatMap((x) => x.amounts.map((c) => [c.from?.text ?? null, c.to?.text ?? null]));

test('amounts: units, notations and signs', () => {
  assert.deepEqual(amounts('10 µl 10µL 10 μl 10ul 0,01 ml'), Array(5).fill('volume:0.00001'));
  assert.deepEqual(amounts('90 s, 1 min 30 s, 1,5 minuten'), Array(3).fill('time:90'));
  assert.deepEqual(amounts('4 °C, 4ºC, −20 °C, 2-8 °C'), ['temp:4', 'temp:4', 'temp:-20', 'temp:2~8']);
  assert.deepEqual(amounts('13.000 rpm, 13,000 rpm, 13 000 rpm, 13000 rpm'), Array(4).fill('rpm:13000'));
  assert.deepEqual(amounts('8.000 x g, 8000×g'), ['rcf:8000', 'rcf:8000']);
  assert.deepEqual(amounts('Centrifugeer bij 300 g'), ['rcf:300']);
  assert.deepEqual(amounts('Weeg 300 g af'), ['mass:300']);
  assert.deepEqual(amounts('2 M, 2 m, 2 mM, 2 mm'), ['molar:2', 'length:2', 'molar:0.002', 'length:0.002']);
  assert.deepEqual(amounts('0,1 mol/l, 50 ng/µl, 50 µg/ml'), ['molar:0.1', 'mass/volume:0.05', 'mass/volume:0.05']);
  assert.deepEqual(amounts('2 x 10^5, 2 × 10⁵, 1:100, pH 7,4, één uur, 3x'), ['number:200000', 'number:200000', 'ratio:1:100', 'ph:7.4', 'time:3600', 'times:3']);
  assert.deepEqual(amounts('op ijs, on ice, RT, kamertemperatuur, overnight'), ['temp:ice', 'temp:ice', 'temp:room', 'temp:room', 'time:overnight']);
  assert.deepEqual(amounts("RT-PCR, 5'-GCT-3', 16S, 27F, H2O, C18, buffer A1, 12-05-2026"), []);
});

test('1.500 depends on how the document writes numbers', () => {
  assert.deepEqual(amounts('1.500 ml', { sign: ',' }), ['volume:1.5']);
  assert.deepEqual(amounts('1.500 ml', { sign: '.' }), ['volume:0.0015']);
  assert.equal(Calc.tokens('1.500 ml')[0].unsure, true);
  assert.equal(Calc.tokens('0.125 ml')[0].unsure, false);
  assert.equal(Calc.decimalSign('2,5 ml en 0,5 ml, versie 1.2'), ',');
});

test('the example, in both languages', () => {
  for (const lang of ['nl', 'en']) {
    const r = compare(Example[lang].old.text, Example[lang].new.text), at = (label) => r.rows.find((x) => x.new?.label === label);
    assert.deepEqual([r.amounts, r.changed, r.added, r.removed, r.moved], [10, 9, 1, 0, 0]);
    assert.equal(at('2.').notation.length, 1); // 400 µl = 0.4 ml
    assert.equal(at('4.').amounts[0].factor, 1.5); // 1 hour, 90 min
    assert.equal(at('7.').not.length, 1);
    assert.deepEqual(at('10.').stale, [{ number: '7', now: '8' }]);
    assert.equal(at('11.').amounts[0].big, true);
    assert.equal(at('12.').amounts[0].plus, -60);
    assert.equal(r.rows.find((x) => x.new?.cells[0] === 'Primer F').amounts[0].to.unit, 'µl'); // from the column title
  }
});

test('steps: moved, renumbered, removed and split over lines', () => {
  const moved = compare('Voeg buffer A toe.\nVortex de buis goed.\nVoeg 5 µl enzym toe aan de buis.', 'Voeg 5 µl enzym toe aan de buis.\nVoeg buffer A toe.\nVortex de buis goed.');
  assert.deepEqual([moved.moved, moved.added, moved.removed, moved.amounts], [1, 0, 0, 0]);
  const fits = compare('1. Mix the tube.\n2. Heat the plate.\n3. Repeat step 2.', '1. Mix the tube.\n2. Label every new cup.\n3. Heat the plate.\n4. Repeat step 3.');
  assert.equal(fits.rows.at(-1).renumbered, true);
  assert.equal(fits.rows.at(-1).stale.length, 0);
  const gone = compare('1. Mix the tube.\n2. Heat the plate.\n3. Repeat step 2.', '1. Mix the tube.\n2. Repeat step 2.');
  assert.deepEqual(gone.rows.at(-1).stale, [{ number: '2', now: '' }]);
  assert.equal(compare('Voeg de buffer toe en\nmeng 10 s.', 'Voeg de buffer toe en meng 10 s.').different, 0);
  const swapped = compare('Add 10 µl A and 5 µl B.', 'Add 5 µl A and 10 µl B.');
  assert.deepEqual(changes(swapped), [['10 µl', '5 µl'], ['5 µl', '10 µl']]);
});

test('another substance with the same amount asks for attention', () => {
  const r = compare('Add 10 µl Tris to the tube.\nStir well.', 'Add 10 µl HEPES to the tube.\nStir gently.');
  assert.equal(r.amounts, 0);
  assert.deepEqual(r.rows.map((x) => [x.beside.length, x.check]), [[1, true], [0, false]]);
  assert.equal(compare('To the tube add 10 µl buffer.', 'Add 10 µl buffer to the tube.').rows[0].shifted.length, 0);
  assert.equal(compare('Naam\tVolume (µl)\nTris\t5', 'Naam\tVolume (µl)\nHEPES\t5').check, 1);
});

const history = (...texts) => Calc.history(texts.map(Calc.fromText));
const tracks = (s) => s.tracks.map((x) => x.map((k) => k?.text ?? null));

test('three versions: every amount is followed through all of them', () => {
  for (const lang of ['nl', 'en']) {
    const e = Example[lang], h = history(e.old.text, e.new.text, e.third.text), at = (label) => h.find((s) => s.lines[2]?.label === label);
    assert.deepEqual(tracks(at('2.')), [['20 µl', '25 µl', '30 µl']]); // 400 µl and 0.4 ml are equal, so no row
    assert.deepEqual(tracks(at('11.'))[0], ['50 µl', '5 µl', '50 µl']);
    assert.deepEqual(at('5.').lines.map(Boolean), [false, true, true]);
    assert.equal(at('10.').events[1].stale.length, 1);
    assert.equal(at('10.').events[2].stale.length, 0);
    assert.equal(h.filter((s) => s.different).length, 10);
  }
});

test('versions: a step or amount that comes back continues its own row', () => {
  const h = history('Mix the tube well.\nAdd 5 µl enzyme to the tube.\nSpin 10 s.', 'Mix the tube well.\nSpin 10 s.', 'Mix the tube well.\nAdd 6 µl enzyme to the tube.\nSpin 10 s.');
  assert.deepEqual(h.map((s) => s.events.map((e) => e?.type ?? null)), [[null, 'same', 'same'], [null, 'removed', 'returned'], [null, 'same', 'same']]);
  assert.deepEqual(tracks(h[1]), [['5 µl', null, '6 µl']]);
  const a = history('Shake the closed tube for 10 s by hand.', 'Shake the closed tube by hand.', 'Shake the closed tube for 10 s by hand.');
  assert.deepEqual(tracks(a[0]), [['10 s', null, '10 s']]);
  assert.equal(history('Mix 5 s.', 'Mix 5 s.', 'Mix 5 s.').some((s) => s.different), false);
});

test('versions: no line is lost, and neighbours agree with the comparison of two', () => {
  const texts = ['old', 'new', 'third', 'old', 'third'].map((k) => Example.en[k].text), h = history(...texts);
  texts.forEach((x, j) => {
    const seen = h.map((s) => s.lines[j]?.index).filter((i) => i !== undefined);
    assert.deepEqual(seen.sort((a, b) => a - b), Calc.fromText(x).map((_, i) => i));
    if (j) assert.equal(h.reduce((n, s) => n + (s.events[j]?.amounts.length || 0), 0), compare(texts[j - 1], x).amounts);
  });
});

test('every changed amount is found, wherever it is', () => {
  let seed = 7;
  const pick = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let round = 0; round < 300; round++) {
    const text = Example[round % 2 ? 'nl' : 'en'].old.text, spots = [...text.matchAll(/(?<=\s)(\d+)(?= (?:µl|min|s|°C|uur|hour)\b)/g)];
    const m = spots[pick(spots.length)], to = String(Number(m[1]) + 1 + pick(40));
    const lines = (text.slice(0, m.index) + to + text.slice(m.index + m[1].length)).split('\n');
    if (pick(2)) lines.splice(3 + pick(8), 0, 'Label the tube with name and date.');
    const r = compare(text, lines.join('\n'));
    assert.equal(r.amounts, 1, `${m[1]} to ${to}`);
    const [[from, now]] = changes(r);
    assert.ok(from.startsWith(m[1]) && now.startsWith(to));
  }
});

test('long documents stay quick', () => {
  const words = 'mix tube cold warm shake filter weigh pour label rinse dry store'.split(' ');
  const make = (n, k) => Array.from({ length: n }, (_, i) => `${words[(i * k) % 12]} ${words[(i * 5 + k) % 12]} ${words[(i * 7) % 12]} ${i * k} ml item${i * k}`).join('\n');
  const start = performance.now();
  compare(make(1200, 3), make(1200, 11));
  assert.ok(performance.now() - start < 8000);
});

test('Word files: step numbers, tables, superscript and tracked changes', async () => {
  const lines = async (f) => { const d = await Docx.read(new Uint8Array(fs.readFileSync(`${__dirname}/fixtures/${f}.docx`))); return Calc.fromBlocks(d.blocks); };
  const a = await lines('old'), b = await lines('new');
  // the same numbers as LibreOffice shows for this file
  assert.deepEqual(b.map((l) => l.label).filter(Boolean), ['1.', '2.', '3.', '4.', 'a)', 'b)', '5.', '1.', '2.', '3.']);
  const r = Calc.compare(a, b);
  assert.deepEqual(changes(r), [['2 x 10⁶', '2 x 10⁵'], ['500 µl', '250 µl'], ['24 h', '48 h'], ['on ice', 'room temperature'], ['2,5', '5']]);
  assert.deepEqual([r.added, r.removed, r.moved], [1, 0, 0]);
  assert.equal(r.rows.some((x) => x.beside?.length), false);
});

// ---------- the same in every tool: keep these ----------

test('tables: separators, quotes and numbers', () => {
  assert.deepEqual(Kit.parseCsv('\uFEFFa;b\r\n"x;1";"say ""hi"""\r\n\r\n'), [['a', 'b'], ['x;1', 'say "hi"']]);
  assert.deepEqual(Kit.parseCsv('a,b\n1,\n'), [['a', 'b'], ['1', '']]);
  assert.deepEqual(['12,4', '1.234,5', '1,234.5', '1.234.567', '-0.5', '1e-3', 'A1', '', '1,2,3'].map(Kit.number), [12.4, 1234.5, 1234.5, 1234567, -0.5, 0.001, null, null, null]);
  assert.equal(Kit.toCsv([['a;b', 1.5, '=1+1', '-3', null]], 'nl'), `\uFEFF"a;b";1,5;'=1+1;-3;\r\n`);
  assert.ok(Kit.isNewer('1.10.0', '1.9.3') && !Kit.isNewer('1.0.0', '1.0.0') && !Kit.isNewer('0.9.9', '1.0.0'));
});

test('Dutch and English have the same texts, and every text that is used exists', () => {
  const gaps = (s) => [...JSON.stringify(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const T of [TEXT, KIT_TEXT]) {
    assert.deepEqual(Object.keys(T.nl).sort(), Object.keys(T.en).sort());
    for (const k of Object.keys(T.nl)) {
      assert.deepEqual(gaps(T.nl[k]), gaps(T.en[k]), k);
      assert.equal(Array.isArray(T.nl[k]) && T.nl[k].length, Array.isArray(T.en[k]) && T.en[k].length, k);
    }
  }
  const source = read('index.html') + read('app.js') + read('kit.js');
  for (const [, k] of source.matchAll(/(?:data-t="|\bt\(')(\w+)["']/g)) if (!k.endsWith('_')) assert.ok(k in TEXT.nl || k in KIT_TEXT.nl, k);
});

test('every element that the code asks for is on the page', () => {
  const html = read('index.html');
  for (const [, id] of (read('app.js') + read('kit.js')).matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(html.includes(`id="${id}"`), id);
});

test('the build is one file that loads nothing from elsewhere', () => {
  execFileSync(process.execPath, [`${__dirname}/build.js`]);
  const html = read(`dist/${TOOL.file}`);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="(?!data:)|@import/);
});
