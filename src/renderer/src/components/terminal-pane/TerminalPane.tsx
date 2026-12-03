import { useEffect, useState } from 'react'
import { useAppStore } from '@/store/index'
import { TerminalPaneSurface } from './controller/TerminalPaneSurface'
import { useWorkerTabHidden } from '../terminal/use-worker-tab-visibility' // RA: no xterm until row click.
import { TerminalRestoringPlaceholder } from './mounting/TerminalRestoringPlaceholder'
import { useTerminalPaneController } from './controller/use-terminal-pane-controller'
import { useHostTerminalScrollbackHold } from './snapshots/use-host-terminal-scrollback-hold'
import { readTerminalScrollbackRefs } from './snapshots/terminal-scrollback-ref-hydration'
import type { TerminalPaneProps } from './controller/terminal-pane-types'

function MountedTerminalPane({
  scrollbackByRef,
  ...props
}: TerminalPaneProps & {
  scrollbackByRef: Map<string, string> | undefined
}): React.JSX.Element {
  const controller = useTerminalPaneController(props, scrollbackByRef)
  useEffect(() => {
    // Let the mount effects replay before releasing the pre-mount copy.
    if (scrollbackByRef) {
      queueMicrotask(() => scrollbackByRef.clear())
    }
  }, [scrollbackByRef])
  return <TerminalPaneSurface controller={controller} />
}

function VisibleTerminalPane(props: TerminalPaneProps): React.JSX.Element {
  const holdForHostScrollback = useHostTerminalScrollbackHold(props.tabId, props.worktreeId)
  const [pending] = useState(() =>
    readTerminalScrollbackRefs(useAppStore.getState().terminalLayoutsByTabId[props.tabId])
  )
  const [scrollbackByRef, setScrollbackByRef] = useState<Map<string, string>>()
  useEffect(() => {
    let live = true
    void pending?.then((buffers) => {
      if (live) {
        setScrollbackByRef(buffers)
      }
    })
    return () => {
      live = false
    }
  }, [pending])
  return holdForHostScrollback || (pending !== null && scrollbackByRef === undefined) ? (
    <TerminalRestoringPlaceholder />
  ) : (
    <MountedTerminalPane {...props} scrollbackByRef={scrollbackByRef} />
  )
}

// RA: Mounting/unmounting the existing surface disposes its view while main retains the PTY.
export default function TerminalPane(props: TerminalPaneProps): React.JSX.Element | null {
  const hidden = useWorkerTabHidden(props.worktreeId, props.tabId)
  if (hidden) return null
  return <VisibleTerminalPane {...props} />
}
