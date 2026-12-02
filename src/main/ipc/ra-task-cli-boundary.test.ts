// RA: Protect the renderer-to-CLI argument and output boundary.
import { describe, expect, it } from 'vitest'
import { raTaskCliArgs } from './ra-task-cli-action'
import { parseTaskCliOutput, parseTaskCompletionLog, taskActionOutput } from './ra-task-cli-output'

describe('RA Tasks CLI boundary', () => {
  it('keeps task text in a single positional argument even when it looks like an option', () => {
    expect(
      raTaskCliArgs({
        command: 'add',
        company: 'SETUP',
        owner: 'any',
        task: '--store C:/somewhere/else & "quoted"',
        inFlight: true
      })
    ).toEqual([
      'add',
      '--state',
      'doing',
      '--force',
      '--',
      'SETUP',
      'box',
      '--store C:/somewhere/else & "quoted"'
    ])
    expect(() => raTaskCliArgs({ command: 'start', id: '--store' })).toThrow()
    expect(() => raTaskCliArgs({ command: 'block', id: 'T104', reason: 'one\ntwo' })).toThrow()
    expect(
      raTaskCliArgs({
        command: 'add',
        company: 'EV',
        owner: 'box',
        task: 'Check stock',
        project: '--store=elsewhere'
      })
    ).toEqual(['add', '--project=--store=elsewhere', '--', 'EV', 'box', 'Check stock'])
  })

  it('decodes a real CLI completion receipt and rejects refused or malformed output', () => {
    const task = {
      id: 'T104',
      company: 'A2Z',
      task: 'Check stock',
      owner: 'claude',
      state: 'done',
      blocked_on: '',
      due: '',
      added: '2026-12-02',
      files: []
    }
    expect(parseTaskCliOutput(JSON.stringify(task), 0, taskActionOutput)).toEqual(task)
    const enriched = {
      ...task,
      project: 'Brand film',
      priority: 4,
      tags: ['review'],
      checklist: ['- [x] Check labels', '- [ ] Check sound']
    }
    expect(parseTaskCliOutput(JSON.stringify(enriched), 0, taskActionOutput)).toEqual({
      ...enriched,
      priority: '4'
    })
    expect(() =>
      parseTaskCliOutput(JSON.stringify({ ...enriched, priority: 5 }), 0, taskActionOutput)
    ).toThrow('invalid task data')
    expect(() => parseTaskCliOutput('{"error":"Doing is full."}', 1, taskActionOutput)).toThrow(
      'Doing is full.'
    )
    expect(() => parseTaskCliOutput('{}', 0, taskActionOutput)).toThrow('invalid task data')
    expect(
      parseTaskCompletionLog('11:05:49 · STATE · T104 done · [A2Z/claude] Check stock\n')
    ).toEqual([
      { id: 'T104', company: 'A2Z', task: 'Check stock', owner: 'claude', completedAt: '11:05:49' }
    ])
  })
})
