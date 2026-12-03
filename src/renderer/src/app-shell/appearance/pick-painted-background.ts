export function pickPaintedBackground(
  names: readonly string[],
  current: string | null,
  random = Math.random
): string | null {
  const candidates = names.filter((name) => name !== current)
  return candidates[Math.floor(random() * candidates.length)] ?? null
}
