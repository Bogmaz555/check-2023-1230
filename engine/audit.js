/* Silnik samooceny: punktacja, poziom ryzyka, czerwone flagi, luki. Bez DOM — działa w przeglądarce i w Node. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./questions.js'));
  } else {
    root.B3Audit = factory(root.B3Questions);
  }
})(typeof self !== 'undefined' ? self : this, function (Data) {
  'use strict';

  var QUESTIONS = Data.QUESTIONS;
  var BLOCKS = Data.BLOCKS;
  var LABELS = Data.ANSWER_LABELS;

  /* Progi poziomu ryzyka wg wskaźnika [%]: od progu włącznie. */
  var THRESHOLDS = { low: 80, medium: 50 };
  var POINTS = { tak: 1, czesciowo: 0.5, nie: 0, niewiem: 0 };

  var CRITICAL_IDS = QUESTIONS.filter(function (q) {
    return q.critical;
  }).map(function (q) {
    return q.id;
  });

  var NO_DATA_TEXT = 'Dotychczas wszystkie udzielone odpowiedzi to „Nie dotyczy”. Uzupełnij pozostałe pytania.';

  var RISK_LABELS = {
    wysokie: 'Wysokie',
    srednie: 'Średnie',
    niskie: 'Niskie',
    brak: 'Nie oceniono'
  };

  function byId(id) {
    for (var i = 0; i < QUESTIONS.length; i++) if (QUESTIONS[i].id === id) return QUESTIONS[i];
    return null;
  }

  function round1(x) {
    return Math.round(x * 10) / 10;
  }

  /* Odpowiedzi użytkownika → odpowiedzi obowiązujące (po walidacji i logice warunkowej). */
  function effectiveAnswers(answers) {
    var raw = answers || {};
    var eff = {};
    var invalid = [];
    QUESTIONS.forEach(function (q) {
      var a = raw[q.id];
      if (a === undefined || a === null || a === '') {
        eff[q.id] = null;
      } else if (q.allowed.indexOf(a) === -1) {
        eff[q.id] = null;
        invalid.push(q.id);
      } else {
        eff[q.id] = a;
      }
    });
    // Pytanie 4 = Nie → pytanie 5 jest „Nie dotyczy” (art. 3 pkt 16: brak zmiany, brak istotnej modyfikacji).
    QUESTIONS.forEach(function (q) {
      if (q.autoNaWhen && eff[q.autoNaWhen.id] === q.autoNaWhen.answer) eff[q.id] = 'nd';
    });
    return { eff: eff, invalid: invalid };
  }

  var PARTIAL_QUAL_NOTE =
    'Odpowiedź „Częściowo” przy pytaniu kwalifikacyjnym nie jest brakiem obowiązku, ale nie rozstrzyga, co ma zastosowanie — sprawa do sprawdzenia, bez punktów.';

  function makeItem(q, answer, group) {
    return {
      id: q.id,
      nr: q.nr,
      title: q.title,
      short: q.short,
      answer: answer,
      answerLabel: LABELS[answer],
      critical: q.critical,
      flag: group === 'flaga',
      group: group,
      refs: q.refs.slice(),
      basis: q.basis,
      action: q.action || q.check,
      check: q.check,
      note: group === 'czesciowo-kwal' ? PARTIAL_QUAL_NOTE : ''
    };
  }

  var GROUP_RANK = { flaga: 0, nie: 1, czesciowo: 2 };
  var GROUP_LABEL = { flaga: 'Czerwona flaga', nie: 'Nie', czesciowo: 'Częściowo' };

  function numKey(id) {
    // „9a” ma być bezpośrednio po „9”.
    var n = parseInt(id, 10);
    return n * 10 + (/[a-z]$/.test(id) ? 1 : 0);
  }

  function sortGaps(items) {
    return items.slice().sort(function (a, b) {
      if (GROUP_RANK[a.group] !== GROUP_RANK[b.group]) return GROUP_RANK[a.group] - GROUP_RANK[b.group];
      if (a.critical !== b.critical) return a.critical ? -1 : 1;
      return numKey(a.id) - numKey(b.id);
    });
  }

  function blockStats(block, eff) {
    var scored = QUESTIONS.filter(function (q) {
      return q.block === block.id && q.kind === 'obligation';
    });
    var s = {
      id: block.id,
      short: block.short,
      title: block.title,
      scoredCount: scored.length,
      answered: 0,
      applicable: 0,
      points: 0,
      percent: null,
      state: 'bez-punktacji',
      incomplete: false
    };
    if (!scored.length) return s;
    scored.forEach(function (q) {
      var a = eff[q.id];
      if (a === null) return;
      s.answered++;
      if (a !== 'nd') {
        s.applicable++;
        s.points += POINTS[a];
      }
    });
    s.incomplete = s.answered < scored.length;
    if (s.applicable > 0) {
      s.state = 'wynik';
      s.percent = round1((s.points / s.applicable) * 100);
    } else if (s.answered === scored.length) {
      s.state = 'nie-dotyczy';
    } else {
      s.state = 'brak-odpowiedzi';
    }
    return s;
  }

  /* Sprzeczność kwalifikacji: uczenie maszynowe w funkcjach bezpieczeństwa (10 = Tak, zał. I część A pkt 5 i 6)
     przy braku kategorii z części A (2 = Nie). */
  function hasQualificationConflict(eff) {
    return eff['10'] === 'tak' && eff['2'] === 'nie';
  }

  /* Pytania kwalifikacyjne wpływające na wybór procedury (2, 3, 10): nierozstrzygnięte przy braku odpowiedzi,
     „Nie wiem”, „Częściowo” oraz „Nie dotyczy” (uniemożliwia ustalenie kategorii). */
  var PROCEDURE_QUESTIONS = ['2', '3', '10'];

  function unresolvedQualification(eff) {
    // Część A ustalona jednoznacznie (pytanie 2 = Tak) rozstrzyga kategorię — pytania 3 i 10 nie zmieniają procedury.
    if (eff['2'] === 'tak') return [];
    return PROCEDURE_QUESTIONS.filter(function (id) {
      var a = eff[id];
      return a !== 'tak' && a !== 'nie';
    });
  }

  /* Wynik: każda niepewna odpowiedź na pytanie kwalifikacyjne 2, 3 lub 10 czyni wynik wstępnym, także gdy pytanie 2 = Tak
     (pierwszeństwo części A dotyczy wyłącznie rekomendacji procedury). Pytania 4 i 5 obsługuje unresolvedModification. */
  function unresolvedQualificationForResult(eff) {
    return PROCEDURE_QUESTIONS.filter(function (id) {
      var a = eff[id];
      return a !== 'tak' && a !== 'nie';
    });
  }

  /* Istotna modyfikacja: nierozstrzygnięta, gdy pytanie 4 nie ma pewnej odpowiedzi (Tak/Nie) albo pytanie 4 = Tak,
     a pytanie 5 nie ma pewnej odpowiedzi. Przy 4 = Nie automatyczne „Nie dotyczy” w pytaniu 5 jest rozstrzygnięciem. */
  function unresolvedModification(eff) {
    var a4 = eff['4'];
    if (a4 !== 'tak' && a4 !== 'nie') return ['4'];
    if (a4 === 'tak' && eff['5'] !== 'tak' && eff['5'] !== 'nie') return ['5'];
    return [];
  }

  /* Jeden stan procedury oceny zgodności, z którego powstają wszystkie noty o kategorii. */
  function procedureState(eff) {
    if (eff['1'] !== 'tak') return 'zakres-nierozstrzygniety';
    if (hasQualificationConflict(eff)) return 'sprzeczna';
    if (eff['2'] === 'tak') return 'czesc-a';
    if (unresolvedQualification(eff).length) return 'nierozstrzygnieta';
    if (eff['3'] === 'tak') return 'czesc-b';
    return 'poza-zalacznikiem';
  }

  var PRECEDENCE_TEXT =
    ' Pytanie 3 również ma odpowiedź „Tak”, ale przy przynależności do części A stosuje się procedurę z udziałem jednostki notyfikowanej z art. 25 ust. 2; warunkowy moduł A z art. 25 ust. 3 (część B) nie jest wtedy właściwą procedurą.';
  var SCOPE_TEXT = ' Rekomendacja dotyczy maszyny lub produktu powiązanego; dla maszyny nieukończonej właściwe obowiązki trzeba potwierdzić osobno z doradcą.';
  var SCOPE_SHORT = ' Dotyczy maszyny lub produktu powiązanego; dla maszyny nieukończonej obowiązki potwierdź osobno z doradcą.';
  var PRECEDENCE_SHORT = ' Przy przynależności do części A obowiązuje art. 25 ust. 2, a nie warunkowy moduł A z art. 25 ust. 3.';

  function buildNotices(eff) {
    var n = [];
    var state = procedureState(eff);
    var unresolved = unresolvedQualification(eff);
    if (state === 'zakres-nierozstrzygniety') {
      n.push({
        id: 'kwalifikacja-niepewna',
        tone: 'warn',
        title: 'Kwalifikację produktu trzeba potwierdzić — rekomendacje pojawią się po odpowiedzi „Tak” w pytaniu 1',
        text: 'Pytanie 1 nie ma odpowiedzi „Tak” (brak odpowiedzi, „Nie wiem”, „Częściowo” lub „Nie dotyczy”): produkt nie jest uznany za poza zakresem rozporządzenia, ale kwalifikacja (art. 2 ust. 1, art. 3 pkt 1, 3 i 10) nie jest potwierdzona. Do czasu potwierdzenia, że produkt podlega rozporządzeniu, aplikacja nie pokazuje rekomendacji procedury oceny zgodności ani not o kategorii produktu; pojawią się po odpowiedzi „Tak” w pytaniu 1. Wynik traktuj ostrożnie.' + SCOPE_TEXT,
        short: 'Kwalifikacja (art. 2 ust. 1, art. 3 pkt 1, 3 i 10) niepotwierdzona: rekomendacje procedury pojawią się po odpowiedzi „Tak” w pytaniu 1.' + SCOPE_SHORT,
        refs: ['art. 2 ust. 1', 'art. 3 pkt 1', 'art. 3 pkt 3', 'art. 3 pkt 10']
      });
      return n;
    }
    if (state === 'nierozstrzygnieta') {
      n.push({
        id: 'kategoria-nierozstrzygnieta',
        tone: 'warn',
        title: 'Kategorię produktu trzeba ustalić — rekomendacja procedury wstrzymana',
        text: 'Pytania kwalifikacyjne bez rozstrzygnięcia (brak odpowiedzi, „Nie wiem”, „Częściowo” lub „Nie dotyczy”): ' + unresolved.join(', ') + '. Do czasu ustalenia kategorii (załącznik I część A i B, art. 25 ust. 2, 3 i 4) rekomendacja procedury oceny zgodności zależna od tych pytań jest wstrzymana. W szczególności wskazanie „poza częścią A i B — moduł A” wymaga potwierdzonego zakresu (pytanie 1 = „Tak”) oraz pewnego „Nie” na pytania 2, 3 i 10.' + SCOPE_TEXT,
        short: 'Kategorię trzeba ustalić (pyt. ' + unresolved.join(', ') + '): rekomendacja procedury wstrzymana; „poza częścią A i B — moduł A” wymaga pyt. 1 = „Tak” oraz pewnego „Nie” na pyt. 2, 3 i 10.' + SCOPE_SHORT,
        refs: ['zał. I część A', 'zał. I część B', 'art. 25 ust. 2', 'art. 25 ust. 3', 'art. 25 ust. 4']
      });
    }
    if (state === 'sprzeczna') {
      n.push({
        id: 'kwalifikacja-sprzeczna',
        tone: 'warn',
        title: 'Niespójna kwalifikacja — trzeba sprawdzić kwalifikację produktu',
        text: 'Pytanie 10 ma odpowiedź „Tak” (uczenie maszynowe w funkcjach bezpieczeństwa — załącznik I część A pkt 5 i 6), a pytanie 2 — „Nie” (produkt poza częścią A). Odpowiedzi mogą być niespójne, więc trzeba sprawdzić spójność kwalifikacji (zał. I część A pkt 5 i 6) i ustalić, czy produkt należy do części A. Do czasu sprawdzenia rekomendacja procedury oceny zgodności (art. 25 ust. 2) jest wstrzymana; w razie potrzeby popraw odpowiedzi na pytania 2, 3 i 10.' + SCOPE_TEXT,
        short: 'Sprawdź spójność kwalifikacji (pyt. 2 i 10; zał. I część A pkt 5 i 6, art. 25 ust. 2): rekomendacja procedury wstrzymana.' + SCOPE_SHORT,
        refs: ['zał. I część A pkt 5', 'zał. I część A pkt 6', 'art. 25 ust. 2']
      });
    }
    if (state === 'czesc-a') {
      n.push({
        id: 'kat-a',
        tone: 'info',
        title: 'Kategoria z załącznika I część A — procedura z udziałem jednostki notyfikowanej',
        text: 'Art. 25 ust. 2: producent stosuje jedną z procedur — badanie typu UE (moduł B, załącznik VII) z modułem C (załącznik VIII), pełne zapewnienie jakości (moduł H, załącznik IX) albo weryfikację jednostkową (moduł G, załącznik X). Każda przewiduje udział jednostki notyfikowanej; nie wystarczy wewnętrzna kontrola produkcji.' + (eff['3'] === 'tak' ? PRECEDENCE_TEXT : '') + SCOPE_TEXT,
        short: 'Art. 25 ust. 2: procedura z udziałem jednostki notyfikowanej (moduł B z C, H albo G).' + (eff['3'] === 'tak' ? PRECEDENCE_SHORT : '') + SCOPE_SHORT,
        refs: ['art. 25 ust. 2', 'zał. I część A']
      });
    }
    if (state === 'czesc-b') {
      n.push({
        id: 'kat-b',
        tone: 'info',
        title: 'Kategoria z załącznika I część B — warunek dla wewnętrznej kontroli produkcji',
        text: 'Art. 25 ust. 3: moduł A (załącznik VI) jest dopuszczalny tylko wtedy, gdy produkt zaprojektowano i wytworzono zgodnie z normami zharmonizowanymi lub wspólnymi specyfikacjami właściwymi dla tej kategorii, obejmującymi wszystkie odpowiednie zasadnicze wymagania. W przeciwnym razie stosuje się moduł B+C, H albo G, czyli z udziałem jednostki notyfikowanej.' + SCOPE_TEXT,
        short: 'Art. 25 ust. 3: moduł A tylko przy zgodności z normami zharmonizowanymi lub wspólnymi specyfikacjami obejmującymi wszystkie odpowiednie zasadnicze wymagania; inaczej udział jednostki notyfikowanej (moduł B z C, H albo G).' + SCOPE_SHORT,
        refs: ['art. 25 ust. 3', 'zał. I część B']
      });
    }
    if (state === 'poza-zalacznikiem') {
      n.push({
        id: 'kat-brak',
        tone: 'info',
        title: 'Produkt poza częścią A i B załącznika I',
        text: 'Art. 25 ust. 4: jeżeli produkt nie jest wymieniony ani w części A, ani w części B — moduł A.' + SCOPE_TEXT,
        short: 'Art. 25 ust. 4: poza częścią A i B załącznika I — moduł A.' + SCOPE_SHORT,
        refs: ['art. 25 ust. 4']
      });
    }
    if (state === 'czesc-a' && eff['10'] === 'tak') {
      n.push({
        id: 'ml',
        tone: 'info',
        title: 'Uczenie maszynowe w funkcjach bezpieczeństwa',
        text: 'Załącznik I część A pkt 5 i 6 oraz art. 25 ust. 2: wymagany udział jednostki notyfikowanej (zob. pytanie 2). Pytania 11 i 12 dotyczą takiej maszyny.' + SCOPE_TEXT,
        short: 'Zał. I część A pkt 5 i 6 oraz art. 25 ust. 2: wymagany udział jednostki notyfikowanej.' + SCOPE_SHORT,
        refs: ['zał. I część A pkt 5', 'zał. I część A pkt 6', 'art. 25 ust. 2']
      });
    }
    if (unresolvedModification(eff).length) {
      n.push({
        id: 'modyfikacja-nierozstrzygnieta',
        tone: 'warn',
        title: 'Istotną modyfikację trzeba rozstrzygnąć',
        text: 'Pytanie ' + unresolvedModification(eff)[0] + ' nie ma pewnej odpowiedzi („Tak” lub „Nie”). Do czasu rozstrzygnięcia, czy zmiana jest istotną modyfikacją (art. 3 pkt 16), wynik jest wstępny, a poziom „Niskie” nie może być ostateczny.',
        short: 'Art. 3 pkt 16: istotna modyfikacja nierozstrzygnięta (pyt. ' + unresolvedModification(eff)[0] + ') — wynik wstępny.',
        refs: ['art. 3 pkt 16', 'art. 18']
      });
    }
    if (eff['4'] === 'tak' && eff['5'] === 'tak') {
      n.push({
        id: 'modyfikacja',
        tone: 'warn',
        title: 'Istotna modyfikacja — zakład jest uznawany za producenta',
        text: 'Art. 18: osobę dokonującą istotnej modyfikacji uznaje się za producenta; podlega obowiązkom producenta z art. 10 (dla całej maszyny albo — jeżeli modyfikacja wpływa na bezpieczeństwo wyłącznie części zespołu maszyn — dla tej części, jak wykazano w ocenie ryzyka), zapewnia zgodność z rozporządzeniem, oświadcza ją na swoją wyłączną odpowiedzialność i stosuje procedurę oceny zgodności z art. 25 ust. 2, 3 i 4. Zakład produkcyjny jest użytkownikiem profesjonalnym (art. 3 pkt 36), więc wyjątek dla użytkownika nieprofesjonalnego go nie dotyczy. Art. 18 stosuje się od 20 stycznia 2027 r.',
        short: 'Art. 18: istotna modyfikacja — zakład jest uznawany za producenta (stosowanie od 20 stycznia 2027 r.).',
        refs: ['art. 18', 'art. 10', 'art. 25 ust. 2', 'art. 25 ust. 3', 'art. 25 ust. 4', 'art. 3 pkt 36', 'art. 54']
      });
    } else if (eff['4'] === 'tak' && eff['5'] === 'nie') {
      n.push({
        id: 'zmiana-nieistotna',
        tone: 'info',
        title: 'Zmiana niewskazana jako istotna modyfikacja',
        text: 'Według odpowiedzi zmiana nie spełnia warunków z art. 3 pkt 16 (lit. a lub b), więc art. 18 nie jest tu uruchamiany. Warto utrzymać uzasadnienie tej oceny.',
        short: 'Art. 3 pkt 16: według odpowiedzi to nie istotna modyfikacja — art. 18 nie jest uruchamiany.',
        refs: ['art. 3 pkt 16', 'art. 18']
      });
    }
    return n;
  }

  function buildWarnings(eff, limited) {
    var w = [];
    if (limited && limited.limited) {
      w.push('Ograniczony zakres samooceny: ' + (limited.allCriticalNd ? 'wszystkie obowiązki krytyczne (pytania 6, 7, 8, 9) mają odpowiedź „Nie dotyczy”' : '„Nie dotyczy” wybrano przy ' + limited.ndCount + ' z ' + limited.scoredTotal + ' pytań punktowanych') + '. Takie pytania są wyłączone z mianownika (nie liczą się jako zero punktów), więc wskaźnik opiera się na mniejszej części obowiązków. Wynik jest wstępny — zweryfikuj zasadność wyłączeń.');
    }
    if (eff['10'] === 'tak' && (eff['11'] === 'nd' || eff['12'] === 'nd')) {
      w.push('Pytanie 10 ma odpowiedź „Tak”, a pytanie 11 lub 12 — „Nie dotyczy”. Sprawdź, czy maszyna nie ma samozmieniającego się zachowania.');
    }
    return w;
  }

  function evaluate(answers) {
    var ea = effectiveAnswers(answers);
    var eff = ea.eff;
    var outOfScope = eff['1'] === 'nie';

    var total = QUESTIONS.length;
    var answered = 0;
    QUESTIONS.forEach(function (q) {
      if (eff[q.id] !== null) answered++;
    });

    var obligations = QUESTIONS.filter(function (q) {
      return q.kind === 'obligation';
    });
    var points = 0;
    var applicable = 0;
    var scoredAnswered = 0;
    obligations.forEach(function (q) {
      var a = eff[q.id];
      if (a === null) return;
      scoredAnswered++;
      if (a !== 'nd') {
        applicable++;
        points += POINTS[a];
      }
    });
    var scoredUnanswered = obligations.length - scoredAnswered;
    var unanswered = total - answered;
    var gateUnresolved = !outOfScope && eff['1'] !== 'tak';
    var qualificationConflict = !outOfScope && hasQualificationConflict(eff);
    var qualUnresolved = outOfScope ? [] : unresolvedQualification(eff);
    var qualResultUnresolved = outOfScope ? [] : unresolvedQualificationForResult(eff);
    var modUnresolved = outOfScope ? [] : unresolvedModification(eff);
    var ndCount = 0;
    obligations.forEach(function (q) {
      if (eff[q.id] === 'nd') ndCount++;
    });
    var allCriticalNd = CRITICAL_IDS.every(function (id) {
      return eff[id] === 'nd';
    });
    var limited = {
      allCriticalNd: allCriticalNd,
      ndCount: ndCount,
      scoredTotal: obligations.length,
      limited: !outOfScope && applicable > 0 && (allCriticalNd || ndCount * 2 > obligations.length)
    };

    var score = { points: points, applicable: applicable, percent: null, state: 'ok' };
    if (outOfScope) {
      score.state = 'poza-zakresem';
      score.points = 0;
      score.applicable = 0;
    } else if (scoredAnswered === 0) {
      score.state = 'brak-odpowiedzi';
    } else if (applicable === 0) {
      // „Brak zastosowania” tylko gdy wszystkie pytania punktowane mają odpowiedź; inaczej brak danych.
      score.state = scoredUnanswered === 0 ? 'brak-zastosowania' : 'brak-danych';
    } else {
      score.percent = round1((points / applicable) * 100);
    }

    var flags = [];
    var gapsRaw = [];
    var verify = [];
    if (!outOfScope) {
      QUESTIONS.forEach(function (q) {
        var a = eff[q.id];
        if (a === 'niewiem' || (a === 'czesciowo' && q.kind !== 'obligation')) {
          var v = makeItem(q, a, a === 'niewiem' ? 'niewiem' : 'czesciowo-kwal');
          v.flag = false;
          verify.push(v);
        }
        if (q.kind !== 'obligation') return;
        if (a === 'nie') {
          var g = makeItem(q, a, q.critical ? 'flaga' : 'nie');
          gapsRaw.push(g);
          if (q.critical) flags.push(g);
        } else if (a === 'czesciowo') {
          gapsRaw.push(makeItem(q, a, 'czesciowo'));
        }
      });
      verify.sort(function (a, b) {
        if (a.critical !== b.critical) return a.critical ? -1 : 1;
        return numKey(a.id) - numKey(b.id);
      });
    }
    var gaps = sortGaps(gapsRaw);
    var unknownCritical = verify.filter(function (v) {
      return v.critical;
    });

    // Poziom ryzyka.
    var risk = { level: 'brak', label: RISK_LABELS.brak, reasons: [], provisional: false };
    if (outOfScope) {
      risk.reasons.push('Pytanie 1 ma odpowiedź „Nie” — rozporządzenie nie ma zastosowania do tego produktu; kwalifikację warto potwierdzić.');
    } else if (score.state === 'brak-odpowiedzi') {
      risk.reasons.push('Brak odpowiedzi na pytania o obowiązki.');
    } else if (score.state === 'brak-zastosowania') {
      risk.reasons.push('Brak pytań mających zastosowanie.');
    } else if (score.state === 'brak-danych') {
      risk.reasons.push(NO_DATA_TEXT);
    } else {
      var level = score.percent >= THRESHOLDS.low ? 'niskie' : score.percent >= THRESHOLDS.medium ? 'srednie' : 'wysokie';
      risk.reasons.push('Wskaźnik ' + String(score.percent).replace('.', ',') + '% (progi: niskie od ' + THRESHOLDS.low + '%, średnie od ' + THRESHOLDS.medium + '%).');
      if (flags.length) {
        level = 'wysokie';
        risk.reasons.push('Czerwona flaga podnosi poziom ryzyka do najwyższego niezależnie od wskaźnika (liczba flag: ' + flags.length + ').');
      } else {
        if (level === 'niskie' && unknownCritical.length) {
          level = 'srednie';
          risk.reasons.push('Odpowiedź „Nie wiem” przy obowiązku krytycznym nie pozwala uznać ryzyka za niskie.');
        }
        if (level === 'niskie' && scoredUnanswered > 0) {
          level = 'srednie';
          risk.reasons.push('Nie odpowiedziano na wszystkie pytania o obowiązki — poziom niski wymaga kompletu odpowiedzi.');
        } else if (level === 'niskie' && unanswered > 0) {
          level = 'srednie';
          risk.reasons.push('Nie odpowiedziano na wszystkie pytania ankiety (także kwalifikacyjne) — poziom niski wymaga kompletu odpowiedzi.');
        }
        if (level === 'niskie' && gateUnresolved) {
          level = 'srednie';
          risk.reasons.push('Kwalifikacja produktu (pytanie 1) nie jest rozstrzygnięta — poziom niski nie może być ostateczny.');
        }
        if (level === 'niskie' && qualResultUnresolved.length && !qualificationConflict) {
          level = 'srednie';
          risk.reasons.push(qualUnresolved.length
            ? 'Kategoria produktu nie jest rozstrzygnięta (pytania ' + qualUnresolved.join(', ') + ') — poziom niski nie może być ostateczny.'
            : 'Odpowiedź kwalifikacyjna bez pewnego „Tak” lub „Nie” (pytania ' + qualResultUnresolved.join(', ') + ') — poziom niski nie może być ostateczny, choć rekomendacja procedury wynika z części A.');
        }
        if (level === 'niskie' && modUnresolved.length) {
          level = 'srednie';
          risk.reasons.push('Istotna modyfikacja nie jest rozstrzygnięta (pytanie ' + modUnresolved[0] + ') — poziom niski nie może być ostateczny.');
        }
        if (limited.limited) {
          risk.reasons.push('Ograniczony zakres samooceny (liczne odpowiedzi „Nie dotyczy”) — wynik wymaga weryfikacji zasadności wyłączeń.');
        }
        if (level === 'niskie' && qualificationConflict) {
          level = 'srednie';
          risk.reasons.push('Odpowiedzi kwalifikacyjne wymagają sprawdzenia spójności (pytania 2 i 10) — poziom niski nie może być ostateczny.');
        }
      }
      risk.level = level;
      risk.label = RISK_LABELS[level];
    }
    if (!outOfScope) risk.provisional = unanswered > 0 || gateUnresolved || qualificationConflict || qualResultUnresolved.length > 0 || modUnresolved.length > 0 || limited.limited;
    risk.display = risk.level !== 'brak' && risk.provisional ? risk.label + ' (wstępne)' : risk.label;
    var blocks = BLOCKS.map(function (b) {
      var s = blockStats(b, eff);
      if (outOfScope && s.state !== 'bez-punktacji') {
        s.state = 'poza-zakresem';
        s.percent = null;
      }
      return s;
    });

    return {
      mode: outOfScope ? 'poza-zakresem' : 'normalny',
      effective: eff,
      invalid: ea.invalid,
      progress: {
        answered: answered,
        total: total,
        scoredAnswered: scoredAnswered,
        scoredTotal: obligations.length,
        scoredUnanswered: scoredUnanswered,
        unanswered: unanswered
      },
      qualification: { gateUnresolved: gateUnresolved, conflict: qualificationConflict, unresolved: qualUnresolved, resultUnresolved: qualResultUnresolved, modificationUnresolved: modUnresolved, procedure: outOfScope ? null : procedureState(eff) },
      limitedScope: limited,
      score: score,
      risk: risk,
      redFlags: flags,
      gaps: gaps,
      toVerify: verify,
      notices: outOfScope ? [] : buildNotices(eff),
      warnings: outOfScope ? [] : buildWarnings(eff, limited),
      blocks: blocks
    };
  }

  function formatPercent(p) {
    if (p === null || p === undefined) return '—';
    var s = (Math.round(p * 10) / 10).toString().replace('.', ',');
    return s + '%';
  }

  /* Opis stanu wyniku po polsku (do UI, wydruku i CSV). */
  function scoreText(result) {
    switch (result.score.state) {
      case 'poza-zakresem':
        return 'Wynik nie jest wyliczany (rozporządzenie nie ma zastosowania — do potwierdzenia)';
      case 'brak-odpowiedzi':
        return 'Brak odpowiedzi na pytania o obowiązki';
      case 'brak-zastosowania':
        return 'Brak pytań mających zastosowanie' + (result.progress.unanswered > 0 ? ' (wszystkie pytania o obowiązki mają „Nie dotyczy”, ale ankieta jest niepełna: bez odpowiedzi ' + result.progress.unanswered + ' z ' + result.progress.total + ' pytań)' : '');
      case 'brak-danych':
        return 'Brak danych — ' + NO_DATA_TEXT + ' (pytania o obowiązki bez odpowiedzi: ' + result.progress.scoredUnanswered + ' z ' + result.progress.scoredTotal + ')';
      default:
        return formatPercent(result.score.percent);
    }
  }

  /* Komunikat o wstępności wyniku z rzeczywistymi powodami (UI i wydruk). */
  function provisionalText(result) {
    var reasons = [];
    if (result.progress.unanswered > 0) {
      reasons.push('pytania bez odpowiedzi: ' + result.progress.unanswered + ' z ' + result.progress.total);
    }
    if (result.qualification.gateUnresolved) {
      reasons.push('kwalifikacja produktu (pytanie 1) nie jest rozstrzygnięta');
    }
    if (result.qualification.conflict) {
      reasons.push('kwalifikacja do sprawdzenia (pytania 2 i 10)' + (result.qualification.gateUnresolved ? '' : ' — zob. komunikat o spójności kwalifikacji produktu'));
    }
    if (result.qualification.unresolved && result.qualification.unresolved.length) {
      reasons.push('kategoria produktu nie jest rozstrzygnięta (pytania ' + result.qualification.unresolved.join(', ') + ': brak odpowiedzi, „Nie wiem”, „Częściowo” lub „Nie dotyczy”) — rekomendacja procedury wstrzymana');
    }
    var ru = result.qualification.resultUnresolved || [];
    if (ru.length && result.qualification.procedure === 'czesc-a') {
      reasons.push('odpowiedź kwalifikacyjna bez pewnego „Tak” lub „Nie” (pytania ' + ru.join(', ') + ') — procedura wynika z części A, ale odpowiedź wymaga weryfikacji');
    }
    if (result.qualification.modificationUnresolved && result.qualification.modificationUnresolved.length) {
      reasons.push('istotna modyfikacja nie jest rozstrzygnięta (pytanie ' + result.qualification.modificationUnresolved[0] + ': brak pewnej odpowiedzi „Tak” lub „Nie”)');
    }
    if (result.limitedScope && result.limitedScope.limited) {
      reasons.push('ograniczony zakres samooceny (' + (result.limitedScope.allCriticalNd ? 'wszystkie obowiązki krytyczne mają „Nie dotyczy”' : 'większość pytań punktowanych ma „Nie dotyczy”') + ') — zweryfikuj zasadność wyłączeń');
    }
    if (!reasons.length) return 'Wynik wstępny.';
    var tail = result.progress.unanswered > 0 ? ' Uzupełnij ankietę, aby uzyskać wynik ostateczny.' : ' Rozstrzygnij kwalifikację lub zweryfikuj wyłączenia, aby uzyskać wynik ostateczny.';
    return 'Wynik wstępny. Powód: ' + reasons.join('; ') + '.' + tail;
  }

  return {
    provisionalText: provisionalText,
    THRESHOLDS: THRESHOLDS,
    POINTS: POINTS,
    GROUP_LABEL: GROUP_LABEL,
    RISK_LABELS: RISK_LABELS,
    evaluate: evaluate,
    effectiveAnswers: effectiveAnswers,
    formatPercent: formatPercent,
    scoreText: scoreText,
    questionById: byId
  };
});
