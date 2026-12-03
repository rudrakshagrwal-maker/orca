import { app, ipcMain, type IpcMainInvokeEvent } from 'electron'
import { lstat, readdir, realpath } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { filePreviewForPath } from '../../shared/file-preview/file-preview-kind'
import { assertLocalPreviewRasterHeader } from '../media/preview-raster-header-check'
import { isPathAbsentError } from './filesystem/access/filesystem-path-containment'
import { MAX_PREVIEWABLE_BINARY_SIZE } from './filesystem/filesystem-file-content-inspection'
import { openLocalRegularFile, readLocalFileBounded } from './filesystem/local-regular-file-read'
import { isTrustedUIRenderer } from './ui'

const extensions = new Set(['.jpg', '.png', '.webp'])

function requireMainWindow(event: IpcMainInvokeEvent): void {
  if (
    !event.senderFrame ||
    event.senderFrame !== event.sender.mainFrame ||
    !isTrustedUIRenderer(event.sender)
  ) {
    throw new Error('Painted backgrounds are available in the main Orca window.')
  }
}

export function registerPaintedBackgroundHandlers(): void {
  const directory = () => join(app.getPath('userData'), 'backgrounds')
  const list = async () => {
    try {
      const entries = await readdir(directory(), { withFileTypes: true })
      return entries
        .filter((entry) => entry.isFile() && extensions.has(extname(entry.name).toLowerCase()))
        .map((entry) => entry.name)
    } catch (error) {
      if (isPathAbsentError(error)) {
        return []
      }
      throw error
    }
  }

  ipcMain.handle('paintedBackground:list', (event) => {
    requireMainWindow(event)
    return list()
  })
  ipcMain.handle('paintedBackground:read', async (event, name: unknown) => {
    requireMainWindow(event)
    if (typeof name !== 'string' || !(await list()).includes(name)) {
      return null
    }
    const preview = filePreviewForPath(name)
    if (preview?.kind !== 'image') {
      return null
    }
    const root = await realpath(directory())
    const path = join(root, name)
    const expected = await lstat(path)
    if (!expected.isFile()) {
      return null
    }
    const { handle, stats } = await openLocalRegularFile(path)
    try {
      if (stats.ino !== expected.ino || stats.dev !== expected.dev) {
        return null
      }
      await assertLocalPreviewRasterHeader(preview, handle, stats.size)
      const bytes = await readLocalFileBounded(handle, MAX_PREVIEWABLE_BINARY_SIZE, stats.size)
      return `data:${preview.mimeType};base64,${bytes.toString('base64')}`
    } finally {
      await handle.close()
    }
  })
}
