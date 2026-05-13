import { useState } from 'react'
import { api } from '../hooks/useRaceStream'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'

const YEARS = [2024, 2023, 2022, 2021, 2020]
const LOCATIONS = [
  "Bahrain", "Saudi Arabia", "Australia", "Japan", "Miami", "Emilia Romagna", 
  "Monaco", "Canada", "Spain", "Austria", "Great Britain", "Hungary", "Belgium", 
  "Netherlands", "Italy", "Azerbaijan", "Singapore", "United States", "Mexico", 
  "Brazil", "Las Vegas", "Qatar", "Abu Dhabi"
]

function StaticCircuitMap({ layout }) {
  if (!layout || layout.length === 0) {
    return <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '40px' }}>Layout unavailable</div>
  }

  // FastF1 Y coordinates usually go North (up), but SVG Y goes down. We flip Y.
  const flipped = layout.map(p => ({ x: p.x, y: -p.y }))

  const minX = Math.min(...flipped.map(p => p.x))
  const maxX = Math.max(...flipped.map(p => p.x))
  const minY = Math.min(...flipped.map(p => p.y))
  const maxY = Math.max(...flipped.map(p => p.y))
  
  const width = maxX - minX
  const height = maxY - minY
  const paddingX = width * 0.1
  const paddingY = height * 0.1

  const viewBox = `${minX - paddingX} ${minY - paddingY} ${width + 2*paddingX} ${height + 2*paddingY}`
  const d = `M ${flipped[0].x} ${flipped[0].y} ` + flipped.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ') + ' Z'

  const strokeWidthBase = Math.max(width, height)
  
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg viewBox={viewBox} style={{ width: '100%', height: '100%' }}>
        <path 
          d={d}
          fill="none" 
          stroke="rgba(255, 255, 255, 0.15)" 
          strokeWidth={strokeWidthBase * 0.03}
          strokeLinejoin="round"
        />
        <path 
          d={d}
          fill="none" 
          stroke="var(--f1-red)" 
          strokeWidth={strokeWidthBase * 0.008}
          strokeLinejoin="round"
        />
        <circle cx={flipped[0].x} cy={flipped[0].y} r={strokeWidthBase * 0.015} fill="white" />
      </svg>
    </div>
  )
}

export default function Historical() {
  const [year, setYear] = useState('2023')
  const [location, setLocation] = useState('Las Vegas')
  const [session, setSession] = useState(null)
  const [loadingSession, setLoadingSession] = useState(false)
  
  const [selectedDriverCode, setSelectedDriverCode] = useState(null)
  const [telemetryData, setTelemetryData] = useState(null)
  const [loadingTelemetry, setLoadingTelemetry] = useState(false)
  const [error, setError] = useState('')

  async function loadSession() {
    setLoadingSession(true)
    setError('')
    setSession(null)
    setTelemetryData(null)
    setSelectedDriverCode(null)
    
    try {
      const res = await api.getHistoricalSession(parseInt(year), location)
      if (res.error) throw new Error(res.error)
      setSession(res)
    } catch (e) {
      setError(e.message)
    }
    setLoadingSession(false)
  }

  async function loadTelemetry(driverCode) {
    setSelectedDriverCode(driverCode)
    setLoadingTelemetry(true)
    setTelemetryData(null)
    setError('')
    
    try {
      const res = await api.getHistoricalTelemetry(parseInt(year), location, driverCode)
      if (res.error) throw new Error(res.error)
      
      const chartData = res.telemetry.distance.map((d, i) => ({
        distance: Math.round(d),
        speed: res.telemetry.speed[i],
        throttle: res.telemetry.throttle[i],
        brake: res.telemetry.brake[i] ? 100 : 0, 
        rpm: res.telemetry.rpm[i],
        gear: res.telemetry.gear[i]
      }))
      
      setTelemetryData({ ...res, chartData })
    } catch (e) {
      setError(e.message)
    }
    setLoadingTelemetry(false)
  }

  const selectedDriver = session?.drivers.find(d => d.code === selectedDriverCode)

  return (
    <div className="f1-card" style={{gridColumn: '1 / -1'}}>
      <div className="f1-card-title">
        Historical Data Vault
        <span className="f1-card-subtitle">Telemetry & Results</span>
      </div>
      
      <div style={{display: 'flex', gap: '8px', marginBottom: '16px'}}>
        <select value={year} onChange={e => setYear(e.target.value)} className="f1-input" style={{maxWidth: '120px'}}>
          {YEARS.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={location} onChange={e => setLocation(e.target.value)} className="f1-input">
          {LOCATIONS.map(loc => <option key={loc} value={loc}>{loc}</option>)}
        </select>
        <button onClick={loadSession} disabled={loadingSession} className="f1-btn f1-btn-primary">
          {loadingSession ? 'Loading (Takes ~10s)...' : 'Load Session'}
        </button>
      </div>

      {error && <div style={{color: 'var(--f1-red)', marginBottom: '16px', fontSize: '0.9rem'}}>{error}</div>}

      {session && (
        <div style={{animation: 'slidein 0.3s ease-out'}}>
          <h3 style={{marginBottom: '12px', color: 'var(--text-main)'}}>{session.event} ({session.date}) - Final Classification</h3>
          
          <div style={{display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'flex-start'}}>
            {/* Left Column: Circuit Map & Grid */}
            <div style={{flex: '1 1 300px'}}>
              
              {/* Circuit Map */}
              <div style={{background: 'rgba(0,0,0,0.2)', padding: '16px', borderRadius: '8px', marginBottom: '16px', height: '140px'}}>
                 <div style={{fontWeight: 600, fontSize: '0.9rem', marginBottom: '4px', color: 'var(--text-muted)'}}>Circuit Layout</div>
                 <StaticCircuitMap layout={session.circuit_layout} />
              </div>
              
              <div className="f1-driver-list" style={{maxHeight: '400px', overflowY: 'auto'}}>
                <div className="f1-driver-row header" style={{gridTemplateColumns: '30px 1fr 60px'}}>
                  <span className="f1-pos">P</span>
                  <span>Driver</span>
                  <span style={{textAlign: 'right'}}>Points</span>
                </div>
                {session.drivers.map(d => (
                  <button 
                    key={d.code} 
                    onClick={() => loadTelemetry(d.code)}
                    className={`f1-driver-row ${selectedDriverCode === d.code ? 'selected' : ''}`}
                    style={{gridTemplateColumns: '30px 1fr 60px'}}
                  >
                    <span className="f1-pos">{d.position}</span>
                    <span className="f1-driver-name">
                      <span className="f1-code">{d.code}</span>
                      <span className="f1-name">{d.name}</span>
                    </span>
                    <span style={{textAlign: 'right', fontWeight: 'bold'}}>{d.points}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Right Column: Telemetry & Highlights */}
            <div style={{flex: '2 1 500px', display: 'flex', flexDirection: 'column', gap: '16px'}}>
              
              {/* Highlights Video */}
              {session.video_id && (
                <div style={{background: 'rgba(0,0,0,0.2)', padding: '16px', borderRadius: '8px'}}>
                  <div style={{fontWeight: 600, fontSize: '1.1rem', marginBottom: '12px', display: 'flex', alignItems: 'center'}}>
                    <div style={{width: '8px', height: '8px', background: 'var(--f1-red)', borderRadius: '50%', marginRight: '8px'}}></div>
                    Official Match Highlights
                  </div>
                  <div style={{position: 'relative', width: '100%', paddingBottom: '56.25%', borderRadius: '8px', overflow: 'hidden'}}>
                    <iframe 
                      style={{position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 'none'}}
                      src={`https://www.youtube.com/embed/${session.video_id}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" 
                      allowFullScreen
                    ></iframe>
                  </div>
                </div>
              )}

              {/* Telemetry Panel */}
              <div style={{background: 'rgba(0,0,0,0.2)', padding: '16px', borderRadius: '8px'}}>
                {!selectedDriverCode && <div style={{color: 'var(--text-muted)'}}>Select a driver to view their detailed session data and telemetry.</div>}
                {loadingTelemetry && <div style={{color: 'var(--text-main)'}}>Downloading telemetry for {selectedDriverCode}...</div>}
                
                {selectedDriver && telemetryData && !loadingTelemetry && (
                  <div style={{animation: 'slidein 0.3s ease-out'}}>
                    <div style={{marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.1)'}}>
                      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '8px'}}>
                        <div>
                          <div style={{fontSize: '1.5rem', fontWeight: 700}}>{selectedDriver.name}</div>
                          <div style={{color: 'var(--text-muted)'}}>{selectedDriver.team}</div>
                        </div>
                        <div style={{textAlign: 'right'}}>
                          <div style={{fontSize: '1.5rem', fontFamily: 'var(--font-mono)', color: 'var(--f1-red)', fontWeight: 'bold'}}>
                            {telemetryData.fastest_lap_time.toFixed(3)}s
                          </div>
                          <div style={{color: 'var(--text-muted)', fontSize: '0.8rem', textTransform: 'uppercase'}}>Fastest Lap</div>
                        </div>
                      </div>
                      
                      <div style={{display: 'flex', gap: '20px', fontFamily: 'var(--font-mono)', fontSize: '0.9rem'}}>
                        <div><span style={{color: 'var(--text-muted)'}}>FINISH: </span>P{selectedDriver.position}</div>
                        <div><span style={{color: 'var(--text-muted)'}}>START: </span>P{selectedDriver.grid}</div>
                        <div><span style={{color: 'var(--text-muted)'}}>POINTS: </span>{selectedDriver.points}</div>
                        <div>
                          <span style={{color: 'var(--text-muted)'}}>PROG: </span>
                          <span style={{color: selectedDriver.position < selectedDriver.grid ? 'var(--f1-green)' : selectedDriver.position > selectedDriver.grid ? 'var(--f1-red)' : 'white'}}>
                            {selectedDriver.position === selectedDriver.grid ? '-' : selectedDriver.position < selectedDriver.grid ? `+${selectedDriver.grid - selectedDriver.position}` : `-${selectedDriver.position - selectedDriver.grid}`}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div style={{marginBottom: '8px', fontWeight: 600}}>Telemetry (Fastest Lap)</div>
                    <div style={{height: '250px', width: '100%'}}>
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={telemetryData.chartData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                          <XAxis dataKey="distance" stroke="rgba(255,255,255,0.5)" tick={{fill: '#9ca3af', fontSize: 12}} />
                          <YAxis yAxisId="left" stroke="rgba(255,255,255,0.5)" tick={{fill: '#9ca3af', fontSize: 12}} domain={['dataMin', 'dataMax']} />
                          <YAxis yAxisId="right" orientation="right" stroke="rgba(255,255,255,0.5)" tick={{fill: '#9ca3af', fontSize: 12}} domain={[0, 100]} />
                          <Tooltip contentStyle={{backgroundColor: '#121212', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px'}} />
                          <Legend wrapperStyle={{fontSize: '12px'}} />
                          <Line yAxisId="left" type="monotone" dataKey="speed" stroke="#e10600" dot={false} strokeWidth={2} name="Speed (km/h)" />
                          <Line yAxisId="left" type="monotone" dataKey="rpm" stroke="#0ea5e9" dot={false} strokeWidth={2} name="RPM" />
                          <Line yAxisId="right" type="monotone" dataKey="throttle" stroke="#00ff64" dot={false} strokeWidth={1} name="Throttle %" />
                          <Line yAxisId="right" type="stepAfter" dataKey="brake" stroke="#ff8000" dot={false} strokeWidth={1} name="Brake" />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
