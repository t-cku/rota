import { useState, type FormEvent } from 'react'
import { api, ApiError, type Household, type Slot } from './api'
import { ErrorText } from './ErrorText'
import { awayPeriod, formatDay, weeksPlanned } from './rota'

type Errors = { from?: string; to?: string; general?: string }

/** "I'm away": pick your name and the days, then the rota is planned again around you. */
export function AwayForm({ household, slots, onChange }: { household: Household; slots: Slot[]; onChange: () => void }) {
  const [memberId, setMemberId] = useState(household.members[0]?.id ?? 0)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [saved, setSaved] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSaved(null)
    const missing: Errors = {}
    if (!from) missing.from = 'Pick the first day away.'
    if (!to) missing.to = 'Pick the last day away.'
    setErrors(missing)
    if (missing.from || missing.to) return

    setBusy(true)
    try {
      await api.addAway(household.id, { member_id: memberId, ...awayPeriod(from, to) })
      // Plan the same period again: future chores move off the person who is away.
      await api.generate(household.id, weeksPlanned(slots, household.start))
      const name = household.members.find((m) => m.id === memberId)?.name ?? 'They'
      const first = new Date(`${from}T00:00:00Z`)
      const last = new Date(`${to}T00:00:00Z`)
      setSaved(`${name} away ${formatDay(first)} – ${formatDay(last)}. Rota updated.`)
      setFrom('')
      setTo('')
      onChange()
    } catch (e) {
      // Keep the name and dates they picked, and say which one to fix.
      const message = e instanceof ApiError ? e.message : 'Something went wrong. Please try again.'
      setErrors(/end must be after start/i.test(message)
        ? { to: '“To” is before “From”. Your dates are kept: fix one and add again.' }
        : { general: message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel" aria-labelledby="away-heading">
      <h2 id="away-heading" className="panel__title panel__title--small">Away dates</h2>
      <form className="away" onSubmit={submit} noValidate>
        <label className="field away__who">
          <span className="field__label">Who</span>
          <select className="input" value={memberId} onChange={(e) => setMemberId(Number(e.target.value))}>
            {household.members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </label>
        <div className="field">
          <label className="field__label" htmlFor="away-from">From</label>
          <input
            id="away-from"
            className="input mono"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            aria-invalid={!!errors.from}
            aria-describedby={errors.from ? 'away-from-error' : undefined}
          />
          {errors.from && <ErrorText id="away-from-error">{errors.from}</ErrorText>}
        </div>
        <div className="field">
          <label className="field__label" htmlFor="away-to">To</label>
          <input
            id="away-to"
            className="input mono"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => setTo(e.target.value)}
            aria-invalid={!!errors.to}
            aria-describedby={errors.to ? 'away-to-error' : undefined}
          />
          {errors.to && <ErrorText id="away-to-error">{errors.to}</ErrorText>}
        </div>
        {errors.general && (
          <div className="away__full">
            <ErrorText>{errors.general}</ErrorText>
          </div>
        )}
        <button type="submit" className="button button--primary away__full" disabled={busy}>
          {busy ? 'Saving…' : 'Add away dates'}
        </button>
        {saved && (
          <p className="away__full mono small" role="status">
            {saved}
          </p>
        )}
      </form>
    </section>
  )
}
