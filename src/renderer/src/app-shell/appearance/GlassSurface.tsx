import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { attachGlassRenderer, GLASS_BORDER_RADIUS } from './glass-renderer'

type RegisterPanel = (element: HTMLElement) => () => void

const GlassContext = createContext<{ register: RegisterPanel; failed: boolean } | null>(null)
const FRAME_STYLE = { borderRadius: GLASS_BORDER_RADIUS }

export function PaintedGlass({
  backdrop,
  children
}: {
  backdrop: HTMLImageElement | null
  children: ReactNode
}): React.JSX.Element {
  const enabled = backdrop !== null
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<ReturnType<typeof attachGlassRenderer>>(null)
  const [panels] = useState(() => new Set<HTMLElement>())
  const [failed, setFailed] = useState(false)

  const register: RegisterPanel = useCallback(
    (element) => {
      panels.add(element)
      rendererRef.current?.observe(element)
      return () => {
        panels.delete(element)
        rendererRef.current?.unobserve(element)
      }
    },
    [panels]
  )
  const context = useMemo(
    () => (enabled ? { register, failed } : null),
    [enabled, register, failed]
  )

  useLayoutEffect(() => {
    if (!enabled) {
      setFailed(false)
      return undefined
    }
    const canvas = canvasRef.current
    if (failed || !canvas) {
      return undefined
    }
    const renderer = attachGlassRenderer(canvas, () => setFailed(true))
    if (!renderer) {
      setFailed(true)
      return undefined
    }
    rendererRef.current = renderer
    panels.forEach(renderer.observe)
    return () => {
      rendererRef.current = null
      renderer.dispose()
    }
  }, [enabled, failed, panels])

  useLayoutEffect(() => {
    if (backdrop) {
      rendererRef.current?.setBackdrop(backdrop)
    }
  }, [backdrop])

  return (
    <GlassContext.Provider value={context}>
      {enabled && !failed ? (
        <div className="painted-glass" aria-hidden="true">
          <canvas ref={canvasRef} />
        </div>
      ) : null}
      {children}
    </GlassContext.Provider>
  )
}

export function GlassSurface(): React.JSX.Element | null {
  const context = useContext(GlassContext)
  const ref = useRef<HTMLDivElement>(null)
  const register = context?.register
  useLayoutEffect(() => {
    if (ref.current && register) {
      return register(ref.current)
    }
    return undefined
  }, [register])
  if (!context) {
    return null
  }
  return (
    <div
      ref={ref}
      className="glass-surface"
      style={FRAME_STYLE}
      data-fallback={context.failed || undefined}
      aria-hidden
    >
      <span className="glass-surface-frame" />
    </div>
  )
}
