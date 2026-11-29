/*
  AllTasksView.jsx — every task in one table, with a day or without.

  The master list: what To place shows for the week, but for everything.
  Filters along the top:
    Show     Open · No day · Done · All (with how many each would list)
    Area     every Area, tasks with no Area, or one Area
    Search   words in the title

  Each row: a tick for done, the title (click to edit it in the pop-up,
  where you can also give it a day), its Area, its day (or "No day"), the
  estimate and the deadline. A day or deadline that has gone by is shown
  in the warning colour. Fixed events and repeating copies aren't here;
  they live on the calendar screens. The rules are in lib/allTasks.js.
*/

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { LIFE_AREAS } from '../config.js'
import { SHOW_OPTIONS, allTasksHeadline, filterTasks, isLate, showCounts } from '../lib/allTasks.js'
import { findArea } from '../lib/areas.js'
import { itemColor } from '../lib/colors.js'
import { formatDuration, formatShortDay } from '../lib/dates.js'
import { dayOf, timeOf } from '../lib/placement.js'
import ViewHead from './ViewHead.jsx'

const EMPTY = {
  open: 'Nothing open. Add a task with + Add.',
  unplaced: 'Every open task has a day.',
  done: 'Nothing ticked off yet.',
  all: 'No tasks yet. Add one with + Add.',
}

function AreaFilter({ areas, value, onChange }) {
  const live = areas.filter((area) => !area.archived)
  return (
    <label className="field all-filter">
      Area
      <NativeSelect value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Every Area</option>
        <option value="none">No Area</option>
        {LIFE_AREAS.map((life) => {
          const inLife = live.filter((area) => area.life === life.id)
          if (inLife.length === 0) return null
          return (
            <optgroup key={life.id} label={life.name}>
              {inLife.map((area) => (
                <option key={area.id} value={area.id}>
                  {area.name}
                </option>
              ))}
            </optgroup>
          )
        })}
      </NativeSelect>
    </label>
  )
}

function AllTasksView({ tasks, areas, today, onEdit, onToggle, onNew }) {
  const [show, setShow] = useState('open')
  const [area, setArea] = useState('')
  const [query, setQuery] = useState('')

  const counts = showCounts(tasks)
  const rows = filterTasks(tasks, { show: show, area: area, query: query })
  const filtered = area !== '' || query.trim() !== ''

  return (
    <section className="view" aria-label="All tasks">
      <ViewHead title={allTasksHeadline(counts)} sub="Every task, with a day or without. Click one to edit it or give it a day.">
        <Button variant="outline" onClick={onNew}>
          + Task
        </Button>
      </ViewHead>

      <div className="all-filters">
        <div className="segmented" role="group" aria-label="Show">
          {SHOW_OPTIONS.map((option) => (
            <Button
              key={option.id}
              size="sm"
              variant={option.id === show ? 'default' : 'ghost'}
              aria-pressed={option.id === show}
              onClick={() => setShow(option.id)}
            >
              {option.name} · {counts[option.id]}
            </Button>
          ))}
        </div>
        <AreaFilter areas={areas} value={area} onChange={setArea} />
        <label className="field all-filter">
          Search
          <Input type="search" value={query} placeholder="Words in the title" onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>

      <Card className="gap-2 py-3" role="region" aria-label="Task list">
        <CardContent>
          {rows.length === 0 ? (
            <p className="empty">{filtered ? 'No tasks match these filters.' : EMPTY[show]}</p>
          ) : (
            // On a narrow phone the table scrolls sideways, not the page.
            <div className="scroll-x">
              <table className="table all-table">
                <thead>
                  <tr>
                    <th>
                      <span className="sr-only">Done</span>
                    </th>
                    <th>Task</th>
                    <th>Area</th>
                    <th>Day</th>
                    <th className="num">Estimate</th>
                    <th>Deadline</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((task) => {
                    const day = dayOf(task)
                    const time = timeOf(task)
                    const late = isLate(task, today)
                    const owner = task.areaId ? findArea(areas, task.areaId) : null
                    return (
                      <tr key={task.id} className={task.status === 'done' ? 'is-done' : undefined}>
                        <td>
                          <Checkbox
                            checked={task.status === 'done'}
                            onCheckedChange={() => onToggle(task.id)}
                            aria-label={`Done: ${task.title}`}
                          />
                        </td>
                        <td className="all-title">
                          <span className="dot" style={{ backgroundColor: itemColor(task, areas) }} />
                          <button type="button" className="link-button" onClick={() => onEdit(task)} aria-label={`Edit ${task.title}`}>
                            {task.title}
                          </button>
                        </td>
                        <td className="meta">{owner ? owner.name : '—'}</td>
                        <td className={late && day !== null && day < today ? 'clash-note' : day === null ? 'meta' : undefined}>
                          {day === null ? 'No day' : `${formatShortDay(day)}${time ? ` · ${time}` : ''}`}
                        </td>
                        <td className="num">{formatDuration(task.durationMin)}</td>
                        <td className={late && task.due && task.due < today ? 'clash-note' : 'meta'}>
                          {task.due ? formatShortDay(task.due) : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

export default AllTasksView
