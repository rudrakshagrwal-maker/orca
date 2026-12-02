import { normalizeRuntimePathSeparators } from '../../../../shared/file-access/cross-platform-path'

export type SidebarProject = {
  id: string
  name: string
  badge: string
  tone: 'teal' | 'green' | 'steel' | 'slate' | 'blue'
}

export const WORKSPACE_PROJECT = {
  id: 'workspace',
  name: 'Workspace',
  badge: 'WS',
  tone: 'slate'
} satisfies SidebarProject

export const SIDEBAR_PROJECTS = [
  { id: 'safure', name: 'SAFURE', badge: 'SA', tone: 'teal' },
  { id: 'ecovalley', name: 'EcoValley', badge: 'EV', tone: 'green' },
  { id: 'a2z', name: 'A2Z', badge: 'A2', tone: 'steel' },
  WORKSPACE_PROJECT,
  { id: 'sideprojects', name: 'Side projects', badge: 'SP', tone: 'blue' }
] satisfies SidebarProject[]

const knownProjects = new Map<string, SidebarProject>(
  SIDEBAR_PROJECTS.map((project) => [project.id, project])
)
knownProjects.set('a2zlivestock', SIDEBAR_PROJECTS[2])

function projectKey(name: string): string {
  return name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}

export function sidebarProject(owner: { id: string; name: string; path?: string }): SidebarProject {
  const path = normalizeRuntimePathSeparators(owner.path ?? '')
  const projectFolder = path.match(/(?:^|\/)workspace\/projects\/([^/]+)/i)?.[1]
  const nameKey = projectKey(owner.name)
  return (
    (projectFolder ? knownProjects.get(projectKey(projectFolder)) : undefined) ??
    knownProjects.get(nameKey) ?? {
      id: owner.id,
      name: owner.name,
      badge: Array.from(nameKey.toUpperCase()).slice(0, 2).join(''),
      tone: 'slate'
    }
  )
}
