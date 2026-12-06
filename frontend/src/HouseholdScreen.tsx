import { useEffect, useState } from 'react'
import { api, ApiError, type Household, type Score, type Slot } from './api'
import { AwayForm } from './AwayForm'
import { ErrorText } from './ErrorText'
import { Lines } from './Lines'
import { MemberDot } from './MemberDot'
import { WhyPanel } from './WhyPanel'
import { choreCode, memberColour } from './members'
import { daysLeft, findGaps, formatDay, formatTime, lastDay, nowBoard, pointsSpread, spread, weeksPlanned, type Gap } from './rota'

/** The main screen: what's due now, and the proof that it's fair. */
export function HouseholdScreen({ household }: { household: Household }) {
  const [slots, setSlots] = useState<Slot[] | null>(null)
  const [scores, setScores] = useState<Score[] | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [now, setNow] = useState(() => new Date())
  const [version, setVersion] = useState(0) // bump to load the rota again after a change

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

  const reload = () => setVersion((v) => v + 1)
  // Turns the engine left out because nobody was free: shown, so anyone can volunteer.
  const gaps = slots ? findGaps(household.tasks, slots, weeksPlanned(slots, household.start), household.start) : []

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
            <NowBoard household={household} slots={slots} gaps={gaps} now={now} onChange={reload} />
            <AwayForm household={household} slots={slots} onChange={reload} />
            <ShareOfWork household={household} scores={scores} />
          </div>
          <div className="layout__main">
            <TurnsTable household={household} scores={scores} />
            <Lines household={household} slots={slots} gaps={gaps} now={now} />
          </div>
        </div>
      )}
    </div>
  )
}

function NowBoard({ household, slots, gaps, now, onChange }: { household: Household; slots: Slot[]; gaps: Gap[]; now: Date; onChange: () => void }) {
  const items = nowBoard(slots, now)
  const t = now.getTime()
  const open = gaps.filter((g) => Date.parse(g.start) <= t && t < Date.parse(g.end))
  return (
    <section className="board" aria-labelledby="now-heading">
      <div className="board__head">
        <h2 id="now-heading" className="board__title">Now</h2>
        <span className="board__date">{formatDay(now).toUpperCase()}</span>
      </div>
      {items.length === 0 && open.length === 0 && <p className="board__empty">Nothing due right now. Enjoy it.</p>}
      <ul className="board__list">
        {items.map(({ slot, late }) => (
          <NowRow key={slot.id} household={household} slot={slot} late={late} now={now} onChange={onChange} />
        ))}
        {open.map((g) => (
          <li key={`${g.task_id}-${g.start}`} className="board__row board__row--open">
            <div className="board__line">
              <span className="code code--open">{choreCode(g.task_name)}</span>
              <span className="board__chore">{g.task_name}</span>
              <span className="board__due">by {formatDay(new Date(Date.parse(g.end) - 1))}</span>
            </div>
            <p className="board__open-note">Nobody’s free for this one. Anyone around can volunteer.</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function NowRow({ household, slot, late, now, onChange }: { household: Household; slot: Slot; late: boolean; now: Date; onChange: () => void }) {
  const others = household.members.filter((m) => m.id !== slot.member_id)
  const [swapping, setSwapping] = useState(false)
  const [showWhy, setShowWhy] = useState(false)
  const [toMember, setToMember] = useState(others[0]?.id ?? 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const left = daysLeft(slot, now)
  const errorId = `slot-${slot.id}-error`

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      setSwapping(false)
      onChange()
    } catch (e) {
      // Keep the choice they made, so they can pick someone else and try again.
      setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="board__row">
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

      <button type="button" className="board__why" onClick={() => setShowWhy(true)}>
        Why {slot.member_name}?
      </button>
      {showWhy && <WhyPanel household={household} slotId={slot.id} onClose={() => setShowWhy(false)} />}

      {!swapping && (
        <div className="board__actions">
          <button type="button" className="button button--light" disabled={busy} onClick={() => run(() => api.complete(slot.id))}>
            <CheckIcon /> Done
          </button>
          {others.length > 0 && (
            <button type="button" className="button button--ghost" disabled={busy} onClick={() => { setSwapping(true); setError(null) }}>
              Swap
            </button>
          )}
        </div>
      )}

      {swapping && (
        <form
          className="board__swap"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => api.swap(slot.id, toMember))
          }}
        >
          <label className="field">
            <span className="field__label">Give {slot.task_name.toLowerCase()} to</span>
            <select
              className="input input--on-dark"
              value={toMember}
              onChange={(e) => setToMember(Number(e.target.value))}
              aria-invalid={!!error}
              aria-describedby={error ? errorId : undefined}
            >
              {others.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </label>
          <div className="board__actions">
            <button type="submit" className="button button--light" disabled={busy}>
              {busy ? 'Swapping…' : 'Swap'}
            </button>
            <button type="button" className="button button--ghost" onClick={() => { setSwapping(false); setError(null) }}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="board__error">
          <ErrorText id={errorId}>{error}</ErrorText>
        </div>
      )}
    </li>
  )
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3 8.5l3.2 3L13 4.5" />
    </svg>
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
