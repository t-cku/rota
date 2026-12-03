// Turns the engine's explanation into the steps shown in the "Why me?" panel.
import type { Candidate, Explanation } from './api'

export type RowState = 'in' | 'out' | 'winner'
export type WhyRow = { memberId: number; name: string; value: string; state: RowState }
export type WhyStep = { n: number; rule: string; result: string; decided: boolean; rows: WhyRow[] }

const ORDER = ['only_one_free', 'fewest_turns', 'lowest_points', 'lowest_id'] as const

/** The four rules in order. Rules before the deciding one show a tie, the deciding one
 *  shows the winner, and rules after it are "not needed". */
export function whySteps(e: Explanation): WhyStep[] {
  const chore = e.slot.task_name
  const decidedAt = e.decided_by === 'nobody_free' ? 0 : ORDER.indexOf(e.decided_by)
  const free = e.candidates.filter((c) => c.available)
  const winner = e.candidates.find((c) => c.member_id === e.picked_member_id)

  const step0: WhyStep = {
    n: 0,
    rule: 'Who is free?',
    result: e.decided_by === 'nobody_free' ? 'NOBODY' : decidedAt === 0 ? `ONLY ${upper(winner)}` : `${free.length} FREE`,
    decided: decidedAt === 0,
    rows: e.candidates.map((c) => ({
      memberId: c.member_id,
      name: c.member_name,
      value: c.available ? 'free' : 'away',
      state: !c.available ? 'out' : decidedAt === 0 ? 'winner' : 'in',
    })),
  }

  const rules: { rule: string; key: (c: Candidate) => number; label: (c: Candidate) => string }[] = [
    { rule: `Fewest turns at ${chore}`, key: (c) => c.turns, label: (c) => `${c.turns} ${c.turns === 1 ? 'turn' : 'turns'}` },
    { rule: 'Lowest total points so far', key: (c) => c.points, label: (c) => `${c.points} pts` },
    { rule: 'Lowest member id', key: (c) => c.member_id, label: (c) => `id ${c.member_id}` },
  ]

  let field = free // who is still in the running
  const steps = [step0]
  rules.forEach((r, i) => {
    const n = i + 1
    if (decidedAt === 0 || n > decidedAt) {
      steps.push({ n, rule: r.rule, result: 'NOT NEEDED', decided: false, rows: [] })
      return
    }
    const best = Math.min(...field.map(r.key))
    const decided = n === decidedAt
    steps.push({
      n,
      rule: r.rule,
      result: decided ? upper(winner) : 'TIE',
      decided,
      rows: field.map((c) => ({
        memberId: c.member_id,
        name: c.member_name,
        value: r.label(c),
        state: r.key(c) !== best ? 'out' : decided ? 'winner' : 'in',
      })),
    })
    field = field.filter((c) => r.key(c) === best)
  })
  return steps
}

/** One sentence for the result box. */
export function whyResult(e: Explanation): string {
  const picked = e.candidates.find((c) => c.member_id === e.picked_member_id)?.member_name
  const holder = e.slot.member_name
  if (e.decided_by === 'nobody_free') return 'Nobody was free, so the rule couldn’t pick anyone.'
  if (e.slot.swapped) return `The rule picked ${picked}. Then it was swapped to ${holder}, by agreement.`
  if (e.picked_member_id !== e.slot.member_id) {
    return `The rule would pick ${picked} today. ${holder} got it earlier, before later changes such as new away dates.`
  }
  const n = ORDER.indexOf(e.decided_by as (typeof ORDER)[number])
  return `${holder} · decided at rule ${n}. Same inputs always give the same rota; no one picked this by hand.`
}

function upper(c: Candidate | undefined): string {
  return (c?.member_name ?? '').toUpperCase()
}
