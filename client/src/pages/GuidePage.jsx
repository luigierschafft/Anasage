import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import QRCode from 'qrcode'

const WS_URL = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`

export default function GuidePage() {
  const { tourId } = useParams()
  const navigate = useNavigate()

  const [status, setStatus] = useState('connecting') // connecting | ready | live | ended | error
  const [level, setLevel] = useState(0)
  const [listenerCount, setListenerCount] = useState(0)
  const [qrDataUrl, setQrDataUrl] = useState('')
  const [copyMsg, setCopyMsg] = useState('')

  const wsRef = useRef(null)
  const statusRef = useRef('connecting') // stale-closure-safe status
  const mediaRecorderRef = useRef(null)
  const streamRef = useRef(null)
  const analyserRef = useRef(null)
  const animFrameRef = useRef(null)

  const listenUrl = `${location.origin}/listen/${tourId}`

  function setStatusSafe(s) {
    statusRef.current = s
    setStatus(s)
  }

  // Generate QR code
  useEffect(() => {
    QRCode.toDataURL(listenUrl, {
      width: 200, margin: 1,
      color: { dark: '#e2e8f0', light: '#13131a' }
    }).then(setQrDataUrl)
  }, [listenUrl])

  // Connect WebSocket
  useEffect(() => {
    const ws = new WebSocket(WS_URL)
    wsRef.current = ws
    ws.binaryType = 'arraybuffer'

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'guide-connect', tourId }))
    }

    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data)
        if (msg.type === 'guide-ready') setStatusSafe('ready')
        if (msg.type === 'listener-count') setListenerCount(msg.count)
        if (msg.type === 'error') setStatusSafe('error')
      } catch {}
    }

    ws.onerror = () => setStatusSafe('error')
    ws.onclose = () => {
      // Use ref — closure over state would be stale
      if (statusRef.current !== 'ended') setStatusSafe('error')
    }

    return () => { ws.close() }
  }, [tourId])

  // Level meter animation
  const animateMeter = useCallback(() => {
    if (!analyserRef.current) return
    const data = new Uint8Array(analyserRef.current.fftSize)
    analyserRef.current.getByteTimeDomainData(data)
    let sum = 0
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128
      sum += v * v
    }
    const rms = Math.sqrt(sum / data.length)
    setLevel(Math.min(100, rms * 300))
    animFrameRef.current = requestAnimationFrame(animateMeter)
  }, [])

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 44100 }
      })
      streamRef.current = stream

      const ctx = new AudioContext()
      const src = ctx.createMediaStreamSource(stream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      src.connect(analyser)
      analyserRef.current = analyser
      animateMeter()

      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm',
      })

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0 && wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(e.data)
        }
      }

      recorder.start(2000)
      mediaRecorderRef.current = recorder
      setStatusSafe('live')

      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: 'Anasage – Live Tour',
          artist: 'Guide sendet',
        })
        navigator.mediaSession.playbackState = 'playing'
      }
    } catch (err) {
      console.error('Mic error:', err)
      setStatusSafe('error')
    }
  }

  function stopRecording() {
    cancelAnimationFrame(animFrameRef.current)
    mediaRecorderRef.current?.stop()
    streamRef.current?.getTracks().forEach(t => t.stop())
    wsRef.current?.close()
    setStatusSafe('ended')
    fetch(`/api/tours/${tourId}`, { method: 'DELETE' }).catch(() => {})
  }

  function copyLink() {
    navigator.clipboard.writeText(listenUrl).then(() => {
      setCopyMsg('Kopiert!')
      setTimeout(() => setCopyMsg(''), 2000)
    })
  }

  if (status === 'ended') {
    return (
      <div className="min-h-screen bg-[#0a0a0f] flex flex-col items-center justify-center px-4">
        <div className="text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-900/40 flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-white text-2xl font-bold mb-2">Tour beendet</h2>
          <p className="text-slate-400 mb-6">Alle Teilnehmer wurden benachrichtigt.</p>
          <button onClick={() => navigate('/')} className="px-6 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl transition-colors">
            Zurück zur Startseite
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] flex flex-col items-center justify-center px-4 py-8">
      {/* Header */}
      <div className="w-full max-w-md mb-6">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
            </svg>
          </div>
          <span className="text-white font-bold text-xl">Anasage</span>
          <span className="ml-auto font-mono text-slate-400 text-sm bg-slate-800 px-3 py-1 rounded-lg">{tourId}</span>
        </div>
      </div>

      {/* Main Card */}
      <div className="w-full max-w-md bg-[#13131a] border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">

        {/* Status + Listener Count */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {status === 'live' && (
              <>
                <span className="relative flex w-3 h-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                </span>
                <span className="text-red-400 font-semibold">LIVE</span>
              </>
            )}
            {status === 'ready' && (
              <>
                <span className="w-3 h-3 rounded-full bg-slate-500"></span>
                <span className="text-slate-400">Bereit</span>
              </>
            )}
            {status === 'connecting' && (
              <>
                <span className="w-3 h-3 rounded-full bg-yellow-500 animate-pulse"></span>
                <span className="text-yellow-400">Verbinde...</span>
              </>
            )}
            {status === 'error' && (
              <>
                <span className="w-3 h-3 rounded-full bg-red-500"></span>
                <span className="text-red-400">Fehler – Seite neu laden</span>
              </>
            )}
          </div>

          {/* Listener count — only when live */}
          {status === 'live' && (
            <div className="flex items-center gap-1.5 text-slate-400 text-sm bg-slate-800/60 px-3 py-1 rounded-full">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <span>{listenerCount}</span>
            </div>
          )}
        </div>

        {/* Level Meter */}
        {status === 'live' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Mikrofon-Pegel</span>
              <span className={level > 80 ? 'text-red-400' : level > 50 ? 'text-amber-400' : 'text-emerald-400'}>
                {Math.round(level)}%
              </span>
            </div>
            <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${level}%`,
                  background: level > 80
                    ? 'linear-gradient(90deg, #10b981, #f59e0b, #ef4444)'
                    : level > 50
                    ? 'linear-gradient(90deg, #10b981, #f59e0b)'
                    : '#10b981'
                }}
              />
            </div>
          </div>
        )}

        {/* Control Button */}
        <button
          onClick={status === 'live' ? stopRecording : startRecording}
          disabled={status === 'connecting' || status === 'error'}
          className={`w-full py-4 rounded-xl font-bold text-base transition-all duration-200 active:scale-[0.98] shadow-lg
            ${status === 'live'
              ? 'bg-red-600 hover:bg-red-500 text-white shadow-red-900/30'
              : 'bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white shadow-purple-900/30 disabled:opacity-40 disabled:cursor-not-allowed'
            }`}
        >
          {status === 'live'
            ? 'Tour beenden'
            : status === 'connecting'
            ? 'Verbinde...'
            : 'Mikrofon starten & senden'}
        </button>

        {/* QR + Share */}
        <div className="border-t border-slate-800 pt-5">
          <p className="text-slate-400 text-sm text-center mb-4">Teile diesen Link mit deiner Gruppe:</p>
          <div className="flex gap-3">
            {qrDataUrl && (
              <img src={qrDataUrl} alt="QR Code" className="w-24 h-24 rounded-xl border border-slate-700 flex-shrink-0" />
            )}
            <div className="flex-1 space-y-2">
              <div className="bg-slate-800/60 rounded-xl px-3 py-2 font-mono text-xs text-slate-300 break-all border border-slate-700">
                {listenUrl}
              </div>
              <button
                onClick={copyLink}
                className="w-full py-2 bg-slate-700 hover:bg-slate-600 text-white text-sm rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {copyMsg ? (
                  <>
                    <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    {copyMsg}
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Link kopieren
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* iOS Hint */}
      <div className="w-full max-w-md mt-4 bg-amber-950/30 border border-amber-900/40 rounded-xl p-4">
        <p className="text-amber-300/80 text-xs leading-relaxed">
          <span className="font-semibold">iPhone-Tipp:</span> Für stabiles Hintergrund-Senden lass Safari offen oder nutze ein externes Ansteckmikrofon.
        </p>
      </div>
    </div>
  )
}
