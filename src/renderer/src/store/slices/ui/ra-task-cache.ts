// RA: Keep the last task-provider snapshot while revalidating through the CLI.
import type { RaTasksApi, TaskSnapshot } from '../../../../../shared/ra-tasks'

type RaTaskCacheState = { snapshot?: TaskSnapshot; readError: unknown }

function createRaTaskCache(api: RaTasksApi) {
  let state: RaTaskCacheState = { readError: null }
  let generation = 0
  let active = false
  const listeners = new Set<() => void>()
  const publish = (next: RaTaskCacheState): void => {
    state = next
    for (const listener of listeners) {
      listener()
    }
  }
  async function revalidate(): Promise<void> {
    let version: number
    do {
      version = generation
      try {
        const snapshot = await api.getSnapshot()
        if (version === generation) {
          const previous = new Map(
            [...(state.snapshot?.open ?? []), ...(state.snapshot?.completed ?? [])].map((task) => [
              task.id,
              task
            ])
          )
          snapshot.completed = snapshot.completed.map((task) => {
            const known = previous.get(task.id)
            return {
              ...task,
              project: task.project ?? known?.project,
              priority: task.priority ?? known?.priority,
              goal: task.goal ?? known?.goal,
              tags: task.tags ?? known?.tags,
              checklist: task.checklist ?? known?.checklist
            }
          })
          publish({ snapshot, readError: null })
        }
      } catch (error: unknown) {
        if (version === generation) {
          publish({ ...state, readError: error })
        }
      }
    } while (version !== generation)
    active = false
  }
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    refresh(): void {
      generation += 1
      if (!active) {
        active = true
        void revalidate()
      }
    }
  }
}

const caches = new WeakMap<RaTasksApi, ReturnType<typeof createRaTaskCache>>()

export function getRaTaskCache(api: RaTasksApi): ReturnType<typeof createRaTaskCache> {
  const existing = caches.get(api)
  if (existing) {
    return existing
  }
  const cache = createRaTaskCache(api)
  caches.set(api, cache)
  return cache
}
