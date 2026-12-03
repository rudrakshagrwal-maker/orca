import { afterEach, expect, it, vi } from 'vitest'
import { attachGlassRenderer } from './glass-renderer'
import { planGlassTextureAtlas } from './glass-texture-atlas'

vi.mock('./glass-shader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./glass-shader')>()),
  compileGlass: () => ({})
}))
const { moved } = vi.hoisted(() => ({ moved: { callback: () => {} } }))
vi.mock('@floating-ui/dom', () => ({
  autoUpdate: (_panel: unknown, _floating: unknown, wake: () => void) => {
    moved.callback = wake
    wake()
    return () => {}
  }
}))

afterEach(() => vi.unstubAllGlobals())

function rect(left: number, top: number, width: number, height: number) {
  return { left, top, width, height, right: left + width, bottom: top + height }
}

it('packs the wallpaper and a reusable panel map into the smallest fitting texture', () => {
  expect(planGlassTextureAtlas({ width: 3840, height: 2160 }, { width: 1920, height: 1080 }, 8192))
    .toEqual({ width: 5760, height: 2160, mapLeft: 3840, mapTop: 0 })
  expect(planGlassTextureAtlas({ width: 3840, height: 2160 }, { width: 1920, height: 1080 }, 4096))
    .toEqual({ width: 3840, height: 3248, mapLeft: 0, mapTop: 2160 })
  expect(planGlassTextureAtlas({ width: 3840, height: 2160 }, { width: 3840, height: 2160 }, 4096))
    .toBeNull()
})

it('draws both panels from one wallpaper upload and releases the outgoing fade backing store', () => {
  const scheduled: FrameRequestCallback[] = []
  const queuedMaps: FakeMap[] = []
  let outgoing: ReturnType<typeof makeCanvas> | undefined
  const gl = {
    createTexture: vi.fn(() => ({})),
    viewport: vi.fn(),
    texSubImage2D: vi.fn(),
    deleteTexture: vi.fn(),
    getError: () => 0,
    getParameter: () => 8192,
    NO_ERROR: 0
  }
  const context = new Proxy(gl, {
    get: (target, key) => Reflect.get(target, key) ?? (() => ({}))
  })
  class FakeMap {
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    set src(_value: string) {
      queuedMaps.push(this)
    }
  }
  function makeCanvas() {
    const fade: { startTime: number | null; onfinish: (() => void) | null; oncancel: (() => void) | null; cancel: () => void } = {
      startTime: null, onfinish: null, oncancel: null, cancel: vi.fn()
    }
    return {
      fade,
      width: 800,
      height: 500,
      getContext: (kind: string) => kind === '2d' ? { drawImage: vi.fn() } : context,
      getBoundingClientRect: () => rect(0, 0, 800, 500),
      animate: () => fade,
      parentElement: { style: { setProperty: vi.fn() } },
      after: vi.fn(),
      remove: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }
  }
  class FakeResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('Image', FakeMap)
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => scheduled.push(callback))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn(), devicePixelRatio: 1 })
  const mapCanvas = makeCanvas()
  vi.stubGlobal('document', {
    hidden: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    createElement: vi.fn().mockReturnValueOnce(mapCanvas).mockImplementation(() => (outgoing = makeCanvas()))
  })

  const canvas = makeCanvas()
  const renderer = attachGlassRenderer(canvas as unknown as HTMLCanvasElement, () => {
    throw new Error('Unexpected glass fallback')
  })!
  const flush = () => {
    while (scheduled.length) {
      scheduled.shift()?.(0)
    }
  }
  const wallpaper = {
    naturalWidth: 3840,
    naturalHeight: 2160,
    getBoundingClientRect: () => rect(0, 0, 800, 500),
    getAnimations: () => [{ startTime: 42, effect: { getTiming: () => ({ duration: 2000 }) } }]
  }
  const image = wallpaper as unknown as HTMLImageElement
  renderer.observe({
    offsetWidth: 180, offsetHeight: 470,
    getBoundingClientRect: () => rect(5, 25, 180, 470)
  } as HTMLElement)
  let mainLeft = 190
  renderer.observe({
    offsetWidth: 600, offsetHeight: 470,
    getBoundingClientRect: () => rect(mainLeft, 25, 600, 470)
  } as HTMLElement)
  renderer.setBackdrop(image)
  flush()
  queuedMaps.forEach((map) => map.onload?.())
  flush()

  expect(gl.createTexture).toHaveBeenCalledTimes(1)
  expect(gl.texSubImage2D.mock.calls.filter((args) => args.at(-1) === image)).toHaveLength(1)
  expect(gl.viewport.mock.calls).toEqual([[5, 5, 180, 470], [190, 5, 600, 470]])
  expect(scheduled).toHaveLength(0)

  mainLeft = 195
  moved.callback()
  flush()
  expect(gl.viewport).toHaveBeenLastCalledWith(195, 5, 600, 470)
  expect(gl.texSubImage2D.mock.calls.filter((args) => args.at(-1) === image)).toHaveLength(1)

  renderer.setBackdrop({ ...image })
  flush()
  expect(gl.createTexture).toHaveBeenCalledTimes(1)
  expect(outgoing?.fade.startTime).toBe(42)
  expect(canvas.after).toHaveBeenCalledWith(outgoing)
  outgoing?.fade.onfinish?.()
  expect([outgoing?.width, outgoing?.height]).toEqual([0, 0])
  expect(outgoing?.remove).toHaveBeenCalledOnce()
  expect(scheduled).toHaveLength(0)
  renderer.dispose()
  expect(gl.deleteTexture).toHaveBeenCalledOnce()
})
