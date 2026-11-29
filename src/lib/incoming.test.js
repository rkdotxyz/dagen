import { describe, expect, test } from 'vitest'
import { signatureOf } from './calendarSync.js'
import { applyIncoming, changesFrom, readSummary, taskIdOf } from './incoming.js'

const laundry = {
  id: 't1',
  title: 'Laundry',
  start: '2026-10-05T14:00',
  durationMin: 90,
  tentative: false,
  status: 'todo',
}

const sent = { t1: { eventId: 'event-1', signature: signatureOf(laundry) } }

// An event as Google hands it back.
function event(changes = {}) {
  return {
    id: 'event-1',
    status: 'confirmed',
    summary: 'Laundry',
    start: { dateTime: '2026-10-05T14:00:00+02:00' },
    end: { dateTime: '2026-10-05T15:30:00+02:00' },
    extendedProperties: { private: { dagenTaskId: 't1' } },
    ...changes,
  }
}

describe('reading an event', () => {
  test('finds the hidden task id, or says there is none', () => {
    expect(taskIdOf(event())).toBe('t1')
    expect(taskIdOf({ summary: 'Lecture' })).toBeNull()
  })

  test('a tilde in the title means tentative', () => {
    expect(readSummary('~ Laundry')).toEqual({ title: 'Laundry', tentative: true })
    expect(readSummary('Laundry')).toEqual({ title: 'Laundry', tentative: false })
  })

  test('turns an event into the fields a task keeps', () => {
    expect(changesFrom(event())).toEqual({
      title: 'Laundry',
      tentative: false,
      start: '2026-10-05T14:00',
      durationMin: 90,
    })
  })

  test('reads a dragged and resized event', () => {
    const moved = event({
      start: { dateTime: '2026-10-05T16:00:00+02:00' },
      end: { dateTime: '2026-10-05T16:30:00+02:00' },
    })

    expect(changesFrom(moved)).toMatchObject({
      start: '2026-10-05T16:00',
      durationMin: 30,
    })
  })
})

describe("an Area's prefix", () => {
  test('is taken off the title coming back', () => {
    expect(readSummary('KTH · Read chapter 3', 'KTH')).toEqual({ title: 'Read chapter 3', tentative: false })
    expect(readSummary('~ KTH · Read chapter 3', 'KTH')).toEqual({ title: 'Read chapter 3', tentative: true })
    expect(readSummary('Other · Read', 'KTH').title).toBe('Other · Read')
  })

  test('a prefixed event that did not change changes nothing', () => {
    const areas = [{ id: 'a_kth', name: 'KTH', parentId: null, colorId: '7', calendarId: null, prefix: 'KTH' }]
    const read = { ...laundry, areaId: 'a_kth' }
    const result = applyIncoming([event({ summary: 'KTH · Laundry' })], [read], sent, areas)
    expect(result.tasks[0].title).toBe('Laundry')
    expect(result.applied).toBe(0)
  })
})

describe('applyIncoming', () => {
  test('a moved event moves the task', () => {
    const moved = event({
      start: { dateTime: '2026-10-05T16:00:00+02:00' },
      end: { dateTime: '2026-10-05T17:30:00+02:00' },
    })

    const result = applyIncoming([moved], [laundry], sent)

    expect(result.tasks[0].start).toBe('2026-10-05T16:00')
    expect(result.applied).toBe(1)
    // The record is updated too, or the next outgoing round would push
    // the old time straight back.
    expect(result.sent.t1.signature).toBe(signatureOf(result.tasks[0]))
  })

  test('removing the tilde confirms a tentative task', () => {
    const maybe = { ...laundry, tentative: true }
    const result = applyIncoming([event()], [maybe], sent)

    expect(result.tasks[0].tentative).toBe(false)
  })

  test('a cancelled event deletes the task', () => {
    const result = applyIncoming([event({ status: 'cancelled' })], [laundry], sent)

    expect(result.tasks).toEqual([])
    expect(result.sent.t1).toBeUndefined()
  })

  test('an event with no Dagen id is ignored', () => {
    const lecture = { id: 'x', summary: 'Föreläsning', start: {}, end: {} }
    const result = applyIncoming([lecture], [laundry], sent)

    expect(result.applied).toBe(0)
    expect(result.tasks).toEqual([laundry])
  })

  test('an unchanged event changes nothing', () => {
    expect(applyIncoming([event()], [laundry], sent).applied).toBe(0)
  })

  test('an event for a task this device no longer has is ignored', () => {
    expect(applyIncoming([event()], [], sent).applied).toBe(0)
  })

  test('an all-day version of our event is left alone', () => {
    const allDay = event({ start: { date: '2026-10-05' }, end: { date: '2026-10-06' } })

    expect(applyIncoming([allDay], [laundry], sent).applied).toBe(0)
  })
})

// Phase 11: tasks can lose their start (unplaced, or any time on a day).
describe('applyIncoming with tasks that have no start', () => {
  const unplaced = { ...laundry, start: null, day: null }

  test('ignores a change to the event of a task that is now unplaced', () => {
    const moved = event({
      start: { dateTime: '2026-10-05T16:00:00+02:00' },
      end: { dateTime: '2026-10-05T16:30:00+02:00' },
    })
    const result = applyIncoming([moved], [unplaced], sent)

    expect(result.applied).toBe(0)
    expect(result.tasks[0]).toBe(unplaced)
  })

  test('the "cancelled" from removing its event does not delete the task', () => {
    const result = applyIncoming([event({ status: 'cancelled' })], [unplaced], {})
    expect(result.tasks).toEqual([unplaced])
  })

  test('an old cancelled event does not delete a task that was placed again', () => {
    // Unplaced (event-1 deleted), then placed again: now it has event-2.
    const again = { t1: { eventId: 'event-2', signature: signatureOf(laundry) } }
    const result = applyIncoming([event({ status: 'cancelled' })], [laundry], again)

    expect(result.tasks).toEqual([laundry])
    expect(result.applied).toBe(0)
  })

  test('moving an event to another day moves the task\'s day too', () => {
    const nextDay = event({
      start: { dateTime: '2026-10-06T14:00:00+02:00' },
      end: { dateTime: '2026-10-06T15:30:00+02:00' },
    })
    const task = { ...laundry, day: '2026-10-05' }
    const result = applyIncoming([nextDay], [task], sent)

    expect(result.tasks[0]).toMatchObject({ start: '2026-10-06T14:00', day: '2026-10-06' })
  })
})
