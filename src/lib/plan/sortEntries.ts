import type { PlanEntry } from '../types'

export type TonightSort = 'score' | 'time'

/**
 * Tonight's row order. 'score' is the plan's own order (returned as is); 'time' is a sorted copy,
 * ascending by best-window start (absolute time, so it runs through local midnight), ties to the
 * higher score.
 */
export function sortEntries(entries: PlanEntry[], mode: TonightSort): PlanEntry[] {
  if (mode !== 'time') return entries
  return [...entries].sort((a, b) => a.best.start - b.best.start || b.score - a.score)
}
