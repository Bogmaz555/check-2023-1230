# check-2023-1230 — samoocena gotowości na rozporządzenie maszynowe (UE) 2023/1230

Lokalna aplikacja webowa dla polskich zakładów produkcyjnych, działów utrzymania ruchu i BHP oraz integratorów. Pomaga wstępnie ocenić, czy zakład i linia produkcyjna są przygotowane na rozporządzenie Parlamentu Europejskiego i Rady (UE) 2023/1230 z dnia 14 czerwca 2023 r. w sprawie maszyn, stosowane co do zasady od 20 stycznia 2027 r.

Od 20 stycznia 2027 r. rozporządzenie (UE) 2023/1230 stosuje się zamiast dyrektywy 2006/42/WE. Rozporządzenie obowiązuje od 19 lipca 2023 r. (art. 54), ale do 19 stycznia 2027 r. punktem odniesienia dla wprowadzania maszyn do obrotu pozostaje dyrektywa 2006/42/WE.

![Zrzut ekranu aplikacji](docs/screenshot-demo.png)

## Co robi aplikacja

- ankieta w 5 blokach tematycznych: 13 pytań plus pytanie uzupełniające do pytania 9 (jako osobna pozycja w bloku 4), przy każdym podstawa prawna i rozwijane wyjaśnienie,
- wynik na żywo: wskaźnik gotowości 0–100%, poziom ryzyka, czerwone flagi, lista luk i działań priorytetowych, osobna lista „Do weryfikacji”,
- wykres SVG gotowości wg bloków,
- eksport CSV (UTF-8 z BOM, separator średnik — do otwarcia w Excelu),
- karta decyzyjna A4 do wydruku,
- brak serwera aplikacyjnego, brak zależności, brak wysyłania danych. Odpowiedzi są zapisywane tylko w pamięci przeglądarki (localStorage) i można je wyczyścić jednym przyciskiem.

## Uruchomienie

```bash
python3 server.py            # domyślnie http://localhost:8794
python3 server.py --port 8800
```

Serwer używa tylko biblioteki standardowej Pythona 3, nasłuchuje wyłącznie na interfejsie pętli zwrotnej, serwi pliki z jawnej białej listy i odrzuca próby wyjścia poza katalog. Można też otworzyć dowolny statyczny serwer w katalogu repozytorium — aplikacja używa wyłącznie ścieżek względnych.

## Testy

```bash
node --test tests/*.test.js                  # silnik, eksporty, odwołania prawne, index.html
python3 -B -m unittest discover -s tests -v  # serwer HTTP na porcie dynamicznym
```

## Metodologia

### Rodzaje pytań

| Rodzaj | Pytania | Punkty | Rola |
|---|---|---|---|
| Kwalifikacja (bramka) | 1 | nie | czy rozporządzenie dotyczy produktu |
| Kwalifikacja kategorii | 2, 3, 10 | nie | jaka procedura oceny zgodności wchodzi w grę |
| Zdarzenie | 4, 5 | nie | czy zakład dokonał istotnej modyfikacji |
| Obowiązki | 6, 7, 8, 9, uzupełniające do 9, 11, 12, 13 | tak | czy obowiązek jest spełniony |

Specyfikacja liczy braki „wyłącznie na pytania o obowiązki”. Pytania 1–5 i 10 nie opisują obowiązku, który można spełnić albo nie — wskazują, co ma zastosowanie. Dlatego **nie wchodzą do punktacji**: odpowiedź „Tak” na pytanie klasyfikacyjne (np. „produkt należy do kategorii z załącznika I część A”) nie jest brakiem i nie obniża wyniku. Zamiast tego aplikacja pokazuje powiadomienie ze skutkiem wynikającym z przepisu (np. art. 25 ust. 2 — procedura z udziałem jednostki notyfikowanej). Konsekwencja: punktowanych jest 8 pytań, więc wynik zmienia się skokami (jedno pytanie to 12,5 punktu procentowego, o ile żadne nie jest „Nie dotyczy”).

W bloku 1 i 2 nie ma więc pytań punktowanych — na wykresie widać je jako „pytania kwalifikacyjne — bez punktacji”.

Przy **każdym** pytaniu dostępnych jest wszystkie pięć odpowiedzi: Tak / Częściowo / Nie / Nie dotyczy / Nie wiem. Podpowiedź przy pytaniach z warunkiem wstępnym (11–13) mówi, kiedy wybrać „Nie dotyczy”. Pytanie 5 jest ustawiane na „Nie dotyczy” automatycznie, gdy pytanie 4 = „Nie”; w pozostałych przypadkach można je wybrać ręcznie.

### Odpowiedzi i punktacja

Specyfikacja wymienia cztery odpowiedzi (Tak, Nie, Nie wiem, Nie dotyczy). Aplikacja dodaje „Częściowo” jako **odpowiedź pośrednią** (np. instrukcja jest, ale cyfrowa nie spełnia wszystkich warunków). Nie jest to kategoria z przepisu — to uproszczenie robocze. Wszystkie pięć odpowiedzi jest dostępnych przy każdym pytaniu, ale ich skutek zależy od rodzaju pytania.

| Odpowiedź | Punkty | Dodatkowo |
|---|---|---|
| Tak | 1 | |
| Częściowo | 0,5 | pozycja na liście luk |
| Nie | 0 | luka; przy obowiązku krytycznym — czerwona flaga |
| Nie wiem | 0 | pozycja na osobnej liście „Do weryfikacji”, nie na liście luk |
| Nie dotyczy | wyłączone z mianownika | przy pytaniach kwalifikacyjnych (1–4, 10) nie rozstrzyga kwalifikacji — traktowane jak brak pewnej odpowiedzi (patrz niżej); nie wpływa na punkty |

**Pytania kwalifikacyjne, bramka i zdarzenie (1–5, 10)** nie są punktowane, więc odpowiedzi działają tak:

| Odpowiedź | Skutek |
|---|---|
| Tak / Nie | jak w sekcji „Logika warunkowa” poniżej (powiadomienia, brak punktów) |
| Częściowo | nie jest brakiem obowiązku, ale nie jest pewną odpowiedzią: pozycja na liście „Do weryfikacji” z krótkim opisem, bez punktów, bez luki i flagi |
| Nie wiem | pozycja na liście „Do weryfikacji”, bez punktów |
| Nie dotyczy | nie rozstrzyga kwalifikacji: pytanie 1 — kwalifikacja nierozstrzygnięta; pytania 2, 3, 10 — kategoria nierozstrzygnięta; pytanie 4 — modyfikacja nierozstrzygnięta (wynik wstępny); bez punktów i bez luk. Wyjątek: automatyczne „Nie dotyczy” w pytaniu 5 przy pytaniu 4 = „Nie” jest rozstrzygnięciem |

`wskaźnik = suma punktów / liczba pytań mających zastosowanie × 100`

- Gdy wszystkie 8 pytań punktowanych ma odpowiedź „Nie dotyczy” (mianownik 0), aplikacja pokazuje „Brak pytań mających zastosowanie” — bez procentu, bez NaN, bez 0% i z poziomem „Nie oceniono” (bez oceny ryzyka). Jeśli mianownik wynosi 0, ale część pytań punktowanych nie ma odpowiedzi, stan to **brak danych** z komunikatem „Dotychczas wszystkie udzielone odpowiedzi to „Nie dotyczy”. Uzupełnij pozostałe pytania.” oraz liczbą pytań o obowiązki bez odpowiedzi — także bez procentu i bez oceny ryzyka. Gdy wszystkie 8 pytań punktowanych ma „Nie dotyczy”, a pozostałe pytania ankiety są niewypełnione, komunikat dodatkowo podaje, że ankieta jest niepełna.
- **Pytania bez odpowiedzi** nie są liczone ani jako „Nie”, ani jako „Tak”. Wskaźnik liczy się z pytań o obowiązki, na które odpowiedziano. **Wynik jest wstępny**, dopóki nie odpowiedziano na wszystkie 14 pytań ankiety (także kwalifikacyjne), dopóki pytanie 1 (bramka) nie ma odpowiedzi „Tak” (brak odpowiedzi, „Nie wiem”, „Częściowo” lub „Nie dotyczy” = kwalifikacja nierozstrzygnięta) przy sprzecznej kwalifikacji (niżej) oraz przy nierozstrzygniętej istotnej modyfikacji (pytanie 4 bez pewnego „Tak”/„Nie” albo pytanie 4 = „Tak” i pytanie 5 bez pewnego „Tak”/„Nie”; przy pytaniu 4 = „Nie” automatyczne „Nie dotyczy” w pytaniu 5 jest rozstrzygnięciem). Poziom „Niskie” jest wtedy obniżany do „Średnie” i oznaczany „(wstępne)”; wysokie też dostaje oznaczenie wstępności. UI, wydruk i CSV pokazują status wyniku oraz liczbę pytań bez odpowiedzi. „Niskie” bez dopisku pojawia się tylko przy komplecie odpowiedzi i pytaniu 1 = „Tak”.
- **Pytanie 1 nierozstrzygnięte** (brak odpowiedzi, „Nie wiem”, „Częściowo”, „Nie dotyczy”): aplikacja nie pokazuje rekomendacji procedury ani not o kategorii (UI, wydruk, CSV) — jedna nota informuje, że rekomendacje pojawią się po odpowiedzi „Tak” w pytaniu 1.
- **Jeden stan procedury**: po pytaniu 1 = „Tak” silnik wyznacza jeden stan (sprzeczna / nierozstrzygnięta / część A / część B / poza załącznikiem I) i z niego generuje noty; w stanie nierozstrzygniętym i sprzecznym nie ma not „część A”, „część B”, „moduł A” ani „jednostka notyfikowana” jako rekomendacji. Pytanie 2 = „Tak” rozstrzyga część A (rekomendację procedury) niezależnie od pytań 3 i 10, ale nie czyni niepewnych odpowiedzi na te pytania pewnymi — patrz niżej.
- **Kategoria produktu (pytania 2, 3, 10)**: brak odpowiedzi, „Nie wiem”, „Częściowo” i „Nie dotyczy” oznaczają kwalifikację kategorii **nierozstrzygniętą**. Wynik jest wtedy wstępny, „Niskie” jest obniżane do „Średnie (wstępne)”, a rekomendacja procedury zależna od tych pytań jest wstrzymana (powiadomienie „Kategorię produktu trzeba ustalić”). Nota „poza częścią A i B — moduł A” (art. 25 ust. 4) pojawia się tylko przy potwierdzonym zakresie (pytanie 1 = „Tak”) oraz pewnym „Nie” na pytania 2, 3 i 10; tak samo brzmią komunikat, skrót na wydruku i CSV. Komunikat o wyniku wstępnym podaje ten powód. Przy pytaniu 2 ≠ „Tak” i nierozstrzygniętym 3 lub 10 nie ma noty części B ani noty o uczeniu maszynowym. **Wynik wstępny dotyczy też pytania 2 = „Tak”**: pierwszeństwo części A zostaje dla rekomendacji procedury (nota art. 25 ust. 2), ale niepewna odpowiedź (brak, „Nie wiem”, „Częściowo”, „Nie dotyczy”) na pytanie 2, 3, 4, 5 (gdy dotyczy) lub 10 oznacza wynik wstępny, a „Niskie” nie jest ostateczne; na liście „Do weryfikacji” trafiają tylko „Nie wiem” i „Częściowo”; pozostałe niepewne odpowiedzi („Nie dotyczy”, brak odpowiedzi) wskazuje komunikat o wyniku wstępnym.
- **Ograniczony zakres samooceny**: „Nie dotyczy” nadal wyłącza pytanie z mianownika (nie jest zerem punktów). Gdy jednak wszystkie obowiązki krytyczne (6, 7, 8, 9) mają „Nie dotyczy” albo większość pytań punktowanych (więcej niż 4 z 8) ma „Nie dotyczy”, wskaźnik opiera się na wąskim zakresie: aplikacja pokazuje ostrzeżenie, oznacza wynik jako wstępny i prosi o weryfikację zasadności wyłączeń (UI, wydruk i CSV).
- **Pierwszeństwo części A**: gdy pytanie 2 = Tak i pytanie 3 = Tak, pokazywana jest jedna nota (art. 25 ust. 2) z zastrzeżeniem, że przy przynależności do części A stosuje się procedurę z udziałem jednostki notyfikowanej, a nie warunkowy moduł A z art. 25 ust. 3. Przy pytaniu 2 nierozstrzygniętym pokazywana jest wyłącznie nota o wstrzymaniu rekomendacji.
- Wskaźnik jest pomocniczy. To nie jest procent zgodności ani ocena prawna.

### Logika warunkowa ze specyfikacji

- **Pytanie 1 = Nie**: rozporządzenie nie ma zastosowania do tego produktu. Aplikacja pokazuje informację, że kwalifikację warto potwierdzić, nie liczy wyniku, nie pokazuje flag ani luk i nie mówi o „zgodności”.
- **Pytanie 1 = Nie wiem**: pozycja w „Do weryfikacji”, ocena trwa.
- **Pytanie 1 = Częściowo**: produkt nie jest uznany za poza zakresem; aplikacja pokazuje jedną notę, że kwalifikację trzeba potwierdzić (do tego czasu bez rekomendacji procedury), i dodaje pytanie do „Do weryfikacji”.
- **Maszyna nieukończona**: pytanie 1 obejmuje także maszynę nieukończoną, a ankieta nie odróżnia jej od gotowej maszyny. Pytania o instrukcję obsługi i deklarację zgodności UE są sformułowane dla maszyny lub produktu powiązanego — dla maszyny nieukończonej trzeba osobno potwierdzić właściwe obowiązki z doradcą (informacja jest widoczna przy pytaniu 1).
- **Pytanie 4 = Nie**: pytanie 5 jest automatycznie „Nie dotyczy”.
- **Pytania 4 i 5 = Tak**: istotna modyfikacja (art. 3 pkt 16, art. 18). Aplikacja wyświetla powiadomienie, że zakład jest wtedy uznawany za producenta, z zastrzeżeniem, że art. 18 stosuje się od 20 stycznia 2027 r. To powiadomienie **nie zmienia wskaźnika ani poziomu ryzyka** — samo zdarzenie nie jest brakiem; jeśli zakład nie spełnia potem obowiązków, wykażą to pytania 6–9.
- **Pytania 2, 3, 10**: patrz wyżej (powiadomienia o procedurze; „Nie” w obu pytaniach 2 i 3 → art. 25 ust. 4, moduł A). Aplikacja ostrzega o niespójności, gdy pytanie 10 = Tak, a pytanie 2 = Nie, albo gdy pytanie 10 = Tak, a pytania 11 lub 12 = Nie dotyczy.
- **Nie wiem lub Częściowo na pytaniu klasyfikacyjnym** trafia do „Do weryfikacji”, bo bez odpowiedzi nie wiadomo, jaka procedura obowiązuje.

### Czerwone flagi

Czerwona flaga to odpowiedź **„Nie”** na pytanie o obowiązek krytyczny. Wybór ograniczono do pytań o obowiązki ze specyfikacji, dotyczących informacji dla użytkownika, deklaracji zgodności UE oraz cyberbezpieczeństwa i niezawodności sterowania (decyzja projektowa, nie klasyfikacja z przepisów):

| Pytanie | Obowiązek | Uzasadnienie |
|---|---|---|
| 6 | instrukcja obsługi i informacje z załącznika III (art. 10 ust. 7) | bez instrukcji użytkownik nie ma informacji o bezpiecznym użytkowaniu |
| 7 | deklaracja zgodności UE lub dostęp do niej (art. 10 ust. 8, art. 21) | producent bierze w niej odpowiedzialność za zgodność |
| 8 | zabezpieczenie przed uszkodzeniem (zał. III pkt 1.1.9) | cyberbezpieczeństwo sprzętu i oprogramowania istotnego dla zgodności |
| 9 | bezpieczeństwo i niezawodność układów sterowania (zał. III pkt 1.2.1) | odporność na ingerencję osób trzecich i awarie |

Pytania 11, 12, 13 i pytanie uzupełniające do 9 są obowiązkami zwykłymi: ich „Nie” to luka, ale nie flaga. Pytania 4–5 nie tworzą flagi (patrz wyżej).
„Częściowo” przy pytaniu krytycznym nie jest flagą, ale trafia na listę luk wyżej niż inne „Częściowo”. Czerwona flaga **zawsze** podnosi poziom ryzyka do wysokiego, nawet gdy wskaźnik jest wysoki.

### Progi poziomu ryzyka

| Wskaźnik | Poziom |
|---|---|
| od 80% | niskie |
| od 50% do poniżej 80% | średnie |
| poniżej 50% | wysokie |
| dowolny, ale jest czerwona flaga | wysokie |

Dodatkowo poziom „niskie” nie jest przyznawany (zostaje „średnie”), gdy: (a) „Nie wiem” padło przy obowiązku krytycznym albo (b) nie odpowiedziano na wszystkie pytania o obowiązki. Poziom „Nie oceniono” oznacza brak odpowiedzi, brak pytań mających zastosowanie albo odpowiedź „Nie” na pytanie 1. Progi to decyzja projektowa, nie wartości z przepisów.

### Lista luk

Kolejność: czerwone flagi → „Nie” → „Częściowo”; w grupie najpierw obowiązki krytyczne, potem numer pytania. Każda pozycja ma odwołanie do artykułu, załącznika i punktu oraz krótkie działanie wynikające z treści specyfikacji. „Nie wiem” (oraz „Częściowo” przy pytaniach kwalifikacyjnych) trafia na osobną listę „Do weryfikacji” z wskazówką, co sprawdzić.

## Wydruk i eksport

- **Wydruk** (`Drukuj kartę (A4)`): zwarta karta — wynik, ryzyko, czerwone flagi, wykres, luki, „Do weryfikacji” i stopka zastrzeżeń; formularz i przyciski są ukryte. Notatki kwalifikacyjne są w druku skrócone do jednego zdania z odwołaniem, a odstępy i czcionki — zmniejszone, by typowy stan zmieścił się na jednej stronie A4 (przy długiej liście luk dopuszczalna jest druga, bez pustych obszarów). Pełne uzasadnienia są widoczne tylko na ekranie.
- **Wykres**: przypis „* nie wszystkie pytania bloku wypełniono…” pojawia się tylko wtedy, gdy któryś blok jest niekompletny, a gwiazdką oznaczone są wyłącznie te bloki.
- **CSV**: UTF-8 z BOM, separator średnik, polskie nagłówki, escapowanie cudzysłowów, średników i nowych linii, neutralizacja formuł (wartości zaczynające się od `=`, `+`, `-`, `@`, tabulatora lub CR dostają apostrof na początku). Plik zawiera podsumowanie, wynik wg bloków, pełną tabelę odpowiedzi, luki, pozycje do weryfikacji i zastrzeżenie. Nie zawiera danych osobowych — aplikacja ich nie zbiera.

## Publikacja na GitHub Pages

`index.html` leży w katalogu głównym, a wszystkie zasoby mają ścieżki względne (`./assets/…`, `./engine/…`), więc aplikacja działa tak samo pod `/` (serwer lokalny) i pod podścieżką `/check-2023-1230/`. W ustawieniach repozytorium wybierz Pages → źródło: gałąź `main`, katalog `/ (root)`.

## Ograniczenia

- Aplikacja opiera się wyłącznie na zakresie przepisów ujętych w jej bazie pytań (stan prawny na 29 grudnia 2026 r.); nie omawia pozostałych przepisów rozporządzenia ani przepisów krajowych.
- Czy Komisja przyjęła już akt delegowany na podstawie art. 8 (w brzmieniu nadanym rozporządzeniem (UE) 2026/1744) — obszar do potwierdzenia z doradcą. Pytania bloku 5 opierają się wyłącznie na obecnym tekście załącznika III.
- „Częściowo”, punktacja i progi ryzyka to założenia robocze narzędzia, nie kategorie z rozporządzenia.
- Wynik dotyczy jednej maszyny lub linii naraz; przy kilku produktach ankietę trzeba wypełnić osobno dla każdego.

## Zastrzeżenie

„Ten test ma charakter wyłącznie informacyjny i służy wstępnej samoocenie. Nie stanowi porady prawnej ani opinii prawnej, nie jest oceną zgodności w rozumieniu rozporządzenia (UE) 2023/1230 i nie zastępuje oceny producenta, badania przez jednostkę notyfikowaną ani konsultacji z prawnikiem lub specjalistą ds. bezpieczeństwa maszyn. Wynik zależy od odpowiedzi użytkownika i nie przesądza o zgodności konkretnej maszyny. Podstawą pytań jest rozporządzenie Parlamentu Europejskiego i Rady (UE) 2023/1230 z dnia 14 czerwca 2023 r. (Dz.U. UE L 165 z 29.6.2023, s. 1), ze sprostowaniem w Dz.U. UE L 169 z 4.7.2023, s. 35, oraz zmianami wprowadzonymi rozporządzeniami (UE) 2024/2748 i (UE) 2026/1744, a także sprostowaniem z 18.11.2026 (Dz.U. UE L 2026/90989). Rozporządzenie stosuje się od 20 stycznia 2027 r. Stan prawny na 29 grudnia 2026 r. Źródło: EUR-Lex.”

## Licencja

MIT — zob. plik `LICENSE`.

### Sprzeczna kwalifikacja (pytania 2 i 10)

Pytanie 10 = „Tak” (uczenie maszynowe w funkcjach bezpieczeństwa, załącznik I część A pkt 5 i 6) wyklucza się z pytaniem 2 = „Nie” (produkt poza częścią A). Przy takiej sprzeczności aplikacja wstrzymuje rekomendacje procedury (m.in. „poza częścią A i B — moduł A” oraz „wymagany udział jednostki notyfikowanej”) i pokazuje jeden wspólny komunikat o konieczności sprawdzenia spójności kwalifikacji (załącznik I część A pkt 5 i 6, art. 25 ust. 2) — odpowiedzi mogą być niespójne, ale komunikat nie przesądza o błędzie; treść pytania 10 pochodzi ze specyfikacji i nie jest zmieniana; wynik jest wtedy wstępny. Dotyczy to ekranu, wydruku i CSV.

### CSV

CSV zawiera status wyniku (wstępny / kompletny / brak podstaw do oceny — gdy poziom ryzyka to „Nie oceniono” przy komplecie odpowiedzi), liczbę pytań bez odpowiedzi oraz sekcję „Ostrzeżenia i powiadomienia kwalifikacyjne” z tym, co widać na ekranie. Przy pytaniu 1 = „Nie” kolumna punktów w tabeli odpowiedzi jest pusta, a wskaźnik nie jest wyliczany.

### Zastrzeżenie o maszynie nieukończonej

Każda rekomendacja procedury oceny zgodności (noty części A, części B, „poza częścią A i B”, uczenie maszynowe, sprawdzenie spójności kwalifikacji oraz wstrzymanie rekomendacji) zawiera zastrzeżenie, że dotyczy maszyny lub produktu powiązanego, a dla maszyny nieukończonej właściwe obowiązki trzeba potwierdzić osobno z doradcą. Zastrzeżenie jest w UI, wydruku i CSV.

### Pytanie 13 i „Nie dotyczy”

Pytanie 13 ma dwie części (autonomiczne maszyny mobilne oraz współistnienie ludzi z maszyną we wspólnej przestrzeni). „Nie dotyczy” zaleca się tylko wtedy, gdy żadna z nich nie ma zastosowania.
