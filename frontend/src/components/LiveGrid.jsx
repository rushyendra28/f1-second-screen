import { useState } from 'react'
import { api } from '../hooks/useRaceStream'

const TEAM_COLORS = {
  MCL: 'var(--team-mcl)', RBR: 'var(--team-rbr)', FER: 'var(--team-fer)',
  MER: 'var(--team-mer)', AST: 'var(--team-ast)', ALP: 'var(--team-alp)',
}

export default function LiveGrid({ race }) {
  const [selected, setSelected] = useState(null)
  const [explanation, setExplanation] = useState('')
  const [loading, setLoading] = useState(false)

  if (!race) return <div className="f1-card">Loading race...</div>

  async function explainDriver(code) {
    setSelected(code)
    setExplanation('')
    setLoading(true)
    const res = await api.explainDriver(code)
    setExplanation(res.answer)
    setLoading(false)
  }

  return (
    <div className="f1-card">
      <div className="f1-card-title">
        Live grid
        <span className="f1-card-subtitle">Tap a driver for live insight</span>
      </div>
      <div className="f1-driver-list">
        <div className="f1-driver-row header">
          <span className="f1-pos">P</span><span /><span>Driver</span>
          <span className="f1-gap">Gap</span>
          <span className="f1-tyre">Tyre</span>
          <span className="f1-age">Age</span>
        </div>
        {race.drivers.map(d => (
          <button
            key={d.code}
            onClick={() => explainDriver(d.code)}
            className={`f1-driver-row ${selected === d.code ? 'selected' : ''}`}
          >
            <span className="f1-pos">{d.position}</span>
            <span className="f1-team-color" style={{ background: TEAM_COLORS[d.team] || '#888' }} />
            <span className="f1-driver-name">
              <span className="f1-code">{d.code}</span> 
              <span className="f1-name">{d.name}</span>
            </span>
            <span className="f1-gap f1-mono">{d.position === 1 ? 'Leader' : `+${d.gap_to_leader.toFixed(1)}`}</span>
            <span className="f1-tyre">
              <span className={`f1-tyre-badge f1-tyre-${d.tyre}`}>{d.tyre}</span>
            </span>
            <span className="f1-age f1-mono">L{d.tyre_age}</span>
          </button>
        ))}
      </div>
      {selected && (
        <div className="f1-explanation">
          <div className="f1-explanation-title">Commentary on {selected}</div>
          <div style={{color: '#fff', fontSize: '0.95rem'}}>{loading ? 'Reading the telemetry...' : explanation}</div>
        </div>
      )}
    </div>
  )
}
