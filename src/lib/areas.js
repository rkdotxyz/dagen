/*
  areas.js — the rules for Areas.

  An Area is one thing you're involved in: a course, a project, the
  internship search. Areas come in two levels: a top-level Area ("KTH")
  and the sub-areas under it ("DM2601", "Thesis"). Tasks belong to either.

  Each Area has:
    a colour     one of Google's 11 (config.js); a sub-area uses its
                 parent's unless it picks its own
    a calendar   the Google calendar its tasks are sent to; a sub-area
                 uses its parent's unless it picks its own, and at the top
                 the default is your main calendar
    a prefix     put in front of titles in Google Calendar only ("KTH ·")
    a status     a decision you make each quarter:
                   active    push it forward (aim for 5 at most)
                   maintain  keep it ticking over
                   paused    on purpose, not forgotten

  Like the other files in lib/, these are plain functions. They take the
  lists and hand back new ones; App decides what to keep.
*/

import { DEFAULT_COLOR_ID, MAIN_CALENDAR, NO_AREA_HEX, getColor } from '../config.js'
import { AREA_DEFAULTS } from './migrate.js'
import { toISODate } from './dates.js'
import { dayOf } from './placement.js'

export const AREA_STATUSES = ['active', 'maintain', 'paused']

export const STATUS_NAMES = {
  active: 'Active',
  maintain: 'Maintain',
  paused: 'Paused',
}

// A new Area with every field filled in. The id and the moment are
// passed in, so tests can choose them. A top-level Area always has a
// colour; a sub-area starts with its parent's.
export function createArea(details, id, now = new Date()) {
  const parentId = details.parentId || null
  return {
    ...AREA_DEFAULTS,
    ...details,
    parentId: parentId,
    colorId: details.colorId ?? (parentId ? null : DEFAULT_COLOR_ID),
    id: id,
    name: details.name.trim(),
    createdAt: now.toISOString(),
    archived: false,
  }
}

// Changes some fields of one Area and leaves the rest alone.
export function updateArea(areas, id, changes) {
  return areas.map((area) => (area.id === id ? { ...area, ...changes } : area))
}

export function findArea(areas, id) {
  return areas.find((area) => area.id === id) ?? null
}

// The Areas you can still pick: not archived, in the order you made them.
export function liveAreas(areas) {
  return areas.filter((area) => !area.archived)
}

// ---- The two levels ----

export function topAreas(areas) {
  return areas.filter((area) => !area.parentId)
}

export function childrenOf(areas, id) {
  return areas.filter((area) => area.parentId === id)
}

export function parentOf(areas, area) {
  return area?.parentId ? findArea(areas, area.parentId) : null
}

// The top-level Area something belongs to: itself, or its parent.
export function topAreaOf(areas, area) {
  return parentOf(areas, area) ?? area
}

// "KTH › DM2601" for a sub-area, just "KTH" for a top-level one.
export function areaPath(areas, area) {
  const parent = parentOf(areas, area)
  return parent ? `${parent.name} › ${area.name}` : area.name
}

// Every live Area in reading order: each top-level Area followed by its
// sub-areas. Pickers and the phone list use this.
export function areaTree(areas) {
  const live = liveAreas(areas)
  return topAreas(live).flatMap((top) => [top, ...childrenOf(live, top.id)])
}

// Can this Area become a sub-area of that one? Only two levels: the new
// parent must be top-level, and the Area must have no sub-areas itself.
export function canNest(areas, id, parentId) {
  if (!parentId) return true
  if (id === parentId) return false
  const parent = findArea(areas, parentId)
  return Boolean(parent && !parent.parentId && childrenOf(areas, id).length === 0)
}

// ---- What a sub-area takes from its parent ----

// The Google colour id an Area shows in: its own, or its parent's.
export function colorIdOf(areas, area) {
  if (!area) return null
  if (getColor(area.colorId)) return String(area.colorId)
  const parent = parentOf(areas, area)
  return parent && getColor(parent.colorId) ? String(parent.colorId) : DEFAULT_COLOR_ID
}

export function hexOf(areas, area) {
  return area ? getColor(colorIdOf(areas, area)).hex : NO_AREA_HEX
}

// The Google calendar an Area's tasks go to.
export function calendarOf(areas, area) {
  if (!area) return MAIN_CALENDAR
  return area.calendarId || parentOf(areas, area)?.calendarId || MAIN_CALENDAR
}

// The title prefix in Google Calendar: its own, or its parent's.
export function prefixOf(areas, area) {
  if (!area) return ''
  return (area.prefix || parentOf(areas, area)?.prefix || '').trim()
}

// ---- Deleting ----

// Is anything still pointing at this Area? Tasks, rules, or sub-areas.
export function isInUse(areaId, tasks, templates = [], areas = []) {
  return (
    tasks.some((task) => task.areaId === areaId) ||
    templates.some((rule) => rule.areaId === areaId) ||
    areas.some((area) => area.parentId === areaId)
  )
}

// Deleting an Area that nothing uses removes it. One that is in use is
// archived instead: hidden from pickers, but kept so its tasks still have
// a name to show (greyed out). Its sub-areas go the same way with it.
export function removeArea(areas, id, tasks, templates = []) {
  const ids = [id, ...childrenOf(areas, id).map((area) => area.id)]
  const used = (areaId) => isInUse(areaId, tasks, templates)
  const keep = ids.some(used)
  if (keep) return areas.map((area) => (ids.includes(area.id) ? { ...area, archived: true } : area))
  return areas.filter((area) => !ids.includes(area.id))
}

// How many Areas are active. Above the limit is a warning, never a block:
// sometimes six things really are on at once. Only top-level Areas count.
export function activeCount(areas) {
  return topAreas(liveAreas(areas)).filter((area) => area.status === 'active').length
}

// ---- Last worked on ----

// The last day a task in this Area (or its sub-areas) was ticked off, or
// null if never.
export function lastDoneOn(areaId, tasks, areas = []) {
  const ids = [areaId, ...childrenOf(areas, areaId).map((area) => area.id)]
  let latest = null
  for (const task of tasks) {
    if (task.status !== 'done' || !ids.includes(task.areaId)) continue
    const day = dayOf(task) ?? (task.doneAt ? task.doneAt.slice(0, 10) : null)
    if (day && (latest === null || day > latest)) latest = day
  }
  return latest
}

// Whole days between two "YYYY-MM-DD" days. Going through noon avoids the
// one-hour hiccup on the days the clocks change.
function daysBetween(from, to) {
  const toNoon = (day) => new Date(`${day}T12:00`).getTime()
  return Math.round((toNoon(to) - toNoon(from)) / 86400000)
}

// "today", "yesterday", "3d ago" or "never", for the Areas list.
export function formatLastWorked(day, now = new Date()) {
  if (day === null) return 'never'

  const ago = daysBetween(day, toISODate(now))
  if (ago <= 0) return 'today'
  if (ago === 1) return 'yesterday'
  return `${ago}d ago`
}
