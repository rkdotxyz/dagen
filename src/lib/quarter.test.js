/*
  quarter.test.js — tests for src/lib/quarter.js and src/lib/away.js.

  Changed for the Horizon layout (on purpose): quarters are calendar
  quarters now, so 27 Nov 2026 is in Oct–Dec: 1 Oct to 31 Dec.
*/

import { describe, expect, test } from 'vitest'
import { awayProblem, describeAway, sortedAway } from './away.js'
import {
  DAY_PX,
  awayBands,
  dayX,
  estimateWidth,
  monthStarts,
  nextStatus,
  outcomeRows,
  quarterHeadline,
  quarterRange,
  stackLabels,
  timelineMarkers,
  trackedHours,
  weekStarts,
} from './quarter.js'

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

function task(id, changes) {
  return { id: id, title: id, status: 'todo', fixed: false, start: null, day: null, due: null, ...changes }
}

describe('the range', () => {
  test('the calendar quarter around a day', () => {
    expect(range).toEqual({ start: '2026-10-01', end: '2027-01-01', days: 92 })
    expect(quarterRange('2026-01-01')).toEqual({ start: '2026-01-01', end: '2026-04-01', days: 90 })
    expect(quarterRange('2026-06-30').start).toBe('2026-04-01')
    expect(monthStarts(range)).toEqual(['2026-10-01', '2026-11-01', '2026-12-01'])
    expect(weekStarts(range)[0]).toBe('2026-10-05')
    expect(dayX('2026-10-03', range)).toBe(2 * DAY_PX)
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

describe('the timeline', () => {
  const tasks = [
    task('Essay', { due: '2026-12-08' }),
    task('Crit', { fixed: true, start: '2026-12-10T13:00', day: '2026-12-10' }),
    task('Lecture', { fixed: true, templateId: 'lec', start: '2026-12-01T10:00', day: '2026-12-01' }),
    task('Done essay', { due: '2026-11-10', status: 'done' }),
    task('Late', { due: '2027-03-01' }),
  ]

  test('one-off fixed events and open deadlines in the quarter, earliest first', () => {
    expect(timelineMarkers(tasks, range)).toEqual([
      { id: 'due:Essay', kind: 'deadline', day: '2026-12-08', label: 'Due: Essay' },
      { id: 'fixed:Crit', kind: 'event', day: '2026-12-10', label: 'Crit' },
    ])
  })

  test('away blocks become bands, clipped to the quarter', () => {
    const bands = awayBands([{ id: 'w', title: 'Winter trip', startDay: '2026-12-18', endDay: '2027-01-05' }], range)
    expect(bands).toEqual([{ id: 'w', title: 'Winter trip', x: dayX('2026-12-18', range), width: 14 * DAY_PX }])
  })
})

describe('stackLabels', () => {
  const options = { rows: 4, gap: 6, offset: 5, trackWidth: 400 }

  test('a label with room goes right of its marker on the first row', () => {
    expect(stackLabels([{ id: 'a', x: 50, width: 60 }], options)).toEqual([
      { id: 'a', row: 0, side: 'right', left: 55, width: 60 },
    ])
  })

  test('crowded labels take the next row', () => {
    const placed = stackLabels(
      [
        { id: 'a', x: 50, width: 80 },
        { id: 'b', x: 60, width: 80 },
        { id: 'c', x: 70, width: 80 },
      ],
      options,
    )
    expect(placed.map((label) => label.row)).toEqual([0, 1, 2])
  })

  test('near the end, a label flips left; with no row free, it hides', () => {
    expect(stackLabels([{ id: 'a', x: 380, width: 60 }], options)[0]).toMatchObject({ side: 'left', left: 315 })
    const crowd = [0, 1, 2, 3, 4].map((index) => ({ id: String(index), x: 100 + index, width: 200 }))
    expect(stackLabels(crowd, options).map((label) => label.side)).toEqual(['right', 'right', 'right', 'right', 'hidden'])
  })

  test('never overlaps within a row, and stays inside the line', () => {
    const markers = [10, 22, 40, 41, 90, 95, 200, 210, 230, 380].map((x, index) => ({ id: String(index), x: x, width: 90 }))
    const placed = stackLabels(markers, options).filter((label) => label.side !== 'hidden')
    for (const label of placed) {
      expect(label.left).toBeGreaterThanOrEqual(0)
      expect(label.left + label.width).toBeLessThanOrEqual(400)
      for (const other of placed) {
        if (other === label || other.row !== label.row) continue
        const apart = label.left + label.width <= other.left || other.left + other.width <= label.left
        expect(apart).toBe(true)
      }
    }
  })

  test('width estimates grow with the text', () => {
    expect(estimateWidth('Crit')).toBeLessThan(estimateWidth('Final crit at NAVET'))
  })
})

describe('outcomes', () => {
  const entries = [
    { areaId: 'a', start: '2026-11-03T09:00', end: '2026-11-03T11:00' },
    { areaId: 'a', start: '2027-02-03T09:00', end: '2027-02-03T11:00' },
    { areaId: 'b', start: '2026-12-03T09:00', end: '2026-12-03T10:30' },
  ]

  test('tracked hours count only the range', () => {
    expect(trackedHours('a', entries, range)).toBe(2)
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
