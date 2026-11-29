/*
  events.js — the rules behind the one Event form.

  "Event" is how you add anything with a fixed time. One form covers
  three kinds, and each is stored the way Dagen already stored it:

    one-off   a crit, a flight      -> a fixed task with a start
    weekly    a lecture every Tue   -> a fixed weekly rule (recurring.js)
                                       with a first day and an optional Until
    away      a trip, a holiday     -> an away block (no capacity)

  The form works in plain values, all text, like the fields themselves:
    { title, areaId, date, time, hours, repeats: 'none' | 'weekly',
      until, allDay, endDate }
  These functions check those values and turn them into records, or
  turn a record back into values for editing.
*/

import { makeStart, splitStart, weekdayIndex } from './dates.js'
import { dayOf } from './placement.js'

// What's wrong, in words, or null. The same order as the fields.
export function eventProblem(values) {
  if (!values.title.trim()) return 'Add a title first.'
  if (!values.date) return 'Pick a date.'
  if (values.allDay) {
    if (values.endDate && values.endDate < values.date) return 'The last day is before the first.'
    return null
  }
  if (!values.time) return 'Add a start time.'
  if (!(Number(values.hours) > 0)) return 'Duration must be more than 0.'
  if (values.repeats === 'weekly' && values.until && values.until < values.date) {
    return 'Until is before the first day.'
  }
  return null
}

// Which kind of record these values make.
export function eventKind(values) {
  if (values.allDay) return 'away'
  return values.repeats === 'weekly' ? 'weekly' : 'oneoff'
}

// The record to save. categoryId comes from the Area (an Area decides its
// category, as everywhere in Dagen), or the fallback given.
export function eventRecord(values, area, fallbackCategoryId = 'appointments') {
  const kind = eventKind(values)
  const title = values.title.trim()
  const categoryId = area ? area.categoryId : fallbackCategoryId
  const areaId = area ? area.id : null

  if (kind === 'away') {
    return {
      kind: kind,
      record: { title: title, startDay: values.date, endDay: values.endDate || values.date, areaId: areaId },
    }
  }

  const durationMin = Math.round(Number(values.hours) * 60)

  if (kind === 'weekly') {
    return {
      kind: kind,
      record: {
        title: title,
        categoryId: categoryId,
        areaId: areaId,
        repeat: 'weekly',
        weekday: weekdayIndex(values.date),
        time: values.time,
        durationMin: durationMin,
        fixed: true,
        startDay: values.date,
        until: values.until || null,
      },
    }
  }

  return {
    kind: kind,
    record: {
      title: title,
      categoryId: categoryId,
      areaId: areaId,
      start: makeStart(values.date, values.time),
      day: values.date,
      durationMin: durationMin,
      fixed: true,
      tentative: false,
    },
  }
}

const hoursText = (minutes) => String(Math.round((minutes / 60) * 100) / 100)

// Values to fill the form when editing. `on` is the day you clicked, for
// a weekly rule (its own first day is used otherwise).
export function valuesFromTask(task) {
  const { time } = splitStart(task.start)
  return {
    title: task.title,
    areaId: task.areaId ?? '',
    date: dayOf(task),
    time: time,
    hours: hoursText(task.durationMin),
    repeats: 'none',
    until: '',
    allDay: false,
    endDate: '',
  }
}

export function valuesFromRule(rule, on) {
  return {
    title: rule.title,
    areaId: rule.areaId ?? '',
    date: rule.startDay ?? on,
    time: rule.time,
    hours: hoursText(rule.durationMin),
    repeats: 'weekly',
    until: rule.until ?? '',
    allDay: false,
    endDate: '',
  }
}

export function valuesFromAway(block) {
  return {
    title: block.title,
    areaId: block.areaId ?? '',
    date: block.startDay,
    time: '',
    hours: '1',
    repeats: 'none',
    until: '',
    allDay: true,
    endDate: block.endDay,
  }
}

// When a weekly rule changes or goes away, its copies from today on that
// haven't been ticked off are removed. The ones a changed rule still
// wants are made again as days are opened (recurring.js), now matching
// the new rule. Past copies and done ones stay: they're history.
export function dropFutureCopies(tasks, templateId, today) {
  const next = tasks.filter(
    (task) =>
      !(task.templateId === templateId && task.status !== 'done' && (dayOf(task) ?? '') >= today),
  )
  return next.length === tasks.length ? tasks : next
}
