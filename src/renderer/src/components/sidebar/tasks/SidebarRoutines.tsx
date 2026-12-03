import { useCallback, useEffect, useRef, useState } from 'react'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'
import type { RaRoutine } from '../../../../../shared/ra-routines'

export default function SidebarRoutines({ active }: { active: boolean }): React.JSX.Element {
  const api = window.api && 'raRoutines' in window.api ? window.api.raRoutines : undefined
  const [routines, setRoutines] = useState<RaRoutine[]>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const mounted = useRef(false)
  const busy = useRef(false)
  const readVersion = useRef(0)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const report = useCallback((reason: unknown) => {
    if (mounted.current) setError(readIpcErrorDetail(reason) ?? String(reason))
  }, [])
  const refresh = useCallback(async () => {
    if (!api) return
    const version = ++readVersion.current
    try {
      const result = await api.list()
      if (mounted.current && version === readVersion.current) {
        setRoutines(result)
        setError('')
      }
    } catch (reason) {
      if (version === readVersion.current) report(reason)
    }
  }, [api, report])
  useEffect(() => {
    if (!active) return
    void refresh()
    const onFocus = () => { if (!busy.current) void refresh() }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refresh, active])
  async function toggle(routine: RaRoutine): Promise<void> {
    if (!api || busy.current) return
    busy.current = true
    readVersion.current += 1
    setPending(routine.name)
    try {
      await api.setEnabled(routine.name, routine.state === 'Disabled')
      await refresh()
    } catch (reason) { report(reason) }
    finally { busy.current = false; if (mounted.current) setPending(null) }
  }
  if (!api) return <p className="ra-empty">Routines are available on the Windows desktop.</p>
  return <>
    {error ? <div role="alert" className="ra-error">
      {error}
      <button type="button" onClick={() => void refresh()}>Retry</button>
    </div> : null}
    {!routines && !error ? <p className="ra-empty">Loading routines…</p> : null}
    {routines?.length === 0 ? <p className="ra-empty">No routines yet.</p> : null}
    {routines?.map((routine) => <div className="ra-routine" key={routine.name}>
      <div className="min-w-0">
        <div className="truncate" title={routine.name}>{routine.name}</div>
        <div className="ra-routine-when">
          {routine.days.join(',') === 'daily' ? 'Every day' : routine.days.join(', ')}
          {' '}
          {routine.at}
          <br />
          {routine.state === 'missing' ? 'Schedule unavailable' : routine.state === 'Disabled' ? 'Off' : `Next ${routine.next || 'unavailable'}`}
        </div>
      </div>
      <label className="ra-switch">
        <input
          type="checkbox"
          role="switch"
          aria-label={`Enable ${routine.name}`}
          checked={routine.state !== 'Disabled' && routine.state !== 'missing'}
          disabled={pending !== null || routine.state === 'missing'}
          onChange={() => void toggle(routine)}
        />
        <span />
      </label>
    </div>)}
    <button type="button" className="ra-new-routine" aria-label="New routine (coming soon)">+ New routine</button>
  </>
}
