/* Eksporty wyniku: wykres SVG gotowości wg bloków oraz CSV (Excel PL). Bez DOM. */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./questions.js'), require('./audit.js'));
  } else {
    root.B3Report = factory(root.B3Questions, root.B3Audit);
  }
})(typeof self !== 'undefined' ? self : this, function (Data, Audit) {
  'use strict';

  function esc(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  var STATE_TEXT = {
    'bez-punktacji': 'pytania kwalifikacyjne — bez punktacji',
    'brak-odpowiedzi': 'brak odpowiedzi',
    'nie-dotyczy': 'nie dotyczy',
    'poza-zakresem': 'poza zakresem'
  };

  function tone(percent) {
    if (percent >= Audit.THRESHOLDS.low) return 'ok';
    if (percent >= Audit.THRESHOLDS.medium) return 'warn';
    return 'bad';
  }

  function blockText(b) {
    if (b.state === 'wynik') {
      return b.short + ': ' + Audit.formatPercent(b.percent) + (b.incomplete ? ' (nie wszystkie pytania wypełnione)' : '');
    }
    return b.short + ': ' + STATE_TEXT[b.state];
  }

  /* Wykres słupkowy poziomy: gotowość wg bloków. Stany bez wyniku pokazują tylko pusty tor i opis. */
  function chartSvg(blocks) {
    var W = 680;
    var rowH = 42;
    var top = 14;
    var labelW = 250;
    var barX = labelW + 10;
    var barW = 300;
    var anyIncomplete = blocks.some(function (b) {
      return b.state === 'wynik' && b.incomplete;
    });
    // Stopka z przypisem tylko wtedy, gdy któryś blok jest oznaczony gwiazdką.
    var H = top + blocks.length * rowH + (anyIncomplete ? 32 : 14);
    var desc = blocks.map(blockText).join('. ') + '.';
    var out = [];
    out.push(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-labelledby="chart-title chart-desc" focusable="false">'
    );
    out.push('<title id="chart-title">Gotowość wg bloków tematycznych</title>');
    out.push('<desc id="chart-desc">' + esc(desc) + '</desc>');
    blocks.forEach(function (b, i) {
      var y = top + i * rowH;
      var cy = y + 16;
      out.push('<text class="svg-text" x="0" y="' + (cy + 5) + '">' + esc(b.short) + '</text>');
      out.push('<rect class="svg-track" x="' + barX + '" y="' + (y + 4) + '" width="' + barW + '" height="24" rx="4"/>');
      if (b.state === 'wynik') {
        var p = Math.max(0, Math.min(100, b.percent));
        var w = Math.round((p / 100) * barW * 10) / 10;
        if (w > 0) {
          out.push('<rect class="svg-' + tone(p) + '" x="' + barX + '" y="' + (y + 4) + '" width="' + w + '" height="24" rx="4"/>');
        }
        var label = Audit.formatPercent(p) + (b.incomplete ? ' *' : '');
        out.push('<text class="svg-text-bold" x="' + (barX + barW + 12) + '" y="' + (cy + 5) + '">' + esc(label) + '</text>');
      } else {
        out.push('<text class="svg-text-muted" x="' + (barX + 10) + '" y="' + (cy + 4) + '">' + esc(STATE_TEXT[b.state]) + '</text>');
      }
    });
    // Znaczniki progów (80% i 50%).
    [Audit.THRESHOLDS.medium, Audit.THRESHOLDS.low].forEach(function (t) {
      var x = barX + (t / 100) * barW;
      out.push('<line class="svg-grid" x1="' + x + '" y1="' + top + '" x2="' + x + '" y2="' + (top + blocks.length * rowH - 6) + '"/>');
      out.push('<text class="svg-text-muted" x="' + (x - 12) + '" y="' + (top + blocks.length * rowH + 8) + '">' + t + '%</text>');
    });
    if (anyIncomplete) {
      out.push('<text class="svg-text-muted" x="0" y="' + (H - 4) + '">* nie wszystkie pytania bloku wypełniono; wynik liczony z udzielonych odpowiedzi</text>');
    }
    out.push('</svg>');
    return out.join('');
  }

  /* ---- CSV ---- */

  var BOM = '﻿';

  /* Neutralizacja formuł: wartość zaczynająca się od = + - @ tabulatora lub CR dostaje apostrof na początku. */
  function neutralize(value) {
    var s = value === null || value === undefined ? '' : String(value);
    if (s.length && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return s;
  }

  function cell(value) {
    var s = neutralize(value);
    if (/[;"\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  function row(cells) {
    return cells.map(cell).join(';');
  }

  function toCsv(result, answers, meta) {
    var date = (meta && meta.date) || '';
    var lines = [];
    var Q = Data.QUESTIONS;
    var blockTitle = {};
    Data.BLOCKS.forEach(function (b) {
      blockTitle[b.id] = b.title;
    });

    lines.push(row(['Podsumowanie samooceny gotowości na rozporządzenie (UE) 2023/1230']));
    lines.push(row(['Pole', 'Wartość']));
    lines.push(row(['Data wygenerowania', date]));
    lines.push(row(['Komunikat stały', Data.FIXED_MESSAGE]));
    lines.push(row(['Wskaźnik gotowości (pomocniczy, nie ocena zgodności)', Audit.scoreText(result)]));
    var outOfScope = result.mode === 'poza-zakresem';
    lines.push(row(['Status wyniku', result.risk.provisional ? 'WSTĘPNY' : outOfScope ? 'poza zakresem (do potwierdzenia)' : result.risk.level === 'brak' ? 'brak podstaw do oceny' : 'kompletny']));
    if (result.risk.provisional && !outOfScope) lines.push(row(['Powód wyniku wstępnego', Audit.provisionalText(result)]));
    lines.push(row(['Poziom ryzyka', result.risk.display]));
    lines.push(row(['Uzasadnienie poziomu ryzyka', result.risk.reasons.join(' ')]));
    lines.push(row(['Postęp wypełnienia', result.progress.answered + ' z ' + result.progress.total + ' pytań']));
    lines.push(row(['Pytania bez odpowiedzi', result.progress.unanswered]));
    lines.push(row(['Pytania o obowiązki z odpowiedzią', result.progress.scoredAnswered + ' z ' + result.progress.scoredTotal]));
    lines.push(row(['Liczba czerwonych flag', result.redFlags.length]));
    lines.push(row(['Liczba luk (Nie i Częściowo)', result.gaps.length]));
    lines.push(row(['Liczba pozycji do weryfikacji (Nie wiem i Częściowo przy pytaniach kwalifikacyjnych)', result.toVerify.length]));
    lines.push('');

    lines.push(row(['Ostrzeżenia i powiadomienia kwalifikacyjne']));
    lines.push(row(['Rodzaj', 'Treść']));
    result.warnings.forEach(function (w) {
      lines.push(row(['Ostrzeżenie', w]));
    });
    result.notices.forEach(function (n) {
      lines.push(row(['Powiadomienie', n.title + '. ' + n.text]));
    });
    if (!result.warnings.length && !result.notices.length) lines.push(row(['—', 'brak']));
    lines.push('');

    lines.push(row(['Wynik wg bloków']));
    lines.push(row(['Blok', 'Wynik', 'Pytania punktowane z odpowiedzią']));
    result.blocks.forEach(function (b) {
      var val = b.state === 'wynik' ? Audit.formatPercent(b.percent) : STATE_TEXT[b.state];
      lines.push(row([b.title, val, b.scoredCount ? b.answered + ' z ' + b.scoredCount : '—']));
    });
    lines.push('');

    lines.push(row(['Odpowiedzi']));
    lines.push(
      row(['Nr', 'Blok', 'Pytanie', 'Podstawa prawna', 'Rodzaj pytania', 'Odpowiedź', 'Odpowiedź uwzględniona w wyniku', 'Punkty', 'Czerwona flaga'])
    );
    var KIND = {
      gate: 'kwalifikacja (bez punktów)',
      class: 'kwalifikacja kategorii (bez punktów)',
      scenario: 'zdarzenie (bez punktów)',
      obligation: 'obowiązek (punktowane)'
    };
    var flagIds = {};
    result.redFlags.forEach(function (f) {
      flagIds[f.id] = true;
    });
    Q.forEach(function (q) {
      var given = (answers || {})[q.id];
      var givenLabel = given && Data.ANSWER_LABELS[given] ? Data.ANSWER_LABELS[given] : 'brak odpowiedzi';
      var eff = result.effective[q.id];
      var effLabel = eff ? Data.ANSWER_LABELS[eff] : 'brak odpowiedzi';
      var pts = '';
      if (!outOfScope && q.kind === 'obligation' && eff && eff !== 'nd') pts = String(Audit.POINTS[eff]).replace('.', ',');
      lines.push(
        row([q.nr, blockTitle[q.block], q.text, q.basis, KIND[q.kind], givenLabel, effLabel, pts, flagIds[q.id] ? 'tak' : 'nie'])
      );
    });
    lines.push('');

    lines.push(row(['Luki i działania priorytetowe']));
    lines.push(row(['Lp.', 'Priorytet', 'Nr', 'Pytanie', 'Odpowiedź', 'Odwołanie', 'Działanie']));
    result.gaps.forEach(function (g, i) {
      lines.push(row([i + 1, Audit.GROUP_LABEL[g.group], g.nr, g.short, g.answerLabel, g.basis, g.action]));
    });
    lines.push('');

    lines.push(row(['Do weryfikacji (Nie wiem; Częściowo przy pytaniach kwalifikacyjnych)']));
    lines.push(row(['Lp.', 'Nr', 'Pytanie', 'Odpowiedź', 'Obowiązek krytyczny', 'Odwołanie', 'Co sprawdzić']));
    result.toVerify.forEach(function (v, i) {
      lines.push(row([i + 1, v.nr, v.short, v.answerLabel, v.critical ? 'tak' : 'nie', v.basis, (v.note ? v.note + ' ' : '') + v.check]));
    });
    lines.push('');

    lines.push(row(['Zastrzeżenie']));
    lines.push(row(['„' + Data.DISCLAIMER + '”']));

    return BOM + lines.join('\r\n') + '\r\n';
  }

  return {
    chartSvg: chartSvg,
    toCsv: toCsv,
    neutralize: neutralize,
    csvCell: cell,
    BOM: BOM
  };
});
