import { Fragment, useId, useState } from 'react'
import type { RateLimitState, RateLimitWindow } from '../../../../shared/rate-limit-types'
import { useSidebarAgentUsage } from './use-sidebar-agent-usage'

function UsageMeter({ value }: { value: number | undefined }) {
  return value === undefined ? <span className="ra-usage-meter" aria-hidden /> : <meter
    className="ra-usage-meter"
    min={0}
    max={100}
    low={80}
    high={95}
    optimum={0}
    value={value}
    aria-hidden
  />
}

function UsageWindow({ label, window }: { label: string; window: RateLimitWindow | null }) {
  const date = window?.resetsAt ? new Date(window.resetsAt) : null
  const reset = date && Number.isFinite(date.getTime())
    ? `${window && window.windowMinutes >= 10080 ? `${date.toLocaleDateString(undefined, { weekday: 'short' })} ` : ''}${date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })}`
    : window?.resetDescription
  return <>
    <span className="ra-usage-window">{label}</span>
    <span className="ra-usage-percent">{window ? `${Math.round(window.usedPercent)}%` : '—'}</span>
    <UsageMeter value={window?.usedPercent} />
    <span className="ra-usage-reset">{reset || '—'}</span>
  </>
}

export function SidebarAgentUsageRows({ usage }: { usage: RateLimitState | null }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return <div className="ra-usage" data-open={open}>
    <button
      type="button"
      className="ra-usage-toggle"
      aria-expanded={open}
      aria-controls={id}
      onClick={() => setOpen(!open)}
    >
      {(['claude', 'codex'] as const).map((provider) => <span key={provider} className="ra-usage-summary">
        <UsageMeter value={usage?.[provider]?.weekly?.usedPercent} />
        <span>
          {provider === 'claude' ? 'Claude' : 'Codex'}
          {' '}
          <b>{usage?.[provider]?.weekly ? `${Math.round(usage[provider]!.weekly!.usedPercent)}%` : '—'}</b>
        </span>
      </span>)}
    </button>
    <div className="ra-fold" id={id} inert={!open}>
      <div>
        {(['claude', 'codex'] as const).map((provider) => <section
          className="ra-usage-agent"
          key={provider}
          aria-label={`${provider} usage`}
          title={usage?.[provider]?.error ?? undefined}
        >
          <h2>{provider === 'claude' ? 'Claude' : 'Codex'}</h2>
          <span className="ra-usage-reset">Resets</span>
          {(['session', 'weekly'] as const).map((period) => <Fragment key={period}>
            <UsageWindow
              label={period === 'session' ? '5h' : '7d'}
              window={usage?.[provider]?.[period] ?? null}
            />
          </Fragment>)}
        </section>)}
      </div>
    </div>
  </div>
}

export function SidebarAgentUsage() {
  return <SidebarAgentUsageRows usage={useSidebarAgentUsage()} />
}
