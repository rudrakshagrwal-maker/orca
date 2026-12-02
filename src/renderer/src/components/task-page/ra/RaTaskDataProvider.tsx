import { createContext, useContext, useState, type ReactNode } from 'react'
import type { RaTasksApi } from '../../../../../shared/ra-tasks'
import { useRaTaskRows, useRaTaskSnapshot } from './use-ra-task-data'

const RaTaskDataContext = createContext<
  | (ReturnType<typeof useRaTaskRows> & {
      data: ReturnType<typeof useRaTaskSnapshot>
      selectedProject: string | null
      setSelectedProject: (project: string | null) => void
    })
  | null
>(null)
const RaTaskAwaitingCountContext = createContext(0)

export function RaTaskDataProvider({
  api,
  children
}: {
  api: RaTasksApi
  children: ReactNode
}): React.JSX.Element {
  const data = useRaTaskSnapshot(api)
  const model = useRaTaskRows(data.snapshot)
  const [selectedProject, setSelectedProject] = useState<string | null>(null)
  const awaiting = model.rows.filter((row) => row.group === 'awaiting').length
  return (
    <RaTaskAwaitingCountContext.Provider value={awaiting}>
      <RaTaskDataContext.Provider value={{ ...model, data, selectedProject, setSelectedProject }}>
        {children}
      </RaTaskDataContext.Provider>
    </RaTaskAwaitingCountContext.Provider>
  )
}

export function useRaTaskData() {
  return useContext(RaTaskDataContext)
}

export function useRaTaskAwaitingCount(): number {
  return useContext(RaTaskAwaitingCountContext)
}
