import type { ApiError } from './api'

export type SetupErrors = {
  name?: string
  members: Record<number, string> // row index -> message
  chores: Record<number, string> // row index -> message
  general?: string // anything we can't pin to a row
}

/** Put each backend error next to the row it is about, so the person can retype just that. */
export function setupErrors(error: ApiError, members: string[], chores: string[]): SetupErrors {
  const out: SetupErrors = { members: {}, chores: {} }

  for (const [path, message] of Object.entries(error.fields)) {
    const [group, index] = path.split('.')
    if (group === 'name') {
      out.name = 'Give your household a name.'
    } else if ((group === 'members' || group === 'tasks') && index !== undefined) {
      const rows = group === 'members' ? out.members : out.chores
      rows[Number(index)] = friendly(message)
    } else if (group === 'members' || group === 'tasks') {
      // A whole-list problem, e.g. "task name 'Bins' is used more than once".
      const duplicate = message.match(/name '(.+)' is used more than once/)
      const names = group === 'members' ? members : chores
      const rows = group === 'members' ? out.members : out.chores
      if (duplicate) {
        const row = secondUse(names, duplicate[1])
        const thing = group === 'members' ? 'roommate' : 'chore'
        rows[row] = `You already have a ${thing} called “${names[firstUse(names, duplicate[1])].trim()}”. Rename this one — what you typed is kept.`
      } else if (/can.t be empty/i.test(message) && names.some((n) => !n.trim())) {
        rows[names.findIndex((n) => !n.trim())] = 'This can’t be blank.'
      } else {
        out.general = friendly(message)
      }
    } else {
      out.general = friendly(message)
    }
  }
  if (!Object.keys(error.fields).length) out.general = error.message
  return out
}

function same(a: string, b: string) {
  return a.trim().toLowerCase() === b.trim().toLowerCase()
}

function firstUse(names: string[], name: string) {
  return Math.max(0, names.findIndex((n) => same(n, name)))
}

function secondUse(names: string[], name: string) {
  const first = firstUse(names, name)
  const second = names.findIndex((n, i) => i > first && same(n, name))
  return second === -1 ? first : second
}

function friendly(message: string): string {
  if (/at least 1 character|blank|empty/i.test(message)) return 'This can’t be blank.'
  if (/greater than 0/i.test(message)) return 'Use a whole number of 1 or more.'
  if (/valid integer/i.test(message)) return 'Use a whole number.'
  return message
}
