import { describe, expect, it } from 'vitest'
import { toApiError } from './api'
import { setupErrors } from './setupErrors'

const members = ['Maya', 'Jordan']
const chores = ['Bins', 'Kitchen', 'bins ']

describe('setupErrors', () => {
  it('puts a duplicate chore error on the second use, keeping the first spelling', () => {
    const error = toApiError(422, { detail: [{ loc: ['body', 'tasks'], msg: "Value error, task name 'bins' is used more than once" }] })
    const out = setupErrors(error, members, chores)
    expect(out.chores).toEqual({ 2: 'You already have a chore called “Bins”. Rename this one — what you typed is kept.' })
    expect(out.general).toBeUndefined()
  })

  it('puts a field error on its row with friendly words', () => {
    const error = toApiError(422, { detail: [{ loc: ['body', 'tasks', 1, 'every_n_days'], msg: 'Input should be greater than 0' }] })
    expect(setupErrors(error, members, chores).chores).toEqual({ 1: 'Use a whole number of 1 or more.' })
  })

  it('puts a blank roommate error on the blank row', () => {
    const error = toApiError(422, { detail: [{ loc: ['body', 'members'], msg: "Value error, member names can't be empty" }] })
    expect(setupErrors(error, ['Maya', '  ', 'Sam'], chores).members).toEqual({ 1: 'This can’t be blank.' })
  })

  it('flags a blank household name', () => {
    const error = toApiError(422, { detail: [{ loc: ['body', 'name'], msg: 'Value error, name must not be blank' }] })
    expect(setupErrors(error, members, chores).name).toBe('Give your household a name.')
  })

  it('shows anything else as a general message', () => {
    const error = toApiError(0, null)
    expect(setupErrors(error, members, chores).general).toMatch(/went wrong/)
  })
})
