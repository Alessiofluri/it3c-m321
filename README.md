# M321 — Chat-App (Klasse IT3c)

Lernprojekt zum Modul **M321 Verteilte Systeme / Microservices**. Wir bauen gemeinsam eine
Chat-Anwendung aus mehreren Services, die über eine Message Queue miteinander reden und mit
docker-compose gestartet werden.

## Für Lernende: so startest du

1. Dieses Repository **forken** (Button «Fork» oben rechts).
2. Deinen Fork klonen:
   ```bash
   git clone https://github.com/<dein-benutzername>/it3c-m321.git
   cd it3c-m321
   ```
3. Voraussetzungen installieren: **Java 21**, **Maven**, **Docker Desktop**, **Git**.
4. Lokale Umgebungsdatei anlegen und die Werte anpassen:
   ```bash
   cp .env.example .env
   ```
5. Die Planung lesen (siehe unten) — erst verstehen, dann programmieren.

Alle Aufgaben werden in **deinem Fork** gelöst. Das Original-Repository bleibt die Referenz.

## Chat-Oberfläche starten (Bewertung 3)

Dafür braucht es **nur Docker** — kein `npm`, kein Java, kein Maven. Die Oberfläche wird im
Build-Container gebaut.

```bash
cp .env.example .env
docker compose up -d --build
```

Dann im Browser öffnen: **http://localhost:8080**

Dort Namen eintippen, Raum wählen, «Betreten».

> **Zum Ausprobieren braucht es zwei getrennte Browserfenster.**
>
> `Strg+N` für ein neues Fenster, dann dort nochmal `localhost:8080` öffnen und einen
> **anderen** Namen eintippen.
>
> **Nicht** den Tab duplizieren und **keinen** zweiten Tab im selben Fenster: Die Kennung
> des Absenders liegt im `sessionStorage`, und den kopiert Chrome beim Duplizieren mit.
> Beide Seiten hätten dann dieselbe Kennung und zeigten jede Nachricht als eigene an.

Die vier Räume sind fest eingebaut:

| Raum | roomId |
|---|---|
| Raum A | `b49adbc3-ac2e-4cad-8906-bf2979ba9120` |
| Raum B | `6159d416-c134-4e79-965f-0d4ea7be27dc` |
| Raum C | `3ceb84a1-003f-4133-b11a-97647ff56b88` |
| Raum D | `28cc055b-c6b5-483e-b8fd-eaff8f4e9039` |

## Bauen, testen, starten

```bash
mvn test                                      # Java: chat-service und batch-writer, Testcontainers
docker compose run --rm --build web-ui-test   # Oberflaeche: Vitest im Build-Container
docker compose up -d --build                  # alle Dienste starten
```

`--build` beim Testbefehl ist nötig: Ohne ihn nimmt Docker das zuletzt gebaute Abbild, und
Änderungen am Code werden nicht getestet.

**Nur der `gateway` veröffentlicht einen Port** (8080). Alle anderen Dienste sind
ausschliesslich im Netz `chat-net` erreichbar. Nachsehen lässt sich das so:

```bash
docker compose ps --format "{{.Service}}: {{.Publishers}}"
```

## Was gebaut wird

| Baustein | Technologie | Aufgabe | Stand |
|---|---|---|---|
| chat-service | Spring Boot 3, Java 21 | Nimmt Nachrichten per `POST /messages` an, legt sie auf Queue und Fanout-Exchange, und stellt sie per Server-Sent Events über `GET /stream?roomId=…` zu | vorhanden |
| rabbitmq | RabbitMQ 3.13 | Message Queue zwischen den Services | vorhanden |
| batch-writer | Spring Boot 3, Java 21 | Einziger Schreiber in die Datenbank | vorhanden |
| postgres | PostgreSQL 16 | Speichert den Chat-Verlauf | vorhanden |
| gateway | nginx 1.27 | Liefert die Oberfläche aus und reicht `/api/` an den `chat-service` weiter. **Einziger Dienst mit offenem Port** (8080) | vorhanden |
| Web-UI | Vue 3, TypeScript, Vite | Browser-Client: Verlauf, Live-Empfang, Senden, Raumwechsel | vorhanden |
| keycloak | Keycloak | Login (OIDC) | folgt |

Alles unterhalb des Gateways läuft in einem internen Docker-Netzwerk und ist von aussen nicht
erreichbar.

**Abweichung von `PLANUNG.md`, Teil 1 (Zustellung):** Dort konsumiert das `web-gateway` den
Fanout und stellt per WebSocket zu. Seit Bewertung 2 übernimmt das der `chat-service` selbst,
mit Server-Sent Events und einer eigenen Queue je Instanz. Vertrag, Verhalten und
Abnahmekriterien stehen in [`docs/spec-live-zustellung.md`](docs/spec-live-zustellung.md), der
Bauweg in [`docs/plan-live-zustellung.md`](docs/plan-live-zustellung.md). Das Gateway reicht
nur durch, darf den Stream aber nicht puffern — dafür steht `proxy_buffering off` in
[`gateway/nginx.conf`](gateway/nginx.conf).

**Abweichung von `PLANUNG.md`, Teil 2 (Oberfläche):** Dort steht React. Gebaut ist die
Oberfläche mit **Vue 3**; begründet ist das in
[`docs/spec-chat-oberflaeche.md`](docs/spec-chat-oberflaeche.md), Abschnitt 2.

## Dokumente

- [`PLANUNG.md`](PLANUNG.md) — Auftrag, Stack, Architektur, Nachrichtenfluss, Queues, Datenmodell,
  Umsetzungsreihenfolge. Das ist die Grundlage für alles Weitere.
- [`docs/design/2026-08-28-chat-app-planung.html`](docs/design/2026-08-28-chat-app-planung.html)
  — grafische Fassung der Planung, lokal im Browser öffnen.
- [`docs/spec-chat-oberflaeche.md`](docs/spec-chat-oberflaeche.md) — Spezifikation der
  Chat-Oberfläche: Vertrag, Bildschirme, die acht Szenarien, Abnahmekriterien A1–A10.
- [`docs/plan-chat-oberflaeche.md`](docs/plan-chat-oberflaeche.md) — Umsetzungsplan dazu, neun
  Schritte mit Auftrag, Test und Prüfnotiz.
- [`docs/plan-chat-service.md`](docs/plan-chat-service.md) — Schritt-für-Schritt-Plan, nach dem
  der `chat-service` gebaut wurde. Jeder Schritt mit Test.
- [`CLAUDE.md`](CLAUDE.md) — Codestil-Regeln für dieses Projekt. Gelten auch für dich.
- [`docs/flipchart-chat-app.png`](docs/flipchart-chat-app.png) — das Flipchart aus der Lektion,
  von dem die Planung ausgeht.

## Codestil, kurz

Der Massstab ist: **kann eine lernende Person jede Zeile vorlesen und sagen, was sie tut?**

- Eine Anweisung pro Zeile, Zwischenresultate in benannte Variablen.
- `for`-Schleife statt Stream, `if` statt verschachteltem Ternary.
- Sprechende Namen in ganzen Wörtern.
- Über jeder Methode ein bis zwei Sätze: was sie tut und warum es sie gibt.
- Kommentare auf Deutsch, als Erklärung an eine Mitlernende.

Die vollständigen Regeln stehen in [`CLAUDE.md`](CLAUDE.md).
