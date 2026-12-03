export function crossfadeGlass(
  wallpaper: HTMLImageElement,
  canvas: HTMLCanvasElement,
  hasPrevious: boolean
): (() => void) | undefined {
  const wallpaperFade = wallpaper.getAnimations()[0]
  const duration = wallpaperFade?.effect?.getTiming().duration
  if (!wallpaperFade || typeof duration !== 'number') {
    return
  }

  const outgoing = hasPrevious ? document.createElement('canvas') : null
  if (outgoing) {
    outgoing.className = 'painted-glass-outgoing'
    outgoing.width = canvas.width
    outgoing.height = canvas.height
    outgoing.getContext('2d')?.drawImage(canvas, 0, 0)
    canvas.after(outgoing)
  }
  const fade = (outgoing ?? canvas).animate(
    outgoing ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }],
    duration
  )
  if (wallpaperFade.startTime !== null) {
    fade.startTime = wallpaperFade.startTime
  }
  const release = () => {
    if (fade.onfinish === null) {
      return
    }
    fade.onfinish = null
    fade.oncancel = null
    fade.cancel()
    if (outgoing) {
      outgoing.width = 0
      outgoing.height = 0
      outgoing.remove()
    }
  }
  fade.onfinish = release
  fade.oncancel = release
  return release
}
