// Small pure helpers for showing the rota. All times are UTC.
import type { Score, Slot } from './api'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Thu 3 Dec" */
export function formatDay(date: Date): string {
  return `${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`
}

/** "3 Dec" */
export function formatShortDay(date: Date): string {
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`
}

/** "14:05" */
export function formatTime(date: Date): string {
  return `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`
}

/** A slot's end is exclusive (midnight after the last day), so the last day to do it is the day before. */
export function lastDay(slot: Slot): Date {
  return new Date(Date.parse(slot.end) - 1)
}

/** Whole days from `now` until the slot's end: 0 means "today is the last day". */
export function daysLeft(slot: Slot, now: Date): number {
  return Math.floor((Date.parse(slot.end) - now.getTime()) / 86_400_000)
}

export type NowItem = { slot: Slot; late: boolean }

/** What needs doing now: pending chores that have started, including late ones (past their end).
 *  Late first, then by how soon they are due. */
export function nowBoard(slots: Slot[], now: Date): NowItem[] {
  const t = now.getTime()
  return slots
    .filter((s) => s.status === 'pending' && Date.parse(s.start) <= t)
    .map((slot) => ({ slot, late: Date.parse(slot.end) <= t }))
    .sort((a, b) => Date.parse(a.slot.end) - Date.parse(b.slot.end))
}

/** The gap between who has had a chore most and least. 0 or 1 is fair. */
export function spread(scores: Score[], chore: string): number {
  const turns = scores.map((s) => s.chores[chore] ?? 0)
  return turns.length ? Math.max(...turns) - Math.min(...turns) : 0
}

export function pointsSpread(scores: Score[]): number {
  const points = scores.map((s) => s.points_assigned)
  return points.length ? Math.max(...points) - Math.min(...points) : 0
}
