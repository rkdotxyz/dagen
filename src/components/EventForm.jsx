/*
  EventForm.jsx — anything with a fixed time, inside the pop-up.

  One form for three kinds (see lib/events.js):
    a one-off event       a crit, a flight
    a weekly event        "Repeats: every week", with an optional Until
    time away             "All day or several days": a trip, no capacity

  Editing one copy of a weekly event offers "Delete this one" (only that
  day) and "Delete series" (the rule, and its copies from today on).
*/

import { useId, useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { QUARTER_TIMES } from '../lib/dates.js'
import { eventProblem } from '../lib/events.js'
import AreaSelect from './AreaSelect.jsx'
import FormFooter from './FormFooter.jsx'

const EMPTY = {
  title: '',
  areaId: '',
  date: '',
  time: '10:00',
  hours: '1',
  repeats: 'none',
  until: '',
  allDay: false,
  endDate: '',
}

function EventForm({ initial, defaultDay, areas, isEditing, deletes = [], onSave, onCancel }) {
  const [values, setValues] = useState(() => initial ?? { ...EMPTY, date: defaultDay })
  const [error, setError] = useState(null)
  const allDayId = useId()

  // Changes one field and keeps the rest.
  const set = (field) => (value) => setValues((current) => ({ ...current, [field]: value }))

  function handleSubmit(event) {
    event.preventDefault()
    const problem = eventProblem(values)
    if (problem) return setError(problem)
    onSave(values)
  }

  return (
    <form className="modal-form" onSubmit={handleSubmit} onInput={() => setError(null)} noValidate>
      <div className="field-grid">
        <label className="field wide">
          Title
          <Input value={values.title} onChange={(event) => set('title')(event.target.value)} placeholder="KTH lecture" />
        </label>

        <AreaSelect areas={areas} value={values.areaId} onChange={set('areaId')} keepId={initial?.areaId} />

        <label className="field">
          {values.allDay ? 'First day' : 'Date'}
          <Input type="date" value={values.date} onChange={(event) => set('date')(event.target.value)} />
        </label>

        <div className="toggle wide">
          <Checkbox
            id={allDayId}
            checked={values.allDay}
            onCheckedChange={(checked) => set('allDay')(checked === true)}
          />
          <Label htmlFor={allDayId}>All day or several days (time away, no capacity)</Label>
        </div>

        {values.allDay ? (
          <label className="field">
            Last day
            <Input type="date" value={values.endDate} onChange={(event) => set('endDate')(event.target.value)} />
          </label>
        ) : (
          <>
            <label className="field">
              Start time
              <NativeSelect value={values.time} onChange={(event) => set('time')(event.target.value)}>
                <option value="">Pick a time</option>
                {QUARTER_TIMES.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </NativeSelect>
            </label>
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
            <label className="field">
              Repeats
              <NativeSelect value={values.repeats} onChange={(event) => set('repeats')(event.target.value)}>
                <option value="none">Does not repeat</option>
                <option value="weekly">Every week</option>
              </NativeSelect>
            </label>
            {values.repeats === 'weekly' && (
              <label className="field">
                Until (optional)
                <Input type="date" value={values.until} onChange={(event) => set('until')(event.target.value)} />
              </label>
            )}
          </>
        )}
      </div>

      <FormFooter
        error={error}
        submitLabel={isEditing ? 'Save' : 'Add'}
        onCancel={onCancel}
        deletes={isEditing ? deletes : []}
      />
    </form>
  )
}

export default EventForm
