/*
  Editor.jsx — the one pop-up for adding and editing anything.

  App says what to open, as `form`:
    { kind: 'task' | 'event' | 'log' | 'area', target?, day? }
  where target is what's being edited:
    { type: 'task', id }                 a task (or a one-off fixed event)
    { type: 'rule', id, day, taskId }    one copy of a weekly event
    { type: 'away', id }                 time away
    { type: 'entry', id }                a time entry
    { type: 'area', id }                 an Area
  and day is the day to start a new item on.

  Adding something new shows tabs along the top (Task · Event · Log time
  · Area) to switch what you're adding. Editing goes straight to the
  right form. Saving and deleting are App's: this only routes.
*/

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { valuesFromAway, valuesFromRule, valuesFromTask } from '../lib/events.js'
import AreaForm from './AreaForm.jsx'
import EventForm from './EventForm.jsx'
import LogTimeForm from './LogTimeForm.jsx'
import Modal from './Modal.jsx'
import TaskForm from './TaskForm.jsx'

const KINDS = [
  { id: 'task', name: 'Task', title: 'New task', editTitle: 'Edit task' },
  { id: 'event', name: 'Event', title: 'New fixed event', editTitle: 'Edit event' },
  { id: 'log', name: 'Log time', title: 'Log time', editTitle: 'Edit time entry' },
  { id: 'area', name: 'Area', title: 'New Area', editTitle: 'Edit Area' },
]

function Editor({ form, data, actions, onClose }) {
  const [kind, setKind] = useState(form.kind)
  const target = form.target ?? null
  const isEditing = Boolean(target)
  const info = KINDS.find((item) => item.id === kind)
  const day = form.day ?? ''

  let body = null

  if (kind === 'task') {
    const task = target ? data.tasks.find((item) => item.id === target.id) : null
    body = (
      <TaskForm
        task={task}
        defaultDay={day}
        areas={data.areas}
        allTasks={data.allTasks}
        // A copy of a plain repeating chore: deleting it skips that day.
        deleteLabel={task?.templateId ? 'Delete this day only' : 'Delete'}
        onSave={(details) => actions.saveTask(details, task?.id)}
        onDelete={task ? () => actions.deleteTask(task.id) : undefined}
        onCancel={onClose}
      />
    )
  }

  if (kind === 'event') {
    let initial = null
    let deletes = []
    if (target?.type === 'task') {
      const task = data.tasks.find((item) => item.id === target.id)
      initial = valuesFromTask(task)
      deletes = [{ label: 'Delete', onClick: () => actions.deleteTask(task.id) }]
    }
    if (target?.type === 'rule') {
      const rule = data.templates.find((item) => item.id === target.id)
      initial = valuesFromRule(rule, target.day)
      deletes = [
        ...(target.taskId ? [{ label: 'Delete this one', onClick: () => actions.deleteTask(target.taskId) }] : []),
        { label: 'Delete series', onClick: () => actions.deleteRule(rule.id) },
      ]
    }
    if (target?.type === 'away') {
      const block = data.away.find((item) => item.id === target.id)
      initial = valuesFromAway(block)
      deletes = [{ label: 'Delete', onClick: () => actions.deleteAway(block.id) }]
    }
    body = (
      <EventForm
        initial={initial}
        defaultDay={day || data.today}
        areas={data.areas}
        isEditing={isEditing}
        deletes={deletes}
        onSave={(values) => actions.saveEvent(values, target)}
        onCancel={onClose}
      />
    )
  }

  if (kind === 'log') {
    const entry = target ? data.entries.find((item) => item.id === target.id) : null
    body = (
      <LogTimeForm
        entry={entry}
        areas={data.areas}
        defaultDay={day || data.today}
        onSave={(details) => actions.saveEntry(details, entry?.id)}
        onDelete={entry ? () => actions.deleteEntry(entry.id) : undefined}
        onCancel={onClose}
      />
    )
  }

  if (kind === 'area') {
    const area = target ? data.areas.find((item) => item.id === target.id) : null
    body = (
      <AreaForm
        area={area}
        inUse={area ? actions.areaInUse(area.id) : false}
        onSave={(details) => actions.saveArea(details, area?.id)}
        onDelete={area ? () => actions.deleteArea(area.id) : undefined}
        onCancel={onClose}
      />
    )
  }

  return (
    <Modal title={isEditing ? info.editTitle : info.title} onClose={onClose}>
      {!isEditing && (
        // Switching tabs starts that form afresh (a new key below).
        <div className="segmented" role="group" aria-label="What to add">
          {KINDS.map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={item.id === kind ? 'default' : 'ghost'}
              aria-pressed={item.id === kind}
              onClick={() => setKind(item.id)}
            >
              {item.name}
            </Button>
          ))}
        </div>
      )}
      <div key={kind}>{body}</div>
    </Modal>
  )
}

export default Editor
