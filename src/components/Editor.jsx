/*
  Editor.jsx — the one pop-up for adding and editing anything.

  App says what to open, as `form`:
    { kind: 'task' | 'area' | 'away', target?, day?, parentId? }
  where target is what's being edited:
    { type: 'task', id }                 a task (flexible or fixed), or one
                                         day's copy of a flexible series
    { type: 'rule', id, day, taskId? }   a repeating series (from a copy
                                         of a fixed one, or from settings)
    { type: 'calendar', block }          an event from a Google calendar
    { type: 'area', id }                 an Area
    { type: 'away', id }                 time away
  day is the day to start a new task on, and parentId the Area a new
  sub-area goes under.

  Adding something new shows tabs along the top (Task · Area) to switch
  what you're adding. Editing goes straight to the right form. Saving and
  deleting are App's: this only routes.
*/

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { valuesFromBlock, valuesFromRule, valuesFromTask } from '../lib/events.js'
import AreaForm from './AreaForm.jsx'
import AwayForm from './AwayForm.jsx'
import Modal from './Modal.jsx'
import TaskForm from './TaskForm.jsx'

const KINDS = [
  { id: 'task', name: 'Task', title: 'New task', editTitle: 'Edit task' },
  { id: 'area', name: 'Area', title: 'New Area', editTitle: 'Edit Area' },
]

function Editor({ form, data, actions, onClose }) {
  const [kind, setKind] = useState(form.kind)
  const target = form.target ?? null
  const isEditing = Boolean(target)
  const day = form.day ?? ''

  let title = KINDS.find((item) => item.id === kind)?.[isEditing ? 'editTitle' : 'title'] ?? ''
  let body = null

  if (kind === 'task') {
    let initial = null
    let mode = 'task'
    let deletes = []
    let editingId = null

    if (target?.type === 'task') {
      const task = data.tasks.find((item) => item.id === target.id)
      initial = valuesFromTask(task)
      editingId = task.id
      deletes = [{ label: 'Delete', onClick: () => actions.deleteTask(task.id) }]
      // One day's copy of a flexible repeating task: this day only, and
      // the whole series can be stopped from here too.
      if (task.templateId && data.templates.some((rule) => rule.id === task.templateId)) {
        mode = 'copy'
        deletes = [
          { label: 'Delete this one', onClick: () => actions.deleteTask(task.id) },
          { label: 'Delete series', onClick: () => actions.deleteRule(task.templateId) },
        ]
      }
    }
    if (target?.type === 'rule') {
      const rule = data.templates.find((item) => item.id === target.id)
      initial = valuesFromRule(rule, target.day)
      mode = 'rule'
      editingId = target.taskId
      title = 'Edit repeating task'
      deletes = [
        ...(target.taskId ? [{ label: 'Delete this one', onClick: () => actions.deleteTask(target.taskId) }] : []),
        { label: 'Delete series', onClick: () => actions.deleteRule(rule.id) },
      ]
    }
    if (target?.type === 'calendar') {
      initial = valuesFromBlock(target.block)
      mode = 'calendar'
      editingId = target.block.id
      title = 'Edit calendar event'
      deletes = [{ label: 'Delete', onClick: () => actions.deleteCalendarEvent(target.block) }]
    }

    body = (
      <TaskForm
        initial={initial}
        mode={mode}
        isEditing={isEditing}
        defaultDay={day}
        areas={data.areas}
        allTasks={data.allTasks}
        editingId={editingId}
        deletes={deletes}
        onSave={(values) => actions.saveItem(values, target)}
        onCancel={onClose}
      />
    )
  }

  if (kind === 'area') {
    const area = target ? data.areas.find((item) => item.id === target.id) : null
    body = (
      <AreaForm
        area={area}
        areas={data.areas}
        calendars={data.calendars}
        defaultParentId={form.parentId ?? ''}
        inUse={area ? actions.areaInUse(area.id) : false}
        onSave={(details) => actions.saveArea(details, area?.id)}
        onDelete={area ? () => actions.deleteArea(area.id) : undefined}
        onCancel={onClose}
      />
    )
  }

  if (kind === 'away') {
    const block = target ? data.away.find((item) => item.id === target.id) : null
    title = block ? 'Edit time away' : 'New time away'
    body = (
      <AwayForm
        block={block}
        defaultDay={day || data.today}
        onSave={(details) => actions.saveAway(details, block?.id)}
        onDelete={block ? () => actions.deleteAway(block.id) : undefined}
        onCancel={onClose}
      />
    )
  }

  return (
    <Modal title={title} onClose={onClose}>
      {!isEditing && kind !== 'away' && (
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
