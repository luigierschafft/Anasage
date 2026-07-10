import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

export default function HomePage() {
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
      setError('Server not reachable. Check your connection.')
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6" style={{ background: 'var(--bg)' }}>

      {/* Brand */}
      <div className="mb-14 text-center">
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-sm"
          style={{ background: 'var(--surface2)', border: '1.5px solid var(--border2)' }}
        >
          <svg className="w-7 h-7" style={{ color: 'var(--text-mid)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8}
              d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
          </svg>
        </div>
        <h1 className="text-4xl font-bold tracking-tight mb-2" style={{ color: 'var(--text)' }}>Anasage</h1>
        <p className="text-base" style={{ color: 'var(--text-low)' }}>Live audio for guided tours</p>
      </div>

      {/* CTA */}
      <button
        onClick={startTour}
        disabled={loading}
        className="w-full max-w-xs py-5 text-lg font-semibold rounded-2xl transition-all duration-150 active:scale-[0.97] shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ background: 'var(--btn-bg)', color: 'var(--btn-text)' }}
        onMouseEnter={e => e.currentTarget.style.background = 'var(--btn-hover)'}
        onMouseLeave={e => e.currentTarget.style.background = 'var(--btn-bg)'}
      >
        {loading ? 'Starting…' : 'Start Tour'}
      </button>

      {error && (
        <p className="mt-5 text-sm text-red-700 text-center">{error}</p>
      )}

      <p className="mt-14 text-xs" style={{ color: 'var(--text-dim)' }}>
        No app download · Works in the browser
      </p>
    </div>
  )
}
