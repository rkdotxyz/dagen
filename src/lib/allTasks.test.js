import { expect, test } from 'vitest'
import { allTasksHeadline, filterTasks, isLate, listedTasks, showCounts } from './allTasks.js'

const task = (fields) => ({
  status: 'todo',
  start: null,
  day: null,
  areaId: null,
  fixed: false,
  due: null,
  ...fields,
})

const tasks = [
  task({ id: 'later', title: 'Later', day: '2026-12-03' }),
  task({ id: 'timed', title: 'Timed', start: '2026-12-01T09:00', day: '2026-12-01' }),
  task({ id: 'anytime', title: 'Any time', day: '2026-12-01' }),
  task({ id: 'nodue', title: 'No deadline' }),
  task({ id: 'due', title: 'Due soon', due: '2026-12-05', areaId: 'a1' }),
  task({ id: 'done', title: 'Done one', status: 'done', areaId: 'a1' }),
  task({ id: 'event', title: 'Dentist', fixed: true, day: '2026-12-02' }),
  task({ id: 'copy', title: 'Laundry', templateId: 't1', day: '2026-12-02' }),
]

const ids = (list) => list.map((item) => item.id)

test('leaves out fixed events and copies of repeating rules', () => {
  expect(ids(listedTasks(tasks))).not.toContain('event')
  expect(ids(listedTasks(tasks))).not.toContain('copy')
})

test('open tasks: no day first by deadline, then by day and time', () => {
  expect(ids(filterTasks(tasks))).toEqual(['due', 'nodue', 'timed', 'anytime', 'later'])
})

test('"No day" lists only open tasks without a day', () => {
  expect(ids(filterTasks(tasks, { show: 'unplaced' }))).toEqual(['due', 'nodue'])
})

test('done and all', () => {
  expect(ids(filterTasks(tasks, { show: 'done' }))).toEqual(['done'])
  expect(filterTasks(tasks, { show: 'all' })).toHaveLength(6)
})

test('filters by Area, by no Area, and by words in the title', () => {
  expect(ids(filterTasks(tasks, { show: 'all', area: 'a1' }))).toEqual(['due', 'done'])
  expect(filterTasks(tasks, { show: 'all', area: 'none' })).toHaveLength(4)
  expect(ids(filterTasks(tasks, { query: '  TIME ' }))).toEqual(['timed', 'anytime'])
})

test('counts for each Show button', () => {
  expect(showCounts(tasks)).toEqual({ open: 5, unplaced: 2, done: 1, all: 6 })
})

test('late: an open task whose day or deadline has passed', () => {
  expect(isLate(task({ day: '2026-11-28' }), '2026-11-29')).toBe(true)
  expect(isLate(task({ due: '2026-11-28' }), '2026-11-29')).toBe(true)
  expect(isLate(task({ day: '2026-11-29' }), '2026-11-29')).toBe(false)
  expect(isLate(task({ day: '2026-11-28', status: 'done' }), '2026-11-29')).toBe(false)
})

test('the headline states the finding', () => {
  expect(allTasksHeadline({ open: 0, unplaced: 0, done: 0, all: 0 })).toBe('No tasks yet')
  expect(allTasksHeadline({ open: 0, unplaced: 0, done: 2, all: 2 })).toBe('Everything is done')
  expect(allTasksHeadline({ open: 1, unplaced: 0, done: 0, all: 1 })).toBe('1 open task, all with a day')
  expect(allTasksHeadline({ open: 12, unplaced: 4, done: 0, all: 12 })).toBe('12 open tasks, 4 with no day yet')
})
