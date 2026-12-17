// Typed calls to the FastAPI backend. Types mirror backend/app/schemas.py.

export type Member = { id: number; name: string }
export type Task = { id: number; name: string; weight: number; every_n_days: number }
export type Household = { id: number; name: string; start: string; members: Member[]; tasks: Task[] }

export type SlotStatus = 'pending' | 'done' | 'skipped'
export type Slot = {
  id: number
  task_id: number
  task_name: string
  member_id: number
  member_name: string
  start: string // ISO UTC
  end: string // ISO UTC (exclusive)
  status: SlotStatus
  swapped: boolean
}

export type Score = {
  member_id: number
  member_name: string
  points_assigned: number
  points_done: number
  chores: Record<string, number> // chore name -> turns
}

export type DecidedBy = 'only_one_free' | 'fewest_turns' | 'lowest_points' | 'lowest_id' | 'nobody_free'
export type Candidate = { member_id: number; member_name: string; available: boolean; turns: number; points: number }
export type Explanation = {
  slot: Slot
  weight: number
  decided_by: DecidedBy
  picked_member_id: number | null
  candidates: Candidate[]
}

export type NewHousehold = {
  name: string
  members: string[]
  tasks: { name: string; weight: number; every_n_days: number }[]
}

/** An error the backend sent back, turned into words a person can act on.
 *  `fields` maps a field path like "tasks.3.name" (or "tasks") to its message. */
export class ApiError extends Error {
  status: number
  fields: Record<string, string>

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

type FastApiIssue = { loc: (string | number)[]; msg: string }

/** Turn a FastAPI error body into an ApiError.
 *  404/409 send {detail: "text"}; 422 sends {detail: [{loc, msg}, ...]}. */
export function toApiError(status: number, body: unknown): ApiError {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') return new ApiError(status, capitalise(detail))
  if (Array.isArray(detail)) {
    const fields: Record<string, string> = {}
    for (const issue of detail as FastApiIssue[]) {
      const path = issue.loc.filter((part) => part !== 'body').join('.')
      const msg = capitalise(issue.msg.replace(/^Value error, /, ''))
      if (!(path in fields)) fields[path] = msg
    }
    const first = Object.values(fields)[0] ?? 'Something in the form is not valid.'
    return new ApiError(status, first, fields)
  }
  return new ApiError(status, `Something went wrong (error ${status}). Please try again.`)
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// In development Vite forwards /api to the backend. When hosted, VITE_API_HOST is the backend's
// name (set by render.yaml). Render gives just the bare name, e.g. rota-api-i7nm, so we add
// .onrender.com to make the public address.
const API_HOST: string | undefined = import.meta.env.VITE_API_HOST
const API_URL = API_HOST
  ? `https://${API_HOST.includes('.') ? API_HOST : `${API_HOST}.onrender.com`}`
  : '/api'

async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'Can’t reach the server. Is the backend running?')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) throw toApiError(response.status, data)
  return data as T
}

export const api = {
  health: () => request<unknown>('GET', '/health'),
  household: (id: number) => request<Household>('GET', `/households/${id}`),
  createHousehold: (body: NewHousehold) => request<Household>('POST', '/households', body),
  generate: (id: number, weeks: number) => request<Slot[]>('POST', `/households/${id}/generate`, { weeks }),
  rota: (id: number) => request<Slot[]>('GET', `/households/${id}/rota`),
  fairness: (id: number) => request<Score[]>('GET', `/households/${id}/fairness`),
  addAway: (id: number, body: { member_id: number; start: string; end: string }) =>
    request<unknown>('POST', `/households/${id}/unavailability`, body),
  complete: (slotId: number) => request<Slot>('POST', `/slots/${slotId}/complete`),
  swap: (slotId: number, toMember: number) => request<Slot>('POST', `/slots/${slotId}/swap`, { to_member: toMember }),
  explain: (slotId: number) => request<Explanation>('GET', `/slots/${slotId}/explain`),
}

/** The free host puts the backend to sleep when nobody uses it; waking takes up to a minute.
 *  Retry while it can't be reached (or answers 502/503) instead of showing an error straight away. */
export async function whileWaking<T>(call: () => Promise<T>, tries = 30, waitMs = 3000): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await call()
    } catch (e) {
      const waking = e instanceof ApiError && (e.status === 0 || e.status === 502 || e.status === 503)
      if (!waking || i >= tries) throw e
      await new Promise((resolve) => setTimeout(resolve, waitMs))
    }
  }
}
