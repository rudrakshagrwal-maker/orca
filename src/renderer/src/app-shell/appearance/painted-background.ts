import { createContext, useEffect, useState, type RefObject } from 'react'
import { pickPaintedBackground } from './pick-painted-background'

const ROTATION_MS = 60 * 60 * 1000
const PAINTED_BACKGROUND_FADE_MS = 2000
export const PaintedBackdropContext = createContext<HTMLImageElement | null>(null)

export function isPaintedTerminal(container: HTMLElement | null): boolean {
  return Boolean(container?.closest('[data-painted-background] .workspace-main-panel'))
}

export function usePaintedBackground(
  enabled: boolean,
  layerRef: RefObject<HTMLDivElement | null>
): HTMLImageElement | null {
  const [backdrop, setBackdrop] = useState<HTMLImageElement | null>(null)

  useEffect(() => {
    const api = window.api?.paintedBackground
    const layer = layerRef.current
    if (!enabled || !api || !layer) {
      return undefined
    }
    let stopped = false
    let loading = false
    let current: { name: string; image: HTMLImageElement } | null = null

    const rotate = async (): Promise<void> => {
      if (loading) {
        return
      }
      loading = true
      try {
        const names = await api.list()
        if (stopped) {
          return
        }
        if (names.length === 0) {
          layer.replaceChildren()
          current = null
          setBackdrop(null)
          return
        }
        let candidates = names
        let name = pickPaintedBackground(candidates, current?.name ?? null)
        while (name !== null && !stopped) {
          try {
            const src = await api.read(name)
            if (src && !stopped) {
              const image = new Image()
              image.alt = ''
              image.decoding = 'async'
              image.src = src
              await image.decode()
              if (stopped) {
                return
              }
              const previous = current?.image
              layer.append(image)
              const fade = image.animate(
                [{ opacity: 0 }, { opacity: 1 }],
                PAINTED_BACKGROUND_FADE_MS
              )
              fade.onfinish = () => previous?.remove()
              current = { name, image }
              setBackdrop(image)
              return
            }
          } catch {
            // A file can disappear or fail to decode between the listing and the load.
          }
          candidates = candidates.filter((candidate) => candidate !== name)
          name = pickPaintedBackground(candidates, current?.name ?? null)
        }
      } catch (error) {
        console.warn('[painted background] Unable to list images', error)
      } finally {
        loading = false
      }
    }

    void rotate()
    const interval = window.setInterval(() => void rotate(), ROTATION_MS)
    return () => {
      stopped = true
      window.clearInterval(interval)
      layer.replaceChildren()
      setBackdrop(null)
    }
  }, [enabled, layerRef])

  return enabled ? backdrop : null
}
