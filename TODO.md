# Anasage – TODO

_Letzte Aktualisierung: 2026-07-13_

---

## 🔴 Morgen als erstes: Lokal testen

```bash
# Terminal 1
cd ~/Documents/claude\ code/Anasage/server
node index.js

# Terminal 2
cd ~/Documents/claude\ code/Anasage/client
npm run dev

# Browser: http://localhost:5173
```

**Test-Ablauf:**
1. Tab 1: `/` → "Tour starten" → Mikrofon erlauben
2. Tab 2: Link oder Code eingeben → "Audio abspielen"
3. Sprechen → Ton kommt nach ~5-10s im zweiten Tab an
4. "Tour beenden" → zweiter Tab zeigt "Tour beendet"

---

## 🔴 Priorität 1 – Ohne das geht nichts

- [ ] **Lokaler End-to-End-Test** (2 Browser-Tabs, gleicher Rechner)
  - Voraussetzung: `ffmpeg -version` muss funktionieren
  - Falls ffmpeg fehlt: `sudo apt install ffmpeg` dann Terminal neu starten
- [ ] **Bugs aus dem Test fixen** (unbekannt bis zum Test)

---

## 🟡 Priorität 2 – Kleine aber wichtige Verbesserungen

- [x] **WS-Reconnect Guide-Seite** ✅ 2026-07-13 — Auto-Reconnect mit Backoff, Recorder-Restart nach Grace Period
- [x] **iPhone-Guide-Support** ✅ 2026-07-13 — Safari mp4-Fallback, Wake Lock, AudioContext-Resume, WS-Heartbeat, Stop-Button Listener
- [ ] **Guide-Seite lädt mit `/guide/:id` direkt** — wenn man die URL direkt aufruft ohne vorher Tour zu erstellen, sollte es sauber zur Startseite routen
- [ ] **ffmpeg-Fehler anzeigen** — wenn ffmpeg nicht installiert ist, gibt es keinen klaren Fehler im Browser, nur Server-Log

---

## 🟢 Priorität 3 – Deployment (für echten iPhone-Test)

- [ ] **GitHub-Repo erstellen** und Code pushen
  ```bash
  gh repo create anasage --public
  git remote add origin <url>
  git push -u origin master
  ```
- [ ] **Railway-Account** (railway.app) — kostenloser Tier reicht für Tests
- [ ] **Neues Projekt aus GitHub** in Railway deployen
- [ ] **Dockerfile** wird automatisch erkannt → ffmpeg + Build läuft durch
- [ ] **HTTPS-URL** (z.B. `anasage.up.railway.app`) mit echtem iPhone testen
  - getUserMedia braucht zwingend HTTPS
- [ ] **QR-Code** mit Handy scannen, Audio über 4G testen

---

## 🔵 Nice-to-have (nicht für MVP)

- [ ] Guide-Seite: manuellen Tour-Code vergeben können (z.B. "TIFLIS")
- [ ] Aufnahmefunktion zum Nachhören
- [ ] Custom Domain (anasage.app)
- [ ] Mehrere gleichzeitige Touren
- [ ] Chat / Fragen-Funktion

---

## Projektstand heute (2026-07-09)

| Komponente | Status |
|-----------|--------|
| Server (Express + WS + ffmpeg HLS) | ✅ fertig |
| Guide-Seite (Mic → Stream → QR) | ✅ fertig |
| Listener-Seite (HLS + hls.js) | ✅ fertig |
| Home-Seite | ✅ fertig |
| iOS Media Session API | ✅ implementiert |
| Listener-Zähler Live | ✅ fertig |
| Waveform-Animation | ✅ fertig |
| Docker + Railway-Config | ✅ fertig |
| Lokaler Test | ❌ noch nicht |
| Deployment | ❌ noch nicht |
| iPhone-Test über Mobilfunk | ❌ noch nicht |
