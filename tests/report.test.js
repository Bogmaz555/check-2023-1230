'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Audit = require('../engine/audit.js');
const Report = require('../engine/report.js');
const Data = require('../engine/questions.js');

const ev = (a) => Audit.evaluate(a);

/* ---- wykres SVG ---- */

function wellFormed(svg) {
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.endsWith('</svg>'));
  assert.ok(!/NaN|undefined|Infinity/.test(svg), 'brak NaN/undefined');
  // proste sprawdzenie zbalansowania znaczników
  const opens = (svg.match(/<(svg|text|title|desc)[ >]/g) || []).length;
  const closes = (svg.match(/<\/(svg|text|title|desc)>/g) || []).length;
  assert.equal(opens, closes);
}

test('SVG: pusty stan (0 odpowiedzi) jest poprawny i dostępny', () => {
  const svg = Report.chartSvg(ev({}).blocks);
  wellFormed(svg);
  assert.ok(svg.includes('role="img"'));
  assert.ok(svg.includes('aria-labelledby="chart-title chart-desc"'));
  assert.ok(svg.includes('<title id="chart-title">Gotowość wg bloków tematycznych</title>'));
  assert.ok(svg.includes('brak odpowiedzi'));
  assert.ok(svg.includes('pytania kwalifikacyjne'));
});

test('SVG: blok w całości „Nie dotyczy” nie ma słupka ani procentu', () => {
  const r = ev({ 11: 'nd', 12: 'nd', 13: 'nd' });
  const svg = Report.chartSvg(r.blocks);
  wellFormed(svg);
  assert.ok(svg.includes('nie dotyczy'));
  assert.ok(!svg.includes('svg-bad') && !svg.includes('svg-ok'));
});

test('SVG: wartości skrajne 0% i 100%', () => {
  const zero = Report.chartSvg(ev({ 11: 'nie', 12: 'nie', 13: 'nie' }).blocks);
  wellFormed(zero);
  assert.ok(zero.includes('0%'));
  assert.ok(!zero.includes('class="svg-bad" x'), 'brak słupka o szerokości 0');
  const full = Report.chartSvg(ev({ 6: 'tak', 7: 'tak', 8: 'tak', 9: 'tak', '9a': 'tak', 11: 'tak', 12: 'tak', 13: 'tak' }).blocks);
  wellFormed(full);
  assert.ok(full.includes('100%'));
  assert.ok(full.includes('class="svg-ok"'));
  assert.ok(full.includes('width="300"'));
});

test('SVG: wynik niepełny oznaczony gwiazdką, a opis zawiera wszystkie bloki', () => {
  const svg = Report.chartSvg(ev({ 6: 'tak' }).blocks);
  assert.ok(svg.includes('100% *'));
  Data.BLOCKS.forEach((b) => assert.ok(svg.includes(b.short.replace(/&/g, '&amp;')), b.short));
});

test('SVG: przypis o niekompletnych blokach tylko gdy jakiś blok jest niekompletny; gwiazdka tylko przy nich', () => {
  const full = { 6: 'tak', 7: 'tak', 8: 'tak', 9: 'tak', '9a': 'tak', 11: 'tak', 12: 'tak', 13: 'tak' };
  const svgFull = Report.chartSvg(ev(full).blocks);
  assert.ok(!svgFull.includes('nie wszystkie pytania bloku'));
  assert.ok(!svgFull.includes('*'));
  const h = (svg) => Number(/viewBox="0 0 \d+ (\d+)"/.exec(svg)[1]);
  const part = Object.assign({}, full);
  delete part['8']; // niekompletny tylko blok 4 (8, 9, 9a)
  const svgPart = Report.chartSvg(ev(part).blocks);
  assert.ok(svgPart.includes('nie wszystkie pytania bloku'));
  assert.equal((svgPart.match(/ \*</g) || []).length, 1);
  assert.ok(h(svgPart) > h(svgFull), 'bez przypisu SVG jest niższy');
});

test('SVG: wysokość bez przypisu nie zostawia pustego pasa pod osią', () => {
  const svg = Report.chartSvg(ev({ 6: 'tak', 7: 'tak', 8: 'tak', 9: 'tak', '9a': 'tak', 11: 'tak', 12: 'tak', 13: 'tak' }).blocks);
  const H = Number(/viewBox="0 0 \d+ (\d+)"/.exec(svg)[1]);
  const ys = [...svg.matchAll(/ y="([\d.]+)"/g)].map((m) => Number(m[1]));
  assert.ok(H - Math.max(...ys) <= 16, 'H=' + H + ' maxY=' + Math.max(...ys));
});

test('SVG: wartość poza zakresem jest ograniczana, a tekst escapowany', () => {
  const blocks = [{ short: 'A <b> & "c"', state: 'wynik', percent: 140, incomplete: false }];
  const svg = Report.chartSvg(blocks);
  assert.ok(svg.includes('A &lt;b&gt; &amp; &quot;c&quot;'));
  assert.ok(svg.includes('width="300"'));
  assert.ok(!svg.includes('<b>'));
  const neg = Report.chartSvg([{ short: 'B', state: 'wynik', percent: -5, incomplete: false }]);
  assert.ok(!neg.includes('width="-'));
});

/* ---- CSV ---- */

test('CSV: BOM UTF-8 na początku, separator średnik, CRLF', () => {
  const csv = Report.toCsv(ev({ 6: 'tak' }), { 6: 'tak' }, { date: '2026-12-29' });
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.ok(csv.includes('\r\n'));
  assert.ok(csv.includes('Pole;Wartość'));
  assert.ok(csv.includes('Nr;Blok;Pytanie;Podstawa prawna;Rodzaj pytania;Odpowiedź'));
  const buf = Buffer.from(csv, 'utf8');
  assert.deepEqual([...buf.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
});

test('CSV: escapowanie cudzysłowów, średników i nowych linii', () => {
  assert.equal(Report.csvCell('a;b'), '"a;b"');
  assert.equal(Report.csvCell('powiedział "tak"'), '"powiedział ""tak"""');
  assert.equal(Report.csvCell('linia1\nlinia2'), '"linia1\nlinia2"');
  assert.equal(Report.csvCell('zwykły'), 'zwykły');
  assert.equal(Report.csvCell(null), '');
  assert.equal(Report.csvCell(12), '12');
});

test('CSV: neutralizacja formuł (= + - @ tabulator CR)', () => {
  ['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\tx', '\rx'].forEach((v) => {
    assert.ok(Report.neutralize(v).startsWith("'"), JSON.stringify(v));
  });
  assert.equal(Report.neutralize('=1+1'), "'=1+1");
  assert.equal(Report.neutralize('bez zmian'), 'bez zmian');
  assert.equal(Report.neutralize(''), '');
  // komórka z CR po neutralizacji jest dodatkowo cytowana
  assert.equal(Report.csvCell('\rx'), '"\'\rx"');
  assert.equal(Report.csvCell('=HYPERLINK("x";"y")'), '"\'=HYPERLINK(""x"";""y"")"');
});

test('CSV: pełna tabela odpowiedzi, podsumowanie, luki i do weryfikacji', () => {
  const answers = { 1: 'tak', 6: 'nie', 7: 'czesciowo', 8: 'niewiem', 11: 'nd', 4: 'nie', 5: 'tak' };
  const r = ev(answers);
  const csv = Report.toCsv(r, answers, { date: '2026-12-29' });
  Data.QUESTIONS.forEach((q) => assert.ok(csv.includes(q.nr), q.nr));
  assert.ok(csv.includes('Podsumowanie samooceny'));
  assert.ok(csv.includes('Luki i działania priorytetowe'));
  assert.ok(csv.includes('Do weryfikacji (Nie wiem'));
  assert.ok(csv.includes('Czerwona flaga'));
  assert.ok(csv.includes('Poziom ryzyka;Wysokie'));
  assert.ok(csv.includes('„' + Data.DISCLAIMER + '”'));
  assert.ok(csv.includes(Data.FIXED_MESSAGE));
  // pytanie 5 podane jako Tak, ale uwzględnione jako Nie dotyczy (pytanie 4 = Nie)
  const line5 = csv.split('\r\n').find((l) => l.startsWith('Pytanie 5;'));
  assert.ok(line5.includes(';Tak;Nie dotyczy;'));
});

test('CSV: stan „brak pytań mających zastosowanie” i poza zakresem, bez NaN', () => {
  const nd = Report.toCsv(ev({ 11: 'nd', 12: 'nd', 13: 'nd' }), { 11: 'nd', 12: 'nd', 13: 'nd' }, { date: 'x' });
  assert.ok(nd.includes('Brak pytań mających zastosowanie'));
  assert.ok(!nd.includes('NaN'));
  const out = Report.toCsv(ev({ 1: 'nie' }), { 1: 'nie' }, { date: 'x' });
  assert.ok(out.includes('kwalifikację warto potwierdzić'));
  assert.ok(!out.includes('NaN'));
});

test('CSV: bez danych osobowych — tylko pola z definicji eksportu', () => {
  const csv = Report.toCsv(ev({}), {}, { date: '2026-12-29' });
  assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(csv), 'brak adresów e-mail');
  assert.ok(!/\/home\/|\/tmp\//.test(csv));
});
