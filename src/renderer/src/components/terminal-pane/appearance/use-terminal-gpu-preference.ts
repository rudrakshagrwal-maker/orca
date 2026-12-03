import { useContext, useEffect } from 'react'
import { PaintedBackdropContext } from '@/app-shell/appearance/painted-background'
import type { UseTerminalPaneLifecycleDeps } from '../mounting/terminal-pane-lifecycle-types'

export function useTerminalGpuPreference(
  deps: Pick<UseTerminalPaneLifecycleDeps, 'managerRef' | 'settings'>
): void {
  const paintedBackgroundActive = useContext(PaintedBackdropContext) !== null
  // Reapply to mounted panes when the backdrop changes WebGL eligibility.
  useEffect(() => {
    deps.managerRef.current?.setTerminalGpuAcceleration(
      deps.settings?.terminalGpuAcceleration ?? 'auto'
    )
  }, [deps.settings?.terminalGpuAcceleration, deps.managerRef, paintedBackgroundActive])
}
