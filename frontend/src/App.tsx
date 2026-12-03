import { useEffect, useState } from 'react'
import { api, ApiError, type Household } from './api'
import { ErrorText } from './ErrorText'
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

  useEffect(() => {
    if (householdId === null) return
    api.household(householdId).then(setHousehold, setError)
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
      </main>
    )
  }

  return (
    <div className="page">
      <header className="masthead">
        <div className="masthead__title">
          <span className="label">Rota</span>
          <h1>{household.name}</h1>
          <span className="masthead__people">{household.members.map((m) => m.name).join(' · ')}</span>
        </div>
      </header>
    </div>
  )
}
