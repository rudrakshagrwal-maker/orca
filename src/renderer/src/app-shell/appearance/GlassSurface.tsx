import { useContext, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { compileGlass, createGlassTexture, displacementMapUrl } from './glass-shader'
import { crossfadeGlass, PaintedBackdropContext } from './painted-background'

const BORDER_RADIUS = 16
const DISPLACE = 2.5
const DISTORTION_SCALE = -160
const SATURATION = 1.15
const FRAME_STYLE = {
  borderRadius: BORDER_RADIUS,
  '--glass-frost': 0.27
} as CSSProperties

export function GlassSurface(): React.JSX.Element | null {
  const backdrop = useContext(PaintedBackdropContext)
  return backdrop ? <WebglGlass backdrop={backdrop} /> : null
}

function WebglGlass({ backdrop }: { backdrop: HTMLImageElement }): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const outgoingRef = useRef<HTMLCanvasElement>(null)
  const backdropRef = useRef(backdrop)
  const redrawRef = useRef<(() => void) | null>(null)
  const [failed, setFailed] = useState(false)

  useLayoutEffect(() => {
    backdropRef.current = backdrop
    redrawRef.current?.()
  }, [backdrop])

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const outgoing = outgoingRef.current
    const element = canvas?.parentElement
    if (failed || !canvas || !outgoing || !element) {
      return undefined
    }
    return attachGlass(element, canvas, outgoing, backdropRef, redrawRef, () => setFailed(true))
  }, [failed])

  return (
    <div
      className="glass-surface"
      style={FRAME_STYLE}
      data-fallback={failed || undefined}
      aria-hidden
    >
      {!failed ? (
        <>
          <canvas ref={canvasRef} />
          <canvas ref={outgoingRef} className="glass-surface-outgoing" width={0} height={0} />
        </>
      ) : null}
      <span className="glass-surface-frame" />
    </div>
  )
}

function attachGlass(
  element: HTMLElement,
  canvas: HTMLCanvasElement,
  outgoing: HTMLCanvasElement,
  backdropRef: { current: HTMLImageElement },
  redrawRef: { current: (() => void) | null },
  onFailure: () => void
): (() => void) | undefined {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    // Glass is drawn on invalidation only and the old frame is sampled once per crossfade.
    preserveDrawingBuffer: true
  })
  const program = gl && compileGlass(gl)
  if (!gl || !program) {
    onFailure()
    return undefined
  }

  const vao = gl.createVertexArray()
  const buffer = gl.createBuffer()
  gl.useProgram(program)
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)

  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const uniforms = {
    canvas: uniform('uCanvas'),
    size: uniform('uSize'),
    origin: uniform('uOrigin'),
    step: uniform('uStep'),
    lod: uniform('uLod')
  }
  gl.uniform1i(uniform('uBackdrop'), 0)
  gl.uniform1i(uniform('uMap'), 1)
  gl.uniform3f(uniform('uScale'), DISTORTION_SCALE, DISTORTION_SCALE + 10, DISTORTION_SCALE + 20)
  gl.uniform2i(uniform('uChannel'), 0, 1)
  gl.uniform1f(uniform('uSpread'), DISPLACE)
  gl.uniform1f(uniform('uSaturation'), SATURATION)
  const backdropTexture = createGlassTexture(gl, gl.TEXTURE0)
  const mapTexture = createGlassTexture(gl, gl.TEXTURE1)
  const mapCanvas = document.createElement('canvas')
  const mapContext = mapCanvas.getContext('2d')

  let uploaded: HTMLImageElement | null = null
  let pendingMap = new Image()
  let mapSize = ''
  let mapReady = false
  let drawn = ''
  let frame = 0
  let visible = false
  let stopped = false
  const moving = new Map<HTMLElement, Set<string>>()

  function wake(): void {
    if (!frame && visible && !document.hidden && !stopped) {
      frame = requestAnimationFrame(draw)
    }
  }

  const draw = (): void => {
    frame = 0
    if (!visible || document.hidden || stopped) {
      return
    }
    for (const target of moving.keys()) {
      if (!target.isConnected) {
        moving.delete(target)
      }
    }
    if (moving.size > 0) {
      wake()
    }

    const image = backdropRef.current
    const wallpaper = image.getBoundingClientRect()
    const box = element.getBoundingClientRect()
    const { offsetWidth: layoutWidth, offsetHeight: layoutHeight } = element
    if (!layoutWidth || !layoutHeight || !wallpaper.width || !wallpaper.height) {
      return
    }
    const ratio = Math.min(2, window.devicePixelRatio)
    const width = Math.max(1, Math.round(layoutWidth * ratio))
    const height = Math.max(1, Math.round(layoutHeight * ratio))
    const size = `${layoutWidth}x${layoutHeight}@${ratio}`
    if (size !== mapSize) {
      pendingMap.onload = null
      pendingMap.onerror = null
      pendingMap = new Image()
      mapReady = false
      mapSize = size
      pendingMap.onload = wake
      pendingMap.onerror = onFailure
      pendingMap.src = displacementMapUrl(layoutWidth, layoutHeight, BORDER_RADIUS)
    }
    if (!pendingMap.complete || !pendingMap.naturalWidth) {
      return
    }
    const signature = [
      box.left,
      box.top,
      box.width,
      box.height,
      wallpaper.left,
      wallpaper.top,
      wallpaper.width,
      wallpaper.height,
      width,
      height,
      size
    ].join('|')
    if (image === uploaded && mapReady && signature === drawn) {
      return
    }
    try {
      if (image !== uploaded) {
        crossfadeGlass(image, canvas, outgoing, Boolean(drawn))
        gl.activeTexture(gl.TEXTURE0)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        uploaded = image
      }
      if (!mapReady) {
        if (mapContext) {
          mapCanvas.width = width
          mapCanvas.height = height
          mapContext.drawImage(pendingMap, 0, 0, width, height)
        }
        gl.activeTexture(gl.TEXTURE1)
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          mapContext ? mapCanvas : pendingMap
        )
        mapReady = true
      }
    } catch {
      onFailure()
      return
    }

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
    const scaleX = box.width / layoutWidth
    const scaleY = box.height / layoutHeight
    const texelsPerPixel = (scaleX / cover) / ratio
    const spreadTexels = (scaleX / cover) * DISPLACE
    const lod = Math.max(0, Math.log2(Math.max(texelsPerPixel, spreadTexels * 0.5, 0.000001)))
    gl.viewport(0, 0, width, height)
    gl.uniform2f(uniforms.canvas, width, height)
    gl.uniform2f(uniforms.size, layoutWidth, layoutHeight)
    gl.uniform2f(
      uniforms.origin,
      (box.left - contentLeft) / contentWidth,
      (box.top - contentTop) / contentHeight
    )
    gl.uniform2f(uniforms.step, scaleX / contentWidth, scaleY / contentHeight)
    gl.uniform1f(uniforms.lod, lod)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    drawn = signature
  }

  function panelTransition(event: TransitionEvent): void {
    const target = event.target
    if (!(target instanceof HTMLElement) || !target.matches('.ra-sidebar, .ra-drawer, .ra-tasks')) {
      return
    }
    if (
      !['width', 'transform', 'margin-left', 'padding-left', 'padding-right'].includes(
        event.propertyName
      )
    ) {
      return
    }
    const properties = moving.get(target) ?? new Set<string>()
    if (event.type === 'transitionrun') {
      properties.add(event.propertyName)
      moving.set(target, properties)
    } else {
      properties.delete(event.propertyName)
      if (properties.size === 0) {
        moving.delete(target)
      }
    }
    wake()
  }

  const resize = new ResizeObserver(wake)
  resize.observe(element)
  const intersection = new IntersectionObserver(
    ([entry]) => {
      visible = (entry?.intersectionRatio ?? 0) > 0
      wake()
    },
    { threshold: [0, 0.001] }
  )
  intersection.observe(element)
  const onLost = (event: Event): void => {
    event.preventDefault()
    onFailure()
  }
  redrawRef.current = wake
  window.addEventListener('resize', wake)
  document.addEventListener('visibilitychange', wake)
  document.addEventListener('transitionrun', panelTransition)
  document.addEventListener('transitionend', panelTransition)
  document.addEventListener('transitioncancel', panelTransition)
  canvas.addEventListener('webglcontextlost', onLost)
  return () => {
    stopped = true
    redrawRef.current = null
    pendingMap.onload = null
    pendingMap.onerror = null
    cancelAnimationFrame(frame)
    resize.disconnect()
    intersection.disconnect()
    window.removeEventListener('resize', wake)
    document.removeEventListener('visibilitychange', wake)
    document.removeEventListener('transitionrun', panelTransition)
    document.removeEventListener('transitionend', panelTransition)
    document.removeEventListener('transitioncancel', panelTransition)
    canvas.removeEventListener('webglcontextlost', onLost)
    gl.deleteTexture(backdropTexture)
    gl.deleteTexture(mapTexture)
    gl.deleteBuffer(buffer)
    gl.deleteVertexArray(vao)
    gl.deleteProgram(program)
  }
}
