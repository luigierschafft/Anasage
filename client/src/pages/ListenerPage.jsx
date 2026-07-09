import { useState, useEffect, useRef, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Hls from 'hls.js'

const WS_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`

// Stable bar heights computed once — not on every render
const BAR_HEIGHTS = Array.from({ length: 22 }, (_, i) => {
  const center = Math.abs(i - 11) / 11
  return 15 + (1 - center * center) * 70 + Math.sin(i * 1.7) * 15
})
const BAR_DELAYS = Array.from({ length: 22 }, (_, i) => (i * 0.08) % 0.9)

export default function ListenerPage() {
  const { tourId } = useParams()
  const navigate = useNavigate()

  const [status, setStatus] = useState('connecting') // connecting | waiting | live | ended | error
  // audioState: idle | loading | playing
  const [audioState, setAudioState] = useState('idle')

  const audioRef = useRef(null)
  const hlsRef = useRef(null)
  const wsRef = useRef(null)
  const reconnectTimer = useRef(null)
  const userInteractedRef = useRef(false) // ref — no stale closure

  const hlsUrl = `/hls/${tourId}/stream.m3u8`

  function setupHls() {
    const audio = audioRef.current
    if (!audio) return

    if (Hls.isSupported()) {
      if (hlsRef.current) hlsRef.current.destroy()
      const hls = new Hls({
        liveSyncDurationCount: 2,
        liveMaxLatencyDurationCount: 5,
        lowLatencyMode: true,
        enableWorker: true,
      })
      hls.loadSource(hlsUrl)
      hls.attachMedia(audio)
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        // Use ref — always current, no stale closure
        if (userInteractedRef.current) {
          audio.play().catch(() => {})
        }
      })
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          reconnectTimer.current = setTimeout(setupHls, 3000)
        }
      })
      hlsRef.current = hls
    } else if (audio.canPlayType('application/vnd.apple.mpegurl')) {
      // Safari native HLS
      audio.src = hlsUrl
      if (userInteractedRef.current) audio.play().catch(() => {})
    }
  }

  // WebSocket for status updates
  useEffect(() => {
    const ws = new WebSocket(WS_URL)
    wsRef.current = ws

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'listener-connect', tourId }))
    }

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data)
        if (msg.type === 'listener-ready') {
          setStatus(msg.active ? 'live' : 'waiting')
          if (msg.active) setupHls()
        }
        if (msg.type === 'tour-live') {
          setStatus('live')
          setupHls()
        }
        if (msg.type === 'tour-ended') {
          setStatus('ended')
          audioRef.current?.pause()
        }
        if (msg.type === 'error') setStatus('error')
      } catch {}
    }

    ws.onerror = () => setStatus('error')
    ws.onclose = () => {
      // WS closed — HLS may still work fine, don't reset audio status
    }

    return () => {
      ws.close()
      clearTimeout(reconnectTimer.current)
      hlsRef.current?.destroy()
    }
  }, [tourId])

  // Media Session API — iOS background audio
  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'Anasage Live Tour',
        artist: 'Tour Guide',
      })
    }
  }, [])

  function handlePlay() {
    userInteractedRef.current = true
    setAudioState('loading')
    const audio = audioRef.current
    if (!audio) return

    if (!hlsRef.current && !audio.src) {
      setupHls()
    } else {
      audio.play().catch(() => {})
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] flex flex-col items-center justify-center px-4 py-8">
      {/* Header */}
      <div className="w-full max-w-md mb-6">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
            </svg>
          </div>
          <span className="text-white font-bold text-xl">Anasage</span>
          <span className="ml-auto font-mono text-slate-400 text-sm bg-slate-800 px-3 py-1 rounded-lg">{tourId}</span>
        </div>
      </div>

      {/* Player Card */}
      <div className="w-full max-w-md bg-[#13131a] border border-slate-800 rounded-2xl p-6 shadow-xl space-y-6">

        {/* Status indicator */}
        <div className="flex items-center gap-3">
          {status === 'live' && (
            <>
              <span className="relative flex w-3 h-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              <span className="text-emerald-400 font-semibold">LIVE</span>
            </>
          )}
          {status === 'waiting' && (
            <>
              <span className="w-3 h-3 rounded-full bg-amber-400 animate-pulse"></span>
              <span className="text-amber-400">Warte auf Guide...</span>
            </>
          )}
          {status === 'connecting' && (
            <>
              <span className="w-3 h-3 rounded-full bg-slate-500 animate-pulse"></span>
              <span className="text-slate-400">Verbinde...</span>
            </>
          )}
          {status === 'ended' && (
            <>
              <span className="w-3 h-3 rounded-full bg-slate-500"></span>
              <span className="text-slate-400">Tour beendet</span>
            </>
          )}
          {status === 'error' && (
            <>
              <span className="w-3 h-3 rounded-full bg-red-500"></span>
              <span className="text-red-400">Verbindungsfehler</span>
            </>
          )}
        </div>

        {/* Waveform — animated CSS bars, stable heights */}
        {status === 'live' && audioState === 'playing' && (
          <div className="flex items-center justify-center gap-[3px] h-16 py-2">
            {BAR_HEIGHTS.map((h, i) => (
              <div
                key={i}
                className="w-[5px] rounded-full bg-emerald-500"
                style={{
                  height: `${h}%`,
                  opacity: 0.7 + (h / 100) * 0.3,
                  animationName: 'waveBar',
                  animationDuration: `${0.6 + BAR_DELAYS[i] * 0.8}s`,
                  animationDelay: `${BAR_DELAYS[i]}s`,
                  animationTimingFunction: 'ease-in-out',
                  animationIterationCount: 'infinite',
                  animationDirection: 'alternate',
                }}
              />
            ))}
          </div>
        )}

        {/* Play button */}
        {status === 'live' && audioState === 'idle' && (
          <button
            onClick={handlePlay}
            className="w-full py-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-xl transition-all duration-200 active:scale-[0.98] shadow-lg shadow-emerald-900/30 flex items-center justify-center gap-2"
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
            Audio abspielen
          </button>
        )}

        {/* Loading spinner — between tap and audio start */}
        {status === 'live' && audioState === 'loading' && (
          <div className="flex flex-col items-center gap-3 py-2">
            <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            <span className="text-slate-400 text-sm">Verbinde mit Stream...</span>
          </div>
        )}

        {status === 'waiting' && (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <div className="w-12 h-12 rounded-full bg-amber-900/30 flex items-center justify-center">
              <svg className="w-6 h-6 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <p className="text-slate-400 text-sm">Sobald der Guide startet,<br />läuft das Audio automatisch.</p>
          </div>
        )}

        {status === 'ended' && (
          <div className="text-center space-y-4">
            <p className="text-slate-400 text-sm">Die Tour wurde beendet.</p>
            <button
              onClick={() => navigate('/')}
              className="w-full py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition-colors"
            >
              Zurück zur Startseite
            </button>
          </div>
        )}

        {status === 'error' && (
          <button
            onClick={() => location.reload()}
            className="w-full py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition-colors"
          >
            Neu verbinden
          </button>
        )}

        {/* Hidden audio element */}
        <audio
          ref={audioRef}
          onPlay={() => setAudioState('playing')}
          onPause={() => setAudioState('idle')}
          onWaiting={() => setAudioState('loading')}
          onError={() => {
            reconnectTimer.current = setTimeout(() => {
              if (audioRef.current) audioRef.current.load()
            }, 3000)
          }}
        />
      </div>

      {/* iOS tip */}
      <div className="w-full max-w-md mt-4 bg-blue-950/30 border border-blue-900/40 rounded-xl p-4">
        <p className="text-blue-300/80 text-xs leading-relaxed">
          <span className="font-semibold">Tipp für iPhone:</span> Teilen → "Zum Home-Bildschirm" – dann läuft Audio auch mit gesperrtem Bildschirm.
        </p>
      </div>
    </div>
  )
}
