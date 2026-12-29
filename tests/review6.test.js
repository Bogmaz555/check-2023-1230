'use strict';
/* Szósta recenzja, P1: warunkowa podpowiedź pytań 2 i 10 oraz pełny warunek „moduł A”. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Audit = require('../engine/audit.js');
const Report = require('../engine/report.js');
const Data = require('../engine/questions.js');

const OBLIGATIONS = ['6', '7', '8', '9', '9a', '11', '12', '13'];
function Q(o) {
  const a = { 1: 'tak', 2: 'nie', 3: 'nie', 4: 'nie', 10: 'nie' };
  OBLIGATIONS.forEach((id) => (a[id] = 'tak'));
  return Object.assign(a, o);
}
const QS = Data.QUESTIONS || Data;
const byId = (id) => QS.find((q) => q.id === id);

test('R6-1: podpowiedzi pytań 2 i 10 są warunkowe, a tekst pytania 10 bez zmian', () => {
  ['2', '10'].forEach((id) => {
    const h = byId(id).hint;
    assert.ok(/Warunkowo/.test(h) && /pytanie 1 = „Tak”/.test(h) && /wstrzymana/.test(h), id);
    assert.ok(/sprzecznych/.test(h) && /nierozstrzygniętym zakresie/.test(h), id);
  });
  assert.equal(
    byId('10').text,
    'Czy maszyna albo jej element bezpieczeństwa ma całkowicie lub częściowo samozmieniające się zachowanie z wykorzystaniem uczenia maszynowego i zapewnia funkcje bezpieczeństwa?'
  );
});

test('R6-2: żadna podpowiedź o jednostce notyfikowanej nie jest bezwarunkowa', () => {
  QS.forEach((q) => {
    if (/jednostki notyfikowanej/.test(q.hint || '')) assert.ok(/Warunkowo/.test(q.hint), q.id);
  });
});

test('R6-3: komunikat o kategorii podaje pełny warunek modułu A (pełny i skrócony) dla każdej odpowiedzi 10', () => {
  ['niewiem', 'czesciowo', 'nd', null].forEach((u) => {
    const r = Audit.evaluate(Q({ 10: u }));
    const n = r.notices.find((x) => x.id === 'kategoria-nierozstrzygnieta');
    assert.ok(n, String(u));
    assert.ok(n.text.includes('potwierdzonego zakresu (pytanie 1 = „Tak”) oraz pewnego „Nie” na pytania 2, 3 i 10'), String(u));
    assert.ok(n.short.includes('pyt. 1 = „Tak” oraz pewnego „Nie” na pyt. 2, 3 i 10'), String(u));
    assert.ok(!/braku „Tak”/.test(n.text + n.short), String(u));
    assert.equal(r.notices.some((x) => x.id === 'kat-brak'), false, String(u));
  });
  assert.ok(Audit.evaluate(Q({ 10: 'nie' })).notices.some((x) => x.id === 'kat-brak'));
});

test('R6-4: przy nierozstrzygniętym pytaniu 1 i sprzeczności 2/10 brak odsyłacza do nieistniejącej noty', () => {
  ['niewiem', 'czesciowo', 'nd', null].forEach((q1) => {
    const a = Q({ 1: q1, 2: 'nie', 10: 'tak' });
    const r = Audit.evaluate(a);
    const t = Audit.provisionalText(r);
    assert.ok(t.includes('pytania 2 i 10'), String(q1));
    assert.ok(!t.includes('zob. komunikat'), String(q1));
    assert.ok(!Report.toCsv(r, a, { date: 'x' }).includes('zob. komunikat'), String(q1));
  });
  const r = Audit.evaluate(Q({ 2: 'nie', 10: 'tak' }));
  assert.ok(Audit.provisionalText(r).includes('zob. komunikat'));
  assert.ok(r.notices.some((n) => n.id === 'kwalifikacja-sprzeczna'));
});

test('R6-5: README zawiera ujednolicony warunek i zakres podpowiedzi 11–13', () => {
  const md = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(md.includes('pytanie 1 = „Tak”) oraz pewnym „Nie” na pytania 2, 3 i 10'));
  assert.ok(!/braku „Tak” na pytanie 10/.test(md));
  assert.ok(md.includes('(11–13) mówi, kiedy wybrać'));
});
