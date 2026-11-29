/*
  done.js — what you got done, as the hours Insights adds up.

  Dagen doesn't track time any more. Instead, a task you tick off counts
  as its estimate, on its day: "Write the essay, 2h, Tuesday, done" is 2
  hours of work on Tuesday. These "done entries" are what Insights, the
  Month screen and the quarter's outcomes add up.

    { id, taskId, areaId, label, day, minutes }

  The day is the task's own day, or the day it was ticked if it never had
  one. A done task with neither is left out.
*/

import { dayOf } from './placement.js'

export function doneEntries(tasks) {
  return tasks.flatMap((task) => {
    if (task.status !== 'done' || !(task.durationMin > 0)) return []
    const day = dayOf(task) ?? (typeof task.doneAt === 'string' ? task.doneAt.slice(0, 10) : null)
    if (!day) return []
    return [{ id: `done:${task.id}`, taskId: task.id, areaId: task.areaId ?? null, label: task.title, day: day, minutes: task.durationMin }]
  })
}

export function entryMinutes(entry) {
  return entry.minutes ?? 0
}
