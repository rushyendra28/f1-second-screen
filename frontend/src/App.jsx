import { useState, useEffect } from 'react'
import { useRaceStream } from './hooks/useRaceStream'
import LiveGrid from './components/LiveGrid'
import Predict from './components/Predict'
import React_ from './components/React'
import Strategist from './components/Strategist'
import RadioFeed from './components/RadioFeed'
import Ask from './components/Ask'
import Historical from './components/Historical'
import CircuitMap from './components/CircuitMap'
import Schedule from './components/Schedule'

const TABS = [
  { id: 'live', label: 'Live grid' },
  { id: 'predict', label: 'Predict' },
  { id: 'react', label: 'React' },
  { id: 'strategist', label: 'Strategist' },
  { id: 'historical', label: 'Historical' },
  { id: 'schedule', label: 'Schedule' },
]

export default function App() {
  const s = useRaceStream()
  const [tab, setTab] = useState('live')

  // Auto-switch to schedule if no live race happening in real life
  useEffect(() => {
    if (s.isLiveRealLife === false && tab === 'live') {
      setTab('schedule')
    }
  }, [s.isLiveRealLife])

  return (
    <div className="layout-container">
      <header className="f1-header">
        <div>
          <h1 className="f1-title">F1 Second Screen</h1>
          <div className="f1-subtitle">
            {s.race ? `${s.race.track} GP · Lap ${s.race.lap}/${s.race.total_laps}` : 'Connecting...'}
            {s.race?.safety_car && <span className="f1-pill f1-pill-warning" style={{marginLeft: '8px'}}>Safety car</span>}
          </div>
        </div>
        <div className="f1-score-box">
          <div className="f1-score-label">Your score</div>
          <div className="f1-score-value">{s.score}</div>
        </div>
      </header>

      <div className="f1-main-grid">
        <div className="f1-column-left">
          <div className="f1-tabs">
            {TABS.map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`f1-tab ${tab === t.id ? 'active' : ''}`}
              >{t.label}</button>
            ))}
          </div>

          {tab === 'live' && (
            <>
              {!s.isLiveRealLife && <div style={{background: 'rgba(255,255,255,0.05)', padding: '12px', marginBottom: '16px', borderRadius: '8px', textAlign: 'center', color: 'var(--text-muted)'}}>Demo Mode Active (No live race today)</div>}
              <CircuitMap race={s.race} />
              <LiveGrid race={s.race} />
            </>
          )}
          {tab === 'predict' && <Predict predictions={s.predictions} settled={s.settled} score={s.score} />}
          {tab === 'react' && <React_ reactions={s.reactions} race={s.race} lastMoment={s.lastMoment} />}
          {tab === 'strategist' && <Strategist prompt={s.strategyPrompt} lastVerdict={s.lastVerdict} score={s.score} />}
          {tab === 'historical' && <Historical />}
          {tab === 'schedule' && <Schedule />}

          {tab !== 'historical' && tab !== 'schedule' && <Ask />}
        </div>

        <div>
          <RadioFeed radio={s.radio} />
        </div>
      </div>
    </div>
  )
}
