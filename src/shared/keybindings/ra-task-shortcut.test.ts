// RA: The Tasks command remains reachable from agent terminals.
import { describe, expect, it } from 'vitest'
import { findKeybindingConflicts } from './formatting'
import { keybindingMatchesAction } from './matching'

describe('RA Tasks shortcut', () => {
  it('matches Alt+Shift+T without taking another registered chord on each platform', () => {
    const chord = { key: 'T', code: 'KeyT', altKey: true, shiftKey: true }
    for (const platform of ['darwin', 'linux', 'win32'] as const) {
      expect(keybindingMatchesAction('ra.tasks', chord, platform)).toBe(true)
      expect(findKeybindingConflicts(platform, {}, { relevantActionIds: ['ra.tasks'] })).toEqual([])
    }
    expect(keybindingMatchesAction('ra.tasks', chord, 'win32', { 'ra.tasks': [] })).toBe(false)
  })
})
