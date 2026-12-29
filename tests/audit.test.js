'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Audit = require('../engine/audit.js');
const Data = require('../engine/questions.js');

const OBLIGATIONS = ['6', '7', '8', '9', '9a', '11', '12', '13'];
const CRITICAL = ['6', '7', '8', '9'];

function all(answer, ids = OBLIGATIONS) {
  const a = {};
  ids.forEach((id) => (a[id] = answer));
  return a;
}
const ev = (a) => Audit.evaluate(a);
// Komplet odpowiedzi kwalifikacyjnych bez skutków (kwalifikacja rozstrzygnięta, brak kategorii).
const QUAL_DONE = { 1: 'tak', 2: 'nie', 3: 'nie', 4: 'nie', 10: 'nie' };
const full = (a) => Object.assign({}, QUAL_DONE, a);

test('struktura: 14 pozycji w 5 blokach, pytanie 9a w bloku 4', () => {
  assert.equal(Data.QUESTIONS.length, 14);
  assert.equal(Data.BLOCKS.length, 5);
  assert.equal(Data.QUESTIONS.find((q) => q.id === '9a').block, 4);
  assert.deepEqual(
    Data.QUESTIONS.filter((q) => q.critical).map((q) => q.id),
    CRITICAL
  );
  assert.deepEqual(
    Data.QUESTIONS.filter((q) => q.kind === 'obligation').map((q) => q.id),
    OBLIGATIONS
  );
});

test('punktacja: same Tak = 100%, ryzyko niskie przy komplecie odpowiedzi', () => {
  const r = ev(full(all('tak')));
  assert.equal(r.score.percent, 100);
  assert.equal(r.risk.level, 'niskie');
  assert.equal(r.redFlags.length, 0);
  assert.equal(r.risk.provisional, false);
});

test('punktacja: Tak=1, Częściowo=0,5, Nie=0, Nie wiem=0', () => {
  const r = ev({ 11: 'tak', 12: 'czesciowo', 13: 'nie', 9: 'niewiem' });
  assert.equal(r.score.points, 1.5);
  assert.equal(r.score.applicable, 4);
  assert.equal(r.score.percent, 37.5);
});

test('P1-01: 8 × Tak przy pustych pytaniach kwalifikacyjnych — wynik wstępny, nie „niskie”', () => {
  const r = ev(all('tak'));
  assert.equal(r.score.percent, 100);
  assert.equal(r.risk.provisional, true);
  assert.notEqual(r.risk.level, 'niskie');
  assert.equal(r.risk.display, 'Średnie (wstępne)');
  assert.equal(r.progress.unanswered, 6);
  assert.equal(r.qualification.gateUnresolved, true);
});

test('P1-01: pytanie 1 = Nie wiem / Częściowo — niskie nie jest ostateczne, nawet przy komplecie odpowiedzi', () => {
  ['niewiem', 'czesciowo'].forEach((g) => {
    const r = ev(full(Object.assign(all('tak'), { 1: g })));
    assert.equal(r.progress.unanswered, 0);
    assert.equal(r.risk.provisional, true);
    assert.equal(r.risk.level, 'srednie');
    assert.ok(r.risk.display.includes('wstępne'));
    assert.ok(r.risk.reasons.join(' ').includes('pytanie 1'));
  });
});

test('P1-01: komplet odpowiedzi i pytanie 1 = Tak daje ostateczne niskie', () => {
  const r = ev(full(all('tak')));
  assert.equal(r.risk.level, 'niskie');
  assert.equal(r.risk.provisional, false);
  assert.equal(r.risk.display, 'Niskie');
  assert.equal(r.progress.unanswered, 0);
});

test('P1-01: wysokie przy braku odpowiedzi kwalifikacyjnych też jest oznaczone jako wstępne', () => {
  const r = ev({ 6: 'nie' });
  assert.equal(r.risk.level, 'wysokie');
  assert.equal(r.risk.provisional, true);
  assert.ok(r.risk.display.endsWith('(wstępne)'));
});

test('Nie dotyczy wyłączone z mianownika', () => {
  const r = ev({ 6: 'tak', 7: 'tak', 11: 'nd', 12: 'nd', 13: 'nd' });
  assert.equal(r.score.applicable, 2);
  assert.equal(r.score.percent, 100);
});

test('P1-02: tylko pytanie 6 = Nie dotyczy — brak danych, nie „brak zastosowania”', () => {
  const r = ev({ 6: 'nd' });
  assert.equal(r.score.state, 'brak-danych');
  assert.equal(r.score.percent, null);
  assert.equal(r.risk.level, 'brak');
  assert.equal(r.risk.display, 'Nie oceniono');
  const msg = 'Dotychczas wszystkie udzielone odpowiedzi to „Nie dotyczy”. Uzupełnij pozostałe pytania.';
  assert.ok(Audit.scoreText(r).includes(msg));
  assert.ok(r.risk.reasons.includes(msg));
  assert.ok(!Audit.scoreText(r).includes('Brak pytań mających zastosowanie'));
  assert.ok(!/%|NaN/.test(Audit.scoreText(r)));
  assert.ok(!/%/.test(r.risk.reasons.join(' ')));
});

test('P1-02: brak zastosowania dopiero gdy wszystkie 8 punktowanych ma odpowiedź', () => {
  const seven = ev(all('nd', OBLIGATIONS.slice(0, 7)));
  assert.equal(seven.score.state, 'brak-danych');
  assert.equal(ev(all('nd')).score.state, 'brak-zastosowania');
});

test('wszystkie odpowiedzi Nie dotyczy: brak pytań mających zastosowanie, bez NaN i bez 0%', () => {
  const r = ev(full(all('nd')));
  assert.equal(r.score.percent, null);
  assert.equal(r.score.state, 'brak-zastosowania');
  assert.ok(Audit.scoreText(r).startsWith('Brak pytań mających zastosowanie'));
  assert.equal(Audit.scoreText(ev(full(all('nd')))), 'Brak pytań mających zastosowanie');
  assert.ok(!/NaN|0%/.test(Audit.scoreText(r)));
  assert.equal(r.risk.level, 'brak');
  assert.ok(r.risk.reasons.join(' ').includes('Brak pytań mających zastosowanie'));
  assert.ok(!JSON.stringify(r).includes('NaN'));
});

test('przy każdym pytaniu dostępnych jest wszystkie 5 odpowiedzi', () => {
  Data.QUESTIONS.forEach((q) => {
    assert.deepEqual([...q.allowed].sort(), ['czesciowo', 'nd', 'nie', 'niewiem', 'tak'], q.id);
  });
  Data.QUESTIONS.forEach((q) => {
    ['tak', 'czesciowo', 'nie', 'nd', 'niewiem'].forEach((a) => {
      assert.deepEqual(ev({ [q.id]: a }).invalid, [], q.id + '/' + a);
    });
  });
});

test('Nie dotyczy przy dowolnym obowiązku wyłącza go z mianownika', () => {
  const r = ev({ 6: 'nd', 7: 'tak' });
  assert.deepEqual(r.invalid, []);
  assert.equal(r.score.applicable, 1);
  assert.equal(r.score.percent, 100);
});

test('wszystkie 8 pytań punktowanych = Nie dotyczy: „Brak pytań mających zastosowanie”, bez NaN, 0% i oceny ryzyka', () => {
  const r = ev(all('nd'));
  assert.equal(r.score.state, 'brak-zastosowania');
  assert.equal(r.score.percent, null);
  assert.ok(Audit.scoreText(r).startsWith('Brak pytań mających zastosowanie'));
  assert.equal(r.risk.level, 'brak');
  assert.equal(r.risk.label, 'Nie oceniono');
  assert.equal(r.redFlags.length, 0);
  assert.equal(r.gaps.length, 0);
  assert.ok(!JSON.stringify(r).includes('NaN'));
  assert.ok(!/0%/.test(Audit.scoreText(r)));
});

test('Nie dotyczy przy pytaniu kwalifikacyjnym nie daje powiadomień, luk ani wpływu na wynik', () => {
  const base = ev({ 6: 'tak', 7: 'nie' });
  const r = ev({ 6: 'tak', 7: 'nie', 1: 'nd', 2: 'nd', 3: 'nd', 4: 'nd', 5: 'nd', 10: 'nd' });
  assert.equal(r.mode, 'normalny');
  assert.equal(r.score.percent, base.score.percent);
  // Pytanie 1 = Nie dotyczy: jedyna nota to wstrzymanie rekomendacji do potwierdzenia kwalifikacji.
  assert.deepEqual(r.notices.map((n) => n.id), ['kwalifikacja-niepewna']);
  const r2 = ev({ 6: 'tak', 7: 'nie', 1: 'tak', 2: 'nd', 3: 'nd', 4: 'nd', 5: 'nd', 10: 'nd' });
  assert.deepEqual(r2.notices.map((n) => n.id), ['kategoria-nierozstrzygnieta', 'modyfikacja-nierozstrzygnieta']);
  assert.equal(r.toVerify.length, 0);
});

test('Częściowo przy pytaniu kwalifikacyjnym: do weryfikacji z opisem, bez punktów, bez luki i flagi', () => {
  [1, 2, 3, 4, 5, 10].forEach((id) => {
    const base = ev({ 6: 'tak', 7: 'nie' });
    const r = ev({ 6: 'tak', 7: 'nie', [id]: 'czesciowo' });
    assert.equal(r.score.points, base.score.points, 'pytanie ' + id);
    assert.equal(r.score.applicable, base.score.applicable);
    assert.equal(r.gaps.length, base.gaps.length);
    assert.equal(r.redFlags.length, base.redFlags.length);
    const v = r.toVerify.find((x) => x.id === String(id));
    assert.ok(v, 'pytanie ' + id + ' na liście do weryfikacji');
    assert.equal(v.answerLabel, 'Częściowo');
    assert.ok(v.note.includes('nie jest brakiem obowiązku'));
  });
});

test('pytanie 1 = Częściowo: produkt nie jest poza zakresem, jest uwaga o doprecyzowaniu kwalifikacji', () => {
  const r = ev({ 1: 'czesciowo', 6: 'tak' });
  assert.deepEqual(r.notices.map((x) => x.id), ['kwalifikacja-niepewna']);
  assert.equal(r.mode, 'normalny');
  assert.equal(r.score.percent, 100);
  const n = r.notices.find((x) => x.id === 'kwalifikacja-niepewna');
  assert.ok(n && /potwierdz/.test(n.text));
  assert.ok(r.toVerify.some((v) => v.id === '1'));
});

test('pytanie 5: automatyczne Nie dotyczy przy pytaniu 4 = Nie, a ręczne Nie dotyczy działa przy 4 = Tak', () => {
  assert.equal(ev({ 4: 'nie', 5: 'tak' }).effective['5'], 'nd');
  const r = ev({ 4: 'tak', 5: 'nd' });
  assert.equal(r.effective['5'], 'nd');
  assert.ok(!r.notices.some((n) => n.id === 'modyfikacja' || n.id === 'zmiana-nieistotna'));
  assert.deepEqual(r.invalid, []);
});

test('brak odpowiedzi: brak wyniku, brak udawania pełnego wyniku', () => {
  const r = ev({});
  assert.equal(r.score.percent, null);
  assert.equal(r.score.state, 'brak-odpowiedzi');
  assert.equal(r.progress.answered, 0);
  assert.equal(r.progress.total, 14);
  assert.equal(r.risk.level, 'brak');
  assert.equal(Audit.scoreText(r), 'Brak odpowiedzi na pytania o obowiązki');
  assert.equal(r.gaps.length, 0);
});

test('pytania bez odpowiedzi: wynik tylko z odpowiedzianych, poziom wstępny i nie niższy niż średni', () => {
  const r = ev({ 6: 'tak', 7: 'tak' });
  assert.equal(r.score.percent, 100);
  assert.equal(r.progress.scoredAnswered, 2);
  assert.equal(r.progress.scoredUnanswered, 6);
  assert.equal(r.risk.provisional, true);
  assert.equal(r.risk.level, 'srednie');
});

test('progi ryzyka: od 80% niskie, od 50% średnie, poniżej wysokie (bez czerwonych flag)', () => {
  // Pytania z „Nie dotyczy” pozwalają dobrać mianownik; niekrytyczne: 9a, 11, 12, 13.
  const exact80 = ev(full({ 6: 'tak', 7: 'tak', 8: 'tak', 9: 'tak', '9a': 'nie', 11: 'nd', 12: 'nd', 13: 'nd' }));
  assert.equal(exact80.score.percent, 80);
  assert.equal(exact80.risk.level, 'niskie');

  const under80 = ev(full({ 6: 'tak', 7: 'tak', 8: 'tak', 9: 'czesciowo', '9a': 'tak', 11: 'tak', 12: 'tak', 13: 'czesciowo' }));
  assert.equal(under80.score.percent, 87.5);
  assert.equal(under80.risk.level, 'niskie');

  const mid = ev({ 6: 'tak', 7: 'tak', 8: 'tak', 9: 'czesciowo', '9a': 'nie', 11: 'czesciowo', 12: 'nd', 13: 'nd' });
  // (1+1+1+.5+0+.5)/6 = 4/6 = 66,7
  assert.equal(mid.score.percent, 66.7);
  assert.equal(mid.risk.level, 'srednie');

  const exact50 = ev({ 11: 'tak', 12: 'nie' });
  assert.equal(exact50.score.percent, 50);
  assert.equal(exact50.risk.level, 'srednie');

  const under50 = ev({ 11: 'nie', 12: 'nie', 13: 'tak' });
  assert.equal(under50.score.percent, 33.3);
  assert.equal(under50.risk.level, 'wysokie');

  const just79 = ev({ 6: 'tak', 7: 'tak', 8: 'tak', 9: 'tak', '9a': 'czesciowo', 11: 'czesciowo', 12: 'czesciowo', 13: 'czesciowo' });
  assert.equal(just79.score.percent, 75);
  assert.equal(just79.risk.level, 'srednie');
});

test('czerwona flaga: Nie na pytaniu krytycznym podnosi ryzyko do wysokiego mimo wysokiego %', () => {
  const a = all('tak');
  a['7'] = 'nie';
  const r = ev(a);
  assert.equal(r.score.percent, 87.5);
  assert.equal(r.redFlags.length, 1);
  assert.equal(r.redFlags[0].id, '7');
  assert.equal(r.risk.level, 'wysokie');
  assert.ok(r.risk.reasons.join(' ').includes('Czerwona flaga'));
});

test('czerwone flagi tylko dla pytań krytycznych; Nie na niekrytycznym to zwykła luka', () => {
  const a = all('tak');
  a['9a'] = 'nie';
  a['13'] = 'nie';
  const r = ev(a);
  assert.equal(r.redFlags.length, 0);
  assert.equal(r.gaps.length, 2);
  assert.ok(r.gaps.every((g) => g.group === 'nie'));
  CRITICAL.forEach((id) => {
    const rr = ev({ [id]: 'nie' });
    assert.equal(rr.redFlags.length, 1, id);
    assert.equal(rr.risk.level, 'wysokie', id);
  });
});

test('Częściowo na pytaniu krytycznym nie jest czerwoną flagą, ale trafia na listę luk', () => {
  const r = ev(Object.assign(all('tak'), { 6: 'czesciowo' }));
  assert.equal(r.redFlags.length, 0);
  assert.equal(r.gaps.length, 1);
  assert.equal(r.gaps[0].group, 'czesciowo');
});

test('sortowanie luk: czerwone flagi → Nie → Częściowo (w grupie: krytyczne, potem numer)', () => {
  const r = ev({ 6: 'czesciowo', 7: 'nie', '9a': 'nie', 8: 'nie', 11: 'czesciowo', 12: 'nie', 13: 'tak', 9: 'tak' });
  assert.deepEqual(
    r.gaps.map((g) => g.group),
    ['flaga', 'flaga', 'nie', 'nie', 'czesciowo', 'czesciowo']
  );
  assert.deepEqual(
    r.gaps.map((g) => g.id),
    ['7', '8', '9a', '12', '6', '11']
  );
});

test('każda luka ma odwołanie i konkretne działanie', () => {
  const r = ev(all('nie'));
  assert.equal(r.gaps.length, 8);
  r.gaps.forEach((g) => {
    assert.ok(g.refs.length > 0, g.id);
    assert.ok(g.action.length > 30, g.id);
    assert.ok(g.basis.length > 3, g.id);
  });
});

test('„Nie wiem”: 0 punktów, osobna lista do weryfikacji, nie jest luką ani flagą', () => {
  const r = ev({ 6: 'tak', 7: 'niewiem', 11: 'niewiem' });
  assert.equal(r.score.points, 1);
  assert.equal(r.score.applicable, 3);
  assert.equal(r.toVerify.length, 2);
  assert.equal(r.gaps.length, 0);
  assert.equal(r.redFlags.length, 0);
  assert.deepEqual(
    r.toVerify.map((v) => v.id),
    ['7', '11']
  );
});

test('„Nie wiem” przy obowiązku krytycznym nie pozwala na niskie ryzyko', () => {
  const a = all('tak');
  a['8'] = 'niewiem';
  const r = ev(a);
  assert.equal(r.score.percent, 87.5);
  assert.equal(r.risk.level, 'srednie');
});

test('logika warunkowa: pytanie 4 = Nie → pytanie 5 = Nie dotyczy (nawet gdy podano inną odpowiedź)', () => {
  const r = ev({ 4: 'nie', 5: 'tak' });
  assert.equal(r.effective['5'], 'nd');
  assert.equal(r.notices.find((n) => n.id === 'modyfikacja'), undefined);
  assert.equal(r.progress.answered, 2);
});

test('istotna modyfikacja: 4 = Tak i 5 = Tak → powiadomienie o art. 18; 5 = Nie → brak', () => {
  const t = ev({ 1: 'tak', 4: 'tak', 5: 'tak' });
  const n = t.notices.find((x) => x.id === 'modyfikacja');
  assert.ok(n);
  assert.ok(n.text.includes('Art. 18'));
  assert.ok(n.text.includes('20 stycznia 2027'));
  // powiadomienie nie zmienia punktacji ani poziomu ryzyka
  assert.equal(t.redFlags.length, 0);
  assert.equal(t.score.state, 'brak-odpowiedzi');
  const f = ev({ 1: 'tak', 4: 'tak', 5: 'nie' });
  assert.equal(f.notices.find((x) => x.id === 'modyfikacja'), undefined);
  assert.ok(f.notices.find((x) => x.id === 'zmiana-nieistotna'));
});

test('pytania klasyfikacyjne nie wchodzą do punktacji ani do luk; „Tak” nie jest brakiem', () => {
  const base = ev({ 6: 'tak', 7: 'tak' });
  const withClass = ev({ 1: 'tak', 6: 'tak', 7: 'tak', 2: 'tak', 3: 'tak', 10: 'tak', 4: 'tak', 5: 'tak' });
  assert.equal(withClass.score.percent, base.score.percent);
  assert.equal(withClass.score.applicable, 2);
  assert.equal(withClass.gaps.length, 0);
  assert.equal(withClass.redFlags.length, 0);
  assert.ok(withClass.notices.some((n) => n.id === 'kat-a'));
  assert.ok(!withClass.notices.some((n) => n.id === 'kat-b'), 'przy 2 = Tak nota części B nie jest osobno pokazywana');
  assert.ok(withClass.notices.some((n) => n.id === 'ml'));
});

test('pytania 2 i 3 = Nie → art. 25 ust. 4 (moduł A)', () => {
  const r = ev({ 1: 'tak', 2: 'nie', 3: 'nie', 10: 'nie' });
  const n = r.notices.find((x) => x.id === 'kat-brak');
  assert.ok(n && /art\. 25 ust\. 4/i.test(n.text));
});

test('„Nie wiem” na pytaniu klasyfikacyjnym trafia do weryfikacji, ale nie do punktacji', () => {
  const r = ev({ 2: 'niewiem', 6: 'tak' });
  assert.deepEqual(
    r.toVerify.map((v) => v.id),
    ['2']
  );
  assert.equal(r.score.applicable, 1);
  assert.equal(r.score.percent, 100);
});

test('pytanie 1 = Nie: poza zakresem, bez wyniku, flag i luk; informacja o potwierdzeniu kwalifikacji', () => {
  const r = ev(Object.assign(all('nie'), { 1: 'nie' }));
  assert.equal(r.mode, 'poza-zakresem');
  assert.equal(r.score.percent, null);
  assert.equal(r.score.state, 'poza-zakresem');
  assert.equal(r.redFlags.length, 0);
  assert.equal(r.gaps.length, 0);
  assert.equal(r.toVerify.length, 0);
  assert.equal(r.risk.level, 'brak');
  assert.ok(r.risk.reasons.join(' ').includes('kwalifikację warto potwierdzić'));
  assert.ok(!/zgodno/i.test(Audit.scoreText(r)));
  r.blocks.filter((b) => b.scoredCount).forEach((b) => assert.equal(b.percent, null));
});

test('pytanie 1 = Nie wiem: trafia do weryfikacji, ocena trwa', () => {
  const r = ev({ 1: 'niewiem', 6: 'tak' });
  assert.equal(r.mode, 'normalny');
  assert.deepEqual(
    r.toVerify.map((v) => v.id),
    ['1']
  );
  assert.equal(r.score.percent, 100);
});

test('bloki: bez odpowiedzi, w całości Nie dotyczy, kwalifikacyjne bez punktacji', () => {
  const r = ev({ 11: 'nd', 12: 'nd', 13: 'nd', 6: 'tak' });
  const b = Object.fromEntries(r.blocks.map((x) => [x.id, x]));
  assert.equal(b[1].state, 'bez-punktacji');
  assert.equal(b[2].state, 'bez-punktacji');
  assert.equal(b[3].state, 'wynik');
  assert.equal(b[3].incomplete, true);
  assert.equal(b[4].state, 'brak-odpowiedzi');
  assert.equal(b[4].percent, null);
  assert.equal(b[5].state, 'nie-dotyczy');
  assert.equal(b[5].percent, null);
});

test('spójność: pytanie 10 = Tak przy pytaniu 2 = Nie daje jeden komunikat o ponownej kwalifikacji', () => {
  const c = ev({ 1: 'tak', 10: 'tak', 2: 'nie' });
  assert.equal(c.notices.filter((n) => n.id === 'kwalifikacja-sprzeczna').length, 1);
  assert.equal(c.qualification.conflict, true);
  assert.equal(ev({ 10: 'tak', 2: 'tak' }).qualification.conflict, false);
  assert.equal(ev({ 10: 'tak', 2: 'tak' }).notices.some((n) => n.id === 'kwalifikacja-sprzeczna'), false);
});

test('P1-03: 2 = Nie, 3 = Nie, 10 = Tak — wstrzymane sprzeczne rekomendacje procedury', () => {
  const r = ev({ 1: 'tak', 2: 'nie', 3: 'nie', 10: 'tak' });
  const ids = r.notices.map((n) => n.id);
  assert.ok(ids.includes('kwalifikacja-sprzeczna'));
  ['kat-brak', 'ml', 'kat-a', 'kat-b'].forEach((id) => assert.ok(!ids.includes(id), id));
  const n = r.notices.find((x) => x.id === 'kwalifikacja-sprzeczna');
  assert.deepEqual(n.refs, ['zał. I część A pkt 5', 'zał. I część A pkt 6', 'art. 25 ust. 2']);
  const txt = JSON.stringify(r.notices) + r.warnings.join(' ');
  assert.ok(!txt.includes('moduł A'));
  assert.ok(!txt.includes('wymagany udział jednostki notyfikowanej'));
  assert.equal(r.warnings.length, 0);
  assert.equal(r.risk.provisional, true);
  // Nawet przy pełnych odpowiedziach i 100% niskie nie jest ostateczne.
  const f = ev(full(Object.assign(all('tak'), { 2: 'nie', 3: 'nie', 10: 'tak' })));
  assert.equal(f.risk.level, 'srednie');
  assert.equal(f.risk.provisional, true);
});

test('nieznane klucze, null i nieznane odpowiedzi są ignorowane bez wyjątku', () => {
  const r = ev({ 6: 'cokolwiek', 99: 'tak', 7: null });
  assert.deepEqual(r.invalid, ['6']);
  assert.equal(r.score.state, 'brak-odpowiedzi');
  assert.doesNotThrow(() => ev(undefined));
});

test('formatowanie procentów po polsku', () => {
  assert.equal(Audit.formatPercent(62.5), '62,5%');
  assert.equal(Audit.formatPercent(100), '100%');
  assert.equal(Audit.formatPercent(null), '—');
});

test('stały komunikat o stosowaniu rozporządzenia', () => {
  assert.equal(
    Data.FIXED_MESSAGE,
    'Od 20 stycznia 2027 r. rozporządzenie (UE) 2023/1230 stosuje się zamiast dyrektywy 2006/42/WE.'
  );
  assert.ok(Data.TRANSITION_NOTE.includes('19 stycznia 2027'));
  assert.ok(Data.TRANSITION_NOTE.includes('2006/42/WE'));
});

test('komunikat o wstępności: komplet 14 odpowiedzi ze sprzeczną kwalifikacją nie mówi o 0 brakujących', () => {
  const a = {};
  Data.QUESTIONS.forEach((q) => { a[q.id] = 'tak'; });
  a[2] = 'nie';
  a[10] = 'tak';
  const r = ev(a);
  assert.equal(r.progress.unanswered, 0);
  assert.equal(r.risk.provisional, true);
  const t = Audit.provisionalText(r);
  assert.ok(!/bez odpowiedzi/.test(t), t);
  assert.ok(!/\b0 z 14/.test(t), t);
  assert.ok(t.includes('kwalifikacja do sprawdzenia'), t);
  assert.ok(!t.includes('Uzupełnij ankietę'), t);
});

test('komunikat o wstępności: wymienia kilka powodów naraz', () => {
  const t = Audit.provisionalText(ev({ 10: 'tak', 2: 'nie' }));
  assert.ok(t.includes('pytania bez odpowiedzi: 12 z 14'), t);
  assert.ok(t.includes('pytanie 1'), t);
  assert.ok(t.includes('kwalifikacja do sprawdzenia'), t);
});

/* ===== Druga recenzja: P1-01, P1-02, P1-03 ===== */
const Report = require('../engine/report.js');

test('P1-01: 2 = Tak i 3 = Tak — jedna nota z pierwszeństwem art. 25 ust. 2, bez noty części B', () => {
  const r = ev(full({ 2: 'tak', 3: 'tak', ...all('tak') }));
  assert.ok(!r.notices.some((n) => n.id === 'kat-b'));
  const a = r.notices.find((n) => n.id === 'kat-a');
  assert.ok(a);
  assert.ok(/przy przynależności do części A stosuje się procedurę z udziałem jednostki notyfikowanej z art\. 25 ust\. 2/.test(a.text));
  assert.ok(/art\. 25 ust\. 2/.test(a.short) && /ust\. 3/.test(a.short));
  const csv = Report.toCsv(r, full({ 2: 'tak', 3: 'tak' }), { date: 'x' });
  assert.ok(csv.includes('przy przynależności do części A stosuje się procedurę'));
  assert.ok(!csv.includes('Kategoria z załącznika I część B'));
});

test('P1-01: 2 = Tak, 3 = Tak, 10 = Tak — nota ml nie sugeruje modułu A', () => {
  const r = ev(full({ 2: 'tak', 3: 'tak', 10: 'tak' }));
  const ml = r.notices.find((n) => n.id === 'ml');
  assert.ok(ml && !/moduł A/i.test(ml.text));
  assert.ok(!r.notices.some((n) => n.id === 'kat-b'));
});

test('P1-02 (trzecia recenzja): 2 nierozstrzygnięte, 3 = Tak — brak kat-b, tylko nota o wstrzymaniu', () => {
  const r = ev(full({ 2: 'niewiem', 3: 'tak' }));
  assert.deepEqual(r.notices.map((n) => n.id), ['kategoria-nierozstrzygnieta']);
});

test('P1-02: przykład z recenzji — 10 = Nie wiem, wszystko Tak → wstępny, nie ostatecznie niskie, bez noty „moduł A”', () => {
  const a = full({ 10: 'niewiem', ...all('tak') });
  const r = ev(a);
  assert.equal(r.score.percent, 100);
  assert.equal(r.risk.provisional, true);
  assert.equal(r.risk.level, 'srednie');
  assert.ok(r.risk.display.includes('wstępne'));
  assert.deepEqual(r.qualification.unresolved, ['10']);
  assert.ok(!r.notices.some((n) => n.id === 'kat-brak'));
  const n = r.notices.find((x) => x.id === 'kategoria-nierozstrzygnieta');
  assert.ok(n && /pytania 2 i 3 oraz braku „Tak” na pytanie 10/.test(n.text));
  assert.ok(/pytania 10/.test(Audit.provisionalText(r)) && /kategoria produktu nie jest rozstrzygnięta/.test(Audit.provisionalText(r)));
  const csv = Report.toCsv(r, a, { date: 'x' });
  assert.ok(csv.includes('WSTĘPNY') && csv.includes('Powód wyniku wstępnego') && csv.includes('kategoria produktu nie jest rozstrzygnięta'));
});

test('P1-02: każdy stan nierozstrzygnięty (Nie wiem, Częściowo, Nie dotyczy, brak) przy 2, 3, 10 wstrzymuje ostateczne niskie', () => {
  ['2', '3', '10'].forEach((id) => {
    ['niewiem', 'czesciowo', 'nd', undefined].forEach((v) => {
      const a = full(all('tak'));
      if (v === undefined) delete a[id];
      else a[id] = v;
      const r = ev(a);
      const tag = id + '=' + v;
      assert.equal(r.risk.provisional, true, tag);
      assert.notEqual(r.risk.level, 'niskie', tag);
      assert.deepEqual(r.qualification.unresolved, [id], tag);
      assert.ok(!r.notices.some((n) => n.id === 'kat-brak'), tag);
      assert.ok(Audit.provisionalText(r).includes('kategoria produktu nie jest rozstrzygnięta'), tag);
    });
  });
});

test('P1-02: pewne Nie na 2, 3, 10 — ostateczne niskie i nota „moduł A” zachowane', () => {
  const r = ev(full(all('tak')));
  assert.equal(r.risk.provisional, false);
  assert.equal(r.risk.level, 'niskie');
  assert.ok(r.notices.some((n) => n.id === 'kat-brak'));
  assert.deepEqual(r.qualification.unresolved, []);
});

test('P1-03: wszystkie obowiązki krytyczne = Nie dotyczy, reszta Tak → 100%, ale wstępnie i z ostrzeżeniem', () => {
  const a = full({ ...all('tak'), ...all('nd', CRITICAL) });
  const r = ev(a);
  assert.equal(r.score.percent, 100);
  assert.equal(r.score.applicable, 4);
  assert.equal(r.limitedScope.allCriticalNd, true);
  assert.equal(r.risk.provisional, true);
  assert.ok(r.risk.display.includes('wstępne'));
  assert.ok(r.warnings.some((w) => /Ograniczony zakres samooceny/.test(w) && /wszystkie obowiązki krytyczne/.test(w)));
  assert.ok(/ograniczony zakres samooceny/.test(Audit.provisionalText(r)));
  const csv = Report.toCsv(r, a, { date: 'x' });
  assert.ok(csv.includes('Ograniczony zakres samooceny') && csv.includes('WSTĘPNY'));
});

test('P1-03: większość pytań punktowanych = Nie dotyczy → ostrzeżenie i wynik wstępny; „Nie dotyczy” nie liczy się jako zero', () => {
  const a = full({ ...all('tak'), ...all('nd', ['9a', '11', '12', '13', '6']) });
  const r = ev(a);
  assert.equal(r.score.percent, 100);
  assert.equal(r.limitedScope.limited, true);
  assert.equal(r.risk.provisional, true);
  assert.ok(r.warnings.some((w) => /5 z 8/.test(w)));
});

test('P1-03: pojedyncze Nie dotyczy nie uruchamia ostrzeżenia', () => {
  const r = ev(full({ ...all('tak'), 13: 'nd' }));
  assert.equal(r.limitedScope.limited, false);
  assert.equal(r.risk.provisional, false);
  assert.ok(!r.warnings.some((w) => /Ograniczony zakres/.test(w)));
});

// ---- Trzecia recenzja ----
const RECOMMENDATIONS = ['kat-a', 'kat-b', 'kat-brak', 'ml'];
const ids = (r) => r.notices.map((n) => n.id);

test('R3-1: pytanie 1 nierozstrzygnięte — jedna nota, bez rekomendacji procedury i not o kategorii', () => {
  [undefined, 'niewiem', 'czesciowo', 'nd'].forEach((g) => {
    const a = Object.assign({ 2: 'nie', 3: 'nie', 4: 'tak', 5: 'tak', 10: 'nie' }, g ? { 1: g } : {});
    const r = ev(a);
    assert.deepEqual(ids(r), ['kwalifikacja-niepewna'], String(g));
    assert.match(r.notices[0].text, /pytani\w* 1/);
    assert.equal(r.risk.provisional, true);
  });
  const a = { 1: 'niewiem', 2: 'tak', 3: 'tak', 10: 'tak' };
  assert.deepEqual(ids(ev(a)), ['kwalifikacja-niepewna']);
  assert.ok(ids(ev(Object.assign({}, a, { 1: 'tak' }))).includes('kat-a'));
});

test('R3-2: jeden stan procedury — spójne noty dla każdej kombinacji pytań 2, 3, 10', () => {
  const vals = [undefined, 'tak', 'nie', 'niewiem', 'czesciowo', 'nd'];
  vals.forEach((v2) => vals.forEach((v3) => vals.forEach((v10) => {
    const a = { 1: 'tak', 4: 'nie' };
    if (v2) a[2] = v2;
    if (v3) a[3] = v3;
    if (v10) a[10] = v10;
    const r = ev(a);
    const got = ids(r);
    const tag = JSON.stringify([v2, v3, v10]);
    const rec = got.filter((i) => RECOMMENDATIONS.includes(i));
    const st = r.qualification.procedure;
    if (v2 === 'tak') {
      assert.equal(st, 'czesc-a', tag);
      assert.deepEqual(rec, v10 === 'tak' ? ['kat-a', 'ml'] : ['kat-a'], tag);
    } else if (v10 === 'tak' && v2 === 'nie') {
      assert.equal(st, 'sprzeczna', tag);
      assert.deepEqual(rec, [], tag);
      assert.ok(got.includes('kwalifikacja-sprzeczna'), tag);
    } else if (v2 === 'nie' && v3 === 'nie' && v10 === 'nie') {
      assert.equal(st, 'poza-zalacznikiem', tag);
      assert.deepEqual(rec, ['kat-brak'], tag);
    } else if (v2 === 'nie' && v3 === 'tak' && v10 === 'nie') {
      assert.equal(st, 'czesc-b', tag);
      assert.deepEqual(rec, ['kat-b'], tag);
    } else {
      assert.equal(st, 'nierozstrzygnieta', tag);
      assert.deepEqual(rec, [], tag);
      assert.ok(got.includes('kategoria-nierozstrzygnieta'), tag);
      assert.equal(r.risk.provisional, true, tag);
    }
  })));
});

test('R3-2: przykłady z recenzji i warunek modułu A w skróconej nocie części B', () => {
  assert.deepEqual(ids(ev({ 1: 'tak', 2: 'niewiem', 3: 'tak', 10: 'tak', 4: 'nie' })), ['kategoria-nierozstrzygnieta']);
  assert.deepEqual(ids(ev({ 1: 'tak', 2: 'nie', 3: 'tak', 10: 'niewiem', 4: 'nie' })), ['kategoria-nierozstrzygnieta']);
  const b = ev({ 1: 'tak', 2: 'nie', 3: 'tak', 10: 'nie', 4: 'nie' }).notices.find((n) => n.id === 'kat-b');
  assert.match(b.short, /moduł A tylko przy zgodności z normami/);
  assert.match(b.text, /normami zharmonizowanymi/);
  const a = ev({ 1: 'tak', 2: 'tak', 3: 'niewiem', 10: 'niewiem', 4: 'nie' });
  assert.deepEqual(a.qualification.unresolved, []);
  assert.deepEqual(ids(a), ['kat-a']);
});

test('R3-3: nierozstrzygnięta istotna modyfikacja — wynik wstępny, Niskie nieostateczne, powód w komunikacie', () => {
  const base = Object.assign({}, QUAL_DONE, all('tak'));
  assert.equal(ev(base).risk.provisional, false);
  assert.equal(ev(base).risk.level, 'niskie');
  [
    { 4: 'tak', 5: 'niewiem' },
    { 4: 'tak', 5: 'czesciowo' },
    { 4: 'tak', 5: undefined },
    { 4: 'tak', 5: 'nd' },
    { 4: 'niewiem' },
    { 4: 'czesciowo' },
    { 4: undefined }
  ].forEach((m) => {
    const a = Object.assign({}, base, m);
    if (m[4] === undefined) delete a[4];
    if (m[5] === undefined) delete a[5];
    const r = ev(a);
    const tag = JSON.stringify(m);
    assert.equal(r.score.percent, 100, tag);
    assert.equal(r.risk.level, 'srednie', tag);
    assert.equal(r.risk.provisional, true, tag);
    assert.match(r.risk.display, /wstępne/, tag);
    assert.match(Audit.provisionalText(r), /istotna modyfikacja nie jest rozstrzygnięta/, tag);
    assert.ok(ids(r).includes('modyfikacja-nierozstrzygnieta'), tag);
  });
  [{ 4: 'nie' }, { 4: 'nie', 5: 'tak' }, { 4: 'tak', 5: 'tak' }, { 4: 'tak', 5: 'nie' }].forEach((m) => {
    const r = ev(Object.assign({}, base, m));
    assert.equal(r.risk.level, 'niskie', JSON.stringify(m));
    assert.equal(r.risk.provisional, false, JSON.stringify(m));
  });
});

test('R3-5: komunikaty przy zerowym mianowniku i niepełnej ankiecie podają, czego brakuje', () => {
  const nd = ev(all('nd'));
  assert.match(Audit.scoreText(nd), /ankieta jest niepełna: bez odpowiedzi 6 z 14/);
  const partial = ev({ 6: 'nd', 7: 'nd' });
  assert.equal(partial.score.state, 'brak-danych');
  assert.match(Audit.scoreText(partial), /Dotychczas wszystkie udzielone odpowiedzi to „Nie dotyczy”.*bez odpowiedzi: 6 z 8/);
});
