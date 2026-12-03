import { create } from 'zustand'
import { readMediaQuery } from '@/hooks/use-media-query'

export const TASKS_DRAWER_MEDIA_QUERY = '(min-width: 1100px)'

export const useTasksDrawer = create<{
  open: boolean
  toggle: () => void
}>((set) => ({
  open: typeof window === 'undefined' || readMediaQuery(TASKS_DRAWER_MEDIA_QUERY),
  toggle: () => set((state) => ({ open: !state.open }))
}))
