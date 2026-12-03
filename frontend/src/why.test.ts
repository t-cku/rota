import { describe, expect, it } from 'vitest'
import type { Candidate, Explanation } from './api'
import { whyResult, whySteps } from './why'

function c(id: number, name: string, turns: number, points: number, available = true): Candidate {
  return { member_id: id, member_name: name, available, turns, points }
}

function explanation(decided_by: Explanation['decided_by'], picked: number | null, candidates: Candidate[], extra: Partial<Explanation['slot']> = {}): Explanation {
  return {
    slot: {
      id: 9, task_id: 3, task_name: 'Bathroom', member_id: picked ?? 1, member_name: 'Priya',
      start: '2026-11-29T00:00:00Z', end: '2026-12-06T00:00:00Z', status: 'pending', swapped: false, ...extra,
    },
    weight: 3, decided_by, picked_member_id: picked, candidates,
  }
}

// The mockup's example: Sam is away, three tie on turns, Priya has the fewest points.
const bathroom = explanation('lowest_points', 3, [c(1, 'Maya', 1, 12), c(2, 'Jordan', 1, 13), c(3, 'Priya', 1, 11), c(4, 'Sam', 0, 10, false)])

describe('whySteps', () => {
  it('walks the rules until one decides', () => {
    const steps = whySteps(bathroom)
    expect(steps.map((s) => [s.n, s.result])).toEqual([[0, '3 FREE'], [1, 'TIE'], [2, 'PRIYA'], [3, 'NOT NEEDED']])
  })

  it('marks who is out, still in, and the winner', () => {
    const [free, turns, points] = whySteps(bathroom)
    expect(free.rows.map((r) => r.state)).toEqual(['in', 'in', 'in', 'out'])
    expect(turns.rows.map((r) => r.value)).toEqual(['1 turn', '1 turn', '1 turn'])
    expect(points.rows.map((r) => [r.name, r.state])).toEqual([['Maya', 'out'], ['Jordan', 'out'], ['Priya', 'winner']])
  })

  it('stops at step 0 when only one person is free', () => {
    const e = explanation('only_one_free', 2, [c(1, 'Maya', 0, 0, false), c(2, 'Jordan', 3, 9)])
    const steps = whySteps(e)
    expect(steps[0].result).toBe('ONLY JORDAN')
    expect(steps.slice(1).every((s) => s.result === 'NOT NEEDED')).toBe(true)
  })
})

describe('whyResult', () => {
  it('names the deciding rule', () => {
    expect(whyResult(bathroom)).toMatch(/^Priya · decided at rule 2\./)
  })

  it('explains a swap', () => {
    const swapped = explanation('fewest_turns', 1, [c(1, 'Maya', 0, 0), c(2, 'Jordan', 1, 1)], { member_id: 2, member_name: 'Jordan', swapped: true })
    expect(whyResult(swapped)).toBe('The rule picked Maya. Then it was swapped to Jordan, by agreement.')
  })
})
