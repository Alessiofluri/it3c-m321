# Spezifikation — Chat-Oberfläche (Bewertung 3)

> **Vorlage.** Jede eckige Klammer ist eine Aufgabe an mich selbst und muss am Ende
> verschwunden sein. Massstab aus dem Auftrag: Eine Mitschülerin könnte die Oberfläche
> allein aus diesem Dokument bauen.

| | |
|---|---|
| Autor | Alessio Fluri, IT3c |
| Datum | 18.12.2026 |
| Auftrag | M321 Bewertung 3, Chat-Oberfläche |
| Gilt für | `web-ui/`, `gateway/`, Änderungen am `chat-service` |

---

## 1. Auftrag und Abgrenzung

### Was neu dazukommt

Was eine Benutzerin sieht und machen kann:

- den Namen eintippen, einen von vier Räumen wählen und auf **«Betreten»** klicken
- den bisherigen Verlauf des Raums sehen, älteste Nachricht oben, jede mit Absender und
  Uhrzeit
- oben sehen, in welchem **Raum** man ist und unter welchem **Namen** man schreibt
- eine Nachricht tippen und mit **«Senden»** abschicken; eigene Nachrichten stehen rechts,
  fremde links
- die Nachrichten der anderen sehen, sobald sie geschrieben werden — ohne die Seite neu zu
  laden
- mit **«Raum wechseln»** in einen anderen Raum gehen, ebenfalls ohne Neuladen

### Was bewusst nicht gebaut wird

Alles aus dieser Liste steht im Auftrag ausdrücklich als «nicht Teil der Aufgabe»:

- **Keycloak und Login** — der Name wird einfach eingetippt, es gibt keine Anmeldung und
  keine Prüfung, wer jemand ist.
- **Räume anlegen und Mitglieder einladen** — es gibt vier feste Räume (siehe 4.4), mehr
  nicht.
- **JavaFX-Client** — die Oberfläche läuft im Browser, ein zweiter Client gehört nicht dazu.

Dazu kommt eine eigene Abgrenzung: Die Oberfläche hat **keinen eigenen Speicher**. Name und
`senderId` liegen im `sessionStorage` des Fensters, alles andere kommt bei jedem Betreten
frisch vom Server. Nachrichten werden im Browser nicht aufbewahrt.

### Was am Backend geändert wird

Der Auftrag erlaubt nur, was die Oberfläche wirklich braucht.

| Änderung am `chat-service` | Grund |
|---|---|
| Neuer Endpunkt `GET /messages` (siehe 3.2) | Ohne ihn gibt es keinen Weg, den Verlauf über HTTP zu lesen. Bisher kennt der Dienst nur `POST /messages` und `GET /stream`; die Datenbank wird allein vom `batch-writer` beschrieben und vom Stream beim Nachliefern gelesen. S2 verlangt aber den Verlauf beim Betreten. |
| Keine Änderung am Vertrag der Nachricht | `SendMessageRequest` und das JSON im Stream bleiben, wie sie in Bewertung 2 abgegeben wurden. Dadurch können die Szenarien aus Bewertung 2 nicht brechen. |

Die vorhandene Abfrage im `MessageHistoryRepository` wird dafür nicht umgebaut, sondern
ergänzt: Der neue Endpunkt benutzt denselben Index `idx_message_room_sent_at`, den die
Migration in ihrem Kommentar schon für genau diese Abfrage angekündigt hat («Die einzige
Abfrage im Lesepfad ist 'die letzten 50 Nachrichten eines Raums'»).

---

## 2. Technologie und Begründung

| Baustein | Wahl | Begründung |
|---|---|---|
| Oberfläche | Vue 3 | weil ich im Praktikum damit arbeite. |
| Auslieferung | nginx im gateway-Container, liefert die Seite aus und reicht die API weiter | ein offener Port, gleiche Herkunft, kein CORS |
| Build | mehrstufiges Dockerfile: Node baut, nginx liefert aus | weil man so kein npm auf dem Rechner braucht, nur Docker |
| Tests | Vitest mit @vue/test-utils | Vitest gehört zu Vite, gleiche Konfiguration, und läuft ohne Browser |

**Abweichung von `PLANUNG.md`:** In PLANUNG.md 2.2 und in der README-Tabelle steht React.
Ich nehme stattdessen Vue 3, weil ich im Praktikum dieses Framework brauche und es mir besser liegt.

**Warum eine Seite im Browser und kein serverseitiges Rendern:** Weil der Vertrag JSON über HTTP ist.

---

## 3. Vertrag

Alle Pfade gelten **am Gateway**, also unter `http://localhost:8080`. Alles unter `/api/`
geht an den `chat-service`, jeder andere Pfad ist eine Datei der Oberfläche. Der
Schrägstrich am Ende von `proxy_pass` ersetzt das getroffene Präfix: `/api/messages` am
Gateway kommt als `/messages` am `chat-service` an.

**Warum es hier kein CORS gibt:** [zwei Sätze. Der Punkt ist nicht, dass CORS erlaubt
wird, sondern dass die Frage gar nicht entsteht.]

### 3.1 Nachricht senden

**Anfrage:** `POST /api/messages` am Gateway, weitergereicht als `POST /messages` an den
`chat-service`.

**Körper:**

```json
{"roomId":"39acf48b-5d49-40f0-a5d6-cd5bfdb59385","senderId":"a3f1c2","senderName":"Alessio","content":"Hallo"}
```

| Feld | JSON-Typ | Pflicht | Bedeutung |
|---|---|---|---|
| `roomId` | String (UUID) | ja | der Raum, in den die Nachricht gehört |
| `senderId` | String | ja | Kennung des Absenders; ohne Login vom Browser vergeben, siehe §4.3 |
| `senderName` | String | ja | Anzeigename, wird mitgespeichert |
| `content` | String | ja | der Text der Nachricht |

Geprüft wird mit Bean Validation in `SendMessageRequest`: `@NotNull` für `roomId`,
`@NotBlank` für die drei Strings. `id` und `sentAt` schickt der Client **nicht** — beides
vergibt der Server.

**Antwort:**

```json
{"id":"7c1e9a44-2b10-4f8e-9d3a-5c0b1e7f8a92","sentAt":"2026-12-18T09:20:41.512344Z"}
```

| Fall | Code | Warum dieser Code |
|---|---|---|
| Nachricht angenommen | `202 Accepted` | Die Nachricht ist angenommen, aber noch nirgends gespeichert. `MessageController.java:29`] |
| Feld fehlt oder ist leer | `400 Bad Request` | Bean Validation lehnt ab, Spring antwortet mit seinem Standard-Fehler-JSON |
| Broker nicht erreichbar | `503 Service Unavailable` | Hinweis: 500 hiesse „unser Fehler, keine Ahnung", 503 heisst „versuch es gleich nochmal" |
| `chat-service` gestoppt | `504 Gateway Timeout`, seltener `502 Bad Gateway` | kommt vom Gateway, nicht vom Dienst — der Dienst antwortet ja gar nicht mehr. Gemessen: `504` nach 2 s, wenn der Container im Betrieb gestoppt wird (er schickt keine Absage, die Pakete verschwinden einfach); `502` sofort, wenn das Gateway startet, während der Dienst schon weg ist |

**Wie die Oberfläche eine Fehlerantwort liest:** Sie entscheidet **am Statuscode**, nicht am
Körper. Den Körper liest sie als Text (`response.text()`); nur bei der `400` versucht sie,
daraus JSON zu machen. Ein blindes `response.json()` würde bei der `503` einen
`SyntaxError` werfen, weil dort Klartext steht — und der Benutzer bekäme eine Meldung, die
mit dem eigentlichen Problem nichts zu tun hat. Angezeigt wird ohnehin ein eigener,
verständlicher Satz pro Statuscode, nicht der Text des Servers.

### 3.2 Verlauf lesen

**Anfrage:** `GET /api/messages?roomId=<uuid>&limit=50` am Gateway, weitergereicht als
`GET /messages?…` an den `chat-service`.

| Parameter | Pflicht | Standard | Bedeutung |
|---|---|---|---|
| `roomId` | ja | — | der Raum, dessen Verlauf gelesen wird |
| `limit` | nein | 50 | wie viele der **neuesten** Nachrichten geliefert werden, Obergrenze 200 |

**Antwort:** ein JSON-Array, **älteste zuerst**.

```json
[
  {"id":"ba10f4c4-ca70-4a65-a1bd-2bb3f5763db6","roomId":"39acf48b-5d49-40f0-a5d6-cd5bfdb59385","senderId":"s1","senderName":"Test","content":"Hallo","sentAt":"2026-11-13T19:19:37.477664Z"},
  {"id":"98bacb3b-e225-4d61-95d3-ffe371972df8","roomId":"39acf48b-5d49-40f0-a5d6-cd5bfdb59385","senderId":"s2","senderName":"Lea","content":"Hoi","sentAt":"2026-11-13T19:19:37.487615Z"}
]
```

| Fall | Code | Warum dieser Code |
|---|---|---|
| Normalfall | `200 OK` | — |
| Raum ohne Nachrichten | `200 OK` mit `[]` | [deine Worte — ein Raum, in dem noch niemand geschrieben hat, ist kein Fehler] |
| `roomId` fehlt oder ist keine UUID | `400 Bad Request` | Spring kann den Parameter nicht binden |
| Datenbank nicht erreichbar | `503 Service Unavailable` | [deine Worte — dieselbe Überlegung wie beim Broker in §3.1, plus: der `chat-service` startet absichtlich ohne Postgres, siehe `docker-compose.yml:65`] |

**Felder:** [Verweis auf 3.1 oder 3.3, plus der entscheidende Satz: warum Verlauf und
Stream dieselbe Form haben müssen und was die Oberfläche dadurch spart.]

**Die Abfrage:**

```sql
SELECT id, room_id, sender_id, sender_name, content, sent_at
FROM message
WHERE room_id = ?
ORDER BY sent_at DESC, id DESC
LIMIT ?
```

| Teil der Abfrage | Wofür er da ist |
|---|---|
| `WHERE room_id = ?` | nur dieser Raum |
| `ORDER BY sent_at DESC` | passt genau auf den vorhandenen Index `idx_message_room_sent_at (room_id, sent_at DESC)`; Postgres muss nicht sortieren |
| `, id DESC` | bricht den Gleichstand, wenn zwei Nachrichten in derselben Mikrosekunde entstanden sind |
| `LIMIT ?` | die neuesten N, Standard 50 |
| Umdrehen im Code | die Antwort geht älteste zuerst hinaus; ein `ASC` in SQL läse den Index in der falschen Richtung |

**Warum dieser Endpunkt dazukommt:** [Ein Absatz. Der Lesepfad existiert schon im
`MessageHistoryRepository`, aber nur für das Nachliefern beim Neuverbinden, nie über HTTP.
Der Index `idx_message_room_sent_at` wurde laut Kommentar in `V1__create_message_table.sql`
genau für diese Abfrage angelegt. Das ist die Begründung, die der Auftrag verlangt.]

### 3.3 Live-Stream

**Anfrage:** `GET /api/stream?roomId=<uuid>` am Gateway, weitergereicht als
`GET /stream?roomId=…` an den `chat-service`. Beim Neuverbinden setzt der Browser die
Kopfzeile `Last-Event-ID: <uuid>` von selbst; die Oberfläche setzt sie nie.

**Antwort-Kopfzeilen:** `Content-Type: text/event-stream`, `Cache-Control: no-cache`,
`Transfer-Encoding: chunked`, kein `Content-Length`.

**Ereignisse** (echte Zeilen aus der Messung `l10all.txt` vom 13.11.2026):

```
retry:2000

:ping

id:ba10f4c4-ca70-4a65-a1bd-2bb3f5763db6
data:{"id":"ba10f4c4-ca70-4a65-a1bd-2bb3f5763db6","roomId":"39acf48b-5d49-40f0-a5d6-cd5bfdb59385","senderId":"s1","senderName":"Test","content":"l10 1","sentAt":"2026-11-13T19:19:37.477664Z"}
```

Nach dem Doppelpunkt steht **kein Leerzeichen** — so schreibt Spring die Zeilen, und der
Standard erlaubt beides.

| Zeile | Bedeutung | Wer wertet sie aus |
|---|---|---|
| `retry:2000` | Wartezeit vor dem nächsten Verbindungsversuch, in Millisekunden | der Browser, nicht mein Code |
| `:ping` | Kommentar ohne Inhalt, alle 15 s (`StreamPing.PING_INTERVAL_MS`) | niemand — er hält die Leitung offen und zeigt dem Server tote Clients |
| `id:<uuid>` | die Nachrichten-ID; der Browser merkt sie sich als letzte gesehene ID | der Browser, für `Last-Event-ID` |
| `data:<json>` | die Nachricht, gleiche Form wie in §3.2 | die Oberfläche |

**Was der Proxy dabei nicht tun darf:** [Ein Absatz: warum ein Stream hinter einem Proxy
hängen bleibt, was genau dagegen eingestellt wird, und was passiert, wenn man es vergisst.
Diese Frage kommt im Review mit Sicherheit.]

**Neuverbinden:** [Wer verbindet neu, nach wie langer Zeit, und welche Kopfzeile dabei
mitgeht — und wer sie setzt.]

### 3.4 Fehlerantworten auf einen Blick

| Lage | Was die Oberfläche bekommt | Was sie anzeigt | Was sie mit dem getippten Text macht |
|---|---|---|---|
| `chat-service` gestoppt | | | |
| Broker nicht erreichbar | | | |
| Datenbank nicht erreichbar | | | |
| Stream bricht ab | | | |

---

## 4. Bildschirme und Verhalten

### 4.1 Bildschirm: Name und Raum wählen

```
+--------------------------------------+
|            Chat betreten             |
|                                      |
|  Name:  [____________________]       |
|                                      |
|  Raum:  ( ) Raum A   ( ) Raum B      |
|         ( ) Raum C   ( ) Raum D      |
|                                      |
|            [ Betreten ]              |
+--------------------------------------+
```

Mehr braucht dieser Bildschirm nicht: ein Namensfeld, die Auswahl aus vier festen Räumen,
ein Knopf.

**Beim Klick auf «Betreten»** wechselt der Bildschirm zum Chat: Die Oberfläche erzeugt die
`senderId`, legt sie mit dem Namen im `sessionStorage` ab (siehe 4.3), öffnet den Stream und
holt danach den Verlauf (siehe 4.5). Es gibt keinen Effekt und keine Animation, der
Bildschirm wechselt einfach.

**Ist das Namensfeld leer**, bleibt der Knopf inaktiv und man kommt nicht in den Raum.
Dasselbe gilt, wenn im Feld nur Leerzeichen stehen — `senderName` ist auf dem Server mit
`@NotBlank` belegt, ein leerer Name ergäbe dort ohnehin eine `400`.

### 4.2 Bildschirm: Chat

```
+----------------------------------------------+
| Raum A              Alessio      [Raum wechseln] |
|            Verbindung unterbrochen            |   <- nur im Fehlerfall, oben mittig
+----------------------------------------------+
|  +---------------------+                     |
|  | Lea          09:41  |                     |   <- fremd: linke Seite
|  | Hoi                 |                     |
|  +---------------------+                     |
|                     +---------------------+  |
|                     | Alessio      09:42  |  |   <- eigen: rechte Seite
|                     | Hallo             o |  |   <- Ladezeichen unten rechts
|                     +---------------------+  |
+----------------------------------------------+
| [_________________________________] [Senden] |
+----------------------------------------------+
```

**Eigene und fremde Nachrichten:** eigene auf der **rechten** Seite, fremde auf der
**linken**. Solange eine eigene Nachricht noch unterwegs ist, steht **unten rechts in der
Blase ein Ladezeichen**, ähnlich wie bei WhatsApp; sobald sie bestätigt ist, verschwindet
es.

**Verbindungsfehler** werden **oben in der Mitte** angezeigt, der Zustand einer einzelnen
eigenen Nachricht dagegen unten rechts in ihrer Blase.

**Die Nachricht verschwindet erst aus dem Textfeld, wenn die `202` angekommen ist.** Erst
dann erscheint die Blase mit dem Ladezeichen; das Ladezeichen verschwindet, sobald dieselbe
Nachricht über den Stream zurückkommt, erkannt an der `id` aus der `202`.

Jede Blase zeigt **Absender und Uhrzeit**.

**Scrollen:** Kommt eine neue Nachricht, scrollt die Seite **nur dann** nach unten, wenn man
ohnehin schon unten war. Liest jemand weiter oben zurück, bleibt die Ansicht stehen — sonst
würde es ihn bei jeder neuen Nachricht ans Ende reissen. Beim Betreten eines Raums wird
einmal ans Ende gesprungen, damit die neueste Nachricht sichtbar ist.

### 4.3 Identität ohne Login

Es gibt kein Login, aber `senderId` ist ein Pflichtfeld. Beim Klick auf „Betreten" erzeugt
die Oberfläche deshalb einmal eine UUID mit `crypto.randomUUID()` und legt sie zusammen mit
dem Namen in **`sessionStorage`** ab.

`sessionStorage` ist am besten, **gilt aber pro Fenster** — man muss zum Testen also
einfach zwei Fenster offen haben.

`localStorage` wäre falsch: der gilt pro Herkunft, nicht pro Fenster. Zwei Fenster von
`localhost:8080` hätten dieselbe Kennung, und in S3 stünden alle Nachrichten auf der
eigenen Seite.

Zum Prüfen ein **neues Fenster** öffnen, nicht den Tab duplizieren — Chrome kopiert
`sessionStorage` beim Duplizieren mit.

### 4.4 Räume

Vier feste Räume. Angelegt werden sie nicht — der Auftrag nimmt das ausdrücklich aus.

| Raum | UUID | Wo die Liste steht |
|---|---|---|
| Raum A | `b49adbc3-ac2e-4cad-8906-bf2979ba9120` | `web-ui/src/rooms.ts`, und als Tabelle im README |
| Raum B | `6159d416-c134-4e79-965f-0d4ea7be27dc` | — |
| Raum C | `3ceb84a1-003f-4133-b11a-97647ff56b88` | — |
| Raum D | `28cc055b-c6b5-483e-b8fd-eaff8f4e9039` | — |

Die UUIDs sind fest und stehen im Quellcode, damit zwei Browserfenster ohne Absprache im
selben Raum landen. Für S4 werden Raum A und Raum B verwendet.

### 4.5 Die Reihenfolge beim Betreten eines Raums

**Zuerst der Stream, danach der Verlauf, weil sonst Nachrichten dazwischen verloren gehen.**

Der Klick auf «Betreten» löst deshalb in dieser Reihenfolge aus:

1. `GET /api/stream?roomId=<uuid>` öffnen und auf das erste Ereignis warten.
2. `GET /api/messages?roomId=<uuid>&limit=50` holen und die Antwort vor die bereits
   eingetroffenen Stream-Nachrichten setzen.
3. Beides über die `id` zusammenführen: Was schon in der Liste steht, wird nicht noch einmal
   angehängt.

**Was in der anderen Reihenfolge passiert.** Mit einer Uhr daneben:

| Zeit | Verlauf zuerst, Stream danach |
|---|---|
| `.000` | Der Verlauf wird geholt und liefert alles, was bis jetzt da ist. |
| `.120` | Jemand schickt «Hallo». Der Listener sucht offene Streams dieses Raums und findet keinen — der eigene ist noch nicht offen. Die Nachricht wird für den Stream verworfen (`Message ... dropped, no open stream for room ...`). |
| `.200` | Der eigene Stream geht auf. Er liefert ab jetzt, nicht rückwirkend. |

«Hallo» liegt in der Datenbank, erscheint aber auf dem Bildschirm nie — erst nach einem
Neuladen der Seite. Genau das verbietet S3 («ohne Neuladen»). `stream.onmessage` kann nichts
auffangen, was vor `new EventSource(...)` passiert ist: Vorher gab es die Leitung nicht.

In der richtigen Reihenfolge entsteht dieses Loch nicht. Dafür überschneiden sich die beiden
Wege in der Mitte, und dieselbe Nachricht kann über Stream und Verlauf kommen. Das ist
harmlos, weil Schritt 3 sie über die `id` erkennt — derselbe Vergleich wie bei der eigenen
Nachricht in S3 und beim Nachliefern in S5. Lieber eine doppelt und erkannt als eine
fehlend und weg.

### 4.6 Die acht Fälle

Pro Fall: **was passiert** und **warum es so passiert**. Die Begründung ist der Teil, der
bewertet wird — eine Beschreibung ohne Mechanismus zählt nicht.

#### S1 — frischer Klon, `.env` aus `.env.example`, `docker compose up -d --build`

**Verhalten:** Nach dem Build laufen fünf Container. `http://localhost:8080` zeigt den
Anmeldebildschirm. `docker compose ps` zeigt nur beim `gateway` einen veröffentlichten
Port (`0.0.0.0:8080->80/tcp`), bei allen anderen Diensten steht in der Spalte PORTS kein
Eintrag nach aussen.

**Warum:** In `docker-compose.yml` hat ausser dem `gateway` kein Dienst einen
`ports:`-Eintrag (siehe die Notiz am Ende der Datei: der einzige offene Port des
Gesamtsystems gehört dem Gateway). Alle Container hängen im selben Docker-Netz und
erreichen einander über ihren Dienstnamen, zum Beispiel `chat-service:8080`.

Der Browser spricht deshalb nie direkt mit dem `chat-service`, sondern immer nur mit nginx
auf Port 8080. Nginx steht selbst im Docker-Netz und reicht alles unter `/api/` an
`chat-service:8080` weiter. Für den Browser liegen Seite und API damit auf derselben
Herkunft (`localhost:8080`) — die Frage nach CORS stellt sich gar nicht erst, weil es aus
Sicht des Browsers kein fremdes Ziel gibt.

Dass `npm` auf dem Rechner des Lehrers fehlt, macht nichts: Das Bauen der Vue-Dateien
passiert in der ersten Stufe des Dockerfiles, im Node-Image. Die zweite Stufe startet von
einem frischen nginx-Image und kopiert nur das fertige `dist/` hinein.

#### S2 — Name eingeben, Raum wählen

Verlangt: der Verlauf erscheint, älteste oben, mit Absender und Uhrzeit.

**Verhalten:** Nach dem Klick auf «Betreten» ruft die Seite
`GET /api/messages?roomId=<uuid>&limit=50` auf und zeigt die Antwort als Liste. Oben steht
die älteste der 50 Nachrichten, unten die neueste; die Seite scrollt ans Ende. Jede Blase
trägt den Absendernamen und die Uhrzeit aus `sentAt`.

**Warum:** Die Abfrage sortiert `ORDER BY sent_at DESC, id DESC` und holt mit `LIMIT 50`
die *neuesten* 50 — nur in dieser Richtung kann sie den Index
`idx_message_room_sent_at (room_id, sent_at DESC)` benutzen. «Älteste oben» entsteht
deshalb nicht in SQL, sondern erst danach: Der Dienst **dreht die Liste im Code um**, bevor
er sie als JSON zurückgibt. Die Reihenfolge, die der Browser bekommt, ist damit schon die
Reihenfolge, in der er sie anzeigt — die Oberfläche sortiert nicht noch einmal.

Absender und Uhrzeit sind keine Zusatzabfrage: `senderName` und `sentAt` stehen in
derselben Zeile der Tabelle `message` und kommen in jedem Element des Arrays mit.

#### S3 — zwei Fenster, zwei Namen, derselbe Raum, je drei Nachrichten

Verlangt: jede erscheint im anderen Fenster in höchstens 2 s, ohne Neuladen, genau einmal;
eigene und fremde unterscheidbar.

**Verhalten:** Beide Fenster haben denselben Raum offen und je einen Stream. Wird in
Fenster 1 gesendet, erscheint die Nachricht in Fenster 2 ohne Neuladen, links, mit fremdem
Namen. In Fenster 1 steht dieselbe Nachricht rechts, zuerst mit Ladezeichen unten rechts in
der Blase, das kurz darauf verschwindet.

**Der Weg einer Nachricht:**

```
Browser 1 → nginx → MessageController (POST /messages) → MessagePublisher → Fanout-Exchange
                                                                              ├→ chat.persist → batch-writer → Postgres
                                                                              └→ live-Queue   → MessageStreamListener → StreamDelivery → SSE → nginx → Browser 2
```

Ab dem Exchange laufen zwei Wege gleichzeitig. Die Datenbank liegt **nicht** im Live-Weg:
Senden geht zum Broker, der Verlauf kommt aus der Datenbank, der Stream wieder aus dem
Broker.

**Warum in unter 2 s:** Auf dem Live-Weg steht keine Datenbank und kein Timer. Der
`chat-service` legt die Nachricht in den Exchange, der Listener bekommt sie und schreibt sie
sofort in die offenen Streams — RabbitMQ stellt zu, sobald die Nachricht da ist, es fragt
niemand im Takt nach. Der `batch-writer` sammelt zwar und schreibt im Block, aber das
passiert auf dem anderen Ast und hält den Stream nicht auf.

Damit nginx die Ereignisse nicht aufhält, steht in der Gateway-Konfiguration
`proxy_buffering off` für den Stream-Pfad (siehe 3.3).

**Warum genau einmal im anderen Fenster:** Jede `chat-service`-Instanz hat genau eine Queue
am Fanout und bekommt deshalb genau eine Kopie. `MessageStreamListener.receive` geht
einmal durch die offenen Verbindungen des Raums und schickt jeder Verbindung eine
Nachricht. Dass es dabei bleibt, sichert eine Entscheidung im Listener ab: Die Methode wirft
nie eine Ausnahme. Täte sie es, bliebe das ACK aus, RabbitMQ legte die Nachricht zurück in
die Queue und stellte sie **erneut** zu — der Client bekäme sie doppelt und in falscher
Reihenfolge. Gefangen werden Fehler deshalb eine Ebene tiefer, im `StreamWriter`, pro
Verbindung.

**Warum die eigene Nachricht nicht zweimal dasteht:** Die eigene Nachricht erscheint
zweimal auf dem Weg zum Bildschirm — einmal als optimistische Blase direkt beim Senden,
einmal über den Stream zurück. Die Blase merkt sich dafür die `id` aus der `202`-Antwort.
Trifft über den Stream eine Nachricht mit **derselben `id`** ein, baut die Oberfläche keine
neue Blase, sondern nimmt der vorhandenen nur das Ladezeichen weg. Genau dafür steht die
`id` in `AcceptedResponse`: «Der Client braucht die id, um seine eigene Nachricht in der
Zustellung wiederzuerkennen.»

**Warum eigene und fremde unterscheidbar sind:** Die Oberfläche vergleicht `senderId` aus
der Nachricht mit der eigenen `senderId` aus dem `sessionStorage`. Gleich heisst rechts,
ungleich heisst links. Verglichen wird die `senderId` und nicht der Name, weil zwei Leute
denselben Namen eintippen dürfen.

#### S4 — drittes Fenster in Raum B, dann Wechsel nach A ohne Neuladen

**Verhalten:** Fenster 3 ist in Raum B und bleibt still, während in Raum A geschrieben
wird. Nach dem Wechsel nach A erscheint der Verlauf von Raum A, und neue Nachrichten aus A
kommen live an — ohne Neuladen der Seite.

**Warum in B nichts aus A ankommt:** Der Fanout kennt die `roomId` gar nicht. Er hat keinen
Routing-Key, der Publisher setzt `""`, und die `roomId` steht nur im Körper der Nachricht.
Gefiltert wird deshalb erst im Dienst, nach dem Konsumieren: `MessageStreamListener` liest
`message.roomId()` und holt sich mit `streamRegistry.connectionsForRoom(roomId)` nur die
Verbindungen dieses Raums. Findet er keine, verwirft er die Nachricht für den Stream — sie
ist über `chat.persist` ohnehin auf dem Weg in die Datenbank, und wer sie später sehen will,
bekommt sie von dort.

Der Browser filtert also nichts. Er muss es auch nicht: Er hat immer nur einen Stream offen,
und der gehört einem Raum.

**Warum der Wechsel ohne Neuladen funktioniert:** Beim Wechsel ruft die Oberfläche
`eventSource.close()` auf dem alten Stream auf und öffnet danach einen neuen mit der neuen
`roomId`. Ohne das `close()` blieben beide Streams offen, und das Fenster zeigte Raum A und
Raum B gemischt. Die Nachrichtenliste wird geleert, Name und `senderId` bleiben stehen —
die hängen am Fenster, nicht am Raum.

#### S5 — `docker compose restart chat-service`, währenddessen zwei Nachrichten

Verlangt: die Seite zeigt, dass die Verbindung weg ist, verbindet selbst neu, zeigt danach
alle Nachrichten, keine doppelt.

**Verhalten:** Beim Neustart erscheint oben in der Mitte ein Hinweis, dass die Verbindung
weg ist. Nach ein paar Sekunden verschwindet er von selbst, und die zwei Nachrichten, die in
der Zwischenzeit geschrieben wurden, stehen in der Liste — jede einmal, in der richtigen
Reihenfolge.

**Woran die Seite merkt, dass die Verbindung weg ist:** Das `EventSource`-Objekt löst
`onerror` aus, sobald die Leitung abreisst. Darauf setzt die Oberfläche den Hinweis; beim
nächsten erfolgreich empfangenen Ereignis (`onopen` beziehungsweise die erste Nachricht)
nimmt sie ihn wieder weg.

**Wer neu verbindet:** Der Browser, nicht der eigene Code. `EventSource` verbindet nach
einem Abbruch von selbst neu und wartet dazu die Zeit aus der `retry:2000`-Zeile ab, die der
Server beim Öffnen schickt. Dafür ist in der Oberfläche keine Zeile nötig — genau das ist
der Grund, warum das Projekt SSE und nicht WebSocket benutzt.

**Woher die letzte gesehene ID kommt:** Auch vom Browser. Er merkt sich die letzte
`id:`-Zeile, die er bekommen hat, und schickt sie beim Neuverbinden automatisch als Header
`Last-Event-ID` mit.

**Warum nichts fehlt:** Der `chat-service` nimmt diese `Last-Event-ID` als Anker. Er sucht
die Nachricht mit dieser `id` im Raum (`StreamDelivery.findAnchor`), liest aus der Datenbank
nach, was **nach** ihr kam, schickt das zuerst und schaltet erst danach auf live. Die Lücke
während des Neustarts wird also aus der Datenbank gefüllt — das ist die einzige Stelle, an
der der Stream die Datenbank überhaupt anfasst.

**Warum nichts doppelt kommt:** Der Server schickt nicht den ganzen Raum, sondern nur, was
hinter dem Anker liegt — alles davor hat der Browser schon. Die Abfrage nimmt dafür
`(sent_at, id) > (Anker-Zeit, Anker-id)`, nicht nur die Zeit, weil zwei Nachrichten
denselben Zeitstempel haben können. Zusätzlich wirft die Oberfläche jede Nachricht weg,
deren `id` schon in der Liste steht — derselbe Vergleich über die `id` wie bei der eigenen
Nachricht in S3.

#### S6 — `<img src=x onerror=alert(1)>`, 2000 Zeichen ohne Leerzeichen, leere Nachricht

**Gefährlicher Text:** Die Zeichenkette erscheint im anderen Fenster als genau dieser Text,
Zeichen für Zeichen. Es wird kein Bild geladen, kein Fenster geht auf, in der Konsole steht
nichts.

**Warum fremder Text nie als HTML in die Seite kommt:** Die Blase gibt den Inhalt mit
`{{ message.content }}` aus. Vue maskiert dabei `<`, `>` und `&` selbst, der Text landet als
Textknoten im DOM und wird nie als Markup gelesen. Gefährlich wäre `v-html` — das setzt den
Inhalt als echtes HTML ein, und dann würde `onerror` wirklich ausgeführt. `v-html` kommt in
der ganzen Oberfläche nicht vor, und der Nachrichteninhalt wird an keiner Stelle in HTML
eingesetzt.

**2000 Zeichen ohne Leerzeichen:** Die Nachricht wird angenommen und bricht innerhalb der
Blase um; die Blase wird nicht breiter als das Fenster, es entsteht kein waagrechter
Rollbalken. Dafür sorgt `overflow-wrap: anywhere` zusammen mit einer `max-width` auf der
Blase — ohne das erste bricht der Browser nur an Leerzeichen um, und davon gibt es hier
keines.

**Leere Nachricht:** wird in **beiden** abgelehnt. Im Browser bleibt der Senden-Knopf
inaktiv, solange im Feld nur Leerzeichen stehen. Im Server greift `@NotBlank` auf
`content` in `SendMessageRequest` und ergibt eine `400`.

**Warum die Prüfung im Browser allein nicht reicht:** Weil man die Prüfung im Browser meist
einfach umgehen kann. Alles, was systemkritisch ist oder die Datenbank verfälschen kann,
wird deshalb auch im Backend geprüft — dort kann man es nicht umgehen.

Der Senden-Knopf ist nur ein Zustand in der Oberfläche. Ein
`curl -X POST http://localhost:8080/api/messages` mit leerem `content` klickt ihn nie an und
landet trotzdem bei Spring — dort greift dann `@NotBlank` und antwortet mit `400`.

#### S7 — `docker compose stop chat-service`, dann senden

Verlangt: verständliche Fehlermeldung, der Text bleibt im Eingabefeld, nach dem Start lässt
er sich senden.

**Verhalten:** Der Klick auf «Senden» bringt oben in der Mitte einen Hinweis, dass die
Nachricht nicht gesendet werden konnte. Der getippte Text steht unverändert im Eingabefeld.
Nach `docker compose start chat-service` genügt ein zweiter Klick auf «Senden», und die
Nachricht geht raus.

**Woher der Fehler kommt:** Die Seite bekommt `504 Gateway Timeout` — und zwar von nginx,
nicht vom `chat-service`. Der ist gestoppt und kann gar nichts antworten; nginx versucht
weiterzureichen, bekommt vom gestoppten Container nicht einmal eine Absage (die Pakete
verschwinden) und antwortet nach der eingestellten Wartezeit selbst. Diese Wartezeit steht
in `gateway/nginx.conf` auf `proxy_connect_timeout 2s`; mit der Voreinstellung von 60
Sekunden sähe man eine Minute lang gar nichts. Gemessen: `504` nach 2,0 s.

`502 Bad Gateway` kommt im selben Fall nur dann, wenn das Gateway **startet**, während der
Dienst schon weg ist — dann gibt es die Gegenstelle von Anfang an nicht und die Antwort ist
sofort da. Die Oberfläche behandelt beide Codes gleich, weil sie für die Benutzerin dasselbe
bedeuten.

**Warum der Text erst nach einer bestätigten Antwort aus dem Feld verschwindet:** Die
Nachricht soll vom Textfeld erst verschwinden, wenn die `202` angekommen ist. Solange keine
`202` da ist, ist nicht bestätigt, dass die Nachricht überhaupt angenommen wurde — bei
einer `504` wurde sie es gerade nicht. Würde das Feld schon beim Klick geleert, wäre der
Text weg, und der Benutzer müsste ihn neu tippen. So bleibt er stehen, und nichts muss
irgendwo zwischengespeichert werden.

#### S8 — Quelltext und README

**Kommentare und Namen:** Über jeder Vue-Komponente und jeder Funktion steht ein Kommentar,
der erklärt, warum es sie gibt. Die Namen sind ausgeschrieben (`messageRepository` statt
`repo`), Code auf Englisch, Kommentare auf Deutsch — wie in `CLAUDE.md` festgelegt.

**README:** enthält, wie man startet (`.env` aus `.env.example` kopieren,
`docker compose up -d --build`, dann `http://localhost:8080`), die Tabelle mit den vier
Räumen und ihren UUIDs, und wie man die Tests laufen lässt. Die Stand-Tabelle wird
nachgeführt: `gateway` und Web-UI stehen danach auf «vorhanden».

**Was nicht im Repo liegt:** `.env` und `node_modules/`. Beides steht in `.gitignore`, im
Repo liegt nur `.env.example` mit Beispielwerten für die Schulung.

---

## 5. Extras

**Bewusst keine.** Der Auftrag stellt Extras ausdrücklich frei und vergibt dafür keine
Punkte. Die acht Szenarien und die Tests wiegen zusammen 30 von 60 Punkten — die Zeit geht
deshalb vollständig dorthin.

Angeschaut und verworfen wurden zwei, beide hätten den Vertrag der Nachricht nicht berührt:

| Verworfenes Extra | Was es getan hätte | Warum nicht |
|---|---|---|
| Smileys | Kurzzeichen wie `:-)` beim Anzeigen durch ein Bildzeichen ersetzen | Müsste **nach** dem Escapen passieren, sonst öffnet es genau das Loch wieder, das S6 prüft. Kein Punkt dafür, aber ein Risiko für A6. |
| Blinkender Tab | Titel des Browser-Tabs wechseln lassen, solange das Fenster im Hintergrund ist und eine neue Nachricht kam | Reiner Komfort, null Punkte, und jede Minute dafür fehlt bei den Szenarien. |

Eine dritte Idee, eine Animation beim Betreten, ist ebenfalls verworfen: Ein greller
Bildschirmblitz ist für lichtempfindliche Menschen ein echtes Problem, und die
Barrierefreiheitsrichtlinien begrenzen Blitze aus gutem Grund.

---
---

## 6. Abnahmekriterien

Jedes Kriterium ist messbar und nennt den Handgriff, der es prüft. Die Spalte *Ergebnis*
wird bei der Abnahme am Abend nachgetragen.

| Nr | Kriterium | Handgriff | Erwartet | Ergebnis |
|---|---|---|---|---|
| **A1** | S1: frischer Klon startet mit Docker allein; nur der `gateway` veröffentlicht einen Port | In einem **leeren** Ordner `git clone`, `cp .env.example .env`, `docker compose up -d --build`, dann `http://localhost:8080` öffnen und `docker compose ps --format "{{.Service}}: {{.Publishers}}"` | Anmeldebildschirm erscheint; nur `gateway` zeigt `0.0.0.0:8080->80/tcp`, alle anderen Dienste keine Host-Portnummer. Kein `npm` und kein Java auf dem Rechner nötig | **bestanden** (18.12., frischer Klon in leerem Ordner: nur `gateway` mit `0.0.0.0:8080`, Seite erscheint, `/api/stream` liefert `text/event-stream`) |
| **A2** | S2: Verlauf beim Betreten, älteste oben, mit Absender und Uhrzeit | Namen eintippen, Raum A betreten, in dem schon mindestens 3 Nachrichten liegen; oberste und unterste Uhrzeit vergleichen | höchstens 50 Nachrichten; Uhrzeit oben **kleiner** als unten; jede Blase trägt Namen und Uhrzeit | **bestanden** (Verlauf beim Betreten, älteste oben, Name und Uhrzeit in jeder Blase) |
| **A3** | S3: je 3 Nachrichten aus zwei Fenstern erscheinen im anderen in ≤ 2 s, genau einmal, ohne Neuladen; eigene und fremde unterscheidbar | Zwei **getrennte** Fenster (nicht Tab duplizieren), zwei Namen, derselbe Raum, abwechselnd je 3 Nachrichten senden | in beiden Fenstern 6 Nachrichten, jede **einmal**; keine Seite wurde neu geladen; eigene rechts, fremde links; das Ladezeichen verschwindet nach kurzer Zeit von selbst | **bestanden** (je 3 Nachrichten, beide Fenster zeigen alle 6 genau einmal, ohne Neuladen; eigene rechts grün, fremde links grau — in beiden Fenstern spiegelverkehrt) |
| **A4** | S4: Raum B bleibt still, Wechsel nach A ohne Neuladen | Drittes Fenster in Raum B öffnen, währenddessen in Raum A 3 Nachrichten senden, danach im dritten Fenster auf «Raum wechseln» und A wählen | in B kommt **keine** Nachricht aus A an; nach dem Wechsel erscheinen Verlauf von A und neue Nachrichten live; die Seite wurde nicht neu geladen | **bestanden** (Raum B blieb leer, während in A drei Nachrichten liefen; nach dem Wechsel alle drei da, ohne Neuladen) |
| **A5** | S5: Verbindungsverlust wird angezeigt, Neuverbindung von selbst, nichts fehlt, nichts doppelt | `docker compose restart chat-service`, währenddessen aus dem anderen Fenster 2 Nachrichten senden | Hinweis erscheint und verschwindet ohne Zutun; nach ≤ 30 s stehen beide Nachrichten da, **je einmal**, in der richtigen Reihenfolge | **bestanden** (18.12., `docker compose restart chat-service`: Banner in beiden Fenstern, verschwand von selbst ohne Klick und ohne Neuladen; die zwei danach gesendeten Nachrichten kamen in beiden Fenstern je einmal an) |
| **A6** | S6: fremder Text bleibt Text, 2000 Zeichen brechen um, leere Nachricht wird abgelehnt | Nacheinander senden: `<img src=x onerror=alert(1)>`, 2000 Zeichen ohne Leerzeichen, leere Eingabe. Zusätzlich `curl -X POST .../api/messages` mit leerem `content` | Zeichenkette erscheint **wörtlich** als Text, kein Fenster geht auf, Konsole leer; kein waagrechter Rollbalken (`document.documentElement.scrollWidth === clientWidth`); Senden-Knopf bleibt inaktiv; `curl` bekommt `400` | **bestanden** (18.12., über das Eingabefeld gesendet: `<img src=x onerror=alert(1)>` erscheint in beiden Fenstern wörtlich als Text, kein Bild, kein Popup; 2000 Zeichen brechen in der Blase um, kein waagrechter Rollbalken; bei leerem Feld bleibt der Senden-Knopf grau) |
| **A7** | S7: gestoppter Dienst ergibt verständlichen Fehler, der Text bleibt stehen | `docker compose stop chat-service`, senden, Netzwerk-Tab ansehen, dann `docker compose start chat-service` und denselben Text nochmal senden | Hinweis oben in der Mitte; im Netzwerk-Tab `504` (oder `502`); Eingabefeld **unverändert**; nach dem Start kommt `202` und die Nachricht erscheint | **bestanden** (18.12., `docker compose stop chat-service`: im sendenden Fenster «Der Chat-Dienst ist gerade nicht erreichbar. Der Text bleibt stehen.», der getippte Text blieb im Feld, keine Blase; im zuschauenden Fenster «Verbindung unterbrochen». Nach `start` ging derselbe Text raus und kam im anderen Fenster an) |
| **A8** | S8: Quelltext kommentiert, README startfähig, keine Geheimnisse im Repo | `git ls-files \| grep -E "^\.env$\|node_modules"`, README gegenlesen, Sichtprüfung der Vue-Dateien | kein Treffer bei `git ls-files`; README nennt `.env`-Kopie, `docker compose up -d --build`, `http://localhost:8080`, die vier Raum-UUIDs und den Testbefehl; über jeder Komponente und jeder Funktion steht ein Kommentar | **bestanden** (18.12., `git ls-files` ohne Treffer für `.env` oder `node_modules`; README von oben durchgelesen. Befund dabei: Der Hinweis auf zwei getrennte Fenster stand als Nebensatz im Fliesstext und wurde überlesen — er ist jetzt ein eigener, hervorgehobener Block) |
| **A9** | Alle Tests grün in **einem** Lauf, inklusive der zwei Pflichttests | `docker compose run --rm --build web-ui-test` (Vitest im Build-Container, damit kein `npm` nötig ist) | 0 fehlgeschlagen, 0 übersprungen; die Tests aus der Tabelle unten sind dabei | **bestanden** (71 Java-Tests, 0 Fehler; 28 Vitest-Tests, 0 Fehler) |
| **A10** | Extras stören kein Szenario | Nach dem Einbau von Smileys und blinkendem Tab A1 bis A9 **noch einmal** durchgehen | alle Ergebnisse unverändert; falls nicht, wird das Extra wieder entfernt | **entfällt**, es wurden bewusst keine Extras gebaut (siehe 5) |

**Zu A3 — „in ≤ 2 s":** Gemessen wird mit blossem Auge, nicht mit einer Stoppuhr im Code.
Das reicht, weil auf dem Live-Weg weder Datenbank noch Timer stehen (siehe S3): Entweder die
Nachricht ist praktisch sofort da, oder etwas ist grundsätzlich falsch — ein Wert knapp
unter oder über 2 s kommt bei dieser Architektur gar nicht vor.

**Zuordnung:** A1 = S1, A2 = S2, A3 = S3, A4 = S4, A5 = S5, A6 = S6, A7 = S7, A8 = S8,
A9 = Tests, A10 = Extras.

### Tests, die diese Kriterien absichern

| Test | Datei | Sichert ab |
|---|---|---|
| Fremder Text erscheint als Text, nicht als HTML (**Pflicht laut Auftrag**) | `web-ui/src/components/__tests__/MessageBubble.spec.ts` | S6, A6 |
| Nach einer Neuverbindung erscheint keine Nachricht doppelt (**Pflicht laut Auftrag**) | `web-ui/src/__tests__/messageStore.spec.ts` | S5, A5 |
| Eine eigene Nachricht, die über den Stream zurückkommt, wird keine zweite Blase | `web-ui/src/__tests__/messageStore.spec.ts` | S3, A3 |
| Bei einer Fehlerantwort bleibt der Text im Eingabefeld | `web-ui/src/components/__tests__/MessageInput.spec.ts` | S7, A7 |
| Der Verlauf wird mit ältester Nachricht oben angezeigt | `web-ui/src/__tests__/messageStore.spec.ts` | S2, A2 |

---

## 7. Offene Punkte

| Nr | Punkt | Stand |
|---|---|---|
| 1 | Der Verlauf lädt immer die neuesten 50; älteres Nachladen beim Hochscrollen ist nicht gebaut. | offen, bewusst |
| 2 | Keine Extras umgesetzt (siehe 5). Die Zeit geht in die acht Szenarien. | offen, bewusst |
| 3 | Die Gateway-Konfiguration (`nginx.conf`) wird nicht von einem automatischen Test abgedeckt, sondern von A1 und A3 von Hand. Ein Test dafür bräuchte einen laufenden Container. | offen, bewusst |
