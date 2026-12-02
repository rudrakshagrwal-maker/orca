// RA: Restore the shared Tasks workflow from ra-final.
import { app, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { existsSync } from 'node:fs'
import { access, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { runProcess } from '@orca/process-host'
import type { z } from 'zod'
import { taskDay, type TaskSnapshot } from '../../shared/ra-tasks'
import { isTrustedUIRenderer, sendToTrustedUIRenderer } from './ui'
import {
  parseTaskCliOutput,
  parseTaskCompletionLog,
  taskActionOutput,
  taskListOutput
} from './ra-task-cli-output'
import { watchRaTaskFile } from './ra-task-file-watch'
import { raTaskCliArgs } from './ra-task-cli-action'

const tasksDirectory = join(homedir(), 'Documents', 'Obsidian Vault', 'Claude')
const taskStore = join(tasksDirectory, 'Tasks.md')
const workspaceRoot = join(homedir(), 'Documents', 'Workspace')
const taskScript = join(workspaceRoot, 'Projects', 'Agents', 'tasks', 'tasks.py')

function requireTaskWindow(event: IpcMainInvokeEvent): void {
  if (
    !event.senderFrame ||
    event.senderFrame !== event.sender.mainFrame ||
    !isTrustedUIRenderer(event.sender)
  ) {
    throw new Error('Shared tasks must be opened from the main Orca window.')
  }
  if (process.platform !== 'win32') {
    throw new Error('The shared task CLI is available on the Windows desktop.')
  }
}

async function runTaskCli<T>(args: string[], schema: z.ZodType<T>): Promise<T> {
  await access(taskStore).catch(() => {
    throw new Error('Could not read the shared Obsidian task list.')
  })
  await access(taskScript).catch(() => {
    throw new Error('Could not find the shared task CLI.')
  })
  const localAppData = process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local')
  const userLauncher = join(localAppData, 'Microsoft', 'WindowsApps', 'py.exe')
  const systemLauncher = join(process.env.SystemRoot ?? 'C:\\Windows', 'py.exe')
  const result = await runProcess({
    program: existsSync(userLauncher) ? userLauncher : systemLauncher,
    args: ['-X', 'utf8', taskScript, '--json', '--store', taskStore, ...args],
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    timeoutMs: 20_000
  }).catch(() => {
    throw new Error('Could not launch the shared task CLI with py.exe.')
  })
  if (result.timedOut) {
    throw new Error('The shared task CLI timed out. Task state will refresh automatically.')
  }
  return parseTaskCliOutput(result.stdout, result.code, schema)
}

async function readTasks(): Promise<TaskSnapshot> {
  const open = await runTaskCli(['list'], taskListOutput)
  const log = await readFile(
    join(tasksDirectory, '_ledger', `${taskDay(Date.now())}-tasks.log`),
    'utf8'
  ).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') {
      return ''
    }
    throw error
  })
  const completed = parseTaskCompletionLog(log)
  const completedIds = new Set(completed.map((task) => task.id))
  return { open: open.filter((task) => !completedIds.has(task.id)), completed, workspaceRoot }
}

export function registerRaTaskHandlers(): void {
  let stopWatch: (() => void) | undefined
  app.once('will-quit', () => stopWatch?.())
  ipcMain.handle('raTasks:getSnapshot', (event) => {
    requireTaskWindow(event)
    stopWatch ??= watchRaTaskFile(taskStore, () => sendToTrustedUIRenderer('raTasks:changed', null))
    return readTasks()
  })
  ipcMain.handle('raTasks:run', async (event, raw: unknown) => {
    requireTaskWindow(event)
    return runTaskCli(raTaskCliArgs(raw), taskActionOutput)
  })
}
