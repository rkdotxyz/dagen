/*
  AwayForm.jsx — time away (a trip, a holiday), inside the pop-up.

  Days away have no capacity at all: nothing is expected of you. Added
  and listed in Areas and settings; the Day and Week screens show a band
  you can click to come back here. The rules are in lib/away.js.
*/

import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { awayProblem } from '../lib/away.js'
import FormFooter from './FormFooter.jsx'

function AwayForm({ block, defaultDay = '', onSave, onDelete, onCancel }) {
  const [title, setTitle] = useState(() => block?.title ?? '')
  const [startDay, setStartDay] = useState(() => block?.startDay ?? defaultDay)
  const [endDay, setEndDay] = useState(() => block?.endDay ?? defaultDay)
  const [error, setError] = useState(null)

  function handleSubmit(event) {
    event.preventDefault()
    const values = { title: title, startDay: startDay, endDay: endDay }
    const problem = awayProblem(values)
    if (problem) return setError(problem)
    onSave({ title: title.trim(), startDay: startDay, endDay: endDay })
  }

  return (
    <form className="modal-form" onSubmit={handleSubmit} onInput={() => setError(null)} noValidate>
      <div className="field-grid">
        <label className="field wide">
          Name
          <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Winter trip" />
        </label>
        <label className="field">
          First day
          <Input type="date" value={startDay} onChange={(event) => setStartDay(event.target.value)} />
        </label>
        <label className="field">
          Last day
          <Input type="date" value={endDay} onChange={(event) => setEndDay(event.target.value)} />
        </label>
        <p className="meta wide">Days away have no free hours, so nothing is planned into them.</p>
      </div>
      <FormFooter
        error={error}
        submitLabel={block ? 'Save' : 'Add'}
        onCancel={onCancel}
        deletes={block && onDelete ? [{ label: 'Delete', onClick: onDelete }] : []}
      />
    </form>
  )
}

export default AwayForm
