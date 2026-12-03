// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { RaTasksApi, TaskSnapshot } from '../../../../../shared/ra-tasks'
import SidebarTasks from './SidebarTasks'

vi.mock('../RaProjectCards', () => ({ projectInitials: () => 'EV' }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function taskSnapshot(task: string): TaskSnapshot {
  return {
    open: [{
      id: 'T104',
      company: 'EV',
      task,
      owner: 'RA',
      state: 'todo',
      blocked_on: '',
      due: '',
      added: '2026-12-02',
      files: []
    }],
    completed: []
  }
}

it('defers hidden reads and coalesces changes during an active snapshot read', async () => {
  const first = Promise.withResolvers<TaskSnapshot>()
  const getSnapshot = vi.fn()
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce(taskSnapshot('Latest task while open'))
    .mockResolvedValueOnce(taskSnapshot('Task added while hidden'))
  let notify: (() => void) | undefined
  const api: RaTasksApi = {
    getSnapshot,
    run: async () => {},
    onChanged: (callback) => {
      notify = callback
      return () => { notify = undefined }
    }
  }
  vi.stubGlobal('api', { raTasks: api })

  const { rerender } = render(<SidebarTasks active={false} expanded />)
  await act(async () => {})
  expect(notify).toBeUndefined()
  expect(getSnapshot).not.toHaveBeenCalled()

  await act(async () => { rerender(<SidebarTasks active expanded />) })
  await act(async () => { notify?.() })
  await act(async () => { notify?.() })
  expect(getSnapshot).toHaveBeenCalledTimes(1)

  await act(async () => { first.resolve(taskSnapshot('Superseded task')) })
  expect(screen.getByText('Latest task while open')).toBeTruthy()
  expect(screen.queryByText('Superseded task')).toBeNull()

  rerender(<SidebarTasks active={false} expanded />)
  expect(notify).toBeUndefined()
  await act(async () => { rerender(<SidebarTasks active expanded />) })
  expect(screen.getByText('Task added while hidden')).toBeTruthy()
})
