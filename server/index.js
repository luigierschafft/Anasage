const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const { createSession, getSession, updateSession, deleteSession } = require('./sessions');

const app = express();
const PORT = process.env.PORT || 3000;
const HLS_DIR = path.join(__dirname, 'hls');

app.use(cors());
app.use(express.json());

// Serve built React client in production
const PUBLIC_DIR = path.join(__dirname, 'public');
if (fs.existsSync(PUBLIC_DIR)) {
  app.use(express.static(PUBLIC_DIR));
}

// Serve HLS segments
app.use('/hls', express.static(HLS_DIR, {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.m3u8')) {
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'no-cache, no-store');
    } else if (filePath.endsWith('.ts')) {
      res.setHeader('Content-Type', 'video/mp2t');
      res.setHeader('Cache-Control', 'no-cache, no-store');
    }
  }
}));

// Health check
app.get('/api/health', (req, res) => res.json({ ok: true }));

// Current active tour (for /tour listener page)
app.get('/api/current-tour', (req, res) => {
  res.json({ tourId: currentTourId });
});

// REST: Create tour session
app.post('/api/tours', (req, res) => {
  const session = createSession();
  res.json({ tourId: session.tourId });
});

// REST: Get tour status
app.get('/api/tours/:tourId', (req, res) => {
  const session = getSession(req.params.tourId);
  if (!session) return res.status(404).json({ error: 'Tour not found' });
  res.json({
    tourId: session.tourId,
    active: session.active,
    listenerCount: session.listenerCount,
  });
});

// REST: End tour
app.delete('/api/tours/:tourId', (req, res) => {
  const session = getSession(req.params.tourId);
  if (!session) return res.status(404).json({ error: 'Tour not found' });
  cleanupSession(req.params.tourId);
  res.json({ ok: true });
});

const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Track guide connections: tourId → ws
const guideConnections = new Map();
// Track listener connections: tourId → Set<ws>
const listenerConnections = new Map();
// Listeners with no active tour yet (waiting for guide)
const waitingListeners = new Set();
// Pending cleanup timers: tourId → timer (10s grace period on guide disconnect)
const cleanupTimers = new Map();
// Currently active tour (single-tour model)
let currentTourId = null;

wss.on('connection', (ws, req) => {
  let role = null;
  let tourId = null;

  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (data, isBinary) => {
    if (!isBinary) {
      // JSON control message
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'guide-connect') {
          role = 'guide';
          tourId = msg.tourId;
          const format = msg.format === 'mp4' ? 'mp4' : 'webm';
          const session = getSession(tourId);
          if (!session) {
            ws.send(JSON.stringify({ type: 'error', message: 'Tour not found' }));
            ws.close();
            return;
          }
          guideConnections.set(tourId, ws);
          currentTourId = tourId;
          // resume=true → same MediaRecorder keeps sending (no new container header)
          let needsRecorderRestart = false;
          if (cleanupTimers.has(tourId)) {
            clearTimeout(cleanupTimers.get(tourId));
            cleanupTimers.delete(tourId);
            if (msg.resume) {
              console.log(`[GUIDE] Reconnected within grace period: ${tourId}`);
            } else {
              // Fresh recorder → new container header → old ffmpeg can't parse it
              stopFfmpeg(tourId);
              startHLSPipeline(tourId, format);
              console.log(`[GUIDE] Reconnected with fresh recorder: ${tourId} — ffmpeg restarted`);
            }
          } else {
            startHLSPipeline(tourId, format);
            // Recorder is mid-stream but ffmpeg is fresh → client must restart recorder
            needsRecorderRestart = !!msg.resume;
          }
          updateSession(tourId, { active: true });
          ws.send(JSON.stringify({ type: 'guide-ready', restart: needsRecorderRestart }));
          // Notify already-connected listeners and move them to this tour
          for (const listenerWs of waitingListeners) {
            if (listenerWs.readyState === WebSocket.OPEN) {
              listenerWs.send(JSON.stringify({ type: 'tour-live', tourId }));
              if (!listenerConnections.has(tourId)) {
                listenerConnections.set(tourId, new Set());
              }
              listenerConnections.get(tourId).add(listenerWs);
            }
          }
          waitingListeners.clear();
          const count = (listenerConnections.get(tourId) || new Set()).size;
          if (count > 0) updateSession(tourId, { listenerCount: count });
          console.log(`[GUIDE] Connected: ${tourId}`);
        } else if (msg.type === 'listener-connect') {
          role = 'listener';
          // Support fixed /tour URL — no tourId from client
          const tid = msg.tourId || currentTourId;
          if (!tid) {
            // No active tour — put in waiting pool
            waitingListeners.add(ws);
            ws.send(JSON.stringify({ type: 'listener-ready', active: false, tourId: null }));
            console.log(`[LISTENER] Waiting (no active tour)`);
            return;
          }
          tourId = tid;
          const session = getSession(tourId);
          if (!session) {
            ws.send(JSON.stringify({ type: 'error', message: 'Tour not found' }));
            ws.close();
            return;
          }
          if (!listenerConnections.has(tourId)) {
            listenerConnections.set(tourId, new Set());
          }
          listenerConnections.get(tourId).add(ws);
          const count = listenerConnections.get(tourId).size;
          updateSession(tourId, { listenerCount: count });
          ws.send(JSON.stringify({ type: 'listener-ready', active: session.active, tourId }));
          const guideWs = guideConnections.get(tourId);
          if (guideWs?.readyState === WebSocket.OPEN) {
            guideWs.send(JSON.stringify({ type: 'listener-count', count }));
          }
          console.log(`[LISTENER] Connected: ${tourId} (${count} total)`);
        }
      } catch (e) {
        console.error('WS JSON parse error:', e.message);
      }
      return;
    }

    // Binary audio chunk from guide
    if (role === 'guide' && tourId) {
      const session = getSession(tourId);
      if (session?.ffmpegProcess?.stdin?.writable) {
        session.ffmpegProcess.stdin.write(data);
      }
    }
  });

  ws.on('close', () => {
    if (role === 'guide' && tourId) {
      guideConnections.delete(tourId);
      console.log(`[GUIDE] Disconnected: ${tourId} — waiting 10s before cleanup`);
      const timer = setTimeout(() => {
        cleanupTimers.delete(tourId);
        if (currentTourId === tourId) currentTourId = null;
        broadcastToListeners(tourId, JSON.stringify({ type: 'tour-ended' }));
        for (const listenerWs of waitingListeners) {
          if (listenerWs.readyState === WebSocket.OPEN) {
            listenerWs.send(JSON.stringify({ type: 'tour-ended' }));
          }
        }
        waitingListeners.clear();
        cleanupSession(tourId);
        console.log(`[GUIDE] Cleanup done: ${tourId}`);
      }, 10000);
      cleanupTimers.set(tourId, timer);
    } else if (role === 'listener') {
      waitingListeners.delete(ws);
      if (tourId) {
        const set = listenerConnections.get(tourId);
        if (set) {
          set.delete(ws);
          updateSession(tourId, { listenerCount: set.size });
          const guideWs = guideConnections.get(tourId);
          if (guideWs?.readyState === WebSocket.OPEN) {
            guideWs.send(JSON.stringify({ type: 'listener-count', count: set.size }));
          }
        }
      }
      console.log(`[LISTENER] Disconnected: ${tourId || 'waiting'}`);
    }
  });
});

// Keep idle listener sockets alive through proxies + detect dead connections
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

function startHLSPipeline(tourId, format = 'webm') {
  const outDir = path.join(HLS_DIR, tourId);
  fs.mkdirSync(outDir, { recursive: true });

  const playlistPath = path.join(outDir, 'stream.m3u8');

  // Write empty initial playlist so listeners don't 404.
  // Skip if it exists — append_list continues an existing playlist on ffmpeg restart.
  if (!fs.existsSync(playlistPath)) {
    fs.writeFileSync(playlistPath, '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:1\n');
  }

  // Default analyzeduration buffers up to 5s of input before any output — pure added latency.
  // probesize 8192 still covers the fMP4 init segment (ftyp+moov ≈ 1-2KB) for format detection.
  const lowLatencyInput = ['-fflags', 'nobuffer', '-analyzeduration', '0', '-probesize', '8192'];

  // mp4 (Safari fMP4): no -f flag, ffmpeg probes the init segment from the pipe
  const inputArgs = format === 'mp4'
    ? [...lowLatencyInput, '-i', 'pipe:0']
    : [...lowLatencyInput, '-f', 'webm', '-i', 'pipe:0'];

  const ffmpeg = spawn('ffmpeg', [
    ...inputArgs,
    '-flush_packets', '1',   // write each segment chunk immediately, don't batch
    '-c:a', 'aac',          // encode to AAC for HLS compatibility
    '-b:a', '48k',          // 48kbps — good for speech
    '-ar', '44100',         // sample rate
    '-ac', '1',             // mono (speech)
    '-f', 'hls',
    '-hls_time', '1',
    '-hls_list_size', '10',
    '-hls_flags', 'delete_segments+append_list+split_by_time',
    '-hls_segment_filename', path.join(outDir, 'seg%03d.ts'),
    playlistPath,
  ], { stdio: ['pipe', 'pipe', 'pipe'] });

  ffmpeg.stderr.on('data', (d) => {
    // suppress verbose ffmpeg output unless error
    const line = d.toString();
    if (/error|invalid|fail/i.test(line)) {
      console.error(`[FFMPEG ${tourId}]`, line.trim());
    }
  });

  ffmpeg.on('close', (code) => {
    console.log(`[FFMPEG ${tourId}] exited code=${code}`);
  });

  const session = getSession(tourId);
  if (session) {
    updateSession(tourId, { ffmpegProcess: ffmpeg });
  } else {
    ffmpeg.kill('SIGTERM');
  }
}

function stopFfmpeg(tourId) {
  const session = getSession(tourId);
  if (session?.ffmpegProcess) {
    try { session.ffmpegProcess.stdin.end(); } catch {}
    try { session.ffmpegProcess.kill('SIGTERM'); } catch {}
    updateSession(tourId, { ffmpegProcess: null });
  }
}

function cleanupSession(tourId) {
  stopFfmpeg(tourId);
  updateSession(tourId, { active: false });

  // Clean up HLS files after short delay
  setTimeout(() => {
    const outDir = path.join(HLS_DIR, tourId);
    fs.rm(outDir, { recursive: true, force: true }, () => {});
  }, 30000); // keep 30s so listeners can finish
}

function broadcastToListeners(tourId, message) {
  const set = listenerConnections.get(tourId);
  if (!set) return;
  for (const ws of set) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(message);
    }
  }
}

// Ensure HLS dir exists
fs.mkdirSync(HLS_DIR, { recursive: true });

// Catch-all: serve React app for client-side routes in production
if (fs.existsSync(PUBLIC_DIR)) {
  app.get('*', (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });
}

server.listen(PORT, () => {
  console.log(`Anasage server running on port ${PORT}`);
});
