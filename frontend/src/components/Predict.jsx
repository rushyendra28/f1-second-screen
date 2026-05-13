import { useState } from 'react'
import { api } from '../hooks/useRaceStream'

export default function Predict({ predictions, settled, score }) {
  const [locked, setLocked] = useState(new Set())

  async function lockPrediction(id) {
    if (locked.has(id)) return
    await api.predict(id)
    setLocked(new Set([...locked, id]))
  }

  const settledMap = new Map((settled || []).map(s => [s.id, s]))

  return (
    <div className="f1-card">
      <div className="f1-card-title">
        Predict
        <span className="f1-card-subtitle">Score: <span style={{fontWeight: 700, color: 'var(--f1-red)'}}>{score}</span></span>
      </div>
      {!predictions.length ? (
        <div style={{fontSize: '0.85rem', color: 'var(--text-muted)', padding: '1rem 0'}}>Oracle is reading the race...</div>
      ) : (
        <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
          {predictions.map(p => {
            const isLocked = locked.has(p.id)
            const result = settledMap.get(p.id)
            const status = result ? (result.won ? 'won' : 'lost') : null
            return (
              <button
                key={p.id}
                onClick={() => lockPrediction(p.id)}
                disabled={isLocked || result}
                className="f1-btn"
                style={{
                  width: '100%', textAlign: 'left', padding: '12px',
                  backgroundColor: status === 'won' ? 'rgba(0, 255, 100, 0.1)' : status === 'lost' ? 'rgba(225, 6, 0, 0.1)' : isLocked ? 'rgba(255, 255, 255, 0.2)' : '',
                  borderColor: status === 'won' ? 'rgba(0, 255, 100, 0.4)' : status === 'lost' ? 'rgba(225, 6, 0, 0.4)' : isLocked ? 'rgba(255, 255, 255, 0.4)' : '',
                  opacity: status === 'lost' ? 0.6 : 1,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                }}
              >
                <span style={{fontSize: '0.9rem'}}>{p.text}</span>
                <span style={{fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: '12px', whiteSpace: 'nowrap'}}>
                  {status === 'won' ? `+${result.points} pts won` :
                   status === 'lost' ? `Missed` :
                   isLocked ? `Locked · +${p.points}` :
                   `+${p.points} pts`}
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
