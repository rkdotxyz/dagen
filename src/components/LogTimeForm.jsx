/*
  LogTimeForm.jsx — logging time by hand, or fixing an entry, inside the
  pop-up.

  For the hour you forgot to start the timer, or a timer you forgot to
  stop: what it was, its Area, the day, and from when to when. Pass it an
  entry to edit; pass none to add.

  The check (end after start, something to call it) is timer.js's
  entryProblem, and the message appears at the bottom of the form.
*/

import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { addDays, makeStart, toMinutes, toTime } from '../lib/dates.js'
import { entryProblem } from '../lib/timer.js'
import AreaSelect from './AreaSelect.jsx'
import FormFooter from './FormFooter.jsx'

// The last hour, to the quarter hour: a sensible guess for "I forgot".
function lastHour(now = new Date()) {
  const minutes = now.getHours() * 60 + now.getMinutes()
  const end = Math.floor(minutes / 15) * 15
  return { start: toTime(Math.max(0, end - 60)), end: toTime(end) }
}

function LogTimeForm({ entry, areas, defaultDay, onSave, onDelete, onCancel }) {
  const guess = lastHour()
  const [label, setLabel] = useState(() => entry?.label ?? '')
  const [areaId, setAreaId] = useState(() => entry?.areaId ?? '')
  const [day, setDay] = useState(() => entry?.start.slice(0, 10) ?? defaultDay)
  const [startTime, setStartTime] = useState(() => entry?.start.slice(11, 16) ?? guess.start)
  const [endTime, setEndTime] = useState(() => entry?.end.slice(11, 16) ?? guess.end)
  const [error, setError] = useState(null)

  function handleSubmit(event) {
    event.preventDefault()

    // An end earlier than the start means it ran past midnight.
    const start = day && startTime ? makeStart(day, startTime) : ''
    let end = day && endTime ? makeStart(day, endTime) : ''
    if (start && end && toMinutes(endTime) < toMinutes(startTime)) {
      end = makeStart(addDays(day, 1), endTime)
    }

    const problem = entryProblem({ label: label, areaId: areaId || null, start: start, end: end })
    if (problem) return setError(problem)

    onSave({ label: label.trim(), areaId: areaId || null, start: start, end: end })
  }

  return (
    <form className="modal-form" onSubmit={handleSubmit} onInput={() => setError(null)} noValidate>
      <div className="field-grid">
        <label className="field wide">
          What did you work on?
          <Input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Swedish homework" />
        </label>

        <AreaSelect areas={areas} value={areaId} onChange={setAreaId} keepId={entry?.areaId} />

        <label className="field">
          Date
          <Input type="date" value={day} onChange={(event) => setDay(event.target.value)} />
        </label>
        <label className="field">
          From
          <Input type="time" step="60" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
        </label>
        <label className="field">
          To
          <Input type="time" step="60" value={endTime} onChange={(event) => setEndTime(event.target.value)} />
        </label>
      </div>

      <FormFooter
        error={error}
        submitLabel={entry ? 'Save' : 'Add'}
        onCancel={onCancel}
        deletes={entry && onDelete ? [{ label: 'Delete', onClick: onDelete }] : []}
      />
    </form>
  )
}

export default LogTimeForm
