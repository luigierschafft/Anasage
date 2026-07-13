import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Hls from 'hls.js'

const WS_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`

const BAR_HEIGHTS = Array.from({ length: 22 }, (_, i) => {
  const c = Math.abs(i - 11) / 11
  return 15 + (1 - c * c) * 70 + Math.sin(i * 1.7) * 15
})
const BAR_DELAYS = Array.from({ length: 22 }, (_, i) => (i * 0.08) % 0.9)

export default function ListenerPage() {
  const navigate = useNavigate()

  const [status, setStatus] = useState('connecting')
  const [audioState, setAudioState] = useState('idle')

  const audioRef = useRef(null)
  const hlsRef = useRef(null)
  const wsRef = useRef(null)
  const reconnectTimer = useRef(null)
  const userInteractedRef = useRef(false)
  const tourIdRef = useRef(null)

  function setupHls(tid) {
    const audio = audioRef.current
    if (!audio || !tid) return
    const hlsUrl = `/hls/${tid}/stream.m3u8`

    if (Hls.isSupported()) {
      if (hlsRef.current) hlsRef.current.destroy()
      const hls = new Hls({ liveSyncDurationCount: 2, liveMaxLatencyDurationCount: 4, enableWorker: true })
      hls.loadSource(hlsUrl)
      hls.attachMedia(audio)
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (userInteractedRef.current) audio.play().catch(() => {})
      })
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) reconnectTimer.current = setTimeout(() => setupHls(tourIdRef.current), 3000)
      })
      hlsRef.current = hls
    } else if (audio.canPlayType('application/vnd.apple.mpegurl')) {
      audio.src = hlsUrl
      if (userInteractedRef.current) audio.play().catch(() => {})
    }
  }

  useEffect(() => {
    const ws = new WebSocket(WS_URL)
    wsRef.current = ws

    ws.onopen = () => ws.send(JSON.stringify({ type: 'listener-connect' }))
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data)
        if (msg.type === 'listener-ready') {
          if (msg.tourId) tourIdRef.current = msg.tourId
          setStatus(msg.active ? 'live' : 'waiting')
          if (msg.active && msg.tourId) setupHls(msg.tourId)
        }
        if (msg.type === 'tour-live') {
          if (msg.tourId) tourIdRef.current = msg.tourId
          setStatus('live')
          setupHls(tourIdRef.current)
        }
        if (msg.type === 'tour-ended') {
          setStatus('ended')
          audioRef.current?.pause()
        }
        if (msg.type === 'error') setStatus('error')
      } catch {}
    }
    ws.onerror = () => setStatus('error')
    ws.onclose = () => {}

    return () => {
      ws.close()
      clearTimeout(reconnectTimer.current)
      hlsRef.current?.destroy()
    }
  }, [])

  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: 'Anasage Live Tour', artist: 'Tour Guide' })
    }
  }, [])

  function handlePlay() {
    userInteractedRef.current = true
    setAudioState('loading')
    const audio = audioRef.current
    if (!audio) return
    if (!hlsRef.current && !audio.src) setupHls(tourIdRef.current)
    else audio.play().catch(() => {})
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 py-10" style={{ background: 'var(--bg)' }}>

      {/* Header */}
      <div className="w-full max-w-md mb-6">
        <span className="text-xl font-bold" style={{ color: 'var(--text)' }}>Anasage</span>
      </div>

      {/* Player card */}
      <div
        className="w-full max-w-md rounded-3xl p-6 space-y-6 shadow-sm"
        style={{ background: 'var(--surface)', border: '1.5px solid var(--border)' }}
      >
        {/* Status */}
        <div className="flex items-center gap-2">
          {status === 'live' && (
            <>
              <span className="relative flex w-2.5 h-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-60" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
              </span>
              <span className="text-sm font-semibold text-red-700">LIVE</span>
            </>
          )}
          {status === 'waiting' && (
            <>
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse" />
              <span className="text-sm text-amber-700">Waiting for guide…</span>
            </>
          )}
          {status === 'connecting' && (
            <>
              <span className="w-2.5 h-2.5 rounded-full animate-pulse" style={{ background: 'var(--text-dim)' }} />
              <span className="text-sm" style={{ color: 'var(--text-low)' }}>Connecting…</span>
            </>
          )}
          {status === 'ended' && (
            <>
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--text-dim)' }} />
              <span className="text-sm" style={{ color: 'var(--text-low)' }}>Tour ended</span>
            </>
          )}
          {status === 'error' && (
            <>
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
              <span className="text-sm text-red-700">Connection error</span>
            </>
          )}
        </div>

        {/* Waveform + Stop */}
        {status === 'live' && audioState === 'playing' && (
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-[3px] h-14">
              {BAR_HEIGHTS.map((h, i) => (
                <div
                  key={i}
                  className="w-[4px] rounded-full"
                  style={{
                    height: `${h}%`,
                    background: 'var(--text-mid)',
                    opacity: 0.35 + (h / 100) * 0.65,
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
            <button
              onClick={() => { audioRef.current?.pause(); setAudioState('idle') }}
              className="w-full py-3 rounded-2xl font-semibold text-sm transition-all duration-150 active:scale-[0.97]"
              style={{ background: 'var(--surface)', border: '1.5px solid var(--border)', color: 'var(--text-low)' }}
            >
              Stop listening
            </button>
          </div>
        )}

        {/* Play button */}
        {status === 'live' && audioState === 'idle' && (
          <button
            onClick={handlePlay}
            className="w-full py-4 rounded-2xl font-semibold text-base transition-all duration-150 active:scale-[0.97] flex items-center justify-center gap-3"
            style={{ background: 'var(--btn-bg)', color: 'var(--btn-text)' }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--btn-hover)'}
            onMouseLeave={e => e.currentTarget.style.background = 'var(--btn-bg)'}
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
            Play Audio
          </button>
        )}

        {/* Spinner */}
        {status === 'live' && audioState === 'loading' && (
          <div className="flex flex-col items-center gap-3 py-3">
            <div className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: 'var(--border2)', borderTopColor: 'transparent' }} />
            <span className="text-sm" style={{ color: 'var(--text-low)' }}>Connecting to stream…</span>
          </div>
        )}

        {status === 'waiting' && (
          <div className="py-4 text-center">
            <p className="text-sm" style={{ color: 'var(--text-low)' }}>
              Audio will start automatically<br />when the guide goes live.
            </p>
          </div>
        )}

        {status === 'ended' && (
          <div className="text-center space-y-4">
            <p className="text-sm" style={{ color: 'var(--text-low)' }}>The tour has ended.</p>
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
        )}

        {status === 'error' && (
          <button
            onClick={() => location.reload()}
            className="w-full py-4 rounded-2xl font-semibold transition-all duration-150 active:scale-[0.97]"
            style={{ background: 'var(--btn-bg)', color: 'var(--btn-text)' }}
            onMouseEnter={e => e.currentTarget.style.background = 'var(--btn-hover)'}
            onMouseLeave={e => e.currentTarget.style.background = 'var(--btn-bg)'}
          >
            Reconnect
          </button>
        )}

        <audio
          ref={audioRef}
          onPlay={() => setAudioState('playing')}
          onPause={() => setAudioState('idle')}
          onWaiting={() => setAudioState('loading')}
          onError={() => {
            reconnectTimer.current = setTimeout(() => { if (audioRef.current) audioRef.current.load() }, 3000)
          }}
        />
      </div>

      {/* iOS tip */}
      <div
        className="w-full max-w-md mt-4 rounded-2xl px-5 py-4"
        style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-low)' }}>
          <span className="font-semibold">iPhone tip:</span> Share → "Add to Home Screen" to keep audio running with a locked screen.
        </p>
      </div>
    </div>
  )
}
