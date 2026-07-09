import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

export default function HomePage() {
  const [joinCode, setJoinCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  async function startTour() {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/tours', { method: 'POST' })
      const { tourId } = await res.json()
      navigate(`/guide/${tourId}`)
    } catch {
      setError('Server nicht erreichbar. Bitte prüfe die Verbindung.')
      setLoading(false)
    }
  }

  function joinTour() {
    const code = joinCode.trim().toLowerCase()
    if (!code) return
    navigate(`/listen/${code}`)
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] flex flex-col items-center justify-center px-4">
      {/* Logo / Brand */}
      <div className="mb-12 text-center">
        <div className="flex items-center justify-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-purple-700 flex items-center justify-center shadow-lg shadow-purple-900/40">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
            </svg>
          </div>
          <h1 className="text-4xl font-bold text-white tracking-tight">Anasage</h1>
        </div>
        <p className="text-slate-400 text-lg">Live-Audio für Stadtführungen</p>
      </div>

      {/* Cards */}
      <div className="w-full max-w-md space-y-4">
        {/* Guide Card */}
        <div className="bg-[#13131a] border border-slate-800 rounded-2xl p-6 shadow-xl">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-lg bg-violet-500/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </div>
            <h2 className="text-white font-semibold text-lg">Ich bin der Guide</h2>
          </div>
          <p className="text-slate-400 text-sm mb-5">Starte eine Tour und sende live Audio an deine Gruppe.</p>
          <button
            onClick={startTour}
            disabled={loading}
            className="w-full py-3 px-4 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold rounded-xl transition-all duration-200 shadow-lg shadow-purple-900/30 active:scale-[0.98]"
          >
            {loading ? 'Erstelle Tour...' : 'Tour starten'}
          </button>
          {error && <p className="mt-3 text-red-400 text-sm text-center">{error}</p>}
        </div>

        {/* Listener Card */}
        <div className="bg-[#13131a] border border-slate-800 rounded-2xl p-6 shadow-xl">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center">
              <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
              </svg>
            </div>
            <h2 className="text-white font-semibold text-lg">Ich bin Teilnehmer</h2>
          </div>
          <p className="text-slate-400 text-sm mb-4">Tour-Code eingeben oder QR-Code vom Guide scannen.</p>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Tour-Code (z.B. ab3f9k)"
              value={joinCode}
              onChange={e => setJoinCode(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && joinTour()}
              className="flex-1 bg-slate-800/60 border border-slate-700 rounded-xl px-4 py-3 text-white placeholder-slate-500 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50 transition-all"
            />
            <button
              onClick={joinTour}
              className="py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl transition-colors active:scale-[0.98]"
            >
              Beitreten
            </button>
          </div>
        </div>
      </div>

      {/* Footer */}
      <p className="mt-12 text-slate-600 text-xs">
        Kein App-Download nötig · Funktioniert im Browser
      </p>
    </div>
  )
}
