import type { Household, Slot } from './api'
import { choreCode, initial, memberColour } from './members'
import { formatShortDay } from './rota'

type Kind = 'done' | 'skipped' | 'late' | 'now' | 'next'

/** For each chore, a line of stops: who had each turn, in order. The last 6, the current one and the next 3. */
export function Lines({ household, slots, now }: { household: Household; slots: Slot[]; now: Date }) {
  const t = now.getTime()
  return (
    <section className="panel" aria-labelledby="lines-heading">
      <div className="section-head">
        <h2 id="lines-heading" className="panel__title panel__title--small">Every turn, in order</h2>
        <span className="mono muted small">oldest → newest</span>
      </div>
      {household.tasks.map((task) => {
        const turns = slots.filter((s) => s.task_id === task.id)
        const current = turns.findIndex((s) => Date.parse(s.start) <= t && t < Date.parse(s.end))
        const pivot = current === -1 ? turns.findIndex((s) => Date.parse(s.start) > t) : current
        const at = pivot === -1 ? turns.length : pivot
        const shown = turns.slice(Math.max(0, at - 6), at + 4)
        return (
          <div key={task.id} className="line">
            <div className="line__name">
              <span className="code">{choreCode(task.name)}</span>
              <span className="line__title">{task.name}</span>
              <span className="mono small muted">
                {task.weight} {task.weight === 1 ? 'pt' : 'pts'} · every {task.every_n_days === 1 ? 'day' : `${task.every_n_days} days`}
              </span>
            </div>
            <div className="line__track-wrap">
              <ol className="line__track" aria-label={`${task.name} turns`}>
                {shown.map((s) => {
                  const kind = kindOf(s, t)
                  const index = household.members.findIndex((m) => m.id === s.member_id)
                  const colour = memberColour(index)
                  const day = formatShortDay(new Date(s.start))
                  return (
                    <li key={s.id} className={`stop stop--${kind}`}>
                      <span className="stop__tag mono" aria-hidden="true">{kind === 'now' ? 'NOW' : kind === 'skipped' ? 'SKIP' : kind === 'late' ? 'LATE' : ''}</span>
                      <span
                        className="stop__dot"
                        style={kind === 'next' ? { borderColor: colour.fill, color: colour.fill } : kind === 'skipped' ? undefined : { background: colour.fill, color: colour.text }}
                        aria-hidden="true"
                      >
                        {initial(s.member_name)}
                      </span>
                      <span className="stop__date mono">{day}</span>
                      <span className="visually-hidden">{`${day}: ${s.member_name}, ${label(kind)}${s.swapped ? ', swapped' : ''}`}</span>
                    </li>
                  )
                })}
              </ol>
            </div>
          </div>
        )
      })}
      <p className="legend mono small muted" aria-hidden="true">
        <span><i className="legend__dot legend__dot--done" /> done</span>
        <span><i className="legend__dot legend__dot--now" /> now</span>
        <span><i className="legend__dot legend__dot--next" /> planned</span>
        <span><i className="legend__dot legend__dot--skipped" /> skipped</span>
      </p>
    </section>
  )
}

function kindOf(s: Slot, t: number): Kind {
  if (s.status === 'done') return 'done'
  if (s.status === 'skipped') return 'skipped'
  if (Date.parse(s.end) <= t) return 'late'
  if (Date.parse(s.start) <= t) return 'now'
  return 'next'
}

function label(kind: Kind): string {
  return { done: 'done', skipped: 'skipped', late: 'late', now: 'due now', next: 'planned' }[kind]
}
