// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { RaRoutine } from '../../../../../shared/ra-routines'
import SidebarRoutines from './SidebarRoutines'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('ignores an older list failure after a focus refresh succeeds', async () => {
  const older = Promise.withResolvers<RaRoutine[]>()
  const current = [{ name: 'Weekly review', at: '09:00', days: ['Mon'], state: 'Disabled', next: '' }]
  const list = vi.fn().mockReturnValueOnce(older.promise).mockResolvedValueOnce(current)
  vi.stubGlobal('api', { raRoutines: { list } })

  render(<SidebarRoutines active />)
  await act(async () => {
    window.dispatchEvent(new Event('focus'))
  })
  expect(screen.getByRole('switch', { name: 'Enable Weekly review' })).toBeTruthy()

  await act(async () => {
    older.reject(new Error('Obsolete list failure'))
  })
  expect(screen.queryByRole('alert')).toBeNull()
})
