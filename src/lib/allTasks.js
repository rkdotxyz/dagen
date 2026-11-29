/*
  allTasks.js — the rules behind the All tasks screen.

  One list of every task, whether it has a day or not. Fixed events and
  the copies made by repeating rules are left out: they belong to the
  calendar screens, not to a to-do list.

  Filters:
    show    open · no day (open, with no day yet) · done · all
    area    '' for every Area, 'none' for tasks without one, an id, or a
            list of ids (an Area and its sub-areas)
    query   words in the title, any case

  Order: tasks with no day first (soonest deadline first), then by day
  and time. Ties go by title.
*/

import { dayOf, timeOf } from './placement.js'

export const SHOW_OPTIONS = [
  { id: 'open', name: 'Open' },
  { id: 'unplaced', name: 'No day' },
  { id: 'done', name: 'Done' },
  { id: 'all', name: 'All' },
]

// Only real tasks: no fixed events, no copies of a repeating rule.
export function listedTasks(tasks) {
  return tasks.filter((task) => !task.fixed && !task.templateId)
}

function matchesShow(task, show) {
  const done = task.status === 'done'
  if (show === 'open') return !done
  if (show === 'unplaced') return !done && dayOf(task) === null
  if (show === 'done') return done
  return true
}

function matchesArea(task, area) {
  if (!area) return true
  if (area === 'none') return !task.areaId
  if (Array.isArray(area)) return area.includes(task.areaId)
  return task.areaId === area
}

function matchesQuery(task, query) {
  const words = query.trim().toLowerCase()
  return words === '' || task.title.toLowerCase().includes(words)
}

// Sort key: no day first, then day, then time ("any time" after timed).
function compareTasks(a, b) {
  const dayA = dayOf(a)
  const dayB = dayOf(b)
  if (dayA === null && dayB !== null) return -1
  if (dayA !== null && dayB === null) return 1
  if (dayA === null && dayB === null) {
    const dueA = a.due ?? '9999-12-31'
    const dueB = b.due ?? '9999-12-31'
    if (dueA !== dueB) return dueA < dueB ? -1 : 1
  } else if (dayA !== dayB) {
    return dayA < dayB ? -1 : 1
  } else {
    const timeA = timeOf(a) ?? '99:99'
    const timeB = timeOf(b) ?? '99:99'
    if (timeA !== timeB) return timeA < timeB ? -1 : 1
  }
  return a.title.localeCompare(b.title)
}

export function filterTasks(tasks, { show = 'open', area = '', query = '' } = {}) {
  return listedTasks(tasks)
    .filter((task) => matchesShow(task, show) && matchesArea(task, area) && matchesQuery(task, query))
    .sort(compareTasks)
}

// How many tasks each Show option would list, for the buttons.
export function showCounts(tasks) {
  const listed = listedTasks(tasks)
  return Object.fromEntries(
    SHOW_OPTIONS.map((option) => [option.id, listed.filter((task) => matchesShow(task, option.id)).length]),
  )
}

// An open task whose day or deadline has gone by.
export function isLate(task, today) {
  if (task.status === 'done') return false
  const day = dayOf(task)
  return (day !== null && day < today) || (task.due != null && task.due < today)
}

// "12 open tasks, 4 with no day yet". The headline states the finding.
export function allTasksHeadline(counts) {
  if (counts.all === 0) return 'No tasks yet'
  if (counts.open === 0) return 'Everything is done'
  const open = `${counts.open} open ${counts.open === 1 ? 'task' : 'tasks'}`
  return counts.unplaced > 0 ? `${open}, ${counts.unplaced} with no day yet` : `${open}, all with a day`
}
