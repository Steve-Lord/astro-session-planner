import { describe, expect, it } from 'vitest'
import { fromZonedTime } from 'date-fns-tz'
import { sortEntries } from '../../src/lib/plan/sortEntries'
import type { PlanEntry } from '../../src/lib/types'

const at = (iso: string) => fromZonedTime(iso, 'Europe/London').getTime()
const entry = (id: string, start: number, score: number): PlanEntry =>
  ({ target: { id }, best: { start, end: start + 3600000 }, score }) as unknown as PlanEntry

// Score order as planNight returns it (descending score).
const plan: PlanEntry[] = [
  entry('a', at('2026-11-23T01:00:00'), 0.9),
  entry('b', at('2026-11-22T23:00:00'), 0.8),
  entry('c', at('2026-11-22T18:00:00'), 0.7),
  entry('d', at('2026-11-22T23:00:00'), 0.6),
  entry('e', at('2026-11-23T04:30:00'), 0.5),
]
const ids = (es: PlanEntry[]) => es.map((e) => e.target.id)

describe('sortEntries', () => {
  it('score keeps the plan order', () => {
    expect(sortEntries(plan, 'score')).toBe(plan)
  })

  it('time is ascending by best start across local midnight', () => {
    // 23:00 sorts before 01:00 the next day.
    expect(ids(sortEntries(plan, 'time'))).toEqual(['c', 'b', 'd', 'a', 'e'])
  })

  it('time ties go to the higher score', () => {
    const tied = [entry('low', 100, 0.2), entry('high', 100, 0.9), entry('mid', 100, 0.5)]
    expect(ids(sortEntries(tied, 'time'))).toEqual(['high', 'mid', 'low'])
  })

  it('does not reorder the plan itself', () => {
    const before = ids(plan)
    sortEntries(plan, 'time')
    expect(ids(plan)).toEqual(before)
  })
})
