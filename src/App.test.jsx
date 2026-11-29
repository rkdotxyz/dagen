/*
  App.test.jsx — tests for the app as a person would use it.

  Rewritten for the Horizon layout (on purpose): the screens live in a
  rail, every add and edit happens in one pop-up, and the Day screen is a
  time-ordered schedule instead of category sections.

  Changed again for the Areas rework (on purpose): Task and Event are one
  form (Fixed, Repeats), time away is added in settings, Areas have
  sub-areas, a colour, a calendar and a prefix instead of a category and a
  life area, and the time-tracking tests went with time tracking.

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
        parentId: null,
        colorId: '9',
        calendarId: null,
        prefix: '',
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

const saved = (key) => JSON.parse(localStorage.getItem(key) ?? '[]')

function openTab(name) {
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Views' })).getByRole('button', { name: name }))
}

function modal() {
  return within(screen.getByRole('dialog'))
}

// The Day screen's schedule (it isn't there when the day is empty).
function schedule() {
  return within(screen.getByRole('list', { name: 'Schedule' }))
}

// The Areas card in Areas and settings (the rail's legend names them too).
function areasCard() {
  return within(screen.getByRole('region', { name: 'Areas' }))
}

function toPlace() {
  return within(screen.getByRole('region', { name: 'To place' }))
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
  fireEvent.click(screen.getByRole('button', { name: 'Add a task' }))
  if (kind !== 'Task') fireEvent.click(modal().getByRole('button', { name: kind }))
  return modal()
}

// Fills the one Task form. day '' leaves it unplaced.
function fillTask(form, { title, day, time, hours, area, deadline, priority, fixed, repeats, until }) {
  if (title !== undefined) change(form, 'Title', title)
  if (area) choose(form, 'Area', area)
  if (hours !== undefined) change(form, 'Duration (h)', String(hours))
  if (day !== undefined) change(form, 'Day', day)
  if (time) change(form, 'Time', time)
  if (fixed) fireEvent.click(form.getByLabelText(/^Fixed/))
  if (repeats) change(form, 'Repeats', repeats)
  if (until) change(form, 'Until (optional)', until)
  if (deadline) change(form, 'Deadline (optional)', deadline)
  if (priority) fireEvent.click(form.getByLabelText('Priority'))
}

// Adds a task through the pop-up.
function addTask({ day = today, ...details }) {
  const form = openAdd()
  fillTask(form, { day: day, ...details })
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
}

// Adds something fixed (a lecture, the dentist): the Task form with Fixed
// on, and Repeats for a weekly one.
function addEvent({ title, date = today, time = '10:00', hours = '1', repeats, until }) {
  addTask({ title: title, day: date, time: time, hours: hours, fixed: true, repeats: repeats ? 'weekly' : undefined, until: until })
}

// Adds time away in Areas and settings, then goes back to the Day.
function addAway({ title, first, last }) {
  openTab('Areas and settings')
  fireEvent.click(screen.getByRole('button', { name: '+ Time away' }))
  const form = modal()
  change(form, 'Name', title)
  change(form, 'First day', first)
  change(form, 'Last day', last)
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
  openTab('Day')
}

function addArea({ name, parent, status, hours, prefix }) {
  openTab('Areas and settings')
  fireEvent.click(screen.getByRole('button', { name: '+ Area' }))
  const form = modal()
  change(form, 'Name', name)
  if (parent) choose(form, 'Sits under', parent)
  if (status) change(form, 'Status', status)
  if (hours !== undefined) change(form, 'Hours per month', String(hours))
  if (prefix) change(form, 'Title prefix in Google Calendar', prefix)
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
}

// ---- The shell ----

test('the rail has two groups: Day, Week and Month, then All tasks, Insights and settings', () => {
  render(<App />)
  const nav = within(screen.getByRole('navigation', { name: 'Views' }))
  const names = (group) => within(nav.getByRole('group', { name: group })).getAllByRole('button').map((tab) => tab.getAttribute('aria-label'))
  expect(names('Calendar')).toEqual(['Day', 'Week', 'Month'])
  expect(names('More')).toEqual(['All tasks', 'Insights', 'Areas and settings'])

  openTab('Week')
  expect(window.location.hash).toBe('#week')
  expect(screen.getByRole('region', { name: 'Week' })).toBeTruthy()
  expect(nav.getByRole('button', { name: 'Week' }).getAttribute('aria-current')).toBe('page')
})

test('with no screen in the address, Dagen opens on the Day', () => {
  window.history.replaceState(null, '', '/')
  render(<App />)
  expect(screen.getByRole('region', { name: 'Day' })).toBeTruthy()
})

test('an old Quarter link opens the Month, which holds the quarter now', () => {
  window.history.replaceState(null, '', '/#quarter')
  render(<App />)
  expect(screen.getByRole('region', { name: 'Month' })).toBeTruthy()
  expect(screen.getByRole('region', { name: 'This quarter' })).toBeTruthy()
})

test('without an account set up, the rail says the planner is saved on this device only', () => {
  render(<App />)
  expect(screen.getAllByText('Saved on this device only.').length).toBeGreaterThan(0)
})

test('the app reopens on the screen in the address', () => {
  window.history.replaceState(null, '', '/#month')
  render(<App />)
  expect(screen.getByRole('region', { name: 'Month' })).toBeTruthy()
})

test('+ Add and the N key open one pop-up with Task and Area', () => {
  render(<App />)
  fireEvent.keyDown(window, { key: 'n' })
  expect(screen.getByRole('dialog', { name: 'New task' })).toBeTruthy()
  // Task and Event are one form now: no Event or Log time tab.
  expect(modal().queryByRole('button', { name: 'Event' })).toBeNull()
  expect(modal().queryByRole('button', { name: 'Log time' })).toBeNull()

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
  expect(form.getByLabelText('Day').value).toBe(tomorrow)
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
  change(form, 'Day', today)
  change(form, 'Time', '18:00')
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
  change(form, 'Day', today)
  change(form, 'Time', '10:30')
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
  change(modal(), 'Time', '14:00')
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
  change(form, 'Duration (h)', '0')
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
  expect(form.getByRole('alert').textContent).toBe('Duration must be more than 0.')
})

test('the time list is switched off until there is a day', () => {
  render(<App />)
  const form = openAdd()
  fireEvent.click(form.getByRole('button', { name: 'No day yet' }))
  expect(form.getByLabelText('Time').disabled).toBe(true)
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

// ---- Fixed and repeating: the same form as a task ----

test('a fixed task needs a day and a time, and shows with a lock', () => {
  render(<App />)
  const form = openAdd()
  change(form, 'Title', 'Crit')
  fireEvent.click(form.getByLabelText(/^Fixed/))
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
  expect(form.getByRole('alert').textContent).toBe('A fixed task needs a time.')

  change(form, 'Time', '13:00')
  fireEvent.click(form.getByRole('button', { name: 'Add' }))

  expect(schedule().getByText('Crit')).toBeTruthy()
  expect(schedule().getByRole('img', { name: 'Fixed' })).toBeTruthy()
  expect(schedule().getByText(/1h · fixed/)).toBeTruthy()
})

test('a fixed task opens in the same form, with Fixed on', () => {
  render(<App />)
  addEvent({ title: 'Crit', time: '13:00' })

  fireEvent.click(schedule().getByLabelText('Edit Crit'))
  expect(screen.getByRole('dialog', { name: 'Edit task' })).toBeTruthy()
  expect(modal().getByLabelText(/^Fixed/).getAttribute('aria-checked')).toBe('true')
  change(modal(), 'Time', '15:00')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))

  expect(schedule().getByText('15:00')).toBeTruthy()
})

test('a task can be made fixed, and back again', () => {
  render(<App />)
  addTask({ title: 'Gym', time: '18:00' })
  fireEvent.click(schedule().getByLabelText('Edit Gym'))
  fireEvent.click(modal().getByLabelText(/^Fixed/))
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))
  expect(saved('dagen.tasks.v1')[0].fixed).toBe(true)
  expect(schedule().getByRole('img', { name: 'Fixed' })).toBeTruthy()
})

test('a weekly fixed task comes back on its weekday, and not after Until', () => {
  render(<App />)
  addEvent({ title: 'KTH lecture', time: '10:00', hours: '2', repeats: true, until: addDays(today, 7) })
  expect(schedule().getByText('KTH lecture')).toBeTruthy()

  // Next week, same weekday: there. The week after Until: not.
  fireEvent.click(screen.getByLabelText('Next week'))
  expect(schedule().getByText('KTH lecture')).toBeTruthy()
  fireEvent.click(screen.getByLabelText('Next week'))
  expect(screen.queryByText('KTH lecture')).toBeNull()
})

test('a repeating task needs a time', () => {
  render(<App />)
  const form = openAdd()
  change(form, 'Title', 'Stretch')
  change(form, 'Repeats', 'daily')
  fireEvent.click(form.getByRole('button', { name: 'Add' }))
  expect(form.getByRole('alert').textContent).toBe('Add a start time.')
})

test('"Delete this one" skips one day of a weekly fixed task; "Delete series" ends it', () => {
  render(<App />)
  addEvent({ title: 'KTH lecture', repeats: true })

  fireEvent.click(schedule().getByLabelText('Edit KTH lecture'))
  expect(screen.getByRole('dialog', { name: 'Edit repeating task' })).toBeTruthy()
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

// ---- Time away (in Areas and settings) ----

test('time away leaves the day with no free hours', () => {
  render(<App />)
  addAway({ title: 'Trip', first: today, last: addDays(today, 2) })

  expect(screen.getByRole('heading', { name: `${weekdayName(today)} · away` })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Trip: time away, no capacity' })).toBeTruthy()
})

test('time away can be edited and deleted from its banner, with Undo', () => {
  localStorage.setItem('dagen.away.v1', JSON.stringify([{ id: 'w', title: 'Winter trip', startDay: today, endDay: tomorrow }]))
  render(<App />)

  fireEvent.click(screen.getByRole('button', { name: 'Winter trip: time away, no capacity' }))
  change(modal(), 'Name', 'Home for Christmas')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))
  expect(screen.getByRole('button', { name: 'Home for Christmas: time away, no capacity' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Home for Christmas: time away, no capacity' }))
  fireEvent.click(modal().getByRole('button', { name: 'Delete' }))
  expect(screen.queryByText(/time away/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(screen.getByRole('button', { name: 'Home for Christmas: time away, no capacity' })).toBeTruthy()
})

// ---- Flexible repeating tasks (and old chores) ----

function seedChore(rule) {
  localStorage.setItem(
    'dagen.templates.v1',
    JSON.stringify([{ id: 'cook', title: 'Cook dinner', repeat: 'daily', weekday: 0, time: '18:00', durationMin: 60, ...rule }]),
  )
}

test('a daily task appears today and on the days you visit, never twice', () => {
  seedChore({})
  render(<App />)
  expect(schedule().getAllByText('Cook dinner')).toHaveLength(1)

  showDay(tomorrow)
  expect(schedule().getAllByText('Cook dinner')).toHaveLength(1)

  cleanup()
  render(<App />)
  expect(schedule().getAllByText('Cook dinner')).toHaveLength(1)
})

test('one day of a flexible series can be moved on its own', () => {
  seedChore({})
  render(<App />)

  fireEvent.click(schedule().getByLabelText('Edit Cook dinner'))
  expect(modal().queryByLabelText('Repeats')).toBeNull()
  change(modal(), 'Time', '19:30')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))
  expect(schedule().getByText('19:30')).toBeTruthy()

  showDay(tomorrow)
  expect(schedule().getByText('18:00')).toBeTruthy()
})

test('deleting one day of a series clears that day only, and Undo brings it back', () => {
  seedChore({})
  render(<App />)

  fireEvent.click(schedule().getByLabelText('Edit Cook dinner'))
  fireEvent.click(modal().getByRole('button', { name: 'Delete this one' }))
  expect(screen.queryByText('Cook dinner')).toBeNull()

  showDay(tomorrow)
  expect(schedule().getByText('Cook dinner')).toBeTruthy()

  showDay(today)
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(schedule().getByText('Cook dinner')).toBeTruthy()
  expect(saved('dagen.skipped.v1')).toEqual([])
})

test('a series can be edited and stopped in Areas and settings', () => {
  seedChore({})
  render(<App />)
  openTab('Areas and settings')

  fireEvent.click(screen.getByLabelText('Edit the Cook dinner series'))
  expect(screen.getByRole('dialog', { name: 'Edit repeating task' })).toBeTruthy()
  change(modal(), 'Title', 'Cook')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))
  expect(saved('dagen.templates.v1')[0].title).toBe('Cook')

  fireEvent.click(screen.getByLabelText('Stop the Cook series'))
  expect(saved('dagen.templates.v1')).toEqual([])
  openTab('Day')
  // Its undone copies from today on go with it.
  expect(screen.queryByText('Cook dinner')).toBeNull()
  expect(screen.queryByText('Cook')).toBeNull()
})

// ---- Areas ----

test('an Area can be added in Areas and settings, and is remembered', () => {
  render(<App />)
  addArea({ name: 'Räckvidd (NAVET)', hours: 20, prefix: 'RK' })

  const table = within(screen.getByRole('region', { name: 'Areas' }))
  const row = table.getByText('Räckvidd (NAVET)').closest('tr')
  expect(within(row).getByText('Main calendar')).toBeTruthy()
  expect(within(row).getByText('RK')).toBeTruthy()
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

test('an Area can be edited, its Google colour included', () => {
  render(<App />)
  addArea({ name: 'Swedish' })

  fireEvent.click(screen.getByLabelText('Edit Swedish'))
  change(modal(), 'Name', 'Swedish B1')
  change(modal(), 'Status', 'maintain')
  fireEvent.click(modal().getByRole('radio', { name: 'Grape' }))
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))

  const row = areasCard().getByText('Swedish B1').closest('tr')
  expect(within(row).getByText('Maintain')).toBeTruthy()
  expect(saved('dagen.areas.v1')[0]).toMatchObject({ name: 'Swedish B1', colorId: '3' })
})

test('a sub-area sits under its Area and takes its colour, calendar and prefix', () => {
  render(<App />)
  addArea({ name: 'KTH', prefix: 'KTH' })
  fireEvent.click(screen.getByLabelText('Add a sub-area to KTH'))
  expect(modal().getByLabelText('Sits under').value).not.toBe('')
  // Status, budget and the quarter goal belong to the top-level Area.
  expect(modal().queryByLabelText('Status')).toBeNull()
  change(modal(), 'Name', 'DM2601')
  fireEvent.click(modal().getByRole('button', { name: 'Add' }))

  const [kth, dm] = saved('dagen.areas.v1')
  expect(dm).toMatchObject({ name: 'DM2601', parentId: kth.id, colorId: null, calendarId: null, prefix: '' })
  const row = areasCard().getByText('DM2601').closest('tr')
  expect(row.className).toContain('sub')
  expect(within(row).getByText('(parent’s)')).toBeTruthy()

  openTab('Day')
  addTask({ title: 'Read paper', time: '10:00', area: 'KTH › DM2601' })
  expect(schedule().getByText(/KTH › DM2601 · 1h/)).toBeTruthy()
})

test('deleting an Area takes its sub-areas with it, and Undo brings both back', () => {
  seedAreas([{ id: 'kth', name: 'KTH' }, { id: 'dm', name: 'DM2601', parentId: 'kth', colorId: null }])
  render(<App />)
  openTab('Areas and settings')

  fireEvent.click(screen.getByLabelText('Edit KTH'))
  fireEvent.click(modal().getByRole('button', { name: 'Delete' }))
  expect(areasCard().queryByText('DM2601')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(saved('dagen.areas.v1')).toHaveLength(2)
})

test('an unused Area is deleted straight away, with Undo', () => {
  render(<App />)
  addArea({ name: 'Gesture bloom' })

  fireEvent.click(screen.getByLabelText('Edit Gesture bloom'))
  fireEvent.click(modal().getByRole('button', { name: 'Delete' }))
  expect(areasCard().queryByText('Gesture bloom')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(areasCard().getByText('Gesture bloom')).toBeTruthy()
})

test('picking an Area in the task form puts the task in it, and the row shows the Area', () => {
  seedAreas([{ id: 'a_rk', name: 'Räckvidd' }])
  render(<App />)
  addTask({ title: 'Touch screen test', time: '10:00', area: 'Räckvidd' })

  expect(schedule().getByText(/Räckvidd · 1h/)).toBeTruthy()
  expect(saved('dagen.tasks.v1')[0]).toMatchObject({ areaId: 'a_rk' })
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

  const row = areasCard().getByText('Räckvidd').closest('tr')
  expect(within(row).getByText('Archived')).toBeTruthy()
  fireEvent.click(within(row).getByRole('button', { name: 'Restore Räckvidd' }))
  expect(within(areasCard().getByText('Räckvidd').closest('tr')).getByText('Active')).toBeTruthy()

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

// ---- Month ----

test('the Month states how much of the month is free', () => {
  window.history.replaceState(null, '', '/#month')
  render(<App />)
  expect(screen.getByRole('heading', { name: /^\w+ has \d+h free$/ })).toBeTruthy()
  expect(screen.getByText(/0h planned · 0 deadlines · 0h done/)).toBeTruthy()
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

// ---- The quarter, under the Month ----

test('the Month counts this quarter\'s active Areas and warns above the limit', () => {
  seedAreas([{ id: 'a1', name: 'One' }, { id: 'a2', name: 'Two' }, { id: 'a3', name: 'Three', status: 'maintain' }])
  localStorage.setItem(
    'dagen.settings.v1',
    JSON.stringify({ capacity: { weekday: 8, weekend: 4 }, activeAreaLimit: 1, rolloverEnabled: true }),
  )
  window.history.replaceState(null, '', '/#month')
  render(<App />)
  expect(screen.getByRole('heading', { name: '2 active Areas this quarter, more than 1' })).toBeTruthy()
})

test('tapping an Area in triage moves it to the next column, and it is saved', () => {
  seedAreas([{ id: 'a1', name: 'Swedish' }])
  window.history.replaceState(null, '', '/#month')
  render(<App />)

  fireEvent.click(screen.getByRole('button', { name: 'Swedish, Active. Move to Maintain' }))
  expect(within(screen.getByRole('group', { name: 'Maintain' })).getByText('Swedish')).toBeTruthy()
  expect(saved('dagen.areas.v1')[0].status).toBe('maintain')
})

test('an outcome is written in the Area pop-up and shown for active Areas', () => {
  seedAreas([{ id: 'a_rk', name: 'Räckvidd', monthlyBudgetHours: 20 }])
  window.history.replaceState(null, '', '/#month')
  render(<App />)
  const outcomes = () => within(screen.getByRole('region', { name: 'Outcomes' }))
  expect(outcomes().getByText('No outcome yet. What would make this quarter a win?')).toBeTruthy()
  expect(outcomes().getByText('0h / 60h')).toBeTruthy()

  fireEvent.click(outcomes().getByLabelText('Edit Räckvidd'))
  change(modal(), 'Quarter outcome (for active Areas)', 'Exhibit running at NAVET')
  fireEvent.click(modal().getByRole('button', { name: 'Save' }))
  expect(outcomes().getByText('Exhibit running at NAVET')).toBeTruthy()
})

// ---- Insights: counted from tasks you tick off ----

test('with nothing done, Insights says so and shows dashes, never NaN', () => {
  window.history.replaceState(null, '', '/#insights')
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Nothing done this week yet' })).toBeTruthy()
  expect(within(screen.getByRole('group', { name: 'Done this period' })).getByText('—')).toBeTruthy()
  expect(screen.queryByText(/NaN/)).toBeNull()
})

test('Insights splits the week by top-level Area, a sub-area counting for its parent', () => {
  seedAreas([
    { id: 'kth', name: 'KTH' },
    { id: 'dm', name: 'DM2601', parentId: 'kth', colorId: null },
    { id: 'rk', name: 'Räckvidd' },
  ])
  seed([
    { id: 'a', title: 'Exhibit', areaId: 'rk', day: today, durationMin: 120, status: 'done' },
    { id: 'b', title: 'Lecture notes', areaId: 'dm', day: today, durationMin: 60, status: 'done' },
    { id: 'c', title: 'Reading', areaId: 'kth', day: today, durationMin: 60, status: 'done' },
    { id: 'd', title: 'Not yet', areaId: 'rk', day: today, durationMin: 60 },
  ])
  window.history.replaceState(null, '', '/#insights')
  render(<App />)

  expect(screen.getByRole('heading', { name: 'This week went to KTH and Räckvidd' })).toBeTruthy()
  const split = within(screen.getByRole('region', { name: 'By Area' }))
  expect(split.getAllByText('2h · 50%')).toHaveLength(2)
  expect(within(screen.getByRole('group', { name: 'Done this period' })).getByText('3')).toBeTruthy()
})

test('the most-behind and paused-but-used tiles name their Areas', () => {
  seedAreas([
    { id: 'a_rk', name: 'Räckvidd', monthlyBudgetHours: 30 },
    { id: 'a_gb', name: 'Gesture bloom', status: 'paused' },
  ])
  seed([{ id: 'b', title: 'Bloom', areaId: 'a_gb', day: today, durationMin: 30, status: 'done' }])
  window.history.replaceState(null, '', '/#insights')
  render(<App />)

  expect(within(screen.getByRole('group', { name: 'Most behind plan' })).getByText(/Räckvidd/)).toBeTruthy()
  expect(within(screen.getByRole('group', { name: 'Paused but still used' })).getByText('Gesture bloom')).toBeTruthy()
})

test('the period switch moves to the month and the calendar quarter', () => {
  window.history.replaceState(null, '', '/#insights')
  render(<App />)
  fireEvent.click(within(screen.getByRole('group', { name: 'Period' })).getByRole('button', { name: 'Month' }))
  expect(screen.getByRole('heading', { name: /^Nothing done in \w+ yet$/ })).toBeTruthy()
  fireEvent.click(within(screen.getByRole('group', { name: 'Period' })).getByRole('button', { name: 'Quarter' }))
  expect(screen.getByRole('heading', { name: /^Nothing done in (Jan – Mar|Apr – Jun|Jul – Sep|Oct – Dec) yet$/ })).toBeTruthy()
})

test('Areas touched per day shows the last 14 days', () => {
  seedAreas([{ id: 'a1', name: 'One' }, { id: 'a2', name: 'Two' }])
  seed([
    { id: 'x', title: 'x', areaId: 'a1', day: today, status: 'done' },
    { id: 'y', title: 'y', areaId: 'a2', day: today, status: 'done' },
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
  expect(screen.getByText('Imported 1 task, 0 Areas, 0 repeating rules.')).toBeTruthy()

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
  change(form, 'Day', today)
  fireEvent.click(form.getByRole('button', { name: 'Save' }))
  expect(saved('dagen.tasks.v1')[0].day).toBe(today)
  expect(screen.getByRole('heading', { name: '1 open task, all with a day' })).toBeTruthy()
})
