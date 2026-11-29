import { describe, expect, test, vi } from 'vitest'
import {
  applyPlan,
  eventTitle,
  isEmptyPlan,
  lookFor,
  planSync,
  signatureOf,
  writtenCalendars,
} from './calendarSync.js'

const laundry = {
  id: 't1',
  title: 'Laundry',
  start: '2026-10-05T14:00',
  durationMin: 90,
  tentative: false,
  status: 'todo',
}

// What the record looks like after Laundry has been sent once.
const sentLaundry = {
  t1: { eventId: 'event-1', calendarId: 'primary', signature: signatureOf(laundry) },
}

const areas = [
  { id: 'a_kth', name: 'KTH', parentId: null, colorId: '7', calendarId: 'kth-cal', prefix: 'KTH' },
  { id: 'a_dm', name: 'DM2601', parentId: 'a_kth', colorId: null, calendarId: null, prefix: '' },
  { id: 'a_home', name: 'Home', parentId: null, colorId: '2', calendarId: null, prefix: '' },
]

describe('how a task looks in Google', () => {
  test('no Area: main calendar, no colour, the plain title', () => {
    expect(lookFor(laundry, areas)).toEqual({ calendarId: 'primary', colorId: null, summary: 'Laundry' })
  })

  test("an Area's calendar, colour and prefix; a sub-area takes its parent's", () => {
    expect(lookFor({ ...laundry, areaId: 'a_dm' }, areas)).toEqual({
      calendarId: 'kth-cal',
      colorId: '7',
      summary: 'KTH · Laundry',
    })
    expect(lookFor({ ...laundry, areaId: 'a_home' }, areas).calendarId).toBe('primary')
  })

  test('a tentative title gets the tilde in front of the prefix', () => {
    expect(eventTitle({ title: 'Read', tentative: true }, 'KTH')).toBe('~ KTH · Read')
  })

  test('Dagen reads back from the main calendar and every Area calendar', () => {
    expect(writtenCalendars(areas)).toEqual(['primary', 'kth-cal'])
  })
})

describe('signatureOf', () => {
  test('ignores changes Google never sees', () => {
    // Ticking a task off doesn't change the event, so it must not
    // trigger a pointless request.
    expect(signatureOf({ ...laundry, status: 'done' })).toBe(signatureOf(laundry))
  })

  test('notices every change Google does see', () => {
    const changes = [
      { title: 'Washing' },
      { start: '2026-10-05T15:00' },
      { durationMin: 60 },
      { tentative: true },
    ]

    for (const change of changes) {
      expect(signatureOf({ ...laundry, ...change })).not.toBe(signatureOf(laundry))
    }
    expect(signatureOf(laundry, lookFor({ ...laundry, areaId: 'a_home' }, areas))).not.toBe(signatureOf(laundry))
  })
})

describe('planSync', () => {
  test('a new task is created', () => {
    const plan = planSync({}, [laundry])

    expect(plan.creates).toEqual([{ task: laundry, look: lookFor(laundry) }])
    expect(plan.updates).toEqual([])
    expect(plan.deletes).toEqual([])
  })

  test('an unchanged task is left alone', () => {
    expect(isEmptyPlan(planSync(sentLaundry, [laundry]))).toBe(true)
  })

  test('a moved task is updated, with the event it belongs to', () => {
    const moved = { ...laundry, start: '2026-10-05T16:00' }
    const plan = planSync(sentLaundry, [moved])

    expect(plan.updates).toEqual([{ task: moved, look: lookFor(moved), eventId: 'event-1' }])
    expect(plan.creates).toEqual([])
  })

  test('ticking a task off needs no request', () => {
    const done = { ...laundry, status: 'done' }
    expect(isEmptyPlan(planSync(sentLaundry, [done]))).toBe(true)
  })

  test('a task that is gone has its event deleted', () => {
    const plan = planSync(sentLaundry, [])

    expect(plan.deletes).toEqual([{ taskId: 't1', eventId: 'event-1', calendarId: 'primary' }])
  })

  test('handles several tasks at once', () => {
    const dishes = { ...laundry, id: 't2', title: 'Dishes' }
    const plan = planSync(sentLaundry, [{ ...laundry, title: 'Washing' }, dishes])

    expect(plan.creates.map((item) => item.task.id)).toEqual(['t2'])
    expect(plan.updates.map((update) => update.task.id)).toEqual(['t1'])
    expect(plan.deletes).toEqual([])
  })
})

describe('moving to an Area with another calendar', () => {
  test('deletes the event in the old calendar and makes it in the new one', () => {
    const moved = { ...laundry, areaId: 'a_kth' }
    const plan = planSync(sentLaundry, [moved], areas)
    expect(plan.deletes).toEqual([{ taskId: 't1', eventId: 'event-1', calendarId: 'primary' }])
    expect(plan.creates.map((item) => item.look.calendarId)).toEqual(['kth-cal'])
  })

  test('the new event is remembered even though the delete ran first', async () => {
    const api = { createEvent: vi.fn(async () => 'event-2'), updateEvent: vi.fn(), deleteEvent: vi.fn(async () => null) }
    const moved = { ...laundry, areaId: 'a_kth' }
    const { sent } = await applyPlan(api, planSync(sentLaundry, [moved], areas), sentLaundry)
    expect(api.deleteEvent).toHaveBeenCalledWith('primary', 'event-1')
    expect(api.createEvent).toHaveBeenCalledWith('kth-cal', moved, lookFor(moved, areas))
    expect(sent.t1).toEqual({ eventId: 'event-2', calendarId: 'kth-cal', signature: signatureOf(moved, lookFor(moved, areas)) })
  })
})

describe('applyPlan', () => {
  function fakeApi(overrides = {}) {
    return {
      createEvent: vi.fn(async () => 'event-new'),
      updateEvent: vi.fn(async () => ({})),
      deleteEvent: vi.fn(async () => null),
      ...overrides,
    }
  }

  test('remembers the event id of a newly created task', async () => {
    const api = fakeApi()
    const plan = planSync({}, [laundry])

    const { sent, failures } = await applyPlan(api, plan, {})

    expect(api.createEvent).toHaveBeenCalledTimes(1)
    expect(sent.t1.eventId).toBe('event-new')
    expect(failures).toBe(0)
  })

  test('keeps the same event id when a task is updated', async () => {
    const api = fakeApi()
    const moved = { ...laundry, start: '2026-10-05T16:00' }

    const { sent } = await applyPlan(
      api,
      planSync(sentLaundry, [moved]),
      sentLaundry,
    )

    expect(api.updateEvent).toHaveBeenCalledWith('primary', 'event-1', moved, lookFor(moved))
    expect(sent.t1.eventId).toBe('event-1')
    expect(sent.t1.signature).toBe(signatureOf(moved))
  })

  test('forgets a task whose event was deleted', async () => {
    const api = fakeApi()

    const { sent } = await applyPlan(api, planSync(sentLaundry, []), sentLaundry)

    expect(api.deleteEvent).toHaveBeenCalledWith('primary', 'event-1')
    expect(sent.t1).toBeUndefined()
  })

  test('a failure is counted, and the task is left to be retried', async () => {
    const reported = vi.spyOn(console, 'error').mockImplementation(() => {})
    const api = fakeApi({
      createEvent: async () => {
        throw new Error('403')
      },
    })

    const { sent, failures } = await applyPlan(api, planSync({}, [laundry]), {})

    expect(failures).toBe(1)
    // Nothing recorded, so the next run tries again.
    expect(sent.t1).toBeUndefined()
    reported.mockRestore()
  })

  test('one failure does not stop the rest of the plan', async () => {
    const reported = vi.spyOn(console, 'error').mockImplementation(() => {})
    const dishes = { ...laundry, id: 't2', title: 'Dishes' }
    let first = true

    const api = fakeApi({
      createEvent: async () => {
        if (first) {
          first = false
          throw new Error('503')
        }
        return 'event-2'
      },
    })

    const { sent, failures } = await applyPlan(
      api,
      planSync({}, [laundry, dishes]),
      {},
    )

    expect(failures).toBe(1)
    expect(sent.t2.eventId).toBe('event-2')
    reported.mockRestore()
  })
})

// Phase 11: only timed tasks belong on Google Calendar.
describe('planSync with tasks that have no start', () => {
  const unplaced = { ...laundry, start: null, day: null }
  const anytime = { ...laundry, start: null, day: '2026-10-05' }

  test('an unplaced task is never sent', () => {
    expect(isEmptyPlan(planSync({}, [unplaced]))).toBe(true)
  })

  test('an any-time task is never sent either: it has no slot', () => {
    expect(isEmptyPlan(planSync({}, [anytime]))).toBe(true)
  })

  test('unplacing a task that was sent deletes its event', () => {
    const plan = planSync(sentLaundry, [unplaced])
    expect(plan.deletes).toEqual([{ taskId: 't1', eventId: 'event-1', calendarId: 'primary' }])
    expect(plan.creates).toEqual([])
    expect(plan.updates).toEqual([])
  })

  test('placing it again makes a fresh event', () => {
    // After the delete, the record no longer has t1.
    expect(planSync({}, [laundry]).creates.map((item) => item.task)).toEqual([laundry])
  })

  test('the signature of a timed task is unchanged by the new fields', () => {
    const withNewFields = { ...laundry, day: '2026-10-05', areaId: 'a_rk', rolled: 1 }
    expect(signatureOf(withNewFields)).toBe(signatureOf(laundry))
  })
})
