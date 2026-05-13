export default function RadioFeed({ radio }) {
  return (
    <div className="f1-card">
      <div style={{display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px'}}>
        <span style={{display: 'block', height: '8px', width: '8px', borderRadius: '50%', backgroundColor: 'var(--f1-red)', animation: 'pulse-glow 2s infinite'}} />
        <h2 className="f1-card-title" style={{marginBottom: 0}}>Team radio</h2>
        <span className="f1-card-subtitle" style={{marginLeft: 'auto'}}>Engineer agent · live</span>
      </div>
      {!radio.length ? (
        <div style={{fontSize: '0.85rem', color: 'var(--text-muted)'}}>Engineer agent listening...</div>
      ) : (
        <div style={{display: 'flex', flexDirection: 'column', gap: '8px'}}>
          {radio.map(r => (
            <div key={r.id} style={{fontSize: '0.9rem', borderLeft: '2px solid var(--border-subtle)', paddingLeft: '12px', paddingBottom: '4px', paddingTop: '4px', animation: 'slidein 0.3s ease-out'}}>
              <div style={{fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '2px'}}>Lap {r.lap}</div>
              <div>{r.text}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
