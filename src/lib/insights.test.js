/*
  insights.test.js — tests for src/lib/insights.js and src/lib/done.js.

  Dagen doesn't track time any more: Insights counts tasks you ticked off,
  at their estimate, on their day. Every number below is worked out by
  hand from the fixtures, and every metric is also checked with no data
  at all: null or empty, never NaN.

  "Today" is Friday 27 Nov 2026. This week is 23–29 Nov.
*/

import { describe, expect, test } from 'vitest'
import { doneEntries } from './done.js'
import {
  BUSY_SWITCHING,
  areaGroups,
  areasPerDay,
  balanceScore,
  budgetVsActual,
  categoryShares,
  entriesIn,
  hoursOfAreas,
  insightsHeadline,
  longestUntouched,
  mostBehind,
  pausedButUsed,
  periodRange,
  plannedByArea,
  plannedByGroup,
  topLabels,
  trackedByArea,
  trackedByGroup,
} from './insights.js'

const today = '2026-11-27'
const week = periodRange('week', today)

function area(id, changes = {}) {
  return { id: id, name: id, parentId: null, colorId: '7', calendarId: null, prefix: '', status: 'active', monthlyBudgetHours: 0, archived: false, ...changes }
}

function task(id, changes) {
  return { id: id, title: id, areaId: null, status: 'done', start: null, day: null, durationMin: 60, doneAt: null, ...changes }
}

const areas = [
  area('kth', { monthlyBudgetHours: 60.8 }), // 2h a day
  area('dm', { parentId: 'kth', colorId: null }),
  area('rk', { monthlyBudgetHours: 30.4 }), // 1h a day
  area('sv', { status: 'maintain', monthlyBudgetHours: 30.4 }),
  area('gb', { status: 'paused' }),
  area('old', { archived: true }),
]

const tasks = [
  task('Exhibit', { areaId: 'rk', day: '2026-11-24', durationMin: 180 }),
  task('Lecture notes', { areaId: 'dm', day: '2026-11-25' }),
  task('Rocky', { areaId: 'kth', day: '2026-11-26', durationMin: 120 }),
  task('Sketch', { areaId: 'gb', day: '2026-11-26', durationMin: 30 }),
  task('Errand', { day: '2026-11-27', durationMin: 30 }),
  task('Old', { areaId: 'rk', day: '2026-11-10' }),
  task('Plan', { areaId: 'rk', day: '2026-11-25', status: 'todo' }),
  task('Future', { areaId: 'kth', day: '2026-11-28', status: 'todo' }),
]

const all = doneEntries(tasks)
const inWeek = entriesIn(week, all)

describe('done entries', () => {
  test('a ticked-off task counts its estimate on its day', () => {
    expect(all.map((entry) => entry.label)).toEqual(['Exhibit', 'Lecture notes', 'Rocky', 'Sketch', 'Errand', 'Old'])
    expect(all[0]).toEqual({ id: 'done:Exhibit', taskId: 'Exhibit', areaId: 'rk', label: 'Exhibit', day: '2026-11-24', minutes: 180 })
  })

  test('a task with no day counts on the day it was ticked; one with neither is left out', () => {
    const loose = doneEntries([task('a', { doneAt: '2026-11-20T18:00' }), task('b'), task('c', { day: '2026-11-20', durationMin: 0 })])
    expect(loose.map((entry) => [entry.label, entry.day])).toEqual([['a', '2026-11-20']])
  })
})

describe('ranges', () => {
  test('week, month and quarter around today', () => {
    expect(week).toEqual({ from: '2026-11-23', to: '2026-11-29', name: 'This week', within: 'this week' })
    expect(periodRange('month', today)).toMatchObject({ from: '2026-11-01', to: '2026-11-30', name: 'November' })
    expect(periodRange('quarter', today)).toMatchObject({ from: '2026-10-01', to: '2026-12-31', name: 'Oct – Dec' })
  })

  test('only work done on days in the range', () => {
    expect(inWeek.map((entry) => entry.label)).toEqual(['Exhibit', 'Lecture notes', 'Rocky', 'Sketch', 'Errand'])
  })
})

describe('hours by Area', () => {
  test('done and planned, each Area on its own', () => {
    expect(trackedByArea(inWeek)).toEqual({ rk: 3, dm: 1, kth: 2, gb: 0.5 })
    // Placed days up to today, done or not; tomorrow's plan doesn't count yet.
    expect(plannedByArea(week, tasks, today)).toEqual({ rk: 4, dm: 1, kth: 2, gb: 0.5 })
  })

  test('budgets for top-level Areas, sub-areas counted in; paused and archived left out', () => {
    const rows = budgetVsActual(areas, inWeek, week)
    expect(rows.map((row) => [row.area.id, row.budget, row.actual])).toEqual([
      ['kth', 14, 3],
      ['rk', 7, 3],
      ['sv', 7, 0],
    ])
    expect(mostBehind(rows).area.id).toBe('kth')
    expect(mostBehind([])).toBeNull()
  })

  test('untouched longest: never beats any number of days', () => {
    expect(longestUntouched(areas, all, today)).toMatchObject({ days: Infinity, last: null })
    expect(longestUntouched(areas, all, today).area.id).toBe('sv')
    expect(longestUntouched([], [], today)).toBeNull()
  })

  test('paused but still used', () => {
    const paused = pausedButUsed(areas, inWeek)
    expect(paused.map((item) => item.id)).toEqual(['gb'])
    expect(hoursOfAreas(areas, inWeek, paused)).toBe(0.5)
  })

  test('how many Areas got work each day, and the top tasks', () => {
    expect(areasPerDay(all, today, 3)).toEqual([
      { day: '2026-11-25', count: 1 },
      { day: '2026-11-26', count: 2 },
      { day: '2026-11-27', count: 0 },
    ])
    expect(BUSY_SWITCHING).toBe(6)
    expect(topLabels(inWeek, 2)).toEqual([
      { label: 'Exhibit', hours: 3 },
      { label: 'Rocky', hours: 2 },
    ])
  })
})

describe('by top-level Area', () => {
  const groups = areaGroups(areas)
  const tracked = trackedByGroup(inWeek, areas)
  const planned = plannedByGroup(week, tasks, today, areas)

  test('every top-level Area, then No Area; a sub-area counts for its parent', () => {
    expect(groups.map((group) => group.id)).toEqual(['kth', 'rk', 'sv', 'gb', 'old', 'none'])
    expect(tracked).toEqual({ rk: 3, kth: 3, gb: 0.5, none: 0.5 })
    expect(planned).toEqual({ rk: 4, kth: 3, gb: 0.5, none: 0.5 })
  })

  test('shares in the groups\' order, with no-hour groups left out', () => {
    expect(categoryShares(tracked, groups).map((item) => [item.category.id, Math.round(item.share * 100)])).toEqual([
      ['kth', 43],
      ['rk', 43],
      ['gb', 7],
      ['none', 7],
    ])
    expect(categoryShares({}, groups)).toEqual([])
  })

  test('balance with plan, and the headline', () => {
    expect(balanceScore(planned, tracked, groups)).toBe(88)
    expect(balanceScore({}, tracked, groups)).toBeNull()
    expect(insightsHeadline(week, tracked, planned, groups)).toBe('This week went to kth and rk; gb got 7%')
    expect(insightsHeadline(week, {}, {}, groups)).toBe('Nothing done this week yet')
  })
})
