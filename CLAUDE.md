# Anasage – CLAUDE.md

## Project
Live-Tour-Audio-Streaming webapp. Guide broadcasts mic via browser; listeners hear via HLS stream. No app install. Name: **Anasage**.

## Stack
- **Backend**: Node.js + Express + WebSocket (`ws`)
- **Audio transcoding**: ffmpeg (HLS segments from WebM/Opus chunks)
- **Frontend**: React (Vite) – Guide page + Listener page
- **Session mgmt**: In-memory (tourId → stream state)
- **Transport**: WebSocket (Guide→Server audio chunks), HTTP (HLS segments→Listeners)

## Structure
```
/
├── server/          # Node.js backend
│   ├── index.js     # Express + WebSocket server
│   ├── hls/         # Generated HLS segments (runtime, gitignored)
│   └── sessions.js  # Tour session management
├── client/          # React frontend (Vite)
│   ├── src/
│   │   ├── pages/GuideView.jsx    # Guide: mic → stream
│   │   ├── pages/ListenerView.jsx # Listener: HLS playback
│   │   └── App.jsx
│   └── vite.config.js
├── CLAUDE.md
├── .claude/rules.md
└── memory/CHANGELOG.md
```

## Key Decisions
- HLS over WebRTC: stability > latency (5-15s lag acceptable)
- No login: tourId = access token
- Opus ~48kbps: good for speech, low data
- Safari: native HLS via `<audio>` tag; Android/Chrome: hls.js

## iOS Constraints
- Autoplay blocked → listener needs one tap to start
- Background audio: use Media Session API + prompt "Add to Home Screen"
- Guide background recording: test MediaRecorder persistence

## Dev Commands
```bash
# Install
npm install           # in /server and /client

# Dev
npm run dev           # client (Vite, port 5173)
node index.js         # server (port 3000)

# Prereq: ffmpeg must be installed
# sudo apt install ffmpeg
```

## Commit Rules
- Commit every 15 minutes minimum
- Format: `feat|fix|chore|refactor: short description`
- All working partial state commits OK

## Style
- Caveman mode active (terse, no fluff)
- No unnecessary abstractions
- No comments unless WHY is non-obvious
