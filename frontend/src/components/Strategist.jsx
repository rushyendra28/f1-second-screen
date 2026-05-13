import { useState } from 'react'
import { api } from '../hooks/useRaceStream'

export default function Strategist({ prompt, lastVerdict, score }) {
  const [loading, setLoading] = useState(false)

  async function decide(action) {
    if (!prompt) return
    setLoading(true)
    await api.strategy(prompt.driver, action)
    setLoading(false)
  }

  const isGood = lastVerdict?.verdict === 'good';
  const isBad = lastVerdict?.verdict === 'bad';

  return (
    <div className="f1-card">
      <div className="f1-card-title">
        Be the strategist
        <span className="f1-card-subtitle">Score: <span style={{fontWeight: 700, color: 'var(--f1-red)'}}>{score}</span></span>
      </div>
      {!prompt && !lastVerdict && (
        <div style={{fontSize: '0.85rem', color: 'var(--text-muted)', padding: '1rem 0'}}>Waiting for next strategy window... the race engineer will call you in.</div>
      )}
      {prompt && (
        <div style={{animation: 'slidein 0.3s ease-out'}}>
          <div style={{padding: '12px', borderRadius: '6px', background: 'rgba(6, 182, 212, 0.1)', border: '1px solid var(--team-mer)', marginBottom: '12px', fontSize: '0.9rem', color: 'var(--text-main)'}}>
            Strategy window open · Lap {prompt.lap} · You're race engineer for {prompt.driver}. Make the call.
          </div>
          <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px'}}>
            <button onClick={() => decide('box')} disabled={loading} className="f1-btn" style={{textAlign: 'left'}}>
              <div style={{fontWeight: 600, fontSize: '0.9rem', marginBottom: '2px'}}>Box this lap</div>
              <div style={{fontSize: '0.75rem', color: 'var(--text-muted)'}}>Pit for hards</div>
            </button>
            <button onClick={() => decide('stay_out')} disabled={loading} className="f1-btn" style={{textAlign: 'left'}}>
              <div style={{fontWeight: 600, fontSize: '0.9rem', marginBottom: '2px'}}>Stay out</div>
              <div style={{fontSize: '0.75rem', color: 'var(--text-muted)'}}>Manage tyres</div>
            </button>
          </div>
          {loading && <div style={{fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '12px'}}>Strategist agent running counterfactual...</div>}
        </div>
      )}
      {lastVerdict && !prompt && (
        <div className="f1-explanation" style={{marginTop: '16px', background: isGood ? 'rgba(0, 255, 100, 0.1)' : isBad ? 'rgba(225, 6, 0, 0.1)' : 'rgba(255, 165, 0, 0.1)', borderLeftColor: isGood ? '#00ff64' : isBad ? '#e10600' : '#ffa500'}}>
          <div className="f1-explanation-title" style={{display: 'flex', justifyContent: 'space-between', color: isGood ? '#00ff64' : isBad ? '#e10600' : '#ffa500'}}>
            <span>{isGood ? 'Good call' : isBad ? 'Tough one' : 'Marginal'}</span>
            <span style={{fontWeight: 700}}>{lastVerdict.points >= 0 ? '+' : ''}{lastVerdict.points} pts</span>
          </div>
          <div style={{color: '#fff', fontSize: '0.95rem'}}>{lastVerdict.reasoning}</div>
        </div>
      )}
    </div>
  )
}
