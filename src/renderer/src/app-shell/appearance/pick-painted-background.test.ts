import { expect, it } from 'vitest'
import { pickPaintedBackground } from './pick-painted-background'

it('picks randomly from the images other than the current one', () => {
  const names = ['ashoka.jpg', 'federer.png', 'jobs.webp']
  expect(pickPaintedBackground(names, null, () => 0)).toBe('ashoka.jpg')
  expect(pickPaintedBackground(names, 'ashoka.jpg', () => 0)).toBe('federer.png')
  expect(pickPaintedBackground(names, 'ashoka.jpg', () => 0.99)).toBe('jobs.webp')
  expect(pickPaintedBackground(['jobs.webp'], 'jobs.webp')).toBeNull()
  expect(pickPaintedBackground([], null)).toBeNull()
})
