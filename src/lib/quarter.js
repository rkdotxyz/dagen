/*
  quarter.js — the rules behind the Quarter screen.

  A quarter is a calendar quarter: Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec.

  Four jobs:
    1. Triage: each Area's status cycles active → maintain → paused.
    2. The timeline: ONE line of the quarter's fixed dates and deadlines
       (one-off fixed events, and tasks due), with time away as bands.
    3. Labels that never overlap: stackLabels puts each marker's label on
       one of a few rows above and below the line, wherever it fits.
    4. Outcomes: hours tracked per Area against three months of budget.

  The screen measures in pixels: one day is DAY_PX wide, so a quarter is
  about 90 × DAY_PX. Keeping that a plain number is what lets the label
  rules be tested without a browser.
*/

import { addDays, daysBetween } from './dates.js'
import { liveAreas } from './areas.js'
import { shiftMonth } from './month.js'
import { dayOf } from './placement.js'
import { entryMinutes } from './timer.js'

// How wide one day is on the timeline, in pixels.
export const DAY_PX = 9

// ---- The range ----

// The calendar quarter a day is in:
// { start: "2026-10-01", end: "2027-01-01" (the day after the last),
//   days: 92 }.
export function quarterRange(day) {
  const [year, month] = day.split('-').map(Number)
  const firstMonth = Math.floor((month - 1) / 3) * 3 + 1
  const start = `${year}-${String(firstMonth).padStart(2, '0')}-01`
  const end = shiftMonth(start, 3)
  return { start: start, end: end, days: daysBetween(start, end) }
}

export function inRange(day, range) {
  return Boolean(day) && day >= range.start && day < range.end
}

// Where a day sits on the timeline, in pixels from the left.
export function dayX(day, range) {
  return daysBetween(range.start, day) * DAY_PX
}

// The first of each month and every Monday in the range, for the ticks
// along the top.
export function monthStarts(range) {
  return [0, 1, 2].map((offset) => shiftMonth(range.start, offset))
}

export function weekStarts(range) {
  const mondays = []
  for (let day = range.start; day < range.end; day = addDays(day, 1)) {
    if (new Date(`${day}T12:00`).getDay() === 1) mondays.push(day)
  }
  return mondays
}

// ---- Triage ----

const NEXT_STATUS = { active: 'maintain', maintain: 'paused', paused: 'active' }

// Tapping an Area's chip moves it to the next column, round and round.
export function nextStatus(status) {
  return NEXT_STATUS[status] ?? 'active'
}

// "6 active Areas this quarter, more than 5" or "4 active Areas this quarter".
export function quarterHeadline(areas, limit) {
  const active = liveAreas(areas).filter((area) => area.status === 'active').length
  const noun = active === 1 ? 'Area' : 'Areas'
  if (active > limit) return `${active} active ${noun} this quarter, more than ${limit}`
  return `${active} active ${noun} this quarter`
}

// ---- The timeline ----

// The quarter's one-off dates: fixed events not made by a weekly rule,
// and deadlines of tasks not done yet. Earliest first.
export function timelineMarkers(tasks, range) {
  const events = tasks
    .filter((task) => task.fixed && !task.templateId && inRange(dayOf(task), range))
    .map((task) => ({ id: `fixed:${task.id}`, kind: 'event', day: dayOf(task), label: task.title }))
  const deadlines = tasks
    .filter((task) => inRange(task.due, range) && task.status !== 'done')
    .map((task) => ({ id: `due:${task.id}`, kind: 'deadline', day: task.due, label: `Due: ${task.title}` }))

  return [...events, ...deadlines].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))
}

// The away blocks that touch the range, clipped to it, as pixels.
export function awayBands(away, range) {
  const lastDay = addDays(range.end, -1)
  return away
    .filter((block) => block.startDay <= lastDay && block.endDay >= range.start)
    .map((block) => {
      const from = block.startDay > range.start ? block.startDay : range.start
      const to = block.endDay < lastDay ? block.endDay : lastDay
      return {
        id: block.id,
        title: block.title,
        x: dayX(from, range),
        width: (daysBetween(from, to) + 1) * DAY_PX,
      }
    })
}

// ---- Labels that never overlap ----

// A rough width for a label in pixels, from its length. Close enough for
// placing: CSS cuts anything longer short with "…".
export function estimateWidth(text, perChar = 6.2) {
  return Math.ceil(text.length * perChar) + 4
}

// Decides which row each marker's label goes on, so no two labels in a
// row overlap. There are `rows` rows (two above the line, two below, by
// default). Left to right, each label takes the first row where it fits
// to the right of its marker; if none has room, the first row where it
// fits flipped to the left; if neither, it's hidden (the marker stays,
// and its name is still read out).
//
// markers: [{ id, x, width }]. Returns [{ id, row, side, left, width }],
// with row -1 and side 'hidden' for a hidden label.
export function stackLabels(markers, { rows = 4, gap = 6, offset = 5, trackWidth }) {
  const sorted = [...markers].sort((a, b) => a.x - b.x)
  // The right edge of the last label on each row.
  const ends = Array.from({ length: rows }, () => -Infinity)

  return sorted.map((marker) => {
    const right = marker.x + offset
    const left = marker.x - offset - marker.width

    for (let row = 0; row < rows; row++) {
      if (right >= ends[row] + gap && right + marker.width <= trackWidth) {
        ends[row] = right + marker.width
        return { id: marker.id, row: row, side: 'right', left: right, width: marker.width }
      }
    }
    for (let row = 0; row < rows; row++) {
      if (left >= Math.max(ends[row] + gap, 0)) {
        ends[row] = marker.x - offset
        return { id: marker.id, row: row, side: 'left', left: left, width: marker.width }
      }
    }
    return { id: marker.id, row: -1, side: 'hidden', left: 0, width: 0 }
  })
}

// ---- Outcomes ----

// Hours tracked on an Area within the range.
export function trackedHours(areaId, entries, range) {
  const minutes = entries
    .filter(
      (entry) =>
        entry.areaId === areaId &&
        typeof entry.start === 'string' &&
        inRange(entry.start.slice(0, 10), range),
    )
    .reduce((total, entry) => total + entryMinutes(entry), 0)
  return minutes / 60
}

// One row per active Area: its outcome, and tracked hours against three
// months of its budget.
export function outcomeRows(areas, entries, range) {
  return liveAreas(areas)
    .filter((area) => area.status === 'active')
    .map((area) => ({
      area: area,
      tracked: trackedHours(area.id, entries, range),
      budget: (area.monthlyBudgetHours ?? 0) * 3,
    }))
}
