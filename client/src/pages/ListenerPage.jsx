import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import Hls from 'hls.js'

const WS_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`

export default function ListenerPage() {
  const { tourId } = useParams()
  const navigate = useNavigate()

  const [status, setStatus] = useState('connecting') // connecting | waiting | live | ended | error
  const [playing, setPlaying] = useState(false)
  const [userInteracted, setUserInteracted] = useState(false)

  const audioRef = useRef(null)
  const hlsRef = useRef(null)
  const wsRef = useRef(null)
  const reconnectTimer = useRef(null)

  const hlsUrl = `/hls/${tourId}/stream.m3u8`

  function setupHls() {
    const audio = audioRef.current
    if (!audio) return

    if (Hls.isSupported()) {
      if (hlsRef.current) hlsRef.current.destroy()
      const hls = new Hls({
        liveSyncDurationCount: 2,
        liveMaxLatencyDurationCount: 4,
        lowLatencyMode: true,
        enableWorker: true,
      })
      hls.loadSource(hlsUrl)
      hls.attachMedia(audio)
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (userInteracted) audio.play().catch(() => {})
      })
      hls.on(Hls.Events.ERROR, (event, data) => {
        if (data.fatal) {
          // retry after 3s
          reconnectTimer.current = setTimeout(setupHls, 3000)
        }
      })
      hlsRef.current = hls
    } else if (audio.canPlayType('application/vnd.apple.mpegurl')) {
      // Safari native HLS
      audio.src = hlsUrl
      if (userInteracted) audio.play().catch(() => {})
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
      // WS closed, but HLS may still work — don't reset status
    }

    return () => {
      ws.close()
      clearTimeout(reconnectTimer.current)
      hlsRef.current?.destroy()
    }
  }, [tourId])

  // Media Session API — tells iOS this is an audio session → survives background
  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'Anasage Live Tour',
        artist: 'Tour Guide',
      })
    }
  }, [])

  function handlePlay() {
    setUserInteracted(true)
    const audio = audioRef.current
    if (!audio) return

    if (!audio.src && !hlsRef.current) {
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
        {/* Status */}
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

        {/* Visual: Waveform placeholder while live */}
        {status === 'live' && (
          <div className="flex items-end justify-center gap-1 h-16">
            {[...Array(20)].map((_, i) => (
              <div
                key={i}
                className="w-2 rounded-full bg-emerald-500 opacity-80"
                style={{
                  height: `${20 + Math.random() * 60}%`,
                  animation: `pulse ${0.5 + Math.random() * 0.8}s ease-in-out infinite alternate`,
                }}
              />
            ))}
          </div>
        )}

        {/* Play Button (iOS requires user gesture) */}
        {status === 'live' && !playing && (
          <button
            onClick={() => {
              handlePlay()
              setPlaying(true)
            }}
            className="w-full py-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-xl transition-all duration-200 active:scale-[0.98] shadow-lg shadow-emerald-900/30 flex items-center justify-center gap-2"
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
            Audio abspielen
          </button>
        )}

        {playing && status === 'live' && (
          <div className="text-center text-emerald-400 text-sm flex items-center justify-center gap-2">
            <svg className="w-4 h-4 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Verbinde mit Audio-Stream...
          </div>
        )}

        {status === 'waiting' && (
          <p className="text-slate-400 text-sm text-center">
            Sobald der Guide startet, läuft das Audio automatisch.
          </p>
        )}

        {status === 'ended' && (
          <button
            onClick={() => navigate('/')}
            className="w-full py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition-colors"
          >
            Zurück zur Startseite
          </button>
        )}

        {status === 'error' && (
          <button
            onClick={() => location.reload()}
            className="w-full py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition-colors"
          >
            Seite neu laden
          </button>
        )}

        {/* Hidden audio element */}
        <audio
          ref={audioRef}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => {
            // HLS error handled by hls.js — native fallback error
            reconnectTimer.current = setTimeout(() => {
              if (audioRef.current) audioRef.current.load()
            }, 3000)
          }}
        />
      </div>

      {/* iOS Add to Home Screen tip */}
      <div className="w-full max-w-md mt-4 bg-blue-950/30 border border-blue-900/40 rounded-xl p-4">
        <p className="text-blue-300/80 text-xs leading-relaxed">
          <span className="font-semibold">Tipp für iPhone:</span> Tippe unten auf Teilen → "Zum Home-Bildschirm" – dann läuft das Audio auch mit gesperrtem Bildschirm weiter.
        </p>
      </div>
    </div>
  )
}
