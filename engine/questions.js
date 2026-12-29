/* Dane pytań, bloków i stałych komunikatów. Działa w przeglądarce (window.B3Questions) i w Node (module.exports). */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.B3Questions = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FIXED_MESSAGE = 'Od 20 stycznia 2027 r. rozporządzenie (UE) 2023/1230 stosuje się zamiast dyrektywy 2006/42/WE.';

  var TRANSITION_NOTE =
    'Rozporządzenie obowiązuje od 19 lipca 2023 r. (art. 54), ale co do zasady stosuje się je od 20 stycznia 2027 r. ' +
    'Do 19 stycznia 2027 r. punktem odniesienia dla wprowadzania maszyn do obrotu pozostaje dyrektywa 2006/42/WE.';

  var DELEGATED_NOTE =
    'Czy Komisja przyjęła już akt delegowany na podstawie art. 8 (w brzmieniu nadanym rozporządzeniem (UE) 2026/1744) — ' +
    'obszar do potwierdzenia z doradcą. Pytania bloku 5 opierają się wyłącznie na obecnym tekście załącznika III.';

  var DISCLAIMER =
    'Ten test ma charakter wyłącznie informacyjny i służy wstępnej samoocenie. Nie stanowi porady prawnej ani opinii prawnej, ' +
    'nie jest oceną zgodności w rozumieniu rozporządzenia (UE) 2023/1230 i nie zastępuje oceny producenta, badania przez jednostkę ' +
    'notyfikowaną ani konsultacji z prawnikiem lub specjalistą ds. bezpieczeństwa maszyn. Wynik zależy od odpowiedzi użytkownika ' +
    'i nie przesądza o zgodności konkretnej maszyny. Podstawą pytań jest rozporządzenie Parlamentu Europejskiego i Rady (UE) 2023/1230 ' +
    'z dnia 14 czerwca 2023 r. (Dz.U. UE L 165 z 29.6.2023, s. 1), ze sprostowaniem w Dz.U. UE L 169 z 4.7.2023, s. 35, oraz zmianami ' +
    'wprowadzonymi rozporządzeniami (UE) 2024/2748 i (UE) 2026/1744, a także sprostowaniem z 18.11.2026 (Dz.U. UE L 2026/90989). ' +
    'Rozporządzenie stosuje się od 20 stycznia 2027 r. Stan prawny na 29 grudnia 2026 r. Źródło: EUR-Lex.';

  var ANSWER_LABELS = {
    tak: 'Tak',
    czesciowo: 'Częściowo',
    nie: 'Nie',
    nd: 'Nie dotyczy',
    niewiem: 'Nie wiem'
  };

  var BLOCKS = [
    {
      id: 1,
      short: '1. Kwalifikacja produktu',
      title: 'Kwalifikacja produktu i procedura oceny zgodności',
      basis: 'załącznik I część A i B'
    },
    { id: 2, short: '2. Istotna modyfikacja', title: 'Istotna modyfikacja', basis: 'art. 3 pkt 16, art. 18' },
    {
      id: 3,
      short: '3. Instrukcja i deklaracja UE',
      title: 'Instrukcja obsługi, w tym cyfrowa, i deklaracja zgodności UE',
      basis: 'art. 10 ust. 7 i 8, art. 21'
    },
    {
      id: 4,
      short: '4. Cyberbezpieczeństwo',
      title: 'Cyberbezpieczeństwo układów sterowania i ochrona przed uszkodzeniem',
      basis: 'załącznik III pkt 1.1.9, 1.2.1, 1.2.6'
    },
    {
      id: 5,
      short: '5. Uczenie maszynowe i autonomia',
      title: 'Funkcje z uczeniem maszynowym, samozmieniające się zachowanie i maszyny autonomiczne',
      basis: 'załącznik I część A pkt 5 i 6, załącznik III'
    }
  ];

  /*
   * kind:
   *  gate       – bramka kwalifikacji (pytanie 1), bez punktów,
   *  class      – pytanie klasyfikacyjne (kategoria, procedura), bez punktów,
   *  scenario   – pytanie o zdarzenie (modyfikacja), bez punktów,
   *  obligation – pytanie o obowiązek, punktowane.
   * critical – odpowiedź „Nie” = czerwona flaga (tylko pytania o obowiązki).
   * allowed  – odpowiedzi dostępne w interfejsie i akceptowane przez silnik (przy każdym pytaniu wszystkie pięć).
   */
  var ALL_ANSWERS = ['tak', 'czesciowo', 'nie', 'nd', 'niewiem'];

  var QUESTIONS = [
    {
      id: '1',
      nr: 'Pytanie 1',
      block: 1,
      kind: 'gate',
      critical: false,
      allowed: ALL_ANSWERS,
      title: 'Kwalifikacja produktu',
      short: 'Czy produkt jest maszyną, produktem powiązanym lub maszyną nieukończoną',
      text:
        'Czy produkt, który zakład wytwarza, modernizuje albo oddaje do własnego użytku, jest maszyną lub produktem powiązanym w rozumieniu rozporządzenia ' +
        '(wyposażenie wymienne, element bezpieczeństwa, osprzęt do podnoszenia, łańcuchy, liny i pasy, odłączalne urządzenie do mechanicznego przenoszenia napędu) ' +
        'albo maszyną nieukończoną?',
      basis: 'art. 2 ust. 1; art. 3 pkt 1, 3 i 10',
      refs: ['art. 2 ust. 1', 'art. 3 pkt 1', 'art. 3 pkt 3', 'art. 3 pkt 10'],
      explain: [
        'Podstawa: art. 2 ust. 1 (zakres) oraz definicje w art. 3 pkt 1 (maszyna, w tym lit. d — zespoły maszyn zestawione i sterowane tak, że działają jako zintegrowana całość, co obejmuje linie produkcyjne), pkt 3 (element bezpieczeństwa, także cyfrowy, w tym oprogramowanie) i pkt 10 (maszyna nieukończona).',
        'Tak: przejdź dalej. Nie: rozporządzenie nie ma zastosowania do tego produktu — kwalifikację warto potwierdzić. Nie wiem: sprawa do sprawdzenia.'
      ],
      hint: 'Odpowiedź „Nie” kończy ocenę z informacją, że kwalifikację warto potwierdzić. Uwaga: pytanie obejmuje także maszynę nieukończoną, a ankieta nie odróżnia jej od gotowej maszyny — pytania o instrukcję obsługi i deklarację zgodności UE są sformułowane dla maszyny lub produktu powiązanego; dla maszyny nieukończonej trzeba osobno potwierdzić właściwe obowiązki z doradcą.',
      check: 'Ustal, czy produkt (także linia produkcyjna jako zespół maszyn) mieści się w definicjach z art. 3 pkt 1, 3 i 10 oraz w zakresie art. 2 ust. 1.'
    },
    {
      id: '2',
      nr: 'Pytanie 2',
      block: 1,
      kind: 'class',
      critical: false,
      allowed: ALL_ANSWERS,
      title: 'Kategoria z załącznika I część A',
      short: 'Czy produkt należy do kategorii z załącznika I część A',
      text: 'Czy produkt należy do kategorii z załącznika I część A?',
      basis: 'art. 6 ust. 1; zał. I część A; art. 25 ust. 2',
      refs: ['art. 6 ust. 1', 'zał. I część A', 'art. 25 ust. 2'],
      explain: [
        'Podstawa: art. 6 ust. 1 oraz załącznik I część A: pkt 1 odłączalne urządzenia do mechanicznego przenoszenia napędu wraz z osłonami; pkt 2 osłony tych urządzeń; pkt 3 podnośniki do obsługi pojazdów; pkt 4 przenośne maszyny montażowe i inne udarowe uruchamiane za pomocą nabojów; pkt 5 elementy bezpieczeństwa o całkowicie lub częściowo samozmieniającym się zachowaniu z wykorzystaniem uczenia maszynowego, które zapewniają funkcje bezpieczeństwa; pkt 6 maszyny z wbudowanymi systemami o całkowicie lub częściowo samozmieniającym się zachowaniu z wykorzystaniem uczenia maszynowego, które zapewniają funkcje bezpieczeństwa i które nie zostały wprowadzone do obrotu niezależnie, wyłącznie w odniesieniu do tych systemów.',
        'Skutek odpowiedzi „Tak” (art. 25 ust. 2): producent stosuje jedną z procedur — badanie typu UE (moduł B, załącznik VII), po którym następuje moduł C (załącznik VIII); pełne zapewnienie jakości (moduł H, załącznik IX); albo weryfikację jednostkową (moduł G, załącznik X). Każda z nich przewiduje udział jednostki notyfikowanej. Producent nie może tu poprzestać na wewnętrznej kontroli produkcji.'
      ],
      hint: 'Pytanie kwalifikacyjne — nie jest punktowane. Warunkowo: gdy pytanie 1 = „Tak” i odpowiedzi są spójne, „Tak” wskazuje procedurę z udziałem jednostki notyfikowanej; przy nierozstrzygniętym zakresie lub sprzecznych odpowiedziach rekomendacja procedury jest wstrzymana.',
      check: 'Porównaj produkt z pkt 1–6 załącznika I część A.'
    },
    {
      id: '3',
      nr: 'Pytanie 3',
      block: 1,
      kind: 'class',
      critical: false,
      allowed: ALL_ANSWERS,
      title: 'Kategoria z załącznika I część B',
      short: 'Czy produkt należy do kategorii z załącznika I część B',
      text:
        'Czy produkt należy do kategorii z załącznika I część B (m.in. pkt 9 prasy do obróbki metali na zimno z ręcznym podawaniem lub odbieraniem, ' +
        'pkt 10 i 11 wtryskarki lub prasy do tworzyw sztucznych lub gumy z ręcznym podawaniem lub odbieraniem, pkt 15 urządzenia ochronne przeznaczone do wykrywania obecności osób, ' +
        'pkt 17 układy logiczne zapewniające funkcje bezpieczeństwa)?',
      basis: 'art. 6 ust. 1; art. 25 ust. 3; zał. I część B pkt 1–19',
      refs: ['art. 6 ust. 1', 'art. 25 ust. 3', 'zał. I część B'],
      explain: [
        'Podstawa: art. 6 ust. 1 i art. 25 ust. 3 oraz załącznik I część B pkt 1–19.',
        'Skutek odpowiedzi „Tak”: wewnętrzna kontrola produkcji (moduł A, załącznik VI) jest dopuszczalna tylko wtedy, gdy produkt zaprojektowano i wytworzono zgodnie z normami zharmonizowanymi lub wspólnymi specyfikacjami właściwymi dla tej kategorii, obejmującymi wszystkie odpowiednie zasadnicze wymagania. W przeciwnym razie stosuje się moduł B+C, H albo G, czyli z udziałem jednostki notyfikowanej (art. 25 ust. 3 akapit drugi i trzeci).',
        'Jeżeli produkt nie jest wymieniony ani w części A, ani w części B: art. 25 ust. 4 — moduł A.'
      ],
      hint: 'Pytanie kwalifikacyjne — nie jest punktowane.',
      check: 'Porównaj produkt z pkt 1–19 załącznika I część B.'
    },
    {
      id: '4',
      nr: 'Pytanie 4',
      block: 2,
      kind: 'scenario',
      critical: false,
      allowed: ALL_ANSWERS,
      title: 'Zmiana po wprowadzeniu do obrotu',
      short: 'Czy zakład zmienił maszynę w sposób nieprzewidziany przez producenta',
      text:
        'Czy po wprowadzeniu maszyny do obrotu lub oddaniu jej do użytku zakład zmienił ją fizycznie albo cyfrowo w sposób, którego producent nie przewidział ani nie zaplanował?',
      basis: 'art. 3 pkt 16',
      refs: ['art. 3 pkt 16'],
      explain: [
        'Podstawa: art. 3 pkt 16. Odpowiedź „Nie” oznacza, że pytanie 5 może być „Nie dotyczy” — aplikacja ustawia je wtedy automatycznie.'
      ],
      hint: 'Pytanie o zdarzenie, nie o obowiązek — nie jest punktowane.',
      check: 'Zestaw zmiany fizyczne i cyfrowe wprowadzone po oddaniu maszyny do użytku z tym, co przewidział producent (art. 3 pkt 16).'
    },
    {
      id: '5',
      nr: 'Pytanie 5',
      block: 2,
      kind: 'scenario',
      critical: false,
      allowed: ALL_ANSWERS,
      autoNaWhen: { id: '4', answer: 'nie' },
      title: 'Wpływ zmiany na bezpieczeństwo',
      short: 'Czy zmiana wpływa na bezpieczeństwo (istotna modyfikacja)',
      text:
        'Czy ta zmiana wpływa na bezpieczeństwo, tworząc nowe zagrożenie albo zwiększając istniejące ryzyko, i czy wymaga dodania osłon lub urządzeń ochronnych, ' +
        'których działanie wymaga modyfikacji istniejącego systemu związanego z bezpieczeństwem (art. 3 pkt 16 lit. a), albo zastosowania dodatkowych środków ochronnych ' +
        'dla zapewnienia stateczności lub wytrzymałości mechanicznej (art. 3 pkt 16 lit. b)?',
      basis: 'art. 3 pkt 16 lit. a i b; art. 18',
      refs: ['art. 3 pkt 16', 'art. 3 pkt 16 lit. a', 'art. 3 pkt 16 lit. b', 'art. 18'],
      explain: [
        'Tak na pytanie 4 i Tak na pytanie 5: zmiana jest istotną modyfikacją.',
        'Podstawa skutku: art. 18. Osobę fizyczną lub prawną, która dokonuje istotnej modyfikacji, uznaje się za producenta i podlega ona obowiązkom producenta z art. 10 w odniesieniu do tej maszyny lub produktu powiązanego albo, jeżeli modyfikacja wpływa na bezpieczeństwo wyłącznie części zespołu maszyn, w odniesieniu do tej części, jak wykazano w ocenie ryzyka. Osoba ta zapewnia zgodność z rozporządzeniem, oświadcza ją na swoją wyłączną odpowiedzialność i stosuje odpowiednią procedurę oceny zgodności z art. 25 ust. 2, 3 i 4.',
        'Wyjątek dla użytkownika nieprofesjonalnego (art. 18 zdanie ostatnie) nie dotyczy zakładu produkcyjnego, bo jest on użytkownikiem profesjonalnym w rozumieniu art. 3 pkt 36.',
        'Uwaga czasowa: art. 18 stosuje się od 20 stycznia 2027 r. (art. 54 akapit drugi).'
      ],
      hint: 'Jeżeli pytanie 4 ma odpowiedź „Nie”, to pytanie jest automatycznie „Nie dotyczy”.',
      check: 'Oceń, czy zmiana tworzy nowe zagrożenie lub zwiększa ryzyko i czy spełnia warunek z art. 3 pkt 16 lit. a lub b.'
    },
    {
      id: '6',
      nr: 'Pytanie 6',
      block: 3,
      kind: 'obligation',
      critical: true,
      allowed: ALL_ANSWERS,
      title: 'Instrukcja obsługi',
      short: 'Instrukcja obsługi i informacje z załącznika III (także cyfrowa)',
      text:
        'Czy do maszyny dołączono instrukcję obsługi i informacje określone w załączniku III, a jeżeli instrukcja jest cyfrowa, czy spełnia wszystkie warunki z art. 10 ust. 7?',
      basis: 'art. 10 ust. 7; zał. III',
      refs: ['art. 10 ust. 7', 'zał. III'],
      explain: [
        'Podstawa: art. 10 ust. 7. Instrukcja może być udostępniona w postaci cyfrowej. Wtedy producent: a) wskazuje na maszynie, a gdy to niemożliwe na opakowaniu lub w dokumencie towarzyszącym, sposób uzyskania dostępu do instrukcji cyfrowej; b) prezentuje ją w formacie umożliwiającym wydrukowanie, pobranie i zapisanie na urządzeniu elektronicznym, z dostępem w dowolnym momencie, w szczególności podczas awarii (także gdy instrukcja jest wbudowana w oprogramowanie); c) udostępnia ją online w przewidywanym cyklu życia maszyny oraz przez co najmniej 10 lat po wprowadzeniu do obrotu.',
        'Na żądanie użytkownika wyrażone w momencie zakupu producent dostarcza bezpłatnie, w terminie miesiąca, instrukcję w formie papierowej.',
        'Dla maszyny przeznaczonej dla użytkowników nieprofesjonalnych lub takiej, którą w dających się racjonalnie przewidzieć warunkach mogą wykorzystywać użytkownicy nieprofesjonalni, producent dostarcza w formie papierowej informacje dotyczące bezpieczeństwa istotne dla oddania do użytkowania i bezpiecznego korzystania.',
        'Instrukcja ma być w języku łatwo zrozumiałym dla użytkowników, wskazanym przez państwo członkowskie.'
      ],
      hint: 'Obowiązek krytyczny: odpowiedź „Nie” to czerwona flaga.',
      action:
        'Dołącz do maszyny instrukcję obsługi i informacje określone w załączniku III. Jeżeli instrukcja jest cyfrowa: wskaż na maszynie (a gdy to niemożliwe — na opakowaniu lub w dokumencie towarzyszącym) sposób dostępu, zapewnij format do wydrukowania, pobrania i zapisania z dostępem w dowolnym momencie (także podczas awarii) i udostępniaj ją online przez cykl życia maszyny oraz co najmniej 10 lat po wprowadzeniu do obrotu. Zapewnij język łatwo zrozumiały dla użytkowników, wskazany przez państwo członkowskie.',
      check: 'Sprawdź, czy instrukcja i informacje z załącznika III są dołączone, a dla instrukcji cyfrowej — czy spełnione są warunki a–c z art. 10 ust. 7.'
    },
    {
      id: '7',
      nr: 'Pytanie 7',
      block: 3,
      kind: 'obligation',
      critical: true,
      allowed: ALL_ANSWERS,
      title: 'Deklaracja zgodności UE',
      short: 'Deklaracja zgodności UE lub dostęp do niej (adres, kod)',
      text:
        'Czy do maszyny dołączono deklarację zgodności UE, albo czy w instrukcji i w informacjach z załącznika III podano adres strony internetowej lub kod nadający się do odczytu maszynowego, który daje do niej dostęp?',
      basis: 'art. 10 ust. 8; art. 21; zał. V część A; art. 10 ust. 3',
      refs: ['art. 10 ust. 8', 'art. 21', 'zał. V część A', 'art. 10 ust. 3'],
      explain: [
        'Podstawa: art. 10 ust. 8. Cyfrowe deklaracje zgodności UE są udostępniane online w trakcie przewidywanego cyklu życia, a w każdym razie przez co najmniej 10 lat po wprowadzeniu do obrotu lub oddaniu do użytku.',
        'Treść deklaracji: art. 21 (deklaracja potwierdza spełnienie zasadniczych wymagań z załącznika III, sporządza się ją według wzoru z załącznika V część A, jest stale aktualizowana; przy kilku aktach unijnych sporządza się jedną deklarację; producent przyjmuje odpowiedzialność za zgodność).',
        'Załącznik V część A wymienia m.in. w pkt 1 określenie maszyny lub produktu powiązanego albo maszyny w znacznym stopniu zmodyfikowanej (w brzmieniu sprostowania z 18.11.2026: numer produktu, rodzaju, modelu, partii lub numer seryjny), w pkt 8 dane jednostki notyfikowanej, jeżeli brała udział, a w pkt 9 wskazanie modułu A, jeżeli go zastosowano.',
        'Dokumentację techniczną i deklarację zgodności UE przechowuje się do dyspozycji organów nadzoru rynku przez co najmniej 10 lat (art. 10 ust. 3).'
      ],
      hint: 'Obowiązek krytyczny: odpowiedź „Nie” to czerwona flaga.',
      action:
        'Dołącz deklarację zgodności UE albo podaj w instrukcji i informacjach z załącznika III adres strony internetowej lub kod do odczytu maszynowego z dostępem do niej; deklaracje cyfrowe udostępniaj online w cyklu życia, co najmniej 10 lat. Sprawdź treść i aktualność deklaracji względem wzoru z załącznika V część A (art. 21). Dokumentację techniczną i deklarację przechowuj do dyspozycji organów nadzoru rynku co najmniej 10 lat (art. 10 ust. 3).',
      check: 'Sprawdź, czy deklaracja zgodności UE jest dołączona lub dostępna pod podanym adresem albo kodem, i czy jej treść odpowiada załącznikowi V część A.'
    },
    {
      id: '8',
      nr: 'Pytanie 8',
      block: 4,
      kind: 'obligation',
      critical: true,
      allowed: ALL_ANSWERS,
      title: 'Zabezpieczenie przed uszkodzeniem',
      short: 'Zabezpieczenie sprzętu i oprogramowania przed uszkodzeniem (pkt 1.1.9)',
      text:
        'Czy połączenie maszyny z innym urządzeniem, także zdalnym, nie prowadzi do sytuacji zagrożenia, a sprzęt i oprogramowanie istotne dla zgodności są zabezpieczone przed przypadkowym lub zamierzonym uszkodzeniem?',
      basis: 'zał. III pkt 1.1.9 „Zabezpieczenie przed uszkodzeniem”',
      refs: ['zał. III pkt 1.1.9'],
      explain: [
        'Podstawa: załącznik III pkt 1.1.9 „Zabezpieczenie przed uszkodzeniem”. Punkt wymaga m.in., aby część składowa sprzętu komputerowego, która nadaje sygnał lub przekazuje dane istotne dla połączenia lub dostępu do oprogramowania mającego zasadnicze znaczenie dla zgodności, była odpowiednio zabezpieczona przed przypadkowym lub zamierzonym uszkodzeniem.',
        'Maszyna rejestruje dowody uprawnionej lub nieuprawnionej interwencji w tę część, a także w odniesieniu do oprogramowania, jego zmiany albo konfiguracji. Maszyna musi rozpoznawać zainstalowane oprogramowanie niezbędne do bezpiecznego działania i udostępniać tę informację w łatwo dostępnej formie.'
      ],
      hint: 'Obowiązek krytyczny: odpowiedź „Nie” to czerwona flaga.',
      action:
        'Zabezpiecz część sprzętu nadającą sygnał lub przekazującą dane istotne dla połączenia lub dostępu do oprogramowania o zasadniczym znaczeniu dla zgodności przed przypadkowym lub zamierzonym uszkodzeniem. Zapewnij rejestrowanie dowodów uprawnionej i nieuprawnionej interwencji (także zmiany lub konfiguracji oprogramowania) oraz rozpoznawanie zainstalowanego oprogramowania niezbędnego do bezpiecznego działania, z informacją podaną w łatwo dostępnej formie.',
      check: 'Sprawdź połączenia maszyny z innymi urządzeniami (także zdalnymi), zabezpieczenie sprzętu i oprogramowania oraz rejestrowanie interwencji — zgodnie z załącznikiem III pkt 1.1.9.'
    },
    {
      id: '9',
      nr: 'Pytanie 9',
      block: 4,
      kind: 'obligation',
      critical: true,
      allowed: ALL_ANSWERS,
      title: 'Bezpieczeństwo i niezawodność układów sterowania',
      short: 'Odporność układów sterowania na ingerencję i awarie (pkt 1.2.1)',
      text:
        'Czy układy sterowania są zaprojektowane tak, aby wytrzymać przewidywalne próby doprowadzenia do sytuacji zagrożenia podejmowane w złym zamiarze przez osoby trzecie, a awarie i błędy sprzętu lub logiki sterowania nie prowadzą do sytuacji zagrożenia?',
      basis: 'zał. III pkt 1.2.1 „Bezpieczeństwo i niezawodność układów sterowania”, lit. a–c i f',
      refs: ['zał. III pkt 1.2.1'],
      explain: [
        'Podstawa: załącznik III pkt 1.2.1 „Bezpieczeństwo i niezawodność układów sterowania”, lit. a–c.',
        'Lit. f wymaga, aby rejestrowanie danych o ingerencji oraz o wersji oprogramowania realizującego funkcję bezpieczeństwa, zainstalowanego po wprowadzeniu do obrotu lub oddaniu do użytku, było możliwe przez pięć lat od instalacji, wyłącznie w celu wykazania zgodności na uzasadniony wniosek właściwego organu krajowego.'
      ],
      hint: 'Obowiązek krytyczny: odpowiedź „Nie” to czerwona flaga.',
      action:
        'Zaprojektuj układy sterowania tak, aby wytrzymywały przewidywalne próby doprowadzenia do sytuacji zagrożenia podejmowane w złym zamiarze przez osoby trzecie, a awarie i błędy sprzętu lub logiki sterowania nie prowadziły do zagrożenia (zał. III pkt 1.2.1 lit. a–c). Zapewnij rejestrowanie danych o ingerencji i wersji oprogramowania realizującego funkcję bezpieczeństwa przez pięć lat od instalacji (lit. f).',
      check: 'Sprawdź układy sterowania względem załącznika III pkt 1.2.1 lit. a–c oraz możliwość rejestrowania danych z lit. f.'
    },
    {
      id: '9a',
      nr: 'Pytanie uzupełniające do pytania 9',
      block: 4,
      kind: 'obligation',
      critical: false,
      allowed: ALL_ANSWERS,
      title: 'Przerwa i wahania zasilania lub łączności',
      short: 'Przerwa, przywrócenie lub wahania zasilania i łączności (pkt 1.2.6)',
      text:
        'Czy przerwa, przywrócenie albo wahania zasilania lub połączenia z siecią komunikacyjną nie prowadzą do sytuacji zagrożenia, w tym do nieoczekiwanego uruchomienia?',
      basis: 'zał. III pkt 1.2.6',
      refs: ['zał. III pkt 1.2.6'],
      explain: ['Podstawa: załącznik III pkt 1.2.6 (pytanie uzupełniające z pytania 9).'],
      hint: 'Pytanie uzupełniające do pytania 9, punktowane jak pozostałe obowiązki.',
      action:
        'Sprawdź i zapewnij, aby przerwa, przywrócenie albo wahania zasilania lub połączenia z siecią komunikacyjną nie prowadziły do sytuacji zagrożenia, w tym do nieoczekiwanego uruchomienia (zał. III pkt 1.2.6).',
      check: 'Sprawdź zachowanie maszyny przy przerwie, przywróceniu i wahaniach zasilania lub połączenia z siecią komunikacyjną (zał. III pkt 1.2.6).'
    },
    {
      id: '10',
      nr: 'Pytanie 10',
      block: 5,
      kind: 'class',
      critical: false,
      allowed: ALL_ANSWERS,
      title: 'Uczenie maszynowe w funkcjach bezpieczeństwa',
      short: 'Czy maszyna ma samozmieniające się zachowanie (uczenie maszynowe) w funkcjach bezpieczeństwa',
      text:
        'Czy maszyna albo jej element bezpieczeństwa ma całkowicie lub częściowo samozmieniające się zachowanie z wykorzystaniem uczenia maszynowego i zapewnia funkcje bezpieczeństwa?',
      basis: 'zał. I część A pkt 5 i 6; art. 25 ust. 2',
      refs: ['zał. I część A pkt 5', 'zał. I część A pkt 6', 'art. 25 ust. 2'],
      explain: [
        'Podstawa: załącznik I część A pkt 5 i 6 oraz art. 25 ust. 2 (udział jednostki notyfikowanej, zob. pytanie 2).'
      ],
      hint: 'Pytanie kwalifikacyjne — nie jest punktowane. Warunkowo: gdy pytanie 1 = „Tak” i odpowiedzi są spójne, „Tak” wskazuje procedurę z udziałem jednostki notyfikowanej; przy nierozstrzygniętym zakresie lub sprzecznych odpowiedziach rekomendacja procedury jest wstrzymana.',
      check: 'Porównaj maszynę i jej elementy bezpieczeństwa z pkt 5 i 6 załącznika I część A.'
    },
    {
      id: '11',
      nr: 'Pytanie 11',
      block: 5,
      kind: 'obligation',
      critical: false,
      allowed: ALL_ANSWERS,
      naHint: 'Wybierz „Nie dotyczy”, jeżeli maszyna nie ma samozmieniającego się zachowania ani logiki i nie działa na różnych poziomach autonomii.',
      title: 'Interfejs człowiek–maszyna',
      short: 'Interfejs człowiek–maszyna dostosowany do operatora (maszyna samouczna)',
      text:
        'Czy interfejs człowiek–maszyna i sposób komunikowania planowanych działań są dostosowane do operatora, jeżeli maszyna ma zamierzone całkowicie lub częściowo samozmieniające się zachowanie lub logikę i działa na różnych poziomach autonomii?',
      basis: 'zał. III pkt 1.1.6 „Ergonomia”, lit. f i g',
      refs: ['zał. III pkt 1.1.6', 'zał. III pkt 1.1.6 lit. f', 'zał. III pkt 1.1.6 lit. g'],
      explain: ['Podstawa: załącznik III pkt 1.1.6 „Ergonomia”, lit. f i g.'],
      hint: 'Warunek wstępny: maszyna ze zmiennym zachowaniem lub logiką. Bez niego odpowiedz „Nie dotyczy”.',
      action:
        'Dostosuj interfejs człowiek–maszyna i sposób komunikowania planowanych działań do operatora (zał. III pkt 1.1.6 lit. f i g).',
      check: 'Sprawdź interfejs człowiek–maszyna i komunikowanie planowanych działań względem załącznika III pkt 1.1.6 lit. f i g.'
    },
    {
      id: '12',
      nr: 'Pytanie 12',
      block: 5,
      kind: 'obligation',
      critical: false,
      allowed: ALL_ANSWERS,
      naHint: 'Wybierz „Nie dotyczy”, jeżeli maszyna nie ma samozmieniającego się zachowania.',
      title: 'Granice funkcji bezpieczeństwa maszyny samouczącej się',
      short: 'Wartości graniczne, zakres działania i rejestracja decyzji (maszyna samouczna)',
      text:
        'Czy w maszynie o samozmieniającym się zachowaniu wartości graniczne funkcji bezpieczeństwa są częścią oceny ryzyka producenta i nie mogą być zmieniane przez maszynę ani operatorów, także w fazie uczenia się, jeżeli zmiana mogłaby prowadzić do sytuacji zagrożenia? ' +
        'Czy maszyna nie może działać poza określonym zadaniem i przestrzenią ruchu, czy dane o procesie decyzyjnym systemów bezpieczeństwa są rejestrowane i zachowywane przez rok, i czy w każdej chwili można skorygować maszynę, aby utrzymać jej inherentne bezpieczeństwo?',
      basis: 'zał. III pkt 1.2.1 lit. d oraz akapit o maszynach z samozmieniającym się zachowaniem, lit. a–c',
      refs: ['zał. III pkt 1.2.1'],
      explain: [
        'Podstawa: załącznik III pkt 1.2.1 lit. d oraz akapit dotyczący maszyn o całkowicie lub częściowo samozmieniającym się zachowaniu, lit. a–c.'
      ],
      hint: 'Warunek wstępny: maszyna o samozmieniającym się zachowaniu. Bez niego odpowiedz „Nie dotyczy”.',
      action:
        'Uwzględnij wartości graniczne funkcji bezpieczeństwa w ocenie ryzyka producenta i uniemożliwij ich zmianę przez maszynę i operatorów, także w fazie uczenia się. Ogranicz działanie maszyny do określonego zadania i przestrzeni ruchu, rejestruj i zachowuj przez rok dane o procesie decyzyjnym systemów bezpieczeństwa oraz zapewnij możliwość skorygowania maszyny w każdej chwili (zał. III pkt 1.2.1 lit. d oraz akapit o maszynach z samozmieniającym się zachowaniem, lit. a–c).',
      check: 'Sprawdź wartości graniczne funkcji bezpieczeństwa, zakres działania, rejestrację danych o decyzjach i możliwość korekty maszyny (zał. III pkt 1.2.1).'
    },
    {
      id: '13',
      nr: 'Pytanie 13',
      block: 5,
      kind: 'obligation',
      critical: false,
      allowed: ALL_ANSWERS,
      naHint: 'Wybierz „Nie dotyczy” tylko wtedy, gdy żadna część pytania nie ma zastosowania: zakład nie używa autonomicznych maszyn mobilnych i nie występuje współistnienie ludzi z maszyną we wspólnej przestrzeni.',
      title: 'Autonomiczne maszyny mobilne',
      short: 'Funkcja nadzoru i ochrona przed częściami ruchomymi (autonomiczne maszyny mobilne)',
      text:
        'Jeżeli zakład używa autonomicznych maszyn mobilnych: czy maszyna ma funkcję nadzoru właściwą dla trybu autonomicznego, a instrukcja określa charakterystykę zamierzonego poruszania się, obszarów pracy i stref niebezpiecznych? ' +
        'Jeżeli ludzie i maszyna współistnieją we wspólnej przestrzeni albo wchodzą w interakcję: czy ochrona przed zetknięciem z częściami ruchomymi jest do tego dostosowana?',
      basis: 'zał. III pkt 3.2.4, 3.6.3.3 i 1.3.7 lit. a i b',
      refs: ['zał. III pkt 3.2.4', 'zał. III pkt 3.6.3.3', 'zał. III pkt 1.3.7', 'zał. III pkt 1.3.7 lit. a', 'zał. III pkt 1.3.7 lit. b'],
      explain: [
        'Podstawa: załącznik III pkt 3.2.4 „Funkcja nadzoru” (m.in. zdalne zatrzymanie i uruchomienie, działanie tylko wtedy, gdy nadzorca widzi ruch i obszar pracy; gdy funkcja nadzoru nie jest aktywna, maszyna nie może działać), pkt 3.6.3.3 „Autonomiczne maszyny mobilne lub produkty powiązane” oraz pkt 1.3.7 „Ryzyko związane z częściami ruchomymi”, lit. a i b.',
        'Uwaga: pkt 3.2.4 i 3.6.3.3 należą do części 3 załącznika III, czyli dodatkowych wymagań dla maszyn stwarzających ryzyko wynikające z ich mobilności. Nie dotyczą każdej maszyny stacjonarnej.'
      ],
      hint: 'Pytanie ma dwie części: autonomiczne maszyny mobilne oraz współistnienie ludzi z maszyną we wspólnej przestrzeni. „Nie dotyczy” tylko wtedy, gdy nie ma zastosowania żadna z nich.',
      action:
        'Zapewnij funkcję nadzoru właściwą dla trybu autonomicznego (zał. III pkt 3.2.4: m.in. zdalne zatrzymanie i uruchomienie, działanie tylko wtedy, gdy nadzorca widzi ruch i obszar pracy; bez aktywnej funkcji nadzoru maszyna nie może działać). Określ w instrukcji charakterystykę zamierzonego poruszania się, obszarów pracy i stref niebezpiecznych (pkt 3.6.3.3) oraz dostosuj ochronę przed zetknięciem z częściami ruchomymi do współistnienia ludzi i maszyny (pkt 1.3.7 lit. a i b).',
      check: 'Sprawdź funkcję nadzoru właściwą dla trybu autonomicznego, instrukcję (ruch, obszary pracy, strefy niebezpieczne) i ochronę przed częściami ruchomymi (zał. III pkt 3.2.4, 3.6.3.3, 1.3.7).'
    }
  ];

  return {
    FIXED_MESSAGE: FIXED_MESSAGE,
    TRANSITION_NOTE: TRANSITION_NOTE,
    DELEGATED_NOTE: DELEGATED_NOTE,
    DISCLAIMER: DISCLAIMER,
    ANSWER_LABELS: ANSWER_LABELS,
    BLOCKS: BLOCKS,
    QUESTIONS: QUESTIONS
  };
});
