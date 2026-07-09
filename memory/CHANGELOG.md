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
<!-- New entries appended below -->
