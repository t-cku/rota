import { useEffect, useState } from 'react'
import { api, ApiError, type Household, type Score, type Slot } from './api'
import { ErrorText } from './ErrorText'
import { MemberDot } from './MemberDot'
import { choreCode, memberColour } from './members'
import { daysLeft, formatDay, formatTime, lastDay, nowBoard, pointsSpread, spread } from './rota'

/** The main screen: what's due now, and the proof that it's fair. */
export function HouseholdScreen({ household }: { household: Household }) {
  const [slots, setSlots] = useState<Slot[] | null>(null)
  const [scores, setScores] = useState<Score[] | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [now, setNow] = useState(() => new Date())
  const [version] = useState(0) // bumped in the next step to reload after a change

  // Keep the clock (and what counts as "now") up to date.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    let current = true
    Promise.all([api.rota(household.id), api.fairness(household.id)]).then(
      ([rota, fairness]) => {
        if (!current) return
        setSlots(rota)
        setScores(fairness)
        setError(null)
      },
      (e) => current && setError(e instanceof ApiError ? e : new ApiError(0, 'Something went wrong. Please try again.')),
    )
    return () => {
      current = false
    }
  }, [household.id, version])

  return (
    <div className="page">
      <header className="masthead">
        <div className="masthead__title">
          <span className="label">Rota</span>
          <h1>{household.name}</h1>
          <span className="masthead__people">{household.members.map((m) => m.name).join(' · ')}</span>
        </div>
        <p className="masthead__clock">
          <time dateTime={now.toISOString()}>{formatDay(now).toUpperCase()} · {formatTime(now)} UTC</time>
        </p>
      </header>

      {error && (
        <div className="notice">
          <ErrorText>{error.message}</ErrorText>
        </div>
      )}

      {!error && (!slots || !scores) && <p className="notice label" aria-busy="true">Loading the rota…</p>}

      {slots && scores && (
        <div className="layout">
          <div className="layout__side">
            <NowBoard household={household} slots={slots} now={now} />
            <ShareOfWork household={household} scores={scores} />
          </div>
          <div className="layout__main">
            <TurnsTable household={household} scores={scores} />
          </div>
        </div>
      )}
    </div>
  )
}

function NowBoard({ household, slots, now }: { household: Household; slots: Slot[]; now: Date }) {
  const items = nowBoard(slots, now)
  return (
    <section className="board" aria-labelledby="now-heading">
      <div className="board__head">
        <h2 id="now-heading" className="board__title">Now</h2>
        <span className="board__date">{formatDay(now).toUpperCase()}</span>
      </div>
      {items.length === 0 && <p className="board__empty">Nothing due right now. Enjoy it.</p>}
      <ul className="board__list">
        {items.map(({ slot, late }) => {
          const left = daysLeft(slot, now)
          return (
            <li key={slot.id} className="board__row">
              <div className="board__line">
                <span className="code code--light">{choreCode(slot.task_name)}</span>
                <span className="board__chore">{slot.task_name}</span>
                <span className={late ? 'board__due board__due--late' : 'board__due'}>
                  {late ? `Late · ${formatDay(lastDay(slot))}` : `by ${formatDay(lastDay(slot))}`}
                </span>
              </div>
              <div className="board__line">
                <span className="board__who">
                  <MemberDot members={household.members} memberId={slot.member_id} />
                  {slot.member_name}
                  {slot.swapped && <span className="tag">Swapped</span>}
                </span>
                {!late && <span className="board__left">{left === 0 ? 'last day' : `${left} ${left === 1 ? 'day' : 'days'} left`}</span>}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function TurnsTable({ household, scores }: { household: Household; scores: Score[] }) {
  const chores = household.tasks.map((t) => t.name)
  return (
    <section className="panel" aria-labelledby="turns-heading">
      <div className="section-head">
        <h2 id="turns-heading" className="panel__title">Turns per chore</h2>
        <span className="mono muted small">fair = everyone within 1 turn of each chore</span>
      </div>
      <div className="table-wrap">
        <table className="turns">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Roommate</span>
              </th>
              {chores.map((c) => (
                <th key={c} scope="col">{c}</th>
              ))}
              <th scope="col">Points</th>
            </tr>
          </thead>
          <tbody>
            {scores.map((s) => (
              <tr key={s.member_id}>
                <th scope="row">
                  <span className="row row--tight">
                    <MemberDot members={household.members} memberId={s.member_id} />
                    {s.member_name}
                  </span>
                </th>
                {chores.map((c) => (
                  <td key={c}>{s.chores[c] ?? 0}</td>
                ))}
                <td className="turns__points">{s.points_assigned}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Spread</th>
              {chores.map((c) => (
                <td key={c}>{spread(scores, c)}</td>
              ))}
              <td>{pointsSpread(scores)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="muted small">
        Spread is the gap between who has had a chore the most and the least. Skipped chores don’t count.
      </p>
    </section>
  )
}

function ShareOfWork({ household, scores }: { household: Household; scores: Score[] }) {
  const max = Math.max(1, ...scores.map((s) => s.points_assigned))
  const sorted = [...scores].sort((a, b) => a.member_name.localeCompare(b.member_name))
  return (
    <section className="panel" aria-labelledby="share-heading">
      <div className="section-head">
        <h2 id="share-heading" className="panel__title panel__title--small">Share of work</h2>
        <span className="mono muted small">points done / assigned</span>
      </div>
      <ul className="share">
        {sorted.map((s) => {
          const colour = memberColour(household.members.findIndex((m) => m.id === s.member_id))
          return (
            <li key={s.member_id} className="share__row">
              <span>{s.member_name}</span>
              <span
                className="share__track"
                role="img"
                aria-label={`${s.member_name}: ${s.points_done} of ${s.points_assigned} points done`}
              >
                <span className="share__assigned" style={{ width: `${(s.points_assigned / max) * 100}%`, borderColor: colour.fill }} />
                <span className="share__done" style={{ width: `${(s.points_done / max) * 100}%`, background: colour.fill }} />
              </span>
              <span className="mono small share__score">{s.points_done}/{s.points_assigned}</span>
            </li>
          )
        })}
      </ul>
      <p className="mono muted small">Alphabetical, never ranked.</p>
    </section>
  )
}
