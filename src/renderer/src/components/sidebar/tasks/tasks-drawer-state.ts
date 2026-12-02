import { create } from 'zustand'

export const useTasksDrawer = create<{
  open: boolean
  toggle: () => void
}>((set) => ({
  // Narrow windows hide the column (min-[1100px]), so start closed there.
  open: typeof window === 'undefined' || window.innerWidth >= 1100,
  toggle: () => set((state) => ({ open: !state.open }))
}))
