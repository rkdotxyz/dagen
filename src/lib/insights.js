/*
  insights.js — what you planned, compared with what you actually did.

  Everything here works on a range of days, { from, to } (both included):
  this week, this month or this quarter. Two kinds of hours:

    planned  the length of tasks placed on days in the range, fixed and
             flexible, but only on days up to today: tomorrow's plan
             hasn't had its chance yet.
    done     tasks ticked off on days in the range, counted at their
             estimate (done.js). Dagen doesn't track time any more.

  Every metric copes with no data at all: it returns null (or an empty
  list) rather than dividing by zero, so the screen can show "—" and a
  hint instead of NaN.

  Like everything in lib/, "now" is passed in so tests can choose it.
*/

import { NO_AREA_HEX } from '../config.js'
import { childrenOf, findArea, hexOf, liveAreas, topAreaOf, topAreas } from './areas.js'
import { addDays, daysBetween, startOfWeek } from './dates.js'
import { shiftMonth, startOfMonth } from './month.js'
import { quarterRange } from './quarter.js'
import { dayOf } from './placement.js'
import { entryMinutes } from './done.js'

// The average month, for turning a monthly budget into a budget for any
// number of days.
export const DAYS_PER_MONTH = 30.4

// Six or more Areas in one day is a lot of switching.
export const BUSY_SWITCHING = 6

// ---- Ranges ----

// The current week, month or calendar quarter (Jan–Mar, Apr–Jun, …), as
// { from, to, name, within }: name starts a sentence ("November went
// to…"), within ends one ("Nothing done in November yet").
export function periodRange(period, today) {
  if (period === 'week') {
    const from = startOfWeek(today)
    return { from: from, to: addDays(from, 6), name: 'This week', within: 'this week' }
  }

  const from = period === 'quarter' ? quarterRange(today).start : startOfMonth(today)
  const months = period === 'quarter' ? 3 : 1
  const to = addDays(shiftMonth(from, months), -1)
  const monthLabel = (day, options) =>
    new Date(`${day}T12:00`).toLocaleDateString('en-GB', options)

  const name =
    period === 'quarter'
      ? `${monthLabel(from, { month: 'short' })} – ${monthLabel(to, { month: 'short' })}`
      : monthLabel(from, { month: 'long' })
  return { from: from, to: to, name: name, within: `in ${name}` }
}

const inRange = (day, range) => Boolean(day) && day >= range.from && day <= range.to

// ---- Done time ----

// The done entries (done.js) whose day is in the range.
export function entriesIn(range, entries) {
  return entries.filter((entry) => inRange(entry.day, range))
}

// Adds hours up by some key: { [key]: hours }.
function sumBy(items, keyOf, minutesOf) {
  const totals = {}
  for (const item of items) {
    const key = keyOf(item)
    if (key === null || key === undefined) continue
    totals[key] = (totals[key] ?? 0) + minutesOf(item) / 60
  }
  return totals
}

export function trackedByArea(entries) {
  return sumBy(entries, (entry) => entry.areaId, entryMinutes)
}

// An Area's hours, its sub-areas' included.
function withChildren(totals, areas, area) {
  return [area, ...childrenOf(areas, area.id)].reduce((sum, item) => sum + (totals[item.id] ?? 0), 0)
}

// ---- Planned time ----

// Tasks placed on days in the range, up to and including today.
export function plannedTasks(range, tasks, today) {
  const last = range.to < today ? range.to : today
  return tasks.filter((task) => {
    const day = dayOf(task)
    return day !== null && day >= range.from && day <= last
  })
}

export function plannedByArea(range, tasks, today) {
  return sumBy(plannedTasks(range, tasks, today), (task) => task.areaId, (task) => task.durationMin)
}

// ---- Budgets ----

// Each top-level Area's budget scaled to the range, next to what got
// done in it (its sub-areas included). Paused and archived Areas are
// left out.
export function budgetVsActual(areas, entries, range) {
  const tracked = trackedByArea(entries)
  const days = daysBetween(range.from, range.to) + 1

  return topAreas(liveAreas(areas))
    .filter((area) => area.status !== 'paused')
    .map((area) => ({
      area: area,
      budget: ((area.monthlyBudgetHours ?? 0) * days) / DAYS_PER_MONTH,
      actual: withChildren(tracked, areas, area),
    }))
}

// The active Area furthest behind its budget: lowest actual ÷ budget.
// Areas with no budget can't be behind. null if there's nothing to judge.
export function mostBehind(rows) {
  let worst = null
  for (const row of rows) {
    if (row.area.status !== 'active' || row.budget <= 0) continue
    const ratio = row.actual / row.budget
    if (worst === null || ratio < worst.ratio) worst = { ...row, ratio: ratio }
  }
  return worst
}

// The non-paused top-level Area that has gone longest without anything
// done in it (or its sub-areas). "Never" counts as longest of all. Looks
// at ALL entries, not just the range: it's about how long it's been. null
// if there are no Areas.
export function longestUntouched(areas, entries, today) {
  let longest = null

  for (const area of topAreas(liveAreas(areas)).filter((item) => item.status !== 'paused')) {
    const ids = [area.id, ...childrenOf(areas, area.id).map((item) => item.id)]
    let last = null
    for (const entry of entries) {
      if (!ids.includes(entry.areaId)) continue
      if (last === null || entry.day > last) last = entry.day
    }

    const days = last === null ? Infinity : daysBetween(last, today)
    if (longest === null || days > longest.days) longest = { area: area, days: days, last: last }
  }

  return longest
}

// Paused top-level Areas that still got work done in the range: a pause
// that isn't one.
export function pausedButUsed(areas, entries) {
  const tracked = trackedByArea(entries)
  return topAreas(liveAreas(areas)).filter((area) => area.status === 'paused' && withChildren(tracked, areas, area) > 0)
}

// The hours a list of Areas got, sub-areas included.
export function hoursOfAreas(areas, entries, list) {
  const tracked = trackedByArea(entries)
  return list.reduce((sum, area) => sum + withChildren(tracked, areas, area), 0)
}

// How many different Areas got time on each of the last n days, oldest
// first: a sign of how much you're switching between things.
export function areasPerDay(entries, today, n = 14) {
  return Array.from({ length: n }, (_, index) => {
    const day = addDays(today, index - (n - 1))
    const areas = new Set(
      entries
        .filter((entry) => entry.areaId && entry.day === day)
        .map((entry) => entry.areaId),
    )
    return { day: day, count: areas.size }
  })
}

// The labels that got the most time, most first: [{ label, hours }].
export function topLabels(entries, n = 5) {
  const totals = sumBy(entries, (entry) => entry.label, entryMinutes)
  return Object.entries(totals)
    .map(([label, hours]) => ({ label: label, hours: hours }))
    .sort((a, b) => b.hours - a.hours)
    .slice(0, n)
}

// ---- By top-level Area ----
//
// Insights splits hours by top-level Area: a sub-area's hours count for
// its parent, and anything with no Area goes in "No Area".

export const NO_AREA = 'none'

function groupOf(item, areas) {
  const area = item.areaId ? findArea(areas, item.areaId) : null
  return area ? topAreaOf(areas, area).id : NO_AREA
}

// The groups, in order: every top-level Area, then "No Area".
export function areaGroups(areas) {
  return [
    ...topAreas(areas).map((area) => ({ id: area.id, name: area.name, hex: hexOf(areas, area) })),
    { id: NO_AREA, name: 'No Area', hex: NO_AREA_HEX },
  ]
}

export function trackedByGroup(entries, areas) {
  return sumBy(entries, (entry) => groupOf(entry, areas), entryMinutes)
}

export function plannedByGroup(range, tasks, today, areas) {
  return sumBy(plannedTasks(range, tasks, today), (task) => groupOf(task, areas), (task) => task.durationMin)
}

// ---- Shares and balance ----

// Hours per group as shares of the total, in the groups' order, with the
// ones that have no hours left out: [{ category, hours, share }]. Each
// group has an id and a name (areaGroups); "category" is just the key the
// group is under.
export function categoryShares(totals, groups) {
  const sum = Object.values(totals).reduce((total, hours) => total + hours, 0)
  if (sum === 0) return []
  return groups.filter((group) => (totals[group.id] ?? 0) > 0).map((group) => ({
    category: group,
    hours: totals[group.id],
    share: totals[group.id] / sum,
  }))
}

// How closely the split of done time matches the split of planned
// time, 0 to 100. Each group's gap between its tracked share and its
// planned share is added up; that total (at most 2) is scaled so 1.2
// already counts as no match at all. null without both kinds of data.
export function balanceScore(plannedTotals, trackedTotals, groups) {
  const planned = categoryShares(plannedTotals, groups)
  const tracked = categoryShares(trackedTotals, groups)
  if (planned.length === 0 || tracked.length === 0) return null

  const shareOf = (list, id) => list.find((item) => item.category.id === id)?.share ?? 0
  const gap = groups.reduce(
    (total, category) => total + Math.abs(shareOf(tracked, category.id) - shareOf(planned, category.id)),
    0,
  )
  const score = 100 - (gap * 100) / 1.2
  return Math.round(Math.min(100, Math.max(0, score)))
}

// ---- The headline ----

// "November went to KTH and Räckvidd; Job search got 7%". The two groups
// with the most done, then the planned group that got the
// smallest share, if it's a different one and got under 15%.
export function insightsHeadline(range, trackedTotals, plannedTotals, groups) {
  const shares = categoryShares(trackedTotals, groups).sort((a, b) => b.share - a.share)
  if (shares.length === 0) return `Nothing done ${range.within} yet`

  const top = shares.slice(0, 2).map((item) => item.category.name)
  let sentence = `${range.name} went to ${top.join(' and ')}`

  const plannedIds = Object.keys(plannedTotals).filter((id) => plannedTotals[id] > 0)
  const shareOf = (id) => shares.find((item) => item.category.id === id)?.share ?? 0
  const neglected = plannedIds
    .filter((id) => !shares.slice(0, 2).some((item) => item.category.id === id))
    .map((id) => ({ id: id, share: shareOf(id) }))
    .sort((a, b) => a.share - b.share)[0]

  if (neglected && neglected.share < 0.15) {
    const name = groups.find((group) => group.id === neglected.id)?.name ?? neglected.id
    sentence += `; ${name} got ${Math.round(neglected.share * 100)}%`
  }

  return sentence
}
