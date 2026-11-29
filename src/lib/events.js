/*
  events.js — the rules behind the one Task form.

  Since the Areas rework there's no separate "event": everything is a
  task, and a task can be
    flexible   Dagen may move it (the default)
    fixed      it can't move: a lecture, the dentist. Needs a day and a time
    repeating  every day or every week, from its day, until a last day if
               you give one. Stored as a rule (recurring.js) that makes a
               copy for each day as you look at it

  Time away (a trip) is no longer added here: it's in Areas and settings.

  The form works in plain values, all text, like the fields themselves:
    { title, areaId, hours, due, day, time, fixed, repeats: 'none' |
      'daily' | 'weekly', until, priority, tentative, done }
  These functions check those values and turn them into records, or turn
  a record back into values for editing.
*/

import { makeStart, splitStart, weekdayIndex } from './dates.js'
import { dayOf, timeOf } from './placement.js'

const hoursText = (minutes) => String(Math.round((minutes / 60) * 100) / 100)

// What a new task starts as.
export function blankValues(day = '') {
  return {
    title: '',
    areaId: '',
    hours: '1',
    due: '',
    day: day,
    time: '',
    fixed: false,
    repeats: 'none',
    until: '',
    priority: false,
    tentative: false,
    done: false,
  }
}

// What's wrong, in words, or null. The same order as the fields.
export function formProblem(values) {
  if (!values.title.trim()) return 'Add a title first.'
  if (!(Number(values.hours) > 0)) return 'Duration must be more than 0.'
  const repeating = values.repeats !== 'none'
  if ((values.fixed || repeating) && !values.day) {
    return repeating ? 'Pick the first day it happens.' : 'A fixed task needs a day.'
  }
  if ((values.fixed || repeating) && !values.time) {
    return repeating ? 'Add a start time.' : 'A fixed task needs a time.'
  }
  if (repeating && values.until && values.until < values.day) return 'Until is before the first day.'
  return null
}

// Which kind of record these values make: one task, or a rule.
export function formKind(values) {
  return values.repeats === 'none' ? 'task' : 'rule'
}

// The record to save, with the Area id (or null).
export function recordFrom(values) {
  const title = values.title.trim()
  const areaId = values.areaId || null
  const durationMin = Math.round(Number(values.hours) * 60)

  if (formKind(values) === 'rule') {
    return {
      kind: 'rule',
      record: {
        title: title,
        areaId: areaId,
        repeat: values.repeats,
        weekday: weekdayIndex(values.day),
        time: values.time,
        durationMin: durationMin,
        fixed: values.fixed,
        startDay: values.day,
        until: values.until || null,
      },
    }
  }

  const start = values.day && values.time ? makeStart(values.day, values.time) : null
  return {
    kind: 'task',
    record: {
      title: title,
      areaId: areaId,
      durationMin: durationMin,
      due: values.due || null,
      day: values.day || null,
      start: start,
      fixed: Boolean(values.fixed && start),
      priority: values.priority,
      // Only a time that may still move can be tentative.
      tentative: start && !values.fixed ? values.tentative : false,
      status: values.done ? 'done' : 'todo',
    },
  }
}

// Values to fill the form when editing a task.
export function valuesFromTask(task) {
  return {
    ...blankValues(),
    title: task.title,
    areaId: task.areaId ?? '',
    hours: hoursText(task.durationMin),
    due: task.due ?? '',
    day: dayOf(task) ?? '',
    time: timeOf(task) ?? '',
    fixed: Boolean(task.fixed),
    priority: Boolean(task.priority),
    tentative: Boolean(task.tentative),
    done: task.status === 'done',
  }
}

// Values for a repeating rule. `on` is the day you clicked, used when the
// rule has no first day of its own (rules from before had none).
export function valuesFromRule(rule, on) {
  return {
    ...blankValues(),
    title: rule.title,
    areaId: rule.areaId ?? '',
    hours: hoursText(rule.durationMin),
    day: rule.startDay ?? on,
    time: rule.time,
    fixed: Boolean(rule.fixed),
    repeats: rule.repeat === 'daily' ? 'daily' : 'weekly',
    until: rule.until ?? '',
  }
}

// Values for a block from one of your Google calendars.
export function valuesFromBlock(block) {
  const { day, time } = splitStart(block.start)
  return {
    ...blankValues(),
    title: block.title,
    areaId: block.areaId ?? '',
    hours: hoursText(block.durationMin),
    day: day,
    time: time,
    fixed: true,
  }
}

// When a rule changes or goes away, its copies from today on that haven't
// been ticked off are removed. The ones a changed rule still wants are
// made again as days are opened (recurring.js), now matching the new
// rule. Past copies and done ones stay: they're history.
export function dropFutureCopies(tasks, templateId, today) {
  const next = tasks.filter(
    (task) =>
      !(task.templateId === templateId && task.status !== 'done' && (dayOf(task) ?? '') >= today),
  )
  return next.length === tasks.length ? tasks : next
}
