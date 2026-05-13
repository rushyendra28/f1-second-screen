import { useEffect, useRef, useState } from 'react'

const TEAM_COLORS = {
  "MCL": "#FF8000", "RBR": "#1E3A8A", "FER": "#DC2626",
  "MER": "#06B6D4", "AST": "#065F46", "ALP": "#0EA5E9",
}

// Monaco GP simplified authentic path
const MONACO_PATH = "M 220 90 L 260 85 C 280 80 280 60 260 45 L 230 35 C 210 25 190 40 170 55 L 150 65 L 140 65 C 130 65 120 85 140 95 L 90 90 C 70 85 65 105 85 110 L 50 110 C 35 110 35 90 50 85 L 30 80 C 15 75 15 60 30 60 C 40 60 45 75 60 75 L 80 75 C 90 75 95 65 105 65 L 130 60 C 150 55 170 45 190 35 C 210 25 240 15 260 25 C 280 35 295 65 270 85 C 250 100 230 100 220 90 Z"

function DriverDot({ driver, trackRef, baseLapTime }) {
  const [pos, setPos] = useState({ x: 0, y: 0 })

  useEffect(() => {
    if (!trackRef.current) return
    const track = trackRef.current
    const length = track.getTotalLength()
    
    // Gap to leader modulo lap time gives distance behind
    const gap = parseFloat(driver.gap_to_leader)
    const behindSeconds = gap % baseLapTime
    const progress = 1.0 - (behindSeconds / baseLapTime)
    
    try {
      const point = track.getPointAtLength(progress * length)
      setPos({ x: point.x, y: point.y })
    } catch (e) {
      // fallback
    }
  }, [driver.gap_to_leader, baseLapTime, trackRef])

  return (
    <g style={{ transition: 'all 0.5s linear' }} transform={`translate(${pos.x}, ${pos.y})`}>
      <circle 
        r="5" 
        fill={TEAM_COLORS[driver.team] || '#fff'} 
        stroke="#121212"
        strokeWidth="1.5"
      />
      <text 
        x="0" 
        y="-8" 
        fill="white" 
        fontSize="9" 
        textAnchor="middle" 
        fontFamily="var(--font-mono)"
        style={{ textShadow: '0 1px 3px black', fontWeight: 'bold' }}
      >
        {driver.code}
      </text>
    </g>
  )
}

export default function CircuitMap({ race }) {
  const trackRef = useRef(null)
  const [pathReady, setPathReady] = useState(false)

  useEffect(() => {
    if (trackRef.current) setPathReady(true)
  }, [race?.circuit_layout])

  if (!race || !race.drivers) return null

  const layout = race.circuit_layout || []
  
  // FastF1 Y coordinates usually go North (up), but SVG Y goes down. We flip Y.
  const flipped = layout.map(p => ({ x: p.x, y: -p.y }))

  // Default Monaco fallback if no layout
  const hasLayout = flipped.length > 0
  
  let viewBox = "0 0 320 130"
  let d = ""
  let strokeWidthBase = 100

  if (hasLayout) {
    const minX = Math.min(...flipped.map(p => p.x))
    const maxX = Math.max(...flipped.map(p => p.x))
    const minY = Math.min(...flipped.map(p => p.y))
    const maxY = Math.max(...flipped.map(p => p.y))
    
    const width = maxX - minX
    const height = maxY - minY
    const paddingX = width * 0.1
    const paddingY = height * 0.1

    viewBox = `${minX - paddingX} ${minY - paddingY} ${width + 2*paddingX} ${height + 2*paddingY}`
    d = `M ${flipped[0].x} ${flipped[0].y} ` + flipped.slice(1).map(p => `L ${p.x} ${p.y}`).join(' ') + ' Z'
    strokeWidthBase = Math.max(width, height)
  }

  const BASE_LAP_TIME = 78.5

  return (
    <div className="f1-card" style={{ marginBottom: '16px' }}>
      <div className="f1-card-title">{race.track} <span className="f1-card-subtitle">Live GPS</span></div>
      
      <div style={{ position: 'relative', width: '100%', height: '160px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {!hasLayout ? (
          <div style={{color: 'var(--text-muted)'}}>Loading Track Layout...</div>
        ) : (
          <svg viewBox={viewBox} style={{ width: '100%', height: '100%' }}>
            <path 
              d={d}
              fill="none" 
              stroke="rgba(255, 255, 255, 0.15)" 
              strokeWidth={strokeWidthBase * 0.03}
              strokeLinejoin="round"
            />
            <path 
              ref={trackRef}
              d={d}
              fill="none" 
              stroke="var(--f1-red)" 
              strokeWidth={strokeWidthBase * 0.008}
              strokeLinejoin="round"
            />
            
            {pathReady && race.drivers.map(d => (
              <DriverDot key={d.code} driver={d} trackRef={trackRef} baseLapTime={BASE_LAP_TIME} />
            ))}
          </svg>
        )}
      </div>
    </div>
  )
}
