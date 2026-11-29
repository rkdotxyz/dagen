/*
  recurring.js — chores that come back.

  A template is a rule, not a task: "Cook, daily, 18:00, 1 hour". Real
  tasks are made from it one day at a time, as you look at each day, so
  the app never fills your storage with a year of dinners.

  Making them as you go also means each day's copy is an ordinary task:
  you can move it, mark it tentative or tick it off without touching the
  rule behind it.
*/

import { makeStart, weekdayIndex } from './dates.js'
import { TASK_DEFAULTS } from './migrate.js'
import { dayOf } from './placement.js'

// The id used to remember "I deleted this chore on this day, don't
// bring it back". A template id and a day, joined.
export function skipKey(templateId, day) {
  return `${templateId}:${day}`
}

// Is this chore due on this day?
//
// Since the Horizon layout a rule can also have a first day (startDay)
// and a last one (until), both optional: "KTH lecture, every Tuesday,
// until 17 Dec". Rules saved before that have neither and run forever.
export function isDue(template, day) {
  if (template.startDay && day < template.startDay) return false
  if (template.until && day > template.until) return false
  if (template.repeat === 'daily') return true
  return weekdayIndex(day) === template.weekday
}

// The chores that should exist on this day but don't yet.
// Three filters, each answering one question:
//   due today? already made? deleted on purpose?
// Returns tasks without an id: whoever calls this gives them one.
export function missingTasks(templates, day, tasks, skipped) {
  return templates
    .filter((template) => isDue(template, day))
    .filter(
      (template) =>
        !tasks.some(
          (task) =>
            // dayOf, not splitStart: a chore copy you unplaced has no
            // start any more, and must still count as "already made".
            task.templateId === template.id && dayOf(task) === day,
        ),
    )
    .filter((template) => !skipped.includes(skipKey(template.id, day)))
    .map((template) => ({
      // Every Phase 11 field first, so a chore copy is a complete task.
      ...TASK_DEFAULTS,
      templateId: template.id,
      categoryId: template.categoryId,
      title: template.title,
      start: makeStart(day, template.time),
      day: day,
      // Optional on a rule. Later phases let a rule say "KTH lecture,
      // Tue 10:00, fixed, in the KTH courses Area".
      areaId: template.areaId ?? null,
      fixed: template.fixed ?? false,
      durationMin: template.durationMin,
      tentative: false,
      status: 'todo',
    }))
}

// Phase 14: the chores that WOULD exist on these days, without making
// them. The Month screen needs a month of weekly lectures to count fixed
// hours, but saving 30 days of copies would also send them all to Google
// Calendar. These previews have ids starting "preview:", are never saved,
// and are only used for sums and labels.
export function previewChores(templates, days, tasks, skipped) {
  return days.flatMap((day) =>
    missingTasks(templates, day, tasks, skipped).map((task) => ({
      ...task,
      id: `preview:${task.templateId}:${day}`,
    })),
  )
}
