/*
  busy.js — other people's claims on your time.

  Lectures, meetings, anything already in your Google calendars. These
  are turned into the same shape as a task, purely so the overlap rule
  from Phase 4 can judge them without knowing they're different.

  Since the Areas rework they show with their real title, in the colour
  of the Area linked to their calendar (areaFor), and can be edited in
  Dagen: each block keeps the calendar and event it came from. The
  fetcher tags each event with its calendar (event.calendarId).

  Three kinds are skipped on purpose:
    - Dagen's own events, which are already in the task list
    - all-day events: holidays and birthdays aren't appointments
    - anything marked "free", which includes tentative Dagen events and
      the availability behind a booking page
*/

import { taskIdOf } from './incoming.js'

export function toBusyBlocks(events, areaFor = () => null) {
  return events
    .filter((event) => event.status !== 'cancelled')
    .filter((event) => !taskIdOf(event))
    .filter((event) => event.start?.dateTime && event.end?.dateTime)
    .filter((event) => event.transparency !== 'transparent')
    .map((event) => ({
      // A prefix no task id can have, so these can never be mistaken for
      // tasks if they ever end up in the same list by accident.
      id: `busy:${event.id}`,
      title: event.summary || 'Busy',
      start: event.start.dateTime.slice(0, 16),
      durationMin: Math.round(
        (Date.parse(event.end.dateTime) - Date.parse(event.start.dateTime)) / 60000,
      ),
      status: 'todo',
      // From a calendar, not made by Dagen. Fixed: it takes capacity.
      external: true,
      fixed: true,
      calendarId: event.calendarId ?? null,
      eventId: event.id,
      areaId: areaFor(event.calendarId ?? null),
      // Google marks each copy of a repeating event with the id of the
      // series. The Month view leaves those out of its day labels (a
      // weekly lecture in every cell would drown everything else).
      recurring: Boolean(event.recurringEventId),
    }))
}
