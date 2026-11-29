/*
  quarter.test.js — tests for src/lib/quarter.js and src/lib/away.js.

  Changed for the Horizon layout (on purpose): quarters are calendar
  quarters now, so 27 Nov 2026 is in Oct–Dec: 1 Oct to 31 Dec.
*/

import { describe, expect, test } from 'vitest'
import { awayProblem, describeAway, sortedAway } from './away.js'
import { nextStatus, outcomeRows, quarterHeadline, quarterRange, trackedHours } from './quarter.js'

const range = quarterRange('2026-11-27')

function area(id, changes = {}) {
  return {
    id: id,
    name: id,
    categoryId: 'projects',
    status: 'active',
    monthlyBudgetHours: 10,
    startDay: null,
    endDay: null,
    archived: false,
    ...changes,
  }
}

describe('the range', () => {
  test('the calendar quarter around a day', () => {
    expect(range).toEqual({ start: '2026-10-01', end: '2027-01-01', days: 92 })
    expect(quarterRange('2026-01-01')).toEqual({ start: '2026-01-01', end: '2026-04-01', days: 90 })
    expect(quarterRange('2026-06-30').start).toBe('2026-04-01')
  })
})

describe('triage', () => {
  test('status cycles active, maintain, paused and back', () => {
    expect(nextStatus('active')).toBe('maintain')
    expect(nextStatus('maintain')).toBe('paused')
    expect(nextStatus('paused')).toBe('active')
  })

  test('the headline counts active Areas and warns above the limit', () => {
    const areas = [area('a'), area('b'), area('c', { status: 'paused' }), area('d', { archived: true })]
    expect(quarterHeadline(areas, 5)).toBe('2 active Areas this quarter')
    expect(quarterHeadline(areas, 1)).toBe('2 active Areas this quarter, more than 1')
    expect(quarterHeadline([area('a')], 5)).toBe('1 active Area this quarter')
  })
})

describe('outcomes', () => {
  // Done entries (done.js): a ticked-off task's day and estimate.
  const entries = [
    { areaId: 'a', day: '2026-11-03', minutes: 120 },
    { areaId: 'a', day: '2027-02-03', minutes: 120 },
    { areaId: 'b', day: '2026-12-03', minutes: 90 },
    { areaId: 'a_sub', day: '2026-12-04', minutes: 60 },
  ]

  test('done hours count only the range, sub-areas included', () => {
    expect(trackedHours('a', entries, range)).toBe(2)
    expect(trackedHours('a', entries, range, [area('a'), area('a_sub', { parentId: 'a' })])).toBe(3)
  })

  test('one row per active Area, against three months of budget', () => {
    const rows = outcomeRows([area('a'), area('b', { status: 'maintain' })], entries, range)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ tracked: 2, budget: 30 })
  })
})

describe('away blocks', () => {
  test('need a name and a sensible range', () => {
    const good = { title: 'Trip', startDay: '2026-12-18', endDay: '2027-01-05' }
    expect(awayProblem(good)).toBeNull()
    expect(awayProblem({ ...good, startDay: '2026-12-18', endDay: '2026-12-18' })).toBeNull()
    expect(awayProblem({ ...good, title: ' ' })).toBe('Give it a name, like "Winter trip".')
    expect(awayProblem({ ...good, endDay: '' })).toBe('Add the first and last day.')
    expect(awayProblem({ ...good, endDay: '2026-12-01' })).toBe('The last day can’t be before the first.')
  })

  test('are described and listed earliest first', () => {
    expect(describeAway({ startDay: '2026-12-18', endDay: '2027-01-05' })).toBe('18 Dec – 5 Jan')
    expect(
      sortedAway([{ id: 'b', startDay: '2027-02-01' }, { id: 'a', startDay: '2026-12-18' }]).map((b) => b.id),
    ).toEqual(['a', 'b'])
  })
})
