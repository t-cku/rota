import { useEffect, useState } from 'react'
import { api, ApiError, whileWaking, type Household } from './api'
import { ErrorText } from './ErrorText'
import { HouseholdScreen } from './HouseholdScreen'
import { Setup } from './Setup'

/** The household id from the shared link (?h=1), or null on a fresh visit. */
function householdIdFromUrl(): number | null {
  const raw = new URLSearchParams(window.location.search).get('h')
  const id = raw === null ? NaN : Number(raw)
  return Number.isInteger(id) && id > 0 ? id : null
}

export default function App() {
  const [householdId, setHouseholdId] = useState(householdIdFromUrl)
  const [household, setHousehold] = useState<Household | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    if (householdId === null) {
      api.health().catch(() => {}) // on setup, start waking the server while they type
      return
    }
    const timer = setTimeout(() => setSlow(true), 3000)
    whileWaking(() => api.household(householdId))
      .then(setHousehold, setError)
      .finally(() => clearTimeout(timer))
    return () => clearTimeout(timer)
  }, [householdId])

  if (householdId === null) {
    return (
      <Setup
        onCreated={(created) => {
          // Put the id in the address bar: that link is how the household shares the rota.
          window.history.replaceState(null, '', `?h=${created.id}`)
          setHousehold(created)
          setHouseholdId(created.id)
        }}
      />
    )
  }

  if (error) {
    return (
      <main className="page">
        <div className="notice">
          <h2>Can’t open this household</h2>
          <ErrorText>{error.message}</ErrorText>
        </div>
      </main>
    )
  }

  if (!household) {
    return (
      <main className="page" aria-busy="true">
        <p className="notice label">Loading…</p>
        {slow && (
          <p className="notice muted">
            Waking up the demo server. It sleeps when nobody’s using it, so this can take up to a minute.
          </p>
        )}
      </main>
    )
  }

  return <HouseholdScreen household={household} />
}
