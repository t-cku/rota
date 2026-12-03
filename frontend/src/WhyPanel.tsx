import { useEffect, useRef, useState } from 'react'
import { api, ApiError, type Explanation, type Household } from './api'
import { ErrorText } from './ErrorText'
import { MemberDot } from './MemberDot'
import { choreCode } from './members'
import { formatDay, lastDay } from './rota'
import { whyResult, whySteps } from './why'

/** "Why me?": the fair rule, step by step, for one chore. Opens as a modal dialog. */
export function WhyPanel({ household, slotId, onClose }: { household: Household; slotId: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [explanation, setExplanation] = useState<Explanation | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    dialog.current?.showModal()
    let current = true
    api.explain(slotId).then(
      (e) => current && setExplanation(e),
      (e) => current && setError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.'),
    )
    return () => {
      current = false
    }
  }, [slotId])

  const slot = explanation?.slot
  return (
    <dialog ref={dialog} className="why" aria-labelledby="why-title" onClose={onClose}>
      <div className="why__bar">
        <span className="label">How it was decided</span>
        <button type="button" className="icon-button" aria-label="Close" onClick={() => dialog.current?.close()}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </div>

      {error && <ErrorText>{error}</ErrorText>}
      {!error && !explanation && <p className="label" aria-busy="true">Loading…</p>}

      {explanation && slot && (
        <>
          <header className="why__head">
            <p className="row row--tight">
              <span className="code">{choreCode(slot.task_name)}</span>
              <span className="mono small muted">
                {formatDay(new Date(slot.start)).toUpperCase()} – {formatDay(lastDay(slot)).toUpperCase()} · {explanation.weight} {explanation.weight === 1 ? 'PT' : 'PTS'}
              </span>
            </p>
            <h2 id="why-title">Why {slot.member_name} got {slot.task_name}</h2>
            <p className="why__intro">
              Rota checks the same rules, in the same order, for every chore. It stops at the first rule that picks one person.
            </p>
          </header>

          <ol className="why__steps">
            {whySteps(explanation).map((step) => (
              <li key={step.n} className={step.result === 'NOT NEEDED' ? 'why__step why__step--skipped' : 'why__step'}>
                <div className="why__rule">
                  <span className="mono small why__n">{step.n}</span>
                  <span className="why__rule-text">{step.rule}</span>
                  <span className={step.decided ? 'why__result why__result--decided' : 'why__result'}>{step.result}</span>
                </div>
                {step.rows.length > 0 && (
                  <ul className="why__rows">
                    {step.rows.map((row) => (
                      <li key={row.memberId} className={`why__row why__row--${row.state}`}>
                        <MemberDot members={household.members} memberId={row.memberId} />
                        <span className="grow">{row.name}</span>
                        <span className="mono small">{row.value}</span>
                        {row.state === 'out' && <span className="visually-hidden">(out)</span>}
                        {row.state === 'winner' && <span className="visually-hidden">(picked)</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>

          <section className="why__result-box" aria-label="Result">
            <span className="label">Result</span>
            <p>{whyResult(explanation)}</p>
          </section>
        </>
      )}
    </dialog>
  )
}
