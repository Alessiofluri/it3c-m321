# Chat-Oberfläche — Umsetzungsplan

**Ziel:** Eine Seite im Browser, die unter `http://localhost:8080` den Verlauf eines Raums
zeigt, Nachrichten sendet und neue Nachrichten live empfängt — ohne Neuladen, ohne `npm`
auf dem Rechner des Prüfers.

**Spezifikation:** [`spec-chat-oberflaeche.md`](spec-chat-oberflaeche.md) — dort stehen
Vertrag, Bildschirme, die acht Szenarien S1–S8 und die Abnahmekriterien A1–A10. Dieser Plan
sagt nur, in welcher Reihenfolge gebaut wird und mit welchem Auftrag.

**Vorbild für Aufbau:** [`plan-live-zustellung.md`](plan-live-zustellung.md).

**Tech-Stack:** Vue 3 mit TypeScript, Vite, Vitest mit `@vue/test-utils`, nginx 1.27 als
Gateway, Node 22 nur im Build-Container. Im Backend unverändert Java 21, Spring Boot,
Spring JDBC.

---

## Globale Vorgaben

Gelten für **jeden** Schritt:

- **Code auf Englisch**, **alles andere auf Deutsch** (`CLAUDE.md`).
- **Kommentar über jeder Komponente und jeder Funktion**, der das *Warum* erklärt.
- **Keine verschachtelten Aufrufe**, ein Ergebnis pro Zeile. Gilt auch in Tests.
- **Kein `v-html`.** Fremder Text kommt ausschliesslich über `{{ }}` in die Seite (S6).
- **Keine Vorrats-Abstraktionen**, kein Zustands-Framework wie Pinia für fünf Variablen.
- **Kein `ports:`-Eintrag** in `docker-compose.yml` ausser beim `gateway`.
- **Keine Geheimnisse im Repository**, nur `.env.example`.
- **`node_modules/` und `dist/` bleiben aus dem Repo** (stehen in `.gitignore`).
- **Ein Schritt = ein Commit**, Commit-Message auf Deutsch, ein Thema pro Commit.
- **Jeder Commit, den die KI schreibt, endet mit ihrer `Co-Authored-By`-Zeile.**
- **Vor jedem Commit 2–3 Fragen an mich** zu dem Code, der im Schritt entstanden ist
  (`.claude/rules/grill-regeln.md`). Die Antworten stehen unter *Geprüft und korrigiert*.
- **Erst testen, dann abhaken.** „Läuft" erst, wenn es gestartet wurde.

---

## Reihenfolge und warum

Zuerst der **Weg** (Gateway), dann die **Daten** (Verlaufs-Endpunkt), dann die
**Oberfläche** von aussen nach innen (Anmelden → Anzeigen → Senden → Wechseln), zuletzt
**Härtung**, **Doku** und **Abnahme**.

Grund: S1 ist das Tor zu allem anderen. Steht der Port falsch oder kommt die Seite nicht
durch den Proxy, zählt kein einziges der anderen sieben Szenarien — also wird das zuerst
bewiesen, mit einer Seite, die noch nichts kann. Danach kommt der Verlaufs-Endpunkt, weil er
die einzige Backend-Änderung ist und sich ohne Browser prüfen lässt; findet sich dort ein
Fehler, sucht man ihn nicht in Vue.

Die Oberfläche ist in drei Schritte geteilt (3, 4, 5), damit jeder Schritt genau eine Sache
hat, die schiefgehen kann: erst hineinkommen, dann sehen, dann schreiben. Der Raumwechsel
(6) kommt nach dem Senden, weil er einen funktionierenden Stream voraussetzt — und weil S3
mehr wiegt als S4, falls die Zeit nicht reicht.

Die Härtung für S6 steht bewusst spät (7): Sie ist billig, wenn die Blase schon existiert,
und teuer, wenn man sie vorher einbaut und dabei die Anzeige umbaut.

**Risiko, das die Reihenfolge bestimmt:** Es ist 17:30 am Abgabetag. Geht die Zeit aus,
sind die Schritte 1–5 (S1, S2, S3, S7) abgeschlossen und zählen; 6 und 7 fehlen dann einzeln,
nicht als Ganzes. Deshalb wird nach jedem Schritt committet und gepusht.

---

## Schritte

### Schritt 1 · Gateway und leeres Vue-Gerüst

**Ziel:** `web-ui/` enthält ein Vue-3-Projekt mit TypeScript, das nichts kann ausser einer
Überschrift. `gateway/` enthält ein mehrstufiges Dockerfile (Node baut, nginx liefert aus)
und `nginx.conf`. `docker-compose.yml` bekommt den Dienst `gateway` mit dem **einzigen**
`ports:`-Eintrag `8080:80`. `http://localhost:8080` zeigt die Überschrift.

**Warum an dieser Stelle:** A1 ist das Tor. Ohne durchgehenden Weg vom Browser zum
`chat-service` zählt kein weiteres Szenario. Prüfbar ohne eine Zeile Anwendungslogik.

**Auftrag an die KI:**
> Leg `web-ui/` als Vue-3-Projekt mit TypeScript und Vite an, mit einer einzigen
> Komponente, die nur eine Überschrift zeigt. Leg `gateway/` an mit einem mehrstufigen
> Dockerfile: Stufe 1 `node:22-alpine` baut `web-ui/` zu `dist/`, Stufe 2 `nginx:1.27-alpine`
> kopiert nur `dist/` hinein — kein `node_modules` im Endbild. Schreib `gateway/nginx.conf`
> mit SPA-Fallback `try_files $uri /index.html`, einem `location /api/` mit
> `proxy_pass http://chat-service:8080/` (abschliessender Schrägstrich, der `/api` entfernt)
> und einem eigenen `location /api/stream` mit `proxy_buffering off`,
> `proxy_cache off`, `proxy_read_timeout 1h` und HTTP/1.1. Trag den Dienst `gateway` in
> `docker-compose.yml` ein, `ports: 8080:80`, im Netz `chat-net`, `depends_on` auf
> `chat-service`. Kein anderer Dienst bekommt einen `ports:`-Eintrag.

**Test:** `docker compose up -d --build`, dann `http://localhost:8080` zeigt die
Überschrift. `docker compose ps --format "{{.Service}}: {{.Publishers}}"` zeigt nur beim
`gateway` eine Host-Portnummer. `docker compose exec gateway nginx -t` meldet `syntax is ok`.

**Geprüft und korrigiert:** Drei Fragen zu `nginx.conf` und zum Dockerfile. Die Wirkung von
`proxy_buffering off` (Frage 1) sass: ohne die Zeile kommt nichts an — verfeinert wurde nur,
dass die Ereignisse nicht verloren gehen, sondern im Puffer liegen bleiben. Beim
abschliessenden Schrägstrich in `proxy_pass` (Frage 2) war die Richtung vertauscht:
beschrieben war das Verhalten **mit** Schrägstrich. Korrigiert: ohne ihn hängt nginx den
ganzen Pfad an, beim `chat-service` käme `/api/messages` an und ergäbe `404`. Die zwei
Build-Stufen (Frage 3) waren richtig begründet. Am Code wurde nichts geändert.

```
gateway:       [{0.0.0.0 80 8080 tcp}]    <- der einzige Host-Port
chat-service:  [{ 8080 0 tcp}]
GET /api/messages  -> 405 (Spring, Endpunkt folgt in Schritt 2)
GET /api/stream    -> 200 text/event-stream, retry:2000 und :ping kommen an
```

---

### Schritt 2 · Verlaufs-Endpunkt im chat-service

**Ziel:** `GET /messages?roomId=<uuid>&limit=50` liefert ein JSON-Array, **älteste zuerst**,
nach Spezifikation 3.2. Standard 50, Obergrenze 200, leerer Raum `200` mit `[]`, fehlende
oder ungültige `roomId` `400`, Datenbank weg `503`.

**Warum an dieser Stelle:** Die einzige Backend-Änderung, und die einzige, die sich mit
`curl` beweisen lässt, bevor es eine Oberfläche gibt. Ein Fehler hier wäre in Vue nicht
auffindbar.

**Auftrag an die KI:**
> Ergänze im `chat-service` einen `HistoryController` mit
> `GET /messages?roomId=<uuid>&limit=50` nach Spezifikation 3.2. Nimm die bestehende
> `MessageHistoryRepository` und ergänze eine Methode `findLatest(roomId, limit)` mit
> `SELECT … WHERE room_id = ? ORDER BY sent_at DESC, id DESC LIMIT ?` — damit der Index
> `idx_message_room_sent_at` greift — und dreh die Liste danach in einer `for`-Schleife um,
> damit die älteste zuerst steht. `limit` ohne Wert ist 50, über 200 wird auf 200 gekappt.
> Fehlt `roomId` oder ist sie keine UUID, antwortet Spring mit `400`; ist die Datenbank weg,
> ergänze im `MessageExceptionHandler` einen Zweig für `DataAccessException` mit `503` und
> Klartext. Schreib einen Testcontainers-Test gegen eine echte Postgres: Reihenfolge
> älteste zuerst, Kappung bei 200, leerer Raum ergibt `[]`, fremder Raum wird nicht
> mitgeliefert. Ändere nichts an `SendMessageRequest`, `ChatMessage` oder dem Stream.

**Test:** `mvn -pl chat-service test` grün. Dazu von Hand im Netz:
`curl -s "http://localhost:8080/api/messages?roomId=$ROOM_A&limit=5"` liefert ein Array mit
aufsteigenden `sentAt`; `…?roomId=abc` liefert `400`; ein leerer Raum liefert `[]`.

**Geprüft und korrigiert:** Drei Fragen zur Abfrage und zum Fehlerzweig. Dass die Umkehr im
Repository passiert, nachdem die neuesten 50 geholt sind, war richtig; ergänzt wurde der
Grund für die absteigende Sortierung — der Index `idx_message_room_sent_at` greift nur in
dieser Richtung, aufsteigend müsste Postgres alle Zeilen des Raums lesen. Dass `limit=2`
die **neuesten** zwei liefert, war beim ersten Hinsehen nicht klar; gezeigt wurden die zwei
beteiligten Zeilen (`ORDER BY … DESC … LIMIT ?` und die rückwärts laufende `for`-Schleife).
Dass der Datenbank-Zweig nur den Verlauf betrifft, war richtig; geschärft wurde, dass der
Sendeweg die Datenbank überhaupt nicht anfasst. Am Code wurde nichts geändert.

```
POST eins/zwei/drei                      -> je 202
GET /api/messages?…&limit=5              -> eins, zwei, drei (aelteste oben)
GET /api/messages?…&limit=2              -> zwei, drei (die neuesten zwei)
GET /api/messages?roomId=<leerer Raum>   -> []
GET /api/messages?roomId=abc / ohne Raum -> je 400
```

---

### Schritt 3 · Anmeldebildschirm und Identität

**Ziel:** Namensfeld, vier feste Räume zur Auswahl, Knopf «Betreten» (inaktiv bei leerem
Namen). Beim Betreten entstehen `senderId` per `crypto.randomUUID()` und der Name im
`sessionStorage`; die Raumliste steht in `web-ui/src/rooms.ts` mit den UUIDs aus
Spezifikation 4.4.

**Warum an dieser Stelle:** Ohne Identität und Raum lässt sich weder Verlauf holen noch
senden — beide Aufrufe brauchen `roomId` und `senderId` als Pflichtfeld.

**Auftrag an die KI:**
> Bau den Anmeldebildschirm nach Spezifikation 4.1: ein Namensfeld, vier Radio-Knöpfe für
> die Räume aus 4.4, ein Knopf «Betreten». Der Knopf bleibt inaktiv, solange der Name leer
> ist oder nur Leerzeichen enthält. Beim Klick erzeugst du einmal eine `senderId` mit
> `crypto.randomUUID()` und legst sie mit dem Namen in `sessionStorage` ab — nicht in
> `localStorage`, weil zwei Fenster desselben Browsers sich den `localStorage` teilen und S3
> dann nicht mehr prüfbar wäre. Leg die vier Räume mit ihren festen UUIDs in
> `web-ui/src/rooms.ts` ab. Kein Router, kein Pinia: ein `ref` im Wurzelbauteil entscheidet,
> welcher der beiden Bildschirme sichtbar ist. Schreib einen Vitest-Test: leerer Name hält
> den Knopf inaktiv, nach dem Betreten stehen Name und `senderId` im `sessionStorage`.

**Test:** `npm run test` grün. Von Hand: leeres Feld → Knopf grau; Name eintippen → Knopf
aktiv; nach «Betreten» steht in den Entwicklerwerkzeugen unter Session Storage ein Name und
eine UUID.

**Geprüft und korrigiert:** Drei Fragen zu `session.ts`, `LoginScreen.vue` und `App.vue`.
Alle drei richtig beantwortet: mit `localStorage` stünde in beiden Fenstern derselbe Name
und S3 wäre nicht mehr prüfbar; `trim()` fängt Leerzeichen und Tabulatoren ab, damit ein
Name nicht nur aus Leerzeichen besteht; die `senderId` gehört zur Person am Fenster, nicht
zur einzelnen Nachricht. Ergänzt wurden zwei Folgen: ohne die `trim()`-Prüfung antwortet der
Server mit `400` (`@NotBlank` auf `senderName`), und mit geteiltem `localStorage` zeigte
jedes Fenster **jede** Nachricht als eigene an, weil der Vergleich der `senderId` immer
zuträfe. Am Code wurde nichts geändert.

```
docker compose run --rm web-ui-test  ->  Test Files 2 passed, Tests 8 passed
Im Browser: Knopf grau bei leerem Feld; nach "Alessio" + Betreten steht oben
Raum A / Alessio, im sessionStorage liegt
{"senderId":"ffeecb17-0967-4e94-bc9c-8ed07eae331b","senderName":"Alessio"}
```

---

### Schritt 4 · Chatbildschirm: Verlauf und Live-Empfang

**Ziel:** Nach dem Betreten öffnet die Seite **zuerst** den Stream, holt **danach** den
Verlauf und führt beides über die `id` zusammen (Spezifikation 4.5). Blasen: eigene rechts,
fremde links, je mit Absender und Uhrzeit. Scrollen nur, wenn man schon unten war.

**Warum an dieser Stelle:** Das ist S2 und die Empfangshälfte von S3. Es lässt sich allein
prüfen, indem man mit `curl` sendet — ohne dass die Seite schon senden kann.

**Auftrag an die KI:**
> Bau den Chatbildschirm nach Spezifikation 4.2. Beim Betreten eines Raums öffnest du
> **zuerst** `new EventSource('/api/stream?roomId=…')` und holst **danach**
> `GET /api/messages?roomId=…&limit=50`; der Verlauf kommt vor die inzwischen eingetroffenen
> Stream-Nachrichten, Zusammenführen über die `id`. Eine Nachricht, deren `id` schon in der
> Liste steht, wird nicht noch einmal angehängt. Eigene Nachrichten (`senderId` gleich der
> eigenen aus dem `sessionStorage`) stehen rechts, fremde links; jede Blase zeigt Namen und
> Uhrzeit aus `sentAt`. Gib den Inhalt ausschliesslich mit `{{ }}` aus. Scroll nur ans Ende,
> wenn die Ansicht ohnehin schon unten war; beim Betreten einmal ans Ende springen. Schreib
> Vitest-Tests: Verlauf wird mit ältester Nachricht oben angezeigt, und eine über den Stream
> doppelt eintreffende `id` erzeugt keine zweite Blase.

**Test:** `npm run test` grün. Von Hand: Raum betreten, in dem Nachrichten liegen → älteste
oben, Namen und Uhrzeiten sichtbar. Dann aus einem Container
`curl -X POST … /messages` senden → die Nachricht erscheint ohne Neuladen.

**Geprüft und korrigiert:** Drei Fragen. Dass die `id`-Prüfung in `addFromServer` an S3 und
S5 hängt, war als Zeilennummer statt als Szenario beantwortet — nachgetragen: S3 (die eigene
Nachricht kommt über den Stream zurück; Überschneidung von Verlauf und Stream) und S5 (der
Server liefert nach der Neuverbindung ab der `Last-Event-ID` nach). Dass `onBeforeUnmount`
den Stream schliessen muss, war richtig, ergänzt um das Szenario S4.

Bei der Reihenfolge von `isAtEnd()` und `addFromServer()` war die Vorstellung falsch:
`scrollHeight` verdoppelt sich nicht und hat mit dem Laden von Nachrichten nichts zu tun.
Richtig: `scrollHeight` wächst um die Höhe der neuen Blase; nach dem Einfügen gemessen wäre
`distanceToEnd` grösser als 40, die Antwort lautete «nicht unten», und es würde nie wieder
nachgescrollt. Die Frage lautet: *war* die Leserin unten, bevor das Neue kam.

```
Verlauf nach dem Betreten: eins, zwei, drei (aelteste oben, mit Name und
Uhrzeit). Danach von aussen per curl gesendet: erscheint ohne Neuladen,
linke Seite, fremder Name.
```

---

### Schritt 5 · Senden mit Ladezeichen und Fehlerbehandlung

**Ziel:** Eingabefeld und «Senden». Der Text verlässt das Feld erst nach der `202`; dann
erscheint die Blase mit Ladezeichen unten rechts, das verschwindet, sobald dieselbe `id`
über den Stream zurückkommt. Fehler (`400`, `502`, `503`) ergeben einen verständlichen Satz
oben in der Mitte, der Text bleibt stehen.

**Warum an dieser Stelle:** Das vollendet S3 und erledigt S7 vollständig. Es setzt den
Empfang aus Schritt 4 voraus — ohne ihn liesse sich das Verschwinden des Ladezeichens nicht
prüfen.

**Auftrag an die KI:**
> Bau das Senden nach Spezifikation 3.1 und 4.2. `POST /api/messages` mit `roomId`,
> `senderId`, `senderName`, `content`. Das Eingabefeld wird **erst geleert, wenn die `202`
> da ist**; danach hängst du die Blase mit der `id` aus der Antwort an und zeigst unten
> rechts ein Ladezeichen. Kommt über den Stream eine Nachricht mit derselben `id`, nimm das
> Ladezeichen weg, statt eine zweite Blase zu bauen. Fehler entscheidest du **am
> Statuscode**, nicht am Körper: `response.text()` lesen, nur bei `400` als JSON deuten; je
> Statuscode (`400`, `502`, `503`, Netzfehler) ein eigener verständlicher deutscher Satz oben
> in der Mitte. Der getippte Text bleibt in jedem Fehlerfall im Feld stehen. Schreib einen
> Vitest-Test: Bei einer Fehlerantwort bleibt der Text im Eingabefeld und es entsteht keine
> Blase.

**Test:** `npm run test` grün. Von Hand: zwei Fenster, je drei Nachrichten (A3). Dann
`docker compose stop chat-service`, senden → Hinweis, `502` im Netzwerk-Tab, Text steht noch
im Feld; `docker compose start chat-service`, nochmal senden → geht raus (A7).

**Geprüft und korrigiert:** Zwei Fragen. Dass ein blindes `response.json()` bei der `503`
einen `SyntaxError` wirft und die Benutzerin dann eine falsche Meldung sähe, war richtig.
Beim Anlegen der eigenen Blase erst nach der `202` war der halbe Grund da (vorher wüsste man
nicht, ob es einen Fehler gab); ergänzt wurde der wichtigere: Die `id` muss **die des
Servers** sein, sonst käme dieselbe Nachricht über den Stream mit einer anderen `id` zurück,
es entstünde eine zweite Blase und das Ladezeichen der ersten verschwände nie.

```
Dienst gestoppt, senden: nach 2,1 s "Der Chat-Dienst ist gerade nicht
erreichbar.", Text bleibt im Feld, keine Blase. Nach start: derselbe Text
geht raus, Feld wird leer.
```

---

### Schritt 6 · Raumwechsel und Verbindungsanzeige

**Ziel:** Knopf «Raum wechseln» schliesst den alten Stream mit `close()`, leert die Liste,
öffnet den neuen Stream und holt den neuen Verlauf — ohne Neuladen. Bricht die Verbindung
ab, erscheint ein Hinweis, der von selbst verschwindet, sobald wieder Ereignisse kommen.

**Warum an dieser Stelle:** S4 und S5. Beide setzen einen funktionierenden Stream voraus
und sind einzeln nachrüstbar, falls die Zeit knapp wird.

**Auftrag an die KI:**
> Ergänze den Raumwechsel: ein `watch` auf die gewählte `roomId`, das
> `eventSource.close()` auf dem alten Stream aufruft, die Nachrichtenliste leert und dann
> den Ablauf aus Schritt 4 für den neuen Raum startet. Ohne das `close()` wären zwei Streams
> offen und das Fenster zeigte zwei Räume gemischt. Ergänze ausserdem `onerror` auf dem
> `EventSource`: Hinweis «Verbindung unterbrochen» oben in der Mitte, der verschwindet,
> sobald wieder ein Ereignis ankommt. Verbinde **nicht** selbst neu — das macht der Browser
> anhand der `retry`-Zeile, und er schickt die `Last-Event-ID` von allein mit. Schreib einen
> Vitest-Test, dass beim Raumwechsel `close()` auf dem alten Stream aufgerufen wird.

**Test:** `npm run test` grün. Von Hand: drittes Fenster in Raum B bleibt still, während in
A geschrieben wird; nach dem Wechsel kommt A live an (A4). Dann
`docker compose restart chat-service` mit zwei Nachrichten währenddessen → Hinweis erscheint
und verschwindet, beide Nachrichten stehen einmal da (A5).

**Geprüft und korrigiert:** Zwei Fragen. Was beim Raumwechsel vor dem neuen Stream passiert,
war halb richtig — genannt wurde «alten Stream schliessen und Verlauf neu laden»; richtig
sind `close()` **und** `clear()`, der Verlauf kommt erst danach, sonst stünde kurz der
Verlauf des neuen Raums unter den Nachrichten des alten. Warum das erneute Laden des
Verlaufs keine Doppelten gibt, war richtig: «weil der Speicher die id schon kennt und sie
nicht nochmal anhängt».

Am Code wurde in diesem Schritt viel geändert, aber aus einem Fund im Browser, nicht aus den
Fragen — siehe die Umplanung am Ende des Plans.

```
docker compose restart chat-service, danach zwei Nachrichten:
Banner erscheint und verschwindet von selbst, 10 Blasen, waehrend-1 und
waehrend-2 je genau einmal.
```

---

### Schritt 7 · Härtung für S6 und die zwei Pflichttests

**Ziel:** Fremder Text erscheint als Text, 2000 Zeichen ohne Leerzeichen brechen innerhalb
der Blase um, leere Nachricht wird in Browser **und** Server abgelehnt. Dazu die zwei vom
Auftrag verlangten Tests.

**Warum an dieser Stelle:** Billig, wenn die Blase schon steht. Vorher eingebaut, müsste die
Anzeige zweimal angefasst werden.

**Auftrag an die KI:**
> Härte die Anzeige für S6: `overflow-wrap: anywhere` und eine `max-width` auf der Blase,
> damit 2000 Zeichen ohne Leerzeichen umbrechen statt das Layout zu sprengen. Prüf im ganzen
> `web-ui/`, dass `v-html` nirgends vorkommt. Schreib die zwei Pflichttests: erstens, dass
> `<img src=x onerror=alert(1)>` als Text im DOM landet und **kein** `img`-Element entsteht;
> zweitens, dass eine Nachricht, die nach einer Neuverbindung erneut über den Stream kommt,
> nicht doppelt in der Liste steht. Beide Tests prüfen das Verhalten, nicht die
> Implementierung.

**Test:** `npm run test` grün, die zwei Pflichttests sind darunter. Von Hand die drei
Eingaben aus A6, dazu `curl` mit leerem `content` → `400`.

**Geprüft und korrigiert:** Frage zum Pflichttest: Warum ist `find('img').exists() === false`
die wichtigere Hälfte? — Antwort steht aus, der Rest des Schritts ist geprüft. Im Browser:
`document.querySelectorAll('.bubble img').length` = 0, der Text steht wörtlich da, 2000
Zeichen brechen in der Blase um (`scrollWidth` = `clientWidth` = 1009, kein Querbalken),
leerer Inhalt ergibt `400`.

---

### Schritt 8 · README, `.env.example` und Stand-Tabelle

**Ziel:** Der Prüfer kann ohne Nachfragen starten und testen. `.env.example` kennt alle neuen
Variablen, die Stand-Tabelle im README führt `gateway` und Web-UI als «vorhanden».

**Warum an dieser Stelle:** S8 prüft die Doku gegen den gebauten Stand — vorher geschrieben
wäre sie schon beim Schreiben veraltet.

**Auftrag an die KI:**
> Führ das README nach: Startbefehl (`.env` aus `.env.example` kopieren,
> `docker compose up -d --build`, `http://localhost:8080`), die Tabelle der vier Räume mit
> ihren UUIDs, der Testbefehl, und die Stand-Tabelle mit `gateway` und Web-UI auf
> «vorhanden». Trag neue Variablen in `.env.example` ein, mit Beispielwerten, keine
> Geheimnisse. Ergänze den Absatz zur Abweichung von `PLANUNG.md` (Vue statt React) mit
> Verweis auf Spezifikation 2.

**Test:** `git ls-files | grep -E "^\.env$|node_modules"` ohne Treffer. README einmal von
oben nach unten abarbeiten, als wäre man der Prüfer.

**Geprüft und korrigiert:** Kein Code in diesem Schritt, deshalb keine Fragen dazu. Geprüft
wurde stattdessen die Behauptung des README selbst:

```
git ls-files | grep -E "^\.env$|node_modules"   -> kein Treffer
mvn test                                        -> 71 Tests, 0 Fehler
docker compose run --rm --build web-ui-test     -> 28 Tests, 0 Fehler
```

Neue Variablen gibt es keine: Gateway und Oberfläche brauchen keine. Das steht jetzt als
Notiz in `.env.example`, damit die Lücke nicht wie ein Versehen aussieht.

---

### Schritt 9 · Abnahme A1 bis A10 und Tag

**Ziel:** Ich gehe A1–A10 aus Spezifikation 6 mit zwei Browserfenstern durch und trage die
Ergebnisse in die Spalte *Ergebnis* ein. Danach `git tag bewertung-3` und pushen.

**Warum an dieser Stelle:** Die Abnahme macht die Person, nicht die KI. Erst wenn die
Ergebnisse dastehen, darf «läuft» im Dokument stehen.

**Auftrag an die KI:** _keiner._ Dieser Schritt gehört mir. Die KI darf nur eintragen, was
ich ihr diktiere, und fehlgeschlagene Kriterien als fehlgeschlagen stehen lassen.

**Test:** Alle zehn Zeilen der Tabelle in Spezifikation 6 haben einen Eintrag in *Ergebnis*.

**Geprüft und korrigiert:** Abnahme am 18.12. zwischen 19:20 und 19:45, mit zwei getrennten
Browserfenstern (Alessio und Lea, Edge). Ergebnisse stehen in Spezifikation 6.

Alle zehn Kriterien erfüllt: A1 bis A8 bestanden, A9 bestanden (71 Java-Tests und 28
Vitest-Tests, je 0 Fehler), A10 entfällt mangels Extras.

Zwei Befunde aus der Abnahme selbst:

1. Bei A5 zeigte sich, dass die zwei Nachrichten erst **nach** dem Wiederverbinden gesendet
   werden können — während der Neustart läuft, ist die einzige Instanz weg und niemand kann
   senden. Wer es trotzdem versucht, bekommt die Meldung aus S7. Das ist richtiges
   Verhalten, aber es gehört festgehalten.
2. Bei A8 fiel auf, dass der Hinweis auf zwei getrennte Fenster im README als Nebensatz im
   Fliesstext stand und beim Lesen überlesen wurde. Er ist jetzt ein eigener,
   hervorgehobener Block mit der Tastenkombination und der Begründung.

---

## Umplanungen

_(Noch keine. Jede Änderung kommt hier als eigener Eintrag mit Datum und Änderungsgrund dazu;
der alte Text bleibt oben stehen.)_
### 18.12.2026, 19:40 — Schritte 4 bis 7 in einem Commit

**Geplant war:** ein Commit pro Schritt (4 Anzeigen, 5 Senden, 6 Wechsel und Neuverbindung,
7 Härtung).

**Gemacht wurde:** ein Commit für alle vier.

**Änderungsgrund:** Beim Prüfen im Browser kamen zwei Fehler heraus, die beide dieselben
Dateien noch einmal betrafen:

1. Die eigene Nachricht stand doppelt da. Der Stream war schneller als die Antwort auf den
   POST; `addOwnPending` legte eine zweite Blase mit derselben `id` an, weil nur
   `addFromServer` nachgeschaut hat. Betrifft `messageStore.ts` (Schritt 4) und das Senden
   (Schritt 5).
2. Nach `docker compose restart chat-service` verband sich die Seite nie wieder.
   `EventSource` verbindet nur dann von selbst neu, wenn die Leitung abreisst; antwortet das
   Gateway auf den Neuversuch mit einer Fehlerseite (504, weil der Dienst noch startet), gibt
   es endgültig auf und `readyState` steht auf `CLOSED`. Die Seite klopft jetzt selbst nach
   2 Sekunden wieder an und holt nach dem Verbinden den Verlauf nach. Betrifft
   `ChatScreen.vue` (Schritte 4 und 6) und `gateway/nginx.conf` (Schritt 1).

Die Schritte nachträglich auseinanderzuschneiden wäre Kosmetik gewesen und hätte den
Zusammenhang eher verdeckt. Die Prüfnotizen stehen trotzdem pro Schritt, und die Fragen
wurden pro Schritt gestellt.

**Ebenfalls geändert:** `gateway/nginx.conf` hat `proxy_connect_timeout 2s` bekommen. Ohne
das wartet nginx die voreingestellten 60 Sekunden, wenn der `chat-service` gestoppt ist — die
Benutzerin sähe in S7 eine Minute lang gar nichts. Dadurch ist die Antwort in S7 ein `504`
und nicht wie in der Spezifikation angenommen ein `502`; Abschnitt 3.1, 4.6 und A7 sind
nachgezogen.
