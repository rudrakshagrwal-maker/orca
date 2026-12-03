import { autoUpdate } from '@floating-ui/dom'
import { compileGlass, createGlassTexture, displacementMapUrl } from './glass-shader'
import { planGlassTextureAtlas, type GlassTextureAtlas } from './glass-texture-atlas'
import { crossfadeGlass } from './glass-crossfade'

export const GLASS_BORDER_RADIUS = 16
const DISPLACE = 2.5
const DISTORTION_SCALE = -160
const SATURATION = 1.15

type PanelMap = {
  size: string
  pending?: HTMLImageElement
  image?: HTMLImageElement
  revision: number
  stopWatchingPosition: () => void
}

type VisiblePanel = {
  box: DOMRect
  layoutWidth: number
  layoutHeight: number
  map: HTMLImageElement
}

type GlassRenderer = {
  observe: (panel: HTMLElement) => void
  unobserve: (panel: HTMLElement) => void
  setBackdrop: (image: HTMLImageElement) => void
  dispose: () => void
}

function clipOutgoingFrame(
  canvas: HTMLCanvasElement,
  panels: readonly VisiblePanel[],
  screen: DOMRect
): void {
  if (!canvas.nextElementSibling) {
    return
  }
  const outline = panels.map(({ box }) => {
    const x = box.left - screen.left
    const y = box.top - screen.top
    const right = x + box.width
    const bottom = y + box.height
    const radius = Math.min(GLASS_BORDER_RADIUS, box.width / 2, box.height / 2)
    const corner = `A ${radius} ${radius} 0 0 1`
    return [
      `M ${x + radius} ${y} H ${right - radius} ${corner} ${right} ${y + radius}`,
      `V ${bottom - radius} ${corner} ${right - radius} ${bottom}`,
      `H ${x + radius} ${corner} ${x} ${bottom - radius}`,
      `V ${y + radius} ${corner} ${x + radius} ${y} Z`
    ].join(' ')
  }).join(' ')
  canvas.parentElement?.style.setProperty('--painted-glass-clip', `path("${outline || 'M 0 0 Z'}")`)
}

export function attachGlassRenderer(
  canvas: HTMLCanvasElement,
  onFailure: () => void
): GlassRenderer | null {
  const context = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    // Preserve the last paint for the one outgoing snapshot at the next wallpaper change.
    preserveDrawingBuffer: true
  })
  if (!context) {
    return null
  }
  const gl = context
  const program = compileGlass(gl)
  if (!program) {
    return null
  }
  const texture = createGlassTexture(gl)
  const vao = gl.createVertexArray()
  const buffer = gl.createBuffer()

  function releaseGpu(): void {
    gl.deleteTexture(texture)
    gl.deleteBuffer(buffer)
    gl.deleteVertexArray(vao)
    gl.deleteProgram(program)
  }

  if (!texture || !vao || !buffer) {
    releaseGpu()
    return null
  }

  gl.useProgram(program)
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const uniforms = {
    atlas: uniform('uAtlasSize'),
    wallpaper: uniform('uWallpaperSize'),
    mapOrigin: uniform('uMapOrigin'),
    mapSize: uniform('uMapSize'),
    viewport: uniform('uViewportOrigin'),
    canvas: uniform('uCanvas'),
    size: uniform('uSize'),
    origin: uniform('uOrigin'),
    step: uniform('uStep'),
    lod: uniform('uLod'),
    radius: uniform('uRadius')
  }
  gl.uniform1i(uniform('uAtlas'), 0)
  gl.uniform3f(uniform('uScale'), DISTORTION_SCALE, DISTORTION_SCALE + 10, DISTORTION_SCALE + 20)
  gl.uniform1f(uniform('uSpread'), DISPLACE)
  gl.uniform1f(uniform('uSaturation'), SATURATION)

  const maxTextureSize: number = gl.getParameter(gl.MAX_TEXTURE_SIZE)
  const panels = new Map<HTMLElement, PanelMap>()
  const mapCanvas = document.createElement('canvas')
  const mapContext = mapCanvas.getContext('2d')
  let backdrop: HTMLImageElement | undefined
  let uploaded: HTMLImageElement | undefined
  let atlas: GlassTextureAtlas | undefined
  let releaseFade: (() => void) | undefined
  let drawn = ''
  let frame = 0
  let stopped = false

  function wake(): void {
    if (!frame && !document.hidden && !stopped) {
      frame = requestAnimationFrame(draw)
    }
  }

  function stopMap(panel: PanelMap): void {
    if (panel.pending) {
      panel.pending.onload = null
      panel.pending.onerror = null
      panel.pending = undefined
    }
  }

  function requestMap(panel: PanelMap, width: number, height: number): void {
    const size = `${width}x${height}`
    if (size === panel.size) {
      return
    }
    stopMap(panel)
    panel.size = size
    const image = new Image()
    panel.pending = image
    image.onload = () => {
      stopMap(panel)
      panel.image = image
      panel.revision++
      wake()
    }
    image.onerror = onFailure
    image.src = displacementMapUrl(width, height, GLASS_BORDER_RADIUS)
  }

  function draw(): void {
    frame = 0
    const image = backdrop
    if (stopped || document.hidden || !image) {
      return
    }
    const screen = canvas.getBoundingClientRect()
    const wallpaper = image.getBoundingClientRect()
    if (!screen.width || !screen.height || !wallpaper.width || !wallpaper.height) {
      return
    }
    const ratio = Math.min(2, window.devicePixelRatio)
    const width = Math.max(1, Math.round(screen.width * ratio))
    const height = Math.max(1, Math.round(screen.height * ratio))
    const visible: VisiblePanel[] = []
    const signature = [
      width,
      height,
      screen.left,
      screen.top,
      wallpaper.left,
      wallpaper.top,
      wallpaper.width,
      wallpaper.height
    ]
    for (const [panel, map] of panels) {
      const box = panel.getBoundingClientRect()
      const { offsetWidth: layoutWidth, offsetHeight: layoutHeight } = panel
      if (
        !layoutWidth ||
        !layoutHeight ||
        !box.width ||
        !box.height ||
        box.right <= screen.left ||
        box.left >= screen.right ||
        box.bottom <= screen.top ||
        box.top >= screen.bottom
      ) {
        continue
      }
      requestMap(map, layoutWidth, layoutHeight)
      signature.push(box.left, box.top, box.width, box.height, layoutWidth, layoutHeight, map.revision)
      if (map.image) {
        visible.push({ box, layoutWidth, layoutHeight, map: map.image })
      }
    }
    const nextSignature = signature.join('|')
    if (image === uploaded && nextSignature === drawn) {
      return
    }
    if (visible.length === 0) {
      if (drawn) {
        gl.clear(gl.COLOR_BUFFER_BIT)
        clipOutgoingFrame(canvas, [], screen)
        drawn = ''
      }
      return
    }

    const nextAtlas = planGlassTextureAtlas(
      { width: image.naturalWidth, height: image.naturalHeight },
      visible.reduce(
        (size, panel) => ({
          width: Math.max(size.width, Math.round(panel.layoutWidth * ratio)),
          height: Math.max(size.height, Math.round(panel.layoutHeight * ratio))
        }),
        { width, height }
      ),
      maxTextureSize
    )
    if (!nextAtlas) {
      onFailure()
      return
    }

    if (image !== uploaded) {
      releaseFade?.()
      releaseFade = crossfadeGlass(image, canvas, Boolean(drawn))
    }
    // The outgoing snapshot must follow the live panel edges if layout changes during the fade.
    clipOutgoingFrame(canvas, visible, screen)
    try {
      const resizedAtlas = atlas?.width !== nextAtlas.width || atlas?.height !== nextAtlas.height
      if (resizedAtlas) {
        gl.texImage2D(
          gl.TEXTURE_2D, 0, gl.RGBA, nextAtlas.width, nextAtlas.height,
          0, gl.RGBA, gl.UNSIGNED_BYTE, null
        )
      }
      if (resizedAtlas || image !== uploaded) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image)
        gl.generateMipmap(gl.TEXTURE_2D)
        if (gl.getError() !== gl.NO_ERROR) {
          onFailure()
          return
        }
        uploaded = image
      }
      atlas = nextAtlas
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }

      const cover = Math.max(
        wallpaper.width / image.naturalWidth,
        wallpaper.height / image.naturalHeight
      )
      const contentWidth = image.naturalWidth * cover
      const contentHeight = image.naturalHeight * cover
      const contentLeft = wallpaper.left + (wallpaper.width - contentWidth) / 2
      const contentTop = wallpaper.top + (wallpaper.height - contentHeight) / 2
      const maxLod = Math.floor(Math.log2(Math.max(image.naturalWidth, image.naturalHeight)))
      const pixelX = width / screen.width
      const pixelY = height / screen.height

      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform2f(uniforms.atlas, atlas.width, atlas.height)
      gl.uniform2f(uniforms.wallpaper, image.naturalWidth, image.naturalHeight)
      gl.uniform2f(uniforms.mapOrigin, atlas.mapLeft, atlas.mapTop)
      for (const panel of visible) {
        const { box, layoutWidth, layoutHeight, map } = panel
        if (mapContext) {
          const mapWidth = Math.max(1, Math.round(layoutWidth * ratio))
          const mapHeight = Math.max(1, Math.round(layoutHeight * ratio))
          if (mapCanvas.width !== mapWidth || mapCanvas.height !== mapHeight) {
            mapCanvas.width = mapWidth
            mapCanvas.height = mapHeight
          }
          mapContext.drawImage(map, 0, 0, mapCanvas.width, mapCanvas.height)
        }
        const raster = mapContext ? mapCanvas : map
        gl.texSubImage2D(gl.TEXTURE_2D, 0, atlas.mapLeft, atlas.mapTop, gl.RGBA, gl.UNSIGNED_BYTE, raster)
        gl.uniform2f(uniforms.mapSize, raster.width, raster.height)

        const left = Math.round((box.left - screen.left) * pixelX)
        const top = Math.round((box.top - screen.top) * pixelY)
        const right = Math.round((box.right - screen.left) * pixelX)
        const bottom = Math.round((box.bottom - screen.top) * pixelY)
        const viewWidth = right - left
        const viewHeight = bottom - top
        if (viewWidth <= 0 || viewHeight <= 0) {
          continue
        }
        const scaleX = box.width / layoutWidth
        const scaleY = box.height / layoutHeight
        const texelsPerPixel = scaleX / cover / ratio
        const spreadTexels = (scaleX / cover) * DISPLACE
        const lod = Math.max(0, Math.log2(Math.max(texelsPerPixel, spreadTexels * 0.5, 0.000001)))
        const y = height - bottom
        gl.viewport(left, y, viewWidth, viewHeight)
        gl.uniform2f(uniforms.viewport, left, y)
        gl.uniform2f(uniforms.canvas, viewWidth, viewHeight)
        gl.uniform2f(uniforms.size, layoutWidth, layoutHeight)
        gl.uniform2f(
          uniforms.origin,
          (box.left - contentLeft) / contentWidth,
          (box.top - contentTop) / contentHeight
        )
        gl.uniform2f(uniforms.step, scaleX / contentWidth, scaleY / contentHeight)
        gl.uniform1f(uniforms.lod, Math.min(lod, maxLod))
        gl.uniform1f(uniforms.radius, Math.min(GLASS_BORDER_RADIUS, layoutWidth / 2, layoutHeight / 2))
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      drawn = nextSignature
    } catch {
      onFailure()
    }
  }

  function onLost(event: Event): void {
    event.preventDefault()
    onFailure()
  }

  function onPanelTransition(event: TransitionEvent): void {
    if (
      event.target instanceof HTMLElement &&
      event.target.matches(
        '.ra-sidebar, .ra-drawer, .ra-tasks, .workspace-sidebar-column, .workspace-main-panel'
      ) &&
      ['width', 'transform', 'margin-left', 'padding-left', 'padding-right'].includes(
        event.propertyName
      )
    ) {
      wake()
    }
  }

  const resize = new ResizeObserver(() => {
    // Resize observers run after layout, so the glass can follow the panel in the same paint.
    if (frame) {
      cancelAnimationFrame(frame)
    }
    draw()
  })
  resize.observe(canvas)
  window.addEventListener('resize', wake)
  document.addEventListener('visibilitychange', wake)
  document.addEventListener('scroll', wake, true)
  document.addEventListener('transitionend', onPanelTransition)
  document.addEventListener('transitioncancel', onPanelTransition)
  canvas.addEventListener('webglcontextlost', onLost)
  return {
    observe(panel) {
      const stopWatchingPosition = autoUpdate(panel, null, wake, {
        ancestorScroll: false,
        ancestorResize: false,
        elementResize: false,
        animationFrame: false
      })
      panels.set(panel, { size: '', revision: 0, stopWatchingPosition })
      resize.observe(panel)
    },
    unobserve(panel) {
      const map = panels.get(panel)
      if (map) {
        stopMap(map)
        map.stopWatchingPosition()
        panels.delete(panel)
      }
      resize.unobserve(panel)
      wake()
    },
    setBackdrop(image) {
      backdrop = image
      wake()
    },
    dispose() {
      stopped = true
      cancelAnimationFrame(frame)
      releaseFade?.()
      for (const map of panels.values()) {
        stopMap(map)
        map.stopWatchingPosition()
      }
      panels.clear()
      resize.disconnect()
      window.removeEventListener('resize', wake)
      document.removeEventListener('visibilitychange', wake)
      document.removeEventListener('scroll', wake, true)
      document.removeEventListener('transitionend', onPanelTransition)
      document.removeEventListener('transitioncancel', onPanelTransition)
      canvas.removeEventListener('webglcontextlost', onLost)
      releaseGpu()
      mapCanvas.width = 0
      mapCanvas.height = 0
    }
  }
}
