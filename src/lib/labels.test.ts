import { describe, expect, it } from 'vitest'
import { classifyMove } from './labels'

describe('move labels', () => {
  it.each([
    [50, 45, 'Best'],
    [50, 30, 'Excellent'],
    [50, 0, 'Good'],
    [100, 0, 'Inaccuracy'],
    [200, 0, 'Mistake'],
    [400, 0, 'Blunder'],
  ])('classifies %i versus %i as %s', (best, played, label) => {
    expect(classifyMove(best, played).label).toBe(label)
  })

  it('does not report negative loss when scores fluctuate', () => {
    expect(classifyMove(20, 25).loss).toBe(0)
  })
})
