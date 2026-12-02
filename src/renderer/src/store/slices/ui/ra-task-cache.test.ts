// RA: A file change during a CLI read supersedes that read without starting concurrent CLI calls.
import { describe, expect, it } from 'vitest'
import type { RaTasksApi, TaskSnapshot } from '../../../../../shared/ra-tasks'
import { getRaTaskCache } from './ra-task-cache'

describe('RA Tasks snapshot cache', () => {
  it('publishes the revalidated snapshot after invalidation during an in-flight read', async () => {
    const first = Promise.withResolvers<TaskSnapshot>()
    const second = Promise.withResolvers<TaskSnapshot>()
    const reads = [first, second]
    const api: RaTasksApi = {
      getSnapshot: () => reads.shift()!.promise,
      async run() {
        throw new Error('Unexpected mutation')
      },
      onChanged: () => () => {}
    }
    const cache = getRaTaskCache(api)
    const published: TaskSnapshot[] = []
    cache.subscribe(() => {
      const snapshot = cache.getSnapshot().snapshot
      if (snapshot) {
        published.push(snapshot)
      }
    })

    cache.refresh()
    cache.refresh()
    expect(reads).toHaveLength(1)
    first.resolve({ workspaceRoot: 'C:/Previous', open: [], completed: [] })
    await first.promise
    second.resolve({ workspaceRoot: 'C:/Workspace', open: [], completed: [] })
    await second.promise

    expect(published).toEqual([{ workspaceRoot: 'C:/Workspace', open: [], completed: [] }])
    expect(getRaTaskCache(api).getSnapshot().snapshot).toEqual(published[0])
  })
})
