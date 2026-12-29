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
  const all8 = { 6: 'nd', 7: 'nd', 8: 'nd', 9: 'nd', '9a': 'nd', 11: 'nd', 12: 'nd', 13: 'nd' };
  const nd = Report.toCsv(ev(all8), all8, { date: 'x' });
  assert.ok(nd.includes('Brak pytań mających zastosowanie'));
  assert.ok(!nd.includes('NaN'));
  const out = Report.toCsv(ev({ 1: 'nie' }), { 1: 'nie' }, { date: 'x' });
  assert.ok(out.includes('kwalifikację warto potwierdzić'));
  assert.ok(!out.includes('NaN'));
});

test('P1-01 CSV: wynik wstępny i liczba pytań bez odpowiedzi', () => {
  const a = { 6: 'tak', 7: 'tak', 8: 'tak', 9: 'tak', '9a': 'tak', 11: 'tak', 12: 'tak', 13: 'tak' };
  const csv = Report.toCsv(ev(a), a, { date: 'x' });
  assert.ok(csv.includes('Status wyniku;WSTĘPNY'));
  assert.ok(csv.includes('Poziom ryzyka;Średnie (wstępne)'));
  assert.ok(csv.includes('Pytania bez odpowiedzi;6'));
  const done = Object.assign({ 1: 'tak', 2: 'nie', 3: 'nie', 4: 'nie', 10: 'nie' }, a);
  const csv2 = Report.toCsv(ev(done), done, { date: 'x' });
  assert.ok(csv2.includes('Status wyniku;kompletny'));
  assert.ok(csv2.includes('Poziom ryzyka;Niskie'));
  assert.ok(csv2.includes('Pytania bez odpowiedzi;0'));
});

test('P1-02 CSV: brak danych przy samym „Nie dotyczy” w pytaniu 6', () => {
  const csv = Report.toCsv(ev({ 6: 'nd' }), { 6: 'nd' }, { date: 'x' });
  assert.ok(csv.includes('Dotychczas wszystkie udzielone odpowiedzi to „Nie dotyczy”. Uzupełnij pozostałe pytania.'));
  assert.ok(!csv.includes('Brak pytań mających zastosowanie'));
});

test('P1-03 CSV: jeden komunikat o ponownej kwalifikacji, bez sprzecznych rekomendacji', () => {
  const a = { 1: 'tak', 2: 'nie', 3: 'nie', 10: 'tak' };
  const csv = Report.toCsv(ev(a), a, { date: 'x' });
  assert.ok(csv.includes('Ostrzeżenia i powiadomienia kwalifikacyjne'));
  assert.equal(csv.split('Niespójna kwalifikacja').length - 1, 1);
  assert.ok(csv.includes('art. 25 ust. 2'));
  assert.ok(!csv.includes('Produkt poza częścią A i B'));
  assert.ok(!csv.includes('wymagany udział jednostki notyfikowanej'));
});

test('P2-03 CSV: pytanie 1 = Nie — bez naliczonych punktów i procentu', () => {
  const a = { 1: 'nie', 6: 'tak', 7: 'czesciowo', 11: 'tak' };
  const csv = Report.toCsv(ev(a), a, { date: 'x' });
  const lines = csv.split('\r\n');
  ['Pytanie 6', 'Pytanie 7', 'Pytanie 11'].forEach((nr) => {
    const l = lines.find((x) => x.startsWith(nr + ';'));
    assert.ok(l, nr);
    assert.ok(l.endsWith(';;nie'), l);
  });
  assert.ok(!/\d+(,\d)?%/.test(csv.split('Wynik wg bloków')[0]));
});

test('P2-04 CSV: ostrzeżenia i powiadomienia widoczne na ekranie', () => {
  const a = { 2: 'tak', 3: 'tak', 4: 'tak', 5: 'tak', 10: 'tak', 11: 'nd' };
  const r = ev(a);
  const csv = Report.toCsv(r, a, { date: 'x' });
  r.warnings.forEach((w) => assert.ok(csv.includes(w)));
  assert.ok(r.warnings.length > 0 && r.notices.length > 0);
  r.notices.forEach((n) => assert.ok(csv.includes(n.title)));
});

test('CSV: bez danych osobowych — tylko pola z definicji eksportu', () => {
  const csv = Report.toCsv(ev({}), {}, { date: '2026-12-29' });
  assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(csv), 'brak adresów e-mail');
  assert.ok(!/\/home\/|\/tmp\//.test(csv));
});

test('R3-5 CSV: wynik bez podstaw do oceny nie jest „kompletny”', () => {
  const a = { 1: 'tak', 2: 'nie', 3: 'nie', 4: 'nie', 10: 'nie', 6: 'nd', 7: 'nd', 8: 'nd', 9: 'nd', '9a': 'nd', 11: 'nd', 12: 'nd', 13: 'nd' };
  const r = ev(a);
  assert.equal(r.risk.level, 'brak');
  assert.equal(r.risk.provisional, false);
  const csv = Report.toCsv(r, a, { date: 'x' });
  assert.ok(csv.includes('Status wyniku;brak podstaw do oceny'));
  assert.ok(!csv.includes('Status wyniku;kompletny'));
  const b = { 1: 'tak', 2: 'nie', 3: 'nie', 4: 'nie', 10: 'nie', 6: 'tak', 7: 'tak', 8: 'tak', 9: 'tak', '9a': 'tak', 11: 'tak', 12: 'tak', 13: 'tak' };
  assert.ok(Report.toCsv(ev(b), b, { date: 'x' }).includes('Status wyniku;kompletny'));
});

test('R3-1 CSV: pytanie 1 nierozstrzygnięte — jedna nota, bez rekomendacji procedury', () => {
  const a = { 1: 'niewiem', 2: 'tak', 3: 'tak', 10: 'tak', 4: 'tak', 5: 'tak' };
  const csv = Report.toCsv(ev(a), a, { date: 'x' });
  assert.equal(csv.split('Powiadomienie;').length - 1, 1);
  assert.ok(csv.includes('Kwalifikację produktu trzeba potwierdzić'));
  assert.ok(!csv.includes('Kategoria z załącznika I'));
});

test('R3-2 CSV: kategoria nierozstrzygnięta — tylko nota o wstrzymaniu', () => {
  const a = { 1: 'tak', 2: 'niewiem', 3: 'tak', 10: 'tak', 4: 'nie' };
  const csv = Report.toCsv(ev(a), a, { date: 'x' });
  assert.ok(csv.includes('Kategorię produktu trzeba ustalić'));
  assert.ok(!csv.includes('warunek dla wewnętrznej kontroli produkcji'));
  assert.ok(!csv.includes('Uczenie maszynowe w funkcjach bezpieczeństwa.'));
});
