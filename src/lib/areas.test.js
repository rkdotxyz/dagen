/*
  areas.test.js — tests for src/lib/areas.js.

  The rules that matter most: removing an Area never leaves a task
  pointing at nothing, and a sub-area takes what it doesn't set from its
  parent.
*/

import { describe, expect, test } from 'vitest'
import {
  activeCount,
  areaPath,
  areaTree,
  calendarOf,
  canNest,
  colorIdOf,
  createArea,
  formatLastWorked,
  hexOf,
  isInUse,
  lastDoneOn,
  liveAreas,
  prefixOf,
  removeArea,
  topAreaOf,
  updateArea,
} from './areas.js'

const now = new Date('2026-11-27T12:00')

const kth = createArea({ name: '  KTH ', colorId: '7', calendarId: 'kth-cal', prefix: 'KTH', monthlyBudgetHours: 30 }, 'a_kth', now)
const dm = createArea({ name: 'DM2601', parentId: 'a_kth' }, 'a_dm', now)
const home = createArea({ name: 'Home', status: 'maintain' }, 'a_home', now)
const areas = [kth, dm, home]

describe('createArea', () => {
  test('makes a complete top-level Area with a tidy name and a colour', () => {
    expect(home).toEqual({
      id: 'a_home',
      name: 'Home',
      parentId: null,
      colorId: '7',
      calendarId: null,
      prefix: '',
      status: 'maintain',
      monthlyBudgetHours: 0,
      outcome: '',
      startDay: null,
      endDay: null,
      createdAt: now.toISOString(),
      archived: false,
    })
    expect(kth.name).toBe('KTH')
  })

  test('a sub-area starts with its parent\'s colour', () => {
    expect(dm.colorId).toBeNull()
    expect(colorIdOf(areas, dm)).toBe('7')
  })
})

describe('two levels', () => {
  test('paths, the tree and the top-level Area', () => {
    expect(areaPath(areas, dm)).toBe('KTH › DM2601')
    expect(areaTree(areas).map((area) => area.id)).toEqual(['a_kth', 'a_dm', 'a_home'])
    expect(topAreaOf(areas, dm)).toBe(kth)
  })

  test('only two levels: no sub-area under a sub-area', () => {
    expect(canNest(areas, 'a_home', 'a_kth')).toBe(true)
    expect(canNest(areas, 'a_home', 'a_dm')).toBe(false)
    expect(canNest(areas, 'a_kth', 'a_home')).toBe(false) // KTH has a sub-area
    expect(canNest(areas, 'a_home', 'a_home')).toBe(false)
  })

  test('a sub-area takes its parent\'s calendar and prefix unless it sets its own', () => {
    expect(calendarOf(areas, dm)).toBe('kth-cal')
    expect(prefixOf(areas, dm)).toBe('KTH')
    const own = { ...dm, calendarId: 'dm-cal', prefix: 'DM' }
    expect(calendarOf(areas, own)).toBe('dm-cal')
    expect(prefixOf(areas, own)).toBe('DM')
    expect(calendarOf(areas, home)).toBe('primary')
    expect(calendarOf(areas, null)).toBe('primary')
  })

  test('no Area is grey', () => {
    expect(hexOf(areas, null)).toBe('#9aa0a6')
    expect(hexOf(areas, kth)).toBe('#039be5')
  })
})

describe('updateArea', () => {
  test('changes one Area and leaves the others alone', () => {
    const next = updateArea(areas, 'a_home', { status: 'paused' })
    expect(next[2].status).toBe('paused')
    expect(next[0]).toBe(kth)
  })
})

describe('removing an Area', () => {
  const task = { id: 't1', areaId: 'a_dm' }

  test('knows when tasks, rules or sub-areas still use it', () => {
    expect(isInUse('a_dm', [task])).toBe(true)
    expect(isInUse('a_home', [], [{ id: 'r', areaId: 'a_home' }])).toBe(true)
    expect(isInUse('a_kth', [], [], areas)).toBe(true)
    expect(isInUse('a_home', [], [], areas)).toBe(false)
  })

  test('an Area nothing uses is deleted, its sub-areas with it', () => {
    expect(removeArea(areas, 'a_home', [])).toEqual([kth, dm])
    expect(removeArea(areas, 'a_kth', [])).toEqual([home])
  })

  test('an Area whose sub-area has tasks is archived with it', () => {
    const next = removeArea(areas, 'a_kth', [task])
    expect(next.filter((area) => area.archived).map((area) => area.id)).toEqual(['a_kth', 'a_dm'])
  })

  test('archived Areas leave the pickers; only top-level ones count as active', () => {
    const next = removeArea(areas, 'a_kth', [task])
    expect(liveAreas(next)).toEqual([home])
    expect(activeCount(areas)).toBe(1)
  })
})

describe('last done', () => {
  const tasks = [
    { areaId: 'a_dm', status: 'done', day: '2026-11-24' },
    { areaId: 'a_kth', status: 'done', day: '2026-11-20' },
    { areaId: 'a_kth', status: 'todo', day: '2026-11-26' },
    { areaId: 'a_home', status: 'done', day: null, doneAt: '2026-11-25T18:00' },
  ]

  test('the latest day a task was ticked off, sub-areas included', () => {
    expect(lastDoneOn('a_kth', tasks, areas)).toBe('2026-11-24')
    expect(lastDoneOn('a_home', tasks, areas)).toBe('2026-11-25')
    expect(lastDoneOn('a_none', tasks, areas)).toBeNull()
  })

  test('says it in words', () => {
    expect(formatLastWorked(null, now)).toBe('never')
    expect(formatLastWorked('2026-11-27', now)).toBe('today')
    expect(formatLastWorked('2026-11-26', now)).toBe('yesterday')
    expect(formatLastWorked('2026-11-24', now)).toBe('3d ago')
  })
})
