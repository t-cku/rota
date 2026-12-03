import { describe, expect, it } from 'vitest'
import { toApiError } from './api'

describe('toApiError', () => {
  it('uses the detail text from a 404 or 409', () => {
    const e = toApiError(409, { detail: 'sam is unavailable during this slot' })
    expect(e.status).toBe(409)
    expect(e.message).toBe('Sam is unavailable during this slot')
    expect(e.fields).toEqual({})
  })

  it('maps each 422 issue to its field, without the "Value error" prefix', () => {
    const e = toApiError(422, {
      detail: [
        { loc: ['body', 'tasks'], msg: "Value error, task name 'Bins' is used more than once" },
        { loc: ['body', 'tasks', 1, 'weight'], msg: 'Input should be greater than 0' },
      ],
    })
    expect(e.fields).toEqual({
      tasks: "Task name 'Bins' is used more than once",
      'tasks.1.weight': 'Input should be greater than 0',
    })
    expect(e.message).toBe("Task name 'Bins' is used more than once")
  })

  it('falls back to a general message for an unexpected body', () => {
    expect(toApiError(500, null).message).toMatch(/error 500/)
  })
})
