# Anasage – Entwicklungsplan

## Status: MVP Scaffold fertig ✓

---

## Was ist FERTIG ✓

| Was | Details |
|-----|---------|
| Projektstruktur | server/ + client/, git init, .gitignore |
| CLAUDE.md | Projektkontext für Claude |
| .claude/rules.md | Claude-Verhaltensregeln |
| memory/CHANGELOG.md | Entwicklungs-Log |
| **Server** | Node.js + Express + WebSocket + ffmpeg → HLS |
| Sessions | In-Memory tourId-Verwaltung |
| Guide-Seite | Mikrofon → MediaRecorder → WebSocket → Server |
| Guide-Seite | QR-Code, Level-Meter, Live-Status, Tour beenden |
| Listener-Seite | hls.js + Safari native HLS Fallback |
| Listener-Seite | Reconnect, Status-Anzeige, iOS-Tipps |
| Home-Seite | Tour starten / Tour-Code eingeben |
| iOS | Media Session API implementiert |
| iOS | "Zum Home-Bildschirm" Hinweis |
| UI | Dark Theme, Tailwind CSS, mobilfreundlich |
| Docker | Dockerfile mit ffmpeg (für Railway/Render) |
| Deploy | railway.json Konfiguration |
| Build | `npm run build` erfolgreich ✓ |
| Server-Start | `node index.js` startet sauber ✓ |

---

## Was noch FEHLT / TODO

### 🔴 Priorität 1 – Für erstes lokales Testen nötig

- [ ] **ffmpeg installieren** (User macht gerade: `sudo apt install ffmpeg`)
- [ ] **Lokaler End-to-End-Test** — zwei Browser-Tabs:
  - Tab 1: `localhost:5173` → Tour starten → Mikrofon erlauben
  - Tab 2: `localhost:5173/listen/<code>` → Audio hören
  - Ziel: Audio kommt an, kein Crash
- [ ] **Bugs aus dem Test fixen** — wird sich zeigen

### 🟡 Priorität 2 – Kleine Verbesserungen

- [ ] **Listener-Zähler auf Guide-Seite** — "X Personen hören zu" (WS-Broadcast vom Server)
- [ ] **Waveform-Animation** — ListenerPage hat statische Balken, echte CSS-Animation nötig
- [ ] **WS-Reconnect auf Guide-Seite** — Falls Verbindung kurz abbricht, neu verbinden ohne Tour zu beenden
- [ ] **Error-Handling verbessern** — z.B. wenn ffmpeg nicht installiert ist, klare Fehlermeldung statt Crash

### 🟢 Priorität 3 – Deployment

- [ ] **Railway-Account** anlegen (kostenlos möglich)
- [ ] **GitHub-Repo erstellen** + Code pushen
- [ ] **Railway: Neues Projekt aus GitHub-Repo** deployen
- [ ] **HTTPS-URL** testen mit echtem iPhone (getUserMedia braucht HTTPS)
- [ ] **QR-Code** mit echtem Handy scannen und Audio testen

### 🔵 Nice-to-have (Out of Scope MVP, aber gemerkt)

- [ ] Aufnahmefunktion (Nachhören)
- [ ] Teilnehmerzähler in Echtzeit
- [ ] Custom Domain (z.B. anasage.app)
- [ ] Mehrere gleichzeitige Touren (Multi-Tenant)
- [ ] Chat/Fragen-Funktion

---

## Sofort-Aktionen (wenn ffmpeg fertig installiert)

```bash
# Terminal neu starten, dann:

# Fenster 1 – Server starten:
cd ~/Documents/claude\ code/Anasage/server
node index.js

# Fenster 2 – Client starten:
cd ~/Documents/claude\ code/Anasage/client
npm run dev

# Browser:
# http://localhost:5173  → Tour starten
# QR-Code scannen oder URL kopieren → Listener-Tab öffnen
```

---

## Architektur-Überblick (Kurzform)

```
Guide-Browser
  └─ getUserMedia → MediaRecorder (WebM/Opus, 2s chunks)
      └─ WebSocket → Server
          └─ ffmpeg: WebM → HLS (.m3u8 + .ts Segmente)
              └─ HTTP → Listener-Browser
                  └─ hls.js / Safari native → <audio>
```

---

*Letzte Aktualisierung: 2026-07-09*
