/*
  quarter.js — the quarter rules behind the Month screen's Areas card.

  A quarter is a calendar quarter: Jan–Mar, Apr–Jun, Jul–Sep, Oct–Dec.
  The Month screen shows the quarter its month is in.

  Two jobs:
    1. Triage: each Area's status cycles active → maintain → paused.
    2. Outcomes: hours tracked per Area against three months of budget.

  (Until the Quarter screen was folded into Month, this also drew a
  timeline of the quarter's dates. The month calendar shows those now.)
*/

import { daysBetween } from './dates.js'
import { childrenOf, liveAreas, topAreas } from './areas.js'
import { shiftMonth } from './month.js'
import { entryMinutes } from './done.js'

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

// ---- Triage ----

const NEXT_STATUS = { active: 'maintain', maintain: 'paused', paused: 'active' }

// Tapping an Area's chip moves it to the next column, round and round.
export function nextStatus(status) {
  return NEXT_STATUS[status] ?? 'active'
}

// "6 active Areas this quarter, more than 5" or "4 active Areas this quarter".
export function quarterHeadline(areas, limit) {
  const active = topAreas(liveAreas(areas)).filter((area) => area.status === 'active').length
  const noun = active === 1 ? 'Area' : 'Areas'
  if (active > limit) return `${active} active ${noun} this quarter, more than ${limit}`
  return `${active} active ${noun} this quarter`
}

// ---- Outcomes ----

// Hours done in an Area (and its sub-areas) within the range.
export function trackedHours(areaId, entries, range, areas = []) {
  const ids = [areaId, ...childrenOf(areas, areaId).map((area) => area.id)]
  const minutes = entries
    .filter((entry) => ids.includes(entry.areaId) && inRange(entry.day, range))
    .reduce((total, entry) => total + entryMinutes(entry), 0)
  return minutes / 60
}

// One row per active Area: its outcome, and tracked hours against three
// months of its budget.
export function outcomeRows(areas, entries, range) {
  return liveAreas(areas)
    .filter((area) => !area.parentId && area.status === 'active')
    .map((area) => ({
      area: area,
      tracked: trackedHours(area.id, entries, range, areas),
      budget: (area.monthlyBudgetHours ?? 0) * 3,
    }))
}
