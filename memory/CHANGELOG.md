# Anasage – Development Changelog

## Format
Each entry: `[YYYY-MM-DD HH:MM] ACTION: details`

---

## 2026-07-09 19:40 – PROJECT INIT

**Session started by Claude (user sleeping)**

### Setup completed
- [19:40] READ: PRD-Live-Tour-Audio-Streaming.md — full spec understood
- [19:40] INIT: git repository initialized
- [19:40] CREATE: CLAUDE.md — project context doc
- [19:40] CREATE: .claude/rules.md — Claude behavior rules
- [19:40] CREATE: memory/CHANGELOG.md — this file

### Key decisions made (autonomous)
- Stack: Node.js + Express + ws + ffmpeg backend; React + Vite frontend
- Routing: React Router — `/` = home, `/guide` = guide view, `/listen/:tourId` = listener
- Styling: Tailwind CSS — looks good, fast to write
- HLS output dir: `server/hls/<tourId>/` — cleaned up on session end
- WebSocket protocol: binary audio chunks with JSON control messages
- tourId: 6-char alphanumeric random, e.g. `ab3f9k`

### Blockers
- ffmpeg not installed — needs `sudo apt install ffmpeg` (user must run or grant terminal auth)

### Next steps
- Build server: Express + WS + ffmpeg HLS pipeline
- Build client: Guide page, Listener page, Home page
- Wire up together
- Test locally

---
---

## 2026-07-09 20:15 – FULL SCAFFOLD BUILT & TESTED

### Files created
- `server/index.js` — Express + WS + ffmpeg HLS pipeline
- `server/sessions.js` — In-memory tour session management
- `client/src/App.jsx` — React Router setup (/, /guide/:id, /listen/:id)
- `client/src/pages/HomePage.jsx` — Landing: start tour / join by code
- `client/src/pages/GuidePage.jsx` — Guide: mic → WS → server, QR code, level meter
- `client/src/pages/ListenerPage.jsx` — Listener: hls.js player, iOS tips
- `Dockerfile` — Alpine + ffmpeg + build + serve
- `railway.json` — Railway deployment config
- `.gitignore`

### Verified
- `npm run build` in client: success (56 modules, 0 errors)
- `node server/index.js`: starts clean on port 3000

### Pending
- ffmpeg not installed locally → need `sudo apt install ffmpeg` for full test
- End-to-end test: Guide page mic → server → HLS → Listener

---

## 2026-07-09 21:00 – BUG FIXES + DESIGN POLISH

### Bugs fixed
- `GuidePage`: stale closure in `ws.onclose` → jetzt `statusRef` (never stale)
- `ListenerPage`: stale closure in HLS `MANIFEST_PARSED` callback → jetzt `userInteractedRef`
- `ListenerPage`: `playing` state war binär (clicked/not) → jetzt `audioState: idle|loading|playing`
  - Spinner verschwindet wenn Audio wirklich spielt (`onPlay` event)
  - `onWaiting` event → zurück zu loading während Buffern
- `ListenerPage`: `Math.random()` in Waveform bei jedem Render → stabile Höhen als Modul-Konstante

### Features added
- Guide-Seite: Listener-Zähler in Echtzeit (Server broadcastet bei connect/disconnect)
- Waveform-Animation: echte CSS keyframe `waveBar` statt statische Pulse

### Design improvements
- Level-Meter: Gradient-Farbe grün→gelb→rot
- Level-Meter: Prozentzahl färbt sich mit
- Copy-Button: Checkmark-Icon nach Kopieren
- "Tour beenden"-Bestätigung mit grünem Checkmark
- Warte-State auf Listener-Seite: schöne Icon + Text Darstellung

---

## 2026-07-09 21:15 – SESSION ENDE

- [21:15] CREATE: TODO.md — priorisierte Todo-Liste für morgen
- Session committed, alles sauber. Morgen: erst ffmpeg prüfen, dann lokaler Test.

<!-- New entries appended below -->
