/*
  calendarSync.js — working out what Google needs to be told.

  The app doesn't announce every change as it happens. Instead it keeps a
  small note of what each task looked like the last time it was sent, and
  compares. That note is the "sent" record:

    { taskId: { eventId: "abc123", calendarId: "primary",
                signature: "KTH · Read ch. 3|2026-10-05T14:00|90|firm|7|primary" } }

  Comparing a before and after picture catches everything: changes made
  while the app was closed, a failed send that should be retried, and
  tasks deleted on another device.

  Since the Areas rework, what Google sees of a task also depends on its
  Area: which calendar it goes to, its colour, and a prefix in front of
  the title. That's the task's "look" (lookFor). Moving a task to an Area
  with a different calendar deletes the event in the old calendar and
  makes it in the new one.

  This file does no talking to Google. It decides; something else acts.
*/

import { MAIN_CALENDAR } from '../config.js'
import { calendarOf, colorIdOf, findArea, prefixOf } from './areas.js'

// The title Google shows: the Area's prefix ("KTH · Read ch. 3"), and a
// tilde in front of a time that may still move.
export function eventTitle(task, prefix = '') {
  const title = prefix ? `${prefix} · ${task.title}` : task.title
  return task.tentative ? `~ ${title}` : title
}

// How a task looks in Google, given the Areas: { calendarId, colorId, summary }.
// With no Areas (or none set), main calendar, the calendar's own colour.
export function lookFor(task, areas = []) {
  const area = task.areaId ? findArea(areas, task.areaId) : null
  return {
    calendarId: calendarOf(areas, area),
    colorId: area ? colorIdOf(areas, area) : null,
    summary: eventTitle(task, prefixOf(areas, area)),
  }
}

// Everything about a task that Google would see. If this text is the
// same, the event is already right and no request is needed.
export function signatureOf(task, look = lookFor(task)) {
  return [
    look.summary,
    task.start,
    task.durationMin,
    task.tentative ? 'tentative' : 'firm',
    look.colorId ?? '',
    look.calendarId,
  ].join('|')
}

// Compares what was sent with what exists now.
// Returns three lists: things to make, things to change, things to remove.
//
// Only TIMED tasks go to Google. A task with no start (placed "any time"
// on a day, or not placed at all) has no slot to show. If one was sent
// before, its event is removed: that's how unplacing a task, and later
// rollover, take it off your calendar.
export function planSync(sent, tasks, areas = []) {
  const creates = []
  const updates = []
  const deletes = []

  for (const task of tasks) {
    const previous = sent[task.id]
    const look = lookFor(task, areas)

    if (!task.start) {
      if (previous) deletes.push({ taskId: task.id, eventId: previous.eventId, calendarId: previous.calendarId ?? MAIN_CALENDAR })
      continue
    }

    if (!previous) {
      creates.push({ task: task, look: look })
      continue
    }

    // A new Area with another calendar: out of the old one, into the new.
    const previousCalendar = previous.calendarId ?? MAIN_CALENDAR
    if (previousCalendar !== look.calendarId) {
      deletes.push({ taskId: task.id, eventId: previous.eventId, calendarId: previousCalendar })
      creates.push({ task: task, look: look })
      continue
    }

    if (previous.signature !== signatureOf(task, look)) {
      updates.push({ task: task, look: look, eventId: previous.eventId })
    }
  }

  // Anything in the record that no longer has a task was deleted.
  for (const [taskId, previous] of Object.entries(sent)) {
    if (!tasks.some((task) => task.id === taskId)) {
      deletes.push({ taskId: taskId, eventId: previous.eventId, calendarId: previous.calendarId ?? MAIN_CALENDAR })
    }
  }

  return { creates: creates, updates: updates, deletes: deletes }
}

// Is there anything at all to do? Saves making a request to find out.
export function isEmptyPlan(plan) {
  return plan.creates.length === 0 && plan.updates.length === 0 && plan.deletes.length === 0
}

// Carries out a plan, one request at a time, and returns the new record.
//
// The api argument is the three functions that talk to Google, passed in
// rather than imported, so tests can hand this a fake:
//   createEvent(calendarId, task, look) -> eventId
//   updateEvent(calendarId, eventId, task, look)
//   deleteEvent(calendarId, eventId)
//
// Deletes go first, so a task moving calendars loses its old event before
// the new one is noted. A failure is caught and counted, not thrown: the
// record for that task is left untouched, so the next run tries again.
export async function applyPlan(api, plan, sent) {
  const next = { ...sent }
  let failures = 0

  for (const { taskId, eventId, calendarId } of plan.deletes) {
    try {
      await api.deleteEvent(calendarId, eventId)
      if (next[taskId]?.eventId === eventId) delete next[taskId]
    } catch (error) {
      console.error('Could not delete an event:', error.message)
      failures += 1
    }
  }

  for (const { task, look } of plan.creates) {
    try {
      const eventId = await api.createEvent(look.calendarId, task, look)
      if (eventId) next[task.id] = { eventId: eventId, calendarId: look.calendarId, signature: signatureOf(task, look) }
    } catch (error) {
      console.error('Could not create an event:', error.message)
      failures += 1
    }
  }

  for (const { task, look, eventId } of plan.updates) {
    try {
      await api.updateEvent(look.calendarId, eventId, task, look)
      next[task.id] = { eventId: eventId, calendarId: look.calendarId, signature: signatureOf(task, look) }
    } catch (error) {
      console.error('Could not update an event:', error.message)
      failures += 1
    }
  }

  return { sent: next, failures: failures }
}

// The calendars Dagen writes to, so changes made there can be read back:
// the main calendar, plus every calendar an Area sends to.
export function writtenCalendars(areas) {
  return [...new Set([MAIN_CALENDAR, ...areas.map((area) => calendarOf(areas, area))])]
}
