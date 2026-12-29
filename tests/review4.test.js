'use strict';
/* Czwarta recenzja: pierwszeństwo części A a wynik wstępny, zastrzeżenie o maszynie nieukończonej,
   złagodzony komunikat o spójności kwalifikacji, pytanie 13, skrócona nota części B. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Audit = require('../engine/audit.js');
const Data = require('../engine/questions.js');
const Report = require('../engine/report.js');

const OBLIGATIONS = ['6', '7', '8', '9', '9a', '11', '12', '13'];
const ev = (a) => Audit.evaluate(a);
function Q(o) {
  const a = { 1: 'tak', 2: 'tak', 3: 'tak', 4: 'nie', 10: 'tak' };
  OBLIGATIONS.forEach((id) => (a[id] = 'tak'));
  return Object.assign(a, o);
}

test('R4-1: 2 = Tak, niepewne 3 lub 10 — wynik wstępny, Niskie nieostateczne, procedura z części A zachowana', () => {
  ['niewiem', 'czesciowo', 'nd', null].forEach((u) => {
    ['3', '10'].forEach((id) => {
      const a = Q({ 4: 'tak', 5: 'nie' });
      a[id] = u;
      const r = ev(a);
      const tag = id + '/' + u;
      assert.equal(r.qualification.procedure, 'czesc-a', tag);
      assert.ok(r.notices.some((n) => n.id === 'kat-a'), tag);
      assert.equal(r.risk.provisional, true, tag);
      assert.notEqual(r.risk.level, 'niskie', tag);
      assert.ok(r.risk.display.includes('wstępne'), tag);
      assert.ok(Audit.provisionalText(r).includes('pytania ' + id), tag);
    });
  });
  const r = ev(Q({ 4: 'tak', 5: 'nie', 10: 'niewiem' }));
  assert.equal(r.risk.provisional, true);
  assert.equal(r.risk.level, 'srednie');
  assert.ok(r.toVerify.some((v) => v.id === '10'));
});

test('R4-1: niepewne pytanie 2 i 5 (gdy dotyczy) nadal wstępne; pewne 2, 3, 10 — Niskie ostateczne', () => {
  assert.equal(ev(Q({ 2: 'niewiem' })).risk.provisional, true);
  assert.equal(ev(Q({ 4: 'tak', 5: 'niewiem' })).risk.provisional, true);
  const r = ev(Q({ 10: 'nie' }));
  assert.equal(r.risk.provisional, false);
  assert.equal(r.risk.level, 'niskie');
});

test('R4-2: każda rekomendacja procedury ma zastrzeżenie o maszynie nieukończonej (tekst, short, CSV)', () => {
  const cases = [
    ['kat-a', Q({})],
    ['kat-b', Q({ 2: 'nie', 10: 'nie' })],
    ['kat-brak', Q({ 2: 'nie', 3: 'nie', 10: 'nie' })],
    ['ml', Q({})],
    ['kwalifikacja-sprzeczna', Q({ 2: 'nie', 10: 'tak' })],
    ['kategoria-nierozstrzygnieta', Q({ 2: 'niewiem' })],
    ['kwalifikacja-niepewna', Q({ 1: 'niewiem' })]
  ];
  cases.forEach(([id, a]) => {
    const r = ev(a);
    const n = r.notices.find((x) => x.id === id);
    assert.ok(n, id);
    assert.ok(n.text.includes('maszyny nieukończonej') && n.text.includes('doradc'), id + ' text');
    assert.ok(n.short.includes('maszyny nieukończonej') && n.short.includes('doradc'), id + ' short');
    assert.ok(Report.toCsv(r, a).includes('maszyny nieukończonej'), id + ' csv');
  });
});

test('R4-3: 10 = Tak i 2 = Nie — komunikat o sprawdzeniu spójności, nie o pewnym błędzie; procedura wstrzymana', () => {
  const r = ev(Q({ 2: 'nie', 10: 'tak' }));
  const n = r.notices.find((x) => x.id === 'kwalifikacja-sprzeczna');
  assert.ok(n.text.includes('sprawdzić spójność kwalifikacji'));
  assert.ok(n.text.includes('załącznik I część A pkt 5 i 6'));
  assert.ok(!/wykluczają/.test(n.text));
  assert.ok(n.short.includes('spójność'));
  assert.equal(r.notices.some((x) => ['kat-a', 'kat-b', 'kat-brak', 'ml'].includes(x.id)), false);
});

test('R4-4: pytanie 13 — „Nie dotyczy” tylko gdy żadna część nie ma zastosowania', () => {
  const q = Data.QUESTIONS.find((x) => x.id === '13');
  assert.ok(q.naHint.includes('żadna część pytania'));
  assert.ok(q.naHint.includes('nie używa autonomicznych maszyn mobilnych'));
  assert.ok(q.naHint.includes('współistnienie ludzi z maszyną we wspólnej przestrzeni'));
  assert.ok(!q.hint.includes('Maszyny stacjonarne — odpowiedz'));
  assert.ok(q.action.includes('właściwą dla trybu autonomicznego'));
  assert.ok(q.check.includes('właściwą dla trybu autonomicznego'));
});

test('R4-5: skrócona nota części B zawiera warunek objęcia wszystkich odpowiednich zasadniczych wymagań', () => {
  const n = ev(Q({ 2: 'nie', 10: 'nie' })).notices.find((x) => x.id === 'kat-b');
  assert.ok(n.short.includes('wszystkie odpowiednie zasadnicze wymagania'));
});
