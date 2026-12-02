// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { RaTaskQuickAdd } from './RaTaskQuickAdd'

afterEach(cleanup)

it('submits plain task text with the active company and shared queue defaults', async () => {
  const submitted: unknown[] = []
  render(
    <RaTaskQuickAdd
      inputRef={null}
      activeCompany="EV"
      pending={false}
      disabled={false}
      onAdd={async (...args) => {
        submitted.push(args)
        return true
      }}
    />
  )
  expect(screen.getByRole('button', { name: 'Company: EcoValley' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Owner: Any agent' })).toBeTruthy()
  const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Task text' })
  fireEvent.change(input, { target: { value: '  Check stock  ' } })
  // Browsers submit this form when Enter is pressed in its only text input.
  fireEvent.submit(screen.getByRole('form', { name: 'Add a task' }))
  await waitFor(() => expect(input.value).toBe(''))
  expect(submitted).toEqual([['EV', 'any', 'Check stock']])
})
