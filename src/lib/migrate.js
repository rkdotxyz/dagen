/*
  migrate.js — old saves, new shape.

  A "migration" brings data saved by an older version of Dagen up to
  date as it loads. Both places data comes from use these: storage.js
  (this device) and cloud.js (your row in Supabase). Keeping them in one
  file means the two can never disagree about what a task looks like.

  The rule since Phase 11: every new field is optional with a safe
  default, so an old save loads with nothing lost and nothing guessed.
*/

import { DEFAULT_COLOR_ID, getColor } from '../config.js'
import { makeStart, todayISO } from './dates.js'
import { withDay } from './placement.js'

// The fields Phase 11 added to every task, and what an old task gets.
export const TASK_DEFAULTS = {
  day: null,
  areaId: null,
  fixed: false,
  due: null,
  priority: false,
  rolled: 0,
  doneAt: null,
}

// Brings one task up to date. Two steps, oldest first:
//
//   1. Tasks saved before Phase 4 have no time at all. They're put at
//      09:00 today for half an hour AND marked tentative: a time that
//      needs a second look. Only tasks from before Phase 11 get this
//      (they have no "day" field yet). A newer task with no start is
//      unplaced ON PURPOSE and must stay that way.
//   2. Phase 11's fields are filled in with their defaults, and day is
//      read from start.
// (An old categoryId is left on the task untouched; nothing reads it now.)
export function migrateTask(task) {
  let next = task

  // "in" asks whether the key exists at all, even when it holds null.
  const beforePhase11 = !('day' in next)
  if (beforePhase11 && !next.start) {
    next = {
      ...next,
      start: makeStart(todayISO(), '09:00'),
      durationMin: 30,
      tentative: true,
    }
  }

  // Spreading the defaults FIRST means any value the task already has
  // wins; only the missing ones are filled in.
  return withDay({ ...TASK_DEFAULTS, start: null, ...next })
}

// What a brand-new planner starts with. Hours are free hours per day,
// before fixed events take their share (Phase 12 does that maths).
export const DEFAULT_SETTINGS = {
  capacity: { weekday: 8, weekend: 4 },
  activeAreaLimit: 5,
  rolloverEnabled: true,
  // Where you dragged each box on the Areas canvas: { [id]: { x, y } }.
  canvas: {},
}

// Only positions with two real numbers survive.
function migrateCanvas(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).filter(
      ([, point]) => point && Number.isFinite(point.x) && Number.isFinite(point.y),
    ),
  )
}

// Settings saved by an older version may be missing a field, or have a
// broken one. Each field is checked on its own so one bad value can't
// throw away the rest.
export function migrateSettings(saved) {
  const isObject = saved && typeof saved === 'object' && !Array.isArray(saved)
  const value = isObject ? saved : {}
  const capacity = value.capacity && typeof value.capacity === 'object' ? value.capacity : {}

  // A number, and not a negative one; anything else gets the default.
  const hours = (input, fallback) =>
    typeof input === 'number' && Number.isFinite(input) && input >= 0 ? input : fallback

  return {
    capacity: {
      weekday: hours(capacity.weekday, DEFAULT_SETTINGS.capacity.weekday),
      weekend: hours(capacity.weekend, DEFAULT_SETTINGS.capacity.weekend),
    },
    activeAreaLimit: hours(value.activeAreaLimit, DEFAULT_SETTINGS.activeAreaLimit),
    rolloverEnabled:
      typeof value.rolloverEnabled === 'boolean'
        ? value.rolloverEnabled
        : DEFAULT_SETTINGS.rolloverEnabled,
    canvas: migrateCanvas(value.canvas),
  }
}

// The fields every Area has. See areas.js for what they mean.
//   parentId    null for a top-level Area, or the Area it sits under
//   colorId     one of Google's 11 (config.js); null on a sub-area means
//               "same as its parent"
//   calendarId  the Google calendar its events go to; null means "same as
//               its parent", or the main calendar at the top
//   prefix      put in front of event titles in Google Calendar only
export const AREA_DEFAULTS = {
  parentId: null,
  colorId: null,
  calendarId: null,
  prefix: '',
  status: 'active',
  monthlyBudgetHours: 0,
  outcome: '',
  startDay: null,
  endDay: null,
  createdAt: null,
  archived: false,
}

// The colour each of the old 8 categories had in Google Calendar. An Area
// made before the rework keeps its category's colour.
const OLD_CATEGORY_COLORS = {
  appointments: '11',
  classes: '8',
  chores: '2',
  meals: '5',
  projects: '9',
  learning: '7',
  social: '4',
  personal: '3',
}

// Since the Areas rework, Areas have a parent, a Google colour, a calendar
// and a prefix, and no category or life area. An older Area becomes a
// top-level one in its category's colour, on the main calendar.
export function migrateArea(area) {
  const next = { ...AREA_DEFAULTS, ...area }
  delete next.categoryId
  delete next.life
  if (!next.parentId && !getColor(next.colorId)) {
    next.colorId = OLD_CATEGORY_COLORS[area.categoryId] ?? DEFAULT_COLOR_ID
  }
  if (next.parentId && next.colorId !== null && !getColor(next.colorId)) next.colorId = null
  return next
}

// Keeps only real objects from a saved list, so one damaged entry can't
// crash a screen that reads its fields.
export function onlyObjects(list) {
  return Array.isArray(list)
    ? list.filter((item) => item && typeof item === 'object' && !Array.isArray(item))
    : []
}
