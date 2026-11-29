/*
  config.js — the settings of Dagen, in one place.

  Everything you might want to tweak lives here rather than being
  scattered through the screens.

  Colours: since the Areas rework, every colour in Dagen is one of the 11
  that Google Calendar allows for an event, picked per Area. Keeping to
  Google's list means an event looks the same in Google Calendar as it
  does here. Google chooses them by number (colorId), not by hex:

    1 Lavender   2 Sage      3 Grape     4 Flamingo   5 Banana   6 Tangerine
    7 Peacock    8 Graphite  9 Blueberry 10 Basil    11 Tomato
*/

export const GOOGLE_COLORS = [
  { id: '1', name: 'Lavender', hex: '#7986cb' },
  { id: '2', name: 'Sage', hex: '#33b679' },
  { id: '3', name: 'Grape', hex: '#8e24aa' },
  { id: '4', name: 'Flamingo', hex: '#e67c73' },
  { id: '5', name: 'Banana', hex: '#f6bf26' },
  { id: '6', name: 'Tangerine', hex: '#f4511e' },
  { id: '7', name: 'Peacock', hex: '#039be5' },
  { id: '8', name: 'Graphite', hex: '#616161' },
  { id: '9', name: 'Blueberry', hex: '#3f51b5' },
  { id: '10', name: 'Basil', hex: '#0b8043' },
  { id: '11', name: 'Tomato', hex: '#d50000' },
]

// A new top-level Area starts as Peacock until you pick.
export const DEFAULT_COLOR_ID = '7'

// The colour of anything with no Area: a quiet grey that isn't one of
// Google's, so it never looks like it belongs to an Area.
export const NO_AREA_HEX = '#9aa0a6'

// One of Google's colours by its number, or null for an unknown one.
export function getColor(id) {
  return GOOGLE_COLORS.find((color) => color.id === String(id)) ?? null
}

// Where Dagen puts events when an Area (or its parent) names no calendar:
// your main Google calendar, which Google calls "primary".
export const MAIN_CALENDAR = 'primary'

// ---- Planning (Phase 12) ----
//
// How a deadline turns into a "start by" day: Dagen assumes about this
// many hours a day go on one task, plus this many days of buffer. A 5h
// task due Friday: ceil(5 / 2) = 3 days of work + 1 spare = start Monday.
export const HOURS_PER_DAY_ON_TASK = 2
export const START_BUFFER_DAYS = 1

// How many times a task can be pushed back before Dagen suggests
// halving or dropping it.
export const PUSHED_LIMIT = 3

// The most priorities shown for a week. More than five isn't a priority.
export const MAX_PRIORITIES = 5

// The screens, in the order of the rail, in two groups: the calendar
// (from today out to the month) and everything else. "ready" turns a tab
// on as its phase arrives.
export const TABS = [
  { id: 'day', name: 'Day', group: 'plan', ready: true },
  { id: 'week', name: 'Week', group: 'plan', ready: true },
  { id: 'month', name: 'Month', group: 'plan', ready: true },
  { id: 'tasks', name: 'All tasks', group: 'more', ready: true },
  { id: 'insights', name: 'Insights', group: 'more', ready: true },
  { id: 'areas', name: 'Areas and settings', group: 'more', ready: true },
]

// The screen Dagen opens on when the address doesn't name one.
export const DEFAULT_TAB = 'day'
