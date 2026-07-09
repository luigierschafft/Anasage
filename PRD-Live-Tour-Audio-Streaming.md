# Product Requirements Document
## Anasage – Live-Tour-Audio-Streaming (Web-basiert)

**Version:** 1.0
**Datum:** 2026-07-06
**Autor:** Lukas
**Status:** Bereit für Claude Code Umsetzung

---

## 1. Problemstellung

Eine Reiseführerin ("Guide") führt Touristengruppen (z.B. in Tiflis) und möchte per Handy-Mikrofon live sprechen. Die Teilnehmer sollen sie über ihr eigenes Smartphone (Kopfhörer, Bluetooth-Headset oder Lautsprecher) in Echtzeit hören können – auch wenn sie sich räumlich etwas verteilen (Straße, Gruppe läuft auseinander).

**Kernproblem der naiven Lösung:** Ein iPhone-Hotspot unterstützt nur ~5 gleichzeitige Verbindungen und hat max. 10-20m Reichweite – ungeeignet für eine Gruppe von bis zu 30 Personen, die sich über eine Straße verteilt.

**Lösung:** Jeder Teilnehmer verbindet sich über sein eigenes Mobilfunknetz (4G/5G) mit einem zentralen Server, der den Live-Ton verteilt. Keine App-Installation nötig – alles läuft im Browser.

---

## 2. Ziele & Nicht-Ziele

### Ziele (MVP)
- Guide kann über eine Webseite (iPhone Safari) das Mikrofon aktivieren und live senden
- Teilnehmer öffnen einen Link (z.B. QR-Code) im Browser und hören live mit
- Funktioniert stabil über normales Mobilfunknetz, auch bei schwankender Verbindung
- Keine App-Installation für Guide oder Teilnehmer nötig
- Unterstützt beliebig viele Zuhörer (nicht durch Hotspot-Limit begrenzt)
- Audio läuft über Ohrhörer, Bluetooth-Kopfhörer oder Lautsprecher – vom Teilnehmer frei wählbar (Standard-OS-Verhalten)

### Nicht-Ziele (explizit außerhalb des Scopes für MVP)
- Keine Aufnahme/Recording-Funktion (reine Live-Übertragung)
- Keine Mehrsprachigkeit / mehrere Audiokanäle gleichzeitig
- Keine nativen Apps (iOS/Android) – reine Web-Lösung
- Kein Nutzerkonto-System / Login
- Keine Zwei-Wege-Kommunikation (Teilnehmer können nicht zurücksprechen)

---

## 3. Nutzerrollen

| Rolle | Gerät | Aktion |
|---|---|---|
| **Guide** | iPhone, Safari | Startet eine "Tour-Session", spricht ins Mikrofon, beendet die Session |
| **Teilnehmer** | Beliebiges Smartphone, beliebiger Browser | Öffnet Link/QR-Code, hört Live-Audio über Kopfhörer/Lautsprecher |

---

## 4. Technische Architektur

### Warum HLS statt WebRTC?
- **Stabilität > Latenz**: HLS toleriert Netzwerk-Aussetzer sehr gut (Segmente werden einfach nachgeladen), WebRTC-Verbindungen brechen bei Netzwechsel (z.B. Funkloch) eher komplett ab und müssen neu aufgebaut werden.
- **Kein Extra-Setup nötig**: Safari auf iPhone spielt HLS-Streams **nativ** über das `<audio>`-Tag ab, ganz ohne JavaScript-Library.
- **Skaliert einfach**: HLS-Dateien können über simples HTTP/CDN an beliebig viele Zuhörer verteilt werden – kein Server-seitiges "pro Zuhörer eine Verbindung halten" wie bei WebRTC.
- Kompromiss: Latenz liegt typischerweise bei 5-15 Sekunden (für "Hauptsache stabil" völlig ausreichend, da kein Rückkanal nötig ist).

### Ablauf

```
[Guide iPhone/Safari]
   │  getUserMedia() → Mikrofon-Zugriff
   │  MediaRecorder API → Audio-Chunks (WebM/Opus, alle 2-4 Sek.)
   ▼
[Upload via WebSocket oder HTTP POST]
   ▼
[Backend-Server]
   │  Empfängt Chunks
   │  ffmpeg: transkodiert Chunks laufend in HLS-Segmente (.ts / .m3u8)
   │  Aktualisiert Live-Playlist kontinuierlich
   ▼
[Teilnehmer-Browser via eigenes Mobilfunknetz]
   │  Öffnet Link: https://tour.app/listen/{tourId}
   │  <audio> Tag lädt .m3u8 Playlist
   │  Safari: natives HLS / Android Chrome: hls.js
   ▼
[Ausgabe: Ohrhörer / Bluetooth-Kopfhörer / Lautsprecher]
   (Standard-Betriebssystem-Verhalten, keine App-Logik nötig)
```

### Tech-Stack (Vorschlag für Claude Code Umsetzung)

| Komponente | Technologie |
|---|---|
| Guide-Frontend | Vanilla JS oder React, `getUserMedia`, `MediaRecorder API` |
| Teilnehmer-Frontend | Einfaches HTML + `<audio>` Tag + hls.js (für Android/Chrome) |
| Backend | Node.js (Express oder Fastify) |
| Audio-Transcoding | `ffmpeg` (läuft serverseitig, wandelt eingehende Chunks in HLS-Segmente um) |
| Übertragung Guide→Server | WebSocket (niedrigerer Overhead als wiederholte HTTP-POSTs) |
| Session-Management | In-Memory oder Redis: `tourId` → aktiver Stream-Status |
| Hosting | VPS mit öffentlicher Domain + HTTPS (z.B. Railway, Render, Fly.io, Hetzner) – **HTTPS ist Pflicht**, da `getUserMedia` nur über HTTPS funktioniert |
| Link/QR-Code | Serverseitig generierter Zufalls-Code pro Tour, z.B. `tour.app/listen/ab3f9k` |

---

## 5. Funktionale Anforderungen

### Guide-Seite
- [ ] Button "Tour starten" → fragt Mikrofonzugriff an
- [ ] Erzeugt automatisch einen eindeutigen Tour-Code/Link + QR-Code zum Teilen
- [ ] Visuelles Feedback: "Live" Status, Mikrofon-Pegelanzeige (damit Guide sieht, dass es funktioniert)
- [ ] Button "Tour beenden"
- [ ] Funktioniert im Hintergrund weiter, wenn Bildschirm gesperrt wird oder App gewechselt wird (siehe Risiken, Punkt 7)

### Teilnehmer-Seite
- [ ] Öffnet Link/QR-Code → automatischer Play (oder Play-Button, da iOS Autoplay-Restriktionen hat)
- [ ] Zeigt Status: "Verbinde...", "Live", "Guide hat Tour beendet"
- [ ] Automatischer Reconnect bei kurzzeitigem Verbindungsabbruch
- [ ] Funktioniert bei gesperrtem Bildschirm mit Bluetooth-Kopfhörern weiter (siehe Risiken, Punkt 7)

---

## 6. Nicht-funktionale Anforderungen

- **Stabilität**: Priorität über Latenz. Ziel: Wiedergabe soll auch bei kurzen Funklöchern (wenige Sekunden) nicht komplett abbrechen, sondern automatisch weiterlaufen/nachladen.
- **Kein Login**: Teilnehmer-Zugang nur über Link/Code, keine Registrierung.
- **Mobilfunk-Robustheit**: Muss über normales 4G/5G funktionieren, nicht nur WLAN.
- **Bandbreite**: Opus-Audio bei niedriger Bitrate (~32-64 kbps) reicht für Sprache völlig aus und schont das Datenvolumen der Teilnehmer.

---

## 7. Wichtige Risiken / offene technische Herausforderungen

Diese Punkte sollten früh in der Claude-Code-Session geklärt werden, da sie die Architektur beeinflussen:

1. **iOS Safari Background-Audio**: Wenn ein Teilnehmer das Handy sperrt oder die Safari-App in den Hintergrund schickt, kann die Wiedergabe pausieren. Für ein zuverlässiges Verhalten (Bildschirm aus, Handy in der Tasche, Bluetooth-Kopfhörer) ist wahrscheinlich nötig:
   - Nutzung der **Media Session API**, damit iOS den Tab als aktive Audioquelle erkennt
   - Empfehlung: Teilnehmer fügen die Seite über "Zum Home-Bildschirm hinzufügen" hinzu (PWA-artig) – das erhöht die Zuverlässigkeit von Hintergrund-Audio auf iOS deutlich, da Safari die Seite dann nicht so leicht aus dem Speicher wirft.
   - Das sollte im Onboarding-Screen kurz erklärt werden ("Für beste Ergebnisse: Zum Home-Bildschirm hinzufügen").

2. **iOS Autoplay-Restriktion**: Audio kann nicht automatisch ohne Nutzerinteraktion starten. Teilnehmer müssen einmal auf "Play" tippen.

3. **Guide-seitiges Hintergrund-Recording**: Ähnliches Problem wie Punkt 1, aber für die Guide-Seite – falls sie das Handy z.B. kurz in die Tasche steckt, während sie ein Mikrofon-Ansteckmikro nutzt. Muss getestet werden, ob `MediaRecorder` zuverlässig weiterläuft.

4. **Latenz-Drift bei langer Tour**: Bei mehrstündigen Live-Streams kann sich die Verzögerung zwischen Guide und Teilnehmern aufsummieren. Sollte im Hinterkopf behalten werden, ist aber bei "Latenz nicht kritisch" kein Blocker.

5. **Serverkosten bei größeren Gruppen**: ffmpeg-Transcoding + HLS-Verteilung braucht einen laufenden Server (kein reines Static-Hosting). Für den erwarteten Maßstab (einzelne Touren, bis ~30 Zuhörer) reicht ein kleiner/günstiger VPS.

---

## 8. Erfolgsmessung (MVP)

- Guide kann eine Tour starten und mindestens 30 Minuten am Stück stabil senden
- Mindestens 10 gleichzeitige Teilnehmer können ohne Aussetzer über eigenes Mobilfunknetz zuhören
- Verbindung übersteht kurze Funklöcher (Tunnel, dichte Bebauung) ohne kompletten Abbruch
- Kein App-Install nötig, Teilnehmer sind in unter 10 Sekunden "live dabei"

---

## 9. Spätere Erweiterungen (Out of Scope für MVP, aber gemerkt)

- Aufnahmefunktion zum Nachhören
- Mehrsprachige Kanäle
- Teilnehmerzähler für die Guide-Ansicht
- Chat/Fragen-Funktion von Teilnehmern an Guide
- Mehrere gleichzeitige aktive Touren (Multi-Tenant)

---

## 10. Offene Fragen für die Umsetzung mit Claude Code

- Soll der Server selbst gehostet werden (z.B. Hetzner VPS) oder auf einer Plattform wie Railway/Render/Fly.io?
- Braucht die Guide-Seite eine Möglichkeit, den Tour-Code manuell zu vergeben (z.B. "TIFLIS-TOUR"), oder reicht ein zufällig generierter Code?
- Soll es eine einfache Analytics-Anzeige geben ("X Personen hören gerade zu")?

---

## 11. Setup-Checkliste vor Projektstart

Bevor Claude Code loslegt, sollten folgende Punkte geklärt bzw. vorbereitet sein:

- [ ] **Hosting-Entscheidung getroffen**: Für den MVP empfohlen: **Railway** oder **Render** – beide unterstützen Docker (nötig wegen ffmpeg), geben automatisch eine HTTPS-Subdomain (z.B. `anasage.up.railway.app`), das reicht fürs Testen völlig aus. Ein eigener Domainname (z.B. `anasage.app`) ist nicht nötig für den Start, kann später ergänzt werden.
- [ ] **HTTPS ist Pflicht**: `getUserMedia` (Mikrofonzugriff) funktioniert im Browser nur über HTTPS – bei Railway/Render automatisch gegeben, bei lokalem Testen braucht es `localhost` (das zählt als sicherer Kontext) oder ein Tool wie `ngrok` für Tests auf dem echten iPhone.
- [ ] **ffmpeg lokal installiert** für Entwicklung/Testen in deiner Ubuntu-VM (`sudo apt install ffmpeg`)
- [ ] **Node.js Projekt-Grundgerüst**: Claude Code kann das selbst aufsetzen, aber gut zu wissen: Struktur wird vermutlich `/server` (Node/Express/ffmpeg) + `/public` (Guide- und Teilnehmer-HTML/JS) sein
- [ ] **Testplan vor echtem Feldtest**: Erst mit zwei Browser-Tabs auf demselben Rechner testen (Guide-Seite + Teilnehmer-Seite), dann mit zwei echten Handys im selben WLAN, erst danach draußen über echtes Mobilfunknetz
- [ ] **Projektname "Anasage"** ist im Dokument hinterlegt – falls du einen Domainnamen später kaufen willst, lohnt sich ein früher Check auf Verfügbarkeit

**Empfohlener erster Schritt in Claude Code**: Dieses PRD als Kontext geben und explizit nach einem MVP-Aufbau in kleinen, testbaren Schritten fragen (z.B. zuerst: Guide-Seite mit Mikrofon-Aufnahme lokal testen, bevor der Server/ffmpeg-Teil gebaut wird) – nicht alles auf einmal generieren lassen.
