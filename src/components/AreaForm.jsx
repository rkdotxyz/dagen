/*
  AreaForm.jsx — adding or editing an Area, inside the pop-up.

  An Area is one thing you're involved in: a course, a project, the job
  search. It can sit under another Area as a sub-area (two levels at
  most). Each Area has:
    a colour      one of Google Calendar's 11; a sub-area can keep its
                  parent's
    a calendar    the Google calendar its tasks go to; a sub-area can keep
                  its parent's
    a prefix      put in front of its titles in Google Calendar only
  and a top-level Area also has a status (active, maintain, paused), a
  monthly budget, and an outcome for the quarter. Sub-areas share their
  parent's.

  Deleting an Area that tasks still use takes two taps, and then
  ARCHIVES it: its tasks keep a name, greyed out. An unused Area is
  deleted at once. Its sub-areas go with it. Either way App offers Undo.
*/

import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { GOOGLE_COLORS, DEFAULT_COLOR_ID, MAIN_CALENDAR } from '../config.js'
import { AREA_STATUSES, STATUS_NAMES, childrenOf, findArea, liveAreas, topAreas } from '../lib/areas.js'
import { linkableCalendars } from '../lib/areaGraph.js'
import FormFooter from './FormFooter.jsx'

const SAME = ''

function AreaForm({ area, areas, calendars = [], defaultParentId = '', inUse, onSave, onDelete, onCancel }) {
  const [name, setName] = useState(() => area?.name ?? '')
  const [parentId, setParentId] = useState(() => area?.parentId ?? defaultParentId ?? '')
  const isSub = Boolean(parentId)
  // SAME ('') on a sub-area means "use the parent's".
  const [colorId, setColorId] = useState(() => area?.colorId ?? (area?.parentId || defaultParentId ? SAME : DEFAULT_COLOR_ID))
  const [calendarId, setCalendarId] = useState(() => area?.calendarId ?? SAME)
  const [prefix, setPrefix] = useState(() => area?.prefix ?? '')
  const [status, setStatus] = useState(() => area?.status ?? 'active')
  // Kept as text: a number box can be empty for a moment while you type.
  const [budget, setBudget] = useState(() => String(area?.monthlyBudgetHours ?? 0))
  const [outcome, setOutcome] = useState(() => area?.outcome ?? '')
  const [error, setError] = useState(null)
  // The first tap on Delete for an Area in use only asks.
  const [confirming, setConfirming] = useState(false)

  // Only top-level Areas can be parents, and an Area with sub-areas of
  // its own can't move under another one.
  const hasChildren = area ? childrenOf(areas, area.id).length > 0 : false
  const parents = topAreas(liveAreas(areas)).filter((item) => item.id !== area?.id)
  const parent = findArea(areas, parentId)
  const calendarOptions = linkableCalendars(calendars, areas)

  function handleSubmit(event) {
    event.preventDefault()
    if (!name.trim()) return setError('Give the Area a name.')
    const hours = Number(budget)
    if (!isSub && (budget.trim() === '' || !Number.isFinite(hours) || hours < 0)) {
      return setError('Hours per month must be 0 or more.')
    }
    onSave({
      name: name.trim(),
      parentId: parentId || null,
      // A top-level Area always has its own colour.
      colorId: colorId || (isSub ? null : DEFAULT_COLOR_ID),
      calendarId: calendarId || null,
      prefix: prefix.trim(),
      ...(isSub
        ? {}
        : { status: status, monthlyBudgetHours: hours, outcome: outcome.trim() }),
    })
  }

  function handleDelete() {
    if (inUse && !confirming) {
      setConfirming(true)
      setError('Its tasks stay, with its name greyed out. Press Delete again to archive it.')
      return
    }
    onDelete()
  }

  return (
    <form className="modal-form" onSubmit={handleSubmit} noValidate>
      <div className="field-grid">
        <label className="field wide">
          Name
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="DM2601" />
        </label>

        <label className="field">
          Sits under
          <NativeSelect
            value={parentId}
            disabled={hasChildren}
            onChange={(event) => {
              setParentId(event.target.value)
              // Moving to the top level needs a colour of its own.
              if (!event.target.value && !colorId) setColorId(DEFAULT_COLOR_ID)
            }}
          >
            <option value="">Nothing (a top-level Area)</option>
            {parents.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </NativeSelect>
        </label>

        <label className="field">
          Title prefix in Google Calendar
          <Input value={prefix} onChange={(event) => setPrefix(event.target.value)} placeholder={parent?.prefix || 'KTH'} />
        </label>

        <div className="field wide" role="radiogroup" aria-label="Colour">
          Colour
          <div className="swatches">
            {isSub && (
              <button
                type="button"
                role="radio"
                aria-checked={colorId === SAME}
                className={colorId === SAME ? 'swatch-same on' : 'swatch-same'}
                onClick={() => setColorId(SAME)}
              >
                Same as {parent?.name ?? 'parent'}
              </button>
            )}
            {GOOGLE_COLORS.map((color) => (
              <button
                key={color.id}
                type="button"
                role="radio"
                aria-checked={colorId === color.id}
                aria-label={color.name}
                title={color.name}
                className={colorId === color.id ? 'swatch on' : 'swatch'}
                style={{ backgroundColor: color.hex }}
                onClick={() => setColorId(color.id)}
              />
            ))}
          </div>
        </div>

        <label className="field wide">
          Google calendar
          <NativeSelect value={calendarId} onChange={(event) => setCalendarId(event.target.value)}>
            <option value={SAME}>{isSub ? `Same as ${parent?.name ?? 'parent'}` : 'Main calendar'}</option>
            {calendarOptions
              .filter((calendar) => isSub || calendar.id !== MAIN_CALENDAR)
              .map((calendar) => (
                <option key={calendar.id} value={calendar.id}>
                  {calendar.name}
                </option>
              ))}
          </NativeSelect>
        </label>

        {!isSub && (
          <>
            <label className="field">
              Status
              <NativeSelect value={status} onChange={(event) => setStatus(event.target.value)}>
                {AREA_STATUSES.map((option) => (
                  <option key={option} value={option}>
                    {STATUS_NAMES[option]}
                  </option>
                ))}
              </NativeSelect>
            </label>

            <label className="field">
              Hours per month
              <Input
                type="number"
                min="0"
                step="1"
                inputMode="numeric"
                value={budget}
                onChange={(event) => setBudget(event.target.value)}
              />
            </label>

            <label className="field wide">
              Quarter outcome (for active Areas)
              <Input
                value={outcome}
                onChange={(event) => setOutcome(event.target.value)}
                placeholder="What would make this quarter a win?"
              />
            </label>
          </>
        )}

        {calendars.length === 0 && (
          <p className="meta wide">Sign in with Google to send an Area to one of your own calendars.</p>
        )}
      </div>

      <FormFooter
        error={error}
        submitLabel={area ? 'Save' : 'Add'}
        onCancel={onCancel}
        deletes={area && !area.archived && onDelete ? [{ label: 'Delete', onClick: handleDelete }] : []}
      />
    </form>
  )
}

export default AreaForm
