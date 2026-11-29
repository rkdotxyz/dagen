/*
  AreaForm.jsx — adding or editing an Area, inside the pop-up.

  An Area is one thing you're involved in: a course, a project, the job
  search. It has a life area (the colour and the Insights split), a
  category (for Google Calendar), a status (active, maintain, paused), a
  monthly budget, and for active Areas an outcome for the quarter.

  Deleting an Area that tasks or tracked time still use takes two taps,
  and then ARCHIVES it: its history keeps a name, greyed out. An unused
  Area is deleted at once. Either way App offers Undo.
*/

import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { CATEGORIES, LIFE_AREAS, lifeFromCategory } from '../config.js'
import { AREA_STATUSES, STATUS_NAMES } from '../lib/areas.js'
import FormFooter from './FormFooter.jsx'

function AreaForm({ area, inUse, onSave, onDelete, onCancel }) {
  const [name, setName] = useState(() => area?.name ?? '')
  const [life, setLife] = useState(() => area?.life ?? 'making')
  const [categoryId, setCategoryId] = useState(() => area?.categoryId ?? 'projects')
  const [status, setStatus] = useState(() => area?.status ?? 'active')
  // Kept as text: a number box can be empty for a moment while you type.
  const [budget, setBudget] = useState(() => String(area?.monthlyBudgetHours ?? 0))
  const [outcome, setOutcome] = useState(() => area?.outcome ?? '')
  const [error, setError] = useState(null)
  // The first tap on Delete for an Area in use only asks.
  const [confirming, setConfirming] = useState(false)

  function handleSubmit(event) {
    event.preventDefault()
    if (!name.trim()) return setError('Give the Area a name.')
    const hours = Number(budget)
    if (budget.trim() === '' || !Number.isFinite(hours) || hours < 0) {
      return setError('Hours per month must be 0 or more.')
    }
    onSave({
      name: name.trim(),
      life: life,
      categoryId: categoryId,
      status: status,
      monthlyBudgetHours: hours,
      outcome: outcome.trim(),
    })
  }

  function handleDelete() {
    if (inUse && !confirming) {
      setConfirming(true)
      setError('Its tasks and tracked time stay, with its name greyed out. Press Delete again to archive it.')
      return
    }
    onDelete()
  }

  return (
    <form className="modal-form" onSubmit={handleSubmit} noValidate>
      <div className="field-grid">
        <label className="field wide">
          Name
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Desk robot" />
        </label>

        <label className="field">
          Life area
          <NativeSelect value={life} onChange={(event) => setLife(event.target.value)}>
            {LIFE_AREAS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </NativeSelect>
        </label>

        <label className="field">
          Category (Google Calendar colour)
          <NativeSelect
            value={categoryId}
            onChange={(event) => {
              setCategoryId(event.target.value)
              // A new Area's life area follows its category until chosen.
              if (!area) setLife(lifeFromCategory(event.target.value))
            }}
          >
            {CATEGORIES.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </NativeSelect>
        </label>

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
