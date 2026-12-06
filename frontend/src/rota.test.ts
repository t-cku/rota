import { describe, expect, it } from 'vitest'
import type { Score, Slot } from './api'
import { awayPeriod, daysLeft, findGaps, formatDay, lastDay, nowBoard, pointsSpread, spread, startOfWeek, weeksPlanned } from './rota'

function slot(id: number, start: string, end: string, status: Slot['status'] = 'pending'): Slot {
  return {
    id, task_id: 1, task_name: 'Bins', member_id: 1, member_name: 'Maya',
    start: `${start}T00:00:00Z`, end: `${end}T00:00:00Z`, status, swapped: false,
  }
}

const NOW = new Date('2026-12-03T14:00:00Z')
const START = '2026-11-01T00:00:00Z'

describe('dates', () => {
  it('formats a UTC day', () => {
    expect(formatDay(NOW)).toBe('Thu 3 Dec')
  })

  it('treats the end as exclusive: due by the day before', () => {
    expect(formatDay(lastDay(slot(1, '2026-11-29', '2026-12-06')))).toBe('Sat 5 Dec')
  })

  it('counts whole days left', () => {
    expect(daysLeft(slot(1, '2026-11-29', '2026-12-06'), NOW)).toBe(2)
    expect(daysLeft(slot(1, '2026-12-03', '2026-12-04'), NOW)).toBe(0)
  })
})

describe('nowBoard', () => {
  it('shows started pending chores and late ones, soonest due first', () => {
    const slots = [
      slot(1, '2026-11-29', '2026-12-06'), // current
      slot(2, '2026-11-28', '2026-12-01'), // late
      slot(3, '2026-12-01', '2026-12-04', 'done'), // done: hidden
      slot(4, '2026-12-05', '2026-12-07'), // not started: hidden
    ]
    expect(nowBoard(slots, NOW).map((i) => [i.slot.id, i.late])).toEqual([[2, true], [1, false]])
  })
})

describe('spread', () => {
  const scores: Score[] = [
    { member_id: 1, member_name: 'Maya', points_assigned: 16, points_done: 13, chores: { Bins: 5, Kitchen: 3 } },
    { member_id: 2, member_name: 'Jordan', points_assigned: 17, points_done: 15, chores: { Bins: 4, Kitchen: 3 } },
  ]

  it('is the gap between most and fewest turns at one chore', () => {
    expect(spread(scores, 'Bins')).toBe(1)
    expect(spread(scores, 'Kitchen')).toBe(0)
  })

  it('works for points too', () => {
    expect(pointsSpread(scores)).toBe(1)
  })
})

describe('startOfWeek', () => {
  it('goes back to Sunday midnight UTC', () => {
    expect(startOfWeek(NOW).toISOString()).toBe('2026-11-29T00:00:00.000Z') // Thu 3 Dec -> Sun 29 Nov
  })

  it('stays on a Sunday', () => {
    expect(startOfWeek(new Date('2026-11-29T23:59:00Z')).toISOString()).toBe('2026-11-29T00:00:00.000Z')
  })
})

describe('weeksPlanned', () => {
  it('covers the week of the last slot', () => {
    expect(weeksPlanned([slot(1, '2026-11-01', '2026-11-08')], START)).toBe(1)
    expect(weeksPlanned([slot(1, '2026-11-01', '2026-11-08'), slot(2, '2026-12-26', '2026-12-28')], START)).toBe(8)
  })

  it('defaults to 8 weeks for an empty rota', () => {
    expect(weeksPlanned([], START)).toBe(8)
  })
})

describe('awayPeriod', () => {
  it('includes the whole last day', () => {
    expect(awayPeriod('2026-12-10', '2026-12-13')).toEqual({ start: '2026-12-10T00:00:00Z', end: '2026-12-14T00:00:00Z' })
  })

  it('handles a single day and a month change', () => {
    expect(awayPeriod('2026-11-30', '2026-11-30')).toEqual({ start: '2026-11-30T00:00:00Z', end: '2026-12-01T00:00:00Z' })
  })
})

describe('findGaps', () => {
  const bins = { id: 1, name: 'Bins', weight: 1, every_n_days: 3 }

  it('finds turns with no slot (nobody was free)', () => {
    // 1 week, every 3 days -> 1, 4 and 7 Nov. The 4 Nov turn is missing.
    const slots = [slot(1, '2026-11-01', '2026-11-04'), slot(2, '2026-11-07', '2026-11-10')]
    expect(findGaps([bins], slots, 1, START)).toEqual([
      { task_id: 1, task_name: 'Bins', start: '2026-11-04T00:00:00Z', end: '2026-11-07T00:00:00Z' },
    ])
  })

  it('finds nothing when every turn has someone', () => {
    const slots = [slot(1, '2026-11-01', '2026-11-04'), slot(2, '2026-11-04', '2026-11-07'), slot(3, '2026-11-07', '2026-11-10')]
    expect(findGaps([bins], slots, 1, START)).toEqual([])
  })
})
