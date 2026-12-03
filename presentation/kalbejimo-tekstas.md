# Raining Cats & Dogs — pristatymo tekstas

Numatoma trukmė: apie 8–9 min., įskaitant 3–4 min. demonstraciją. Po jos paliekama laiko klausimams.

> Prieš pristatymą įrašykite pristatančiųjų vardus skaidrėje „Raining Cats & Dogs“.

## 1 skaidrė — Raining Cats & Dogs (apie 25 sek.)

„Sveiki, pristatysime „Raining Cats & Dogs“ – gyvūnų įvaikinimo ir perleidimo sistemą. Jos tikslas – padėti rasti gyvūnus iš prieglaudų arba iš žmonių, ieškančių jiems naujų namų. Trumpai parodysime architektūrą, duomenų modelį ir API, o tada – pagrindinį aplikacijos funkcionalumą.“

## 2 skaidrė — Ką sistema leidžia daryti? (apie 40 sek.)

„Naudotojas gali naršyti gyvūnų skelbimus, filtruoti pagal miestą, rūšį ir amžių, atsidaryti skelbimą bei išsaugoti patikusius gyvūnus. Asmeniniai naudotojai ir prieglaudos gali skelbti gyvūnus, o paskyroje matyti savo skelbimus bei išsaugotus gyvūnus. Taip pat yra bendruomenės skiltis įrašams, komentarams ir patiktukams. Sąsają sąmoningai palikome paprastą – svarbiausia yra aiškus funkcionalumas ir tai, kaip klientas bendrauja su serveriu.“

## 3 skaidrė — Sistemos architektūra (apie 55 sek.)

„Sistema padalinta į dvi pagrindines dalis. Klientinė dalis sukurta su React ir Vite; joje naudotojas mato puslapius ir atlieka veiksmus. Serverio dalis sukurta su Express ir TypeScript – ji priima HTTP užklausas, tikrina duomenis, atlieka verslo logiką ir kreipiasi į saugyklas. Klientas su serveriu bendrauja per JSON API, o ne tiesiogiai su duomenų bazėmis. Kūrimo metu Vite užklausas į `/api` persiunčia į serverį, veikiantį 3001 prievade. Atskirai naudojame MongoDB pagrindiniams duomenims, Redis sesijoms ir spartinančiajai atminčiai, o ClickHouse – analitiniams įvykiams.“

## 4 skaidrė — Duomenų bazių modelis (apie 55 sek.)

„MongoDB saugo pagrindinius sistemos objektus. Naudotojas gali turėti prieglaudos profilį ir kurti gyvūnų skelbimus. Skelbimai gali būti iš prieglaudos arba iš privataus asmens. Favoritai yra atskira kolekcija su naudotojo ir gyvūno nuorodomis; unikalus indeksas neleidžia tam pačiam naudotojui tą patį gyvūną išsaugoti du kartus. Bendruomenės įrašai, komentarai ir patiktukai taip pat saugomi atskirai. Analitikos įvykiai pirmiausia patenka į MongoDB outbox kolekciją, kad juos būtų galima patikimai perduoti ClickHouse.“

## 5 skaidrė — API (apie 45 sek.)

„API suskirstyta pagal funkcijas. Pavyzdžiui, `/api/pets` grąžina gyvūnų sąrašą su puslapiavimo informacija, `/api/pets/:id/favorite` pažymi arba nuima favoritą, o `/api/community/posts` pateikia bendruomenės įrašus. Prisijungimo ir paskyros veiksmams naudojamos sesijos, kurių saugykla yra Redis. API aprašyta OpenAPI formatu, o Swagger UI leidžia pamatyti endpointus ir juos išbandyti naršyklėje.“

## 6 skaidrė — Duomenų srautai (apie 45 sek.)

„Skirtingos duomenų bazės naudojamos skirtingiems tikslams. MongoDB saugo operacinius duomenis, tokius kaip naudotojai ir skelbimai. Redis saugo prisijungimo sesijas bei trumpalaikį viešų atsakymų cache. Peržiūros, favoritai ir skelbimų pažymėjimai apie įvaikinimą registruojami kaip įvykiai: serveris juos įrašo į outbox, o darbuotojas perduoda ClickHouse. Iš ClickHouse gauname agreguotą 30 dienų statistiką ir gyvūnų įsitraukimo duomenis rekomendacijoms.“

## 7 skaidrė — Aplikacijos demonstracija (3–4 min.)

**Prieš demonstraciją:** turi veikti Docker servisai ir `npm run dev`. Jei reikia švarių demonstracinių duomenų, paleiskite `npm run seed:demo` prieš pat demonstraciją. Ši komanda pakeičia esamus vietinius projekto duomenis. Prisijungimui naudokite `person1@example.test`, slaptažodis `demo-password-123`.

**0:00–0:35 — Pradinis puslapis**

„Pradiniame puslapyje matome gyvūnų pasiūlymus ir viršutinę navigaciją. Čia galima pradėti paiešką arba pereiti prie prieglaudų skelbimų.“

**0:35–1:20 — Paieška ir filtrai**

„Prieglaudų skiltyje galima filtruoti pagal miestą, gyvūno rūšį ir amžių. Sąrašas pateikiamas puslapiais, kad nereikėtų vienu kartu užkrauti visų skelbimų.“

**1:20–2:00 — Gyvūno informacija ir favoritas**

„Atidarę skelbimą matome gyvūno aprašymą ir kontaktinę informaciją. Prisijungus galima gyvūną išsaugoti favorituose. Šis veiksmas siunčia API užklausą, o serveris atnaujina įrašą duomenų bazėje.“

**2:00–2:40 — Paskyra ir statistika**

„Paskyros skiltyje matome savo skelbimus ir išsaugotus gyvūnus. Čia taip pat rodoma bendra paskutinių 30 dienų statistika: peržiūros, favoritų pridėjimai ir pažymėti įvaikinimai.“

**2:40–3:10 — Bendruomenė**

„Bendruomenėje naudotojai gali skaityti įrašus, spausti „patinka“ ir komentuoti. Prisijungęs autorius gali tvarkyti savo įrašus ir komentarus.“

**3:10–3:40 — API dokumentacija**

„Galiausiai atidarome Swagger UI, pasirenkame `GET /pets` ir paspaudžiame „Try it out“. Matome tą patį API atsakymą JSON formatu, kurį klientinė dalis naudoja gyvūnų sąrašui parodyti.“

## 8 skaidrė — Apibendrinimas ir klausimai (apie 20 sek.)

„Apibendrinant, projektas turi atskirtą klientinę ir serverio dalis, kurios bendrauja per dokumentuotą API. MongoDB, Redis ir ClickHouse pritaikytos skirtingiems duomenų poreikiams. Parodėme ir pagrindinį naudotojo kelią nuo gyvūno paieškos iki paskyros bei bendruomenės. Ačiū – mielai atsakysime į klausimus.“

## Pasiruošimo kontrolinis sąrašas

1. Paleisti Docker ir patikrinti, kad MongoDB, Redis bei ClickHouse veikia: `docker compose ps`.
2. Jei reikia iš naujo paruošti demonstracinius duomenis, paleisti `npm run seed:demo`. **Tai išvalo ir pakeičia vietinius projekto duomenis.**
3. Paleisti aplikaciją: `npm run dev`.
4. Patikrinti, kad frontend puslapis atsidaro, o API sveikatos patikra pasiekiama adresu `http://localhost:3001/api/health`.
5. Turėti atvertus du naršyklės skirtukus: aplikaciją ir `http://localhost:3001/api/docs`.
