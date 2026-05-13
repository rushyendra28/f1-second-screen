import { useState } from 'react'
import { api } from '../hooks/useRaceStream'

const REACTIONS = [
  { id: 'fire', label: 'Send it', icon: '🔥' },
  { id: 'shock', label: 'No way', icon: '😱' },
  { id: 'clap', label: 'Brilliant', icon: '👏' },
  { id: 'boo', label: 'Nope', icon: '👎' },
  { id: 'goat', label: 'GOAT', icon: '🐐' },
]

const BAR_COLOR = {
  fire: '#e10600', shock: '#ff8000', clap: '#00ff64', boo: '#6b7280', goat: '#0ea5e9'
}

export default function React_({ reactions, race, lastMoment }) {
  const [tapped, setTapped] = useState(null)
  const total = Object.values(reactions).reduce((a, b) => a + b, 0) || 1

  async function react(id) {
    setTapped(id)
    setTimeout(() => setTapped(null), 200)
    await api.react(id)
  }

  return (
    <div className="f1-card">
      <div className="f1-card-title">
        React
        <span className="f1-card-subtitle">{race?.last_event || 'Watching the race'}</span>
      </div>
      <div style={{display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px', marginBottom: '16px'}}>
        {REACTIONS.map(r => (
          <button
            key={r.id}
            onClick={() => react(r.id)}
            style={{
              padding: '12px',
              borderRadius: '8px',
              border: '1px solid var(--border-subtle)',
              backgroundColor: 'rgba(255,255,255,0.05)',
              fontSize: '1.5rem',
              transition: 'transform 0.1s',
              transform: tapped === r.id ? 'scale(0.9)' : 'scale(1)',
              display: 'flex', justifyContent: 'center'
            }}
            aria-label={r.label}
          >{r.icon}</button>
        ))}
      </div>
      <div style={{fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase'}}>Live fan sentiment · {Object.values(reactions).reduce((a,b)=>a+b, 0)} reactions</div>
      <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
        {REACTIONS.map(r => {
          const pct = Math.round((reactions[r.id] / total) * 100)
          return (
            <div key={r.id}>
              <div style={{display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: '4px'}}>
                <span style={{color: 'var(--text-muted)'}}>{r.label}</span>
                <span style={{color: 'var(--text-muted)', fontFamily: 'var(--font-mono)'}}>{pct}%</span>
              </div>
              <div style={{height: '6px', backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: '3px', overflow: 'hidden'}}>
                <div style={{height: '100%', borderRadius: '3px', transition: 'width 0.3s', width: `${pct}%`, backgroundColor: BAR_COLOR[r.id]}} />
              </div>
            </div>
          )
        })}
      </div>
      {lastMoment && (
        <div className="f1-explanation" style={{marginTop: '16px', background: 'rgba(142, 36, 170, 0.1)', borderLeftColor: '#8e24aa'}}>
          <div className="f1-explanation-title" style={{color: '#ce93d8'}}>Why fans are reacting</div>
          <div style={{color: '#fff', fontSize: '0.95rem'}}>{lastMoment}</div>
        </div>
      )}
    </div>
  )
}
