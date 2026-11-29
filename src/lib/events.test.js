/*
  events.test.js — tests for src/lib/events.js, the one Event form.
*/

import { describe, expect, test } from 'vitest'
import {
  dropFutureCopies,
  eventKind,
  eventProblem,
  eventRecord,
  valuesFromAway,
  valuesFromRule,
  valuesFromTask,
} from './events.js'

const base = {
  title: 'KTH lecture',
  areaId: 'a_kth',
  date: '2026-12-01', // a Tuesday
  time: '10:00',
  hours: '2',
  repeats: 'none',
  until: '',
  allDay: false,
  endDate: '',
}
const kth = { id: 'a_kth', categoryId: 'classes' }

describe('checking the form', () => {
  test('a title, a date, a time and a length', () => {
    expect(eventProblem(base)).toBeNull()
    expect(eventProblem({ ...base, title: ' ' })).toBe('Add a title first.')
    expect(eventProblem({ ...base, date: '' })).toBe('Pick a date.')
    expect(eventProblem({ ...base, time: '' })).toBe('Add a start time.')
    expect(eventProblem({ ...base, hours: '0' })).toBe('Duration must be more than 0.')
    expect(eventProblem({ ...base, repeats: 'weekly', until: '2026-11-01' })).toBe('Until is before the first day.')
  })

  test('time away needs no time, but its last day must not come first', () => {
    const away = { ...base, allDay: true, time: '', endDate: '2027-01-05' }
    expect(eventProblem(away)).toBeNull()
    expect(eventProblem({ ...away, endDate: '2026-11-30' })).toBe('The last day is before the first.')
  })
})

describe('turning the form into a record', () => {
  test('a one-off becomes a fixed task in the Area\'s category', () => {
    expect(eventKind(base)).toBe('oneoff')
    expect(eventRecord(base, kth)).toEqual({
      kind: 'oneoff',
      record: {
        title: 'KTH lecture',
        categoryId: 'classes',
        areaId: 'a_kth',
        start: '2026-12-01T10:00',
        day: '2026-12-01',
        durationMin: 120,
        fixed: true,
        tentative: false,
      },
    })
  })

  test('weekly becomes a fixed rule on that weekday, from that day, until Until', () => {
    const { kind, record } = eventRecord({ ...base, repeats: 'weekly', until: '2026-12-17' }, kth)
    expect(kind).toBe('weekly')
    expect(record).toMatchObject({ repeat: 'weekly', weekday: 1, time: '10:00', durationMin: 120, fixed: true, startDay: '2026-12-01', until: '2026-12-17' })
  })

  test('all day becomes time away; one day if no last day is given', () => {
    expect(eventRecord({ ...base, allDay: true, endDate: '2027-01-05' }, null).record).toEqual({
      title: 'KTH lecture',
      startDay: '2026-12-01',
      endDay: '2027-01-05',
      areaId: null,
    })
    expect(eventRecord({ ...base, allDay: true }, null).record.endDay).toBe('2026-12-01')
  })

  test('no Area: the fallback category', () => {
    expect(eventRecord({ ...base, areaId: '' }, null).record.categoryId).toBe('appointments')
  })
})

describe('editing', () => {
  test('a fixed task, a rule and time away fill the form back', () => {
    expect(valuesFromTask({ title: 'Crit', areaId: null, start: '2026-12-16T13:00', day: '2026-12-16', durationMin: 90 })).toMatchObject({
      date: '2026-12-16', time: '13:00', hours: '1.5', repeats: 'none', allDay: false,
    })
    expect(valuesFromRule({ title: 'Lab', time: '10:00', durationMin: 180, startDay: null, until: null }, '2026-11-26')).toMatchObject({
      date: '2026-11-26', repeats: 'weekly', hours: '3', until: '',
    })
    expect(valuesFromAway({ title: 'Trip', startDay: '2026-12-18', endDay: '2027-01-05' })).toMatchObject({
      allDay: true, date: '2026-12-18', endDate: '2027-01-05',
    })
  })

  test('changing or ending a rule removes its undone copies from today on', () => {
    const tasks = [
      { id: 'past', templateId: 'lec', day: '2026-11-24', status: 'todo' },
      { id: 'todayDone', templateId: 'lec', day: '2026-11-28', status: 'done' },
      { id: 'later', templateId: 'lec', day: '2026-12-01', status: 'todo' },
      { id: 'other', templateId: 'cook', day: '2026-12-01', status: 'todo' },
    ]
    expect(dropFutureCopies(tasks, 'lec', '2026-11-28').map((task) => task.id)).toEqual(['past', 'todayDone', 'other'])
    expect(dropFutureCopies(tasks, 'none', '2026-11-28')).toBe(tasks)
  })
})
