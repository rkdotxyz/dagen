/*
  TaskForm.jsx — adding or editing anything, inside the pop-up.

  Since the Areas rework there's one form for everything: a task you can
  move around, something fixed (a lecture, the dentist), and something
  that repeats. The fields:

    Title, Area, Duration          always
    Day, Time                      optional for a flexible task: no day
                                   and it waits in To place; a day with
                                   no time is "any time" that day
    Fixed                          it can't move; needs a day and a time
    Repeats, Until                 every day or every week, from the day
    Deadline                       for a flexible, one-off task
    Priority, Tentative, Done

  `mode` says what's being edited, which decides the fields shown:
    'task'      a task (or a new one)
    'copy'      one day's copy of a flexible repeating task: changes are
                for that day only
    'rule'      the series behind a repeating task: changes apply from
                today on
    'calendar'  an event from one of your Google calendars: title, Area,
                day, time and length, and changes go back to Google

  The rules (what's missing, what gets saved) are in lib/events.js.
*/

import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { findConflicts } from '../lib/conflicts.js'
import {
  DURATIONS,
  QUARTER_TIMES,
  addDays,
  formatDuration,
  formatRange,
  makeStart,
  shiftStart,
  splitStart,
  todayISO,
  weekdayName,
} from '../lib/dates.js'
import { blankValues, formProblem } from '../lib/events.js'
import AreaSelect from './AreaSelect.jsx'
import FormFooter from './FormFooter.jsx'

// Hours as the text a number box shows: 90 minutes -> "1.5".
const hoursOf = (minutes) => String(Math.round((minutes / 60) * 100) / 100)

function TaskForm({ initial, mode = 'task', isEditing = false, defaultDay = '', areas, allTasks, editingId, onSave, deletes = [], onCancel }) {
  const [values, setValues] = useState(() => initial ?? blankValues(defaultDay))
  const [error, setError] = useState(null)
  const ids = { fixed: useId(), priority: useId(), tentative: useId(), done: useId() }
  const set = (field) => (value) => {
    setError(null)
    setValues((current) => ({ ...current, [field]: value }))
  }

  const fromCalendar = mode === 'calendar'
  const oneOff = mode === 'task' || mode === 'copy'
  const repeating = values.repeats !== 'none'
  const durationMin = Math.round(Number(values.hours) * 60)
  const start = values.day && values.time ? makeStart(values.day, values.time) : null
  const clashes =
    start && durationMin > 0 && !repeating
      ? findConflicts({ id: editingId ?? 'draft', start: start, durationMin: durationMin, status: 'todo' }, allTasks)
      : []

  function shiftBy(minutes) {
    const moved = splitStart(shiftStart(start, minutes))
    setValues((current) => ({ ...current, day: moved.day, time: moved.time }))
  }

  function handleSubmit(event) {
    event.preventDefault()
    const problem = formProblem(values)
    if (problem) return setError(problem)
    onSave(values)
  }

  let summary = `No day yet · ${formatDuration(durationMin || 0)} · waits in To place`
  if (repeating && values.day && values.time) {
    const when = values.repeats === 'daily' ? 'Every day' : `Every ${weekdayName(values.day)}`
    summary = `${when} at ${values.time} · ${formatDuration(durationMin || 0)}${values.until ? ` · until ${values.until}` : ''}`
  } else if (start && durationMin > 0) summary = formatRange(start, durationMin)
  else if (values.day) summary = `Any time · ${formatDuration(durationMin || 0)}`

  return (
    // noValidate: our messages under the fields, not the browser's pop-ups.
    <form className="modal-form" onSubmit={handleSubmit} noValidate>
      <div className="field-grid">
        <label className="field wide">
          Title
          <Input value={values.title} onChange={(event) => set('title')(event.target.value)} placeholder="Read chapter 3" />
        </label>

        <AreaSelect areas={areas} value={values.areaId} onChange={set('areaId')} keepId={initial?.areaId || null} />

        <label className="field">
          Duration (h)
          <Input
            type="number"
            min="0.25"
            step="0.25"
            inputMode="decimal"
            value={values.hours}
            onChange={(event) => set('hours')(event.target.value)}
          />
        </label>

        {/* The quick chips set the same duration. */}
        <div className="chips wide" role="group" aria-label="Duration">
          {DURATIONS.map((option) => (
            <Button
              key={option}
              size="sm"
              variant={option === durationMin ? 'default' : 'outline'}
              aria-pressed={option === durationMin}
              onClick={() => set('hours')(hoursOf(option))}
            >
              {formatDuration(option)}
            </Button>
          ))}
        </div>

        <label className="field">
          {repeating ? 'First day' : 'Day'}
          <Input type="date" value={values.day} onChange={(event) => set('day')(event.target.value)} />
        </label>

        {/* Without a day there's nothing for a time to belong to. */}
        <label className="field">
          Time
          <NativeSelect value={values.day ? values.time : ''} onChange={(event) => set('time')(event.target.value)} disabled={!values.day}>
            <option value="">{values.fixed || repeating ? 'Pick a time' : 'Any time'}</option>
            {QUARTER_TIMES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </NativeSelect>
        </label>

        {oneOff && (
          <div className="chips wide" role="group" aria-label="Move">
            <Button size="sm" variant="outline" onClick={() => shiftBy(15)} disabled={!start}>
              +15m
            </Button>
            <Button size="sm" variant="outline" onClick={() => shiftBy(60)} disabled={!start}>
              +1h
            </Button>
            <Button size="sm" variant="outline" onClick={() => set('day')(addDays(values.day || todayISO(), 1))}>
              Tomorrow
            </Button>
            {!values.fixed && !repeating && (
              <Button size="sm" variant={values.day ? 'outline' : 'default'} aria-pressed={!values.day} onClick={() => set('day')('')}>
                No day yet
              </Button>
            )}
          </div>
        )}

        {!fromCalendar && mode !== 'copy' && (
          <label className="field">
            Repeats
            <NativeSelect value={values.repeats} onChange={(event) => set('repeats')(event.target.value)}>
              <option value="none">Never</option>
              <option value="daily">Every day</option>
              <option value="weekly">{values.day ? `Every ${weekdayName(values.day)}` : 'Every week'}</option>
            </NativeSelect>
          </label>
        )}

        {repeating && (
          <label className="field">
            Until (optional)
            <Input type="date" value={values.until} onChange={(event) => set('until')(event.target.value)} />
          </label>
        )}

        {!fromCalendar && !values.fixed && !repeating && (
          <label className="field">
            Deadline (optional)
            <Input type="date" value={values.due} onChange={(event) => set('due')(event.target.value)} />
          </label>
        )}

        <p className="form-summary wide">
          {summary}
          {clashes.length > 0 && (
            <span className="clash-note"> ⚠ Overlaps {clashes.map((other) => other.title).join(', ')}</span>
          )}
        </p>

        {fromCalendar ? (
          <p className="meta wide">From your Google calendar. Saving changes it there too.</p>
        ) : (
          <div className="toggles wide">
            <div className="toggle">
              <Switch id={ids.fixed} checked={values.fixed} onCheckedChange={set('fixed')} />
              <Label htmlFor={ids.fixed}>Fixed: it can&apos;t move</Label>
            </div>
            {oneOff && !repeating && (
              <div className="toggle">
                <Switch id={ids.priority} checked={values.priority} onCheckedChange={set('priority')} />
                <Label htmlFor={ids.priority}>Priority</Label>
              </div>
            )}
            {start && !values.fixed && !repeating && (
              <div className="toggle">
                <Switch id={ids.tentative} checked={values.tentative} onCheckedChange={set('tentative')} />
                <Label htmlFor={ids.tentative}>Tentative</Label>
              </div>
            )}
            {isEditing && oneOff && !repeating && (
              <div className="toggle">
                <Checkbox id={ids.done} checked={values.done} onCheckedChange={(value) => set('done')(value === true)} />
                <Label htmlFor={ids.done}>Done</Label>
              </div>
            )}
          </div>
        )}

        {mode === 'rule' && (
          <p className="meta wide">Changes apply to this series from today on. Past days stay as they were.</p>
        )}
      </div>

      <FormFooter error={error} submitLabel={isEditing ? 'Save' : 'Add'} onCancel={onCancel} deletes={deletes} />
    </form>
  )
}

export default TaskForm
