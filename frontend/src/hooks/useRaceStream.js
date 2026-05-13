import { useEffect, useState, useRef } from 'react'

const API = import.meta.env.PROD ? '' : 'http://localhost:8000'

export function useRaceStream() {
  const [state, setState] = useState({
    race: null,
    radio: [],
    predictions: [],
    reactions: { fire: 0, shock: 0, clap: 0, boo: 0, goat: 0 },
    score: 0,
    strategyPrompt: null,
    lastVerdict: null,
    lastMoment: null,
    settled: null,
    isLiveRealLife: true, // assume true until we check
    connectionState: 'connecting', // 'connecting' | 'connected' | 'reconnecting'
  })
  const stateRef = useRef(state)
  stateRef.current = state
  const reconnectDelay = useRef(1000)
  const esRef = useRef(null)
  const unmounted = useRef(false)

  useEffect(() => {
    unmounted.current = false

    // Check real-life live status
    fetch(`${API}/state`)
      .then(r => r.json())
      .then(d => {
        if (!unmounted.current)
          setState(s => ({ ...s, isLiveRealLife: d.is_live_real_life }))
      })
      .catch(e => console.error('Failed to fetch state', e))

    function connect() {
      if (unmounted.current) return
      const es = new EventSource(`${API}/stream`)
      esRef.current = es

      es.onopen = () => {
        if (unmounted.current) return
        reconnectDelay.current = 1000
        setState(s => ({ ...s, connectionState: 'connected' }))
      }

      es.onmessage = (e) => {
        if (unmounted.current) return
        const msg = JSON.parse(e.data)
        const t = msg.type, d = msg.data
        if (t === 'race') {
          setState(s => ({ ...s, race: d.state }))
        } else if (t === 'radio') {
          setState(s => ({ ...s, radio: [{ ...d, id: Date.now() }, ...s.radio].slice(0, 6) }))
        } else if (t === 'predictions') {
          setState(s => ({ ...s, predictions: d.items }))
        } else if (t === 'reactions') {
          setState(s => ({ ...s, reactions: d.counts }))
        } else if (t === 'strategy_prompt') {
          setState(s => ({ ...s, strategyPrompt: d }))
        } else if (t === 'strategy_verdict') {
          setState(s => ({ ...s, lastVerdict: d, score: d.total_score, strategyPrompt: null }))
        } else if (t === 'moment_explained') {
          setState(s => ({ ...s, lastMoment: d.text }))
        } else if (t === 'predictions_settled') {
          setState(s => ({ ...s, settled: d.results, score: d.total_score }))
        }
      }

      es.onerror = () => {
        es.close()
        if (unmounted.current) return
        setState(s => ({ ...s, connectionState: 'reconnecting' }))
        const delay = reconnectDelay.current
        reconnectDelay.current = Math.min(delay * 2, 30000)
        setTimeout(connect, delay)
      }
    }

    connect()

    return () => {
      unmounted.current = true
      esRef.current?.close()
    }
  }, [])

  return state
}

export const api = {
  ask: (question) => fetch(`${API}/ask`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question })
  }).then(r => r.json()),

  explainDriver: (driver_code) => fetch(`${API}/explain-driver`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ driver_code })
  }).then(r => r.json()),

  strategy: (driver, action) => fetch(`${API}/strategy`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ driver, action })
  }).then(r => r.json()),

  predict: (prediction_id) => fetch(`${API}/predict`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prediction_id })
  }).then(r => r.json()),

  react: (reaction) => fetch(`${API}/react`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reaction })
  }).then(r => r.json()),

  getHistoricalSession: (year, location, session_type = 'Race') => fetch(`${API}/historical/session`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ year, location, session_type })
  }).then(r => r.json()),

  getHistoricalTelemetry: (year, location, driver_code, session_type = 'Race') => fetch(`${API}/historical/telemetry`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ year, location, session_type, driver_code })
  }).then(r => r.json()),

  getSchedule: () => fetch(`${API}/schedule`).then(r => r.json()),
}
