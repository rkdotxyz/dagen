/*
  events.test.js — tests for src/lib/events.js, the rules of the one Task
  form (flexible, fixed and repeating tasks).
*/

import { describe, expect, test } from 'vitest'
import {
  blankValues,
  dropFutureCopies,
  formKind,
  formProblem,
  recordFrom,
  valuesFromBlock,
  valuesFromRule,
  valuesFromTask,
} from './events.js'

const base = { ...blankValues('2026-12-01'), title: 'KTH lecture', areaId: 'a_kth', time: '10:00', hours: '2' } // a Tuesday

describe('checking the form', () => {
  test('a flexible task needs only a title and a length', () => {
    expect(formProblem({ ...blankValues(), title: 'Read' })).toBeNull()
    expect(formProblem({ ...base, title: ' ' })).toBe('Add a title first.')
    expect(formProblem({ ...base, hours: '0' })).toBe('Duration must be more than 0.')
  })

  test('a fixed task needs a day and a time', () => {
    expect(formProblem({ ...base, fixed: true })).toBeNull()
    expect(formProblem({ ...base, fixed: true, day: '' })).toBe('A fixed task needs a day.')
    expect(formProblem({ ...base, fixed: true, time: '' })).toBe('A fixed task needs a time.')
  })

  test('a repeating task needs a first day, a time and a sensible Until', () => {
    const weekly = { ...base, repeats: 'weekly' }
    expect(formProblem(weekly)).toBeNull()
    expect(formProblem({ ...weekly, day: '' })).toBe('Pick the first day it happens.')
    expect(formProblem({ ...weekly, time: '' })).toBe('Add a start time.')
    expect(formProblem({ ...weekly, until: '2026-11-01' })).toBe('Until is before the first day.')
  })
})

describe('what gets saved', () => {
  test('a flexible task with no day waits in To place', () => {
    const { kind, record } = recordFrom({ ...blankValues(), title: 'Read', hours: '1.5' })
    expect(kind).toBe('task')
    expect(record).toMatchObject({ title: 'Read', day: null, start: null, durationMin: 90, fixed: false, areaId: null })
  })

  test('a fixed task gets its start; tentative only for a time that may move', () => {
    const fixed = recordFrom({ ...base, fixed: true, tentative: true }).record
    expect(fixed).toMatchObject({ start: '2026-12-01T10:00', day: '2026-12-01', fixed: true, tentative: false, areaId: 'a_kth' })
    expect(recordFrom({ ...base, tentative: true }).record.tentative).toBe(true)
  })

  test('a repeating task is a rule on its weekday, from its first day', () => {
    expect(formKind({ ...base, repeats: 'weekly' })).toBe('rule')
    const { kind, record } = recordFrom({ ...base, repeats: 'weekly', fixed: true, until: '2026-12-15' })
    expect(kind).toBe('rule')
    expect(record).toEqual({
      title: 'KTH lecture',
      areaId: 'a_kth',
      repeat: 'weekly',
      weekday: 1,
      time: '10:00',
      durationMin: 120,
      fixed: true,
      startDay: '2026-12-01',
      until: '2026-12-15',
    })
    expect(recordFrom({ ...base, repeats: 'daily' }).record.repeat).toBe('daily')
  })
})

describe('editing', () => {
  test('a task, a rule and a calendar block fill the form back', () => {
    expect(valuesFromTask({ title: 'Crit', areaId: null, start: '2026-12-16T13:00', day: '2026-12-16', durationMin: 90, fixed: true, status: 'todo' })).toMatchObject({
      day: '2026-12-16', time: '13:00', hours: '1.5', fixed: true, repeats: 'none', done: false,
    })
    expect(valuesFromRule({ title: 'Lab', time: '10:00', durationMin: 180, startDay: null, until: null, fixed: true, repeat: 'weekly' }, '2026-11-26')).toMatchObject({
      day: '2026-11-26', repeats: 'weekly', hours: '3', until: '', fixed: true,
    })
    expect(valuesFromRule({ title: 'Cook', time: '18:00', durationMin: 60, repeat: 'daily' }, '2026-11-26').repeats).toBe('daily')
    expect(valuesFromBlock({ title: 'Lecture', start: '2026-12-02T08:00', durationMin: 120, areaId: 'a_kth' })).toMatchObject({
      title: 'Lecture', day: '2026-12-02', time: '08:00', hours: '2', fixed: true, areaId: 'a_kth',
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
