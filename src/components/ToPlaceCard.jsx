/*
  ToPlaceCard.jsx — tasks that don't have a day yet.

  A task saved without "Planned for", or one that rolled over, waits here,
  in the order to deal with them (planning.js toPlaceList). Each row has
  its Area's colour, its estimate and deadline, a pill saying when to
  start (or how often it was pushed), and "Place on…" to give it a day.

  A task pushed 3 times or more also offers:
    Halve it   half the estimate, and the pushed count back to 0
    Drop       delete it (App shows an Undo for a few seconds)

  On a computer, rows can be dragged onto a day, and tasks dragged back
  here are unplaced.
*/

import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NativeSelect } from '@/components/ui/native-select'
import { PUSHED_LIMIT } from '../config.js'
import { itemColor } from '../lib/colors.js'
import { addDays, formatDay, formatDuration, formatShortDay } from '../lib/dates.js'
import { TaskPills } from './TaskMarks.jsx'

// The days offered by "Place on…": today and the next two weeks.
function placeOptions(today) {
  return Array.from({ length: 14 }, (_, index) => addDays(today, index))
}

function ToPlaceCard({ tasks, areas, today, onEdit, onNew, onPlace, onHalve, onDrop, onDragStart, onDropHere }) {
  const [isDragOver, setIsDragOver] = useState(false)

  return (
    <Card
      className={isDragOver ? 'side-card gap-2 py-3 drag-over' : 'side-card gap-2 py-3'}
      role="region"
      aria-label="To place"
      // Dropping a dragged task here unplaces it. preventDefault on
      // dragover is what tells the browser "dropping here is allowed".
      onDragOver={(event) => {
        event.preventDefault()
        setIsDragOver(true)
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setIsDragOver(false)
        const id = event.dataTransfer.getData('text/plain')
        if (id) onDropHere(id)
      }}
    >
      <CardHeader className="card-head">
        <CardTitle>
          To place <Badge variant="secondary">{tasks.length}</Badge>
        </CardTitle>
        <Button size="sm" variant="outline" onClick={onNew}>
          + Task
        </Button>
      </CardHeader>
      <CardContent>
        {tasks.length === 0 ? (
          <p className="empty">Everything is placed.</p>
        ) : (
          <ul className="item-list">
            {tasks.map((task) => (
              <li
                key={task.id}
                className="item"
                draggable
                onDragStart={(event) => onDragStart(event, task)}
              >
                <span className="dot" style={{ backgroundColor: itemColor(task, areas) }} />
                <div className="item-text">
                  <button type="button" className="link-button" onClick={() => onEdit(task)} aria-label={`Edit ${task.title}`}>
                    {task.title}
                  </button>
                  <span className="meta">
                    Not placed · {formatDuration(task.durationMin)}
                    {task.due && ` · due ${formatShortDay(task.due)}`}
                  </span>
                  <TaskPills task={task} today={today} />
                  <div className="item-actions">
                    <NativeSelect
                      className="place-on w-auto min-w-36"
                      value=""
                      onChange={(event) => event.target.value && onPlace(task.id, event.target.value)}
                      aria-label={`Place ${task.title} on a day`}
                    >
                      <option value="">Place on…</option>
                      {placeOptions(today).map((day) => (
                        <option key={day} value={day}>
                          {formatDay(day, new Date(`${today}T12:00`))}
                        </option>
                      ))}
                    </NativeSelect>
                    {(task.rolled ?? 0) >= PUSHED_LIMIT && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => onHalve(task.id)}>
                          Halve it
                        </Button>
                        <Button size="sm" variant="outline" className="text-destructive" onClick={() => onDrop(task.id)}>
                          Drop
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

export default ToPlaceCard
