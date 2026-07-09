# Claude Rules – Anasage Project

## Always
- Read `memory/CHANGELOG.md` at session start to understand current state
- Update `memory/CHANGELOG.md` after every meaningful change
- Commit every 15 minutes (git add + git commit with conventional commit msg)
- Use caveman mode (terse, no filler)
- Use superpowers skills when applicable

## Build Rules
- No premature abstractions
- No over-engineering
- Ship working code in small testable steps
- Test order: local browser tabs → two devices on WiFi → real mobile network

## iOS/Mobile Constraints
- Always handle autoplay restriction (require user tap)
- Always implement Media Session API on listener page
- Prompt "Add to Home Screen" on listener onboarding

## Audio Pipeline
- Guide: getUserMedia → MediaRecorder (WebM/Opus, 2-4s chunks) → WebSocket → Server
- Server: receive chunks → ffmpeg → HLS segments (.ts) → update .m3u8 playlist
- Listener: `<audio>` src=.m3u8 + hls.js fallback for non-Safari

## Security
- HTTPS required for getUserMedia (localhost counts in dev)
- tourId = random 6-char alphanumeric = access control
- No auth, no login, no user data stored

## No-Nos
- No recording/storage of audio
- No two-way audio
- No native apps
- No user accounts
- No multi-language channels (out of scope MVP)

## ffmpeg Note
Must be installed on server: `sudo apt install ffmpeg`
Not available in this dev env yet — user must run this command.
