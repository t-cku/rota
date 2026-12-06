// Small pure helpers for showing the rota. All times are UTC.
import type { Score, Slot, Task } from './api'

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

const DAY = 86_400_000
const WEEK = 7 * DAY

/** Midnight UTC on the Sunday of this week: where a new household's rota starts. */
export function startOfWeek(now: Date): Date {
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  return new Date(midnight - now.getUTCDay() * DAY) // getUTCDay(): Sunday = 0
}

/** How many weeks the current rota covers, so generating again plans the same period.
 *  The engine makes slots that start before start + weeks, so: weeks = (last start's week) + 1. */
export function weeksPlanned(slots: Slot[], start: string): number {
  if (!slots.length) return 8
  const lastStart = Math.max(...slots.map((s) => Date.parse(s.start)))
  return Math.min(52, Math.max(1, Math.floor((lastStart - Date.parse(start)) / WEEK) + 1))
}

/** Turn an inclusive pair of calendar days ("2026-12-10", "2026-12-13") into the UTC period
 *  the backend wants: from the start of the first day to the start of the day after the last. */
export function awayPeriod(from: string, to: string): { start: string; end: string } {
  const end = new Date(Date.parse(`${to}T00:00:00Z`) + 86_400_000)
  return { start: `${from}T00:00:00Z`, end: end.toISOString().replace('.000Z', 'Z') }
}

/** A chore turn the engine left out because nobody was free. */
export type Gap = { task_id: number; task_name: string; start: string; end: string }

/** Every turn the rota should have (each chore every N days from the household's start, for `weeks`)
 *  that has no slot: nobody was free, so anyone can volunteer. Same dates as the engine makes. */
export function findGaps(tasks: Task[], slots: Slot[], weeks: number, start: string): Gap[] {
  const have = new Set(slots.map((s) => `${s.task_id}@${Date.parse(s.start)}`))
  const first = Date.parse(start)
  const windowEnd = first + weeks * WEEK
  const gaps: Gap[] = []
  for (const task of tasks) {
    const every = task.every_n_days * 86_400_000
    for (let t = first; t < windowEnd; t += every) {
      if (!have.has(`${task.id}@${t}`)) {
        gaps.push({ task_id: task.id, task_name: task.name, start: iso(t), end: iso(t + every) })
      }
    }
  }
  return gaps.sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.task_id - b.task_id)
}

function iso(t: number): string {
  return new Date(t).toISOString().replace('.000Z', 'Z')
}
