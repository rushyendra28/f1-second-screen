import { useState, useEffect } from 'react'
import { api } from '../hooks/useRaceStream'

export default function Schedule() {
  const [scheduleData, setScheduleData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function load() {
      try {
        const res = await api.getSchedule()
        if (res.error) throw new Error(res.error)
        setScheduleData(res)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  if (loading) {
    return <div className="f1-card" style={{gridColumn: '1 / -1', textAlign: 'center'}}>Loading Season Schedule...</div>
  }

  if (error) {
    return <div className="f1-card" style={{gridColumn: '1 / -1', color: 'var(--f1-red)'}}>{error}</div>
  }

  if (!scheduleData) return null

  // Find the next upcoming race
  const nextRaceIndex = scheduleData.events.findIndex(e => e.is_upcoming)
  const nextRace = nextRaceIndex >= 0 ? scheduleData.events[nextRaceIndex] : null

  return (
    <div className="f1-card" style={{gridColumn: '1 / -1'}}>
      <div className="f1-card-title">
        {scheduleData.year} Season Schedule
        <span className="f1-card-subtitle">Official Race Calendar</span>
      </div>

      {nextRace && (
        <div style={{
          background: 'rgba(225, 6, 0, 0.1)', 
          borderLeft: '4px solid var(--f1-red)', 
          padding: '16px', 
          marginBottom: '20px', 
          borderRadius: '4px'
        }}>
          <div style={{color: 'var(--f1-red)', fontWeight: 'bold', fontSize: '0.9rem', marginBottom: '4px', textTransform: 'uppercase'}}>Next Up</div>
          <div style={{fontSize: '1.4rem', fontWeight: 700}}>{nextRace.name}</div>
          <div style={{fontFamily: 'var(--font-mono)', marginTop: '4px'}}>
            {nextRace.date} • {nextRace.location}, {nextRace.country}
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '16px' }}>
        {scheduleData.events.map((event, i) => (
          <div 
            key={event.round} 
            style={{
              padding: '12px',
              background: 'rgba(255,255,255,0.03)',
              borderRadius: '6px',
              border: event.is_upcoming && i === nextRaceIndex ? '1px solid rgba(225, 6, 0, 0.5)' : '1px solid rgba(255,255,255,0.05)',
              opacity: event.is_upcoming ? 1 : 0.6
            }}
          >
            <div style={{display: 'flex', justifyContent: 'space-between', marginBottom: '8px'}}>
              <span style={{color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.8rem'}}>ROUND {event.round}</span>
              <span style={{fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: event.is_upcoming ? 'var(--text-main)' : 'var(--text-muted)'}}>{event.date}</span>
            </div>
            <div style={{fontWeight: 600, fontSize: '1.1rem'}}>{event.name}</div>
            <div style={{fontSize: '0.9rem', color: 'var(--text-muted)'}}>{event.location}, {event.country}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
