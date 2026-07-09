const { randomBytes } = require('crypto');
const sessions = new Map();

function createSession() {
  const tourId = randomBytes(3).toString('hex'); // 6-char hex
  const session = {
    tourId,
    active: false,
    createdAt: Date.now(),
    listenerCount: 0,
    ffmpegProcess: null,
  };
  sessions.set(tourId, session);
  return session;
}

function getSession(tourId) {
  return sessions.get(tourId) || null;
}

function updateSession(tourId, patch) {
  const s = sessions.get(tourId);
  if (!s) return null;
  Object.assign(s, patch);
  return s;
}

function deleteSession(tourId) {
  const s = sessions.get(tourId);
  if (s?.ffmpegProcess) {
    try { s.ffmpegProcess.kill('SIGTERM'); } catch {}
  }
  sessions.delete(tourId);
}

function getAllSessions() {
  return [...sessions.values()];
}

module.exports = { createSession, getSession, updateSession, deleteSession, getAllSessions };
