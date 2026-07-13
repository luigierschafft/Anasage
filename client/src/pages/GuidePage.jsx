import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import QRCode from 'qrcode'

const WS_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`

// iOS Safari can't record webm — falls back to fragmented mp4 (AAC)
const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4;codecs=mp4a.40.2',
  'audio/mp4',
]
const MIME_TYPE = typeof MediaRecorder !== 'undefined'
  ? MIME_CANDIDATES.find(t => MediaRecorder.isTypeSupported(t)) || ''
  : ''
const STREAM_FORMAT = MIME_TYPE.includes('mp4') ? 'mp4' : 'webm'

export default function GuidePage() {
  const { tourId } = useParams()
  const navigate = useNavigate()

  const [status, setStatus] = useState('connecting')
  const [level, setLevel] = useState(0)
  const [listenerCount, setListenerCount] = useState(0)
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [copyMsg, setCopyMsg] = useState('')
  const [mics, setMics] = useState([])
  const [selectedMic, setSelectedMic] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const wsRef = useRef(null)
  const statusRef = useRef('connecting')
  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const analyserRef = useRef(null)
  const animFrameRef = useRef(null)
  const reconnectTimerRef = useRef(null)
  const audioCtxRef = useRef(null)
  const wakeLockRef = useRef(null)

  const listenUrl = `${location.origin}/tour`

  function setStatusSafe(s) {
    statusRef.current = s
    setStatus(s)
  }

  // Load available microphones
  useEffect(() => {
    async function loadMics() {
      try {
        // Brief permission request so browser reveals device labels
        const tmp = await navigator.mediaDevices.getUserMedia({ audio: true })
        tmp.getTracks().forEach(t => t.stop())
      } catch {}
      const devices = await navigator.mediaDevices.enumerateDevices()
      const inputs = devices.filter(d => d.kind === 'audioinput')
      setMics(inputs)
      if (inputs.length > 0) setSelectedMic(inputs[0].deviceId)
    }
    loadMics()
  }, [])

  // QR code
  useEffect(() => {
    QRCode.toDataURL(listenUrl, {
      width: 200, margin: 1,
      color: { dark: '#2a1f0e', light: '#f2ece0' }
    }).then(setQrDataUrl)
  }, [listenUrl])

  // WebSocket with auto-reconnect (iPhone: screen lock / app switch / wifi→lte kills the socket)
  useEffect(() => {
    let attempts = 0
    let disposed = false

    function connect() {
      const ws = new WebSocket(WS_URL)
      wsRef.current = ws
      ws.binaryType = 'arraybuffer'

      ws.onopen = () => {
        attempts = 0
        ws.send(JSON.stringify({
          type: 'guide-connect',
          tourId,
          format: STREAM_FORMAT,
          resume: mediaRecorderRef.current?.state === 'recording',
        }))
      }
      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data)
          if (msg.type === 'guide-ready') {
            // Server started a fresh ffmpeg — current recorder's stream has no header for it
            if (msg.restart && streamRef.current && mediaRecorderRef.current?.state === 'recording') {
              mediaRecorderRef.current.ondataavailable = null
              try { mediaRecorderRef.current.stop() } catch {}
              startRecorder(streamRef.current)
            }
            setStatusSafe(mediaRecorderRef.current?.state === 'recording' ? 'live' : 'ready')
          }
          if (msg.type === 'listener-count') setListenerCount(msg.count)
          if (msg.type === 'error') setStatusSafe('error')
        } catch {}
      }
      ws.onclose = () => {
        if (disposed || statusRef.current === 'ended') return
        setStatusSafe(mediaRecorderRef.current?.state === 'recording' ? 'reconnecting' : 'connecting')
        const delay = Math.min(500 * 2 ** attempts, 5000)
        attempts++
        reconnectTimerRef.current = setTimeout(connect, delay)
      }
    }

    connect()
    return () => {
      disposed = true
      clearTimeout(reconnectTimerRef.current)
      wsRef.current?.close()
    }
  }, [tourId])

  // Wake lock is auto-released when the page is hidden — re-acquire on return
  useEffect(() => {
    function onVisible() {
      if (document.visibilityState === 'visible' && mediaRecorderRef.current?.state === 'recording') {
        requestWakeLock()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  const animateMeter = useCallback(() => {
    if (!analyserRef.current) return
    const data = new Uint8Array(analyserRef.current.fftSize)
    analyserRef.current.getByteTimeDomainData(data)
    let sum = 0
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128
      sum += v * v
    }
    setLevel(Math.min(100, Math.sqrt(sum / data.length) * 300))
    animFrameRef.current = requestAnimationFrame(animateMeter)
  }, [])

  function handleChunk(e) {
    if (e.data.size > 0 && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(e.data)
    }
  }

  function startRecorder(stream) {
    const recorder = new MediaRecorder(stream, MIME_TYPE ? { mimeType: MIME_TYPE } : undefined)
    recorder.ondataavailable = handleChunk
    recorder.start(500)
    mediaRecorderRef.current = recorder
  }

  async function requestWakeLock() {
    try {
      wakeLockRef.current = await navigator.wakeLock?.request('screen')
    } catch {}
  }

  async function startRecording() {
    setErrorMsg('')
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Mikrofon-Zugriff nicht verfügbar. Bitte HTTPS verwenden.')
      }

      // iOS Safari ignores or rejects deviceId={exact:...} — try without if needed
      let stream
      const audioConstraints = { echoCancellation: true, noiseSuppression: true }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: selectedMic ? { ...audioConstraints, deviceId: { exact: selectedMic } } : audioConstraints
        })
      } catch {
        // Retry without deviceId (common iOS failure)
        stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints })
      }
      streamRef.current = stream

      const ctx = new AudioContext()
      audioCtxRef.current = ctx
      // iOS sometimes creates it suspended even inside a user gesture → meter stuck at 0
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      ctx.createMediaStreamSource(stream).connect(analyser)
      analyserRef.current = analyser
      animateMeter()

      startRecorder(stream)
      setStatusSafe('live')
      requestWakeLock()

      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({ title: 'Anasage – Live Tour', artist: 'Guide streaming' })
        navigator.mediaSession.playbackState = 'playing'
      }
    } catch (err) {
      console.error('Mic error:', err)
      const msg = err?.name === 'NotAllowedError'
        ? 'Mikrofon-Zugriff verweigert. Bitte in Safari-Einstellungen erlauben.'
        : err?.name === 'NotFoundError'
        ? 'Kein Mikrofon gefunden.'
        : err?.message || `${err?.name || 'Fehler'}: Mikrofon konnte nicht gestartet werden.`
      setErrorMsg(msg)
      setStatusSafe('error')
    }
  }

  function stopRecording() {
    cancelAnimationFrame(animFrameRef.current)
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.ondataavailable = null
      try { mediaRecorderRef.current.stop() } catch {}
    }
    streamRef.current?.getTracks().forEach(t => t.stop())
    audioCtxRef.current?.close().catch(() => {})
    audioCtxRef.current = null
    wakeLockRef.current?.release().catch(() => {})
    wakeLockRef.current = null
    setStatusSafe('ended')
    wsRef.current?.close()
    fetch(`/api/tours/${tourId}`, { method: 'DELETE' }).catch(() => {})
  }

  function copyLink() {
    navigator.clipboard.writeText(listenUrl).then(() => {
      setCopyMsg('Copied!')
      setTimeout(() => setCopyMsg(''), 2000)
    })
  }

  if (status === 'ended') {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6" style={{ background: 'var(--bg)' }}>
        <div className="text-center max-w-xs w-full">
          <div
            className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-5"
            style={{ background: 'var(--surface2)', border: '1.5px solid var(--border)' }}
          >
            <svg className="w-6 h-6" style={{ color: 'var(--text-mid)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold mb-2" style={{ color: 'var(--text)' }}>Tour ended</h2>
          <p className="text-sm mb-8" style={{ color: 'var(--text-low)' }}>All listeners have been notified.</p>
          <button
            onClick={() => navigate('/')}
            className="w-full py-4 rounded-2xl font-semibold transition-all duration-150 active:scale-[0.97]"
            style={{ background: 'var(--btn-bg)', color: 'var(--btn-text)' }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--btn-hover)'}
            onMouseLeave={e => e.currentTarget.style.background = 'var(--btn-bg)'}
          >
            Back to home
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-10" style={{ background: 'var(--bg)' }}>

      {/* Header */}
      <div className="w-full max-w-md mb-6 flex items-center justify-between">
        <span className="text-xl font-bold" style={{ color: 'var(--text)' }}>Anasage</span>
        <span
          className="font-mono text-xs px-3 py-1.5 rounded-lg"
          style={{ background: 'var(--surface2)', color: 'var(--text-mid)', border: '1px solid var(--border)' }}
        >
          {tourId}
        </span>
      </div>

      {/* Card */}
      <div
        className="w-full max-w-md rounded-3xl p-6 space-y-5 shadow-sm"
        style={{ background: 'var(--surface)', border: '1.5px solid var(--border)' }}
      >

        {/* Status row */}
        <div className="flex items-center justify-between">
          <StatusBadge status={status} />
          {status === 'live' && (
            <div
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full"
              style={{ background: 'var(--surface2)', color: 'var(--text-mid)', border: '1px solid var(--border)' }}
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <span>{listenerCount} listening</span>
            </div>
          )}
        </div>

        {/* Mic selector — shown until live */}
        {status !== 'live' && mics.length > 0 && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium" style={{ color: 'var(--text-low)' }}>Microphone</label>
            <div className="relative">
              <select
                value={selectedMic}
                onChange={e => setSelectedMic(e.target.value)}
                className="w-full appearance-none px-4 py-3 pr-10 rounded-xl text-sm font-medium outline-none transition-all"
                style={{
                  background: 'var(--surface2)',
                  color: 'var(--text)',
                  border: '1.5px solid var(--border)',
                }}
              >
                {mics.map(mic => (
                  <option key={mic.deviceId} value={mic.deviceId}>
                    {mic.label || `Microphone ${mic.deviceId.slice(0, 6)}`}
                  </option>
                ))}
              </select>
              <svg
                className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
                style={{ color: 'var(--text-low)' }}
                fill="none" stroke="currentColor" viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        )}

        {/* Level meter */}
        {(status === 'live' || status === 'reconnecting') && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs" style={{ color: 'var(--text-dim)' }}>
              <span>Mic level</span>
              <span>{Math.round(level)}%</span>
            </div>
            <div
              className="h-2 rounded-full overflow-hidden"
              style={{ background: 'var(--surface2)', border: '1px solid var(--border)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${level}%`,
                  background: level > 80
                    ? '#c0392b'
                    : level > 50
                    ? '#b7791f'
                    : 'var(--text-mid)'
                }}
              />
            </div>
          </div>
        )}

        {/* Error message */}
        {status === 'error' && errorMsg && (
          <div className="rounded-xl px-4 py-3 text-sm" style={{ background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' }}>
            {errorMsg}
          </div>
        )}

        {/* Main button */}
        <button
          onClick={(status === 'live' || status === 'reconnecting') ? stopRecording : startRecording}
          disabled={status === 'connecting'}
          className="w-full py-4 rounded-2xl font-semibold text-base transition-all duration-150 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed"
          style={(status === 'live' || status === 'reconnecting')
            ? { background: '#c0392b', color: '#fff' }
            : { background: 'var(--btn-bg)', color: 'var(--btn-text)' }
          }
        >
          {(status === 'live' || status === 'reconnecting')
            ? 'End Tour'
            : status === 'connecting'
            ? 'Connecting…'
            : 'Start Mic & Stream'}
        </button>

        {/* QR + share */}
        <div
          className="pt-5 space-y-4"
          style={{ borderTop: '1px solid var(--border)' }}
        >
          <p className="text-sm text-center" style={{ color: 'var(--text-low)' }}>
            Share with your group
          </p>
          <div className="flex gap-4 items-start">
            {qrDataUrl && (
              <img
                src={qrDataUrl}
                alt="QR Code"
                className="w-24 h-24 rounded-xl flex-shrink-0"
                style={{ border: '1.5px solid var(--border)' }}
              />
            )}
            <div className="flex-1 space-y-2">
              <div
                className="px-3 py-2.5 rounded-xl font-mono text-xs break-all"
                style={{ background: 'var(--surface2)', color: 'var(--text-mid)', border: '1px solid var(--border)' }}
              >
                {listenUrl}
              </div>
              <button
                onClick={copyLink}
                className="w-full py-2.5 rounded-xl text-sm font-medium transition-all duration-150 active:scale-[0.97]"
                style={{ background: 'var(--surface2)', color: 'var(--text)', border: '1px solid var(--border)' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--border)'}
                onMouseLeave={e => e.currentTarget.style.background = 'var(--surface2)'}
              >
                {copyMsg || 'Copy Link'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* iOS hint */}
      <div
        className="w-full max-w-md mt-4 rounded-2xl px-5 py-4"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-low)' }}>
          <span className="font-semibold">iPhone tip:</span> Keep Safari open for stable background streaming, or use an external mic.
        </p>
      </div>
    </div>
  )
}

function StatusBadge({ status }) {
  if (status === 'live') return (
    <div className="flex items-center gap-2">
      <span className="relative flex w-2.5 h-2.5">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-60" />
        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
      </span>
      <span className="text-sm font-semibold text-red-700">LIVE</span>
    </div>
  )
  if (status === 'ready') return (
    <div className="flex items-center gap-2">
      <span className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--text-dim)' }} />
      <span className="text-sm" style={{ color: 'var(--text-low)' }}>Ready</span>
    </div>
  )
  if (status === 'connecting') return (
    <div className="flex items-center gap-2">
      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
      <span className="text-sm text-amber-700">Connecting…</span>
    </div>
  )
  if (status === 'reconnecting') return (
    <div className="flex items-center gap-2">
      <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
      <span className="text-sm text-amber-700">Reconnecting…</span>
    </div>
  )
  return (
    <div className="flex items-center gap-2">
      <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
      <span className="text-sm text-red-700">Error – reload page</span>
    </div>
  )
}
