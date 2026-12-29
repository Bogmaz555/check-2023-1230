/* Interfejs ankiety samooceny. Logikę liczy engine/audit.js; tu tylko widok. */
(function () {
  'use strict';

  var Data = window.B3Questions;
  var Audit = window.B3Audit;
  var Report = window.B3Report;
  var STORAGE_KEY = 'check-2023-1230:odpowiedzi';
  var ORDER = ['tak', 'czesciowo', 'nie', 'nd', 'niewiem'];
  var TONE = { wysokie: 'bad', srednie: 'warn', niskie: 'ok', brak: 'info' };

  var answers = loadAnswers();
  var radios = {}; // id pytania → { odpowiedź: element input }

  function loadAnswers() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveAnswers() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(answers));
    } catch (e) {
      /* tryb prywatny lub brak dostępu — aplikacja działa dalej bez zapisu */
    }
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (attrs[k] === true) node.setAttribute(k, '');
        else if (attrs[k] !== false && attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  /* ---------- Ankieta ---------- */

  function renderForm() {
    var root = document.getElementById('form-root');
    root.textContent = '';
    radios = {};
    Data.BLOCKS.forEach(function (block) {
      var sec = el('section', { class: 'block', 'aria-labelledby': 'blok-' + block.id });
      sec.appendChild(el('h3', { id: 'blok-' + block.id, text: 'Blok ' + block.id + '. ' + block.title }));
      sec.appendChild(el('p', { class: 'hint', text: 'Podstawa: ' + block.basis }));
      Data.QUESTIONS.filter(function (q) {
        return q.block === block.id;
      }).forEach(function (q) {
        sec.appendChild(questionNode(q));
      });
      root.appendChild(sec);
    });
    syncFormState();
  }

  function questionNode(q) {
    var fs = el('fieldset', { class: 'question', id: 'pyt-' + q.id, 'aria-describedby': 'opis-' + q.id });
    var kindLabel =
      q.kind === 'obligation'
        ? q.critical
          ? 'obowiązek krytyczny'
          : 'obowiązek'
        : 'pytanie kwalifikacyjne, bez punktów';
    fs.appendChild(el('legend', {}, [q.nr + '. ' + q.title, el('span', { class: 'kind kind-' + q.kind, text: kindLabel })]));
    fs.appendChild(el('p', { class: 'q-text', id: 'opis-' + q.id, text: q.text }));
    fs.appendChild(el('p', { class: 'basis' }, [el('strong', { text: 'Podstawa: ' }), q.basis]));
    var det = el('details', { class: 'explain' }, [el('summary', { text: 'Wyjaśnienie ze specyfikacji' })]);
    q.explain.forEach(function (t) {
      det.appendChild(el('p', { text: t }));
    });
    fs.appendChild(det);

    var seg = el('div', { class: 'segmented', role: 'presentation' });
    radios[q.id] = {};
    ORDER.forEach(function (a) {
      if (q.allowed.indexOf(a) === -1) return;
      var id = 'q-' + q.id + '-' + a;
      var input = el('input', { type: 'radio', name: 'q-' + q.id, id: id, value: a });
      radios[q.id][a] = input;
      if (answers[q.id] === a) input.checked = true;
      input.addEventListener('change', function () {
        answers[q.id] = a;
        saveAnswers();
        syncFormState();
        renderResults();
      });
      seg.appendChild(el('label', { for: id, class: 'ans ans-' + a }, [input, el('span', { text: Data.ANSWER_LABELS[a] })]));
    });
    fs.appendChild(seg);

    var note = q.naHint || q.hint;
    if (note) fs.appendChild(el('p', { class: 'hint', text: note }));
    if (q.autoNaWhen) fs.appendChild(el('p', { class: 'hint auto-na', id: 'auto-' + q.id, hidden: true, text: 'Pytanie 4 ma odpowiedź „Nie”, więc to pytanie jest automatycznie „Nie dotyczy”.' }));
    return fs;
  }

  function syncFormState() {
    Data.QUESTIONS.forEach(function (q) {
      if (!q.autoNaWhen) return;
      var auto = answers[q.autoNaWhen.id] === q.autoNaWhen.answer;
      // Przy automatycznym „Nie dotyczy” pokazujemy tę odpowiedź jako zaznaczoną i blokujemy wybór.
      Object.keys(radios[q.id] || {}).forEach(function (a) {
        var i = radios[q.id][a];
        i.disabled = auto;
        i.checked = auto ? a === 'nd' : answers[q.id] === a;
      });
      var note = document.getElementById('auto-' + q.id);
      if (note) note.hidden = !auto;
    });
  }

  /* ---------- Wyniki ---------- */

  function todayText() {
    var d = new Date();
    var p = function (n) {
      return (n < 10 ? '0' : '') + n;
    };
    return p(d.getDate()) + '.' + p(d.getMonth() + 1) + '.' + d.getFullYear();
  }

  function kpi(label, value, sub, tone) {
    return el('div', { class: 'kpi tone-' + tone }, [
      el('div', { class: 'label', text: label }),
      el('div', { class: 'value', text: value }),
      sub ? el('div', { class: 'sub', text: sub }) : null
    ]);
  }

  function refList(item) {
    return el('span', { class: 'ref', text: item.basis });
  }

  function itemNode(item, index, mode) {
    var li = el('li', { class: 'gap gap-' + item.group + (item.flag ? ' is-flag' : '') });
    var head = el('div', { class: 'gap-head' });
    var badge = mode === 'verify' ? 'Do sprawdzenia' : Audit.GROUP_LABEL[item.group];
    head.appendChild(el('span', { class: 'badge badge-' + (mode === 'verify' ? 'verify' : item.group), text: badge }));
    head.appendChild(el('strong', { text: item.nr + ': ' + item.short }));
    head.appendChild(el('span', { class: 'answer-tag', text: 'Odpowiedź: ' + item.answerLabel }));
    li.appendChild(head);
    li.appendChild(el('div', { class: 'gap-ref' }, [el('span', { class: 'ref-label', text: 'Odwołanie: ' }), refList(item)]));
    if (mode === 'verify' && item.note) li.appendChild(el('p', { class: 'gap-note', text: item.note }));
    li.appendChild(el('p', { class: 'gap-action' }, [el('strong', { text: mode === 'verify' ? 'Co sprawdzić: ' : 'Działanie: ' }), mode === 'verify' ? item.check : item.action]));
    return li;
  }

  function renderResults() {
    var r = Audit.evaluate(answers);
    var body = document.getElementById('results-body');
    body.textContent = '';
    document.getElementById('print-meta').textContent = 'Karta decyzyjna — data wydruku: ' + todayText() + '. ' + Data.FIXED_MESSAGE;

    // Przyciski
    var actions = el('div', { class: 'actions no-print' });
    var bPrint = el('button', { type: 'button', text: 'Drukuj kartę (A4)' });
    bPrint.addEventListener('click', function () {
      window.print();
    });
    var bCsv = el('button', { type: 'button', class: 'secondary', text: 'Pobierz CSV' });
    bCsv.addEventListener('click', downloadCsv);
    var bClear = el('button', { type: 'button', class: 'danger-outline', text: 'Wyczyść odpowiedzi' });
    bClear.addEventListener('click', function () {
      if (!window.confirm('Wyczyścić wszystkie odpowiedzi?')) return;
      answers = {};
      saveAnswers();
      renderForm();
      renderResults();
    });
    actions.appendChild(bPrint);
    actions.appendChild(bCsv);
    actions.appendChild(bClear);
    body.appendChild(actions);

    // Poza zakresem
    if (r.mode === 'poza-zakresem') {
      body.appendChild(
        el('div', { class: 'decision tone-warn', role: 'status' }, [
          el('p', { text: 'Rozporządzenie nie ma zastosowania do tego produktu — kwalifikację warto potwierdzić.' }),
          el('p', { text: 'Wynik nie jest wyliczany. To nie jest stwierdzenie zgodności: pytanie 1 ma odpowiedź „Nie”, więc dalsza ocena obowiązków nie ma sensu, dopóki kwalifikacja produktu nie zostanie potwierdzona (art. 2 ust. 1, art. 3 pkt 1, 3 i 10).' })
        ])
      );
    }

    // KPI
    var scoreValue, scoreSub, scoreTone;
    if (r.score.state === 'ok') {
      scoreValue = Audit.formatPercent(r.score.percent);
      scoreSub = 'z ' + r.score.applicable + ' pytań o obowiązki mających zastosowanie';
      scoreTone = TONE[r.risk.level];
    } else {
      scoreValue = '—';
      scoreSub = Audit.scoreText(r);
      scoreTone = 'info';
    }
    var riskSub = r.risk.provisional ? 'wynik wstępny' + (r.progress.unanswered ? ' — bez odpowiedzi: ' + r.progress.unanswered : '') + (r.qualification.gateUnresolved ? '; kwalifikacja nierozstrzygnięta' : '') + (r.qualification.conflict ? '; kwalifikacja do sprawdzenia' : '') + (r.qualification.unresolved && r.qualification.unresolved.length ? '; kategoria nierozstrzygnięta' : (r.qualification.resultUnresolved && r.qualification.resultUnresolved.length ? '; odpowiedź kwalifikacyjna do weryfikacji' : '')) +(r.qualification.modificationUnresolved && r.qualification.modificationUnresolved.length ? '; modyfikacja nierozstrzygnięta' : '') + (r.limitedScope && r.limitedScope.limited ? '; ograniczony zakres' : '') : r.risk.level === 'brak' ? 'brak podstaw do oceny' : 'wg progów i czerwonych flag';
    var grid = el('div', { class: 'kpi-grid' }, [
      kpi('Wskaźnik gotowości (pomocniczy)', scoreValue, scoreSub, scoreTone),
      kpi('Poziom ryzyka', r.risk.display, riskSub, TONE[r.risk.level]),
      kpi('Postęp wypełnienia', r.progress.answered + ' z ' + r.progress.total, 'obowiązki: ' + r.progress.scoredAnswered + ' z ' + r.progress.scoredTotal + (r.progress.unanswered ? '; bez odpowiedzi: ' + r.progress.unanswered : ''), 'info')
    ]);
    body.appendChild(grid);
    var progress = el('progress', { max: String(r.progress.total), value: String(r.progress.answered), 'aria-label': 'Postęp wypełnienia ankiety' });
    body.appendChild(el('div', { class: 'progress-row no-print' }, [progress]));

    if (r.risk.provisional && r.mode !== 'poza-zakresem') {
      body.appendChild(
        el('p', { class: 'warnings prov', role: 'status', text: Audit.provisionalText(r) })
      );
    }
    if (r.score.state === 'ok' && r.progress.scoredUnanswered > 0) {
      body.appendChild(
        el('p', { class: 'warnings', text: 'Wynik liczony wyłącznie z pytań o obowiązki, na które odpowiedziano (' + r.progress.scoredAnswered + ' z ' + r.progress.scoredTotal + '). Brakujące odpowiedzi mogą go zmienić.' })
      );
    }
    body.appendChild(el('ul', { class: 'reasons' }, r.risk.reasons.map(function (t) {
      return el('li', { text: t });
    })));

    // Czerwone flagi
    if (r.redFlags.length) {
      var box = el('section', { class: 'redflags', 'aria-labelledby': 'rf-title' });
      box.appendChild(el('h3', { id: 'rf-title', text: '⚑ Czerwone flagi (' + r.redFlags.length + ')' }));
      box.appendChild(el('p', { class: 'hint', text: 'Odpowiedź „Nie” przy obowiązku krytycznym podnosi poziom ryzyka do wysokiego niezależnie od wskaźnika.' }));
      box.appendChild(
        el('ul', {}, r.redFlags.map(function (f) {
          return el('li', {}, [el('strong', { text: f.nr + ': ' }), f.short + ' — ' + f.basis]);
        }))
      );
      body.appendChild(box);
    }

    // Ostrzeżenia i powiadomienia
    r.warnings.forEach(function (w) {
      body.appendChild(el('p', { class: 'warnings', text: w }));
    });
    r.notices.forEach(function (n) {
      body.appendChild(el('div', { class: 'notice tone-' + n.tone }, [el('strong', { text: n.title }), el('p', { class: 'notice-full', text: n.text }), el('p', { class: 'notice-short', text: n.short || n.text })]));
    });

    // Wykres
    body.appendChild(el('h3', { class: 'chart-heading', text: 'Gotowość wg bloków' }));
    var host = el('div', { class: 'chart-host' });
    host.innerHTML = Report.chartSvg(r.blocks);
    body.appendChild(host);

    // Luki
    body.appendChild(el('h3', { text: 'Luki i działania priorytetowe (' + r.gaps.length + ')' }));
    if (r.gaps.length) {
      body.appendChild(el('p', { class: 'hint', text: 'Kolejność: czerwone flagi → Nie → Częściowo.' }));
      body.appendChild(el('ol', { class: 'gaps' }, r.gaps.map(function (g, i) {
        return itemNode(g, i, 'gap');
      })));
    } else {
      body.appendChild(el('p', { class: 'empty', text: r.mode === 'poza-zakresem' ? 'Nie dotyczy — patrz informacja o kwalifikacji produktu.' : 'Brak luk wynikających z udzielonych odpowiedzi.' }));
    }

    // Do weryfikacji
    body.appendChild(el('h3', { text: 'Do weryfikacji (' + r.toVerify.length + ')' }));
    if (r.toVerify.length) {
      body.appendChild(el('p', { class: 'hint', text: '„Nie wiem” daje 0 punktów i nie jest zgodnością. „Częściowo” przy pytaniu kwalifikacyjnym nie jest brakiem obowiązku, ale też nie jest pewną odpowiedzią (bez punktów). Ustal stan faktyczny i odpowiedz ponownie.' }));
      body.appendChild(el('ol', { class: 'gaps' }, r.toVerify.map(function (v, i) {
        return itemNode(v, i, 'verify');
      })));
    } else {
      body.appendChild(el('p', { class: 'empty', text: 'Brak pozycji do weryfikacji.' }));
    }

    body.appendChild(el('p', { class: 'hint method', text: 'Progi: niskie od ' + Audit.THRESHOLDS.low + '%, średnie od ' + Audit.THRESHOLDS.medium + '%, wysokie poniżej; czerwona flaga zawsze daje poziom wysoki. Wskaźnik jest pomocniczy i nie stanowi oceny zgodności.' }));
  }

  function downloadCsv() {
    var csv = Report.toCsv(Audit.evaluate(answers), answers, { date: todayText() });
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'samoocena-2023-1230.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  renderForm();
  renderResults();
})();
