/*
  App.test.jsx — tests for the app as a person would use it.

  Rewritten for the Horizon layout (on purpose): the screens live in a
  rail, every add and edit happens in one pop-up, and the Day screen is a
  time-ordered schedule instead of category sections. The behaviour these
  tests check is the same as before, reached the new way. Three older
  tests went with the things they tested: folding category sections,
  adding a plain chore under Repeats (old chores still work: see below),
  and Area start/end days for the per-Area timeline lanes.

  The helpers at the top hide the clicking, so each test reads as the
  sentence it checks. Most tests start on the Day screen (#day).
*/

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import App from './App.jsx'
import {
  addDays,
  formatDay,
  formatShortDay,
  isoWeek,
  todayISO,
  weekDays,
  weekdayIndex,
  weekdayName,
} from './lib/dates.js'

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/#day')
})

afterEach(() => {
  cleanup()
  // jsdom keeps one address for the whole file: put it back.
  window.history.replaceState(null, '', '/')
})

const today = todayISO()
const tomorrow = addDays(today, 1)
const yesterday = addDays(today, -1)
const weekend = weekdayIndex(today) >= 5

// ---- Helpers ----

// Puts things straight into storage, as if saved earlier.
function seed(tasks) {
  localStorage.setItem(
    'dagen.tasks.v1',
    JSON.stringify(
      tasks.map((task) => ({
        categoryId: 'personal',
        status: 'todo',
        durationMin: 60,
        tentative: false,
        start: null,
        day: null,
        areaId: null,
        fixed: false,
        due: null,
        priority: false,
        rolled: 0,
        doneAt: null,
        ...task,
        // A timed task's day comes from its start.
        ...(task.start ? { day: task.start.slice(0, 10) } : {}),
      })),
    ),
  )
}

function seedAreas(areas) {
  localStorage.setItem(
    'dagen.areas.v1',
    JSON.stringify(
      areas.map((area) => ({
        categoryId: 'projects',
        life: 'making',
        status: 'active',
        monthlyBudgetHours: 0,
        outcome: '',
        startDay: null,
        endDay: null,
        createdAt: null,
        archived: false,
        ...area,
      })),
    ),
  )
}

function seedEntries(entries) {
  localStorage.setItem(
    'dagen.entries.v1',
    JSON.stringify(
      entries.map((entry, index) => ({
        id: `e${index}`,
        taskId: null,
        areaId: null,
        categoryId: 'projects',
        source: 'timer',
        ...entry,
      })),
    ),
  )
}

// A timer as if started some minutes ago (and saved).
function seedTimer(minutesAgo, details = {}) {
  localStorage.setItem(
    'dagen.timer.v1',
    JSON.stringify({
      taskId: null,
      areaId: null,
      categoryId: 'learning',
      label: 'Reading',
      startedAt: new Date(Date.now() - minutesAgo * 60000).toISOString(),
      ...details,
    }),
  )
}

const saved = (key) => JSON.parse(localStorage.getItem(key) ?? '[]')

function openTab(name) {
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Views' })).getByRole('button', { name: name }))
}

function modal() {
  return within(screen.getByRole('dialog'))
}

function nowBar() {
  return within(screen.getByRole('region', { name: 'Now' }))
}

// The Day screen's schedule (it isn't there when the day is empty).
function schedule() {
  return within(screen.getByRole('list', { name: 'Schedule' }))
}

function toPlace() {
  return within(screen.getByRole('region', { name: 'To place' }))
}

function timeLog() {
  return within(screen.getByRole('region', { name: 'Time log' }))
}

// The week strip's days, named the way a screen reader hears them:
// "Today", "Tomorrow, 2 tasks", "Sat 10 Oct, has a clash".
function dayButton(namePattern) {
  return within(screen.getByRole('navigation', { name: 'Week' })).getByLabelText(namePattern)
}

// Opens a day near today on the strip: back to today's week first, then a
// week either way when the day is in the next or last one (tomorrow on a
// Sunday, yesterday on a Monday).
function showDay(day) {
  fireEvent.click(screen.getByRole('button', { name: 'Go to today' }))
  if (!weekDays(today).includes(day)) {
    fireEvent.click(screen.getByLabelText(day > today ? 'Next week' : 'Previous week'))
  }
  fireEvent.click(dayButton(new RegExp(`^${formatDay(day)}`)))
}

function change(scope, label, value) {
  fireEvent.change(scope.getByLabelText(label), { target: { value: value } })
}

// Picks an option in a list by the text it shows.
function choose(scope, label, optionText) {
  const select = scope.getByLabelText(label)
  const option = within(select).getByText(optionText)
  fireEvent.change(select, { target: { value: option.value } })
}

// Opens the pop-up from + Add, on the given tab.
function openAdd(kind = 'Task') {
  fireEvent.click(nowBar().getByRole('button', { name: '+ Add' }))
  if (kind !== 'Task') fireEvent.click(modal().getByRole('button', { name: kind }))
  return modal()
}

// Adds a task through the pop-up. day '' leaves it unplaced.
function addTask({ title, day = today, time = '', hours, area, category, deadline, priority }) {
  const form = openAdd()
  change(form, 'Title', title)
  if (area) choose(form, 'Area', area)
  if (category) change(form, 'Category', category)
  if (hours !== undefined) change(form, 'Estimate (h)', String(hours))
  change(form, 'Planned for (optional)', day)
  if (time) change(form, 'Time (optional)', time)
  if (deadline) change(form, 'Deadline (optional)', deadline)
  if (priority) fireEvent.click(form.getByLabelText('Priority'))
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
}

// Adds a fixed event through the pop-up's Event tab.
function addEvent({ title, date = today, time = '10:00', hours = '1', repeats, until, allDay, endDate }) {
  const form = openAdd('Event')
  change(form, 'Title', title)
  if (allDay) fireEvent.click(form.getByLabelText(/All day or several days/))
  change(form, allDay ? 'First day' : 'Date', date)
  if (allDay) {
    if (endDate) change(form, 'Last day', endDate)
  } else {
    change(form, 'Start time', time)
    change(form, 'Duration (h)', hours)
    if (repeats) change(form, 'Repeats', 'weekly')
    if (until) change(form, 'Until (optional)', until)
  }
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
}

function addArea({ name, life, category, status, hours }) {
  openTab('Areas and settings')
  fireEvent.click(screen.getByRole('button', { name: '+ Area' }))
  const form = modal()
  change(form, 'Name', name)
  if (category) change(form, 'Category (Google Calendar colour)', category)
  if (life) change(form, 'Life area', life)
  if (status) change(form, 'Status', status)
  if (hours !== undefined) change(form, 'Hours per month', String(hours))
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
}

// ---- The shell ----

test('the rail lists the screens from quarter down to day, then all tasks, insights and settings', () => {
  render(<App />)
  const tabs = within(screen.getByRole('navigation', { name: 'Views' })).getAllByRole('button')
  expect(tabs.map((tab) => tab.getAttribute('aria-label'))).toEqual([
    'Quarter',
    'Month',
    'Week',
    'Day',
    'All tasks',
    'Insights',
    'Areas and settings',
  ])

  openTab('Week')
  expect(window.location.hash).toBe('#week')
  expect(screen.getByRole('region', { name: 'Week' })).toBeTruthy()
  expect(within(screen.getByRole('navigation', { name: 'Views' })).getByRole('button', { name: 'Week' }).getAttribute('aria-current')).toBe('page')
})

test('with no screen in the address, Dagen opens on the Week', () => {
  window.history.replaceState(null, '', '/')
  render(<App />)
  expect(screen.getByRole('region', { name: 'Week' })).toBeTruthy()
})

test('the app reopens on the screen in the address', () => {
  window.history.replaceState(null, '', '/#month')
  render(<App />)
  expect(screen.getByRole('region', { name: 'Month' })).toBeTruthy()
})

test('+ Add and the N key open one pop-up with Task, Event, Log time and Area', () => {
  render(<App />)
  fireEvent.keyDown(window, { key: 'n' })
  expect(screen.getByRole('dialog', { name: 'New task' })).toBeTruthy()

  fireEvent.click(modal().getByRole('button', { name: 'Event' }))
  expect(screen.getByRole('dialog', { name: 'New fixed event' })).toBeTruthy()
  fireEvent.click(modal().getByRole('button', { name: 'Log time' }))
  expect(screen.getByRole('dialog', { name: 'Log time' })).toBeTruthy()
  fireEvent.click(modal().getByRole('button', { name: 'Area' }))
  expect(screen.getByRole('dialog', { name: 'New Area' })).toBeTruthy()

  // Escape closes it.
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('N while typing in a field is just the letter N', () => {
  render(<App />)
  openAdd()
  const title = modal().getByLabelText('Title')
  fireEvent.keyDown(title, { key: 'n' })
  // Still the same single pop-up.
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
})

test('a brand-new planner starts with the welcome card, which leaves once there is something', () => {
  render(<App />)
  const welcome = within(screen.getByRole('region', { name: 'Welcome' }))
  expect(welcome.getByText('Start by adding your Areas')).toBeTruthy()

  fireEvent.click(welcome.getByRole('button', { name: 'Add your Areas' }))
  change(modal(), 'Name', 'KTH courses')
  fireEvent.click(modal().getByRole('button', { name: 'Add' }))

  expect(screen.queryByRole('region', { name: 'Welcome' })).toBeNull()
})

// ---- Day: the week strip and the schedule ----

test('the strip shows this week, with today marked', () => {
  render(<App />)
  expect(dayButton(/^Today/).getAttribute('aria-current')).toBe('date')
  expect(dayButton(/^Today/).getAttribute('aria-pressed')).toBe('true')
})

test('a task added on the Day lands in its schedule, at its time', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00', hours: 1.5 })

  expect(screen.queryByRole('dialog')).toBeNull()
  expect(schedule().getByText('Laundry')).toBeTruthy()
  expect(schedule().getByText('10:00')).toBeTruthy()
  expect(schedule().getByText(/1h 30m/)).toBeTruthy()
})

test('only the selected day\'s tasks are shown, and the strip moves between days', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00' })
  addTask({ title: 'Tomorrow laundry', day: tomorrow, time: '10:00' })

  expect(schedule().getByText('Laundry')).toBeTruthy()
  expect(schedule().queryByText('Tomorrow laundry')).toBeNull()

  showDay(tomorrow)
  expect(schedule().getByText('Tomorrow laundry')).toBeTruthy()
  expect(schedule().queryByText(/^Laundry$/)).toBeNull()
})

test('+ Add on the Day starts a new task on the day you are looking at', () => {
  render(<App />)
  showDay(tomorrow)
  const form = openAdd()
  expect(form.getByLabelText('Planned for (optional)').value).toBe(tomorrow)
})

test('the strip marks days that have tasks, and days that clash', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00' })
  expect(dayButton(/^Today, 1 tasks/)).toBeTruthy()

  addTask({ title: 'Dishes', time: '10:30' })
  expect(dayButton(/^Today, 2 tasks, has a clash/)).toBeTruthy()
})

test('the strip arrows move a week, and Today in the header comes back', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00' })

  fireEvent.click(screen.getByLabelText('Next week'))
  expect(screen.queryByText('Laundry')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Go to today' }))
  expect(schedule().getByText('Laundry')).toBeTruthy()
})

test('the header arrows move a day at a time', () => {
  render(<App />)
  addTask({ title: 'Tomorrow laundry', day: tomorrow, time: '10:00' })
  fireEvent.click(screen.getByLabelText('Next day'))
  expect(schedule().getByText('Tomorrow laundry')).toBeTruthy()
})

test('swiping the strip moves a week', () => {
  render(<App />)
  addTask({ title: 'Next week laundry', day: addDays(today, 7), time: '10:00' })
  const strip = screen.getByRole('navigation', { name: 'Week' })
  fireEvent.touchStart(strip, { changedTouches: [{ clientX: 300 }] })
  fireEvent.touchEnd(strip, { changedTouches: [{ clientX: 100 }] })
  expect(schedule().getByText('Next week laundry')).toBeTruthy()
})

test('the schedule is in time order, with any-time tasks last', () => {
  render(<App />)
  addTask({ title: 'Afternoon', time: '15:00' })
  addTask({ title: 'Whenever' })
  addTask({ title: 'Morning', time: '08:00' })

  const titles = schedule()
    .getAllByRole('button', { name: /^Edit / })
    .map((button) => button.textContent)
  expect(titles).toEqual(['Morning', 'Afternoon', 'Whenever'])
  expect(schedule().getByText('—')).toBeTruthy()
})

test('a tentative task is marked with a tilde', () => {
  render(<App />)
  const form = openAdd()
  change(form, 'Title', 'Maybe gym')
  change(form, 'Planned for (optional)', today)
  change(form, 'Time (optional)', '18:00')
  fireEvent.click(form.getByLabelText('Tentative'))
  fireEvent.click(form.getByRole('button', { name: 'Add' }))

  expect(schedule().getByText('~')).toBeTruthy()
})

test('overlapping tasks are both flagged; back-to-back ones are not', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00', hours: 1 })
  addTask({ title: 'Dishes', time: '10:30' })
  expect(schedule().getAllByText(/⚠ Overlaps/)).toHaveLength(2)

  addTask({ title: 'Cook', time: '12:00' })
  expect(schedule().queryByText(/Overlaps Cook/)).toBeNull()
})

test('ticking a task off frees its slot', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00' })
  addTask({ title: 'Dishes', time: '10:00' })

  fireEvent.click(schedule().getByLabelText('Done: Laundry'))
  expect(schedule().queryByText(/⚠ Overlaps/)).toBeNull()
})

test('a clash on another day is not a clash', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00' })
  addTask({ title: 'Dishes', day: tomorrow, time: '10:00' })
  expect(schedule().queryByText(/⚠ Overlaps/)).toBeNull()
})

test('the form warns about an overlap before you add, and still lets you', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00' })

  const form = openAdd()
  change(form, 'Title', 'Dishes')
  change(form, 'Planned for (optional)', today)
  change(form, 'Time (optional)', '10:30')
  expect(form.getByText(/⚠ Overlaps Laundry/)).toBeTruthy()

  fireEvent.click(form.getByRole('button', { name: 'Add' }))
  expect(schedule().getByText('Dishes')).toBeTruthy()
})

test('editing a task in the pop-up moves it, and clears the clash on both', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00' })
  addTask({ title: 'Dishes', time: '10:00' })

  fireEvent.click(schedule().getByLabelText('Edit Dishes'))
  expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeTruthy()
  change(modal(), 'Time (optional)', '14:00')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))

  expect(schedule().queryByText(/⚠ Overlaps/)).toBeNull()
  expect(schedule().getByText('14:00')).toBeTruthy()
})

test('editing can move a task to another day', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00' })

  fireEvent.click(schedule().getByLabelText('Edit Laundry'))
  fireEvent.click(modal().getByRole('button', { name: 'Tomorrow' }))
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))

  expect(screen.queryByRole('list', { name: 'Schedule' })).toBeNull()
  showDay(tomorrow)
  expect(schedule().getByText('Laundry')).toBeTruthy()
})

test('cancelling an edit changes nothing', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00' })

  fireEvent.click(schedule().getByLabelText('Edit Laundry'))
  change(modal(), 'Title', 'Something else')
  fireEvent.click(modal().getByRole('button', { name: 'Cancel' }))

  expect(schedule().getByText('Laundry')).toBeTruthy()
})

test('remembers tasks and their times after a reload', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '14:00', hours: 1.5 })

  cleanup()
  render(<App />)
  expect(schedule().getByText('Laundry')).toBeTruthy()
  expect(schedule().getByText('14:00')).toBeTruthy()
})

test('a task saved without a time before Phase 4 gets a tentative slot today', () => {
  localStorage.setItem('dagen.tasks.v1', JSON.stringify([{ id: 'old', title: 'Laundry', categoryId: 'chores', status: 'todo' }]))
  render(<App />)
  expect(schedule().getByText('Laundry')).toBeTruthy()
  expect(schedule().getByText('09:00')).toBeTruthy()
  expect(schedule().getByText('~')).toBeTruthy()
})

test('the Day states how much of the day is free', () => {
  seed([{ id: 'a', title: 'Essay', day: today, durationMin: 90 }])
  render(<App />)
  const free = weekend ? '2.5h' : '6.5h'
  expect(screen.getByRole('heading', { name: `${weekdayName(today)} · ${free} free` })).toBeTruthy()
  expect(screen.getByText(new RegExp(`0h fixed · 1.5h planned · ${free} free`))).toBeTruthy()
})

test('an overpacked day says so, counting fixed events', () => {
  seed([
    { id: 'f', title: 'Crit', fixed: true, start: `${today}T09:00`, durationMin: 120 },
    { id: 'a', title: 'Model', day: today, durationMin: 600 },
  ])
  render(<App />)
  expect(
    screen.getByRole('heading', { name: `${weekdayName(today)} is overpacked by ${weekend ? '8h' : '4h'}` }),
  ).toBeTruthy()
})

test('ticking a task notes when it was done, and unticking clears it', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00' })

  fireEvent.click(schedule().getByLabelText('Done: Laundry'))
  expect(saved('dagen.tasks.v1')[0].doneAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)

  fireEvent.click(schedule().getByLabelText('Done: Laundry'))
  expect(saved('dagen.tasks.v1')[0].doneAt).toBeNull()
})

test('deleting a task in the pop-up offers Undo, which puts it back', () => {
  render(<App />)
  addTask({ title: 'Laundry', time: '10:00' })

  fireEvent.click(schedule().getByLabelText('Edit Laundry'))
  fireEvent.click(modal().getByRole('button', { name: 'Delete' }))
  expect(screen.queryByText('Laundry')).toBeNull()
  expect(screen.getByText('Deleted Laundry.')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(schedule().getByText('Laundry')).toBeTruthy()
})

// ---- The task form ----

test('the form explains what is missing instead of doing nothing', () => {
  render(<App />)
  const form = openAdd()
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
  expect(form.getByRole('alert').textContent).toBe('Add a title first.')

  change(form, 'Title', 'Read')
  change(form, 'Estimate (h)', '0')
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
  expect(form.getByRole('alert').textContent).toBe('Estimate must be more than 0.')
})

test('the time list is switched off until there is a day', () => {
  render(<App />)
  const form = openAdd()
  fireEvent.click(form.getByRole('button', { name: 'No day yet' }))
  expect(form.getByLabelText('Time (optional)').disabled).toBe(true)
  expect(form.getByRole('button', { name: '+1h' }).disabled).toBe(true)
})

test('a deadline and priority can be set in the form', () => {
  render(<App />)
  addTask({ title: 'Exhibit text', day: '', deadline: tomorrow, priority: true })

  openTab('Week')
  expect(toPlace().getByText('start now')).toBeTruthy()
  expect(within(screen.getByRole('region', { name: 'Priorities this week' })).getByText('Exhibit text')).toBeTruthy()
})

// ---- Unplaced tasks and To place ----

test('a task with no day waits in To place, not on the Day', () => {
  render(<App />)
  addTask({ title: 'Update CV', day: '' })

  expect(screen.queryByRole('list', { name: 'Schedule' })).toBeNull()
  openTab('Week')
  expect(toPlace().getByText('Update CV')).toBeTruthy()
  expect(toPlace().getByText(/Not placed · 1h/)).toBeTruthy()
})

test('an unplaced task survives a reload and can be placed on a day', () => {
  seed([{ id: 'a', title: 'Update CV' }])
  window.history.replaceState(null, '', '/#week')
  render(<App />)

  change(toPlace(), 'Place Update CV on a day', today)

  expect(toPlace().queryByText('Update CV')).toBeNull()
  openTab('Day')
  expect(schedule().getByText('Update CV')).toBeTruthy()
})

test('"Pull in a task" on the Day places a waiting task there', () => {
  seed([{ id: 'a', title: 'Update CV' }])
  render(<App />)
  choose(screen, 'Pull a task into this day', 'Update CV · 1h')
  expect(schedule().getByText('Update CV')).toBeTruthy()
})

test('To place shows when to start, earliest first', () => {
  seed([
    { id: 'later', title: 'Later', due: addDays(today, 20) },
    { id: 'soon', title: 'Soon', due: addDays(today, 1) },
  ])
  window.history.replaceState(null, '', '/#week')
  render(<App />)

  const titles = toPlace().getAllByRole('button', { name: /^Edit / }).map((button) => button.textContent)
  expect(titles).toEqual(['Soon', 'Later'])
  expect(toPlace().getByText('start now')).toBeTruthy()
  expect(toPlace().getByText(`start by ${formatShortDay(addDays(today, 18))}`)).toBeTruthy()
})

test('a task pushed 3 times can be halved', () => {
  seed([{ id: 'a', title: 'Big essay', durationMin: 240, rolled: 3 }])
  window.history.replaceState(null, '', '/#week')
  render(<App />)

  fireEvent.click(toPlace().getByRole('button', { name: 'Halve it' }))
  expect(toPlace().getByText(/Not placed · 2h/)).toBeTruthy()
  expect(toPlace().queryByText(/pushed/)).toBeNull()
})

test('a task pushed 3 times can be dropped, and Undo brings it back', () => {
  seed([{ id: 'a', title: 'Big essay', rolled: 3 }])
  window.history.replaceState(null, '', '/#week')
  render(<App />)

  fireEvent.click(toPlace().getByRole('button', { name: 'Drop' }))
  expect(toPlace().queryByText('Big essay')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(toPlace().getByText('Big essay')).toBeTruthy()
})

// ---- The morning question ----

test('unfinished work from yesterday is offered back, and moves on a yes', () => {
  seed([{ id: 'a', title: 'Write report', day: yesterday }])
  render(<App />)

  expect(screen.getByText(/1 task didn’t happen\. Move them to To place\?/)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Move them' }))

  openTab('Week')
  expect(toPlace().getByText('Write report')).toBeTruthy()
  expect(toPlace().getByText('pushed 1×')).toBeTruthy()
})

test('"Not now" leaves the tasks alone and is not asked again today', () => {
  seed([{ id: 'a', title: 'Write report', day: yesterday }])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
  expect(screen.queryByText(/didn’t happen/)).toBeNull()

  cleanup()
  render(<App />)
  expect(screen.queryByText(/didn’t happen/)).toBeNull()
})

test('fixed, done and recurring tasks are never offered for rollover', () => {
  seed([
    { id: 'f', title: 'Lecture', fixed: true, start: `${yesterday}T10:00` },
    { id: 'd', title: 'Done', day: yesterday, status: 'done' },
    { id: 'c', title: 'Cook', day: yesterday, templateId: 'cook' },
  ])
  render(<App />)
  expect(screen.queryByText(/didn’t happen/)).toBeNull()
})

test('with rollover switched off, nothing is asked', () => {
  seed([{ id: 'a', title: 'Write report', day: yesterday }])
  localStorage.setItem(
    'dagen.settings.v1',
    JSON.stringify({ capacity: { weekday: 8, weekend: 4 }, activeAreaLimit: 5, rolloverEnabled: false }),
  )
  render(<App />)
  expect(screen.queryByText(/didn’t happen/)).toBeNull()
})

// ---- Events: one-off, weekly and time away ----

test('a fixed event needs a start time, and shows with a lock', () => {
  render(<App />)
  const form = openAdd('Event')
  change(form, 'Title', 'Crit')
  change(form, 'Start time', '')
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
  expect(form.getByRole('alert').textContent).toBe('Add a start time.')

  change(form, 'Start time', '13:00')
  fireEvent.click(form.getByRole('button', { name: 'Add' }))

  expect(schedule().getByText('Crit')).toBeTruthy()
  expect(schedule().getByRole('img', { name: 'Fixed' })).toBeTruthy()
  expect(schedule().getByText(/1h · fixed/)).toBeTruthy()
})

test('editing a one-off fixed event opens the Event form', () => {
  render(<App />)
  addEvent({ title: 'Crit', time: '13:00' })

  fireEvent.click(schedule().getByLabelText('Edit Crit'))
  expect(screen.getByRole('dialog', { name: 'Edit event' })).toBeTruthy()
  change(modal(), 'Start time', '15:00')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))

  expect(schedule().getByText('15:00')).toBeTruthy()
})

test('a weekly event comes back on its weekday, and not after Until', () => {
  render(<App />)
  addEvent({ title: 'KTH lecture', time: '10:00', hours: '2', repeats: true, until: addDays(today, 7) })
  expect(schedule().getByText('KTH lecture')).toBeTruthy()

  // Next week, same weekday: there. The week after Until: not.
  fireEvent.click(screen.getByLabelText('Next week'))
  expect(schedule().getByText('KTH lecture')).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Next week'))
  expect(screen.queryByText('KTH lecture')).toBeNull()
})

test('"Delete this one" skips one day of a weekly event; "Delete series" ends it', () => {
  render(<App />)
  addEvent({ title: 'KTH lecture', repeats: true })

  fireEvent.click(schedule().getByLabelText('Edit KTH lecture'))
  fireEvent.click(modal().getByRole('button', { name: 'Delete this one' }))
  expect(screen.queryByText('KTH lecture')).toBeNull()

  // Next week it's back.
  fireEvent.click(screen.getByLabelText('Next week'))
  expect(schedule().getByText('KTH lecture')).toBeTruthy()

  fireEvent.click(schedule().getByLabelText('Edit KTH lecture'))
  fireEvent.click(modal().getByRole('button', { name: 'Delete series' }))
  expect(screen.queryByText('KTH lecture')).toBeNull()
  fireEvent.click(screen.getByLabelText('Next week'))
  expect(screen.queryByText('KTH lecture')).toBeNull()

  // Undo brings the series back.
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(saved('dagen.templates.v1')).toHaveLength(1)
})

test('time away from the Event form leaves the day with no free hours', () => {
  render(<App />)
  addEvent({ title: 'Trip', allDay: true, endDate: addDays(today, 2) })

  expect(screen.getByRole('heading', { name: `${weekdayName(today)} · away` })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Trip: time away, no capacity' })).toBeTruthy()
})

test('time away can be edited and deleted from its banner, with Undo', () => {
  localStorage.setItem('dagen.away.v1', JSON.stringify([{ id: 'w', title: 'Winter trip', startDay: today, endDay: tomorrow }]))
  render(<App />)

  fireEvent.click(screen.getByRole('button', { name: 'Winter trip: time away, no capacity' }))
  change(modal(), 'Title', 'Home for Christmas')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))
  expect(screen.getByRole('button', { name: 'Home for Christmas: time away, no capacity' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Home for Christmas: time away, no capacity' }))
  fireEvent.click(modal().getByRole('button', { name: 'Delete' }))
  expect(screen.queryByText(/time away/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(screen.getByRole('button', { name: 'Home for Christmas: time away, no capacity' })).toBeTruthy()
})

// ---- Plain repeating chores from before still work ----

function seedChore(rule) {
  localStorage.setItem(
    'dagen.templates.v1',
    JSON.stringify([{ id: 'cook', title: 'Cook dinner', categoryId: 'meals', repeat: 'daily', weekday: 0, time: '18:00', durationMin: 60, ...rule }]),
  )
}

test('an old daily chore appears today and on the days you visit, never twice', () => {
  seedChore({})
  render(<App />)
  expect(schedule().getAllByText('Cook dinner')).toHaveLength(1)

  showDay(tomorrow)
  expect(schedule().getAllByText('Cook dinner')).toHaveLength(1)

  cleanup()
  render(<App />)
  expect(schedule().getAllByText('Cook dinner')).toHaveLength(1)
})

test('deleting a chore clears it for that day only, and Undo brings it back', () => {
  seedChore({})
  render(<App />)

  fireEvent.click(schedule().getByLabelText('Edit Cook dinner'))
  fireEvent.click(modal().getByRole('button', { name: 'Delete this day only' }))
  expect(screen.queryByText('Cook dinner')).toBeNull()

  showDay(tomorrow)
  expect(schedule().getByText('Cook dinner')).toBeTruthy()

  showDay(today)
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(schedule().getByText('Cook dinner')).toBeTruthy()
  expect(saved('dagen.skipped.v1')).toEqual([])
})

test('a chore can be stopped in Areas and settings, keeping the copies already made', () => {
  seedChore({})
  render(<App />)
  openTab('Areas and settings')

  fireEvent.click(screen.getByLabelText('Delete the Cook dinner chore'))
  openTab('Day')
  expect(schedule().getByText('Cook dinner')).toBeTruthy()
  showDay(tomorrow)
  expect(screen.queryByText('Cook dinner')).toBeNull()
})

// ---- Areas ----

test('an Area can be added in Areas and settings, and is remembered', () => {
  render(<App />)
  addArea({ name: 'Räckvidd (NAVET)', category: 'projects', hours: 20 })

  const table = within(screen.getByRole('region', { name: 'Areas' }))
  const row = table.getByText('Räckvidd (NAVET)').closest('tr')
  expect(within(row).getByText('Making')).toBeTruthy()
  expect(within(row).getByText('Active')).toBeTruthy()
  expect(within(row).getByText('20h')).toBeTruthy()
  expect(within(row).getByText('never')).toBeTruthy()

  cleanup()
  render(<App />)
  expect(within(screen.getByRole('region', { name: 'Areas' })).getByText('Räckvidd (NAVET)')).toBeTruthy()
})

test('an Area needs a name, and the budget cannot be negative', () => {
  render(<App />)
  openTab('Areas and settings')
  fireEvent.click(screen.getByRole('button', { name: '+ Area' }))

  fireEvent.click(modal().getByRole('button', { name: 'Add' }))
  expect(modal().getByRole('alert').textContent).toBe('Give the Area a name.')

  change(modal(), 'Name', 'Swedish')
  change(modal(), 'Hours per month', '-3')
  fireEvent.click(modal().getByRole('button', { name: 'Add' }))
  expect(modal().getByRole('alert').textContent).toBe('Hours per month must be 0 or more.')
})

test('an Area can be edited, its life area included', () => {
  render(<App />)
  addArea({ name: 'Swedish', category: 'learning' })

  fireEvent.click(screen.getByLabelText('Edit Swedish'))
  change(modal(), 'Name', 'Swedish B1')
  change(modal(), 'Status', 'maintain')
  change(modal(), 'Life area', 'career')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))

  const row = screen.getByText('Swedish B1').closest('tr')
  expect(within(row).getByText('Maintain')).toBeTruthy()
  expect(within(row).getByText('Career')).toBeTruthy()
})

test('an unused Area is deleted straight away, with Undo', () => {
  render(<App />)
  addArea({ name: 'Gesture bloom' })

  fireEvent.click(screen.getByLabelText('Edit Gesture bloom'))
  fireEvent.click(modal().getByRole('button', { name: 'Delete' }))
  expect(screen.queryByText('Gesture bloom')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(screen.getByText('Gesture bloom')).toBeTruthy()
})

test('picking an Area in the task form sets the category, and the row shows the Area', () => {
  seedAreas([{ id: 'a_rk', name: 'Räckvidd', categoryId: 'projects' }])
  render(<App />)
  addTask({ title: 'Touch screen test', time: '10:00', area: 'Räckvidd' })

  expect(schedule().getByText(/Räckvidd · 1h/)).toBeTruthy()
  expect(saved('dagen.tasks.v1')[0]).toMatchObject({ areaId: 'a_rk', categoryId: 'projects' })
})

test('deleting an Area with tasks asks twice, then archives it and keeps the name', () => {
  seedAreas([{ id: 'a_rk', name: 'Räckvidd' }])
  seed([{ id: 't', title: 'Touch screen test', areaId: 'a_rk', start: `${today}T10:00` }])
  render(<App />)
  openTab('Areas and settings')

  fireEvent.click(screen.getByLabelText('Edit Räckvidd'))
  fireEvent.click(modal().getByRole('button', { name: 'Delete' }))
  expect(modal().getByRole('alert').textContent).toMatch(/Press Delete again to archive it/)
  fireEvent.click(modal().getByRole('button', { name: 'Delete' }))

  const row = screen.getByText('Räckvidd').closest('tr')
  expect(within(row).getByText('Archived')).toBeTruthy()
  fireEvent.click(within(row).getByRole('button', { name: 'Restore Räckvidd' }))
  expect(within(screen.getByText('Räckvidd').closest('tr')).getByText('Active')).toBeTruthy()

  openTab('Day')
  expect(schedule().getByText(/Räckvidd/)).toBeTruthy()
})

test('settings are saved', () => {
  render(<App />)
  openTab('Areas and settings')
  change(screen, 'Free hours, weekdays', '6.5')
  change(screen, 'Active Area limit', '4')

  cleanup()
  render(<App />)
  openTab('Areas and settings')
  expect(screen.getByLabelText('Free hours, weekdays').value).toBe('6.5')
  expect(screen.getByLabelText('Active Area limit').value).toBe('4')
})

test('more active Areas than the limit is a warning, not a block', () => {
  seedAreas(['A1', 'A2', 'A3', 'A4', 'A5', 'A6'].map((name) => ({ id: name, name: name })))
  render(<App />)
  openTab('Areas and settings')
  expect(screen.getByText(/6 active Areas, more than your limit of 5/)).toBeTruthy()
})

// ---- Week ----

test('the Week states its slack and shows each day\'s blocks, fixed ones marked', () => {
  seed([
    { id: 'f', title: 'Crit', fixed: true, start: `${today}T13:00` },
    { id: 'a', title: 'Read', day: today },
  ])
  render(<App />)
  openTab('Week')

  expect(screen.getByRole('heading', { name: new RegExp(`^Week ${isoWeek(today)} has`) })).toBeTruthy()
  const column = within(screen.getByRole('region', { name: formatShortDay(today) }))
  expect(column.getByText('Crit')).toBeTruthy()
  expect(column.getByRole('img', { name: 'Fixed' })).toBeTruthy()
  expect(column.getByText(/Any time · 1h/)).toBeTruthy()
})

test('an overpacked day names itself in the Week headline', () => {
  seed([{ id: 'a', title: 'Model', day: today, durationMin: 720 }])
  render(<App />)
  openTab('Week')
  expect(screen.getByRole('heading', { name: `${weekdayName(today)} is overpacked` })).toBeTruthy()
})

test('a block opens its pop-up from the Week', () => {
  seed([{ id: 'a', title: 'Read', day: today }])
  render(<App />)
  openTab('Week')

  fireEvent.click(screen.getByLabelText('Edit Read'))
  change(modal(), 'Title', 'Read chapter 3')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))
  expect(screen.getByText('Read chapter 3')).toBeTruthy()
})

test('the Week moves a week at a time, and Today comes back', () => {
  render(<App />)
  openTab('Week')
  fireEvent.click(screen.getByLabelText('Next week'))
  expect(screen.getByRole('heading', { name: new RegExp(`^Week ${isoWeek(addDays(today, 7))} has`) })).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Go to this week'))
  expect(screen.getByRole('heading', { name: new RegExp(`^Week ${isoWeek(today)} has`) })).toBeTruthy()
})

test('priorities this week are listed', () => {
  seed([
    { id: 'p', title: 'Portfolio draft', priority: true, day: today },
    { id: 'n', title: 'Not a priority', day: today },
  ])
  render(<App />)
  openTab('Week')
  const priorities = within(screen.getByRole('region', { name: 'Priorities this week' }))
  expect(priorities.getByText('Portfolio draft')).toBeTruthy()
  expect(priorities.queryByText('Not a priority')).toBeNull()
})

test('a day\'s name in the Week opens it on the Day', () => {
  render(<App />)
  openTab('Week')
  fireEvent.click(screen.getByLabelText(`Open ${formatShortDay(today)}`))
  expect(window.location.hash).toBe('#day')
})

// ---- The timer ----

test('with nothing tracked yet, the Now bar offers Log time', () => {
  render(<App />)
  expect(nowBar().getByText('Nothing running')).toBeTruthy()
  expect(nowBar().getByText('00:00:00')).toBeTruthy()
  fireEvent.click(nowBar().getByRole('button', { name: 'Log time' }))
  expect(screen.getByRole('dialog', { name: 'Log time' })).toBeTruthy()
})

test('Start on a block runs its timer, and the row says running', () => {
  seed([{ id: 'a', title: 'Essay', start: `${today}T10:00`, categoryId: 'learning' }])
  render(<App />)

  fireEvent.click(schedule().getByLabelText('Start Essay'))
  expect(nowBar().getByText('Essay')).toBeTruthy()
  expect(nowBar().getByLabelText('Time so far').textContent).toMatch(/^\d\d:\d\d:\d\d$/)
  expect(schedule().getByText('running')).toBeTruthy()
})

test('a running timer survives a reload', () => {
  seedTimer(5)
  render(<App />)
  cleanup()
  render(<App />)
  expect(nowBar().getByText('Reading')).toBeTruthy()
  expect(nowBar().getByLabelText('Time so far').textContent).toMatch(/^00:0[45]:\d\d$/)
})

test('stopping saves exactly one entry, shown in the day\'s time log', () => {
  seedTimer(30)
  render(<App />)
  fireEvent.click(nowBar().getByRole('button', { name: 'Stop' }))

  expect(saved('dagen.entries.v1')).toHaveLength(1)
  expect(saved('dagen.entries.v1')[0]).toMatchObject({ label: 'Reading', source: 'timer', categoryId: 'learning' })

  // An entry belongs to the day it started on: just after midnight, that's yesterday.
  const startDay = saved('dagen.entries.v1')[0].start.slice(0, 10)
  if (startDay !== today) showDay(startDay)
  expect(timeLog().getByText('Reading')).toBeTruthy()
  expect(timeLog().getByText(/30m · timer/)).toBeTruthy()
})

test('a new start stops the old timer and saves it', () => {
  seedTimer(20)
  seed([{ id: 'a', title: 'Essay', start: `${today}T10:00`, categoryId: 'learning' }])
  render(<App />)

  fireEvent.click(schedule().getByLabelText('Start Essay'))
  expect(nowBar().getByText('Essay')).toBeTruthy()
  expect(saved('dagen.entries.v1')).toHaveLength(1)
})

test('under a minute is thrown away, and the app says so', () => {
  seed([{ id: 'a', title: 'Essay', start: `${today}T10:00` }])
  render(<App />)
  fireEvent.click(schedule().getByLabelText('Start Essay'))
  fireEvent.click(nowBar().getByRole('button', { name: 'Stop' }))

  expect(screen.getByText('Under a minute, so it wasn’t saved.')).toBeTruthy()
  expect(saved('dagen.entries.v1')).toEqual([])
})

test('Resume restarts what was tracked most recently', () => {
  seedTimer(15)
  render(<App />)
  fireEvent.click(nowBar().getByRole('button', { name: 'Stop' }))
  fireEvent.click(nowBar().getByRole('button', { name: 'Resume Reading' }))
  expect(nowBar().getByRole('button', { name: 'Stop' })).toBeTruthy()
})

test('a past block with nothing logged offers Log as planned, once', () => {
  seed([{ id: 'a', title: 'Lab report', start: `${yesterday}T10:00`, durationMin: 90 }])
  localStorage.setItem('dagen.rolloverAsked.v1', today)
  render(<App />)
  showDay(yesterday)

  fireEvent.click(schedule().getByRole('button', { name: 'Log as planned' }))
  expect(schedule().queryByRole('button', { name: 'Log as planned' })).toBeNull()
  expect(timeLog().getByText(/10:00–11:30 · 1h 30m · as planned/)).toBeTruthy()
})

test('time can be logged by hand, and must end after it starts', () => {
  render(<App />)
  fireEvent.click(timeLog().getByRole('button', { name: 'Log time' }))
  const form = modal()
  change(form, 'What did you work on?', 'Sketching')
  change(form, 'From', '14:00')
  change(form, 'To', '14:00')
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
  expect(form.getByRole('alert').textContent).toBe('The end must be after the start.')

  change(form, 'To', '15:15')
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
  expect(timeLog().getByText(/14:00–15:15 · 1h 15m · by hand/)).toBeTruthy()
})

test('an entry can be edited, and deleted with Undo', () => {
  seedEntries([{ label: 'Reading', categoryId: 'learning', start: `${today}T09:00`, end: `${today}T10:00` }])
  render(<App />)

  fireEvent.click(timeLog().getByLabelText('Edit time: Reading'))
  change(modal(), 'To', '10:30')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))
  expect(timeLog().getByText(/09:00–10:30 · 1h 30m · timer/)).toBeTruthy()

  fireEvent.click(timeLog().getByLabelText('Edit time: Reading'))
  fireEvent.click(modal().getByRole('button', { name: 'Delete' }))
  expect(timeLog().queryByText('Reading')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(timeLog().getByText('Reading')).toBeTruthy()
})

// ---- Month ----

test('the Month states how much of the month is free', () => {
  window.history.replaceState(null, '', '/#month')
  render(<App />)
  expect(screen.getByRole('heading', { name: /^\w+ has \d+h free$/ })).toBeTruthy()
  expect(screen.getByText(/0h planned · 0 deadlines · 0h tracked/)).toBeTruthy()
})

test('a deadline shows on its day in the calendar, and tapping opens the day', () => {
  const due = addDays(today, 3)
  seed([{ id: 'a', title: 'Essay', due: due }])
  window.history.replaceState(null, '', '/#month')
  render(<App />)
  if (due.slice(0, 7) !== today.slice(0, 7)) fireEvent.click(screen.getByLabelText('Next month'))

  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${formatShortDay(due)}, Due: Essay`) }))
  expect(window.location.hash).toBe('#day')
  const longDate = new Date(`${due}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  expect(screen.getByText(new RegExp(longDate))).toBeTruthy()
})

test('weekly events are not written into the month\'s cells', () => {
  render(<App />)
  addEvent({ title: 'KTH lecture', repeats: true })
  openTab('Month')
  expect(screen.queryByText('KTH lecture')).toBeNull()
  expect(screen.getByText(/Weekly events are left out of the days/)).toBeTruthy()
})

test('budgets move an hour at a time and say whether they fit', () => {
  seedAreas([
    { id: 'a_rk', name: 'Räckvidd', monthlyBudgetHours: 20 },
    { id: 'a_gb', name: 'Gesture bloom', status: 'paused', monthlyBudgetHours: 10 },
  ])
  window.history.replaceState(null, '', '/#month')
  render(<App />)
  const budgets = within(screen.getByRole('region', { name: 'Monthly budgets' }))

  expect(budgets.queryByText('Gesture bloom')).toBeNull()
  expect(budgets.getByText(/h unbudgeted\. Keep some slack\./)).toBeTruthy()
  fireEvent.click(budgets.getByLabelText('More time for Räckvidd'))
  expect(budgets.getByText('21h')).toBeTruthy()
  expect(saved('dagen.areas.v1')[0].monthlyBudgetHours).toBe(21)
})

test('budgets bigger than the month say by how much', () => {
  seedAreas([{ id: 'a_big', name: 'Everything', monthlyBudgetHours: 400 }])
  window.history.replaceState(null, '', '/#month')
  render(<App />)
  expect(
    within(screen.getByRole('region', { name: 'Monthly budgets' })).getByText(/^Over by \d+h\. Lower a budget or pause an Area\.$/),
  ).toBeTruthy()
})

// ---- Quarter ----

test('the Quarter counts active Areas and warns above the limit', () => {
  seedAreas([{ id: 'a1', name: 'One' }, { id: 'a2', name: 'Two' }, { id: 'a3', name: 'Three', status: 'maintain' }])
  localStorage.setItem(
    'dagen.settings.v1',
    JSON.stringify({ capacity: { weekday: 8, weekend: 4 }, activeAreaLimit: 1, rolloverEnabled: true }),
  )
  window.history.replaceState(null, '', '/#quarter')
  render(<App />)
  expect(screen.getByRole('heading', { name: '2 active Areas this quarter, more than 1' })).toBeTruthy()
})

test('tapping an Area in triage moves it to the next column, and it is saved', () => {
  seedAreas([{ id: 'a1', name: 'Swedish' }])
  window.history.replaceState(null, '', '/#quarter')
  render(<App />)

  fireEvent.click(screen.getByRole('button', { name: 'Swedish, Active. Move to Maintain' }))
  expect(within(screen.getByRole('group', { name: 'Maintain' })).getByText('Swedish')).toBeTruthy()
  expect(saved('dagen.areas.v1')[0].status).toBe('maintain')
})

test('the timeline shows the quarter\'s fixed dates and deadlines on one line', () => {
  const due = addDays(today, 3)
  seed([
    { id: 't', title: 'Exhibit text', due: due },
    { id: 'f', title: 'Final crit', fixed: true, start: `${today}T13:00` },
  ])
  window.history.replaceState(null, '', '/#quarter')
  render(<App />)
  const timeline = () => within(screen.getByRole('region', { name: 'Fixed dates and deadlines' }))
  expect(timeline().getByRole('img', { name: `Final crit, ${formatShortDay(today)}` })).toBeTruthy()
  // A deadline in next quarter only shows after moving there.
  if (timeline().queryByRole('img', { name: /Due: Exhibit text/ }) === null) {
    fireEvent.click(screen.getByLabelText('Next quarter'))
  }
  expect(timeline().getByRole('img', { name: `Due: Exhibit text, ${formatShortDay(due)}` })).toBeTruthy()
})

test('an outcome is written in the Area pop-up and shown for active Areas', () => {
  seedAreas([{ id: 'a_rk', name: 'Räckvidd', monthlyBudgetHours: 20 }])
  window.history.replaceState(null, '', '/#quarter')
  render(<App />)
  const outcomes = () => within(screen.getByRole('region', { name: 'Outcomes' }))
  expect(outcomes().getByText('No outcome yet. What would make this quarter a win?')).toBeTruthy()
  expect(outcomes().getByText('0h / 60h')).toBeTruthy()

  fireEvent.click(outcomes().getByLabelText('Edit Räckvidd'))
  change(modal(), 'Quarter outcome (for active Areas)', 'Exhibit running at NAVET')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))
  expect(outcomes().getByText('Exhibit running at NAVET')).toBeTruthy()
})

// ---- Insights ----

test('with nothing tracked, Insights says so and shows dashes, never NaN', () => {
  window.history.replaceState(null, '', '/#insights')
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Nothing tracked this week yet' })).toBeTruthy()
  expect(within(screen.getByRole('group', { name: 'Estimates vs reality' })).getByText('—')).toBeTruthy()
  expect(screen.queryByText(/NaN/)).toBeNull()
})

test('Insights splits the week by life area', () => {
  seedEntries([
    { label: 'Exhibit', categoryId: 'projects', start: `${today}T00:00`, end: `${today}T03:00` },
    { label: 'Lecture notes', categoryId: 'classes', start: `${today}T03:00`, end: `${today}T04:00` },
  ])
  window.history.replaceState(null, '', '/#insights')
  render(<App />)

  // No Areas: projects counts as Making, classes as Study.
  expect(screen.getByRole('heading', { name: 'This week went to Making and Study' })).toBeTruthy()
  const split = within(screen.getByRole('region', { name: 'By life area' }))
  expect(split.getByText('3h · 75%')).toBeTruthy()
  expect(split.getByText('1h · 25%')).toBeTruthy()
})

test('the most-behind and paused-but-used tiles name their Areas', () => {
  seedAreas([
    { id: 'a_rk', name: 'Räckvidd', monthlyBudgetHours: 30 },
    { id: 'a_gb', name: 'Gesture bloom', status: 'paused' },
  ])
  seedEntries([{ label: 'Bloom', areaId: 'a_gb', start: `${today}T00:00`, end: `${today}T00:30` }])
  window.history.replaceState(null, '', '/#insights')
  render(<App />)

  expect(within(screen.getByRole('group', { name: 'Most behind plan' })).getByText(/Räckvidd/)).toBeTruthy()
  expect(within(screen.getByRole('group', { name: 'Paused but still used' })).getByText('Gesture bloom')).toBeTruthy()
})

test('the period switch moves to the month and the calendar quarter', () => {
  window.history.replaceState(null, '', '/#insights')
  render(<App />)
  fireEvent.click(within(screen.getByRole('group', { name: 'Period' })).getByRole('button', { name: 'Month' }))
  expect(screen.getByRole('heading', { name: /^Nothing tracked in \w+ yet$/ })).toBeTruthy()
  fireEvent.click(within(screen.getByRole('group', { name: 'Period' })).getByRole('button', { name: 'Quarter' }))
  expect(screen.getByRole('heading', { name: /^Nothing tracked in (Jan – Mar|Apr – Jun|Jul – Sep|Oct – Dec) yet$/ })).toBeTruthy()
})

test('Areas touched per day shows the last 14 days', () => {
  seedAreas([{ id: 'a1', name: 'One' }, { id: 'a2', name: 'Two' }])
  seedEntries([
    { label: 'x', areaId: 'a1', start: `${today}T00:00`, end: `${today}T00:10` },
    { label: 'y', areaId: 'a2', start: `${today}T00:10`, end: `${today}T00:20` },
  ])
  window.history.replaceState(null, '', '/#insights')
  render(<App />)
  const switching = within(screen.getByRole('region', { name: 'Areas touched per day' }))
  expect(switching.getAllByRole('listitem')).toHaveLength(14)
  expect(switching.getByLabelText(`${formatShortDay(today)}: 2 Areas`)).toBeTruthy()
})

// ---- Your data ----

test('Import JSON checks the text, replaces everything, and can be undone', () => {
  seed([{ id: 'old', title: 'Old task', day: today }])
  render(<App />)
  openTab('Areas and settings')
  const data = within(screen.getByRole('region', { name: 'Your data' }))

  change(data, 'Paste an export', '{"hello": 1}')
  fireEvent.click(data.getByRole('button', { name: 'Import JSON' }))
  expect(data.getByRole('alert').textContent).toBe('This doesn’t look like a Dagen export.')

  const exported = JSON.stringify({ app: 'dagen', version: 3, planner: { tasks: [{ id: 'new', title: 'Imported task', day: today, start: null }], areas: [] } })
  change(data, 'Paste an export', exported)
  fireEvent.click(data.getByRole('button', { name: 'Import JSON' }))
  expect(screen.getByText('Imported 1 task, 0 Areas, 0 time entries.')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  openTab('Day')
  expect(schedule().getByText('Old task')).toBeTruthy()
})

test('Copy as JSON falls back to a text box when the clipboard is off limits', async () => {
  seed([{ id: 'a', title: 'Laundry', day: today }])
  render(<App />)
  openTab('Areas and settings')
  const data = within(screen.getByRole('region', { name: 'Your data' }))
  fireEvent.click(data.getByRole('button', { name: 'Copy as JSON' }))

  const box = await data.findByLabelText('Your planner as JSON')
  expect(JSON.parse(box.value)).toMatchObject({ app: 'dagen', planner: { tasks: [{ title: 'Laundry' }] } })
})

test('Start empty asks twice, clears everything, and can be undone', () => {
  seed([{ id: 'a', title: 'Laundry', day: today }])
  render(<App />)
  openTab('Areas and settings')
  fireEvent.click(screen.getByRole('button', { name: 'Start empty' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tap again to clear everything' }))
  expect(saved('dagen.tasks.v1')).toEqual([])

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(saved('dagen.tasks.v1')).toHaveLength(1)
})

// ---- All tasks ----

test('All tasks lists every open task, with a day or without, and leaves out fixed events', () => {
  seed([
    { id: 't1', title: 'Write the essay' },
    { id: 't2', title: 'Read chapter 3', day: today },
    { id: 't3', title: 'Old one', status: 'done' },
    { id: 't4', title: 'Dentist', fixed: true, start: `${today}T09:00` },
  ])
  render(<App />)
  openTab('All tasks')
  expect(window.location.hash).toBe('#tasks')

  const view = within(screen.getByRole('region', { name: 'All tasks' }))
  expect(view.getByRole('heading', { name: '2 open tasks, 1 with no day yet' })).toBeTruthy()
  const list = within(view.getByRole('region', { name: 'Task list' }))
  expect(list.getByRole('button', { name: 'Edit Write the essay' })).toBeTruthy()
  expect(list.getByRole('button', { name: 'Edit Read chapter 3' })).toBeTruthy()
  expect(list.queryByRole('button', { name: 'Edit Old one' })).toBeNull()
  expect(list.queryByRole('button', { name: 'Edit Dentist' })).toBeNull()
  expect(list.getByText('No day')).toBeTruthy()
})

test('All tasks filters by No day, Done, Area and words in the title', () => {
  seedAreas([{ id: 'a1', name: 'Thesis' }])
  seed([
    { id: 't1', title: 'Write the essay', areaId: 'a1' },
    { id: 't2', title: 'Read chapter 3', day: today },
    { id: 't3', title: 'Old one', status: 'done' },
  ])
  render(<App />)
  openTab('All tasks')
  const view = within(screen.getByRole('region', { name: 'All tasks' }))
  const list = () => within(view.getByRole('region', { name: 'Task list' }))

  fireEvent.click(view.getByRole('button', { name: 'No day · 1' }))
  expect(list().queryByRole('button', { name: 'Edit Read chapter 3' })).toBeNull()
  expect(list().getByRole('button', { name: 'Edit Write the essay' })).toBeTruthy()

  fireEvent.click(view.getByRole('button', { name: 'Done · 1' }))
  expect(list().getByRole('button', { name: 'Edit Old one' })).toBeTruthy()

  fireEvent.click(view.getByRole('button', { name: 'All · 3' }))
  choose(view, 'Area', 'Thesis')
  expect(list().getAllByRole('button', { name: /^Edit / })).toHaveLength(1)

  choose(view, 'Area', 'Every Area')
  change(view, 'Search', 'chapter')
  expect(list().getAllByRole('button', { name: /^Edit / }).map((button) => button.textContent)).toEqual(['Read chapter 3'])

  change(view, 'Search', 'nothing like this')
  expect(view.getByText('No tasks match these filters.')).toBeTruthy()
})

test('All tasks: ticking marks a task done, and a click opens it in the pop-up to give it a day', () => {
  seed([{ id: 't1', title: 'Write the essay' }])
  render(<App />)
  openTab('All tasks')

  // A ticked task leaves the Open list, and is under Done.
  fireEvent.click(screen.getByRole('checkbox', { name: 'Done: Write the essay' }))
  expect(saved('dagen.tasks.v1')[0].status).toBe('done')
  expect(screen.queryByRole('checkbox', { name: 'Done: Write the essay' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Done · 1' }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'Done: Write the essay' }))
  fireEvent.click(screen.getByRole('button', { name: 'Open · 1' }))

  fireEvent.click(screen.getByRole('button', { name: 'Edit Write the essay' }))
  const form = modal()
  change(form, 'Planned for (optional)', today)
  fireEvent.click(form.getByRole('button', { name: 'Save' }))
  expect(saved('dagen.tasks.v1')[0].day).toBe(today)
  expect(screen.getByRole('heading', { name: '1 open task, all with a day' })).toBeTruthy()
})
