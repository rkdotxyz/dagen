/*
  TaskForm.jsx — adding or editing a task, inside the pop-up.

  The fields follow the Horizon layout: title, Area, estimate, deadline,
  the day it's planned for and a time (both optional), then priority and
  "tentative". Leave the day empty and the task waits in To place; give a
  day but no time and it's "any time" that day.

  Picking an Area decides the category (and so the colour in Google
  Calendar). With no Area, you pick the category yourself.

  Fixed events have their own form now (EventForm.jsx). This one is for
  flexible work.
*/

import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Switch } from '@/components/ui/switch'
import { CATEGORIES } from '../config.js'
import { findArea } from '../lib/areas.js'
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
} from '../lib/dates.js'
import { dayOf, timeOf } from '../lib/placement.js'
import AreaSelect from './AreaSelect.jsx'
import FormFooter from './FormFooter.jsx'

// Hours as the text a number box shows: 90 minutes -> "1.5".
const hoursOf = (minutes) => String(Math.round((minutes / 60) * 100) / 100)

function TaskForm({ task, defaultDay = '', areas, allTasks, onSave, onDelete, deleteLabel, onCancel }) {
  const isEditing = Boolean(task)
  const [title, setTitle] = useState(() => task?.title ?? '')
  const [areaId, setAreaId] = useState(() => task?.areaId ?? '')
  const [categoryId, setCategoryId] = useState(() => task?.categoryId ?? 'personal')
  // The estimate is kept as hours text, so "1.5" can be typed freely.
  const [hours, setHours] = useState(() => hoursOf(task?.durationMin ?? 60))
  const [due, setDue] = useState(() => task?.due ?? '')
  // Empty text means "none": no day yet, or any time on the day.
  const [day, setDay] = useState(() => (task ? (dayOf(task) ?? '') : defaultDay))
  const [time, setTime] = useState(() => (task ? (timeOf(task) ?? '') : ''))
  const [priority, setPriority] = useState(() => task?.priority ?? false)
  const [tentative, setTentative] = useState(() => task?.tentative ?? false)
  const [done, setDone] = useState(() => task?.status === 'done')
  const [error, setError] = useState(null)
  const ids = { priority: useId(), tentative: useId(), done: useId() }

  const durationMin = Math.round(Number(hours) * 60)
  const start = day && time ? makeStart(day, time) : null
  const clashes =
    start && durationMin > 0
      ? findConflicts({ id: task?.id ?? 'draft', start: start, durationMin: durationMin, status: 'todo' }, allTasks)
      : []

  function shiftBy(minutes) {
    const moved = splitStart(shiftStart(start, minutes))
    setDay(moved.day)
    setTime(moved.time)
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (!title.trim()) return setError('Add a title first.')
    if (!(durationMin > 0)) return setError('Estimate must be more than 0.')

    const area = findArea(areas, areaId)
    onSave({
      title: title.trim(),
      areaId: area ? area.id : null,
      // The Area decides the category; with no Area, the one picked.
      categoryId: area ? area.categoryId : categoryId,
      durationMin: durationMin,
      due: due || null,
      day: day || null,
      start: start,
      priority: priority,
      tentative: start ? tentative : false,
      fixed: false,
      ...(isEditing ? { status: done ? 'done' : 'todo' } : {}),
    })
  }

  let summary = `No day yet · ${formatDuration(durationMin || 0)} · waits in To place`
  if (start && durationMin > 0) summary = formatRange(start, durationMin)
  else if (day) summary = `Any time · ${formatDuration(durationMin || 0)}`

  return (
    // noValidate: our messages under the fields, not the browser's pop-ups.
    <form className="modal-form" onSubmit={handleSubmit} onInput={() => setError(null)} noValidate>
      <div className="field-grid">
        <label className="field wide">
          Title
          <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Räckvidd: export map tiles" />
        </label>

        <AreaSelect areas={areas} value={areaId} onChange={setAreaId} keepId={task?.areaId} />

        {/* With an Area the category follows from it; without, pick one. */}
        {!findArea(areas, areaId) && (
          <label className="field">
            Category
            <NativeSelect value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
              {CATEGORIES.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </NativeSelect>
          </label>
        )}

        <label className="field">
          Estimate (h)
          <Input
            type="number"
            min="0.25"
            step="0.25"
            inputMode="decimal"
            value={hours}
            onChange={(event) => setHours(event.target.value)}
          />
        </label>

        {/* The quick chips set the same estimate. */}
        <div className="chips wide" role="group" aria-label="Duration">
          {DURATIONS.map((option) => (
            <Button
              key={option}
              size="sm"
              variant={option === durationMin ? 'default' : 'outline'}
              aria-pressed={option === durationMin}
              onClick={() => setHours(hoursOf(option))}
            >
              {formatDuration(option)}
            </Button>
          ))}
        </div>

        <label className="field">
          Deadline (optional)
          <Input type="date" value={due} onChange={(event) => setDue(event.target.value)} />
        </label>

        <label className="field">
          Planned for (optional)
          <Input type="date" value={day} onChange={(event) => setDay(event.target.value)} />
        </label>

        {/* Without a day there's nothing for a time to belong to. */}
        <label className="field">
          Time (optional)
          <NativeSelect value={day ? time : ''} onChange={(event) => setTime(event.target.value)} disabled={!day}>
            <option value="">Any time</option>
            {QUARTER_TIMES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </NativeSelect>
        </label>

        <div className="chips wide" role="group" aria-label="Move">
          <Button size="sm" variant="outline" onClick={() => shiftBy(15)} disabled={!start}>
            +15m
          </Button>
          <Button size="sm" variant="outline" onClick={() => shiftBy(60)} disabled={!start}>
            +1h
          </Button>
          <Button size="sm" variant="outline" onClick={() => setDay(addDays(day || todayISO(), 1))}>
            Tomorrow
          </Button>
          <Button size="sm" variant={day ? 'outline' : 'default'} aria-pressed={!day} onClick={() => setDay('')}>
            No day yet
          </Button>
        </div>

        <p className="form-summary wide">
          {summary}
          {clashes.length > 0 && (
            <span className="clash-note"> ⚠ Overlaps {clashes.map((other) => other.title).join(', ')}</span>
          )}
        </p>

        <div className="toggles wide">
          <div className="toggle">
            <Switch id={ids.priority} checked={priority} onCheckedChange={setPriority} />
            <Label htmlFor={ids.priority}>Priority</Label>
          </div>
          {start && (
            <div className="toggle">
              <Switch id={ids.tentative} checked={tentative} onCheckedChange={setTentative} />
              <Label htmlFor={ids.tentative}>Tentative</Label>
            </div>
          )}
          {isEditing && (
            <div className="toggle">
              <Checkbox id={ids.done} checked={done} onCheckedChange={(value) => setDone(value === true)} />
              <Label htmlFor={ids.done}>Done</Label>
            </div>
          )}
        </div>

        <p className="meta wide">
          With a deadline, Dagen suggests a day to start from your estimate. Leave
          &ldquo;Planned for&rdquo; empty to keep it in To place.
        </p>
      </div>

      <FormFooter
        error={error}
        submitLabel={isEditing ? 'Save' : 'Add'}
        onCancel={onCancel}
        deletes={isEditing && onDelete ? [{ label: deleteLabel ?? 'Delete', onClick: onDelete }] : []}
      />
    </form>
  )
}

export default TaskForm
