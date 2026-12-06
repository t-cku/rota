import { useState, type FormEvent } from 'react'
import { api, ApiError, type Household } from './api'
import { ErrorText } from './ErrorText'
import { choreCode, initial, memberColour } from './members'
import { formatDay, startOfWeek } from './rota'
import { setupErrors, type SetupErrors } from './setupErrors'

type Chore = { name: string; weight: number; days: number }

const EFFORT = [
  { label: 'Light', weight: 1 },
  { label: 'Medium', weight: 2 },
  { label: 'Heavy', weight: 3 },
]
const HOW_OFTEN = [
  { label: 'Daily', days: 1 },
  { label: '2 days', days: 2 },
  { label: '3 days', days: 3 },
  { label: 'Weekly', days: 7 },
]
const WEEKS = [4, 8, 15]
const NO_ERRORS: SetupErrors = { members: {}, chores: {} }

/** One-time setup: who lives here and the chores they share. Creates the household, then the rota. */
export function Setup({ onCreated }: { onCreated: (household: Household) => void }) {
  const [name, setName] = useState('')
  const [startsOn] = useState(() => formatDay(startOfWeek(new Date()))) // the rota starts this week
  const [members, setMembers] = useState(['', ''])
  const [chores, setChores] = useState<Chore[]>([{ name: '', weight: 1, days: 7 }])
  const [weeks, setWeeks] = useState(8)
  const [errors, setErrors] = useState<SetupErrors>(NO_ERRORS)
  const [saving, setSaving] = useState(false)

  const setMember = (i: number, value: string) => setMembers(members.map((m, j) => (j === i ? value : m)))
  const setChore = (i: number, change: Partial<Chore>) => setChores(chores.map((c, j) => (j === i ? { ...c, ...change } : c)))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaving(true)
    setErrors(NO_ERRORS)
    try {
      const household = await api.createHousehold({
        name,
        members,
        tasks: chores.map((c) => ({ name: c.name, weight: c.weight, every_n_days: c.days })),
      })
      await api.generate(household.id, weeks)
      onCreated(household)
    } catch (error) {
      // Keep everything they typed; show each problem next to its row.
      const apiError = error instanceof ApiError ? error : new ApiError(0, 'Something went wrong. Please try again.')
      setErrors(setupErrors(apiError, members, chores.map((c) => c.name)))
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="page page--narrow">
      <header className="masthead masthead--stack">
        <span className="label">Rota · New household</span>
        <h1>Set up your household</h1>
        <p className="lede">Add who lives here and the chores you share. Rota works out who does what, fairly.</p>
      </header>

      <form className="setup" onSubmit={submit} noValidate>
        <section className="setup__section">
          <label className="field">
            <span className="field__label">Household name</span>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Suite 4B"
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? 'name-error' : undefined}
            />
          </label>
          {errors.name && <ErrorText id="name-error">{errors.name}</ErrorText>}
        </section>

        <section className="setup__section">
          <div className="section-head">
            <h2>Roommates</h2>
            <span className="mono muted">{members.length}</span>
          </div>
          {members.map((member, i) => {
            const colour = memberColour(i)
            const error = errors.members[i]
            return (
              <div key={i} className="stack-2">
                <div className="row">
                  <span className="dot" style={{ background: colour.fill, color: colour.text }} aria-hidden="true">
                    {initial(member)}
                  </span>
                  <label className="grow">
                    <span className="visually-hidden">Roommate {i + 1}</span>
                    <input
                      className="input"
                      value={member}
                      onChange={(e) => setMember(i, e.target.value)}
                      placeholder={`Roommate ${i + 1}`}
                      aria-invalid={!!error}
                      aria-describedby={error ? `member-${i}-error` : undefined}
                    />
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove ${member || `roommate ${i + 1}`}`}
                    disabled={members.length === 1}
                    onClick={() => setMembers(members.filter((_, j) => j !== i))}
                  >
                    <CrossIcon />
                  </button>
                </div>
                {error && <ErrorText id={`member-${i}-error`}>{error}</ErrorText>}
              </div>
            )
          })}
          <button type="button" className="text-button" onClick={() => setMembers([...members, ''])}>
            <PlusIcon /> Add roommate
          </button>
        </section>

        <section className="setup__section">
          <div className="stack-1">
            <h2>Chores</h2>
            <p className="muted small">Effort sets the points. How often sets how many turns there are.</p>
          </div>
          {chores.map((chore, i) => {
            const error = errors.chores[i]
            return (
              <fieldset key={i} className="chore-card">
                <legend className="visually-hidden">Chore {i + 1}</legend>
                <div className="row row--end">
                  <span className="code" aria-hidden="true">{choreCode(chore.name)}</span>
                  <label className="field grow">
                    <span className="field__label">Chore name</span>
                    <input
                      className="input"
                      value={chore.name}
                      onChange={(e) => setChore(i, { name: e.target.value })}
                      placeholder="e.g. Bins"
                      aria-invalid={!!error}
                      aria-describedby={error ? `chore-${i}-error` : undefined}
                    />
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove ${chore.name || `chore ${i + 1}`}`}
                    disabled={chores.length === 1}
                    onClick={() => setChores(chores.filter((_, j) => j !== i))}
                  >
                    <CrossIcon />
                  </button>
                </div>
                {error && <ErrorText id={`chore-${i}-error`}>{error}</ErrorText>}

                <div className="field">
                  <span className="field__label" id={`effort-${i}`}>Effort</span>
                  <div className="segmented segmented--3" role="group" aria-labelledby={`effort-${i}`}>
                    {EFFORT.map((e) => (
                      <button
                        key={e.weight}
                        type="button"
                        className="segmented__option"
                        aria-pressed={chore.weight === e.weight}
                        onClick={() => setChore(i, { weight: e.weight })}
                      >
                        <span>{e.label}</span>
                        <span className="mono small">{e.weight} {e.weight === 1 ? 'pt' : 'pts'}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <span className="field__label" id={`often-${i}`}>How often</span>
                  <div className="segmented segmented--4" role="group" aria-labelledby={`often-${i}`}>
                    {HOW_OFTEN.map((f) => (
                      <button
                        key={f.days}
                        type="button"
                        className="segmented__option"
                        aria-pressed={chore.days === f.days}
                        onClick={() => setChore(i, { days: f.days })}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <label className="row small muted">
                    Every
                    <input
                      className="input input--days mono"
                      type="number"
                      min={1}
                      step={1}
                      value={chore.days}
                      onChange={(e) => setChore(i, { days: Math.max(1, Math.round(Number(e.target.value) || 1)) })}
                    />
                    days
                  </label>
                </div>
              </fieldset>
            )
          })}
          <button
            type="button"
            className="button button--dashed"
            onClick={() => setChores([...chores, { name: '', weight: 1, days: 7 }])}
          >
            <PlusIcon /> Add chore
          </button>
        </section>

        <section className="setup__section">
          <label className="field">
            <span className="field__label">Plan how many weeks?</span>
            <select className="input" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>
              {WEEKS.map((w) => (
                <option key={w} value={w}>{w} weeks</option>
              ))}
            </select>
          </label>
          <p className="mono muted small">Starts {startsOn} · times in UTC</p>
          {errors.general && <ErrorText>{errors.general}</ErrorText>}
          <button type="submit" className="button button--primary" disabled={saving}>
            {saving ? 'Creating…' : 'Create rota'}
          </button>
        </section>
      </form>
    </main>
  )
}

function CrossIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M8 3v10M3 8h10" />
    </svg>
  )
}
