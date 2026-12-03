// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react'
import { useLayoutEffect } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { useAppStore } from '@/store'
import { requestScrollToCurrentWorkspaceReveal } from '@/lib/workspace/navigation/scroll-to-current-workspace-status'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { RaProjectCards } from './RaProjectCards'

vi.mock('./sidebar-header-actions', () => ({ SidebarHeaderActions: () => null }))

const original = useAppStore.getState()

afterEach(() => {
  cleanup()
  useAppStore.setState(original, true)
  vi.restoreAllMocks()
})

function RevealOnCommit({ reveal }: { reveal: boolean }): null {
  useLayoutEffect(() => {
    if (reveal) requestScrollToCurrentWorkspaceReveal()
  }, [reveal])
  return null
}

it('opens and scrolls to the newer project when a reveal arrives before passive effects', () => {
  const project: FolderWorkspace = {
    id: 'dispatch',
    projectGroupId: 'agents',
    name: 'Dispatch desk',
    folderPath: '/workspace/dispatch',
    linkedTask: null,
    comment: '',
    isArchived: false,
    isUnread: false,
    isPinned: false,
    sortOrder: 0,
    createdAt: 0,
    updatedAt: 0,
    lastActivityAt: 0
  }
  const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {})
  const { rerender } = render(<><RaProjectCards /><RevealOnCommit reveal={false} /></>)

  act(() => {
    useAppStore.setState({ folderWorkspaces: [project], activeWorkspaceKey: 'folder:dispatch' })
    rerender(<><RaProjectCards /><RevealOnCommit reveal /></>)
  })

  expect(screen.getByRole('button', { name: /Dispatch desk/ }).getAttribute('aria-expanded')).toBe('true')
  expect(scroll).toHaveBeenCalledWith({ block: 'nearest', behavior: 'instant' })
})
