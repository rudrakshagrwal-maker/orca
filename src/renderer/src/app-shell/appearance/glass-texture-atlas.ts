type Size = { width: number; height: number }

export type GlassTextureAtlas = Size & {
  mapLeft: number
  mapTop: number
}

// Alignment keeps the atlas mip reductions at even steps for the levels used by the glass blur.
const MIP_ALIGNMENT = 16

function align(value: number): number {
  return Math.ceil(value / MIP_ALIGNMENT) * MIP_ALIGNMENT
}

export function planGlassTextureAtlas(
  image: Size,
  map: Size,
  limit: number
): GlassTextureAtlas | null {
  const below = {
    width: align(Math.max(image.width, map.width)),
    height: align(align(image.height) + map.height),
    mapLeft: 0,
    mapTop: align(image.height)
  }
  const beside = {
    width: align(align(image.width) + map.width),
    height: align(Math.max(image.height, map.height)),
    mapLeft: align(image.width),
    mapTop: 0
  }
  const fits = (size: Size): boolean => size.width <= limit && size.height <= limit
  if (fits(below) && (!fits(beside) || below.width * below.height <= beside.width * beside.height)) {
    return below
  }
  return fits(beside) ? beside : null
}
