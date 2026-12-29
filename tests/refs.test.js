'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Data = require('../engine/questions.js');
const Audit = require('../engine/audit.js');

const ROOT = path.join(__dirname, '..');

/* Dozwolony zbiór odwołań: wyłącznie te, które występują w specyfikacji prawnej projektu. */
const ALLOWED_REFS = new Set([
  'art. 2 ust. 1',
  'art. 3 pkt 1',
  'art. 3 pkt 3',
  'art. 3 pkt 10',
  'art. 3 pkt 16',
  'art. 3 pkt 16 lit. a',
  'art. 3 pkt 16 lit. b',
  'art. 3 pkt 36',
  'art. 6 ust. 1',
  'art. 10',
  'art. 10 ust. 3',
  'art. 10 ust. 7',
  'art. 10 ust. 8',
  'art. 18',
  'art. 21',
  'art. 25 ust. 2',
  'art. 25 ust. 3',
  'art. 25 ust. 4',
  'art. 54',
  'zał. I część A',
  'zał. I część A pkt 5',
  'zał. I część A pkt 6',
  'zał. I część B',
  'zał. III',
  'zał. III pkt 1.1.6',
  'zał. III pkt 1.1.6 lit. f',
  'zał. III pkt 1.1.6 lit. g',
  'zał. III pkt 1.1.9',
  'zał. III pkt 1.2.1',
  'zał. III pkt 1.2.6',
  'zał. III pkt 1.3.7',
  'zał. III pkt 1.3.7 lit. a',
  'zał. III pkt 1.3.7 lit. b',
  'zał. III pkt 3.2.4',
  'zał. III pkt 3.6.3.3',
  'zał. V część A'
]);

const ALLOWED_ARTICLES = new Set(['2', '3', '6', '8', '10', '18', '21', '25', '51', '52', '54']);
const ALLOWED_ART_UST = new Set([
  '2 ust. 1', '6 ust. 1', '10 ust. 3', '10 ust. 7', '10 ust. 8', '25 ust. 2', '25 ust. 3', '25 ust. 4', '51 ust. 2', '52 ust. 1'
]);
const ALLOWED_ART3_PKT = new Set(['1', '3', '10', '16', '36']);
const ALLOWED_ANNEXES = new Set(['I', 'III', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']);
const ALLOWED_DOTTED = new Set(['1.1.6', '1.1.9', '1.2.1', '1.2.6', '1.3.7', '3.2.4', '3.6.3.3']);
const ALLOWED_MODULES = new Set(['A', 'B', 'C', 'G', 'H']);

function collectTexts() {
  const texts = [];
  Data.QUESTIONS.forEach((q) => {
    [q.text, q.basis, q.title, q.short, q.hint, q.naHint, q.action, q.check].forEach((t) => t && texts.push(t));
    (q.explain || []).forEach((t) => texts.push(t));
  });
  Data.BLOCKS.forEach((b) => texts.push(b.title, b.basis));
  // powiadomienia i luki z silnika dla wszystkich odpowiedzi, które je generują
  const r = Audit.evaluate({ 2: 'tak', 3: 'tak', 10: 'tak', 4: 'tak', 5: 'tak' });
  r.notices.forEach((n) => texts.push(n.title, n.text));
  const r2 = Audit.evaluate({ 2: 'nie', 3: 'nie', 4: 'tak', 5: 'nie' });
  r2.notices.forEach((n) => texts.push(n.title, n.text));
  texts.push(Data.TRANSITION_NOTE, Data.DELEGATED_NOTE);
  return texts;
}

test('każde odwołanie strukturalne pytania należy do dozwolonego zbioru ze specyfikacji', () => {
  Data.QUESTIONS.forEach((q) => {
    assert.ok(q.refs.length > 0, q.id);
    q.refs.forEach((ref) => assert.ok(ALLOWED_REFS.has(ref), 'niedozwolone odwołanie: ' + ref + ' (pytanie ' + q.id + ')'));
  });
  Audit.evaluate({ 2: 'tak', 3: 'tak', 10: 'tak', 4: 'tak', 5: 'tak', 2.5: 'x' }).notices.forEach((n) =>
    n.refs.forEach((ref) => assert.ok(ALLOWED_REFS.has(ref) || /^art\. 25 ust\. [234]$/.test(ref), ref))
  );
});

test('odwołania w tekstach (artykuły, ustępy, załączniki, punkty) występują w specyfikacji', () => {
  const all = collectTexts().join('\n');

  for (const m of all.matchAll(/[Aa]rt\.\s*(\d+)(?:\s*ust\.\s*(\d+))?/g)) {
    assert.ok(ALLOWED_ARTICLES.has(m[1]), 'artykuł spoza specyfikacji: ' + m[0]);
    if (m[2]) assert.ok(ALLOWED_ART_UST.has(m[1] + ' ust. ' + m[2]), 'ustęp spoza specyfikacji: ' + m[0]);
  }
  for (const m of all.matchAll(/art\.\s*3\s*pkt\s*(\d+)/g)) {
    assert.ok(ALLOWED_ART3_PKT.has(m[1]), 'definicja spoza specyfikacji: ' + m[0]);
  }
  for (const m of all.matchAll(/(?:zał\.|załącznik(?:a|u|i|ów)?)\s*([IVX]+)\b/g)) {
    assert.ok(ALLOWED_ANNEXES.has(m[1]), 'załącznik spoza specyfikacji: ' + m[0]);
  }
  for (const m of all.matchAll(/pkt\s*(\d+\.\d+(?:\.\d+)*)/g)) {
    assert.ok(ALLOWED_DOTTED.has(m[1]), 'punkt załącznika III spoza specyfikacji: ' + m[0]);
  }
  for (const m of all.matchAll(/moduł\s+([A-Z])\b/g)) {
    assert.ok(ALLOWED_MODULES.has(m[1]), 'moduł spoza specyfikacji: ' + m[0]);
  }
});

test('tytuł pkt 1.1.9 załącznika III to „Zabezpieczenie przed uszkodzeniem”', () => {
  const q8 = Data.QUESTIONS.find((q) => q.id === '8');
  assert.ok(q8.basis.includes('1.1.9 „Zabezpieczenie przed uszkodzeniem”'));
  const all = collectTexts().join('\n');
  assert.ok(!/Ochrona przed korupcją/i.test(all));
});

test('treści niezweryfikowane nie występują jako fakt; akt delegowany jest obszarem do potwierdzenia', () => {
  assert.ok(Data.DELEGATED_NOTE.includes('do potwierdzenia z doradcą'));
  const all = collectTexts().join('\n');
  assert.ok(!/NIEZWERYFIKOWANE/.test(all));
});

test('stopka zastrzeżeń jest dosłowna w danych i w index.html (w cudzysłowie)', () => {
  const expected =
    'Ten test ma charakter wyłącznie informacyjny i służy wstępnej samoocenie. Nie stanowi porady prawnej ani opinii prawnej, nie jest oceną zgodności w rozumieniu rozporządzenia (UE) 2023/1230 i nie zastępuje oceny producenta, badania przez jednostkę notyfikowaną ani konsultacji z prawnikiem lub specjalistą ds. bezpieczeństwa maszyn. Wynik zależy od odpowiedzi użytkownika i nie przesądza o zgodności konkretnej maszyny. Podstawą pytań jest rozporządzenie Parlamentu Europejskiego i Rady (UE) 2023/1230 z dnia 14 czerwca 2023 r. (Dz.U. UE L 165 z 29.6.2023, s. 1), ze sprostowaniem w Dz.U. UE L 169 z 4.7.2023, s. 35, oraz zmianami wprowadzonymi rozporządzeniami (UE) 2024/2748 i (UE) 2026/1744, a także sprostowaniem z 18.11.2026 (Dz.U. UE L 2026/90989). Rozporządzenie stosuje się od 20 stycznia 2027 r. Stan prawny na 29 grudnia 2026 r. Źródło: EUR-Lex.';
  assert.equal(Data.DISCLAIMER, expected);
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('„' + expected + '”'));
  const fixed = 'Od 20 stycznia 2027 r. rozporządzenie (UE) 2023/1230 stosuje się zamiast dyrektywy 2006/42/WE.';
  assert.equal(Data.FIXED_MESSAGE, fixed);
  assert.ok(html.includes(fixed));
});

test('index.html: w katalogu głównym, tylko ścieżki względne ./, żadnych src/href zaczynających się od „/”', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/\b(?:src|href|action|poster)\s*=\s*"([^"]*)"/gi)].map((m) => m[1]);
  assert.ok(refs.length >= 5);
  refs.forEach((r) => {
    if (r.startsWith('#')) return;
    assert.ok(r.startsWith('./'), 'ścieżka nie jest względna ./ : ' + r);
    assert.ok(!r.startsWith('/'), r);
    assert.ok(!/^[a-z]+:\/\//i.test(r), r);
    assert.ok(fs.existsSync(path.join(ROOT, r)), 'brak pliku: ' + r);
  });
  assert.ok(!/(?:src|href)\s*=\s*"\/(?!\/)/i.test(html));
  assert.ok(!/(?:src|href)\s*=\s*'\//i.test(html));
  assert.ok(!/https?:\/\//i.test(html.replace(/<p[^>]*class="disclaimer"[\s\S]*?<\/p>/, '')));
});

test('kod aplikacji nie sięga do /api ani do zasobów zewnętrznych i nie używa ścieżek bezwzględnych', () => {
  ['assets/app.js', 'engine/audit.js', 'engine/report.js', 'engine/questions.js'].forEach((f) => {
    // przestrzeń nazw XML SVG nie jest adresem zasobu
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8').replace('http://www.w3.org/2000/svg', '');
    assert.ok(!/fetch\s*\(/.test(src), f + ': fetch');
    assert.ok(!/XMLHttpRequest/.test(src), f + ': XHR');
    assert.ok(!/['"`]\/api/.test(src), f + ': /api');
    assert.ok(!/https?:\/\//.test(src), f + ': adres zewnętrzny');
  });
  const css = fs.readFileSync(path.join(ROOT, 'assets/styles.css'), 'utf8');
  assert.ok(!/url\(\s*['"]?\//.test(css));
  assert.ok(!/@import|https?:\/\//.test(css));
});

test('czystość repozytorium: brak prywatnych ścieżek i nazw własnych w plikach', () => {
  const files = ['index.html', 'server.py', 'README.md', 'LICENSE', 'assets/app.js', 'assets/styles.css', 'engine/audit.js', 'engine/report.js', 'engine/questions.js'];
  // wzorce składane z fragmentów, aby sam test nie zawierał zakazanych ciągów
  const forbidden = [['/ho', 'me/'], ['/work', 'space/'], ['/t', 'mp/'], ['KU', 'KA'], ['spec', '-czesc']].map((p) => new RegExp(p.join(''), 'i'));
  files.forEach((f) => {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) return;
    const src = fs.readFileSync(p, 'utf8');
    forbidden.forEach((re) => assert.ok(!re.test(src), f + ' zawiera ' + re));
  });
});
