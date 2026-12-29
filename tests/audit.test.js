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
  assert.equal(Audit.scoreText(r), 'Brak pytań mających zastosowanie');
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
  assert.equal(Audit.scoreText(r), 'Brak pytań mających zastosowanie');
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
  assert.equal(r.notices.length, 0);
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
  assert.equal(r.mode, 'normalny');
  assert.equal(r.score.percent, 100);
  const n = r.notices.find((x) => x.id === 'kwalifikacja-niepewna');
  assert.ok(n && /doprecyzowa/.test(n.text));
  assert.ok(r.toVerify.some((v) => v.id === '1'));
});

test('pytanie 5: automatyczne Nie dotyczy przy pytaniu 4 = Nie, a ręczne Nie dotyczy działa przy 4 = Tak', () => {
  assert.equal(ev({ 4: 'nie', 5: 'tak' }).effective['5'], 'nd');
  const r = ev({ 4: 'tak', 5: 'nd' });
  assert.equal(r.effective['5'], 'nd');
  assert.equal(r.notices.length, 0);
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
  const t = ev({ 4: 'tak', 5: 'tak' });
  const n = t.notices.find((x) => x.id === 'modyfikacja');
  assert.ok(n);
  assert.ok(n.text.includes('Art. 18'));
  assert.ok(n.text.includes('20 stycznia 2027'));
  // powiadomienie nie zmienia punktacji ani poziomu ryzyka
  assert.equal(t.redFlags.length, 0);
  assert.equal(t.score.state, 'brak-odpowiedzi');
  const f = ev({ 4: 'tak', 5: 'nie' });
  assert.equal(f.notices.find((x) => x.id === 'modyfikacja'), undefined);
  assert.ok(f.notices.find((x) => x.id === 'zmiana-nieistotna'));
});

test('pytania klasyfikacyjne nie wchodzą do punktacji ani do luk; „Tak” nie jest brakiem', () => {
  const base = ev({ 6: 'tak', 7: 'tak' });
  const withClass = ev({ 6: 'tak', 7: 'tak', 2: 'tak', 3: 'tak', 10: 'tak', 4: 'tak', 5: 'tak' });
  assert.equal(withClass.score.percent, base.score.percent);
  assert.equal(withClass.score.applicable, 2);
  assert.equal(withClass.gaps.length, 0);
  assert.equal(withClass.redFlags.length, 0);
  assert.ok(withClass.notices.some((n) => n.id === 'kat-a'));
  assert.ok(withClass.notices.some((n) => n.id === 'kat-b'));
  assert.ok(withClass.notices.some((n) => n.id === 'ml'));
});

test('pytania 2 i 3 = Nie → art. 25 ust. 4 (moduł A)', () => {
  const r = ev({ 2: 'nie', 3: 'nie' });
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
  const c = ev({ 10: 'tak', 2: 'nie' });
  assert.equal(c.notices.filter((n) => n.id === 'kwalifikacja-sprzeczna').length, 1);
  assert.equal(c.qualification.conflict, true);
  assert.equal(ev({ 10: 'tak', 2: 'tak' }).qualification.conflict, false);
  assert.equal(ev({ 10: 'tak', 2: 'tak' }).notices.some((n) => n.id === 'kwalifikacja-sprzeczna'), false);
});

test('P1-03: 2 = Nie, 3 = Nie, 10 = Tak — wstrzymane sprzeczne rekomendacje procedury', () => {
  const r = ev({ 2: 'nie', 3: 'nie', 10: 'tak' });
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
  assert.ok(t.includes('sprzeczna kwalifikacja'), t);
  assert.ok(!t.includes('Uzupełnij ankietę'), t);
});

test('komunikat o wstępności: wymienia kilka powodów naraz', () => {
  const t = Audit.provisionalText(ev({ 10: 'tak', 2: 'nie' }));
  assert.ok(t.includes('pytania bez odpowiedzi: 12 z 14'), t);
  assert.ok(t.includes('pytanie 1'), t);
  assert.ok(t.includes('sprzeczna kwalifikacja'), t);
});
