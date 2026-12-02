// RA: Keep navigation order independent of live status updates.
type AgentOrder = { id: string; updatedAt: number; waiting: boolean }

export function orderAgentTargets<T extends AgentOrder>(
  targets: readonly T[],
  recentIds: readonly string[]
): T[] {
  const order = new Map(recentIds.map((id, index) => [id, index]))
  return [...targets].sort(
    (a, b) =>
      (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) ||
      b.updatedAt - a.updatedAt ||
      a.id.localeCompare(b.id)
  )
}

export function nextWaitingAgent<T extends AgentOrder>(
  ordered: readonly T[],
  currentId: string | null
): T | undefined {
  const waiting = ordered.filter((target) => target.waiting)
  const current = waiting.findIndex((target) => target.id === currentId)
  return waiting.length ? waiting[(current + 1) % waiting.length] : undefined
}
