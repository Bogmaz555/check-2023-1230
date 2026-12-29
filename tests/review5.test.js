'use strict';
/* Piąta recenzja, P1-01: komunikat o pierwszeństwie części A tylko przy ustalonej procedurze z części A. */
const test = require('node:test');
const assert = require('node:assert/strict');
const Audit = require('../engine/audit.js');
const Report = require('../engine/report.js');

const OBLIGATIONS = ['6', '7', '8', '9', '9a', '11', '12', '13'];
const ev = (a) => Audit.evaluate(a);
function Q(o) {
  const a = { 1: 'tak', 2: 'tak', 3: 'tak', 4: 'nie', 10: 'tak' };
  OBLIGATIONS.forEach((id) => (a[id] = 'tak'));
  return Object.assign(a, o);
}
const LEAK = 'procedura wynika z części A';
const UNRESOLVED_1 = ['niewiem', 'czesciowo', 'nd', null];
const UNCERTAIN = ['niewiem', 'czesciowo', 'nd', null];

test('R5-1: pytanie 1 nierozstrzygnięte, 2 = Tak, niepewne 3 lub 10 — brak komunikatu o części A (wynik, wydruk/ekran, CSV)', () => {
  UNRESOLVED_1.forEach((q1) => {
    ['3', '10'].forEach((id) => {
      UNCERTAIN.forEach((u) => {
        const a = Q({ 1: q1, 2: 'tak' });
        a[id] = u;
        const r = ev(a);
        const tag = '1=' + q1 + ' ' + id + '=' + u;
        assert.equal(r.qualification.procedure, 'zakres-nierozstrzygniety', tag);
        assert.equal(r.risk.provisional, true, tag);
        const t = Audit.provisionalText(r);
        assert.ok(!t.includes(LEAK) && !t.includes('części A'), tag + ' ekran/wydruk');
        assert.ok(t.includes('pytanie 1'), tag);
        assert.ok(!Report.toCsv(r, a).includes(LEAK), tag + ' csv');
        assert.equal(r.notices.some((n) => ['kat-a', 'kat-b', 'kat-brak', 'ml'].includes(n.id)), false, tag);
      });
    });
  });
});

test('R5-2: pytanie 1 = Nie, 2 = Tak, niepewne 3 lub 10 — brak rekomendacji i komunikatu o części A', () => {
  ['3', '10'].forEach((id) => {
    UNCERTAIN.forEach((u) => {
      const a = Q({ 1: 'nie', 2: 'tak' });
      a[id] = u;
      const r = ev(a);
      const tag = '1=nie ' + id + '=' + u;
      assert.ok(!Audit.provisionalText(r).includes(LEAK), tag);
      assert.ok(!Report.toCsv(r, a).includes(LEAK), tag + ' csv');
      assert.equal(r.notices.some((n) => ['kat-a', 'kat-b', 'kat-brak', 'ml'].includes(n.id)), false, tag);
    });
  });
});

test('R5-3: pytanie 1 = Tak, 2 = Tak, niepewne 3 lub 10 — komunikat o części A zachowany (wynik, CSV)', () => {
  ['3', '10'].forEach((id) => {
    UNCERTAIN.forEach((u) => {
      const a = Q({});
      a[id] = u;
      const r = ev(a);
      const tag = id + '=' + u;
      assert.equal(r.qualification.procedure, 'czesc-a', tag);
      assert.ok(Audit.provisionalText(r).includes(LEAK), tag);
      assert.ok(Report.toCsv(r, a).includes(LEAK), tag + ' csv');
    });
  });
});
