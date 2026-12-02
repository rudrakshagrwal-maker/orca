import { create } from 'zustand'

export const useTasksDrawer = create<{
  open: boolean
  toggle: () => void
}>((set) => ({
  open: true,
  toggle: () => set((state) => ({ open: !state.open }))
}))
