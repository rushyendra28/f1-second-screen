import { useState } from 'react'
import { api } from '../hooks/useRaceStream'

export default function Ask() {
  const [q, setQ] = useState('')
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)

  async function submit() {
    if (!q.trim() || loading) return
    const question = q
    setQ('')
    setLoading(true)
    setHistory(h => [{ q: question, a: '...', pending: true }, ...h])
    const res = await api.ask(question)
    setHistory(h => h.map((item, i) => i === 0 ? { q: question, a: res.answer } : item))
    setLoading(false)
  }

  return (
    <div className="f1-card">
      <div className="f1-card-title">
        Ask anything
        <span className="f1-card-subtitle">Commentary agent</span>
      </div>
      <div style={{display: 'flex', gap: '8px', marginBottom: '16px'}}>
        <input
          value={q}
          onChange={e => setQ(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && submit()}
          placeholder="Why is Leclerc so slow?"
          className="f1-input"
        />
        <button onClick={submit} disabled={loading} className="f1-btn f1-btn-primary">Ask</button>
      </div>
      <div style={{display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '250px', overflowY: 'auto'}}>
        {history.map((h, i) => (
          <div key={i} style={{animation: 'slidein 0.3s ease-out'}}>
            <div style={{fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '4px'}}>You · {h.q}</div>
            <div style={{fontSize: '0.9rem'}}>{h.pending ? <span style={{color: 'var(--text-muted)'}}>Reading the race...</span> : h.a}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
